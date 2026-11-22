#!/usr/bin/env node
/**
 * Test de charge local des endpoints les plus appelés (T-PROD-11).
 *
 * node tests/load/bench.mjs --endpoint=me --duration=30 --concurrency=10
 * node tests/load/bench.mjs --endpoint=overview --campaign-id=1 --base-url=http://127.0.0.1:8080
 *
 * Nécessite Node >= 18 (fetch global). Le compte doit déjà exister et être
 * vérifié : aucune donnée n'est créée par ce script. Le refresh token reste
 * dans le cookie HttpOnly, exactement comme pour le navigateur.
 */
import { performance } from 'node:perf_hooks';

const DEFAULT_BUDGET_MS = { me: 150, overview: 300 };

function usage() {
    return `Usage: node tests/load/bench.mjs [options]

  --base-url=URL        URL de base (défaut : http://127.0.0.1:8080)
  --email=EMAIL         Compte de test (défaut : mj@exemple.test)
  --password=PASS       Mot de passe (défaut : motdepasse)
  --endpoint=me|overview  Endpoint à mesurer (défaut : me)
  --campaign-id=ID      Campagne pour overview (détectée via /api/me sinon)
  --duration=SECONDES   Durée du test (défaut : 30)
  --concurrency=N       Requêtes concurrentes (défaut : 10)
  --max-p95=MS          Budget p95 (défaut : ${DEFAULT_BUDGET_MS.me} ms / ${DEFAULT_BUDGET_MS.overview} ms)
  --max-error-rate=%    Taux d'erreur maximal (défaut : 1)
  --json                Résumé au format JSON
  --help                Affiche cette aide`;
}

function parseArgs(argv) {
    const opts = {
        baseUrl: process.env.BENCH_BASE_URL || 'http://127.0.0.1:8080',
        email: process.env.BENCH_EMAIL || 'mj@exemple.test',
        password: process.env.BENCH_PASSWORD || 'motdepasse',
        endpoint: 'me',
        campaignId: null,
        duration: 30,
        concurrency: 10,
        maxP95: null,
        maxErrorRate: 1,
        json: false,
        help: false
    };

    for (const arg of argv) {
        if (arg === '--help' || arg === '-h') {
            opts.help = true;
            continue;
        }
        if (arg === '--json') {
            opts.json = true;
            continue;
        }
        const match = arg.match(/^--([a-z-]+)=(.*)$/);
        if (!match) {
            throw new Error(`Option inconnue : ${arg}`);
        }
        const [, key, value] = match;
        switch (key) {
            case 'base-url': opts.baseUrl = value; break;
            case 'email': opts.email = value; break;
            case 'password': opts.password = value; break;
            case 'endpoint': opts.endpoint = value; break;
            case 'campaign-id': opts.campaignId = value; break;
            case 'duration': opts.duration = Number(value); break;
            case 'concurrency': opts.concurrency = Number(value); break;
            case 'max-p95': opts.maxP95 = Number(value); break;
            case 'max-error-rate': opts.maxErrorRate = Number(value); break;
            default: throw new Error(`Option inconnue : ${arg}`);
        }
    }

    if (!['me', 'overview'].includes(opts.endpoint)) {
        throw new Error(`Endpoint inconnu : ${opts.endpoint}`);
    }
    if (!Number.isFinite(opts.duration) || opts.duration <= 0) {
        throw new Error('La durée doit être un nombre positif.');
    }
    if (!Number.isInteger(opts.concurrency) || opts.concurrency < 1 || opts.concurrency > 200) {
        throw new Error('La concurrence doit être un entier entre 1 et 200.');
    }
    opts.maxP95 ??= DEFAULT_BUDGET_MS[opts.endpoint];
    if (!Number.isFinite(opts.maxP95) || opts.maxP95 <= 0) {
        throw new Error('Le budget p95 doit être un nombre positif.');
    }
    opts.baseUrl = opts.baseUrl.replace(/\/$/, '');
    return opts;
}

function refreshCookieFrom(response) {
    const raw = response.headers.get('set-cookie') || '';
    const match = raw.match(/(?:^|,\s*)gma_refresh=([^;,]*)/);
    return match?.[1] && match[1] !== 'deleted' ? `gma_refresh=${match[1]}` : null;
}

function percentile(sorted, ratio) {
    if (0 === sorted.length) return 0;
    const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(ratio * sorted.length) - 1));
    return sorted[index];
}

