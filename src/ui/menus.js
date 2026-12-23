/* Menus: world/mode/glider/wind/colour pickers, pause menu, result screen.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, util/util.js, app/run-state.js, render/gfx.js, ui/settings.js, ui/hud.js, modes/xc.js, modes/comp.js,
     render/glider-model.js, sim/wind.js, config/gliders.js, sim/free-score.js, world/worlds/milk-map.js,
     world/world-files.js, ui/loading-screen.js, app/still-menu.js, modes/rivals.js,
     sim/flight-state.js, sim/scoring.js, modes/freestyle.js, ui/analysis.js, modes/highlights.js, input/devices.js, audio/audio.js.
   Used by: modes/comp.js, ui/settings.js, app/run-state.js, sim/launch.js, sim/scoring.js, ui/scoreboard-ui.js, dev/dev-tools.js,
     ui/analysis.js, modes/spectate.js, modes/highlights.js, app/main-loop.js.
*/
'use strict';
/* ---------- Menus ---------- */
const menu = $('menu'),
  pauseMenu = $('pauseMenu'),
  result = $('result'),
  count = $('count');
function radioGroup(container, items, attr, current, onPick) {
  container.innerHTML = '';
  items.forEach(it => {
    const b = document.createElement('button');
    b.className = (it.swatch ? 'swatch' : 'opt') + (it.locked ? ' locked' : '');
    b.setAttribute('role', 'radio');
    b.dataset[attr] = it.key;
    b.setAttribute('aria-checked', String(it.key === current));
    if (it.swatch) {
      const s = document.createElement('span');
      s.className = 'sail';
      s.style.background = it.swatch;
      b.append(s);
    }
    const t = document.createElement('span');
    t.className = 'opt-t';
    t.textContent = it.name;
    b.append(t);
    if (it.sub) {
      const sub = document.createElement('span');
      sub.className = 'opt-s';
      sub.textContent = it.sub;
      b.append(sub);
    }
    b.addEventListener('click', () => {
      container.querySelectorAll('[role=radio]').forEach(x => x.setAttribute('aria-checked', String(x === b)));
      onPick(it.key);
    });
    container.append(b);
  });
}
// Every flying mode (the scoreboard lists them all). The menu groups the cross-country tasks under Sport class and Open class (drawModes).
const MODES = [
  { key: 'free', name: 'Free flight', sub: 'thermals, no gates' },
  { key: 'race', name: 'Race', sub: 'gates against the clock' },
  { key: 'trick', name: 'Freestyle', sub: 'tricks and swoops' },
  { key: 'xc', name: 'Cross-country', sub: 'turnpoints' },
  { key: 'xs2', name: 'Sport: North ridge', sub: '' },
  { key: 'xs3', name: 'Sport: South ridge', sub: '' },
  { key: 'xs4', name: 'Sport: Valley triangle', sub: '' },
  { key: 'xs5', name: 'Sport: Sand Mtn hop', sub: '' },
  { key: 'xco', name: 'Open: Cloudland + Sand', sub: '' },
  { key: 'xcp', name: 'Open: Point Park', sub: '' },
  { key: 'xcs', name: 'Open: Sand Mountain', sub: '' },
  { key: 'xcr', name: 'Open: Ridge N + S', sub: '' },
  { key: 'xct', name: 'Open: Big triangle', sub: '' },
  { key: 'xs6', name: 'Sport: Across the valley', sub: '' },
  { key: 'xcn', name: 'Open: North ranges', sub: '' },
  { key: 'xs7', name: 'Sport: Cloudland Canyon', sub: '' },
  { key: 'xs8', name: 'Sport: South valley', sub: '' },
  { key: 'xs9', name: 'Sport: Cloudland + Sand', sub: '' },
  { key: 'xc7', name: 'Open: Far south brow', sub: '' },
  { key: 'xc8', name: 'Open: South valley + Sand', sub: '' },
  { key: 'xc9', name: 'Open: South triangle', sub: '' },
  { key: 'comps', name: 'Sport competition', sub: '5 days' },
  { key: 'comp', name: 'Open competition', sub: '5 days' },
  { key: 'milk', name: 'Milk run', sub: 'to the other site' }
];
radioGroup(
  $('worlds'),
  Object.values(SW.worlds).map(w => ({ key: w.key, name: w.name, sub: w.sub })),
  'world',
  worldKey,
  k => {
    if (k !== worldKey) switchWorld(k);
  }
);
let quality = store.get('gfx') === 'low' || store.get('gfx') === 'high' ? store.get('gfx') : SW.gfx.defaultQuality;
SW.gfx.setQuality(quality);
radioGroup(
  $('quality'),
  [
    { key: 'high', name: 'High', sub: 'best look' },
    { key: 'low', name: 'Low', sub: 'smoother on phones' }
  ],
  'q',
  quality,
  k => {
    quality = k;
    store.set('gfx', k);
    SW.gfx.setQuality(k);
  }
);
radioGroup(
  $('ctlModes'),
  [
    { key: 'real', name: 'Realistic', sub: 'current bar feel' },
    { key: 'simple', name: 'Simplistic', sub: 'original controls' }
  ],
  'c',
  ctlMode,
  k => setCtlMode(k)
);
let fpsT = 0,
  fpsN = 0,
  autoDone = false;
function autoQuality(dt) {
  if (autoDone || quality !== 'high' || state !== 'flying' || window.SW_GFX_DEV) return; // (Build 465: never over a level picked in DEV)
  fpsT += dt;
  fpsN++;
  if (fpsT < 6) return;
  autoDone = true;
  if (fpsN / fpsT < 28) {
    quality = 'low';
    store.set('gfx', 'low');
    SW.gfx.setQuality('low');
    $('quality')
      .querySelectorAll('[role=radio]')
      .forEach(x => x.setAttribute('aria-checked', String(x.dataset.q === 'low')));
    showFlash('GRAPHICS SET TO LOW', false);
  }
}
/* The mode menu (just Race, Free flight and Cross country). On a world with classes (Lookout, Henson's Gap), Cross country
     opens a CLASS row (Sport class, Open class); the class opens its TASK row: its tasks, the milk run (where the world has one) and its
     competition (comps = sport, comp = open); a competition adds Continue / Restart (COMP). The milk run belongs to no class, so it is flown
     in the class picked above it (xcCls), with that class's gliders. A world with a single task (the others) goes straight to it. */
let xcCls = store.get('xcClass') === 'open' ? 'open' : 'sport';
const classes = () => SW.xc.has('xco');
const CLS = { sport: { list: SW.SPORT, comp: 'comps', last: 'lastSport' }, open: { list: SW.OPEN, comp: 'comp', last: 'lastOpen' } };
function pickMode(k) {
  mode = k;
  store.set('mode', k);
  if (SW.OPEN.includes(k) || k === 'comp') xcCls = 'open';
  else if ((SW.SPORT.includes(k) && classes()) || k === 'comps') xcCls = 'sport';
  if (xcMode() && classes()) {
    store.set('xcClass', xcCls);
    store.set(CLS[xcCls].last, k);
  }
  // (the milk run has its own map (milk-map.js): the world is rebuilt for it at LAUNCH, see ensureWorld)
  E.setMode(k);
  resetRun();
  refreshMenu();
  if (typeof drawModes === 'function') drawModes();
}
const SHORT = n => n.replace(/^(Sport|Open): /, ''); // the task row sits under its class already
const MODE_NAME = k =>
  (SW.xc.tasks[k] && SW.xc.tasks[k].task.short) ||
  (k === 'xc' && SW.xc.has('xco') ? 'Sport: Valley loop' : (MODES.find(m => m.key === k) || { name: k }).name);
const classOf = m =>
  !classes() || !xcMode() ? null : SW.OPEN.includes(m) || m === 'comp' ? 'open' : SW.SPORT.includes(m) || m === 'comps' ? 'sport' : xcCls;
