// Quizmaster view.
import { fieldLabel, fieldValue, roundFields, sidesFor } from '../shared/quiz-format.js';
import { renderDecks, showAnswers, showHeading, showIntro, updateDeck } from './decks.js';
import { createEditor } from './editor.js';
import { createPlayer } from './player.js';
import { providers } from './providers/index.js';
import { openTidalTrack } from './providers/tidalManual.js';
import { loadQuiz, questions, round, store } from './store.js';
import { CHANNEL } from './sync.js';

const $ = (id) => document.getElementById(id);
const MODE_KEY = 'flipside.mode';
const STATUS = { loading: 'Laden…', playing: 'Speelt', paused: 'Pauze', ended: 'Afgelopen' };

const channel = new BroadcastChannel(CHANNEL);
let index = 0;
let selected = 0;
let revealed = false;
let intro = false;
let editedRound = null;
let lastPublished = 0;
let audienceWindow = null;

if (Object.hasOwn(providers, localStorage.getItem(MODE_KEY) ?? '')) $('mode').value = localStorage.getItem(MODE_KEY);
const getMode = () => $('mode').value;
const playsAudio = () => providers[getMode()].capabilities.playsAudio;

const player = createPlayer({ onChange: refresh, onError: say });
const editor = createEditor({
  player,
  getMode,
  getIndex: () => index,
  setIndex(value) {
    index = value;
    revealed = false;
    draw();
  },
  onClose() {
    player.stop();
    selected = 0;
    if (round() !== editedRound) intro = hasIntro();
    draw();
  },
});

function say(text) {
  $(editor.isOpen() ? 'saved' : 'message').textContent = text;
}

const sides = () => sidesFor(round().type, questions()[index]);
const counter = () => `VRAAG ${String(index + 1).padStart(2, '0')} / ${String(questions().length).padStart(2, '0')}`;
const isSingle = () => round().type === 'single';
const hasIntro = () => !!(round().title || round().explanation);
const introData = () => ({
  number: store.roundIndex + 1,
  title: round().title || `Ronde ${store.roundIndex + 1}`,
  explanation: round().explanation ?? '',
});
const decks = () => questions()[index].map((track, n) => ({
  ...sides()[n], start: track.start, duration: track.duration, marked: track.marked,
  ...(isSingle() && { fields: roundFields(round()).map(fieldLabel) }),
}));
const answers = () => questions()[index].map((track) => (isSingle()
  ? { values: roundFields(round()).map((field) => fieldValue(track, field)) }
  : { song: track.song, artist: track.artist, language: track.language }));

/** Only neutral data leaves this window until the answers are uncovered. */
function publish() {
  if (!store.quiz) return;
  lastPublished = performance.now();
  // While editing, playback is private and is not shown to the audience.
  const { side, status, from } = player.state;
  const active = editor.isOpen() || status === 'idle' || status === 'loading' ? null : side;
  const showingIntro = intro && !editor.isOpen();
  channel.postMessage({
    type: 'state',
    counter: counter(),
    title: round().title ?? '',
    intro: showingIntro ? introData() : null,
    layout: round().layout,
    decks: decks().map(({ letter, label, duration, fields }) => ({ letter, label, duration, fields })),
    active,
    running: active !== null && status === 'playing',
    elapsed: active === null ? 0 : player.getPosition() - from,
    sentAt: Date.now(),
    answers: revealed && !showingIntro ? answers() : null,
  });
}

function updateDecks() {
  const { side, status, from } = player.state;
  decks().forEach((deck, n) => {
    const active = !editor.isOpen() && side === n;
    let label = 'Gereed';
    if (active) label = !playsAudio() && status === 'playing' ? 'Timer loopt' : STATUS[status] ?? label;
    updateDeck(n, {
      duration: deck.duration,
      elapsed: active && status !== 'loading' ? player.getPosition() - from : 0,
      live: active && status !== 'loading',
      running: active && status === 'playing',
      selected: selected === n,
      status: label,
    });
    const pause = $(`pause${n}`);
    if (pause) pause.disabled = !(active && status === 'playing');
  });
}

function refresh() {
  if (!store.quiz) return;
  updateDecks();
  publish();
}

function replay(n) {
  select(n);
  $('message').textContent = '';
  const track = questions()[index][n];
  player.play(getMode(), track, n, { from: track.start, to: track.start + track.duration });
}

function play(n) {
  const { side, status } = player.state;
  if (side === n && status === 'paused') player.resume();
  else if (side !== n || status !== 'playing') replay(n);
}

function toggle() {
  if (player.state.side === selected && player.state.status === 'playing') player.pause();
  else play(selected);
}

function select(n) {
  if (n >= questions()[index].length) return;
  selected = n;
  if (player.state.side !== null && player.state.side !== n) player.stop();
  else updateDecks();
}

function controls(n) {
  const { letter } = sides()[n];
  const tidal = playsAudio() ? '' : `<button class="tidalLink" id="tidal${n}">Open in TIDAL ↗</button>`;
  return `<div class="buttons">
    <button class="action" id="play${n}">${playsAudio() ? '▶ Play' : '▶ Timer'}</button>
    <button id="pause${n}" aria-label="Pauze ${letter}" title="Pauze">Ⅱ</button>
    <button id="stop${n}" aria-label="Stop ${letter}" title="Stop">■</button>
    <button id="replay${n}" aria-label="Fragment opnieuw ${letter}" title="Fragment opnieuw">↻</button>
    ${tidal}
  </div>`;
}

