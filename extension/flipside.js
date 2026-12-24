// Runs on localhost and forwards TIDAL requests from FlipSide only.
if (document.title.startsWith('FlipSide')) {
  document.documentElement.dataset.flipsideTab = 'true';
  document.documentElement.dataset.flipsidePlayer = 'true';
  window.addEventListener('message', async (event) => {
    if (event.source !== window || event.origin !== window.location.origin) return;
    if (event.data?.type === 'flipside:open-tidal') chrome.runtime.sendMessage({ url: event.data.url });
    if (event.data?.type !== 'flipside:tidal') return;
    const { requestId, command } = event.data;
    let result;
    try {
      result = await chrome.runtime.sendMessage({ command });
    } catch {
      result = { error: 'De FlipSide-Tab-extensie is herladen. Ververs deze pagina.' };
    }
    window.postMessage({ type: 'flipside:tidal-result', requestId, result }, window.location.origin);
  });
}