const topOf = m => (m === 'free' || m === 'trick' || m === 'race' ? m : 'xc');
const kmSpan = L => {
  const d = L.filter(k => SW.xc.tasks[k]).map(k => Math.round(distF(SW.xc.tasks[k].total)));
  return d.length ? (Math.min(...d) === Math.max(...d) ? `${d[0]} ${distU()}` : `${Math.min(...d)}-${Math.max(...d)} ${distU()}`) : '';
}; // from the world's own tasks (Henson's Gap has its own)
const taskSub = k => (SW.xc.tasks[k] && SW.xc.tasks[k].task.sub) || '';
const lastIn = c => {
  const C = CLS[c],
    v = store.get(C.last);
  return (C.list.includes(v) || v === C.comp || SW.MILK.includes(v)) && modeOK(v) ? v : C.list.find(modeOK);
};
const modeList = () => {
  // the top row
  const rows = [
    { key: 'free', name: 'Free flight', sub: 'thermals, no gates' },
    { key: 'trick', name: 'Freestyle', sub: 'tricks and swoops' }
  ]; // (Freestyle:, src/modes/freestyle.js)
  if (modeOK('race')) {
    const R = (SW.worlds[SW.menuWorld || worldKey] || {}).race;
    rows.push({ key: 'race', name: R.name, sub: R.sub });
  } // (Lookout's race:, gates in world.gates)
  if (classes()) rows.push({ key: 'xc', name: 'Cross country', sub: 'sport or open class' });
  else if (modeOK('xc')) rows.push({ key: 'xc', name: 'Cross country', sub: 'turnpoints' });
  return rows;
};
function pickTop(k) {
  if (k !== 'xc') pickMode(k);
  else if (classes()) pickMode(lastIn(xcCls));
  else pickMode('xc');
}
function pickClass(c) {
  if (c === classOf(mode)) return;
  xcCls = c;
  store.set('xcClass', c);
  pickMode(SW.MILK.includes(mode) ? mode : lastIn(c)); // on the milk run, changing class keeps the task and swaps the gliders
}
function drawModes() {
  const cls = classOf(mode);
  radioGroup($('modes'), modeList(), 'mode', topOf(mode), pickTop);
  const kp = $('classPick'),
    tp = $('taskPick'),
    cp = $('compPick');
  if (kp) {
    kp.hidden = !cls;
    if (cls)
      radioGroup(
        $('classes'),
        [
          { key: 'sport', name: 'Sport class', sub: `Falcon, Sport 3 · ${SW.SPORT.filter(modeOK).length} tasks · ${kmSpan(SW.SPORT)}` },
          { key: 'open', name: 'Open class', sub: `Litespeed RX · ${SW.OPEN.filter(modeOK).length} tasks · ${kmSpan(SW.OPEN)}` }
        ],
        'cls',
        cls,
        pickClass
      );
  }
  if (tp) {
    tp.hidden = !cls;
    if (cls) {
      const C = CLS[cls],
        cs = SW.comps[C.comp];
      radioGroup(
        $('tasks'),
        [
          ...C.list.filter(modeOK).map(k => ({ key: k, name: SHORT(MODE_NAME(k)), sub: taskSub(k).replace(' · no Stunt Wing', '') })),
          ...SW.MILK.filter(modeOK).map(k => ({ key: k, name: 'Milk run', sub: SW.xc.tasks[k].task.menu })) // (a task, not a mode)
        ],
        'task',
        mode,
        pickMode
      ); // (Build 460: competitions moved to their own page, USA > COMPETITION)
    }
  }
  if (cp) {
    cp.hidden = !isComp();
    if (isComp()) drawComp();
  }
  const wp = $('winds') && $('winds').closest('.pick');
  if (wp) wp.hidden = isComp(); // a competition day brings its own wind
}
let restartArm = 0;
function drawComp() {
  const box = $('compBtns');
  box.innerHTML = '';
  const C = SW.comp,
    started = C.day > 0 && !C.over();
  const info = document.createElement('span');
  info.className = 'opt-s compInfo';
  info.textContent = C.over()
    ? 'The last competition is over. Launching starts a new one.'
    : started
      ? `Day ${C.day + 1} of ${C.nDays()} next · ${SHORT(MODE_NAME(C.taskKey()))}. Launching continues it.`
      : `Day 1 of ${C.nDays()} · ${SHORT(MODE_NAME(C.taskKey()))}. Wind is random each day.`;
  box.append(info);
  if (started || C.over()) {
    const b = document.createElement('button');
    b.className = 'opt';
    b.id = 'btnCompRestart';
    b.innerHTML = `<span class="opt-t">${restartArm > performance.now() ? 'TAP AGAIN TO RESTART' : 'Restart'}</span><span class="opt-s">back to day 1, totals cleared</span>`;
    b.addEventListener('click', () => {
      if (restartArm > performance.now()) {
        restartArm = 0;
        C.reset();
        E.setMode(mode);
        resetRun();
        refreshMenu();
        drawModes();
        showFlash('COMPETITION RESTARTED', false);
        return;
      }
      restartArm = performance.now() + 3000;
      drawComp();
      setTimeout(() => {
        if (restartArm && restartArm <= performance.now()) {
          restartArm = 0;
          if (isComp()) drawComp();
        }
      }, 3100);
    });
    box.append(b);
  }
}
drawModes();
function buildSwatches() {
  radioGroup(
    $('swatches'),
    Object.entries(SCHEMES).map(([key, sc]) => ({
      key,
      name: sc.name,
      locked: false,
      sub: '',
      swatch: `linear-gradient(180deg,${sc.le} 0 26%,${sc.body} 26% 58%,${sc.te} 58%)`
    })),
    'scheme',
    schemeKey,
    applyScheme
  );
}
buildSwatches();
applyScheme(schemeKey);
const windItems = WLEVELS.map(l => ({ key: l.key, name: l.name, sub: WIND_SUB(l) }));
radioGroup($('winds'), windItems, 'wind', String(wind.level), k => {
  wind.level = +k;
  wind.on = wind.level > 0;
  store.set('windLevel', k);
  updateWind();
});
// Aerotow: free flight and freestyle can start on tow behind the Dragonfly instead of running off the ramp, released by a
// tap at 2000 ft over launch (the dev tow start, src/dev/dev-tools.js startAirborne('l2000')). beginCountdown starts the tow; its bests are
// kept apart (.tow) because the run starts 2000 ft up.
SW.towOn = () => (mode === 'free' || mode === 'trick') && store.get('launchKind') === 'tow';
radioGroup(
  $('launchKinds'),
  [
    { key: 'ramp', name: 'From launch', sub: 'run off the ramp' },
    { key: 'tow', name: 'Aerotow', sub: 'tap to release, 2000 ft over launch' }
  ],
  'launch',
  store.get('launchKind') === 'tow' ? 'tow' : 'ramp',
  k => {
    store.set('launchKind', k);
    refreshMenu();
  }
);
const refreshWindSubs = () =>
  $('winds')
    .querySelectorAll('[role=radio]')
    .forEach(b => {
      const e = b.querySelector('.opt-s');
      if (e) e.textContent = WIND_SUB(WLEVELS[+b.dataset.wind]);
    });
// Class gliders: open class (its tasks, its competition, the milk run flown in it) flies only the open class glider; sport class
// only the Falcon and the Sport 3. A glider a mode does not allow is not listed at all. The other pilots fly copies of your glider.
// the open class glider is the Moyes Litespeed RX (it replaces the Stunt Wing there), and the Stunt Wing is banned at
// Lookout and Henson's Gap in every mode; it stays on the other worlds.
const gClass = () => classOf(mode),
  OPEN_GL = 'rx',
  SPORT_GL = ['falcon', 'sport'];
