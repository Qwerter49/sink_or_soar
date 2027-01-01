/* Takes a player's saves along from the old web address (qwerter49.github.io/sink_or_soar/) to sinkorsoar.com.
   A browser keeps saves per web address, so the new address starts empty. The old address stays up, and this file does the two halves:
     old address   asks the new one whether it is open for this copy (/move.json, written by .github/workflows/pages.yml). If it is, the page goes
                   there with the saves in the address, after the #, which is never sent to a server.
     new address   writes the saves down before the game reads them. It asks first if this address already has progress of its own, or
                   if the player did not come from the old address, and takes them only once.
   The DEV copy (/dev/) and the game keep separate saves (app/dev-site.js), and each moves its own. Photos and recordings (IndexedDB,
   services/clip-store.js) are too big for an address and do not move.
   Must be the first script in index.html, before app/dev-site.js, so that it sees the keys as they are stored.
   Uses: nothing. Used by: index.html. Test: tests/move.cjs.
   To change: whether players are sent on is set in .github/workflows/pages.yml (move.json), not here. */
'use strict';
(() => {
  const OLD_HOST = 'qwerter49.github.io',
    OLD_FOLDER = '/sink_or_soar',
    NEW_HOST = 'sinkorsoar.com',
    TAG = '#move=',
    WAIT_MS = 4000; // a slower answer than this is ignored: the player may be flying by then
  // What the player would miss. A mere visit writes other keys (settings, an empty competition), and those don't count.
  const PROGRESS = /groundhorny\.(career|callsign|designs|best\.|arcade\.medal\.)/,
    isProgress = ([k, v]) => PROGRESS.test(k) || (/comp\./.test(k) && /"days":\s*\[\s*\{/.test(v));

  let saves;
  try {
    saves = window.localStorage; // throws when the browser blocks storage: then there is nothing to move
  } catch (e) {
    return;
  }
  if (!saves || window.top !== window) return; // (inside another page or app: it can't be sent on)

  const dev = location.pathname.includes('/dev/'),
    copy = dev ? 'dev' : 'main',
    prefix = dev ? 'dev:' : '',
    ours = k => k.startsWith(prefix) && /^(groundhorny|comp)\./.test(k.slice(prefix.length)),
    mine = () => Object.keys(saves).filter(ours);

  /* ---------- At the old address: send the player on ---------- */
  if (location.hostname === OLD_HOST) {
    const asked = Date.now();
    fetch(`https://${NEW_HOST}/move.json`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(open => {
        if (!open || open[copy] !== true || Date.now() - asked > WAIT_MS) return;
        const data = Object.fromEntries(mine().map(k => [k, saves.getItem(k)]));
        const path = location.pathname.replace(OLD_FOLDER, '') || '/';
        location.replace(`https://${NEW_HOST}${path}${location.search}${TAG}${encodeURIComponent(JSON.stringify(data))}`);
      })
      .catch(() => {}); // the new address can't be reached: play here
    return;
  }

  /* ---------- At the new address: take the saves in ---------- */
  if (location.hostname !== NEW_HOST || !location.hash.startsWith(TAG)) return;
  const packed = location.hash.slice(TAG.length);
  history.replaceState(null, '', location.pathname + location.search);
  const done = prefix + 'groundhorny.moved';
  if (saves.getItem(done)) return;
  let data;
  try {
    data = Object.entries(JSON.parse(decodeURIComponent(packed))).filter(([k, v]) => ours(k) && typeof v === 'string');
  } catch (e) {
    return; // cut short or damaged: the old address still has everything
  }
  if (!data.length) return; // nothing to move
  const here = mine().some(k => isProgress([k, saves.getItem(k)])),
    fromOld = document.referrer.startsWith(`https://${OLD_HOST}/`);
  const question = here
    ? 'You have saves here and at the old address.\n\nOK: use the ones from the old address (the ones here are replaced).\nCancel: keep the ones here.'
    : 'Bring in saved progress from a link?';
  try {
    if (!(here || !fromOld) || window.confirm(question)) {
      mine().forEach(k => saves.removeItem(k));
      data.forEach(([k, v]) => saves.setItem(k, v));
    }
    saves.setItem(done, new Date().toISOString());
  } catch (e) {
    /* no room, or storage blocked: not marked as done, so the next visit from the old address tries again */
  }
})();
