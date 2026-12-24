// Provider-independent playback of at most one fragment at a time.
import { providers } from './providers/index.js';

export function createPlayer({ onChange, onError }) {
  const state = { source: null, side: null, status: 'idle', from: 0, to: null };

  function release() {
    state.source?.dispose();
    Object.assign(state, { source: null, side: null, status: 'idle', from: 0, to: null });
  }

  function fail(source, error) {
    if (state.source !== source) return;
    release();
    onChange();
    onError(error.message || 'Afspelen mislukt.');
  }

  /** Loads a track without playing it (used by the editor to seek before listening). */
  async function load(mode, track, side, { from = 0, to = null } = {}) {
    release();
    const source = providers[mode].create();
    Object.assign(state, { source, side, from, to, status: 'loading' });
    onChange();
    try {
      await source.load(track);
      if (state.source !== source) return false;
      const duration = source.getDuration();
      if (duration !== null && from >= duration) throw new Error('Het fragment begint na het einde van het bestand.');
      source.seek(from);
      state.status = 'paused';
      onChange();
      return true;
    } catch (error) {
      fail(source, error);
      return false;
    }
  }

  async function resume() {
    const { source } = state;
    if (!source) return;
    try {
      state.status = 'playing';
      onChange();
      await source.play(state.to);
    } catch (error) {
      fail(source, error);
    }
  }

  async function play(mode, track, side, range) {
    if (await load(mode, track, side, range)) await resume();
  }

  function pause() {
    if (state.status === 'loading') release();
    else if (state.status === 'playing') {
      state.source.pause();
      state.status = 'paused';
    }
    onChange();
  }

  function seek(seconds) {
    if (!state.source) return;
    const duration = state.source.getDuration();
    state.source.seek(Math.max(0, duration === null ? seconds : Math.min(seconds, duration)));
    if (state.status === 'ended') state.status = 'paused';
    onChange();
  }

  /** Ends the fragment when the OUT point is reached. Returns true when that happens. */
  function tick() {
    if (state.status !== 'playing') return false;
    const { source, to } = state;
    if (!source.hasEnded() && (to === null || source.getPosition() < to)) return false;
    source.pause();
    state.status = 'ended';
    onChange();
    return true;
  }

  return {
    state,
    load,
    play,
    resume,
    pause,
    seek,
    tick,
    stop() {
      release();
      onChange();
    },
    getPosition: () => state.source?.getPosition() ?? 0,
  };
}