const stuntBanned = () => worldKey === 'lookout' || worldKey === 'hensons';
const gliderOK = k => {
  if (k === 'stunt' && stuntBanned()) return false;
  const c = gClass();
  return !c || (c === 'open' ? k === OPEN_GL : SPORT_GL.includes(k));
};
const drawGliders = () =>
  radioGroup(
    $('gliders'),
    Object.values(GLIDERS)
      .filter(g => gliderOK(g.key))
      .map(g => ({ key: g.key, name: g.name, sub: g.sub })),
    'glider',
    GL.key,
    applyGlider
  );
drawGliders();
applyGlider(GL.key);
const bestKey = () => `best.${worldKey}.${mode}${bestSuffix(worldKey, mode, SW.towOn && SW.towOn())}`; // (Lookout free flight has its own scoring since 2026-12-09)
// Save-key versions: .v2 free flight (2026-12-09) and freestyle (scoring audit 2026-12-18), .v3 cross-country and comps (task scoring, 2026-12-18).
function bestSuffix(w, m, tow) {
  return (m === 'race' || m === 'trick' || m === 'free' ? '.v2' : '.v3') + (tow ? '.tow' : '');
} // (race .v2: the new Lookout course, 2026-12-21)
const getBest = () => {
  const b = parseFloat(store.get(bestKey()));
  return isFinite(b) ? b : null;
};
function refreshMenu() {
  if (!gliderOK(GL.key)) applyGlider(gClass() === 'open' ? OPEN_GL : 'sport'); // entering a class on a glider it does not allow: switch to its glider
  drawGliders();
  const w = SW.worlds[worldKey],
    b = getBest();
  $('worldTag').textContent = w.tag;
  $('worldBlurb').textContent = w.blurb;
  $('gearNote').textContent =
    (gClass()
      ? `${gClass() === 'open' ? 'Open' : 'Sport'} class flies ${gClass() === 'open' ? 'only the Litespeed RX' : 'the Falcon or the Sport 3'}; pick the other class in the task step for other gliders.`
      : '') + (isComp() ? ' A competition day brings its own wind.' : '');
  {
    const lp = $('launchPick');
    if (lp) lp.hidden = !(mode === 'free' || mode === 'trick');
  }
  $('bestMenu').textContent = b ? `Your best here: ${fmtN(b)} points.` : '';
  radioGroup(
    $('worlds'),
    Object.values(SW.worlds).map(x => ({ key: x.key, name: x.name, sub: x.sub })),
    'world',
    worldKey,
    k2 => {
      if (k2 !== worldKey) switchWorld(k2);
    }
  );
  if (typeof menuSync === 'function') menuSync();
  const tagEl = $('pScore').querySelector('.tag');
  if (tagEl) tagEl.textContent = xcMode() && !ffOn() ? 'DISTANCE' : 'SCORE';
}
/* Picking a site only changes the menu (task list from the world's data, no 3D). The world is built once, at LAUNCH (ensureWorld).
   SW.menuWorld: the picked site while it is not the one that is built. On phones that is also so at start-up, when none is. */
function switchWorld(k) {
  worldKey = k;
  store.set('world', k);
  if (E.world && k === E.world.key) {
    SW.menuWorld = null;
    SW.xc.unpreview();
  } else {
    SW.menuWorld = k;
    SW.xc.preview(SW.worlds[k]);
  }
  if (!modeOK(mode)) {
    mode = 'free';
    store.set('mode', mode);
  }
  drawModes();
  refreshMenu();
}
/* Have the picked site's world ready, then call cb (which launches, or opens the flight analysis). At once when it is already built.
   Otherwise the loading screen shows and, in order:
     1. phones, the first time: the world files are downloaded, then run (src/world/world-files.js), with a progress bar and BACK;
     2. the milk run's map data, the first time a milk run is flown (DEV);
     3. the world is built (E.loadWorld). That blocks the page for some seconds, so the screen says so before it starts.
   When something fails the loading screen says what, with TRY AGAIN and BACK. onBack: anything the caller must put back on BACK. */
function ensureWorld(cb, onBack) {
  const milk = SW.MILK.includes(mode);
  if (E.world && !SW.menuWorld && SW.milkMap.on === milk) {
    cb();
    return;
  }
  const site = SW.worlds[worldKey].name,
    before = state; // 'menu', or the results screen's state when a competition moves to the other site
  const pause = ms => new Promise(done => setTimeout(done, ms)); // (40 ms: enough for the screen to draw what it was just told)

  function back() {
    SW.worldFiles.stop();
    loadingScreen.close();
    state = before;
    if (onBack) onBack();
    stillMenu.hush();
  }
  const files = () =>
    SW.worldFiles.get({
      download(part) {
        loadingScreen.cancelable(back);
        loadingScreen.step(`Step 1 of 3: downloading the map, ${Math.floor(100 * part)}%`, part);
      },
      run(done, all) {
        loadingScreen.cancelable(null);
        loadingScreen.step(`Step 2 of 3: unpacking the map, ${done + 1} of ${all}`, done / all);
      }
    });
  function build() {
    SW.menuWorld = null;
    SW.xc.real = null;
    E.loadWorld(worldKey);
    if (!modeOK(mode)) {
      mode = 'free';
      store.set('mode', mode);
    }
    E.setMode(mode);
    resetRun();
    drawModes();
    refreshMenu();
  }
  function failed(e) {
    if (e.why === 'stopped') return; // BACK was pressed
    console.error(e);
    SW.menuWorld = worldKey; // still to be built
    SW.xc.preview(SW.worlds[worldKey]);
    loadingScreen.failed(
      e.why === 'download'
        ? 'The map did not finish downloading. Check your signal and try again; what has arrived is kept.'
        : !E.renderer
          ? 'This browser could not start the 3D view. Close other tabs or apps and try again.'
          : 'The mountain could not be built. Try again, or reload the page.',
      start,
      back
    );
  }
  async function start() {
    const firstTime = !SW.worldFiles.ready();
    state = 'loading';
    loadingScreen.open(site);
    await pause(40);
    try {
      await files();
      if (firstTime) loadingScreen.step('Step 3 of 3: building the mountain. The screen stands still for a few seconds.', 1);
      if (firstTime) await pause(40);
      await new Promise(done => SW.milkMap.want(milk, done));
      build();
    } catch (e) {
      failed(e);
      return;
    }
    state = 'menu';
    cb();
    stillMenu.whenDrawn(loadingScreen.close);
  }
  start();
}

const CAUSE = {
  ground: 'Hit the ground',
  tree: 'Clipped a tree',
  chalet: 'Hit a building',
  station: 'Hit the cable car station',
  'cable car pylon': 'Hit a cable car pylon',
  gondola: 'Hit a gondola',
  cable: 'Caught the cable',
  church: 'Hit the church',
  'church spire': 'Hit the church spire',
  'gate pole': 'Hit a gate pole',
  'gate flag': 'Hit a gate flag',
  'safety net': 'Went into the safety net',
  'finish arch': 'Hit the finish arch',
  grandstand: 'Hit the grandstand',
  'start hut': 'Hit the start hut',
  office: 'Hit the flight park office',
  'gondola station': 'Hit the gondola station',
  'stone arch': 'Hit the stone arch',
  'rock fin': 'Hit the rock fin',
  hoodoo: 'Hit a hoodoo',
  butte: 'Hit the butte',
  'floating island': 'Hit a floating island',
  'stone wheel': 'Caught by the stone wheel',
  'wheel stand': 'Hit the wheel stand',
  balloon: 'Hit a balloon',
  'needle spire': 'Hit the needle',
  'finish stone': 'Hit the finish stones',
  rock: 'Hit the rock',
  cliff: 'Hit the cliff',
  'launch-pop': 'Blew the launch: the nose popped up',
  'launch-nose': 'Blew the launch: the nose went in',
  'launch-wing': 'Blew the launch: the wind lifted a wing',
  belly: 'Belly landing: go upright on final (tap below 50 ft)',
  whack: 'Whacked: flared too late',
  balloon: 'Flared too early: ballooned and stalled in',
  lawndart: 'Lawn darted: ballooned the flare, stalled and went in nose first'
};
/* What your crash costs you in a competition (src/modes/comp.js SW.recoveryOf: a broken tube 1 day, an injury 3, a totaled glider out
     for good), from the crash tier (S.crashTier, src/sim/scoring.js crash) and whether you were hurt. {} when it costs nothing. */
