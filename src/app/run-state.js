/* Game state machine variable, race/free mode, run bookkeeping, score object, resetRun().
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: modes/comp.js, sim/day.js, render/day-light.js, modes/lessons.js, util/util.js, app/shared.js, ui/menus.js, modes/xc.js, input/input-state.js, sim/flight-state.js, sim/wind.js,
     render/gfx.js, modes/rivals.js, render/glider-model.js, THREE (three.js r128, loaded from index.html).
   Used by: 29 other files (most of the game).
*/
'use strict';
let state = 'menu',
  mode = ['free', 'trick', 'race', 'comp', 'comps', ...SW.SPORT, ...SW.OPEN].includes(store.get('mode')) ? store.get('mode') : 'comp',
  worldKey = SW.worlds[store.get('world')] ? store.get('world') : 'lookout'; // first launch: Lookout, open competition
let landed = false,
  elapsed = 0,
  penalty = 0,
  nextGate = 0,
  hits = 0,
  prevState = 'flying',
  crashCause = '',
  atSetup = false; // standing at the set-up area of a Full day (src/ui/setup-area.js), also while a menu lies over it
const score = { banked: 0, combo: 0, mult: 1, outT: 0, loops: 0, rolls: 0, orbs: 0 };
if (SW.race.CARD) SW.worlds.lookout.race = SW.race.CARD; // (on the menu's card of the site too, before its map is loaded)
const gates = () => E.gates;
const racing = () => mode === 'race',
  isComp = () => mode === 'comp' || mode === 'comps',
  xcMode = () => isComp() || SW.SPORT.includes(mode) || SW.OPEN.includes(mode); // SW.OPEN = the open class tasks, comp = all of them in turn (src/modes/comp.js)
// Turnpoints to fly: a cross-country task, or a day of the Wingman Weekend that has one (src/modes/wingman.js)
const onTask = () => (xcMode() && !!SW.xc.task) || SW.wingman.task();
// A mode this world can fly (cross-country needs the world's task; a site can name the only ones it has: `only` in the world's file)
const menuSite = () => SW.worlds[SW.menuWorld || worldKey] || {};
const modeOK = m =>
  (!menuSite().only || menuSite().only.includes(m) || (['comp', 'comps'].includes(m) && SW.tour.event())) &&
  (m !== 'race' || !!menuSite().race) &&
  (m !== 'xc' || !!SW.xc.task) &&
  (m === 'xc' || !(SW.OPEN.includes(m) || SW.SPORT.includes(m)) || SW.xc.has(m)) &&
  (m !== 'comp' || SW.OPEN_COMP.slice(0, 5).every(k => SW.xc.has(k))) &&
  (m !== 'comps' || SW.SPORT_COMP.slice(0, 5).every(k => SW.xc.has(k)));

/* The pilot back at the start, standing ready: also used for another launch attempt the same day (blown launch in cross-country). */
function resetPilot() {
  atSetup = false;
  resetFallout(); // (src/sim/wind.js)
  SW.coring.reset();
  camLook.yaw = camLook.pit = camLook.yawS = camLook.pitS = 0;
  finK = 0;
  resetVG(); // launch with the VG loose
  S.landAnim = null;
  S.landKind = null;
  S.noseUp = 0;
  S.fl = 0;
  S.dart = false;
  S.injured = false;
  S.hitTree = false;
  S.crashTier = 0; // (the last crash's tier: src/sim/scoring.js crash)
  ffReset();
  clearWhack();
  CRASH.reset(); // a mended glider (src/render/crash-fx.js)
  SW.breakup.reset();
  SW.breakupCam.reset();
  const st = E.world.start;
  S.heading.set(st.dx, 0, st.dz).normalize();
  S.gs = 0;
  // Cliff launch where the world has an edge in front of the start (not on a ramp world such as Lookout, which has runLen).
  S.edgeD = st.runLen ? -1 : U.findEdge(E.groundAt, st.x, st.z, S.heading.x, S.heading.z);
  S.launchT = 0;
  const stand = Math.max(0, S.edgeD - 1.2),
    sx = st.x + S.heading.x * stand,
    sz = st.z + S.heading.z * stand;
  S.launchG = E.gridH(sx, sz);
  S.pos.set(sx, S.launchG + 2.7, sz);
  updateWind();
  newLaunchCycle();
  placeStreamer();
  const yaw = Math.atan2(-S.heading.x, -S.heading.z);
  S.lA = S.lA || 0;
  S.q.setFromEuler(new THREE.Euler(standAtt() * DEG, yaw, 0, 'YXZ')); // already at the standing attitude on the ramp (no snap on the first tap)
  S.vdir.copy(S.heading);
  S.upright = false;
  S.v = 0;
  S.runD = 0;
  S.airT = 0;
  S.schoolApproach = null;
  S.vario = 0;
  S.lift = 0;
  S.prevV = 0;
  S.climb = 0;
  S.maxV = 0;
  S.prox = 99;
  S.agl = 0;
  S.loopAcc = 0;
  S.rollAcc = 0;
  S.loopOn = false;
  S.loopDue = S.loopPush = 0;
  S.vHold = 0;
  S.vPeak = 0;
  S.stallT = 0;
  S.pose = 0;
  S.rolling = null; // on the wheels, and how flat the ground has pushed the pilot (src/sim/hill-flight.js)
  S.dragK = S.flPk = 0;
  wearGear(); // your harness (in career mode the Tenax only once it is bought)
  SW.apron.set(staysUpright() || SW.career.apron()); // the training hills' harness, and career mode's until you own a pod (src/render/lesson-gear.js)
  S.stalled = false;
  S.stallWait = 0; // s a stall lasts at least, when it isn't the usual one (src/sim/tail-launch.js)
  S.missing = 0; // m/s of air that the wing missed at the end of the ramp (the same)
  SW.launchTrouble.reset(); // S.trouble (src/sim/launch-trouble.js)
  S.spin = 0;
  S.spinRec = 0;
  S.spinAcc = 0;
  S.diveT = 0;
  S.pushT = S.deepT = S.outMem = 0;
  S.snapDown = 0; // (src/sim/snap-push.js)
  S.dvMem = 0;
  S.deepK = 0;
  S.vhRel = 0;
  S.ldT0 = 0;
  S.runAtt = null;
  S.runVy = 0;
  S.pdT = 0;
  S.pushMem = 0;
  S.pdK = 0;
  S.lightSt = 0;
  S.lightStall = false;
  S.swoopDive = false;
  S.ldT = 0;
  S.lwK = 0;
  S.rollOn = false;
  woReset();
  SW.settle.reset();
  SW.swoopAssist.reset();
  SW.vgTwitch.reset();
  SW.monkey.reset();
  snapCamera();
}
/* Spectator mode (src/modes/spectate.js): following another pilot. from = the state you left (ready, flying, landed, crashed), i = the pilot,
     dayOn = you sat out at the start, so the day clock runs on while you stand there, pending = the result screen held back while you watch. */
