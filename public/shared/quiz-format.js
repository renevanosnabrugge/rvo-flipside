// Shared by the server (validation) and the browser. Error messages are shown in the UI (Dutch).

// Register new round types here (Who Sampled Who, Guess the Intro, ...).
export const ROUND_TYPES = {
  'original-cover': {
    name: 'Twee nummers (origineel en cover)',
    sides: [
      { letter: 'A', label: 'Origineel' },
      { letter: 'B', label: 'Cover' },
    ],
  },
  single: {
    name: 'Eén nummer (raad artiest, titel, film…)',
    sides: [{ letter: '♪', label: 'Luister goed' }],
  },
};

/** Optional `layout` of a round; rounds without it use cassettes. */
export const LAYOUTS = { cassette: 'Cassettes', vinyl: 'Vinylplaten' };

/** Standard things to guess in a one-track round. Any other entry in `round.fields` is a custom field. */
export const FIELDS = { artist: 'Artiest', song: 'Titel', movie: 'Film', year: 'Jaar' };
export const DEFAULT_FIELDS = ['artist', 'song'];

export const roundFields = (round) => (round.fields?.length ? round.fields : DEFAULT_FIELDS);
export const fieldLabel = (field) => (Object.hasOwn(FIELDS, field) ? FIELDS[field] : field);
export const fieldValue = (track, field) =>
  (Object.hasOwn(FIELDS, field) ? track[field] : track.extra?.[field]) ?? '';

export function setFieldValue(track, field, value) {
  if (Object.hasOwn(FIELDS, field)) track[field] = value;
  else track.extra = { ...track.extra, [field]: value };
}

const DEFAULT_TYPE = 'original-cover';
const MAX_QUESTIONS = 500;

export const createTrack = () => ({
  artist: '', song: '', link: '', filename: '', start: 0, duration: 15, marked: false,
});

/** A track with `"swap": true` exchanges the A and B labels of its question; the tracks stay in place. */
export function sidesFor(type, question) {
  const { sides } = ROUND_TYPES[type];
  if (!question.some((track) => track.swap === true)) return sides;
  return sides.map((side, n) => ({ ...side, label: sides[sides.length - 1 - n].label }));
}

export const createQuestion = (type = DEFAULT_TYPE) => ROUND_TYPES[type].sides.map(createTrack);

const isBlank = (question) => question.every((track) =>
  !track.marked && !track.artist && !track.song && !track.link && !track.filename
  && !track.movie && !track.year && !Object.values(track.extra ?? {}).some(Boolean));

export const isEmptyRound = (round) => round.questions.every(isBlank);

/** Fills only what is still empty, so typed answers are never overwritten. */
export function fillTrack(track, info) {
  for (const key of ['artist', 'song', 'movie', 'year']) {
    if (info[key] && !track[key]) track[key] = info[key];
  }
}

/** Appends tracks as questions (two per question in a two-track round) and returns the created tracks. */
export function addTracks(round, infos) {
  const size = ROUND_TYPES[round.type].sides.length;
  if (isEmptyRound(round)) round.questions.length = 0;
  const added = [];
  for (let i = 0; i < infos.length && round.questions.length < MAX_QUESTIONS; i += size) {
    const question = createQuestion(round.type);
    infos.slice(i, i + size).forEach((info, n) => {
      question[n].link = info.link;
      fillTrack(question[n], info);
      added.push(question[n]);
    });
    round.questions.push(question);
  }
  if (!round.questions.length) round.questions.push(createQuestion(round.type));
  return added;
}

const isText = (value) => value === undefined || typeof value === 'string';

const isTrack = (track) =>
  !!track
  && ['artist', 'song', 'link', 'filename'].every((key) => typeof track[key] === 'string')
  && isText(track.movie) && isText(track.year)
  && (track.extra === undefined || Object.values(track.extra).every((value) => typeof value === 'string'))
  && Number.isFinite(track.start) && track.start >= 0
  && Number.isFinite(track.duration) && track.duration >= 0.1
  && track.start + track.duration <= 86400;

function checkRound(round, number) {
  if (!Object.hasOwn(ROUND_TYPES, round?.type)) throw new Error(`Ronde ${number}: onbekend rondetype.`);
  if (round.layout !== undefined && !Object.hasOwn(LAYOUTS, round.layout)) {
    throw new Error(`Ronde ${number}: onbekende layout.`);
  }
  const { sides } = ROUND_TYPES[round.type];
  const { questions, title, explanation, fields } = round;
  if (!isText(title) || !isText(explanation)
    || (fields !== undefined && !(Array.isArray(fields) && fields.every((field) => typeof field === 'string' && field)))) {
    throw new Error(`Ronde ${number}: ongeldige titel, uitleg of velden.`);
  }
  if (!Array.isArray(questions) || !questions.length || questions.length > MAX_QUESTIONS) {
    throw new Error(`Ronde ${number}: verwacht 1 tot ${MAX_QUESTIONS} vragen.`);
  }
  questions.forEach((question, index) => {
    if (!Array.isArray(question) || question.length !== sides.length || !question.every(isTrack)) {
      throw new Error(`Ronde ${number}, vraag ${index + 1} is ongeldig.`);
    }
  });
}

/** Accepts the original array format and the multi-round object format. */
export function parseQuiz(data) {
  if (Array.isArray(data)) {
    const round = { type: DEFAULT_TYPE, questions: data };
    checkRound(round, 1);
    return { rounds: [round] };
  }
  if (!Array.isArray(data?.rounds) || !data.rounds.length) throw new Error('Dit is geen FlipSide-quiz.');
  data.rounds.forEach((round, index) => checkRound(round, index + 1));
  return data;
}

/** A plain single Original vs Cover round is written back in the original array format. */
export function serializeQuiz(quiz) {
  const [round] = quiz.rounds;
  const isPlain = quiz.rounds.length === 1
    && round.type === DEFAULT_TYPE
    && Object.keys(round).every((key) => key === 'type' || key === 'questions')
    && Object.keys(quiz).every((key) => key === 'rounds');
  return isPlain ? round.questions : { version: 2, ...quiz };
}