const youRecovery = () => (isComp() && state === 'crashed' ? SW.recoveryOf(youInjured(), S.crashTier || 0) : {});
const dayList = (a, b) => (a === b ? `day ${a}` : b === a + 1 ? `days ${a} and ${b}` : `days ${a} to ${b}`);
// The result's line for it, in plain words. day: today's day number (from 1); n: days in the competition.
function recoveryText(rec, day, n) {
  if (rec.out) return 'The glider is destroyed. Your competition is over; the others fly the remaining days.';
  if (!rec.miss) return '';
  const a = day + 1,
    b = Math.min(n, day + rec.miss),
    what = rec.why === 'tube' ? 'You miss' : 'You are injured and miss'; // (the crash line above already says what broke)
  if (a > n) return '';
  return `${what} ${dayList(a, b)}${rec.why === 'tube' ? ' while it\u2019s repaired' : ''}.${
    day + rec.miss >= n
      ? ' That is the end of the competition for you; the others fly the remaining days.'
      : ` You are back on day ${b + 1}.`
  }`;
}
/* Competition day points: placement first, everything else second. Each place is worth 1,000 more than the one below
     (goal times first, then distance), and all the other points (turnpoints, goal, height, distance, triangles, landing...) are scaled into
     0-999 against the day's best, so they add up over the days but can never lift a pilot above someone who placed ahead of them.
     Injured that day, or already out of the competition: no points. */
function compDayPts(rows) {
  const live = rows.filter(r => !r.dnf),
    n = live.length,
    other = r => Math.max(0, r.pts - (n - r.place) * FF_PTS.place),
    top = Math.max(1, ...live.map(other));
  return rows
    .map(r => ({
      ...r,
      flight: r.dnf ? 0 : other(r),
      pts: r.dnf || r.injured ? 0 : (n - r.place + 1) * 1000 + Math.round((999 * other(r)) / top)
    }))
    .sort((a, b) => a.place - b.place);
}
/* You are missing days (a broken tube or an injury) or out for good: the other pilots fly those days now, so the standings on the results
     screen of the day you crashed are complete and the next launch is the first day you can fly. until: the day (0 = day 1) to stop
     before; the end of the competition when left out. Each day is worked out from each pilot's form (SW.rivals.quickDay), not flown.
     It must not disturb the flight you just flew, because its results screen, ANALYSIS and HIGHLIGHTS still need it: so this does not call
     resetRun (which clears the flight log and the highlight recording). It saves the other pilots, the task and the wind first, sets up each
     remaining day with only what quickDay reads, and puts everything back at the end. Returns the first day the others flew without you. */
function simDays(until) {
  const X = SW.xc,
    from = SW.comp.day + 1,
    keep = {
      pilots: SW.rivals.saveDay(),
      task: { key: X.key, next: X.next, reachedGoal: X.reachedGoal, goalTime: X.goalTime, started: X.started },
      done: X.points.map(p => [p.done, p.mat.opacity]),
      wind: { level: wind.level, on: wind.on, dayCross: wind.dayCross, dayOff: wind.dayOff }
    };
  let away = false; // a day at a site that is not loaded (a 14-day competition's Henson's Gap days)
  while (!SW.comp.done() && (until == null || SW.comp.day < until)) {
    const site = SW.comp.taskWorld();
    if (site === E.world.key)
      E.setMode(mode); // that day's task
    else away = X.useData(SW.worlds[site], SW.comp.taskKey()) || away; // (its task as data only; nothing is loaded)
    wind.level = SW.comp.wind(); // that day's wind (as resetRun would set it)
    wind.on = wind.level > 0;
    X.reset();
    SW.rivals.order = SW.comp.order();
    SW.rivals.outNames = SW.comp.out();
    SW.rivals.reset();
    SW.rivals.quickDay(site === E.world.key ? null : SW.worlds[site]);
    let rows = SW.rivals
      .results({ pts: 0, dist: 0, goalTime: 0 })
      .filter(r => !r.you)
      .sort((a, b) => a.place - b.place);
    rows.forEach((r, i) => {
      if (!r.dnf) r.place = i + 1;
    });
    rows = rows.concat([
      { name: 'YOU', you: true, pts: 0, status: SW.outStatus(SW.comp.why('YOU')), place: rows.length + 1, dnf: true, sat: true }
    ]);
    SW.comp.recordDay(compDayPts(rows));
  }
  // put the day you flew back: its task and progress, its wind, and the other pilots where they were
  if (away) X.unpreview();
  X.select(keep.task.key);
  X.showOnly(keep.task.key);
  Object.assign(X, keep.task);
  X.points.forEach((p, i) => {
    [p.done, p.mat.opacity] = keep.done[i];
  });
  Object.assign(wind, keep.wind);
  SW.rivals.restoreDay(keep.pilots);
  return from;
}
/* Everyone's points for the day, under the result: cross-country with the other pilots. In the competition the day is
     added to the running totals (src/modes/comp.js) and the table shows the day and the totals; the next launch is the next day's task. */
