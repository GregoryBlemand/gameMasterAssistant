import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Environnement partagé par toutes les suites end-to-end.
 *
 * Le runner (`run.mjs`) démarre le serveur PHP sur un port libre et transmet
 * `BASE_URL`, `PROJECT_DIR` et `MAIL_DIR`. Les valeurs par défaut permettent de
 * lancer une suite seule contre un serveur déjà démarré sur le port 8123.
 */
export const PROJECT_DIR =
  process.env.PROJECT_DIR || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const BASE = process.env.BASE_URL || 'http://127.0.0.1:8123';
export const MAIL_DIR = process.env.MAIL_DIR || path.join(PROJECT_DIR, 'var/mail');

export const HTML = fs.readFileSync(path.join(PROJECT_DIR, 'public/index.html'), 'utf8');
export const BUNDLE = fs.readFileSync(path.join(PROJECT_DIR, 'public/build/app.js'), 'utf8');
