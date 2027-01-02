/* The big files that the game loads by itself and that seldom change (maps, mountain photos, music): downloaded once, then used from the
   browser's own cache, also after the game was updated.
   Every other file gets the build behind its address (SW.fresh, util/util.js), so an update downloads it again. These get a mark made from their
   own content instead (SW.fileMarks in world/worlds/site-cards.js, written by tools/make-site-cards.cjs): the address changes only when the file
   does, and the browser is told to use its copy however old it is ("force-cache"). Nothing has to be cleaned up: the browser throws
   out what has not been used for long when its cache is full, and the player's saves are somewhere else.
   Every copy is checked against its mark. When one doesn't match (the web server was still sending the old file in the minute after an update),
   the file is asked for under a second address, which no cache on the way knows yet, so a wrong copy is never what a device goes on using.
     SW.keptFile(file, { signal, onBytes })  the file's bytes (a Uint8Array). signal: gives it up; onBytes(n): called for every n bytes that come
     SW.keptFile.updated                     true once the server had only another copy: the game was updated after this page was opened (ui/menus.js)
     SW.fileMark(bytes)                      the mark of a file's content, also used by the tool
   A file without a mark (a page that doesn't load site-cards.js) is fetched as the others are.
   `npm run check` fails when a marked file changed and its mark did not: run `npm run site-cards` then.
   Uses: util/util.js (SW.fresh), world/worlds/site-cards.js. Used by: world/world-files.js, ui/menus.js, audio/music.js, render/ultra/alps.js,
     render/ultra/alps-towns.js, tools/file-marks.cjs. Test: npm run kept-files. */
(function () {
  'use strict';
  const SW = (window.SW = window.SW || {});

  // 53 bits of the content, as text (cyrb53)
  SW.fileMark = bytes => {
    let a = 0xdeadbeef,
      b = 0x41c6ce57;
    for (let i = 0; i < bytes.length; i++) {
      a = Math.imul(a ^ bytes[i], 2654435761);
      b = Math.imul(b ^ bytes[i], 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  };

  async function bytesOf(address, cache, { signal, onBytes }) {
    const answer = await fetch(address, { signal, cache });
    if (!answer.ok) throw new Error(`${address}: ${answer.status}`);
    if (!onBytes || !answer.body || !answer.body.getReader) return new Uint8Array(await answer.arrayBuffer()); // (an older browser: no progress inside a file)
    const reader = answer.body.getReader(),
      pieces = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      pieces.push(value);
      size += value.length;
      onBytes(value.length);
    }
    const all = new Uint8Array(size);
    let at = 0;
    for (const p of pieces) {
      all.set(p, at);
      at += p.length;
    }
    return all;
  }

  SW.keptFile = async (file, on = {}) => {
    const mark = (SW.fileMarks || {})[file];
    if (!mark) return bytesOf(file + SW.fresh, 'default', on);
    const second = `${file}?v=${mark}-2`;
    let bytes;
    for (const [address, cache] of [
      [`${file}?v=${mark}`, 'force-cache'],
      [second, 'force-cache'],
      [second, 'reload']
    ]) {
      bytes = await bytesOf(address, cache, on);
      if (SW.fileMark(bytes) === mark) return bytes;
    }
    SW.keptFile.updated = true;
    console.warn(`${file} is not the one this build was made with`);
    return bytes;
  };
})();