function showDayTable(final) {
  const el = $('resTable'),
    X = SW.xc;
  el.hidden = true;
  el.innerHTML = '';
  $('btnAgain').textContent = 'LAUNCH AGAIN';
  delete $('resTitle').dataset.comp;
  if (!xcMode() || !X.task || X.task.solo || !ffOn()) return null;
  let rows = SW.rivals.results({ pts: final, dist: X.distance(S.pos), goalTime: X.reachedGoal ? X.goalTime : 0 });
  if (isComp()) {
    // your crash: an injury scores nothing that day; what it costs in days comes from youRecovery (the rows' miss / why / out)
    const rec = youRecovery(),
      hurt = youInjured(),
      tier = S.crashTier || 0,
      what = hurt ? 'INJURED' : tier >= 3 ? 'GLIDER DESTROYED' : tier === 2 ? 'BROKE THE FRAME' : tier === 1 ? 'BROKE A TUBE' : '';
    rows = rows.map(r => (r.you ? { ...r, ...rec, status: what ? `${what} · ${r.status}` : r.status, injured: hurt } : r));
  }
  if (isComp()) {
    rows = compDayPts(rows);
    const me = rows.find(r => r.you);
    if (me) $('resTitle').dataset.comp = me.pts;
  }
  const esc = t => String(t).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  const table = (title, list, cols) =>
    `<h3>${esc(title)}</h3><table><tbody>${list
      .map(
        (r, i) =>
          `<tr class="${r.you ? 'you' : ''}"><td>${i + 1}</td><td>${esc(r.name)}</td>${cols(r)
            .map(c => `<td>${esc(c)}</td>`)
            .join('')}</tr>`
      )
      .join('')}</tbody></table>`;
  let html = table(
      isComp() ? `DAY ${SW.comp.day + 1} · ${X.task.name.replace(/^Lookout /, '')} · PLACE ×1000 + FLIGHT POINTS (UP TO 999)` : 'TODAY',
      rows,
      r =>
        isComp()
          ? r.dnf || r.injured
            ? [r.status, '-', '0']
            : [r.status, `${fmtN((rows.length - r.place + 1) * 1000)} + ${fmtN(r.pts - (rows.length - r.place + 1) * 1000)}`, fmtN(r.pts)]
          : [r.status, fmtN(r.pts)]
    ),
    tag = null;
  if (isComp() && !SW.comp.done()) {
    const day = SW.comp.day + 1,
      n = SW.comp.nDays();
    SW.comp.recordDay(rows);
    const tot = SW.comp.totals(),
      me = tot.findIndex(r => r.you) + 1;
    html += table(SW.comp.done() ? 'FINAL STANDINGS' : `TOTAL AFTER DAY ${day} OF ${n}`, tot, r => [fmtN(r.pts)]);
    const outTag = () => (SW.comp.why('YOU') === 'totaled' ? 'GLIDER DESTROYED' : SW.comp.why('YOU') === 'tube' ? 'REPAIRS' : 'INJURED');
    if (SW.comp.done()) {
      tag = SW.comp.outForGood('YOU')
        ? `${outTag()} · OUT OF THE COMPETITION · ${ordinal(me)}`
        : me === 1
          ? 'COMPETITION WINNER'
          : `COMPETITION OVER · ${ordinal(me)}`;
      $('btnAgain').textContent = 'NEW COMPETITION';
    } else if (SW.comp.over()) {
      // out for good, or the days you must miss reach the end: the others fly the remaining days now and the final standings show here
      const fromDay = simDays(),
        fin = SW.comp.totals(),
        place = fin.findIndex(r => r.you) + 1;
      html += table(`FINAL STANDINGS · THE OTHER PILOTS FLEW ${dayList(fromDay, n).toUpperCase()} WITHOUT YOU`, fin, r => [fmtN(r.pts)]);
      tag = `${outTag()} · OUT OF THE COMPETITION · ${ordinal(place)}`;
      $('btnAgain').textContent = 'NEW COMPETITION';
    } else if (SW.comp.backOn('YOU')) {
      // missing days: the others fly them now; you are back on the first day you can fly
      const back = SW.comp.backOn('YOU'),
        fromDay = simDays(back),
        tot2 = SW.comp.totals(),
        place = tot2.findIndex(r => r.you) + 1;
      html += table(
        `TOTAL AFTER DAY ${back} OF ${n} · THE OTHER PILOTS FLEW ${dayList(fromDay, back).toUpperCase()} WITHOUT YOU`,
        tot2,
        r => [fmtN(r.pts)]
      );
      tag = `${outTag()} · BACK ON DAY ${back + 1} · ${ordinal(place)} OVERALL`;
      $('btnAgain').textContent = `FLY DAY ${back + 1}`;
      E.setMode(mode);
    } else {
      tag = `DAY ${day} OF ${n} · ${ordinal(me)} OVERALL`;
      $('btnAgain').textContent = `FLY DAY ${day + 1}`;
      E.setMode(mode);
    } // tomorrow's task
  }
  el.innerHTML = html;
  el.hidden = false;
  return tag;
}
function showResult(kind, lost) {
  if (WATCH.on) {
    WATCH.pending = [kind, lost];
    return;
  } // watching the other pilots after you landed: the result waits until you come back (src/modes/spectate.js)
  hud.hidden = true;
  result.hidden = false;
  pauseMenu.hidden = true;
  $('btnHowRes').hidden = kind !== 'crash';
  window.__howCrash = /^launch/.test(crashCause)
    ? 'launch'
    : /^(belly|lawndart|balloon|whack|ground)$/.test(crashCause)
      ? 'landing'
      : 'steer'; // crash screen: link to the matching help section (src/ui/howto.js)
  const total = elapsed + penalty,
    list = gates();
  let final,
    tag,
    sub,
    partsRows = null;
  const why = `${CAUSE[crashCause] || 'Crashed'} at ${spdF(S.v)} ${spdU()}.${CRASH.damage ? ' ' + CRASH.damage : ''}`; // (what broke: src/render/crash-fx.js)
  if (xcMode() && !ffOn()) {
    final = SW.xc.score(S.pos, elapsed);
    const km = SW.xc.distance(S.pos) / 1000,
      tot = SW.xc.total / 1000;
    tag = SW.xc.reachedGoal ? 'GOAL' : kind === 'crash' ? 'CRASHED' : 'LANDED OUT';
    const place = xcPlace(),
      n = SW.rivals.count(),
      bonus = SW.xc.reachedGoal ? (n - place) * 250 : 0;
    final += bonus;
    if (SW.xc.reachedGoal && place === 1) tag = 'WINNER';
    if (!SW.xc.started) sub = 'The race had not started yet. Stay up in the climb window until the start.';
    else
      sub = SW.xc.reachedGoal
        ? `Made goal ${ordinal(place)} of ${n} in ${fmt(SW.xc.goalTime)} on a ${dist1(tot * 1000)} task${bonus ? `, +${bonus} placing bonus` : ''}.`
        : `${distF(km * 1000).toFixed(1)} of ${dist1(tot * 1000)}. ${kind === 'crash' ? why : 'Landed safely.'}`;
  } else if (ffOn()) {
    // Lookout free flight: the flight scored on its own terms (src/sim/free-score.js)
    if (xcMode() && SW.xc.task && !SW.xc.task.solo) SW.rivals.finishDay(rivalT); // the other pilots fly out the day first: placing is final
    const parts = ffParts();
    final = ffTotal();
    tag = kind === 'crash' ? 'CRASHED' : 'LANDED';
    if (xcMode()) {
      // Lookout cross-country: free-flight points with the turnpoints on top
      tag = SW.xc.reachedGoal ? (!SW.xc.task.solo && xcPlace() === 1 ? 'WINNER' : 'GOAL') : kind === 'crash' ? 'CRASHED' : 'LANDED OUT';
      if (!SW.xc.started) parts.unshift(['Start', 0, 'the task had not started (climb window)']);
    }
    const why1 =
      kind === 'crash'
        ? why + (FF.landPts < 0 ? '' : ' No landing points.')
        : xcMode() && !SW.xc.reachedGoal
          ? 'Landed safely, short of goal.'
          : 'Landed safely.'; // one sentence on why
    sub = why1;
    partsRows = parts.filter(q => q[1] > 0 || /Airtime|Landing|Spot|Turnpoints|Start|Placing/.test(q[0]));
  } else {
    const timeBonus = kind === 'finish' ? Math.max(0, Math.round((E.world.timeBase - total) * 30)) : 0;
    final = Math.round(score.banked + timeBonus);
    if (kind === 'finish') {
      tag = 'FINISH';
      sub = `Style ${fmtN(score.banked)} + time bonus ${fmtN(timeBonus)}. ${hits === list.length ? 'Every gate.' : `${list.length - hits} gate${list.length - hits > 1 ? 's' : ''} missed.`}`;
    } else if (kind === 'end') {
      tag = 'FLIGHT OVER';
      sub = 'Landed it safely. Points banked.';
    } else if (kind === 'landed') {
      tag = 'LANDED';
      sub = 'You landed before the finish. Race scores count only when you finish.';
    } else {
      tag = 'CRASHED';
      sub = lost > 0 ? `${why} Unbanked combo of ${fmtN(lost)} lost.` : why;
    }
  }
  if (freestyle()) {
    sub = `${sub}\n${fsSummary()}`;
  } // (the swoops and tricks: src/modes/freestyle.js)
  if (S.injured || (ffOn() && xcMode() && youInjured())) {
    final = 0;
    tag = 'INJURED';
    sub = `${why} The pilot is injured: no points for this flight.`;
  } // a hard lawn dart (src/sim/landing.js)
  if (isComp() && !SW.comp.done()) {
    const rt = recoveryText(youRecovery(), SW.comp.day + 1, SW.comp.nDays());
    if (rt) sub = `${sub}\n${rt}`;
  } // (what the crash costs you in the competition: days missed, or the end of it)
  const dayTag = showDayTable(final);
  let best = getBest();
  const counts = racing() ? kind === 'finish' : final > 0;
  const isBest = counts && final > 0 && (best === null || final > best);
  if (isBest) {
    store.set(bestKey(), final);
    store.set('date.' + bestKey(), new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short' }));
    best = final;
    tag = 'NEW BEST';
    const tr = SW.analysis.pack();
    if (tr) store.set('track.' + bestKey(), tr);
  } // your best flight's track, for the scoreboard's analysis
  if (dayTag) tag = dayTag + (isBest ? ' · NEW BEST' : ''); // (competition day)
  $('btnHighlights').hidden = !(freestyle() && hlCan()); // (the highlight reel: src/modes/highlights.js)
  if (SW.highlights) SW.highlights.recShow(); // (SAVE REEL beside it)
  $('resTag').textContent = tag;
  $('resSub').textContent = sub;
  $('resSub').style.whiteSpace = freestyle() ? 'pre-line' : '';
  $('resTitle').textContent = $('resTitle').dataset.comp ? `${fmtN(+$('resTitle').dataset.comp)} day pts` : `${fmtN(final)} pts`; // (competition: placement-first day points; the flight points below are the secondary part)
  {
    // the score breakdown as a small table (free flight, cross-country, competition)
    const esc = t => String(t).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]),
      pr = $('resParts');
    pr.hidden = !partsRows;
    pr.innerHTML = partsRows
      ? `<table><tbody>${partsRows.map(([a, p, v]) => `<tr><td>${esc(a)}</td><td>${esc(String(v))}</td><td>${esc(fmtN(p))}</td></tr>`).join('')}</tbody></table>`
      : '';
    const tile = (id, on) => {
      $(id).parentElement.hidden = !on;
    }; // only the numbers that mean something for this flight
    tile('resTime', true);
    tile('resGates', racing() || xcMode());
    tile('resTop', true);
    tile('resLoops', racing() || freestyle());
    tile('resRolls', racing() || freestyle());
    tile('resBest', true);
    $('resTimeL').textContent = racing() ? 'TIME' : 'AIRTIME';
    $('resGatesL').textContent = racing() ? 'GATES' : 'TURNPOINTS';
  }
  $('resTime').textContent = fmt(total);
  $('resGates').textContent = racing()
    ? `${hits}/${list.length}`
    : xcMode()
      ? `${SW.xc.next + (SW.xc.reachedGoal ? 1 : 0)}/${SW.xc.points.length}`
      : '-';
  $('resTop').textContent = `${spdF(S.maxV)} ${spdU()}`;
  $('resLoops').textContent = score.loops;
  $('resRolls').textContent = score.rolls;
  $('resBest').textContent = best ? fmtN(best) : '-';
  if (score.orbs) $('resSub').textContent += ` ${score.orbs} orb${score.orbs > 1 ? 's' : ''} collected.`;
  postRun(kind, final, total);
  refreshMenu();
  $('btnAgain').focus();
}

