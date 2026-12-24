import { createHash } from 'node:crypto';
import { copyFile, mkdir, open, readdir, readFile, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { parseQuiz } from '../public/shared/quiz-format.js';

export class ConflictError extends Error {}

const hash = (text) => createHash('sha1').update(text).digest('hex');

// Windows can briefly lock the target (virus scanner, OneDrive, editor).
async function replaceFile(from, to) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await rename(from, to);
      return;
    } catch (error) {
      if (attempt >= 5 || !['EPERM', 'EACCES', 'EBUSY'].includes(error.code)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 100 * attempt));
    }
  }
}

export function createQuizStore({ file, backupDir, keepBackups = 100 }) {
  let queue = Promise.resolve();

  async function read() {
    const text = await readFile(file, 'utf8');
    const data = JSON.parse(text.replace(/^\uFEFF/, ''));
    parseQuiz(data);
    return { data, revision: hash(text) };
  }

  async function backup() {
    await mkdir(backupDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    await copyFile(file, path.join(backupDir, `FlipSide-${stamp}.json`));
    const backups = (await readdir(backupDir)).filter((name) => /^FlipSide-.*\.json$/.test(name)).sort();
    await Promise.all(backups.slice(0, -keepBackups).map((name) => rm(path.join(backupDir, name))));
  }

  async function replace(data, expectedRevision) {
    parseQuiz(data);
    const current = await readFile(file, 'utf8');
    if (expectedRevision && expectedRevision !== hash(current)) {
      throw new ConflictError('FlipSide.json is intussen gewijzigd.');
    }
    const text = `${JSON.stringify(data, null, 2)}\n`;
    if (text === current) return { revision: hash(current) };

    await backup();
    const temp = `${file}.tmp`;
    const handle = await open(temp, 'w');
    try {
      await handle.writeFile(text, 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
    await replaceFile(temp, file);
    return { revision: hash(text) };
  }

  /** Writes are serialized so concurrent requests cannot interleave. */
  function write(data, expectedRevision) {
    const result = queue.then(() => replace(data, expectedRevision));
    queue = result.catch(() => {});
    return result;
  }

  return { read, write };
}
