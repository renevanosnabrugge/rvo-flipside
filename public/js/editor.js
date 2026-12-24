// The "Studio" dialog: fragment editor and question management.
import {
  createQuestion, fieldValue, FIELDS, fillTrack, parseQuiz, roundFields, serializeQuiz, setFieldValue, sidesFor,
} from '../shared/quiz-format.js';
import { changeFragment, formatPosition, formatPrecise, parseTime } from '../shared/time.js';
import { providers } from './providers/index.js';
import { openTidalTrack, trackUrl } from './providers/tidalManual.js';
import { createRounds, lookupTidal } from './rounds.js';
import { onSaveStatus, questions, round, saveQuiz, store } from './store.js';

const $ = (id) => document.getElementById(id);

export function createEditor({ player, getMode, getIndex, setIndex, onClose }) {
  let side = 0;
  let testing = false;

  const isOpen = () => $('settings').open;
  const track = () => questions()[getIndex()][side];
  const playsAudio = () => providers[getMode()].capabilities.playsAudio;
  const say = (text) => { $('saved').textContent = text; };

  onSaveStatus((text) => {
    say(text);
    if (!isOpen() && text.startsWith('⚠')) $('message').textContent = text;
  });

  function showTiming() {
    const { start, duration } = track();
    $('start').value = formatPosition(start);
    $('end').value = formatPosition(start + duration);
    $('dur').value = +duration.toFixed(1);
  }

  function showQuestions() {
    $('pick').replaceChildren(...questions().map((question, i) => new Option(
      `${i + 1} · ${question.at(-1).song || 'Nieuwe vraag'}   ${question.map((t) => (t.marked ? '✓' : '○')).join(' ')}`,
      i,
    )));
    $('pick').value = getIndex();
    $('remove').disabled = questions().length === 1;
    $('up').disabled = getIndex() === 0;
    $('down').disabled = getIndex() === questions().length - 1;
  }

  /** The answer fields; a one-track round shows the fields it asks for. */
  function showDetails() {
    const current = track();
    for (const key of ['artist', 'song', 'language', 'movie', 'year', 'link', 'filename']) $(key).value = current[key] ?? '';
    const single = round().type === 'single';
    const fields = single ? roundFields(round()) : [];
    $('languageBox').hidden = single;
    for (const key of ['movie', 'year']) $(`${key}Box`).hidden = !fields.includes(key);
    $('customFields').replaceChildren(...fields.filter((field) => !Object.hasOwn(FIELDS, field)).map((field) => {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.value = fieldValue(current, field);
      input.onchange = () => {
        setFieldValue(current, field, input.value.trim());
        saveQuiz();
      };
      label.append(field, input);
      return label;
    }));
  }

  async function autofill(target) {
    if (!trackUrl(target.link)) return;
    say('Gegevens ophalen uit TIDAL…');
    try {
      const [info] = await lookupTidal(target.link);
      fillTrack(target, info);
      await saveQuiz();
      if (target === track()) {
        showDetails();
        showQuestions();
      }
    } catch (error) {
      say(`⚠ ${error.message}`);
    }
  }

  async function showAudioFiles() {
    const names = await fetch('api/audio').then((response) => response.json()).catch(() => []);
    $('audioFiles').replaceChildren(...names.map((name) => new Option(name)));
    return new Set(names);
  }

  const loadTrack = () => player.load(getMode(), track(), side, { from: track().start });

  /** Stops playback and shows the selected track. */
  function edit(n = side) {
    side = Math.min(n, questions()[getIndex()].length - 1);
    testing = false;
    player.stop();
    const current = track();
    showQuestions();
    showTiming();
    const [a, b] = sidesFor(round().type, questions()[getIndex()]);
    $('ea').className = side ? '' : 'sel';
    $('eb').className = side ? 'sel' : '';
    $('ea').textContent = `${a.letter}\u00a0 ${a.label}`;
    $('eb').textContent = b ? `${b.letter}\u00a0 ${b.label}` : '';
    $('eb').hidden = !b;
    showDetails();
    say(current.marked ? '✓ Ingesteld' : '☆ Voorbeeldtijd');
    $('sync').value = formatPosition(current.start);
    $('syncbox').hidden = playsAudio();
    $('scrub').hidden = !playsAudio();
    $('scrub').value = 0;
    $('test').textContent = playsAudio() ? '▶ Test fragment' : '▶ Test timer';
    $('info').textContent = playsAudio()
      ? 'Luister en markeer het begin en einde. Sleep de schuif om te zoeken.'
      : 'Zet TIDAL en deze app naast elkaar. Start de klok tegelijk met de muziek. De klok leest TIDAL niet uit; zet hem na doorspoelen gelijk. Markeer met [ en ].';
    // Cue at the IN point, so seeking and listening start at the fragment. TIDAL is only cued on demand.
    if (!playsAudio() || (getMode() === 'local' && current.filename)) loadTrack();
  }

  function setTime(field, value) {
    const current = track();
    const next = changeFragment(current, field, value);
    if (!next) {
      showTiming();
      say('Controleer de tijden. Einde moet na begin liggen.');
      return;
    }
    Object.assign(current, next, { marked: true });
    showTiming();
    showQuestions();
    saveQuiz();
  }

  async function cue() {
    const { source, status } = player.state;
    if (source) return status !== 'loading';
    return loadTrack();
  }

  async function toggleListen() {
    if (player.state.status === 'playing') return player.pause();
    if (!(await cue())) return;
    testing = false;
    player.state.to = null;
    await player.resume();
  }

  async function test() {
    const current = track();
    testing = true;
    await player.play(getMode(), current, side, { from: current.start, to: current.start + current.duration });
    if (!playsAudio()) say('Alleen de klok loopt');
  }

  async function seekTo(seconds) {
    if (!(await cue())) return;
    testing = false;
    player.state.to = null;
    player.seek(seconds);
  }

  async function mark(field) {
    if (await cue()) setTime(field, player.getPosition());
  }

  function changeQuestion(index) {
    if (index < 0 || index >= questions().length) return;
    setIndex(index);
    edit(0);
  }

  function commit(index) {
    setIndex(index);
    edit(0);
    saveQuiz();
  }

  function move(offset) {
    const list = questions();
    const from = getIndex();
    const to = from + offset;
    if (to < 0 || to >= list.length) return;
    [list[from], list[to]] = [list[to], list[from]];
    setIndex(to);
    showQuestions();
    saveQuiz();
  }

  async function upload(files, assignToTrack) {
    const target = track();
    say('Audio kopiëren…');
    for (const file of files) {
      const response = await fetch(`api/audio/${encodeURIComponent(file.name)}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: file,
      });
      if (!response.ok) return say(`⚠ Kon ${file.name} niet opslaan.`);
    }
    const names = await showAudioFiles();
    if (assignToTrack) {
      target.filename = files[0].name;
      await saveQuiz();
    }
    if (target === track()) edit();
    const all = store.quiz.rounds.flatMap((r) => r.questions.flat());
    say(`✓ ${all.filter((t) => names.has(t.filename)).length} van ${all.length} fragmenten hebben audio`);
  }

  function choose(multiple) {
    $('files').multiple = multiple;
    $('files').value = '';
    $('files').click();
  }

  $('ea').onclick = () => edit(0);
  $('eb').onclick = () => edit(1);
  $('pick').onchange = () => changeQuestion(+$('pick').value);
  $('visit').onclick = () => {
    try { openTidalTrack(track().link); } catch (error) { say(error.message); }
  };
  for (const key of ['artist', 'song', 'language', 'movie', 'year', 'link', 'filename']) {
    $(key).onchange = () => {
      const target = track();
      target[key] = $(key).value.trim();
      if (key === 'filename' || key === 'link') edit();
      else showQuestions();
      saveQuiz();
      if (key === 'link') autofill(target);
    };
  }
  $('start').onchange = () => setTime('start', parseTime($('start').value));
  $('end').onchange = () => setTime('end', parseTime($('end').value));
  $('dur').onchange = () => setTime('duration', parseTime($('dur').value));
  for (const group of document.querySelectorAll('.steps')) {
    const { target } = group.dataset;
    group.onclick = (event) => {
      // The groups sit inside <label>, which would otherwise forward the click.
      event.preventDefault();
      const button = event.target.closest('button[data-step]');
      if (!button) return;
      const step = Number(button.dataset.step);
      const { start, duration } = track();
      if (target === 'position') seekTo(player.getPosition() + step);
      else if (target === 'start') setTime('startKeepEnd', Math.max(0, start + step));
      else if (target === 'end') setTime('end', start + duration + step);
      else setTime('duration', duration + step);
    };
  }
  $('markIn').onclick = () => mark('start');
  $('markOut').onclick = () => mark('end');
  $('syncBtn').onclick = async () => {
    const seconds = parseTime($('sync').value);
    if (!(seconds >= 0 && seconds < 86400)) return say('Ongeldige positie');
    await seekTo(seconds);
    say('Klok gelijkgezet');
  };
  $('listen').onclick = toggleListen;
  $('scrub').oninput = () => seekTo(+$('scrub').value);
  $('test').onclick = test;

  $('add').onclick = () => {
    questions().push(createQuestion(round().type));
    commit(questions().length - 1);
  };
  $('duplicate').onclick = () => {
    questions().splice(getIndex() + 1, 0, structuredClone(questions()[getIndex()]));
    commit(getIndex() + 1);
  };
  $('remove').onclick = () => {
    if (questions().length < 2 || !confirm('Deze vraag verwijderen?')) return;
    questions().splice(getIndex(), 1);
    commit(Math.min(getIndex(), questions().length - 1));
  };
  $('up').onclick = () => move(-1);
  $('down').onclick = () => move(1);

  $('attach').onclick = () => choose(false);
  $('many').onclick = () => choose(true);
  $('files').onchange = () => {
    const files = [...$('files').files];
    if (files.length) upload(files, !$('files').multiple);
  };
  $('export').onclick = () => {
    const link = document.createElement('a');
    const text = `${JSON.stringify(serializeQuiz(store.quiz), null, 2)}\n`;
    link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    link.download = 'FlipSide.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 3000);
  };
  $('import').onclick = () => {
    $('json').value = '';
    $('json').click();
  };
  $('json').onchange = async () => {
    const [file] = $('json').files;
    if (!file) return;
    try {
      const quiz = parseQuiz(JSON.parse((await file.text()).replace(/^\uFEFF/, '')));
      const count = quiz.rounds.reduce((total, r) => total + r.questions.length, 0);
      if (!confirm(`Alle vragen vervangen door ${count} vragen?`)) return;
      store.quiz = quiz;
      store.roundIndex = 0;
      commit(0);
      rounds.render();
    } catch (error) {
      say(`Ongeldige JSON: ${error.message}`);
    }
  };

  const roundsOpen = () => !$('roundsTab').hidden;
  const rounds = createRounds({
    onSelect() {
      player.stop();
      setIndex(0);
    },
    onTracks() {
      // Only redraw: reloading the track would interrupt the user.
      if (!roundsOpen()) {
        showQuestions();
        showDetails();
      }
    },
  });

  function showTab(name) {
    $('roundsTab').hidden = name !== 'rounds';
    $('questionsTab').hidden = name === 'rounds';
    $('tabRounds').className = name === 'rounds' ? 'sel' : '';
    $('tabQuestions').className = name === 'rounds' ? '' : 'sel';
    if (name === 'rounds') {
      player.stop();
      rounds.render();
    } else {
      edit(0);
    }
  }

  $('tabRounds').onclick = () => showTab('rounds');
  $('tabQuestions').onclick = () => showTab('questions');

  // Escape closes the dialog without blurring, which would lose an unsaved field.
  $('settings').addEventListener('cancel', () => document.activeElement?.blur());
  $('closeEdit').onclick = () => $('settings').close();
  $('settings').onclose = () => {
    testing = false;
    onClose();
  };

  return {
    isOpen,
    roundsOpen,
    open() {
      $('settings').showModal();
      showAudioFiles();
      showTab('questions');
    },
    select: edit,
    changeQuestion,
    keys: {
      '[': () => mark('start'),
      ']': () => mark('end'),
      ' ': toggleListen,
    },
    /** Called on every tick while the dialog is open. */
    update(ended) {
      const { status, source } = player.state;
      const position = player.getPosition();
      $('clock').textContent = formatPrecise(position);
      const duration = source?.getDuration();
      if (duration) {
        $('scrub').max = duration;
        $('scrub').value = position;
      }
      if (ended && testing) {
        testing = false;
        say(playsAudio() ? 'Test afgelopen' : 'Tijd om TIDAL te pauzeren');
      }
      const idle = playsAudio() ? '▶ Luister' : '▶ Start klok';
      const busy = playsAudio() ? 'Ⅱ Pauze' : 'Ⅱ Pauzeer klok';
      const label = status === 'playing' ? busy : idle;
      if ($('listen').textContent !== label) $('listen').textContent = label;
    },
  };
}