/* ---------- Menu as steps (Friends release Phase 3) ----------
     Home (SIMULATOR / ARCADE cards) -> Site -> Flight type -> [Task, cross-country and competition only] -> Glider and wind.
     LAUNCH only appears on the last step; picking an option on Site, Type or Task auto-advances. Settings is its own page. The pickers above are unchanged; only which one is on screen changes. */
const TYPE_HELP = {
  free: 'Fly where you like. Points for airtime, height, distance and a good landing. No gates.',
  trick: 'Loops, rolls, wingovers and low swoops score points. Show off.',
  xc: 'Fly a course around turnpoints with other pilots. Goal first scores most; landing out still counts distance.'
};
let menuPg = 'home';
const stepList = () => ['site', 'type', ...(classes() && xcMode() ? ['task'] : []), 'gear'];
function menuPage(p) {
  menuPg = p;
  document.querySelectorAll('#menuCard .mpage').forEach(e => {
    e.hidden = e.dataset.page !== p;
  });
  menuSync();
}
function menuSync() {
  if ((menuPg === 'home' || menuPg === 'comp') && SW._compReady) refreshComp();
  const st = stepList(),
    i = st.indexOf(menuPg),
    inStep = i >= 0;
  $('stepBar').hidden = !(inStep || menuPg === 'settings' || menuPg === 'comp');
  $('btnFly').hidden = !(inStep && i === st.length - 1);
  $('btnCompGo').hidden = menuPg !== 'comp'; // (the competition's start sits where LAUNCH does)
  $('btnStepNext').hidden = !inStep || i === st.length - 1; // NEXT only on a step that has one after it
  if (menuPg !== 'comp') $('btnCompEnd').hidden = true; // (refreshComp shows it on the competition page while one is under way)
  $('btnStepBack').textContent = menuPg === 'settings' ? 'DONE' : 'BACK';
  $('stepDots').textContent = inStep ? `STEP ${i + 1} OF ${st.length}` : '';
  ['type', 'task', 'gear'].forEach(k => {
    const e = document.querySelector(`#menuCard [data-page=${k}] .eyebrow`),
      j = st.indexOf(k);
    if (e && j >= 0) e.textContent = `STEP ${j + 1} OF ${st.length}`;
  });
  $('typeHelp').textContent = TYPE_HELP[topOf(mode)] || '';
  const sum = `${SW.worlds[worldKey].name} · ${MODE_NAME(mode)} · ${GL.name}${isComp() ? '' : ' · ' + (wind.level ? WLEVELS[wind.level].name + ' wind' : 'calm air')}`;
  $('flyLastSub').textContent = sum;
  $('btnFlyLast').hidden = !hasFlown(); // (FLY AGAIN only once you have flown on this device)
}
/* A real past flight on this device: the launch counter (since Build 400), or, for saves older than that, a best score or a competition day. */
function hasFlown() {
  if ((parseInt(store.get('flights') || '0', 10) || 0) > 0) return true;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || '';
      if (k.startsWith('groundhorny.best.')) return true;
      if (/^comp\.(sport\.)?v1(\.|$)/.test(k) && /"days":\s*\[\s*\{/.test(localStorage.getItem(k) || '')) return true;
    }
  } catch (e) {
    /* storage blocked */
  }
  return false;
}
/* Auto-advance: picking an option on Site, Flight type or Task moves straight to the next step (Class and the Glider/Wind step stay put). LAUNCH only shows on the last step. */
$('menuCard').addEventListener(
  'click',
  e => {
    const b = e.target.closest && e.target.closest('[role=radio]');
    if (!b) return;
    const from = menuPg,
      box = b.parentElement && b.parentElement.id;
    if (!(from === 'site' || from === 'type' || (from === 'task' && box === 'tasks'))) return;
    setTimeout(() => {
      const st = stepList(),
        i = st.indexOf(menuPg);
      if (menuPg === from && i >= 0 && i < st.length - 1) menuPage(st[i + 1]);
    }, 140);
  },
  true
);
/* Competition page. The USA card offers COMPETITION (this page) or CUSTOM FLIGHT (the steps: site, flight type, task, glider and wind).
     This page picks the kind of competition (5 days or 7 days at one site, or 14 days at both: src/modes/comp.js), the class, the site
     and the glider, and starts or continues that competition (pickMode 'comp' / 'comps', ensureWorld, beginCountdown). Each kind, class
     and site keeps its own competition. A finished one starts afresh only when the new one is flown (beginCountdown); RESTART (two taps)
     sends one under way back to day 1, and END (two taps, here and on the home page) removes it, so another can be started.
     compSel is the pick: w site, c class, g glider, t kind. A 14-day competition has no site of its own; w then only says which site the
     5- and 7-day rows show. */
