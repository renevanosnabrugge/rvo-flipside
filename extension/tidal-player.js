// Plays and stops a fragment in the signed-in TIDAL web player, using the page's own controls.
(() => {
  const PLAY = '[data-test="play"]';
  const PAUSE = '[data-test="pause"]';
  const trackRow = (id) => `[data-test="tracklist-row"][data-track-id="${id}"]`;
  const inPlayerBar = (id) => [...document.querySelectorAll('[data-test="footer-player"] a[href*="/track/"]')]
    .some((link) => new RegExp(`/track/${id}(?!\\d)`).test(link.href));

  let generation = 0; // Every cue or pause cancels whatever is still in progress.
  let cued = null; // { id, element, src }
  let stopAt = null;
  let done = false;
  let timer;

  const mediaElements = () => [...document.querySelectorAll('video, audio')];
  const current = () => (cued?.element.isConnected && cued.element.currentSrc === cued.src ? cued.element : null);
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function halt() {
    clearTimeout(timer);
    document.querySelector(PAUSE)?.click();
    for (const element of mediaElements()) element.pause();
  }

  async function waitFor(find, run, timeout) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      if (run !== generation) throw new Error('Geannuleerd.');
      const found = find();
      if (found) return found;
      await sleep(100);
    }
    return null;
  }

  async function cue(id) {
    const run = ++generation;
    stopAt = null;
    done = false;
    halt();
    if (cued?.id === id && current()) return status();
    cued = null;

    const path = `/track/${id}`;
    // A track that is already loaded has no play button in its row; the player bar starts it.
    if (inPlayerBar(id)) {
      document.querySelector(PLAY)?.click();
    } else {
      let navigated = 0;
      const row = await waitFor(() => {
        const there = location.pathname.endsWith(path);
        // Repeated because a player that is still starting up may redirect to its home page.
        if (!there && Date.now() - navigated > 3000) {
          navigated = Date.now();
          history.pushState({}, '', path);
          window.dispatchEvent(new PopStateEvent('popstate', { state: {} }));
        }
        return there && document.querySelector(trackRow(id));
      }, run, 12000);
      if (!row) {
        const error = new Error('Track niet gevonden in TIDAL. Ben je ingelogd in het TIDAL-venster?');
        error.code = 'no-row';
        throw error;
      }
      const button = row.querySelector('[data-test="play-button"]');
      if (button) button.click();
      else row.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    }
    const element = await waitFor(
      () => mediaElements().find((media) => !media.paused && media.duration > 0),
      run,
      10000,
    );
    if (!element) throw new Error('TIDAL start niet. Klik één keer in het TIDAL-venster en druk opnieuw op Play.');
    halt();
    cued = { id, element, src: element.currentSrc };
    return status();
  }

  /** Stops at the OUT point here, because timers in the hidden FlipSide window may be throttled. */
  function watch() {
    clearTimeout(timer);
    if (stopAt === null) return;
    const element = current();
    if (!element || element.ended || element.currentTime >= stopAt - 0.02) {
      stopAt = null;
      done = true;
      halt();
    } else if (!element.paused) {
      timer = setTimeout(watch, Math.min(250, (stopAt - element.currentTime) * 1000));
    }
  }

  async function play(to) {
    const run = generation;
    const element = current();
    if (!element) throw new Error('De track is niet meer geladen in TIDAL. Druk opnieuw op Play.');
    stopAt = to;
    done = false;
    document.querySelector(PLAY)?.click();
    if (!await waitFor(() => !element.paused, run, 1000)) {
      await element.play().catch(() => {
        throw new Error('TIDAL start niet. Klik één keer in het TIDAL-venster en druk opnieuw op Play.');
      });
    }
    watch();
    return status();
  }

  function status() {
    const element = current();
    if (!element) return { lost: true };
    return { position: element.currentTime, duration: element.duration, playing: !element.paused, done };
  }

  const actions = {
    cue: ({ id }) => cue(id),
    play: ({ to }) => play(to),
    pause() {
      generation += 1;
      stopAt = null;
      halt();
      return status();
    },
    seek({ position }) {
      stopAt = null;
      done = false;
      const element = current();
      if (element) element.currentTime = position;
      return status();
    },
    status,
  };

  // The end of a track would otherwise roll on into the next one.
  document.addEventListener('ended', () => { if (stopAt !== null) watch(); }, true);
  document.addEventListener('timeupdate', () => { if (stopAt !== null) watch(); }, true);

  chrome.runtime.onMessage.addListener((command, sender, respond) => {
    Promise.resolve()
      .then(() => actions[command.action](command))
      .then(respond, (error) => respond({ error: error.message, code: error.code }));
    return true;
  });
})();
