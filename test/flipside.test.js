import assert from 'node:assert/strict';
import { copyFile, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import vm from 'node:vm';
import { addTracks, createQuestion, fillTrack, parseQuiz, serializeQuiz } from '../public/shared/quiz-format.js';
import { changeFragment, formatPosition, parseTime } from '../public/shared/time.js';
import { createApp } from '../src/app.js';
import { describe, lookup } from '../src/tidal.js';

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

  multi.rounds[1].layout = 'vinyl';
  assert.equal(parseQuiz(multi).rounds[1].layout, 'vinyl');
  multi.rounds[1].layout = 'minidisc';
  assert.throws(() => parseQuiz(multi), /layout/);
});

test('reads TIDAL track and playlist pages and fills a round without overwriting answers', async () => {
  const trackPage = `<meta property="music:release_date" content="1994-05-01">
<script type="application/ld+json">{"@type":"MusicRecording","name":"Misirlou","byArtist":[{"name":"Dick Dale"}],"inAlbum":{"name":"Pulp Fiction (Original Motion Picture Soundtrack)"}}</script>`;
  const playlistPage = `<list-item tabindex="1" product-id="11" product-type="track" >
<span slot="title">Every 1&#39;s a Winner (Single Version)</span><span slot="artist"><a>Hot Chocolate</a></span><time slot="duration">4:49</time></list-item>`;
  const requested = [];
  const fetchPage = async (url) => {
    requested.push(url);
    return new Response(url.includes('/playlists/') ? playlistPage : trackPage);
  };

  assert.deepEqual((await lookup('https://tidal.com/browse/track/22?u', fetchPage)).tracks, [{
    link: 'https://tidal.com/track/22', song: 'Misirlou', artist: 'Dick Dale', movie: 'Pulp Fiction', year: '1994',
  }]);
  const list = await lookup('https://listen.tidal.com/playlist/1c5d01ed-4f05-40c4-bd28-0f73099e9648', fetchPage);
  assert.equal(list.tracks[0].song, "Every 1's a Winner");
  assert.equal(list.tracks[0].artist, 'Hot Chocolate');
  await assert.rejects(lookup('https://example.com/track/1', fetchPage), { status: 400 });
  assert.deepEqual(requested, [
    'https://tidal.com/track/22',
    'https://embed.tidal.com/playlists/1c5d01ed-4f05-40c4-bd28-0f73099e9648',
  ]);
  assert.deepEqual(describe('Danger Zone - From "Top Gun"'), { song: 'Danger Zone', movie: 'Top Gun' });
  assert.equal(describe('Stay', 'Music From The Motion Picture Reality Bites').movie, 'Reality Bites');

  const round = { type: 'single', questions: [createQuestion('single')] };
  const added = addTracks(round, [...list.tracks, ...list.tracks]);
  assert.equal(round.questions.length, 2, 'the blank question is replaced');
  added[0].song = 'Typed';
  fillTrack(added[0], { song: 'Other', year: '1978' });
  assert.deepEqual([added[0].song, added[0].year], ['Typed', '1978']);
  assert.equal(parseQuiz({ rounds: [{ ...round, title: 'Disco', fields: ['song', 'Acteur'] }] }).rounds.length, 1);

  const pairs = { type: 'original-cover', questions: [createQuestion()] };
  addTracks(pairs, [...list.tracks, ...list.tracks, ...list.tracks]);
  assert.deepEqual(pairs.questions.map((question) => question.map((track) => !!track.link)), [[true, true], [true, false]]);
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

test('restores the start position when TIDAL resets it', async () => {
  const listeners = {};
  let receive;
  const media = {
    isConnected: true, currentSrc: 'blob:1', duration: 200, currentTime: 0, paused: false,
    pause() { this.paused = true; },
    async play() {
      this.paused = false;
      this.currentTime = 0;
    },
  };
  vm.runInNewContext(await readFile(new URL('../extension/tidal-player.js', import.meta.url), 'utf8'), {
    setTimeout,
    clearTimeout,
    location: { pathname: '/' },
    chrome: { runtime: { onMessage: { addListener: (listener) => { receive = listener; } } } },
    document: {
      addEventListener: (type, listener) => { listeners[type] = listener; },
      querySelectorAll: (selector) => (selector === 'video, audio' ? [media] : [{ href: '/track/1' }]),
      // The play button in the player bar restarts the track from the beginning.
      querySelector: (selector) => (selector.includes('play') ? { click: () => media.play() } : null),
    },
  });
  const send = (command) => new Promise((resolve) => receive(command, null, resolve));

  await send({ action: 'cue', id: '1' });
  await send({ action: 'seek', position: 45 });
  await send({ action: 'play', to: 60 });
  listeners.timeupdate();
  assert.equal(media.currentTime, 45);

  media.currentTime = 0;
  listeners.timeupdate();
  assert.equal(media.currentTime, 45);
  await send({ action: 'pause' });
});