const COMP_SITES = SW.COMP_SITES,
  COMP_GL = { sport: ['falcon', 'sport'], open: ['rx'] };
const ord = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const compObj = (w, c, t) => SW.compOf(t, c, w);
const compInfo = (w, c, t) => compObj(w, c, t).info();
// Every competition the menus can show: each kind and class, and for 5 and 7 days each site.
const compAll = () =>
  Object.keys(SW.COMP_KINDS).flatMap(t =>
    (t === 't14' ? ['both'] : COMP_SITES.filter(w => SW.worlds[w])).flatMap(w => ['sport', 'open'].map(c => ({ w, c, t })))
  );
const compName = (w, c, t) =>
  `${c === 'open' ? 'Open' : 'Sport'} class, ${SW.COMP_KINDS[t].name}${t === 't14' ? '' : ' at ' + (SW.worlds[w] ? SW.worlds[w].name : w)}`;
const compSel = (() => {
  // the saved pick, else one under way (this site first), else this site and class, 5 days
  const s = (store.get('compSel') || '').split(':');
  const sel =
    COMP_SITES.includes(s[0]) && COMP_GL[s[1]]
      ? { w: s[0], c: s[1] }
      : compAll()
          .sort((a, b) => (b.w === worldKey) - (a.w === worldKey))
          .find(x => {
            const i = compInfo(x.w, x.c, x.t);
            return i.started && !i.done;
          }) || { w: COMP_SITES.includes(worldKey) ? worldKey : 'lookout', c: xcCls };
  if (!COMP_SITES.includes(sel.w)) sel.w = COMP_SITES.includes(worldKey) ? worldKey : 'lookout';
  sel.t = SW.COMP_KINDS[s[3]] ? s[3] : sel.t || SW.compKind;
  sel.g = COMP_GL[sel.c].includes(s[2]) ? s[2] : COMP_GL[sel.c].includes(GL.key) ? GL.key : COMP_GL[sel.c][0];
  return sel;
})();
const compSave = () => store.set('compSel', `${compSel.w}:${compSel.c}:${compSel.g}:${compSel.t}`);
const selObj = () => compObj(compSel.w, compSel.c, compSel.t);
function compLine(i, t) {
  if (!i.n) return 'No competition at this site for this class.';
  const missed =
    i.missed && i.missed.length
      ? ` You missed ${dayList(i.missed[0], i.missed[i.missed.length - 1])}${i.why === 'tube' ? ' for repairs' : i.why === 'injury' ? ' injured' : ''}.`
      : '';
  if (i.done && i.out)
    return `Finished: ${i.why === 'totaled' ? 'your glider was destroyed' : 'you were injured'}, which ended your competition${i.place ? `. You placed ${ord(i.place)} of ${i.of} with ${fmtN(i.pts)} points` : ''}. NEW starts a new competition from day 1.`;
  if (i.done && missed)
    return `Finished:${missed}${i.place ? ` You placed ${ord(i.place)} of ${i.of} with ${fmtN(i.pts)} points.` : ''} NEW starts a new competition from day 1.`;
  if (i.done)
    return `Finished${i.place ? `: you placed ${ord(i.place)} of ${i.of} with ${fmtN(i.pts)} points` : ''}. NEW starts a new competition from day 1.`;
  if (!i.started)
    return `${i.n} days, one task a day${t === 't14' ? ': Lookout first, then Henson\u2019s Gap' : ''}. Not started yet: START flies day 1.`;
  const lead = i.place > 1 && i.lead ? ` ${i.lead[0]} leads with ${fmtN(i.lead[1])}.` : i.place === 1 ? ' You lead.' : '';
  return `Day ${i.day} of ${i.n} flown.${missed} You are ${ord(i.place)} of ${i.of} with ${fmtN(i.pts)} points.${lead} CONTINUE flies day ${i.day + 1}.`;
}
const compShort = x => (x.started && !x.done ? `day ${x.day + 1} of ${x.n} next` : x.done ? 'finished' : `${x.n} days`);
function compHowText() {
  return [
    `<b>One task a day.</b> 5 days flies five of a site's tasks, 7 days flies seven, and 14 days flies Lookout's seven and then Henson's Gap's seven. Each kind, class and site keeps its own competition, saved on this device, so you can stop after any day and come back.`,
    `<b>A task</b> is a cross-country course: launch, fly round the turnpoints in order and reach goal.`,
    `<b>You fly against 10 other pilots</b>, from strong to new, who launch with you and race the same task.`,
    `<b>Points for the day:</b> 0.3 for every metre of the task you make good, 2,500 for each turnpoint, 5,000 for reaching goal plus a speed bonus (1,500 at the task's reference time, up to 3,000 if faster), 1,000 for every pilot you beat, and up to 600 for a good landing close to the spot.`,
    `<b>Points add up.</b> The day's points go onto everyone's total. The day's top scorer launches first the next day. Highest total after the last day wins.`,
    `<b>The wind is the day's own.</b> Three days in four bring weak or medium wind, the rest calm or strong, and it stays the same if you fly that day again.`,
    `<b>Crashes:</b> a hard landing costs points. A broken tube (base tube, downtube or the control frame) means you miss the next day while it's repaired. An injury scores nothing that day and you miss the next 3. A destroyed glider ends your competition. The other pilots fly the days you miss, and follow the same rules.`,
    `<b>END</b> removes a competition under way (tap it twice), so you can start another.`,
    `<b>Classes:</b> Sport class flies the Falcon 4 or the Sport 3 on the sport tasks. Open class flies the Litespeed RX on the longer open tasks.`
  ]
    .map(t => `<li>${t}</li>`)
    .join('');
}
/* END COMP: two taps (the first arms it for 3 s and the button says so), as RESTART does. Ends the competition picked on this page, or
     on the home page the one its red button continues. The home page then offers the next one under way, if any. */
let compArm = 0,
  endArm = { home: 0, page: 0 };
