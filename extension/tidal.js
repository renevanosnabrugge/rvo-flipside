// Replaces the tab title, which would otherwise reveal the song.
const TITLE = 'Muziek';
const mask = () => {
  if (document.title !== TITLE) document.title = TITLE;
};
new MutationObserver(mask).observe(document.documentElement, { subtree: true, childList: true, characterData: true });
mask();