function answer() {
  $('uncover').textContent = revealed ? 'Verberg' : '◉  Uncover';
  showAnswers(decks(), revealed ? answers() : null);
  publish();
}

/** Runs a deck button without also triggering the deck's own click (which selects it). */
function onClick(id, action) {
  const element = $(id);
  if (element) {
    element.onclick = (event) => {
      event.stopPropagation();
      action();
    };
  }
}

function draw() {
  $('counter').textContent = counter();
  renderDecks(decks(), { controls, layout: round().layout });
  decks().forEach((deck, n) => {
    onClick(`deck${n}`, () => select(n));
    onClick(`play${n}`, () => play(n));
    onClick(`pause${n}`, () => player.pause());
    onClick(`stop${n}`, () => {
      if (player.state.side !== n) return;
      player.stop();
      if (!playsAudio()) say('Timer gestopt. Pauzeer TIDAL zelf.');
    });
    onClick(`replay${n}`, () => replay(n));
    onClick(`tidal${n}`, () => {
      select(n);
      try { openTidalTrack(questions()[index][n].link); } catch (error) { say(error.message); }
    });
  });
  $('prev').disabled = index === 0;
  $('next').disabled = index === questions().length - 1;
  $('numbers').replaceChildren(...questions().map((question, i) => {
    const button = document.createElement('button');
    button.textContent = i + 1;
    button.className = i === index ? 'selected' : '';
    button.onclick = () => go(i);
    return button;
  }));
  $('round').hidden = store.quiz.rounds.length < 2;
  $('round').replaceChildren(...store.quiz.rounds.map((r, i) => new Option(r.title || `Ronde ${i + 1}`, i)));
  $('round').value = store.roundIndex;
  $('hint').textContent = intro ? 'Spatie of → start de ronde' : playsAudio()
    ? `${isSingle() ? '' : 'A / B kiest · '}Spatie speelt of pauzeert · U onthult · ← → wisselt vraag`
    : 'Open de track in TIDAL, zet hem op de begintijd en start TIDAL en de timer samen (Spatie). De timer pauzeert TIDAL niet.  ☆ = voorbeeldtijd';
  showHeading(round().title);
  showIntro(intro ? introData() : null);
  for (const id of ['counter', 'heading']) $(id).hidden = intro;
  for (const element of [$('numbers'), document.querySelector('nav.host')]) element.hidden = intro;
  $('startRound').hidden = !intro;
  $('showIntro').hidden = intro || !hasIntro();
  updateDecks();
  answer();
}

function startRound() {
  intro = false;
  draw();
}

function go(target) {
  if (target < 0 || target >= questions().length) return;
  revealed = false;
  index = target;
  selected = 0;
  $('message').textContent = '';
  player.stop();
  draw();
}

$('next').onclick = () => go(index + 1);
$('prev').onclick = () => go(index - 1);
$('uncover').onclick = () => {
  revealed = !revealed;
  answer();
};
$('mode').onchange = () => {
  localStorage.setItem(MODE_KEY, getMode());
  $('mode').blur();
  player.stop();
  draw();
};
$('round').onchange = () => {
  store.roundIndex = +$('round').value;
  $('round').blur();
  index = 0;
  intro = hasIntro();
  go(0);
};
$('startRound').onclick = startRound;
$('showIntro').onclick = () => {
  intro = true;
  revealed = false;
  player.stop();
  draw();
};
$('aud').onclick = () => {
  if (!audienceWindow || audienceWindow.closed) {
    audienceWindow = window.open('audience.html', 'flipside-audience', 'popup,width=1080,height=760');
    if (!audienceWindow) return say('Sta pop-ups toe voor het publieksvenster.');
  }
  audienceWindow.focus();
};
$('edit').onclick = () => {
  if (!store.quiz || !confirm('De editor toont de antwoorden. Kijken de spelers alleen naar het publieksvenster?')) return;
  go(index);
  editedRound = round();
  editor.open();
  publish();
};

document.addEventListener('keydown', (event) => {
  if (!store.quiz || event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
  if (/INPUT|SELECT|TEXTAREA/.test(event.target.tagName)) return;
  const actions = editor.isOpen()
    ? editor.roundsOpen() ? {} : {
      ...editor.keys,
      a: () => editor.select(0),
      b: () => editor.select(1),
      arrowleft: () => editor.changeQuestion(index - 1),
      arrowright: () => editor.changeQuestion(index + 1),
    }
    : intro ? { ' ': startRound, arrowright: startRound } : {
      a: () => select(0),
      b: () => select(1),
      ' ': toggle,
      u: () => $('uncover').click(),
      arrowleft: () => go(index - 1),
      arrowright: () => go(index + 1),
    };
  const action = actions[event.key.toLowerCase()];
  if (action) {
    event.preventDefault();
    action();
  }
});

channel.onmessage = ({ data }) => {
  if (data.type === 'hello') publish();
};
window.addEventListener('pagehide', () => channel.postMessage({ type: 'bye' }));

setInterval(() => {
  if (!store.quiz) return;
  const ended = player.tick();
  if (editor.isOpen()) return editor.update(ended);
  if (ended && !playsAudio()) say('■  Tijd om TIDAL te pauzeren!');
  if (player.state.status === 'playing') {
    updateDecks();
    if (performance.now() - lastPublished > 500) publish();
  }
}, 25);

try {
  await loadQuiz();
  intro = hasIntro();
  draw();
} catch (error) {
  $('counter').textContent = 'Kan FlipSide.json niet laden';
  say(error.message);
}