function armEnd(where, onEnd) {
  if (endArm[where] > performance.now()) {
    endArm[where] = 0;
    onEnd();
    return;
  }
  endArm[where] = performance.now() + 3000;
  refreshComp();
  setTimeout(() => {
    if (endArm[where] && endArm[where] <= performance.now()) {
      endArm[where] = 0;
      refreshComp();
    }
  }, 3100);
}
function endComp(x) {
  compObj(x.w, x.c, x.t).end();
  if (isComp()) {
    E.setMode(mode);
    resetRun();
  }
  refreshMenu();
  drawModes();
  showFlash('COMPETITION ENDED', false);
  refreshComp();
}
const endLabel = where => (endArm[where] > performance.now() ? 'TAP AGAIN' : 'END');
function refreshComp() {
  const t = compSel.t,
    i = compInfo(compSel.w, compSel.c, t);
  if (!COMP_GL[compSel.c].includes(compSel.g)) compSel.g = COMP_GL[compSel.c][0];
  radioGroup(
    $('compKind'),
    Object.entries(SW.COMP_KINDS).map(([k, d]) => {
      const x = compInfo(compSel.w, compSel.c, k);
      return { key: k, name: d.name, sub: x.started ? compShort(x) : d.sub };
    }),
    'ckind',
    t,
    k => {
      compSel.t = k;
      compSave();
      refreshComp();
    }
  );
  radioGroup(
    $('compCls'),
    ['sport', 'open'].map(c => ({ key: c, name: c === 'open' ? 'Open class' : 'Sport class', sub: compShort(compInfo(compSel.w, c, t)) })),
    'ccls',
    compSel.c,
    k => {
      compSel.c = k;
      compSave();
      refreshComp();
    }
  );
  $('compSiteRow').hidden = t === 't14'; // (14 days: both sites, in order)
  radioGroup(
    $('compSite'),
    COMP_SITES.filter(w => SW.worlds[w]).map(w => ({ key: w, name: SW.worlds[w].name, sub: compShort(compInfo(w, compSel.c, t)) })),
    'csite',
    compSel.w,
    k => {
      compSel.w = k;
      compSave();
      refreshComp();
    }
  );
  radioGroup(
    $('compGl'),
    COMP_GL[compSel.c].map(k => ({ key: k, name: GLIDERS[k].name, sub: GLIDERS[k].sub })),
    'cgl',
    compSel.g,
    k => {
      compSel.g = k;
      compSave();
    }
  );
  $('compHead').textContent = compName(compSel.w, compSel.c, t);
  $('compState').textContent = compLine(i, t);
  {
    const [label, aria] = !i.started
      ? ['START', 'Start the competition, day 1']
      : i.done
        ? ['NEW', 'Start a new competition, day 1']
        : ['CONTINUE', `Continue the competition, day ${i.day + 1}`];
    $('btnCompGo').textContent = label;
    $('btnCompGo').setAttribute('aria-label', aria);
  } // (short labels so it fits the bottom bar; the box above says what it does)
  $('btnCompGo').disabled = !i.n;
  const under = i.started && !i.done;
  $('btnCompEnd').hidden = !under || menuPg !== 'comp';
  $('btnCompEnd').textContent = endLabel('page');
  $('btnCompEnd').setAttribute(
    'aria-label',
    endArm.page > performance.now() ? 'Tap again to end this competition' : 'End this competition'
  );
  const others = compAll()
    .filter(x => !(x.w === (t === 't14' ? 'both' : compSel.w) && x.c === compSel.c && x.t === t))
    .filter(x => {
      const j = compInfo(x.w, x.c, x.t);
      return j.started && !j.done;
    });
  $('compOthers').textContent = others.length
    ? 'Also under way: ' + others.map(x => `${compName(x.w, x.c, x.t)}, day ${compInfo(x.w, x.c, x.t).day + 1} next`).join('; ') + '.'
    : '';
  const rr = $('compRestartRow');
  rr.innerHTML = '';
  if (under) {
    const b = document.createElement('button');
    b.className = 'opt';
    b.id = 'btnCompRestart2';
    b.innerHTML = `<span class="opt-t">${compArm > performance.now() ? 'TAP AGAIN TO RESTART' : 'Restart this competition'}</span><span class="opt-s">back to day 1, totals cleared</span>`;
    b.addEventListener('click', () => {
      if (compArm > performance.now()) {
        compArm = 0;
        compSetup();
        SW.comp.reset();
        E.setMode(mode);
        resetRun();
        refreshMenu();
        drawModes();
        showFlash('COMPETITION RESTARTED', false);
        refreshComp();
        return;
      }
      compArm = performance.now() + 3000;
      refreshComp();
      setTimeout(() => {
        if (compArm && compArm <= performance.now()) {
          compArm = 0;
          if (menuPg === 'comp') refreshComp();
        }
      }, 3100);
    });
    rr.append(b);
  }
  $('compHow').innerHTML = compHowText();
  compHome();
}
/* The home page's red button: CONTINUE COMP while a competition is under way (any kind, site or class), else COMPETITION.
     Its line names the one it opens: the one under way flown last (comp.last, saved when a day is recorded), else this site's first.
     END beside it ends that one (two taps). */
function compUnderway() {
  const all = compAll().filter(x => {
    const i = compInfo(x.w, x.c, x.t);
    return i.started && !i.done;
  });
  const L = SW.compLast(),
    last = L ? all.find(x => x.t === L.kind && x.w === L.site && x.c === L.cls) : null;
  return last || all.find(x => x.w === worldKey) || all[0] || null;
}
function compHome() {
  const u = compUnderway(),
    t = $('btnComp').querySelector('.flyT');
  if (t) t.textContent = u ? 'CONTINUE COMP' : 'COMPETITION';
  if (u) {
    const i = compInfo(u.w, u.c, u.t),
      where = u.t === 't14' ? SW.worlds[compObj(u.w, u.c, u.t).taskWorld()].name : SW.worlds[u.w].name;
    $('compSub').textContent = `${u.c === 'open' ? 'Open' : 'Sport'}, ${where}: day ${i.day + 1} of ${i.n}`;
  } else $('compSub').textContent = 'a task a day, points add up';
  $('btnComp').setAttribute(
    'aria-label',
    u ? `Continue competition: ${compName(u.w, u.c, u.t)}, day ${compInfo(u.w, u.c, u.t).day + 1}` : 'Competition'
  );
  $('btnCompEndHome').hidden = !u;
  $('btnCompEndHome').textContent = endLabel('home');
  $('btnCompEndHome').setAttribute(
    'aria-label',
    endArm.home > performance.now() ? 'Tap again to end this competition' : 'End this competition'
  );
}
// Set the game up for the picked competition: its kind, its next day's site (a 14-day one changes site after day 7), class and glider.
function compSetup() {
  SW.compKind = compSel.t;
  const w = compSel.t === 't14' ? selObj().nextWorld() : compSel.w;
  if (worldKey !== w) switchWorld(w);
  pickMode(compSel.c === 'open' ? 'comp' : 'comps');
  if (gliderOK(compSel.g) && GL.key !== compSel.g) {
    applyGlider(compSel.g);
    refreshMenu();
  }
  compSave();
}
/* Before a competition day launches from the results screen (FLY DAY n, NEW COMPETITION): a 14-day competition flies days 8-14 at
     Henson's Gap and starts again at Lookout, so the site may have to change (and load) first. cb launches. */
function compNextDay(cb) {
  const w = isComp() ? SW.comp.nextWorld() : worldKey;
  if (w !== worldKey) switchWorld(w);
  ensureWorld(cb);
}
$('btnCompGo').addEventListener('click', () => {
  if (state === 'loading') return;
  compSetup();
  const perm = enableSensors();
  initAudio();
  tryFullscreen();
  requestWake();
  perm.then(() => ensureWorld(beginCountdown));
});
$('btnCompEnd').addEventListener('click', () =>
  armEnd('page', () => endComp({ w: compSel.t === 't14' ? 'both' : compSel.w, c: compSel.c, t: compSel.t }))
);
$('btnCompEndHome').addEventListener('click', () => {
  const u = compUnderway();
  if (u) armEnd('home', () => endComp(u));
});
$('btnComp').addEventListener('click', () => {
  const u = compUnderway();
  if (u) {
    if (u.w !== 'both') compSel.w = u.w;
    compSel.c = u.c;
    compSel.t = u.t;
    compSel.g = COMP_GL[u.c].includes(compSel.g) ? compSel.g : COMP_GL[u.c].includes(GL.key) ? GL.key : COMP_GL[u.c][0];
    compSave();
  }
  refreshComp();
  menuPage('comp');
}); // (opens on the one under way, flown last)
SW._compReady = true;
refreshComp();
$('btnSim').addEventListener('click', () => {
  if (isComp()) pickMode(CLS[xcCls].list.find(modeOK) || 'free');
  menuPage('site');
}); // (custom flight: competitions live on their own page now)
$('btnFlyLast').addEventListener('click', () => $('btnFly').click());
$('btnSettings').addEventListener('click', () => menuPage('settings'));
$('btnHudMenu').addEventListener('click', () => {
  drawHudOpts();
  menu.hidden = true;
  $('hudSet').hidden = false;
});
$('btnStepBack').addEventListener('click', () => {
  const st = stepList(),
    i = st.indexOf(menuPg);
  menuPage(i > 0 ? st[i - 1] : 'home');
});
$('btnStepNext').addEventListener('click', () => {
  const st = stepList(),
    i = st.indexOf(menuPg);
  if (i >= 0 && i < st.length - 1) menuPage(st[i + 1]);
});
document.title = 'Sink or Soar';
menuSync();
