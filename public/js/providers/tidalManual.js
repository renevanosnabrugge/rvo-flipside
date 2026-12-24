// TIDAL is operated by hand in its own web player; FlipSide only keeps a clock alongside it.
const LINK = /^(?:https:\/\/(?:www\.|listen\.)?tidal\.com\/(?:browse\/)?track\/)?(\d+)(?:[?#/].*)?$/;

export function trackUrl(link) {
  const match = link.trim().match(LINK);
  return match ? `https://tidal.com/track/${match[1]}` : null;
}

/**
 * Reuses one TIDAL tab when the FlipSide-Tab extension is installed. A web page cannot do that
 * itself: TIDAL's Cross-Origin-Opener-Policy severs the window reference.
 */
export function openTidalTrack(link) {
  const url = trackUrl(link);
  if (!url) throw new Error('Voer een geldige TIDAL-tracklink in.');
  if (document.documentElement.dataset.flipsideTab) {
    window.postMessage({ type: 'flipside:open-tidal', url }, window.location.origin);
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export const tidalManualProvider = {
  id: 'tidal-manual',
  capabilities: { playsAudio: false },

  create() {
    let base = 0;
    let startedAt = null;
    const position = () => base + (startedAt === null ? 0 : (performance.now() - startedAt) / 1000);
    const pause = () => {
      base = position();
      startedAt = null;
    };
    return {
      load: async () => {},
      play: async () => { startedAt ??= performance.now(); },
      pause,
      seek(seconds) {
        base = seconds;
        if (startedAt !== null) startedAt = performance.now();
      },
      getPosition: position,
      getDuration: () => null,
      hasEnded: () => false,
      dispose: pause,
    };
  },
};
