import { renderDecks, showAnswers, showHeading, showIntro, updateDeck } from './decks.js';
import { CHANNEL } from './sync.js';

const channel = new BroadcastChannel(CHANNEL);
const counter = document.getElementById('counter');
let state = null;
let rendered = '';

channel.onmessage = ({ data }) => {
  if (data.type === 'bye') {
    state = null;
    rendered = '';
    document.getElementById('cards').innerHTML = '';
    showIntro(null);
    showHeading('');
    counter.textContent = 'Wachten op de quizmaster…';
    return;
  }
  if (data.type !== 'state') return;
  state = data;
  counter.textContent = data.counter;
  // During the intro the round title is shown large instead of the heading.
  document.getElementById('heading').hidden = !!data.intro;
  counter.hidden = !!data.intro;
  showHeading(data.title);
  showIntro(data.intro);
  const key = JSON.stringify([data.counter, data.layout, data.decks]);
  if (key !== rendered) {
    rendered = key;
    renderDecks(data.decks, { layout: data.layout });
  }
  showAnswers(data.decks, data.answers);
  draw();
};

// The progress is interpolated here, so it stays smooth when the quizmaster tab is in the background.
function draw() {
  if (!state) return;
  const { active, running, elapsed, sentAt, decks } = state;
  decks.forEach((deck, n) => {
    const isActive = active === n;
    const now = isActive ? elapsed + (running ? (Date.now() - sentAt) / 1000 : 0) : 0;
    updateDeck(n, {
      duration: deck.duration,
      elapsed: now,
      live: isActive,
      running: isActive && running && now < deck.duration,
    });
  });
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen();
}

document.getElementById('fullscreen').onclick = toggleFullscreen;
document.addEventListener('dblclick', (event) => {
  if (!event.target.closest('button')) toggleFullscreen();
});
document.addEventListener('keydown', (event) => {
  if (event.key.toLowerCase() === 'f' && !event.ctrlKey && !event.metaKey) toggleFullscreen();
});

setInterval(draw, 60);
channel.postMessage({ type: 'hello' });