async function main() {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help) {
        console.log(usage());
        return 0;
    }

    let token = '';
    let cookie = '';
    let refreshing = null;

    async function api(path, { method = 'GET', body, authorized = true } = {}) {
        const headers = { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' };
        if (body !== undefined) headers['Content-Type'] = 'application/json';
        if (authorized && token) headers.Authorization = `Bearer ${token}`;
        if (cookie) headers.Cookie = cookie;

        const response = await fetch(`${opts.baseUrl}${path}`, {
            method,
            headers,
            ...(body !== undefined ? { body: JSON.stringify(body) } : {})
        });
        const updated = refreshCookieFrom(response);
        if (updated) cookie = updated;
        const text = await response.text();
        let data = null;
        try {
            data = text ? JSON.parse(text) : null;
        } catch {
            data = text;
        }
        return { status: response.status, data };
    }

    async function ensureToken() {
        refreshing ??= (async () => {
            const response = await api('/api/auth/refresh', { method: 'POST', body: {}, authorized: false });
            if (200 !== response.status || !response.data?.token) {
                throw new Error(`Rafraîchissement impossible (${response.status}).`);
            }
            token = response.data.token;
        })().finally(() => {
            refreshing = null;
        });
        return refreshing;
    }

    const login = await api('/api/auth/login', {
        method: 'POST',
        authorized: false,
        body: { email: opts.email, password: opts.password }
    });
    if (200 !== login.status || !login.data?.token) {
        throw new Error(`Connexion impossible (${login.status}) : ${JSON.stringify(login.data)}`);
    }
    token = login.data.token;

    let path = '/api/me';
    if ('overview' === opts.endpoint) {
        const campaignId = opts.campaignId || login.data?.campaigns?.find((campaign) => campaign.system === 'dnd5e')?.id;
        if (!campaignId) {
            const me = await api('/api/me');
            const campaign = me.data?.campaigns?.find((item) => item.system === 'dnd5e') || me.data?.campaigns?.[0];
            if (!campaign) throw new Error('Aucune campagne disponible pour le test overview.');
            path = `/api/campaigns/${campaign.id}/overview`;
        } else {
            path = `/api/campaigns/${campaignId}/overview`;
        }
    }

    async function hit() {
        const start = performance.now();
        let response = await api(path);
        if (401 === response.status) {
            await ensureToken();
            response = await api(path);
        }
        return { ms: performance.now() - start, status: response.status };
    }

    // Deux appels à froid ne font pas partie des mesures.
    await hit();
    await hit();

    const samples = [];
    const deadline = Date.now() + opts.duration * 1000;
    const workers = Array.from({ length: opts.concurrency }, async () => {
        while (Date.now() < deadline) {
            try {
                samples.push(await hit());
            } catch (error) {
                samples.push({ ms: 0, status: 0, error: String(error?.message || error) });
            }
        }
    });
    await Promise.all(workers);

    const elapsed = opts.duration;
    const times = samples.map((sample) => sample.ms).sort((a, b) => a - b);
    const statusCounts = {};
    let errors = 0;
    for (const sample of samples) {
        statusCounts[sample.status] = (statusCounts[sample.status] || 0) + 1;
        if (sample.status < 200 || sample.status >= 300) ++errors;
    }
    const summary = {
        endpoint: path,
        baseUrl: opts.baseUrl,
        duration: elapsed,
        concurrency: opts.concurrency,
        requests: samples.length,
        throughput: Number((samples.length / elapsed).toFixed(1)),
        p50: Number(percentile(times, 0.5).toFixed(1)),
        p95: Number(percentile(times, 0.95).toFixed(1)),
        p99: Number(percentile(times, 0.99).toFixed(1)),
        max: Number((times.at(-1) || 0).toFixed(1)),
        errorRate: Number(((100 * errors) / (samples.length || 1)).toFixed(2)),
        statuses: statusCounts,
        budget: { maxP95: opts.maxP95, maxErrorRate: opts.maxErrorRate },
        ok: true
    };
    summary.ok = summary.p95 <= opts.maxP95 && summary.errorRate <= opts.maxErrorRate;

    if (opts.json) {
        console.log(JSON.stringify(summary, null, 2));
    } else {
        console.log(`==> Bench ${path} — ${opts.concurrency} workers, ${elapsed} s`);
        console.log(`Requêtes : ${summary.requests} (${summary.throughput} req/s) — statuts : ${JSON.stringify(statusCounts)}`);
        console.log(`Latence  : p50 ${summary.p50} ms | p95 ${summary.p95} ms | p99 ${summary.p99} ms | max ${summary.max} ms`);
        console.log(`Erreurs  : ${summary.errorRate} % — budget p95 <= ${opts.maxP95} ms, erreurs <= ${opts.maxErrorRate} %`);
        console.log(summary.ok ? '==> Budget OK' : '==> BUDGET DÉPASSÉ');
    }
    return summary.ok ? 0 : 1;
}

try {
    process.exitCode = await main();
} catch (error) {
    console.error(`Bench impossible : ${error?.message || error}`);
    process.exitCode = 1;
}
