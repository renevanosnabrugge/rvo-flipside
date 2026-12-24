// Shared by the server (validation) and the browser. Error messages are shown in the UI (Dutch).

// Register new round types here (Who Sampled Who, Guess the Intro, ...).
export const ROUND_TYPES = {
  'original-cover': {
    sides: [
      { letter: 'A', label: 'Origineel' },
      { letter: 'B', label: 'Cover' },
    ],
  },
};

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

const isTrack = (track) =>
  !!track
  && ['artist', 'song', 'link', 'filename'].every((key) => typeof track[key] === 'string')
  && Number.isFinite(track.start) && track.start >= 0
  && Number.isFinite(track.duration) && track.duration >= 0.1
  && track.start + track.duration <= 86400;

function checkRound(round, number) {
  if (!Object.hasOwn(ROUND_TYPES, round?.type)) throw new Error(`Ronde ${number}: onbekend rondetype.`);
  const { sides } = ROUND_TYPES[round.type];
  const { questions } = round;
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
