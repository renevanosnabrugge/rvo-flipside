const TIDAL = ['https://tidal.com/*', 'https://listen.tidal.com/*'];

chrome.runtime.onMessage.addListener(({ url }) => {
  if (!/^https:\/\/tidal\.com\/track\/\d+$/.test(url)) return;
  chrome.tabs.query({ url: TIDAL }).then(async ([tab]) => {
    // A separate window keeps the music player away from the audience screen.
    if (!tab) return chrome.windows.create({ url });
    await chrome.tabs.update(tab.id, { url, active: true });
    return chrome.windows.update(tab.windowId, { focused: true });
  });
});
