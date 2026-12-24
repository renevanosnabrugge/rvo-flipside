// Runs on localhost and forwards "open this track" requests from FlipSide only.
if (document.title.startsWith('FlipSide')) {
  document.documentElement.dataset.flipsideTab = 'true';
  window.addEventListener('message', (event) => {
    if (event.source !== window || event.origin !== window.location.origin) return;
    if (event.data?.type === 'flipside:open-tidal') chrome.runtime.sendMessage({ url: event.data.url });
  });
}
