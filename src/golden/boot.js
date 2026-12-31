/* Golden Hour: the door. Opens the mode, starts and restarts runs, and hands the game back to the classic simulator.
     SW.golden.open()                  the mode's start screen (from its tile on the home page's second tab; the page's front door with SW.FEAT.goldenFront)
     SW.golden.start(course, glider)   fly: builds the world if it is not built, then starts a run in the air
     SW.golden.restart()               the same course and glider again
     SW.golden.close()                 back to the classic menu, with the classic picks (site, glider, mode, wind) as they were
     SW.golden.action()                Space, a tap or pad A: start from the start screen, boost in flight, fly again from the result
   While the mode is open the classic game's saved picks are not written (the mode picks its own site and glider), the classic result screen
   is not shown, and the classic buttons of the pause menu restart or leave the mode.
   Uses: golden/core.js, rules.js, flight.js, ui/menus.js (switchWorld, ensureWorld), ui/scoreboard-ui.js (toMenu), config/gliders.js
   (applyGlider), dev/dev-tools.js (freshRun), app/shared.js (store, $), audio/golden-sound.js when it is loaded.
   Used by: golden/hud.js, app/main-loop.js. Load order: last of the src/golden/ files, after app/main-loop.js. */
'use strict';
(() => {
  const GH = SW.golden;
  if (!SW.FEAT.golden) return; // (the mode is not offered on this page: nothing below runs)

  /* ---------- The classic game's picks are left as they were ---------- */
  const CLASSIC_KEYS = ['world', 'glider', 'gliderHills', 'mode', 'windLevel', 'flights'];
  const setReal = store.set;
  store.set = (k, v) => (GH.active && CLASSIC_KEYS.includes(k) ? undefined : setReal(k, v));
  let classic = null; // { world, glider, mode, wind }: what the classic game had picked when the mode took over

  /* ---------- Starting ---------- */
  let busy = false; // the world is being built
  function start(courseKey, gliderKey) {
    if (busy) return;
    let def = GH.courseInfo(courseKey || GH.save.course),
      gl = GH.glider(gliderKey || GH.save.glider);
    if (!GH.unlocked(def) || !SW.worlds[def.world]) def = GH.courses[0];
    if (!GH.unlocked(gl)) gl = GH.gliders[0];
    GH.def = def;
    GH.save.course = def.key;
    GH.save.glider = gl.key;
    GH.keep();
    if (!classic) classic = { world: worldKey, glider: GL.key, mode, wind: wind.level };
    if (!GH.active) GH.setPhase('title');
    enableSensors();
    initAudio();
    requestWake();
    mode = 'free';
    if (worldKey !== def.world || SW.menuWorld) switchWorld(def.world);
    if (GL.key !== gl.key) applyGlider(gl.key);
    SW.engine.setMode(mode);
    busy = true;
    document.body.classList.add('golden-busy');
    ensureWorld(fly, () => {
      busy = false;
      document.body.classList.remove('golden-busy');
    });
  }
  function fly() {
    busy = false;
    document.body.classList.remove('golden-busy');
    freshRun(); // the classic run, reset, without a launch (dev/dev-tools.js)
    setWind(0);
    GH.begin();
  }
  const restart = () => start(GH.save.course, GH.save.glider);

  /* ---------- The start screen, and leaving ---------- */
  function open() {
    if (GH.phase === 'run' || GH.phase === 'ending' || GH.phase === 'result') {
      GH.setArcade(false);
      toMenu(); // (the classic menu, hidden under the mode's start screen: the flight is put away)
    }
    GH.setPhase('title');
  }
  function close() {
    GH.setArcade(false);
    GH.setPhase('off');
    if (classic) {
      mode = classic.mode;
      if (worldKey !== classic.world) switchWorld(classic.world);
      if (GL.key !== classic.glider) applyGlider(classic.glider);
      setWind(classic.wind);
      classic = null;
    }
    toMenu();
  }
  function action() {
    if (GH.phase === 'run') GH.boost();
    else if (GH.phase === 'result') restart();
    else if (GH.phase === 'title') start();
  }
  Object.assign(GH, { start, restart, open, close, action });

  /* ---------- The classic game's own ways in and out ---------- */
  const tapReal = launchTap;
  launchTap = () => (GH.active ? action() : tapReal());
  const resultReal = showResult;
  showResult = (kind, lost) => (GH.active ? undefined : resultReal(kind, lost));
  // The pause menu's buttons: FLY AGAIN restarts the run, the ways out lead to the mode's start screen.
  const take = (id, fn) => {
    const b = $(id);
    if (b)
      b.addEventListener(
        'click',
        e => {
          if (!GH.active) return;
          e.stopImmediatePropagation();
          e.preventDefault();
          fn();
        },
        true
      );
  };
  const unpause = () => {
    if (state === 'paused') togglePause();
  };
  take('btnRestart', () => {
    unpause();
    restart();
  });
  take('btnQuit', () => {
    unpause();
    open();
  });
  take('btnMenu', open);
  take('btnAgain', restart);
  window.addEventListener('keydown', e => {
    if (!GH.active || e.repeat || /input|textarea/i.test((e.target && e.target.tagName) || '')) return;
    if (e.code === 'KeyR' && (GH.phase === 'run' || GH.phase === 'result' || GH.phase === 'ending')) restart();
    else if (e.code === 'Enter' && (GH.phase === 'title' || GH.phase === 'result')) action();
  });

  /* ---------- The sound (audio/golden-sound.js), where it is loaded ---------- */
  const snd = SW.goldenSound;
  if (snd) {
    const on = (name, fn) => GH.on(name, fn);
    on('phase', e => {
      if (e.to === 'title') snd.title();
      else if (e.from === 'title') snd.titleEnd();
      if (e.to === 'off') snd.end();
    });
    on('runStart', () => snd.begin({ seed: GH.save.runs }));
    on('frame', e => {
      if (GH.phase !== 'run' && GH.phase !== 'ending') return;
      const run = GH.run,
        C = GH.course;
      snd.frame({
        dt: e.dt,
        progress: run.s / C.len,
        sun: run.daylight / GH.cfg.day.max,
        lift: S.lift || 0,
        cliff: run.skimT > 0 ? 1 : SW.util.smooth(60, 15, S.prox || 99),
        boost: run.boostT > 0 ? 1 : 0,
        speed: S.v
      });
    });
    on('light', e => snd.light(e.chain - 1));
    on('ring', e => snd.ring(e.chain - 1, e.whole));
    on('burst', () => snd.burst());
    on('thermalIn', () => snd.thermal());
    on('thermalTop', () => snd.thermalTop());
    on('camp', () => snd.camp());
    on('flowFull', () => snd.flowFull());
    on('boost', () => snd.boost());
    on('boostEnd', () => snd.boostEnd());
    on('secondWind', () => snd.secondWind());
    on('scrape', () => snd.scrape());
    on('skim', () => snd.nearMiss());
    on('sunLow', () => snd.sunLow());
    on('sunset', () => snd.sunset());
    on('chainBreak', () => snd.chainBreak());
    on('unlock', () => snd.unlock());
    on('runEnd', e => snd.result(e.reason));
  }

  /* ---------- The tab on the classic home page ---------- */
  // The way back to the mode for a player who went to the classic game. The mode's tile is on a second tab of the home page, so that the
  // first tab's tiles cover no more of the picture than they need. Without the mode there are no tabs.
  function tab() {
    const flying = $('cardSim');
    if (!flying || !flying.before || $('btnGolden')) return;
    const bar = document.createElement('div');
    bar.className = 'rackTabs';
    bar.setAttribute('role', 'tablist');
    const panel = document.createElement('div');
    panel.id = 'cardGolden';
    panel.className = 'rackModes';
    panel.hidden = true;
    panel.innerHTML =
      '<button id="btnGolden" class="rackTile"><span class="rackPrint"></span><span class="flyT">GOLDEN HOUR</span><span class="opt-s">Race the sunset</span></button>';
    const tabs = [
      ['tabFly', 'FLY', flying],
      ['tabGolden', 'GOLDEN HOUR', panel]
    ].map(([id, words, shows]) => {
      const t = document.createElement('button');
      t.type = 'button';
      t.id = id;
      t.textContent = words;
      t.setAttribute('role', 'tab');
      t.setAttribute('aria-controls', shows.id);
      t.addEventListener('click', () => pick(t));
      bar.append(t);
      return { t, shows };
    });
    const pick = chosen =>
      tabs.forEach(({ t, shows }) => {
        t.setAttribute('aria-selected', String(t === chosen));
        shows.hidden = t !== chosen;
      });
    flying.before(bar);
    flying.after(panel);
    pick(tabs[0].t);
    $('btnGolden').addEventListener('click', () => {
      store.set('goldenDoor', 'golden');
      open();
    });
  }
  tab();

  /* ---------- The front door ---------- */
  // Only on a page that makes the mode its front door (SW_FEATURES.goldenFront; docs/DEV-ONLY.md). The classic menu opened a moment ago
  // (app/main-loop.js). The mode's start screen goes over it, unless the player went to the classic game last time (hud.js keeps that as
  // `door`). On any other page the way in is the tab above.
  if (SW.FEAT.goldenFront && store.get('goldenDoor') !== 'classic') open();
})();
