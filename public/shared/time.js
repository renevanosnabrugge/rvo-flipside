const pad = (value) => String(value).padStart(2, '0');

/** mm:ss */
export const formatClock = (seconds) => `${pad(Math.floor(seconds / 60))}:${pad(Math.floor(seconds % 60))}`;

/** mm:ss.t */
export function formatPrecise(seconds) {
  const tenths = Math.round(Math.max(0, seconds) * 10);
  return `${formatClock(Math.floor(tenths / 10))}.${tenths % 10}`;
}

/** mm:ss, with tenths only when needed */
export const formatPosition = (seconds) => formatPrecise(seconds).replace(/\.0$/, '');

/** Parses "75", "75,5" or "01:15". Returns NaN for invalid input. */
export function parseTime(text) {
  const value = String(text).trim().replace(',', '.');
  if (!/^(\d+:)?\d+(\.\d+)?$/.test(value)) return NaN;
  const parts = value.split(':').map(Number);
  if (parts.length === 1) return parts[0];
  return parts[1] < 60 ? parts[0] * 60 + parts[1] : NaN;
}

export const roundTenth = (seconds) => Math.round(seconds * 10) / 10;

/**
 * Returns the new { start, duration } after changing one value, or null when the result is invalid.
 * "start" moves the fragment (keeps the duration), "startKeepEnd" nudges only the IN point.
 */
export function changeFragment({ start, duration }, field, value) {
  const end = start + duration;
  const next = {
    start: field === 'start' || field === 'startKeepEnd' ? value : start,
    duration: { end: value - start, duration: value, startKeepEnd: end - value }[field] ?? duration,
  };
  next.start = roundTenth(next.start);
  next.duration = roundTenth(next.duration);
  const valid = next.start >= 0 && next.duration >= 0.1 && next.start + next.duration <= 86400;
  return valid ? next : null;
}
