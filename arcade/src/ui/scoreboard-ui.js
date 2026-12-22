/* Leaderboard UI and result posting (uses SW.board, offline outside the Claude artifact viewer).
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: services/scoreboard.js, util/util.js, app/shared.js, app/run-state.js, modes/xc.js, sim/flight-state.js, modes/ghost.js,
     sim/scoring.js, ui/menus.js, ui/hud.js, input/input-state.js, audio/audio.js, input/devices.js, render/camera.js, config/gliders.js.
   Used by: input/devices.js, ui/menus.js, app/main-loop.js.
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
const NOTE = {
  offline:
    'The shared scoreboard works when you play at the claude.ai link while signed in. Here, only your own best on this device is kept.',
  loading: 'Loading the scoreboard…',
  slow: 'The scoreboard is taking a while to load. It may be out of date.',
  readonly: 'You can see the board, but you can’t post to it. Ask the owner to invite you as an Editor.',
  error: 'The scoreboard could not be reached. Your best is still saved on this device.',
  live: ''
};
function postRun(kind, final, total, ghost) {
  resBoard.textContent = '';
  const counts = racing() ? kind === 'finish' : final > 0;
  if (!counts) {
    if (racing()) resBoard.textContent = 'Finish the course to post a race score.';
    return;
  }
  if (B.status === 'offline' || B.status === 'error' || B.status === 'readonly') {
    resBoard.textContent = NOTE[B.status];
    return;
  }
  resBoard.textContent = 'Posting…';
  const key = boardKey(worldKey, mode);
  const entry = { score: final, time: Math.round(total * 100) / 100, gates: racing() ? hits : 0, orbs: score.orbs };
  if (xcMode()) entry.dist = Math.round(SW.xc.distance(S.pos) / 100) / 10;
  if (ghost) entry.ghost = ghost;
  B.submit(key, entry, callsign).then(r => {
    const rank = B.rankOf(key);
    if (r.posted) resBoard.textContent = `Posted to the scoreboard${rank ? `. You’re #${rank}` : ''}.`;
    else if (r.reason === 'notbest') resBoard.textContent = `Not above your board best${rank ? ` (you’re #${rank})` : ''}.`;
    else resBoard.textContent = NOTE[r.reason] || 'Could not post this run. It is still saved on this device.';
  });
}
let boardWorld = worldKey,
  boardMode = mode;
const boardEl = $('board'),
  boardList = $('boardList'),
  boardNote = $('boardNote');
function renderBoard() {
  if (boardEl.hidden) return;
  const key = boardKey(boardWorld, boardMode),
    rows = B.entries(key).slice(0, 15);
  boardNote.textContent = NOTE[B.status] || '';
  boardList.innerHTML = '';
  if (B.status === 'offline' || B.status === 'error') {
    const b = parseFloat(store.get(`best.${boardWorld}.${boardMode}`));
    const li = document.createElement('li');
    li.className = 'me';
    li.append(cell('1', 'rk'), cell(callsign, 'cs'), cell(isFinite(b) ? fmtN(b) : '—', 'sc'), cell('this device', 'tm'));
    boardList.append(li);
    return;
  }
  if (!rows.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'No runs posted here yet. Be the first.';
    boardList.append(li);
    return;
  }
  rows.forEach((e, i) => {
    const li = document.createElement('li');
    if (e.id === B.uid) li.className = 'me';
    const extra =
      boardMode === 'race' && e.time ? fmt(e.time) : boardMode === 'xc' && e.dist != null ? `${e.dist} km` : e.orbs ? `${e.orbs} orbs` : '';
    li.append(cell(String(i + 1), 'rk'), cell(e.callsign, 'cs'), cell(fmtN(e.score), 'sc'), cell(extra, 'tm'));
    const g = boardMode === 'race' && e.id !== B.uid ? SW.ghost.unpack(e.ghost) : null;
    if (g) {
      const b = document.createElement('button');
      b.className = 'gh';
      b.textContent = 'RACE GHOST';
      b.addEventListener('click', () => {
        pickedGhost = { world: boardWorld, data: g, name: e.callsign };
        if (mode !== 'race') {
          mode = 'race';
          store.set('mode', 'race');
          E.setMode('race');
        }
        boardEl.hidden = true;
        $('menu').hidden = false;
        result.hidden = true;
        state = 'menu';
        if (boardWorld !== worldKey) switchWorld(boardWorld);
        else {
          resetRun();
          refreshMenu();
        }
        radioGroup($('modes'), modeList(), 'mode', mode, pickMode);
      });
      li.append(b);
    }
    boardList.append(li);
  });
}
function cell(text, cls) {
  const s = document.createElement('span');
  s.className = cls;
  s.textContent = text;
  return s;
}
radioGroup(
  $('boardWorlds'),
  Object.values(SW.worlds).map(w => ({ key: w.key, name: w.name })),
  'bworld',
  boardWorld,
  k => {
    boardWorld = k;
    renderBoard();
  }
);
radioGroup(
  $('boardModes'),
  MODES.map(m => ({ key: m.key, name: m.name })),
  'bmode',
  boardMode,
  k => {
    boardMode = k;
    renderBoard();
  }
);
function openBoard(from) {
  boardEl.dataset.from = from;
  boardEl.hidden = false;
  $(from).hidden = true;
  boardWorld = worldKey;
  boardMode = mode;
  $('boardWorlds')
    .querySelectorAll('[role=radio]')
    .forEach(x => x.setAttribute('aria-checked', String(x.dataset.bworld === boardWorld)));
  $('boardModes')
    .querySelectorAll('[role=radio]')
    .forEach(x => x.setAttribute('aria-checked', String(x.dataset.bmode === boardMode)));
  renderBoard();
  $('btnBoardClose').focus();
}
$('btnBoard').addEventListener('click', () => openBoard('menu'));
$('btnResBoard').addEventListener('click', () => openBoard('result'));
$('btnBoardClose').addEventListener('click', () => {
  boardEl.hidden = true;
  $(boardEl.dataset.from || 'menu').hidden = false;
});
B.onChange(renderBoard);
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
  resetRun();
  menu.hidden = true;
  result.hidden = true;
  pauseMenu.hidden = true;
  hud.hidden = false;
  count.hidden = false;
  $('btnEnd').hidden = racing();
  state = 'countdown';
  countT = 3;
  hintShown = false;
  SW.ghost.start();
  loadGhostForRun();
  $('countS').textContent =
    steering.by() === 'tilt'
      ? 'HOLD YOUR PHONE THE WAY YOU WANT TO FLY'
      : S.edgeD >= 0
        ? 'GET READY ON THE EDGE · DRAG UP TO CLIMB, DOWN TO DIVE'
        : 'GET READY TO RUN · DRAG UP TO CLIMB, DOWN TO DIVE';
  beep(520, 0.1, 0.12);
}
$('btnFly').addEventListener('click', () => {
  if (state === 'loading') return;
  const perm = enableSensors();
  initAudio();
  tryFullscreen();
  requestWake();
  perm.then(beginCountdown);
});
$('btnAgain').addEventListener('click', () => {
  initAudio();
  beginCountdown();
});
$('btnMenu').addEventListener('click', () => {
  result.hidden = true;
  menu.hidden = false;
  state = 'menu';
  resetRun();
});
function togglePause() {
  if (state === 'flying' || state === 'countdown' || state === 'launch') {
    prevState = state;
    state = 'paused';
    pauseMenu.hidden = false;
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
  bankCombo();
  state = 'ended';
  showResult('end');
});
$('btnQuit').addEventListener('click', () => {
  pauseMenu.hidden = true;
  hud.hidden = true;
  menu.hidden = false;
  state = 'menu';
  resetRun();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && (state === 'flying' || state === 'countdown' || state === 'launch')) togglePause();
  if (!document.hidden && wakeLock === null && state !== 'menu') requestWake();
});
let hintShown = false;
function updateHint() {
  if (state !== 'flying' || hintShown) return;
  hintShown = true;
  const coarse = window.matchMedia && matchMedia('(pointer:coarse)').matches;
  el.hint.textContent =
    'Off the ramp: stay level, no diving for 5 s. ' +
    (steering.by() === 'tilt'
      ? racing()
        ? 'Fly between the poles. Stay low for the combo.'
        : 'Free flight. Stay low for the combo.'
      : coarse
        ? 'Drag up to climb, down to dive, sideways to bank.'
        : GL.arcade
          ? 'Arrow keys or WASD: hold a key longer for a bigger input. Hold full back or sideways at speed for a loop or roll.'
          : 'Arrow keys or WASD: hold a key longer for a bigger input. Full roll at speed gives big wingovers; a long hard pull at top speed loops.');
  const thermalTip = 'Thermals sit under the clouds and where birds circle. Circle tight when the vario beeps.';
  if (xcMode()) el.hint.textContent = thermalTip;
  else if (!racing() && E.world.key !== 'lookout') el.hint.textContent += ' ' + thermalTip;
  if (!coarse) el.hint.textContent += ' C switches camera.';
  el.hint.hidden = false;
  setTimeout(() => {
    el.hint.hidden = true;
  }, 5000);
}
