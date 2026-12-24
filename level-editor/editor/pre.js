/* The editor's first part: runs right after the edit layer, so the first world load already has the edits kept in this browser.
   Uses: src/world/site-edits.js. Used by: editor/page.mjs. */
'use strict';
SW.siteEdits.editor = true;
try {
  for (const site of Object.keys(SW.worlds)) {
    const kept = JSON.parse(localStorage.getItem('sosEditor.v1.' + site) || 'null');
    if (kept && kept.doc && !SW.siteEdits.check(kept.doc)) SW.siteEdits.data[site] = kept.doc;
  }
  localStorage.setItem('groundhorny.mode', 'free'); // (test flights start in free flight; own-saves.js keeps it out of the game's saves)
} catch (e) {
  /* nothing kept, or storage blocked */
}
