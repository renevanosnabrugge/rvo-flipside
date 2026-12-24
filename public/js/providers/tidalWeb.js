// Plays fragments in the signed-in TIDAL web player through the FlipSide-Tab extension.
import { trackUrl } from './tidalManual.js';

let lastRequest = 0;

function request(command) {
  if (!document.documentElement.dataset.flipsidePlayer) {
    return Promise.reject(new Error('Installeer of herlaad de FlipSide-Tab-extensie (zie README) en ververs deze pagina.'));
  }
  const requestId = ++lastRequest;
  return new Promise((resolve, reject) => {
    const finish = (result) => {
      clearTimeout(timeout);
      window.removeEventListener('message', receive);
      if (!result || result.error) reject(new Error(result?.error || 'Geen antwoord van TIDAL.'));
      else resolve(result);
    };
    const receive = ({ source, data }) => {
      if (source === window && data?.type === 'flipside:tidal-result' && data.requestId === requestId) finish(data.result);
    };
    const timeout = setTimeout(finish, 60000);
    window.addEventListener('message', receive);
    window.postMessage({ type: 'flipside:tidal', requestId, command }, window.location.origin);
  });
}

export const tidalWebProvider = {
  id: 'tidal',
  capabilities: { playsAudio: true },

  create() {
    let status = { position: 0, duration: null, playing: false, done: false };
    let receivedAt = 0;
    let version = 0; // Discards replies that were overtaken by a newer command.
    let poll;

    function update(next) {
      status = next.lost ? { ...status, playing: false, done: true } : next;
      receivedAt = performance.now();
      if (!status.playing) clearInterval(poll);
    }
    // Extrapolates between replies, but not far, in case TIDAL is buffering.
    const position = () => status.position
      + (status.playing ? Math.min(performance.now() - receivedAt, 1000) / 1000 : 0);

    function pause() {
      version += 1;
      clearInterval(poll);
      status = { ...status, position: position(), playing: false };
      request({ action: 'pause' }).catch(() => {});
    }

    return {
      async load(track) {
        const id = trackUrl(track.link)?.split('/').pop();
        if (!id) throw new Error('Voer een geldige TIDAL-tracklink in via Instellen.');
        const started = version;
        const next = await request({ action: 'cue', id });
        if (started === version) update(next);
      },
      async play(to) {
        const started = ++version;
        const next = await request({ action: 'play', to });
        if (started !== version) return;
        update(next);
        clearInterval(poll);
        poll = setInterval(async () => {
          const asked = version;
          const latest = await request({ action: 'status' }).catch(() => ({ lost: true }));
          if (asked === version) update(latest);
        }, 250);
      },
      pause,
      seek(seconds) {
        version += 1;
        status = { ...status, position: seconds, done: false };
        receivedAt = performance.now();
        request({ action: 'seek', position: seconds }).catch(() => {});
      },
      getPosition: position,
      getDuration: () => status.duration,
      hasEnded: () => status.done,
      dispose: pause,
    };
  },
};
