// Reads TIDAL's public track and embed-playlist pages. No login; it depends on TIDAL's page layout.
import { trackUrl } from '../public/js/providers/tidalManual.js';

const PLAYLIST = /^https:\/\/(?:www\.|listen\.|embed\.)?tidal\.com\/(?:browse\/)?playlists?\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:[?#/].*)?$/i;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

const decode = (text) => text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (match, code) => {
  if (code[0] !== '#') return ENTITIES[code] ?? match;
  return String.fromCodePoint(Number(code[1].toLowerCase() === 'x' ? `0${code.slice(1)}` : code.slice(1)));
});

const textOf = (html) => decode(html.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();

const VERSION = /\s*(?:[([][^()[\]]*\b(?:remaster(?:ed)?|single version|radio edit)\b[^()[\]]*[)\]]|\s-\s[^-]*\b(?:remaster(?:ed)?|single version|radio edit)\b[^-]*$)/gi;
const FROM_TITLE = /\s*(?:[([]|-\s)\s*(?:(?:theme|music|song)\s+)?from\s+(?:the\s+)?(?:(?:motion picture|movie|film|(?:tv|television|netflix) series)\s+(?:soundtrack\s+)?)?["“']([^"”]+?)["”'](?:[^()[\]]*)[)\]]?/i;
const SOUNDTRACK = /soundtrack|motion picture|original score|music from/i;
const SOUNDTRACK_NOISE = [
  /\s*[([][^()[\]]*(?:soundtrack|motion picture|original score|music from)[^()[\]]*[)\]]/gi,
  /^(?:(?:original\s+)?(?:music|songs)\s+from\s+(?:and\s+inspired\s+by\s+)?(?:the\s+)?(?:(?:original\s+)?(?:motion picture|movie|film)\s+)?)/i,
  /\s*[-:]?\s*(?:the\s+)?(?:original\s+)?(?:(?:motion picture|movie|film)\s+)?(?:soundtrack|score)$/i,
];

/** Cleans a title and suggests a film from the title or a soundtrack album. */
export function describe(title, album = '') {
  const from = title.match(FROM_TITLE);
  const song = title.replace(FROM_TITLE, '').replace(VERSION, '').trim() || title;
  let movie = from?.[1].trim() ?? '';
  if (!movie && SOUNDTRACK.test(album)) {
    movie = SOUNDTRACK_NOISE.reduce((name, noise) => name.replace(noise, ''), album).trim();
  }
  return { song, movie };
}

export function parseTrackPage(html) {
  for (const [, json] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    let data;
    try { data = JSON.parse(json); } catch { continue; }
    if (data?.['@type'] !== 'MusicRecording' || typeof data.name !== 'string') continue;
    const year = html.match(/property="music:release_date" content="(\d{4})/)?.[1] ?? '';
    const artist = [data.byArtist ?? []].flat().map((entry) => entry.name).filter(Boolean).join(', ');
    return { ...describe(decode(data.name), decode(data.inAlbum?.name ?? '')), artist: decode(artist), year };
  }
  return null;
}

export function parsePlaylistPage(html) {
  return [...html.matchAll(/<list-item\b[^>]*\bproduct-id="(\d+)"[^>]*\bproduct-type="track"[^>]*>([\s\S]*?)<\/list-item>/g)]
    .map(([, id, body]) => {
      const slot = (name, tag = 'span') =>
        textOf(body.match(new RegExp(`<${tag} slot="${name}">([\\s\\S]*?)</${tag}>`))?.[1] ?? '');
      return {
        link: `https://tidal.com/track/${id}`,
        ...describe(slot('title')),
        artist: slot('artist'),
        length: slot('duration', 'time'),
      };
    });
}

export class LookupError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

/** Accepts only TIDAL track and playlist links; the requested address is always built here. */
export async function lookup(link, fetchPage = fetch) {
  const playlist = link.trim().match(PLAYLIST)?.[1];
  const track = playlist ? null : trackUrl(link);
  if (!playlist && !track) throw new LookupError('Dit is geen TIDAL-track- of playlistlink.', 400);

  const url = playlist ? `https://embed.tidal.com/playlists/${playlist}` : track;
  const response = await fetchPage(url, { signal: AbortSignal.timeout(15000) }).catch(() => null);
  if (!response?.ok) throw new LookupError('TIDAL kon dit niet leveren. Klopt de link en is de playlist openbaar?', 502);
  const html = await response.text();

  if (playlist) {
    const tracks = parsePlaylistPage(html);
    if (!tracks.length) throw new LookupError('Geen nummers gevonden. Staat de playlist op openbaar?', 502);
    return { tracks };
  }
  const info = parseTrackPage(html);
  if (!info) throw new LookupError('Geen gegevens gevonden op de TIDAL-pagina.', 502);
  return { tracks: [{ link: track, ...info }] };
}
