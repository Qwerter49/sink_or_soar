/* The world files (Lookout, Henson's Gap, the ground between them and their map data) and when they load.
   Together they are about 2.6 MB of the game's 3.5 MB, so they are loaded in one of two ways:
     - Computers: right here, as ordinary scripts in the listed order, while the page loads. The menu has the live world behind it.
     - Phones (SW.STILL_MENU, src/util/util.js): not at start-up. The menu works from a small summary of the two sites (site-cards.js), and
       the files are downloaded and run the first time a flight is launched, by SW.worldFiles.get(), called from ensureWorld (src/ui/menus.js).
   Every flight needs all of them, whichever site is picked: the two sites share one map of the valley (worlds/joined.js), each built on the
   other's ground, and the thermals between them reach Lookout's Point Park course (worlds/valley-thermals.js).

   How get() works, and how to change it:
     1. Download: up to PARALLEL files at a time, as text. The progress counts the bytes that have arrived. A file that brings nothing for
        STALL_MS is given up, and the whole get() fails with an error whose `why` is 'download' (or 'stopped' after stop()). What did arrive
        is kept, so trying again only fetches the rest.
     2. Run: only when every file is here, one after the other in the listed order, with a pause between them so the loading screen can draw.
        The order is therefore as safe as with script tags, and a weak signal can never leave half a map behind.
   Adding a world file: put it in FILES where it belongs in the order (data before the world that reads it), then run
   `node tools/make-site-cards.cjs` so that its size counts in the progress.
   Uses: util/util.js, world/worlds/site-cards.js (phones; it also holds the file sizes).
   Used by: index.html, ui/menus.js, app/still-menu.js, tests/harness.cjs, tests/playtest/playtest.cjs, tools/make-site-cards.cjs.
*/
(function () {
  'use strict';
  const FOLDER = 'src/world/worlds/';
  const FILES = [
    'site-air.js',
    'site-parts.js',
    'lookout-data.js',
    'region-data.js',
    'lookout-hidem.js',
    'lookout-hidem2.js',
    'lookout-lz.js',
    'open-data/lookout-detail.js',
    'open-data/cloudland-detail.js',
    'open-data/covenant-detail.js',
    'open-data/pointpark-detail.js',
    'open-data/backl-detail.js',
    'open-data/backs-detail.js',
    'open-data/backm-detail.js',
    'open-data/backn-detail.js',
    'lookout.js',
    'open-data/hvalley-detail.js',
    'open-data/hridge-detail.js',
    'open-data/hlaunch-detail.js',
    'hensons-data.js',
    'hensons-lz-data.js',
    'hensons.js',
    'joined.js',
    'valley-thermals.js'
  ].map(f => FOLDER + f);
  const PARALLEL = 4, // downloads at the same time: more gains little on a phone and makes each one slower
    STALL_MS = 20000; // no new bytes for this long: that download is given up

  const texts = new Map(); // file -> its text, downloaded and not run yet
  let ran = 0, // how many of FILES have run
    stopper = null, // ends the downloads under way
    going = null, // the get() under way
    lateFrom = 0; // SW.worldHooks from here on were registered by world files that loaded late
  /* World files register building steps (SW.worldHooks, see loadWorld in engine-world.js), which run in the order they were registered.
     Loaded late, theirs would come after the steps of the files that follow them in index.html, so they are moved back to this place. */
  const hookPlace = (SW.worldHooks = SW.worldHooks || []).length;

  const failure = (why, message) => Object.assign(new Error(message), { why });

  // One file's text. onBytes(n) is told of every n bytes that arrive.
  async function download(file, stopped, onBytes) {
    const one = new AbortController(),
      stop = () => one.abort();
    let timer = setTimeout(stop, STALL_MS);
    stopped.addEventListener('abort', stop);
    try {
      const answer = await fetch(file, { signal: one.signal });
      if (!answer.ok) throw failure('download', `${file}: ${answer.status}`);
      if (!answer.body || !answer.body.getReader) return await answer.text(); // (an older browser: no progress inside a file)
      const reader = answer.body.getReader(),
        decoder = new TextDecoder();
      let text = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return text + decoder.decode();
        text += decoder.decode(value, { stream: true });
        onBytes(value.length);
        clearTimeout(timer);
        timer = setTimeout(stop, STALL_MS);
      }
    } finally {
      clearTimeout(timer);
      stopped.removeEventListener('abort', stop);
    }
  }

  // Every file that is not here yet. onPart(0..1) is told how much of all the bytes has arrived.
  async function downloadAll(onPart) {
    const sizes = SW.worldFileSizes || {},
      size = f => sizes[f] || 50000,
      total = FILES.reduce((sum, f) => sum + size(f), 0),
      came = new Map(FILES.map(f => [f, texts.has(f) ? size(f) : 0])),
      report = () => onPart(Math.min(1, [...came.values()].reduce((a, b) => a + b, 0) / total)),
      queue = FILES.filter(f => !texts.has(f)).sort((a, b) => size(b) - size(a)); // the big ones first, so no long one is left at the end
    stopper = new AbortController();
    const mine = stopper;
    report();
    async function worker() {
      while (queue.length) {
        const f = queue.shift();
        const text = await download(f, mine.signal, n => {
          came.set(f, Math.min(size(f), came.get(f) + n));
          report();
        });
        texts.set(f, text);
        came.set(f, size(f));
        report();
      }
    }
    try {
      await Promise.all(Array.from({ length: PARALLEL }, worker));
    } catch (e) {
      const byPlayer = mine.signal.aborted;
      mine.abort(); // one failed: end the others too
      throw byPlayer ? failure('stopped', 'stopped') : e.why ? e : failure('download', String(e && e.message));
    }
  }

  // Run the files in order. A script element with the text in it runs at once, in the page's shared scope, like any other script here.
  async function runAll(onFile) {
    while (ran < FILES.length) {
      onFile(ran, FILES.length);
      await new Promise(next => setTimeout(next, 0)); // let the screen draw
      const s = document.createElement('script');
      s.textContent = texts.get(FILES[ran]) + '\n//# sourceURL=' + FILES[ran];
      document.head.append(s);
      s.remove();
      texts.delete(FILES[ran]);
      ran++;
    }
    const late = SW.worldHooks.splice(lateFrom);
    SW.worldHooks.splice(hookPlace, 0, ...late);
  }

  SW.worldFiles = {
    list: FILES,
    ready: () => ran === FILES.length,
    /* Resolves when the world files have run. on: { download(0..1), run(files done, files in all) }. */
    get(on) {
      if (SW.worldFiles.ready()) return Promise.resolve();
      if (!going) {
        if (!ran) lateFrom = SW.worldHooks.length;
        const mine = (going = downloadAll(on.download)
          .then(() => runAll(on.run))
          .finally(() => {
            if (going === mine) going = null;
          }));
      }
      return going;
    },
    // Give up the downloads under way (BACK on the loading screen). What has arrived is kept.
    stop() {
      if (stopper) stopper.abort();
      going = null; // a launch pressed right after BACK starts afresh
    }
  };

  if (SW.STILL_MENU) document.write(`<script src="${FOLDER}site-cards.js"><\/script>`);
  else {
    ran = FILES.length;
    document.write(FILES.map(f => `<script src="${f}"><\/script>`).join('\n'));
  }
})();
