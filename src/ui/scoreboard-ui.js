/* Leaderboard UI and result posting (uses SW.board, offline outside the Claude artifact viewer).
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: services/scoreboard.js, services/online.js, sim/free-score.js, util/util.js, app/shared.js, app/run-state.js, modes/xc.js, sim/flight-state.js, ui/analysis.js,
     modes/comp.js, ui/menus.js, ui/hud.js, audio/audio.js, dev/dev-tools.js, input/devices.js, input/input-state.js, render/camera.js,
     sim/scoring.js, sim/launch.js, app/still-menu.js, sim/day.js, modes/full-day.js, ui/setup-area.js.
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
function setCallsign(words) {
  callsign = B.cleanCallsign(words) || callsign;
  callsignInput.value = callsign;
  store.set('callsign', callsign);
}
callsignInput.addEventListener('change', () => setCallsign(callsignInput.value));
// The name the player chose, '' until they have (the made-up "Pilot 123" is not kept). Career mode asks for it (ui/career-ui.js)
SW.pilot = { name: () => B.cleanCallsign(store.get('callsign')), setName: setCallsign };
['keydown', 'keyup'].forEach(t => callsignInput.addEventListener(t, e => e.stopPropagation()));
// What the flight that just ended is worth on the shared scoreboard (tools/scores/README.md says what counts).
let ranked = true; // false for a tow or a DEV start (beginCountdown)
function shareRun(kind, final) {
  const hurt = S.injured || (xcMode() && youInjured()),
    how = hurt ? 'injured' : kind === 'crash' ? (SW.breakup.soft() ? 'parachute' : 'crash') : kind === 'end' ? 'ended' : kind,
    log = SW.flightLog.end(how, final),
    more = log ? { log } : {};
  if (!ranked || hurt || kind === 'crash' || (worldKey !== 'lookout' && worldKey !== 'hensons')) return SW.online.flight(more);
  const f = { site: worldKey, ...more };
  if (ffOn()) {
    f.air = Math.round(FF.air * 10) / 10;
    f.dist = Math.round(Math.max(FF.far, xcMode() ? SW.xc.distance(S.pos) : 0));
  } else f.air = Math.round(elapsed * 10) / 10;
  if (isComp()) f.comp = +$('resTitle').dataset.comp || 0;
  if (freestyle()) f.aero = final;
  return SW.online.flight(f);
}
function postRun(kind, final, total) {
  shareRun(kind, final);
  // the board below is the claude.ai page's own; elsewhere the Simulator keeps your bests here (MY BESTS) and sends to the shared one above
  resBoard.textContent = '';
  const counts = racing() ? kind === 'finish' : final > 0;
  if (SW.wingman.on() || SW.career.on() || worldKey === 'hills') return; // (scored out of 100: not to be compared with a free flight; lessons are not for the board)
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
/* ---------- MY BESTS ----------
     Two tabs (Lookout, Henson's), one list grouped by flight type. Rows come from the saved bests (store 'best.<world>.<mode>[.v2]',
     date 'bestdate.<...>', track 'track.best.<...>'); tasks never flown are not listed. Tap a row for its flight analysis. */
let boardWorld = worldKey;
const boardEl = $('board'),
  boardList = $('boardList'),
  boardNote = $('boardNote');
