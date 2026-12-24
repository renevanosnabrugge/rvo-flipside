// The loaded quiz. FlipSide.json on the server is the single source of truth.
import { parseQuiz, serializeQuiz } from '../shared/quiz-format.js';

export const store = { quiz: null, roundIndex: 0, revision: null };

export const round = () => store.quiz.rounds[store.roundIndex];
export const questions = () => round().questions;

let queue = Promise.resolve();
let pending = 0;
let failed = false;
let report = () => {};

export const onSaveStatus = (listener) => { report = listener; };

export async function loadQuiz() {
  const response = await fetch('api/quiz', { cache: 'no-store' });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error);
  store.quiz = parseQuiz(body.data);
  store.revision = body.revision;
}

/** Saves immediately; requests are queued so they reach the disk in order. */
export function saveQuiz() {
  const body = JSON.stringify(serializeQuiz(store.quiz));
  pending += 1;
  report('Opslaan…');
  queue = queue.then(async () => {
    try {
      const response = await fetch('api/quiz', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'If-Match': store.revision },
        body,
      });
      if (response.status === 409) throw new Error('FlipSide.json is elders gewijzigd. Herlaad de pagina (F5).');
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      store.revision = result.revision;
      failed = false;
      if (pending === 1) report('✓ Opgeslagen in FlipSide.json');
    } catch (error) {
      failed = true;
      report(`⚠ Niet opgeslagen: ${error.message}`);
    } finally {
      pending -= 1;
    }
  });
  return queue;
}

window.addEventListener('beforeunload', (event) => {
  if (pending || failed) event.preventDefault();
});
