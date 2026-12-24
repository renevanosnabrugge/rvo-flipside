// Cassette or vinyl decks shared by the quizmaster and audience views. Never receives answers until revealed.
import { formatPosition, formatPrecise } from '../shared/time.js';
import { cassette } from './cassette.js';
import { vinyl } from './vinyl.js';

const ART = { cassette, vinyl };
const $ = (id) => document.getElementById(id);

/** decks: [{ letter, label, start, duration, marked }]; start and marked are quizmaster only */
export function renderDecks(decks, { controls, layout = 'cassette' } = {}) {
  $('cards').classList.toggle('single', decks.length === 1);
  $('cards').innerHTML = decks.map((deck, n) => `<section class="deck" id="deck${n}">
    <div class="between"><div class="row"><b class="badge">${deck.letter}</b><h2>${deck.label}</h2></div><small>${+deck.duration.toFixed(1)} SEC</small></div>
    ${ART[layout](n)}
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

/**
 * decks tell which answers a one-track deck asks for (`fields`); answers are null while hidden, else per deck
 * either { song, artist, language? } or { values } in the order of the fields.
 */
export function showAnswers(decks, answers) {
  decks.forEach((deck, n) => {
    const element = $(`ans${n}`);
    if (!element) return;
    element.textContent = '';
    const add = (tag, text, className = '') => {
      const child = document.createElement(tag);
      child.textContent = text;
      child.className = className;
      element.append(child);
      return child;
    };
    if (deck.fields) {
      deck.fields.forEach((field, i) => {
        const row = add('div', '', 'guess');
        const label = document.createElement('small');
        const value = document.createElement(answers ? 'strong' : 'span');
        label.textContent = field;
        value.textContent = answers ? answers[n].values[i] || '—' : '• • • • •';
        if (!answers) value.className = 'hiddenText';
        row.append(label, value);
      });
    } else if (answers) {
      add('strong', answers[n].song);
      add('span', answers[n].artist);
      if (answers[n].language) add('small', `Originele taal: ${answers[n].language}`);
    } else {
      add('div', '• • • • •', 'hiddenText');
    }
  });
}

/** intro: { number, title, explanation } or null. Shown instead of the decks. */
export function showIntro(intro) {
  $('intro').hidden = !intro;
  $('cards').hidden = !!intro;
  if (!intro) return;
  $('introNumber').textContent = `Ronde ${intro.number}`;
  $('introTitle').textContent = intro.title;
  $('introText').textContent = intro.explanation;
}

export function showHeading(title) {
  const heading = $('heading');
  if (title) heading.textContent = title;
  else heading.innerHTML = 'Herken jij de <em>hit?</em>';
}