const BEST_GROUPS = [
  ['Free flight', ['free']],
  [
    'Daily flying',
    [
      { key: 'free.v2.day', name: 'Best flight' },
      { key: 'free.v2.day.total', name: 'Best day, all flights' },
      { key: 'free.v2.day.air', name: 'Most time in the air in a day', show: s => SW.fullDay.inAir(s) }
    ]
  ], // (src/modes/full-day.js)
  [
    'Wingman Weekend',
    [
      { key: 'free.v2.wing', name: 'Best flight, of 100' },
      { key: 'free.v2.wing.total', name: 'Best weekend, of 300' }
    ]
  ], // (src/modes/wingman.js)
  ['Freestyle', ['trick']],
  ...(Object.values(SW.worlds).some(w => w.race) ? [['Race', ['race']]] : []),
  ['Sport tasks', SW.SPORT],
  ['Open tasks', SW.OPEN],
  ['Competition', ['comp', 'comps']]
];
/* ---------- ALL PILOTS: the shared scoreboard (src/services/online.js) ---------- */
const BOARD_KINDS = [
    { key: 'time', name: 'Longest flight', show: v => flightClock(v) },
    { key: 'dist', name: 'Farthest', show: v => dist1(v) },
    { key: 'comp', name: 'Comp day', show: v => fmtN(v) },
    { key: 'aero', name: 'Aerobatics', show: v => fmtN(v) }
  ],
  flightClock = s => {
    const h = Math.floor(s / 3600),
      m = Math.floor(s / 60) % 60,
      pad = n => String(Math.floor(n)).padStart(2, '0');
    return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
  };
let boardWho = 'mine',
  boardKind = 'time',
  boardPeriod = 'all',
  boardAsk = 0; // (only the answer to the last question is shown)
