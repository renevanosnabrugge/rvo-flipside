// Cassette decks shared by the quizmaster and audience views. Never receives answers until revealed.
import { formatPosition, formatPrecise } from '../shared/time.js';
import { cassette } from './cassette.js';

const $ = (id) => document.getElementById(id);

/** decks: [{ letter, label, start, duration, marked }]; start and marked are quizmaster only */
export function renderDecks(decks, { controls } = {}) {
  $('cards').innerHTML = decks.map((deck, n) => `<section class="deck" id="deck${n}">
    <div class="between"><div class="row"><b class="badge">${deck.letter}</b><h2>${deck.label}</h2></div><small>${+deck.duration.toFixed(1)} SEC</small></div>
    ${cassette(n)}
    <div class="answer" id="ans${n}"></div>
    <div class="rail"><i id="bar${n}"></i></div>
    <div class="between digits" style="margin-bottom:14px">${controls ? `<span class="dim">${deck.marked ? '' : '☆ '}${formatPosition(deck.start)} – ${formatPosition(deck.start + deck.duration)}</span><span id="status${n}"></span>` : '<span></span>'}<span id="left${n}">${formatPrecise(deck.duration)}</span></div>
    ${controls ? controls(n) : ''}
  </section>`).join('');
}

export function updateDeck(n, { duration, elapsed = 0, live = false, running = false, selected = false, status }) {
  const deck = $(`deck${n}`);
  if (!deck) return;
  deck.classList.toggle('live', live);
  deck.classList.toggle('on', running);
  deck.classList.toggle('selected', selected);
  const done = Math.min(Math.max(elapsed, 0), duration);
  $(`bar${n}`).style.width = `${(100 * done) / duration}%`;
  $(`left${n}`).textContent = formatPrecise(duration - done);
  if ($(`status${n}`)) $(`status${n}`).textContent = status;
}

/** answers: [{ song, artist, language? }] or null while hidden */
export function showAnswers(count, answers) {
  for (let n = 0; n < count; n += 1) {
    const element = $(`ans${n}`);
    if (!element) continue;
    element.innerHTML = answers ? '<strong></strong><span></span>' : '<div class="hiddenText">• • • • •</div>';
    if (answers) {
      element.firstChild.textContent = answers[n].song;
      element.lastChild.textContent = answers[n].artist;
      if (answers[n].language) {
        const language = document.createElement('small');
        language.textContent = `Originele taal: ${answers[n].language}`;
        element.append(language);
      }
    }
  }
}
