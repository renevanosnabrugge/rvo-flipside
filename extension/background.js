const TIDAL = ['https://tidal.com/*', 'https://listen.tidal.com/*'];
const WEB_PLAYER = 'https://tidal.com/';

let playerTabId = null;

async function findPlayerTab() {
  const tabs = await chrome.tabs.query({ url: TIDAL });
  return tabs.find((tab) => tab.id === playerTabId) ?? tabs[0];
}

async function loaded(tabId) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    if ((await chrome.tabs.get(tabId)).status === 'complete') return;
  }
  throw new Error('TIDAL laadt niet.');
}

/** Forwards a playback command to the TIDAL tab. Only cueing opens or reloads that tab. */
async function control(command) {
  const cueing = command.action === 'cue';
  let tab = await findPlayerTab();
  if (!tab) {
    if (!cueing) return { lost: true };
    // Not focused: the player window would show the players which song this is.
    [tab] = (await chrome.windows.create({ url: WEB_PLAYER, focused: false })).tabs;
    await loaded(tab.id);
  }
  playerTabId = tab.id;
  // Muting the tab hides the intro while cueing. Muting the media element itself would make
  // the browser pause it in a background window.
  const muteWhileCueing = cueing && !tab.mutedInfo?.muted;
  if (muteWhileCueing) await chrome.tabs.update(tab.id, { muted: true });
  try {
    return await deliver(tab.id, command);
  } finally {
    if (muteWhileCueing) await chrome.tabs.update(tab.id, { muted: false });
  }
}

async function deliver(tabId, command) {
  const cueing = command.action === 'cue';
  const send = () => chrome.tabs.sendMessage(tabId, command);
  let result;
  try {
    result = await send();
  } catch (error) {
    if (!cueing) return { lost: true };
    // The tab was opened before the extension was (re)loaded.
    await chrome.tabs.reload(tabId);
    await loaded(tabId);
    result = await send();
  }
  if (cueing && result?.code === 'no-row') {
    // The tab may show a public share page instead of the web player.
    await chrome.tabs.update(tabId, { url: WEB_PLAYER });
    await loaded(tabId);
    result = await send();
  }
  return result;
}

chrome.runtime.onMessage.addListener(({ url, command }, sender, respond) => {
  if (command) {
    if (command.action === 'cue' && !/^\d+$/.test(command.id)) return;
    control(command).then(respond, (error) => respond({ error: error.message }));
    return true;
  }
  if (!/^https:\/\/tidal\.com\/track\/\d+$/.test(url)) return;
  chrome.tabs.query({ url: TIDAL }).then(async ([tab]) => {
    // A separate window keeps the music player away from the audience screen.
    if (!tab) return chrome.windows.create({ url });
    await chrome.tabs.update(tab.id, { url, active: true });
    return chrome.windows.update(tab.windowId, { focused: true });
  });
});
