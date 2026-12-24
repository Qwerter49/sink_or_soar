/* Level editor, first part: runs right after site-edits.js, so the first world load already has the edits kept in this browser. */
'use strict';
SW.siteEdits.editor = true;
try {
  for (const k of Object.keys(SW.worlds)) { const L = JSON.parse(localStorage.getItem('sosEditor.v1.' + k) || 'null'); if (L && L.doc && !SW.siteEdits.check(L.doc)) SW.siteEdits.data[k] = L.doc; }
  localStorage.setItem('groundhorny.mode', 'free');
} catch (e) { /* nothing kept, or storage blocked */ }
