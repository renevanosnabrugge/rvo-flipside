// The "Rondes" tab of the Studio: manage rounds and load their tracks from TIDAL.
import {
  addTracks, createQuestion, DEFAULT_FIELDS, fieldLabel, FIELDS, fillTrack, isEmptyRound, LAYOUTS, ROUND_TYPES,
  roundFields,
} from '../shared/quiz-format.js';
import { round, saveQuiz, store } from './store.js';

const $ = (id) => document.getElementById(id);
const PARALLEL = 4;

export async function lookupTidal(link) {
  const response = await fetch(`api/tidal?link=${encodeURIComponent(link)}`);
  const body = await response.json();
  if (!response.ok) throw new Error(body.error);
  return body.tracks;
}

const element = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

const roundName = (r) => r.title || (r.type === 'single' ? 'Eén nummer' : 'Origineel vs Cover');

/** onSelect: the current round changed. onTracks: tracks of a round changed. */
export function createRounds({ onSelect, onTracks }) {
  let found = [];
  const say = (text) => { $('importStatus').textContent = text; };

  function showFound() {
    $('found').replaceChildren(...found.map((track, i) => element('label', { className: 'check' },
      element('input', { type: 'checkbox', checked: true, value: i }),
      element('span', { textContent: `${track.song} · ${track.artist}` }),
      element('small', { textContent: track.length ?? track.year ?? '' }),
    )));
    $('foundBox').hidden = !found.length;
    countSelected();
  }

  const selected = () => [...$('found').querySelectorAll('input:checked')].map((box) => found[box.value]);

  function countSelected() {
    const count = selected().length;
    $('addFound').textContent = `Voeg ${count} nummer${count === 1 ? '' : 's'} toe`;
    $('addFound').disabled = !count;
    $('allFound').checked = count === found.length;
  }

  function showFields() {
    const current = round();
    $('fieldsBox').hidden = current.type !== 'single';
    if (current.type !== 'single') return;
    const active = roundFields(current);
    const all = [...new Set([...Object.keys(FIELDS), ...active])];
    $('roundFields').replaceChildren(...all.map((field) => {
      const box = element('input', { type: 'checkbox', checked: active.includes(field) });
      box.onchange = () => {
        const next = all.filter((key) => (key === field ? box.checked : active.includes(key)));
        current.fields = next.length ? next : [...DEFAULT_FIELDS];
        showFields();
        saveQuiz();
      };
      return element('label', { className: 'check' }, box, element('span', { textContent: fieldLabel(field) }));
    }));
  }

  function render() {
    const current = round();
    $('roundList').replaceChildren(...store.quiz.rounds.map((r, i) => {
      const button = element('button', {
        type: 'button',
        className: i === store.roundIndex ? 'sel' : '',
        textContent: `${i + 1} · ${roundName(r)}  (${isEmptyRound(r) ? 0 : r.questions.length})`,
      });
      button.onclick = () => select(i);
      return button;
    }));
    $('roundUp').disabled = store.roundIndex === 0;
    $('roundDown').disabled = store.roundIndex === store.quiz.rounds.length - 1;
    $('roundRemove').disabled = store.quiz.rounds.length === 1;
    $('roundTitle').value = current.title ?? '';
    $('roundText').value = current.explanation ?? '';
    $('roundType').value = current.type;
    $('roundType').disabled = !isEmptyRound(current);
    $('typeHint').hidden = isEmptyRound(current);
    $('roundLayout').value = current.layout ?? 'cassette';
    showFields();
  }

  function select(index) {
    store.roundIndex = index;
    found = [];
    showFound();
    say('');
    onSelect();
    render();
  }

  function commit(index) {
    select(index);
    saveQuiz();
  }

  function move(offset) {
    const list = store.quiz.rounds;
    const from = store.roundIndex;
    const to = from + offset;
    if (to < 0 || to >= list.length) return;
    [list[from], list[to]] = [list[to], list[from]];
    commit(to);
  }

  /** Playlists only give title and artist; year and film come from each track page. */
  async function enrich(tracks) {
    const queue = [...tracks];
    let done = 0;
    let failed = 0;
    await Promise.all(Array.from({ length: PARALLEL }, async () => {
      for (let track = queue.shift(); track; track = queue.shift()) {
        try {
          const [info] = await lookupTidal(track.link);
          fillTrack(track, info);
        } catch {
          failed += 1;
        }
        done += 1;
        say(`Jaar en film ophalen… ${done}/${tracks.length}`);
      }
    }));
    await saveQuiz();
    say(`✓ ${tracks.length} nummers toegevoegd${failed ? `, bij ${failed} geen extra gegevens` : ''}. Controleer jaar en film, en markeer de fragmenten.`);
    onTracks();
    render();
  }

  async function load() {
    const links = $('importLinks').value.split(/\s+/).filter(Boolean);
    if (!links.length) return say('Plak eerst een TIDAL-link.');
    $('load').disabled = true;
    say('Laden uit TIDAL…');
    const target = round();
    const results = [];
    const errors = [];
    for (const link of links) {
      try {
        results.push(...await lookupTidal(link));
      } catch (error) {
        errors.push(`${link}: ${error.message}`);
      }
    }
    $('load').disabled = false;
    if (target !== round()) return;
    found = results;
    showFound();
    const capped = results.length === 50 ? ' Precies 50: mogelijk toont TIDAL niet de hele playlist.' : '';
    say(`${results.length} nummers gevonden.${capped}${errors.length ? ` ⚠ ${errors.join(' ')}` : ''}`);
  }

  $('roundType').replaceChildren(...Object.entries(ROUND_TYPES).map(([key, type]) => new Option(type.name, key)));
  $('roundType').onchange = () => {
    const current = round();
    if (!isEmptyRound(current)) return render();
    current.type = $('roundType').value;
    current.questions = [createQuestion(current.type)];
    commit(store.roundIndex);
  };
  $('roundLayout').replaceChildren(...Object.entries(LAYOUTS).map(([key, name]) => new Option(name, key)));
  $('roundLayout').onchange = () => {
    const layout = $('roundLayout').value;
    // The default is left out, so a plain quiz keeps the original file format.
    if (layout === 'cassette') delete round().layout;
    else round().layout = layout;
    saveQuiz();
  };
  $('roundTitle').onchange = () => {
    round().title = $('roundTitle').value.trim();
    render();
    saveQuiz();
  };
  $('roundText').onchange = () => {
    round().explanation = $('roundText').value.trim();
    saveQuiz();
  };
  $('addField').onclick = () => {
    const name = $('newField').value.trim();
    if (!name) return;
    const known = Object.keys(FIELDS).find((key) => FIELDS[key].toLowerCase() === name.toLowerCase());
    round().fields = [...new Set([...roundFields(round()), known ?? name])];
    $('newField').value = '';
    showFields();
    saveQuiz();
  };
  $('roundAdd').onclick = () => {
    store.quiz.rounds.push({
      type: 'single',
      title: `Ronde ${store.quiz.rounds.length + 1}`,
      explanation: '',
      fields: [...DEFAULT_FIELDS],
      questions: [createQuestion('single')],
    });
    commit(store.quiz.rounds.length - 1);
  };
  $('roundCopy').onclick = () => {
    store.quiz.rounds.splice(store.roundIndex + 1, 0, structuredClone(round()));
    commit(store.roundIndex + 1);
  };
  $('roundRemove').onclick = () => {
    if (store.quiz.rounds.length < 2 || !confirm(`Ronde "${roundName(round())}" met alle vragen verwijderen?`)) return;
    store.quiz.rounds.splice(store.roundIndex, 1);
    commit(Math.min(store.roundIndex, store.quiz.rounds.length - 1));
  };
  $('roundUp').onclick = () => move(-1);
  $('roundDown').onclick = () => move(1);
  $('load').onclick = load;
  $('found').onchange = countSelected;
  $('allFound').onchange = () => {
    for (const box of $('found').querySelectorAll('input')) box.checked = $('allFound').checked;
    countSelected();
  };
  $('addFound').onclick = () => {
    const tracks = selected();
    const added = addTracks(round(), tracks);
    const incomplete = added.filter((_, i) => tracks[i].year === undefined);
    found = [];
    showFound();
    $('importLinks').value = '';
    saveQuiz();
    onTracks();
    render();
    const skipped = tracks.length - added.length;
    if (incomplete.length) enrich(incomplete);
    else say(`✓ ${added.length} nummers toegevoegd${skipped ? `, ${skipped} niet (ronde is vol)` : ''}. Markeer nog de fragmenten.`);
  };

  return {
    render,
  };
}
