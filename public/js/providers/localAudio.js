/** Plays files from the audio/ folder. Supports automatic fragment playback and seeking. */
export const localAudioProvider = {
  id: 'local',
  capabilities: { playsAudio: true },

  create() {
    const audio = new Audio();
    return {
      load(track) {
        if (!track.filename) return Promise.reject(new Error('Koppel eerst een audiobestand via Instellen.'));
        return new Promise((resolve, reject) => {
          audio.onloadedmetadata = () => resolve();
          audio.onerror = () => reject(new Error('Audiobestand niet gevonden of niet afspeelbaar (map audio).'));
          audio.src = `api/audio/${encodeURIComponent(track.filename)}`;
        });
      },
      play: () => audio.play(),
      pause: () => audio.pause(),
      seek(seconds) { audio.currentTime = seconds; },
      getPosition: () => audio.currentTime,
      getDuration: () => (Number.isFinite(audio.duration) ? audio.duration : null),
      hasEnded: () => audio.ended,
      dispose() {
        audio.onerror = null;
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      },
    };
  },
};
