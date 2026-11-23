#!/usr/bin/env node
/**
 * Runner des suites end-to-end versionnées.
 *
 * Démarre un serveur PHP éphémère sur un port libre, prépare la base avec le
 * seed attendu par chaque suite, purge le cache applicatif (limitation de
 * débit) et exécute les suites séquentiellement.
 *
 * La suite `prod-smoke.mjs` est « externe » : elle cible une image de
 * production déjà démarrée, sans serveur PHP local ni seed. Elle n'est lancée
 * que si PROD_BASE_URL est défini ou si elle est explicitement sélectionnée.
 *
 * Usage :
 *   node tests/e2e/run.mjs             # bundle déjà construit
 *   node tests/e2e/run.mjs --build     # reconstruit le frontend avant
 *   node tests/e2e/run.mjs --only=auth # filtre les suites par nom
 *   PROD_BASE_URL=http://127.0.0.1:8080 PROD_TEST_EMAIL=... PROD_TEST_PASSWORD=... \
 *     node tests/e2e/run.mjs --only=prod-smoke
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_DIR = path.resolve(HERE, '../..');
const SUITES_DIR = path.join(HERE, 'suites');
const FRONTEND_DIR = path.join(PROJECT_DIR, 'frontend');
const PHP = path.join(PROJECT_DIR, 'bin/php');
const CONSOLE = path.join(PROJECT_DIR, 'bin/console');
const BUNDLE = path.join(PROJECT_DIR, 'public/build/app.js');
const SERVER_LOG = path.join(PROJECT_DIR, 'var/log/e2e-server.log');
const TIMEOUT = Number(process.env.E2E_TIMEOUT || 180_000);
const PROD_BASE_URL = (process.env.PROD_BASE_URL || '').replace(/\/$/, '');
const DEFAULT_PROD_URL = 'http://127.0.0.1:8080';

const SUITES = [
  // Suite API + frontend des parcours de compte (pas de seed : base inchangée).
  // `seed: null` = pas de réinitialisation ; `seed: []` = `app:seed --force`.
  { file: 'auth-account.mjs', seed: null, clearMail: true },
  { file: 'campaign-touch.mjs', seed: [] },
  { file: 'initiative.mjs', seed: [] },
  { file: 'cats-schema.mjs', seed: [] },
  { file: 'cyberpunk.mjs', seed: ['--cyberpunk'] },
  { file: 'auth-refresh.mjs', seed: ['--dnd'] },
  { file: 'npc-stats.mjs', seed: ['--dnd'] },
  { file: 'npc-system-data.mjs', seed: [] },
  { file: 'illustrations.mjs', seed: [] },
  { file: 'flows-auth.mjs', seed: ['--dnd'] },
  { file: 'members.mjs', seed: [] },
  { file: 'two-factor.mjs', seed: ['--dnd'], clearMail: true },
  // `external: true` = cible l'image prod, pas le serveur PHP du runner.
  { file: 'prod-smoke.mjs', seed: null, external: true }
];

const argv = process.argv.slice(2);
const build = argv.includes('--build');
const onlyArg = argv.find((arg) => arg.startsWith('--only='));
const only = onlyArg ? onlyArg.slice('--only='.length) : null;

function run(command, commandArgs, cwd, { capture = false } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, commandArgs, {
      cwd,
      stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit'
    });
    let output = '';
    if (capture) {
      child.stdout.on('data', (chunk) => (output += chunk));
      child.stderr.on('data', (chunk) => (output += chunk));
    }
    child.on('error', reject);
    child.on('exit', (code, signal) => {
      if (signal) reject(new Error(`${command} interrompu (${signal})`));
      else if (code !== 0) reject(new Error(`${command} a échoué (code ${code})\n${output}`));
      else resolve(output);
    });
  });
}

function newestMtime(directory) {
  let newest = 0;
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) newest = Math.max(newest, newestMtime(full));
    else newest = Math.max(newest, fs.statSync(full).mtimeMs);
  }
  return newest;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

async function waitForHealth(baseUrl, timeout = 15_000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) return true;
    } catch {
      /* le serveur démarre encore */
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return false;
}

async function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  child.kill('SIGTERM');
  const exited = new Promise((resolve) => child.once('exit', resolve));
  const timer = setTimeout(() => child.kill('SIGKILL'), 3_000);
  await exited;
  clearTimeout(timer);
}

