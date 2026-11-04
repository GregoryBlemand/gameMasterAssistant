import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { api } from './src/routes.js';
import { ensureSeed } from './src/seed.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, 'public');

const seeded = ensureSeed();
if (seeded) {
  console.log('Campagne d’exemple « Les Ombres de Valmore » créée.');
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '4mb' }));

app.use('/api', api);
app.use('/api', (_req, res) => res.status(404).json({ error: 'Route API inconnue' }));

app.use(express.static(publicDir, { extensions: ['html'] }));
app.get('*', (_req, res) => res.sendFile(path.join(publicDir, 'index.html')));

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';

app.listen(PORT, HOST, () => {
  console.log('');
  console.log('  ⚔️  Assistant du Maître de Donjon');
  console.log(`  ➜  http://${HOST}:${PORT}`);
  console.log('');
});
