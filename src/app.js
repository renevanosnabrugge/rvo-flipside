import express from 'express';
import { mkdir, readdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ConflictError, createQuizStore } from './quizStore.js';
import { lookup } from './tidal.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const AUDIO_EXTENSIONS = new Set(['.mp3', '.m4a', '.aac', '.flac', '.wav', '.ogg']);

const isAudioName = (name) =>
  !/[\\/:]/.test(name) && !name.startsWith('.') && AUDIO_EXTENSIONS.has(path.extname(name).toLowerCase());

export function createApp({
  quizFile = path.join(ROOT, 'FlipSide.json'),
  backupDir = path.join(ROOT, 'backups'),
  audioDir = path.join(ROOT, 'audio'),
  fetchPage = fetch,
} = {}) {
  const app = express();
  const store = createQuizStore({ file: quizFile, backupDir });
  app.disable('x-powered-by');

  // Rejects DNS rebinding: only requests addressed to this machine by name are served.
  app.use((req, res, next) => {
    if (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host ?? '')) next();
    else res.status(403).end();
  });

  app.get('/api/quiz', async (req, res) => {
    res.set('Cache-Control', 'no-store').json(await store.read());
  });

  app.put('/api/quiz', express.json({ limit: '2mb' }), async (req, res) => {
    // Requiring JSON forces a CORS preflight, so other websites cannot overwrite the quiz.
    if (!req.is('application/json')) return res.status(415).end();
    try {
      res.json(await store.write(req.body, req.get('If-Match')));
    } catch (error) {
      res.status(error instanceof ConflictError ? 409 : 400).json({ error: error.message });
    }
  });

  app.get('/api/tidal', async (req, res) => {
    res.json(await lookup(String(req.query.link ?? ''), fetchPage));
  });

  app.get('/api/audio', async (req, res) => {
    const names = await readdir(audioDir).catch(() => []);
    res.json(names.filter(isAudioName).sort());
  });

  app.get('/api/audio/:name', (req, res) => {
    const { name } = req.params;
    if (!isAudioName(name)) return res.status(400).end();
    res.sendFile(name, { root: audioDir }, (error) => {
      if (error && !res.headersSent) res.status(404).end();
    });
  });

  app.put('/api/audio/:name', express.raw({ type: 'application/octet-stream', limit: '300mb' }), async (req, res) => {
    const { name } = req.params;
    if (!isAudioName(name) || !Buffer.isBuffer(req.body)) return res.status(400).end();
    await mkdir(audioDir, { recursive: true });
    const target = path.join(audioDir, name);
    await writeFile(`${target}.tmp`, req.body);
    await rename(`${target}.tmp`, target);
    res.status(204).end();
  });

  app.use(express.static(path.join(ROOT, 'public')));

  app.use((error, req, res, next) => {
    console.error(error.message);
    if (res.headersSent) return next(error);
    res.status(error.status ?? 500).json({ error: error.message });
  });

  return app;
}