function tail(file, lines = 12) {
  if (!fs.existsSync(file)) return '';
  return fs.readFileSync(file, 'utf8').trimEnd().split('\n').slice(-lines).join('\n');
}

const wantsProd = Boolean(PROD_BASE_URL) || Boolean(only && only.includes('prod-smoke'));
const suites = SUITES.filter(
  (suite) => (!only || suite.file.includes(only)) && (wantsProd || !suite.external)
);
if (!suites.length) {
  console.error(`Aucune suite ne correspond à « ${only} ».`);
  process.exit(1);
}

let server = null;
const failures = [];
const startedAt = Date.now();
const hasLocal = suites.some((suite) => !suite.external);
let baseUrl = PROD_BASE_URL || DEFAULT_PROD_URL;

try {
  if (hasLocal) {
    if (build) {
      console.log('▶ Construction du frontend (npm run build)');
      await run('npm', ['run', 'build'], FRONTEND_DIR);
    }

    if (!fs.existsSync(BUNDLE)) {
      console.error('✗ Bundle absent. Lancez `npm run test:e2e:build` (ou `cd frontend && npm run build`).');
      process.exit(1);
    }

    const bundleTime = fs.statSync(BUNDLE).mtimeMs;
    const sourcesTime = newestMtime(path.join(FRONTEND_DIR, 'src'));
    if (bundleTime < sourcesTime) {
      console.warn('⚠ Le bundle est plus ancien que les sources : relancez avec --build pour tester le code courant.\n');
    }

    const port = await freePort();
    baseUrl = `http://127.0.0.1:${port}`;
    fs.mkdirSync(path.dirname(SERVER_LOG), { recursive: true });
    const log = fs.openSync(SERVER_LOG, 'w');
    server = spawn(PHP, ['-S', `127.0.0.1:${port}`, '-t', 'public'], {
      cwd: PROJECT_DIR,
      stdio: ['ignore', log, log]
    });

    if (!(await waitForHealth(baseUrl))) {
      console.error('✗ Le serveur PHP n’a pas démarré. Dernières lignes du journal :');
      console.error(tail(SERVER_LOG));
      process.exit(1);
    }
    console.log(`▶ Serveur PHP sur ${baseUrl} (journal : ${path.relative(PROJECT_DIR, SERVER_LOG)})\n`);
  } else {
    console.log(`▶ Image production ciblée sur ${baseUrl} (aucun seed, aucun serveur local)\n`);
  }

  for (const suite of suites) {
    const name = suite.file.replace(/\.mjs$/, '');
    console.log(`\n=== ${name} ===`);
    const suiteStarted = Date.now();

    try {
      if (!suite.external) {
        await run(PHP, [CONSOLE, 'cache:pool:clear', 'cache.app'], PROJECT_DIR, { capture: true });
        if (suite.seed) {
          await run(PHP, [CONSOLE, 'app:seed', ...suite.seed, '--force'], PROJECT_DIR, { capture: true });
        }
        if (suite.clearMail) {
          fs.rmSync(path.join(PROJECT_DIR, 'var/mail'), { recursive: true, force: true });
        }
      }

      const exited = await new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [path.join(SUITES_DIR, suite.file)], {
          cwd: PROJECT_DIR,
          env: {
            ...process.env,
            BASE_URL: baseUrl,
            PROD_BASE_URL: baseUrl,
            PROJECT_DIR,
            ...(suite.external ? {} : { MAIL_DIR: path.join(PROJECT_DIR, 'var/mail') })
          },
          stdio: 'inherit'
        });
        const timer = setTimeout(() => {
          child.kill('SIGKILL');
          reject(new Error(`délai de ${TIMEOUT / 1000} s dépassé`));
        }, TIMEOUT);
        child.on('error', reject);
        child.on('exit', (code, signal) => {
          clearTimeout(timer);
          resolve(signal ? 1 : code);
        });
      });

      if (exited === 0) {
        console.log(`✓ ${name} (${((Date.now() - suiteStarted) / 1000).toFixed(1)} s)`);
      } else {
        failures.push(name);
        console.log(`✗ ${name}`);
      }
    } catch (error) {
      failures.push(name);
      console.error(`✗ ${name} : ${error.message}`);
    }
  }
} finally {
  await stopServer(server);
}

const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
if (failures.length) {
  console.error(`\n${failures.length}/${suites.length} suite(s) en échec : ${failures.join(', ')} (${seconds} s)`);
  process.exit(1);
}
console.log(`\n${suites.length}/${suites.length} suites réussies (${seconds} s)`);