const WATCH = { on: false, free: false, from: null, i: 0, auto: true, dayOn: false, pending: null, started: false };
let launchTries = 0; // blown launches so far today (cross-country: 3 attempts a day)
// Set the wind level (0 calm .. , the rows of WLEVELS).
function setWind(level) {
  wind.level = level;
  wind.on = level > 0;
}
// The strongest wind the site offers: Medium at the training hills.
const windMost = () => (worldKey === 'hills' ? 2 : WLEVELS.length - 1);
// The wind picked in the menu, as far as the site has it. A site with one steady wind (steadyWind, sim/wind.js) has nothing to pick: the pick is kept for the others.
let fromSteady = false;
function pickedWind() {
  const st = store.get('windLevel'),
    was = fromSteady;
  fromSteady = !!SW.worlds[worldKey].steadyWind;
  if (fromSteady) return STEADY;
  return Math.min(windMost(), st !== null && WLEVELS[+st] ? +st : was ? wlev : wind.level);
}
function resetRun() {
  if (SW.flightLog) SW.flightLog.left(); // (before the clock and the tallies are cleared: services/flight-log.js)
  SW.day.stop(); // midday, unless a Full day starts its clock right after this (src/modes/full-day.js begin)
  {
    // competition days and daily flying bring their own wind (SW.comp.wind, SW.fullDay.windLevel); any other flight goes back to the wind picked in the menu
    // (a lesson of the training hills brings its own too, straight up the slope: src/modes/lessons.js; so does a placeholder lesson of career mode)
    const placeholder = SW.career.hill() ? SW.career.current() : null,
      lv = SW.lessons.on()
        ? SW.lessons.wind()
        : isComp()
          ? SW.comp.wind()
          : SW.fullDay.picked()
            ? SW.fullDay.windLevel()
            : SW.race.on && racing()
              ? SW.race.WIND
              : SW.career.school()
                ? 0
                : placeholder
                  ? placeholder.wind
                  : pickedWind();
    if (lv !== wind.level) setWind(lv);
    wind.rollDay(lv); // the day's wind direction: sometimes cross
    if (SW.lessons.on() || (SW.race.on && racing())) wind.dayCross = wind.dayOff = 0;
  }
  if (!E.world) return; // before the first launch there is no world to stand in yet; ensureWorld (menus.js) calls this again
  E.treeFar = SW.FEAT.nearTreesOnly ? 4000 : 0; // m: phones draw trees within 4 km only (0 = all of them)
  if (E.world.newFlight) E.world.newFlight(); // a new thermal layout every flight (Lookout: docs/PHYSICS.md)
  SW.dayLight.newMorning(); // (the training hills: the hour of this flight)
  resetPilot();
  launchTries = 0;
  elapsed = penalty = nextGate = hits = 0;
  crashCause = '';
  flogReset();
  hlReset();
  Object.assign(score, { banked: 0, combo: 0, mult: 1, outT: 0, loops: 0, rolls: 0, orbs: 0, wos: 0 });
  fsReset();
  trickReps = {}; // (freestyle swoops: src/modes/freestyle.js)
  SW.wingman.leave(); // (its task comes back in SW.fullDay.begin)
  SW.xc.reset();
  SW.rivals.order = isComp() ? SW.comp.order() : null;
  SW.rivals.outNames = isComp() ? SW.comp.out() : [];
  SW.dayRivals.stop(); // (the Daily comp's own come back in SW.fullDay.begin)
  SW.rivals.reset();
  rivalT = 0;
  lastPlace = 0;
  Object.assign(WATCH, { on: false, free: false, dayOn: false, pending: null });
  document.body.classList.remove('watching');
  startBeep = 0;
  landed = false;
  SW.race.begin();
  gates().forEach(g => {
    g.state = 'todo';
    g.prevS = -1;
  });
  snapCamera();
}
