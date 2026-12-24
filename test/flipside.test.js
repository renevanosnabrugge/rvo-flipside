import assert from 'node:assert/strict';
import { copyFile, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { parseQuiz, serializeQuiz } from '../public/shared/quiz-format.js';
import { changeFragment, formatPosition, parseTime } from '../public/shared/time.js';
import { createApp } from '../src/app.js';

const source = new URL('../FlipSide.json', import.meta.url);
let dir;
let server;
let base;

const paths = () => ({
  quizFile: path.join(dir, 'FlipSide.json'),
  backupDir: path.join(dir, 'backups'),
  audioDir: path.join(dir, 'audio'),
});
const start = () => new Promise((resolve) => {
  server = createApp(paths()).listen(0, '127.0.0.1', () => {
    base = `http://127.0.0.1:${server.address().port}`;
    resolve();
  });
});
const load = async () => (await fetch(`${base}/api/quiz`)).json();
const save = (data, revision, type = 'application/json') => fetch(`${base}/api/quiz`, {
  method: 'PUT',
  headers: { 'Content-Type': type, 'If-Match': revision },
  body: JSON.stringify(data),
});

before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'flipside-'));
  await copyFile(source, paths().quizFile);
  await start();
});

after(async () => {
  server.close();
  await rm(dir, { recursive: true, force: true });
});

test('saves to disk with a backup and survives a restart', async () => {
  const original = await readFile(paths().quizFile, 'utf8');
  const { data, revision } = await load();
  data[0][0].start = 45;
  data[0][0].marked = true;

  assert.equal((await save(data, revision)).status, 200);
  const backups = await readdir(paths().backupDir);
  assert.equal(backups.length, 1);
  assert.equal(await readFile(path.join(paths().backupDir, backups[0]), 'utf8'), original);

  server.close();
  await start();
  assert.deepEqual((await load()).data, data);
});

test('rejects invalid, stale and non-JSON writes without touching the file', async () => {
  const unchanged = await readFile(paths().quizFile, 'utf8');
  const { data, revision } = await load();

  assert.equal((await save([], revision)).status, 400);
  assert.equal((await save(data.slice(1), 'stale')).status, 409);
  assert.equal((await save(data.slice(1), revision, 'text/plain')).status, 415);
  assert.equal(await readFile(paths().quizFile, 'utf8'), unchanged);
});

test('stores audio, supports seeking and refuses paths outside the audio folder', async () => {
  const upload = (name) => fetch(`${base}/api/audio/${name}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: 'abcdef',
  });
  assert.equal((await upload('01-a.mp3')).status, 204);
  assert.equal((await upload('..%5Cevil.mp3')).status, 400);
  assert.equal((await upload('..%2FFlipSide.json')).status, 400);

  const partial = await fetch(`${base}/api/audio/01-a.mp3`, { headers: { Range: 'bytes=2-3' } });
  assert.equal(partial.status, 206);
  assert.equal(await partial.text(), 'cd');
});

test('keeps the original array format and supports multiple rounds', async () => {
  const legacy = JSON.parse(await readFile(source, 'utf8'));
  const quiz = parseQuiz(legacy);
  assert.deepEqual(serializeQuiz(quiz), legacy);

  quiz.rounds.push({ type: 'original-cover', title: 'Bonus', questions: legacy.slice(0, 1) });
  const multi = serializeQuiz(quiz);
  assert.equal(multi.version, 2);
  assert.equal(parseQuiz(multi).rounds.length, 2);
  assert.throws(() => parseQuiz({ rounds: [{ type: 'unknown', questions: [] }] }));
});

test('calculates fragment positions from seconds and mm:ss', () => {
  assert.equal(parseTime('00:45'), 45);
  assert.equal(parseTime('1:00'), 60);
  assert.ok(Number.isNaN(parseTime('1:75')));
  assert.equal(formatPosition(45), '00:45');

  const fragment = { start: 45, duration: 15 };
  assert.deepEqual(changeFragment(fragment, 'start', 50), { start: 50, duration: 15 });
  assert.deepEqual(changeFragment(fragment, 'startKeepEnd', 46), { start: 46, duration: 14 });
  assert.deepEqual(changeFragment(fragment, 'end', 65), { start: 45, duration: 20 });
  assert.equal(changeFragment(fragment, 'end', 44), null);
});