function renderAll() {
  const ask = ++boardAsk;
  boardList.innerHTML = '';
  boardList.append(note('empty', 'Loading\u2026'));
  SW.online.top(boardKind, boardPeriod).then(
    rows => {
      if (ask !== boardAsk || boardWho !== 'all') return;
      const kind = BOARD_KINDS.find(k => k.key === boardKind);
      boardList.innerHTML = '';
      if (!rows.length)
        boardList.append(note('empty', boardPeriod === 'week' ? 'Nobody has flown this week yet.' : 'No flights yet. Be the first.'));
      rows.forEach((r, i) => {
        const li = document.createElement('li');
        if (r.you) li.className = 'me';
        li.append(
          span('rk', String(i + 1)),
          span('cs', r.name),
          span('sc', kind.show(r.value)),
          span('tm', SW.worlds[r.site] ? SW.worlds[r.site].name : '')
        );
        boardList.append(li);
      });
    },
    () => {
      if (ask !== boardAsk || boardWho !== 'all') return;
      boardList.innerHTML = '';
      boardList.append(note('empty', 'The scoreboard can\u2019t be reached. Try again later.'));
    }
  );
  boardNote.textContent =
    (SW.FEAT.flightLog
      ? 'Stored on the game\u2019s server: your pilot name, a random ID and each flight (when, site, glider, mode, time, distance, height, score, how it ended, phone or computer). No email, no location. '
      : 'Stored on the game\u2019s server: your pilot name, a random ID, your best flights and how many you have flown. No email, no location. ') +
    (SW.pilot.name() ? `You fly as ${SW.pilot.name()}.` : 'Set your name in SETTINGS (PILOT).');
}
// The page's parts for the side that is showing.
function showWho() {
  const online = SW.online.on(),
    all = online && boardWho === 'all';
  $('boardWho').hidden = !online;
  $('boardKinds').hidden = $('boardPeriods').hidden = $('boardShare').hidden = !all;
  $('boardWorlds').hidden = all;
  boardList.classList.toggle('all', all);
  $('boardTag').textContent = all ? 'SCOREBOARD' : 'MY BESTS';
  $('boardTitle').textContent = all ? 'All pilots' : 'Your best flights';
  return all;
}
radioGroup(
  $('boardWho'),
  [
    { key: 'mine', name: 'My bests' },
    { key: 'all', name: 'All pilots' }
  ],
  'who',
  boardWho,
  k => {
    boardWho = k;
    renderBoard();
  }
);
radioGroup($('boardKinds'), BOARD_KINDS, 'kind', boardKind, k => {
  boardKind = k;
  renderBoard();
});
radioGroup(
  $('boardPeriods'),
  [
    { key: 'all', name: 'All time' },
    { key: 'week', name: 'This week' }
  ],
  'period',
  boardPeriod,
  k => {
    boardPeriod = k;
    renderBoard();
  }
);
$('optShare').checked = SW.online.sharing();
$('optShare').addEventListener('change', () => SW.online.share($('optShare').checked));
function renderBoard() {
  if (boardEl.hidden) return;
  if (showWho()) return renderAll();
  boardList.innerHTML = '';
  let any = false;
  // Career mode's own, with the day of the career. During the career they are the only ones
  const career = boardWorld === 'lookout' ? SW.careerUi.bests().filter(b => b.v) : [];
  if (career.length) {
    any = true;
    boardList.append(note('grp', 'Career'));
    for (const b of career) {
      const li = document.createElement('li');
      li.append(span('cs', b.name), span('sc', b.v), span('tm', b.day));
      boardList.append(li);
    }
  }
  (SW.career.on() ? [] : BEST_GROUPS).forEach(([title, modes]) => {
    const rows = modes
      .map(m => {
        const k = `best.${boardWorld}.${m.key || m + bestSuffix(m, false, false, boardWorld)}`,
          v = parseFloat(store.get(k));
        return isFinite(v) && v > 0 ? { name: m.name || MODE_NAME(m), k, v, show: m.show || fmtN, d: store.get('date.' + k) } : null;
      })
      .filter(Boolean);
    if (!rows.length) return;
    any = true;
    boardList.append(note('grp', title));
    if (title === 'Wingman Weekend' && SW.fullDay.trophies().some(Boolean)) {
      const li = note('shelf', '');
      li.innerHTML = SW.trophies.shelf(SW.fullDay.trophies());
      boardList.append(li);
    }
    rows.forEach(r => {
      const li = document.createElement('li'),
        t = store.get('track.' + r.k),
        tr = t ? SW.analysis.unpack(t) : null;
      li.append(span('cs', r.name), span('sc', r.show(r.v)), span('tm', r.d || ''));
      if (tr) li.append(analBtn(() => SW.analysis.openSaved(tr, 'board')));
      boardList.append(li);
    });
  });
  if (!any) {
    boardList.append(note('empty', `No flights saved at ${SW.worlds[boardWorld].name} yet. Fly one and your best shows here.`));
  }
  boardNote.textContent = 'Saved on this device only.';
}
// A list line that is only words: a group's title, or the empty list's.
function note(cls, text) {
  const li = document.createElement('li');
  li.className = cls;
  li.textContent = text;
  return li;
}
function analBtn(go) {
  const b = document.createElement('button');
  b.className = 'gh';
  b.textContent = 'ANALYSIS';
  if (boardWorld !== worldKey) {
    b.disabled = true;
    b.title = 'Load this site from the menu first to see the flight over it';
  }
  b.addEventListener('click', () => ensureWorld(go)); // (the site is loaded first if no flight has done that yet)
  return b;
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
  checkRadio($('boardWorlds'), 'bworld', boardWorld);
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
SW.online.visit();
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
  if (SW.igc.on() && !SW.igc.starting()) return SW.igc.again(); // (src/modes/igc-play.js)
  if (isComp() && SW.comp.over()) {
    SW.comp.reset();
    E.setMode(mode);
  } // the last competition is over (every day flown, or you were injured): start a new one
  if (SW.fullDay.picked() && setupArea.backToResults()) return;
  if (SW.fullDay.picked()) SW.fullDay.nextDay(); // (a day that is over makes way for the next: resetRun asks for its wind)
  SW.lessons.again(); // (after a pass the next try is the next lesson)
  const summit = !!(SW.aerotow && SW.aerotow.dropPicked()); // (DEV: released over the Jungfrau)
  ranked = !SW._towing && !summit && !SW.towOn() && !(SW.aerotow && SW.aerotow.picked()); // (a start in the air doesn't go on the shared scoreboard)
  resetRun();
  menu.hidden = true;
  result.hidden = true;
  pauseMenu.hidden = true;
  hud.hidden = false;
  count.hidden = true;
  $('btnEnd').hidden = racing();
  state = 'ready'; // stand at the start; a tap starts the run (src/sim/launch.js)
  if (SW.fullDay.picked()) setupArea.enter(SW._towing); // a Full day starts at the set-up area (_towing: a DEV start in the air)
  stillMenu.wake(); // the frame loop stood still on the menu
  SW.feedback.play('go');
  if (summit && !SW._towing && SW.aerotow.drop()) SW.flightLog.begin('air');
  else if (SW.towOn() && !SW._towing) {
    SW._towing = true;
    try {
      startAirborne('l2000');
      SW.flightLog.begin('tow');
      store.set('flights', String((parseInt(store.get('flights') || '0', 10) || 0) + 1));
    } finally {
      SW._towing = false;
    }
  } // aerotow start (free flight / freestyle, menus.js)
  else if (SW.aerotow && SW.aerotow.picked() && !SW._towing && SW.aerotow.start()) {
    SW.flightLog.begin('aerotow');
    store.set('flights', String((parseInt(store.get('flights') || '0', 10) || 0) + 1)); // from the cart in the landing field (src/sim/aerotow.js)
  }
  SW.controlsCard.due(); // the training hills: how to steer, once for each way (ui/controls-card.js)
}
$('btnFly').addEventListener('click', () => {
  if (state === 'loading') return;
  const perm = enableSensors();
  initAudio();
  tryFullscreen();
  requestWake();
  if (SW.aerotow && SW.aerotow.dropSite()) switchWorld(SW.aerotow.dropSite()); // (DEV: ALPS SUMMIT)
  perm.then(() => (isComp() ? compNextDay(beginCountdown) : ensureWorld(beginCountdown))); // (a 14-day competition changes site after day 7)
});
$('btnAgain').addEventListener('click', () => {
  initAudio();
  if (setupArea.again()) return; // (a flight ended the day: the day's results come before the next one)
  if (SW.career.on())
    SW.careerUi.fly(); // (the next flight may be at another site, on another glider)
  else if (isComp()) compNextDay(beginCountdown);
  else beginCountdown();
});
// Back to the home page from a flight (pause menu) or its result.
function toMenu() {
  result.hidden = true;
  pauseMenu.hidden = true;
  hud.hidden = true;
  menu.hidden = false;
  menuPage('home');
  state = 'menu';
  SW.careerUi.leave();
  leaveLesson(); // (src/ui/menus.js)
  SW.igc.leave(); // (src/modes/igc-play.js)
  resetRun();
  refreshMenu(); // (a lesson passed just now shows its tick)
}
$('btnMenu').addEventListener('click', toMenu);
$('btnQuit').addEventListener('click', toMenu);
function togglePause() {
  if (SW.dream.on()) return; // (no pause menu in the dream; it has SKIP: scenes/dream-flight.js)
  if (SW.controlsCard.open()) return SW.controlsCard.close(); // (Esc, P or Start put the card away first: ui/controls-card.js)
  if (['flying', 'ready', 'launch', 'watch', 'setup'].includes(state)) {
    prevState = state;
    state = 'paused';
    // On top in a Full day there is no flight to end or to fly again; the level is taken on the ramp.
    const onTop = SW.day.on && (prevState === 'setup' || prevState === 'ready');
    const broke = SW.breakup.on(); // (falling: no way out of what that costs)
    $('btnEnd').hidden = racing() || onTop || broke;
    $('btnRestart').hidden = onTop || (broke && SW.career.on());
    $('btnResume').parentElement.classList.toggle('fewer', onTop);
    pauseMenu.hidden = false;
    steering.sync(); // (RECALIBRATE only while tilt steers)
    $('btnResume').focus();
  } else if (state === 'paused') resume();
}
function resume() {
  pauseMenu.hidden = true;
  state = prevState;
}
// Back from the pause menu onto a launch: a way of steering just picked there is told first (ui/controls-card.js)
$('btnPause').addEventListener('click', togglePause);
$('btnCam').addEventListener('click', toggleCam);
$('btnResume').addEventListener('click', resume);
$('btnResume').addEventListener('click', () => SW.controlsCard.due());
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
document.addEventListener('visibilitychange', () => {
  if (document.hidden && ['flying', 'ready', 'launch', 'watch', 'setup'].includes(state)) togglePause();
  if (!document.hidden && wakeLock === null && state !== 'menu') requestWake();
});
