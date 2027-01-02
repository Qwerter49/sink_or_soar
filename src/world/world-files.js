/* The world files (Lookout, Henson's Gap, the ground between them and their map data) and when they load.
   Together they are about 2.6 MB of the game's 3.5 MB, so they do not load at start-up (SW.STILL_MENU, src/util/util.js): the menu works from
   a small summary of the two sites (site-cards.js), and the files are run the first time a flight is launched, by SW.worldFiles.get(), called
   from ensureWorld (src/ui/menus.js). When they are downloaded:
     - Phones: at that launch, so a phone that only opens the menu spends no data on them.
     - Computers: at the launch as well. ahead() (fetch while the menu is open) is not called at start-up, so the main menu and the
       training hills download nothing; the career's mountain briefing starts the launch that brings Lookout in.
   Two kinds of page load them right here instead, as ordinary scripts in the listed order: one that shows the live world behind the menu
   (?menu=live, index.html), and the game opened from the disk (file://), where a browser does not let a page fetch files.
   A flight needs the files of its site (FILES_OF). Lookout and Henson's Gap have one list between them: they share one map of the valley
   (worlds/joined.js), each built on the other's ground, and the thermals between them reach Lookout's Point Park course
   (worlds/valley-thermals.js). The training hills have a short list of their own, so that lessons start fast,
   and so has the Jungfrau region, whose map shares nothing with the others.
   A file that is in both lists is run once.

   How get(site) works, and how to change it:
     1. Download: up to PARALLEL files at a time, as text. The progress counts the bytes that have arrived. A file that brings nothing for
        STALL_MS is given up. A file that fails is tried again by itself (TRIES); then the whole get() fails with an error whose `why` is
        'download' (or 'stopped' after stop()). What did arrive is kept, so trying again only fetches the rest.
        A file that was downloaded on an earlier visit comes from the browser's cache, as long as it is the same file (util/kept-files.js).
        What can be done with a file by itself is done the moment it arrives, while the rest is still on its way: the map data is unpacked away from
        the page (AWAY, util/away.js), and some files run early (EARLY). On a phone that is two or three seconds of work.
     2. Run: the others only when every file is here, one after the other in the listed order, with a pause now and then so the loading screen
        can draw. The order is therefore as safe as with script tags, and a weak signal can never leave half a map behind.
   Adding a world file: put it in its site's list where it belongs in the order (data before the world that reads it), then run
   `npm run site-cards` for its size and its mark. Run that after changing one too. A file named *-data.js or *-detail.js is unpacked
   away from the page, where there is no game: it may only put plain values in SW, with SW.unpack.
   Uses: util/util.js, util/kept-files.js, util/away.js, world/worlds/site-cards.js (phones; it also holds the file sizes).
   Used by: index.html, app/main-loop.js, ui/menus.js, app/still-menu.js, tests/harness.cjs, tests/playtest/playtest.cjs, tools/make-site-cards.cjs.
*/
(function () {
  'use strict';
  const FOLDER = 'src/world/worlds/';
  // Lookout and Henson's Gap (level-editor/tools/apply-to-game.mjs adds its edits at the end)
  const FILES = [
    'site-air.js',
    'site-parts.js',
    'tree-plan-data.js',
    'lookout-data.js',
    'region-data.js',
    'lookout-hidem.js',
    'lookout-hidem2.js',
    'lookout-lz.js',
    'lookout-launch.js',
    'lookout-course.js',
    'open-data/lookout-cliff-data.js',
    'rock-face.js',
    'lookout-cliff.js',
    'open-data/point-data.js',
    'lookout-point-park.js',
    'lookout-point.js',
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
    'open-data/hensons-cliff-data.js',
    'hensons-data.js',
    'hensons-lz-data.js',
    'hensons-launch.js',
    'hensons-site.js',
    'hensons.js',
    'joined.js',
    'valley-thermals.js'
  ].map(f => FOLDER + f);
  const HILLS = ['site-parts.js', 'open-data/hills-detail.js', 'hills-ground.js', 'hills.js'].map(f => FOLDER + f);
  const FILES_OF = { lookout: FILES, hensons: FILES, hills: HILLS };
  // The Jungfrau region (worlds/jungfrau.js): one map for all of its sites. A phone does without the fine ground of the flying area.
  const JUNGFRAU = [
    'site-air.js',
    'site-parts.js',
    'jungfrau-data.js',
    'jungfrau-cover-data.js',
    ...(SW.PHONE ? [] : ['jungfrau-fine-data.js']),
    'jungfrau-air.js',
    'jungfrau-thermals.js',
    'jungfrau-rock.js',
    'jungfrau-villages.js',
    'jungfrau-labels.js',
    ...(SW.PHONE ? [] : ['jungfrau-rivers-data.js']),
    'jungfrau.js',
    'jungfrau-career.js'
  ].map(f => FOLDER + f);
  // (on DEV only until the owner has flown it: docs/DEV-ONLY.md. The level editor's packer runs this file without the game's switches.)
  if ((SW.FEAT || {}).jungfrau) for (const site of ['niederhorn', 'murren', 'schilthorn', 'mannlichen']) FILES_OF[site] = JUNGFRAU;
  // ...and its speed races (worlds/jungfrau-races.js), each a site of its own on the same map
  if ((SW.FEAT || {}).jungfrau && SW.FEAT.speedRaces)
    for (const site of ['lauberhorn', 'inferno']) FILES_OF[site] = [...JUNGFRAU, FOLDER + 'speed-course.js', FOLDER + 'jungfrau-races.js'];
  // Florida round the Green Swamp (worlds/florida.js): the people and gliders on the ground are Rio's
  const FLORIDA = [
    'site-air.js',
    'site-parts.js',
    'florida-data.js',
    'florida-lakes-data.js',
    'florida-lakes.js',
    'rio-props.js',
    'florida-field-data.js',
    'florida-field.js',
    'florida-air.js',
    'florida.js'
  ].map(f => FOLDER + f);
  if ((SW.FEAT || {}).florida) FILES_OF.paradise = FLORIDA; // (on DEV only until the owner has flown it: docs/DEV-ONLY.md)
  // Rio de Janeiro (worlds/rio.js): a map of its own, with the air, thermals and place names of the Jungfrau map's modules
  const RIO = ['site-air.js', 'site-parts.js', 'rio-data.js', 'rio-props.js', 'rio-christ.js', 'rio-launch.js', 'rio-ground.js', 'rio-beach.js', 'rio-sea.js', 'rio-mist.js', 'rio-city-data.js', 'rio-city.js', 'jungfrau-air.js', 'jungfrau-thermals.js', 'jungfrau-labels.js', 'rio.js', 'rio-career.js'].map(f => FOLDER + f); // prettier-ignore
  if ((SW.FEAT || {}).rio) FILES_OF.rio = RIO; // (on DEV only until the owner has flown it: docs/DEV-ONLY.md)
  // Moab (worlds/moab.js): a map of its own, with the air, thermals, rock faces and place names of the Jungfrau map's modules and the people of Rio's
  const MOAB = ['site-air.js', 'site-parts.js', 'moab-data.js', 'rio-props.js', 'moab-launch.js', 'moab-ground.js', 'jungfrau-air.js', 'jungfrau-thermals.js', 'jungfrau-rock.js', 'jungfrau-labels.js', 'moab.js', 'moab-career.js'].map(f => FOLDER + f); // prettier-ignore
  // ...and Wilson Arch (worlds/wilson.js), on the same ground with finer ground of its own
  const WILSON = [...MOAB.slice(0, -2), ...['wilson-data.js', 'wilson-arch.js', 'wilson.js'].map(f => FOLDER + f)];
  if ((SW.FEAT || {}).moab) FILES_OF.wilson = WILSON;
  if ((SW.FEAT || {}).moab) FILES_OF.moab = MOAB; // (on DEV only until the owner has flown it: docs/DEV-ONLY.md)
  // The Dolomites (worlds/dolomites.js): one map for its two sites, with modules of the Jungfrau and the Rio map. A phone does without the fine ground of the big walls
  const DOLOMITES = ['site-air.js', 'site-parts.js', 'dolomites-data.js', ...(SW.PHONE ? [] : ['dolomites-fine-data.js']), 'rio-props.js', 'dolomites-ground.js', 'jungfrau-air.js', 'jungfrau-thermals.js', 'dolomites-rock.js', 'dolomites-torri.js', 'dolomites-town-data.js', 'dolomites-towns.js', 'dolomites-air.js', 'dolomites-tasks.js', 'jungfrau-labels.js', 'dolomites.js', 'dolomites-career.js'].map(f => FOLDER + f); // prettier-ignore
  if ((SW.FEAT || {}).dolomites) for (const site of ['rodella', 'cortina']) FILES_OF[site] = DOLOMITES; // (on DEV only until the owner has flown it: docs/DEV-ONLY.md)
  // ...and its speed races (worlds/dolomites-races.js), each a site of its own on the same map
  if ((SW.FEAT || {}).dolomites && SW.FEAT.speedRaces)
    for (const site of ['saslong', 'notch']) FILES_OF[site] = [...DOLOMITES, FOLDER + 'speed-course.js', FOLDER + 'dolomites-races.js'];
  // Valle de Bravo (worlds/valle.js): a map of its own, with modules of the Jungfrau, the Rio and the Dolomites map. A phone does without the finer ground between the launch and the lake
  const VALLE = ['site-air.js', 'site-parts.js', 'valle-data.js', ...(SW.PHONE ? [] : ['valle-fine-data.js']), 'rio-props.js', 'valle-lake-data.js', 'valle-ground.js', 'valle-houses.js', 'valle-bowl.js', 'valle-lake.js', 'valle-shore.js', 'valle-air.js', 'valle-tasks.js', 'jungfrau-air.js', 'jungfrau-thermals.js', 'dolomites-rock.js', 'jungfrau-villages.js', 'jungfrau-labels.js', 'valle.js', 'valle-career.js'].map(f => FOLDER + f); // prettier-ignore
  if ((SW.FEAT || {}).valle) for (const site of ['penon', 'torre']) FILES_OF[site] = VALLE; // (on DEV only until the owner has flown it: docs/DEV-ONLY.md)
  /* The maps that the map maker made (docs/MAP-MAKER.md), each behind a switch of its own name: map: its sites. The recipe made/<map>.js comes last; the scripts
     before it are the same for all of them. A phone does without the finer ground */
  const MADE = { pointmtn: ['pomsouth', 'pomnorth'] };
  for (const [map, sites] of Object.entries(MADE)) {
    if (!(SW.FEAT || {})[map]) continue;
    const files = [`made/${map}-data.js`, ...(SW.PHONE ? [] : [`made/${map}-fine-data.js`]), 'site-air.js', 'site-parts.js', 'rio-props.js', 'jungfrau-air.js', 'jungfrau-thermals.js', 'jungfrau-labels.js', 'dolomites-towns.js', 'made-ground.js', 'made-site.js', `made/${map}.js`]; // prettier-ignore
    for (const site of sites) FILES_OF[site] = files.map(f => FOLDER + f);
  }
  // Lookout has the hills too (lookout-hills.js): after lookout.js, and before joined.js, which takes the ground as it is then
  FILES.splice(FILES.indexOf(FOLDER + 'lookout.js') + 1, 0, ...[...HILLS.slice(1), FOLDER + 'lookout-hills.js']);
  const listOf = site => FILES_OF[site] || FILES,
    ALL = [...new Set(Object.values(FILES_OF).flat())];
  // The files that only hold something: the map data
  const AWAY = /(-data|-detail|-hidem2?)\.js$/;
  /* Files that may run as soon as they are here: they put something in SW that only other world files read, and change nothing else. The value names the
     files they need. hills-ground.js works out its woods and lawns as it runs, and then() draws the picture of Lookout's rock: a good part of a second each on
     a phone. */
  const EARLY = {
    'rock-face.js': { then: () => ['lookout', 'hensons'].includes(wanted) && SW.rockFace.ahead() },
    'dolomites-rock.js': {
      then: () => ['rodella', 'cortina', 'saslong', 'notch', 'penon', 'torre'].includes(wanted) && SW.dolomitesRock.ahead()
    },
    'site-parts.js': {},
    'hills-ground.js': { needs: ['site-parts.js', 'open-data/hills-detail.js'] }
  };
  const FIRST = Object.entries(EARLY).flatMap(([f, { needs = [] }]) => [...needs, f].map(n => FOLDER + n));
  /* SW.whileLoading: what else a flight needs that has nothing to do with the map, as functions. Each runs once, while the first map is on its way, and may
     return a promise, which is waited for. Whoever adds one must do without that too: the files can be here already, and it can fail. */
  const spare = (SW.whileLoading = SW.whileLoading || []);
  const PARALLEL = 6, // downloads at the same time. With fewer the line stands idle whenever the page is busy (EARLY); more makes each one slower
    STALL_MS = 20000, // no new bytes for this long: that download is given up
    TRIES = 3; // goes at a file before the launch says that it failed; one that stalled counts for two, as it took long enough

  const WITH_PAGE = !SW.STILL_MENU || location.protocol === 'file:';
  const texts = new Map(); // file -> its text, downloaded and not run yet
  const ran = new Set(); // the files that have run
  const underWay = new Set(); // promises: what workers are doing for the flight that is loading
  const hasRun = files => files.every(f => ran.has(f));
  // The downloads under way, for each list: { loading (their promise), stopper (ends them), part (how much has arrived, 0..1), tell (who wants to know) }
  const loads = new Map();
  let wanted = ''; // the site that was asked for last
  let going = null; // the get() under way: { files, done (its promise) }
  /* World files register building steps (SW.worldHooks, see loadWorld in engine-world.js), which run in the order they were registered.
     Loaded late, theirs would come after the steps of the files that follow them in index.html, so they are moved back to this place. */
  let hookPlace = (SW.worldHooks = SW.worldHooks || []).length;

  const failure = (why, message) => Object.assign(new Error(message), { why });

  // One file's text. onBytes(n) is told of every n bytes that arrive.
  async function download(file, stopped, onBytes) {
    const one = new AbortController(),
      stop = () => one.abort();
    let timer = setTimeout(stop, STALL_MS);
    stopped.addEventListener('abort', stop);
    try {
      const bytes = await SW.keptFile(file, {
        signal: one.signal,
        onBytes(n) {
          onBytes(n);
          clearTimeout(timer);
          timer = setTimeout(stop, STALL_MS);
        }
      });
      return new TextDecoder().decode(bytes);
    } catch (e) {
      throw Object.assign(failure('download', String(e && e.message)), { stalled: one.signal.aborted });
    } finally {
      clearTimeout(timer);
      stopped.removeEventListener('abort', stop);
    }
  }

  // Every file of a list that is not here yet, in one go for whoever asks: a launch joins the downloads that ahead() began. onPart(0..1) is told how
  // much of all the bytes has arrived.
  function downloads(files, onPart) {
    let one = loads.get(files);
    if (one) {
      one.tell = onPart;
      onPart(one.part);
      return one.loading;
    }
    one = { stopper: new AbortController(), part: 0, tell: onPart };
    loads.set(files, one);
    setTimeout(runEarly, 0, files);
    one.loading = downloadAll(files, one.stopper, p => one.tell((one.part = p))).finally(() => {
      if (loads.get(files) === one) loads.delete(files);
    });
    return one.loading;
  }
  async function downloadAll(files, stopper, onPart) {
    const sizes = SW.worldFileSizes || {},
      size = f => sizes[f] || 50000,
      isHere = f => texts.has(f) || ran.has(f),
      total = files.reduce((sum, f) => sum + size(f), 0),
      came = new Map(files.map(f => [f, isHere(f) ? size(f) : 0])),
      report = () => onPart(Math.min(1, [...came.values()].reduce((a, b) => a + b, 0) / total)),
      queue = files.filter(f => !isHere(f)).sort((a, b) => size(b) - size(a)); // the big ones first, so no long one is left at the end
    // (but right after the first two come those that there is work to do with while the rest arrives)
    queue.splice(0, queue.length, ...new Set([...queue.slice(0, 2), ...FIRST.filter(f => queue.includes(f)), ...queue]));
    report();
    async function insist(f) {
      for (let left = TRIES; ;) {
        try {
          return await download(f, stopper.signal, n => {
            came.set(f, Math.min(size(f), came.get(f) + n));
            report();
          });
        } catch (e) {
          left -= e.stalled ? 2 : 1;
          if (stopper.signal.aborted || left <= 0) throw e;
          came.set(f, 0);
          report();
          await new Promise(next => setTimeout(next, 1000 * (TRIES - left)));
          if (stopper.signal.aborted) throw e;
        }
      }
    }
    async function worker() {
      while (queue.length) {
        const f = queue.shift();
        texts.set(f, await insist(f));
        came.set(f, size(f));
        report();
        if (AWAY.test(f)) waitFor(unpackAway(f, files));
        else setTimeout(runEarly, 0, files); // (after the next download is asked for)
      }
    }
    try {
      await Promise.all(Array.from({ length: PARALLEL }, worker));
    } catch (e) {
      const byPlayer = stopper.signal.aborted;
      stopper.abort(); // one failed: end the others too
      throw byPlayer ? failure('stopped', 'stopped') : e.why ? e : failure('download', String(e && e.message));
    }
  }

  // A script element with the text in it runs at once, in the page's shared scope, like any other script here.
  function run(f) {
    const s = document.createElement('script');
    s.textContent = texts.get(f) + '\n//# sourceURL=' + f;
    document.head.append(s);
    s.remove();
    texts.delete(f);
    ran.add(f);
  }
  // Wait for a promise before the map is built, if it is one. Nothing is lost when it fails: the work is then done later, on the page.
  function waitFor(job) {
    if (!job || !job.then) return;
    const one = job.catch(() => {}).finally(() => underWay.delete(one));
    underWay.add(one);
  }
  // A file of map data, unpacked by a worker. Where that fails it runs here later, like any other file. (text: the file's)
  function inWorker({ unpack }, text) {
    const SW = { unpack };
    new Function('SW', text)(SW);
    delete SW.unpack;
    return SW;
  }
  async function unpackAway(f, files) {
    const made = await SW.away.run(inWorker, texts.get(f));
    if (!texts.has(f)) return;
    Object.assign(SW, made);
    texts.delete(f);
    ran.add(f);
    runEarly(files);
  }
  // One thing that can be done while the rest of the files is on its way; then the next, with room between them for the downloads and the screen
  function runEarly(files) {
    if (!loads.has(files)) return; // (all here: runAll does the rest)
    for (const f of files) {
      const how = EARLY[f.slice(FOLDER.length)];
      if (!how || !texts.has(f) || !(how.needs || []).every(n => ran.has(FOLDER + n))) continue;
      run(f);
      if (how.then) waitFor(how.then());
      setTimeout(runEarly, 0, files);
      return;
    }
    if (!spare.length) return;
    try {
      waitFor(spare.shift()());
    } catch (e) {
      console.warn(e);
    }
    setTimeout(runEarly, 0, files);
  }
  // Run the files in order.
  async function runAll(files, onFile) {
    await Promise.all(underWay);
    SW.away.done();
    const lateFrom = SW.worldHooks.length; // the steps from here on are registered by these files
    let drawn = 0;
    for (const [i, f] of files.entries()) {
      if (ran.has(f)) continue; // (another site has run it, or it ran early)
      if (performance.now() - drawn > 100) {
        onFile(i, files.length);
        await new Promise(next => setTimeout(next, 0)); // let the screen draw
        drawn = performance.now();
      }
      run(f);
    }
    const late = SW.worldHooks.splice(lateFrom);
    SW.worldHooks.splice(hookPlace, 0, ...late);
    hookPlace += late.length;
  }

  SW.worldFiles = {
    list: ALL,
    of: listOf, // the files of one site
    // Have the files of a site run? Without a site: all there are.
    ready: site => hasRun(site ? listOf(site) : ALL),
    /* Resolves when the files of a site have run. on: { download(0..1), run(files done, files in all) }. */
    get(site, on) {
      const files = listOf(site);
      wanted = site;
      if (hasRun(files)) return Promise.resolve();
      if (!going || going.files !== files) {
        const mine = (going = { files });
        mine.done = downloads(files, on.download)
          .then(() => runAll(files, on.run))
          .finally(() => {
            if (going === mine) going = null;
          });
      }
      return going.done;
    },
    // Computers: fetch the files of the picked site while the player is on the menu. When that fails, the launch tries again and says so.
    ahead(site) {
      const files = listOf(site);
      if (WITH_PAGE || window.SW_AUTO_PROFILE === 'phone' || going || hasRun(files)) return;
      downloads(files, () => {}).catch(() => {});
    },
    // Give up the downloads under way (BACK on the loading screen). What has arrived is kept.
    stop() {
      for (const one of loads.values()) one.stopper.abort();
      loads.clear(); // a launch pressed right after BACK starts afresh
      going = null;
    }
  };

  if (!WITH_PAGE) document.write(`<script src="${FOLDER}site-cards.js${SW.fresh}"><\/script>`);
  else {
    ALL.forEach(f => ran.add(f));
    document.write(ALL.map(f => `<script src="${f}${SW.fresh}"><\/script>`).join('\n'));
  }
})();
