/* Leaderboard UI and result posting (uses SW.board, offline outside the Claude artifact viewer).
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: services/scoreboard.js, util/util.js, app/shared.js, app/run-state.js, modes/xc.js, sim/flight-state.js, ui/analysis.js,
     modes/comp.js, ui/menus.js, ui/hud.js, audio/audio.js, dev/dev-tools.js, input/devices.js, input/input-state.js, render/camera.js,
     sim/scoring.js, sim/launch.js, app/still-menu.js.
   Used by: input/devices.js, sim/launch.js, ui/menus.js, dev/dev-tools.js, app/main-loop.js.
*/
'use strict';
/* ---------- Scoreboard ---------- */
const B = SW.board,
  resBoard = $('resBoard');
const boardKey = (w, m) => `${w}.${m}`;
const callsignInput = $('callsign');
let callsign = B.cleanCallsign(store.get('callsign')) || `Pilot ${100 + Math.floor(Math.random() * 900)}`;
callsignInput.value = callsign;
callsignInput.addEventListener('change', () => {
  callsign = B.cleanCallsign(callsignInput.value) || callsign;
  callsignInput.value = callsign;
  store.set('callsign', callsign);
});
['keydown', 'keyup'].forEach(t => callsignInput.addEventListener(t, e => e.stopPropagation()));
function postRun(kind, final, total) {
  // the shared board is artifact-only; the Simulator keeps just your bests (MY BESTS below)
  resBoard.textContent = '';
  const counts = racing() ? kind === 'finish' : final > 0;
  if (!counts || B.status === 'offline' || B.status === 'error' || B.status === 'readonly') return;
  const key = boardKey(worldKey, mode),
    entry = { score: final, time: Math.round(total * 100) / 100, gates: racing() ? hits : 0, orbs: score.orbs };
  if (xcMode()) entry.dist = Math.round(SW.xc.distance(S.pos) / 100) / 10;
  {
    const tr = SW.analysis.pack();
    if (tr && tr.length < 24000) entry.track = tr;
  }
  B.submit(key, entry, callsign).then(r => {
    if (r.posted) resBoard.textContent = 'Posted to the scoreboard.';
  });
}
/* ---------- MY BESTS (Friends release Phase 5) ----------
     Two tabs (Lookout, Henson's), one list grouped by flight type. Rows come from the saved bests (store 'best.<world>.<mode>[.v2]',
     date 'bestdate.<...>', track 'track.best.<...>'); tasks never flown are not listed. Tap a row for its flight analysis. */
let boardWorld = worldKey;
const boardEl = $('board'),
  boardList = $('boardList'),
  boardNote = $('boardNote');
const BEST_GROUPS = [
  ['Free flight', ['free']],
  ['Freestyle', ['trick']],
  ...(Object.values(SW.worlds).some(w => w.race) ? [['Race', ['race']]] : []),
  ['Sport tasks', SW.SPORT],
  ['Open tasks', SW.OPEN],
  ['Competition', ['comp', 'comps']],
  ...(SW.MILK.length ? [['Milk run', SW.MILK]] : [])
];
// (bestSuffix: menus.js, next to bestKey)
function renderBoard() {
  if (boardEl.hidden) return;
  boardList.innerHTML = '';
  let any = false;
  BEST_GROUPS.forEach(([title, modes]) => {
    const rows = modes
      .map(m => {
        const k = `best.${boardWorld}.${m}${bestSuffix(boardWorld, m)}`,
          v = parseFloat(store.get(k));
        return isFinite(v) && v > 0 ? { m, k, v, d: store.get('date.' + k) } : null;
      })
      .filter(Boolean);
    if (!rows.length) return;
    any = true;
    const h = document.createElement('li');
    h.className = 'grp';
    h.textContent = title;
    boardList.append(h);
    rows.forEach(r => {
      const li = document.createElement('li'),
        t = store.get('track.' + r.k),
        tr = t ? SW.analysis.unpack(t) : null;
      li.append(cell(MODE_NAME(r.m), 'cs'), cell(fmtN(r.v), 'sc'), cell(r.d || '', 'tm'));
      if (tr) li.append(analBtn(() => SW.analysis.openSaved(tr, [], 'board')));
      boardList.append(li);
    });
  });
  if (!any) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = `No flights saved at ${SW.worlds[boardWorld].name} yet. Fly one and your best shows here.`;
    boardList.append(li);
  }
  boardNote.textContent = 'Saved on this device only.';
}
function analBtn(go) {
  const b = document.createElement('button');
  b.className = 'gh';
  b.textContent = 'ANALYSIS';
  if (boardWorld !== worldKey) {
    b.disabled = true;
    b.title = 'Load this site from the menu first to see the flight over it';
  }
  b.addEventListener('click', () => ensureWorld(go)); // (phones: the site is loaded first if no flight has done that yet)
  return b;
}
function cell(text, cls) {
  const s = document.createElement('span');
  s.className = cls;
  s.textContent = text;
  return s;
}
const boardWorldList = () =>
  Object.values(SW.worlds)
    .filter(w => w.key === 'lookout' || w.key === 'hensons')
    .map(w => ({ key: w.key, name: w.name }));
radioGroup($('boardWorlds'), boardWorldList(), 'bworld', boardWorld, k => {
  boardWorld = k;
  renderBoard();
});
function openBoard(from) {
  boardEl.dataset.from = from;
  boardEl.hidden = false;
  $(from).hidden = true;
  boardWorld = SW.worlds[worldKey] && boardWorldList().some(w => w.key === worldKey) ? worldKey : 'lookout';
  $('boardWorlds')
    .querySelectorAll('[role=radio]')
    .forEach(x => x.setAttribute('aria-checked', String(x.dataset.bworld === boardWorld)));
  renderBoard();
  $('btnBoardClose').focus();
}
$('btnBoard').addEventListener('click', () => openBoard('menu'));
$('btnResBoard').addEventListener('click', () => openBoard('result'));
$('btnBoardClose').addEventListener('click', () => {
  boardEl.hidden = true;
  $(boardEl.dataset.from || 'menu').hidden = false;
});
B.init();
let wakeLock = null;
function requestWake() {
  try {
    if (navigator.wakeLock)
      navigator.wakeLock
        .request('screen')
        .then(l => {
          wakeLock = l;
        })
        .catch(() => {});
  } catch (e) {
    /* unsupported */
  }
}
function tryFullscreen() {
  const d = document.documentElement;
  try {
    const p = (d.requestFullscreen || d.webkitRequestFullscreen || (() => null)).call(d);
    if (p && p.catch) p.catch(() => {}); // (no landscape lock; the screen follows however the phone is held)
  } catch (e) {
    /* unsupported */
  }
}
function beginCountdown() {
  if (isComp() && SW.comp.over()) {
    SW.comp.reset();
    E.setMode(mode);
  } // the last competition is over (every day flown, or you were injured): start a new one
  resetRun();
  menu.hidden = true;
  result.hidden = true;
  pauseMenu.hidden = true;
  hud.hidden = false;
  count.hidden = true;
  $('btnEnd').hidden = racing();
  state = 'ready';
  stillMenu.wake(); // phones: the frame loop stood still on the menu
  hintShown = false; // stand at the start; a tap starts the run (src/sim/launch.js)
  beep(520, 0.1, 0.12);
  if (SW.towOn && SW.towOn() && !SW._towing && typeof startAirborne === 'function') {
    SW._towing = true;
    try {
      startAirborne('l2000');
      store.set('flights', String((parseInt(store.get('flights') || '0', 10) || 0) + 1));
    } finally {
      SW._towing = false;
    }
  } // aerotow start (free flight / freestyle, menus.js)
}
$('btnFly').addEventListener('click', () => {
  if (state === 'loading') return;
  const perm = enableSensors();
  initAudio();
  tryFullscreen();
  requestWake();
  perm.then(() => (isComp() ? compNextDay(beginCountdown) : ensureWorld(beginCountdown))); // (a 14-day competition changes site after day 7)
});
$('btnAgain').addEventListener('click', () => {
  initAudio();
  if (isComp()) compNextDay(beginCountdown);
  else beginCountdown();
});
$('btnMenu').addEventListener('click', () => {
  result.hidden = true;
  menu.hidden = false;
  menuPage('home');
  state = 'menu';
  resetRun();
});
function togglePause() {
  if (state === 'flying' || state === 'ready' || state === 'launch' || state === 'watch') {
    prevState = state;
    state = 'paused';
    pauseMenu.hidden = false;
    steering.sync(); // (RECALIBRATE only while tilt steers)
    $('btnResume').focus();
  } else if (state === 'paused') resume();
}
function resume() {
  pauseMenu.hidden = true;
  state = prevState;
}
$('btnPause').addEventListener('click', togglePause);
$('btnCam').addEventListener('click', toggleCam);
$('btnResume').addEventListener('click', resume);
$('btnCalib').addEventListener('click', () => {
  calibrate();
  showFlash('LEVEL SET', false);
  resume();
});
$('btnRestart').addEventListener('click', beginCountdown);
$('btnEnd').addEventListener('click', () => {
  WATCH.on = false;
  WATCH.pending = null;
  document.body.classList.remove('watching');
  bankCombo();
  state = 'ended';
  showResult('end');
});
$('btnQuit').addEventListener('click', () => {
  pauseMenu.hidden = true;
  hud.hidden = true;
  menu.hidden = false;
  menuPage('home');
  state = 'menu';
  resetRun();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && (state === 'flying' || state === 'ready' || state === 'launch' || state === 'watch')) togglePause();
  if (!document.hidden && wakeLock === null && state !== 'menu') requestWake();
});
let hintShown = false;
function updateHint() {
  if (state !== 'flying' || hintShown) return;
  hintShown = true;
  const coarse = window.matchMedia && matchMedia('(pointer:coarse)').matches;
  if (!firstFlights()) return; // longer tips: first 3 flights only (src/sim/launch.js)
  const thermalTip = 'Thermals sit under the clouds and where birds circle. Circle tight when the vario beeps.';
  el.hint.textContent =
    steering.by() === 'tilt'
      ? 'Tilt your phone to steer. Pull in to go fast, push out to slow down.'
      : coarse
        ? 'Drag up to climb, down to dive, sideways to bank.'
        : 'Arrow keys or WASD steer. C switches camera.';
  if (xcMode()) el.hint.textContent = thermalTip;
  else if (!racing()) el.hint.textContent += ' ' + thermalTip;
  el.hint.textContent += ' Pause for HOW TO FLY.';
  el.hint.hidden = false;
  // Gone after 3 s, or as soon as you start flying the bar (the start-up pop-ups lingered into the flight).
  const t0 = performance.now(),
    off = () => {
      if (el.hint.hidden) return;
      if (performance.now() - t0 > 3000 || Math.abs(input.roll) > 0.25 || Math.abs(input.pitch) > 0.25) el.hint.hidden = true;
      else setTimeout(off, 150);
    };
  setTimeout(off, 600);
}
