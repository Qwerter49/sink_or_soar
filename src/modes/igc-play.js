/* Real flights, part 2: watch the flight of an IGC file (read by modes/igc-file.js) in the game, hands off. Details: docs/IGC-REPLAY.md.
   IGC REPLAY on the home page picks a file, or drop one on the page. The game goes to that place and opens the whole flight in the analysis
   (src/ui/analysis.js). LIVE VIEW there puts you on your picked glider at the moment picked, and plays the flight with the usual cameras, instruments and
   speed buttons. A bar at the foot has play and pause, the time line, the path and the view from above (modes/igc-view.js), and ANALYSIS, the way back.

   While it plays the game's state is 'flying', as in a flight of your own, but the glider is put where the track says instead of being flown (step). So all
   that looks at a flight works; what would fly it, or count it, asks on() and keeps out. Nothing is scored, saved or sent, and the file stays on the device.

     SW.igc.on()          a flight from a file is open
     SW.igc.step(h)       h s of it: in place of the flight model (app/main-loop.js)
     SW.igc.hud(el)       its words on the display (ui/hud.js)
     SW.igc.wind(out)     the wind worked out from the track (sim/flight-computer.js)
     SW.igc.again()       from the start (LAUNCH AGAIN, START OVER)
     SW.igc.tapped()      a tap or Space: pause, play
     SW.igc.showEnd(kind) the card at the end (showResult, ui/menus.js)
     SW.igc.seen(t, live) the analysis is closed at t s: play from there, or back to the menu
     SW.igc.leave()       back on the menu: the player's own site and flight type again (toMenu)
     SW.igc.open(text)    what the file picker does with a file's text; for tests and the DEV test list. -> what is wrong with it, or ''

   Uses: modes/igc-file.js, app/main-loop.js, app/run-state.js, sim/flight-state.js, sim/wind.js, sim/free-score.js (FF), sim/scoring.js (land), dev/dev-tools.js (freshRun, poseAtOnce),
     render/camera.js, ui/menus.js, ui/analysis.js, ui/hud.js, config/gliders.js. Style: ui/igc.css. Test: tests/igc.cjs. */
SW.igc = (() => {
  'use strict';
  const { clamp, smooth } = SW.util;
  const PRONE = 3, // s after take-off: into the harness
    UP = 20, // s before the landing: out of it again
    FLARE = 2, // s before the landing: the flare
    MOST_POINTS = 4000, // of the track in the analysis
    HANDS = { bank: 0.35, rate: 0.9, speed: 0.12 }; // how far the pilot's body goes over: per rad of bank, per rad/s of roll, and along the bar per m/s off trim
  let T = null, // the open flight: { F (igc-file.js flight), place, date, t (s), run (playing), wanted (speed), was: { mode, world } }
    starting = false;
  const A = (key, t) => SW.igcFile.at(T.F, key, t),
    on = () => !!T;

  /* ---------- The glider on the track ---------- */
  function pose(t) {
    const F = T.F,
      vx = A('vx', t),
      vy = A('vy', t),
      vz = A('vz', t),
      head = A('head', t),
      bank = A('bank', t),
      hx = Math.sin(head),
      hz = -Math.cos(head);
    S.pos.set(A('x', t), A('y', t), A('z', t));
    const g = E.groundAt(S.pos.x, S.pos.z);
    S.pos.y = Math.max(S.pos.y, g + SW.igcFile.ROOM);
    S.heading.set(hx, 0, hz);
    setAttitude(A('pitch', t), -head, -bank);
    S.v = S.prevV = A('v', t);
    S.maxV = Math.max(S.maxV, S.v);
    S.vel.set(vx, vy, vz);
    // the way through the air, at the sink of the glider itself: a thermal lifts you without the camera looking up
    const sink = S.v * (GL.pa / (S.v * S.v) + GL.pb * S.v * S.v);
    S.vdir.set(hx, -sink / S.v, hz).normalize();
    S.gs = Math.hypot(vx, vz);
    S.climb = S.vario = vy;
    S.lift = Math.max(0, vy + sink);
    S.agl = S.pos.y - 1.9 - g;
    S.prox = Math.max(S.agl, 7);
    S.airT = t;
    const left = F.down ? F.secs - t : 1e9;
    S.upright = t < PRONE || left < UP;
    S.fl = smooth(FLARE, 0.4, left);
    Object.assign(FF, { air: t, gain: A('gain', t), far: A('far', t) });
    elapsed = t;
    SW.igc.wind(wind);
    const rate = (A('bank', t + 0.4) - A('bank', t - 0.4)) / 0.8;
    input.roll = clamp(bank * HANDS.bank + rate * HANDS.rate, -1, 1);
    input.pitch = S.upright ? 0 : clamp((GL.vTrim - S.v) * HANDS.speed, -1, 0.6);
  }
  function windNow(out) {
    const st = E.world.start;
    out.x = A('wx', T.t);
    out.z = A('wz', T.t);
    out.speed = Math.hypot(out.x, out.z);
    const from = ((Math.atan2(-out.x, out.z) - Math.atan2(st.dx, -st.dz)) * 180) / Math.PI;
    out.from = ((((from + 180) % 360) + 360) % 360) - 180;
    return out;
  }
  function step(h) {
    if (T.run && !T.held) T.t = Math.min(T.F.secs, T.t + h);
    pose(T.t);
    if (T.t >= T.F.secs) finish();
  }
  function finish() {
    T.run = false;
    if (T.F.down) {
      S.landKind = 'firm';
      land(); // (stands you on the ground, and then shows the end card: showEnd)
    } else {
      state = 'ended';
      showResult('end');
    }
  }
  // To another moment of the flight, without flying there
  function jump(t) {
    T.t = clamp(t, 0, T.F.secs - 0.1);
    S.landAnim = null;
    S.noseUp = 0;
    pose(T.t);
    poseAtOnce();
    snapCamera();
  }

  /* ---------- Opening a file ---------- */
  const BAD = {
    igc: 'This is not an IGC file, or there are no positions in it.',
    place: 'There is no map for the place where this flight was flown yet.',
    flight: 'There is no flight in this file: nobody takes off in it.'
  };
  function open(text) {
    const file = SW.igcFile.read(text);
    if (!file) return BAD.igc;
    const spot = SW.igcFile.place(file.fixes);
    if (!spot) return BAD.place;
    const was = T ? T.was : { mode, world: worldKey };
    T = null;
    card.hidden = true;
    initAudio();
    requestWake();
    mode = 'free';
    switchWorld(spot.site);
    store.set('mode', was.mode); // (what the player had picked stays picked)
    store.set('world', was.world);
    const back = () => restore(was);
    ensureWorld(() => {
      const F = SW.igcFile.flight(spot.pts, (x, z) => E.groundAt(x, z), { trim: GL.vTrim }, E.world.start, E.world.lz);
      if (!F) {
        toMenu();
        back();
        return ask(BAD.flight);
      }
      E.setMode(mode);
      T = { F, place: spot.map, date: dayText(file.date), t: 0, run: true, held: false, was };
      again();
      analyse();
    }, back);
    return '';
  }
  function restore(was) {
    mode = was.mode;
    switchWorld(was.world);
  }
  function again() {
    if (starting) return;
    starting = true; // (beginCountdown asks for again())
    T.t = 0;
    T.run = true;
    T.held = false;
    try {
      freshRun();
    } finally {
      starting = false;
    }
    state = 'flying';
    document.body.classList.add('igc');
    bar.hidden = false;
    pose(0);
    S.upright = true;
    poseAtOnce();
    snapCamera();
    log();
    SW.igcView.fresh(T.F, FLOG.pts);
    draw();
  }
  function leave() {
    if (!T) return;
    const { was } = T;
    T = null;
    SW.igcView.gone();
    SW.setSimSpeed(1);
    document.body.classList.remove('igc');
    bar.hidden = true;
    restore(was);
  }
  // The whole flight into the flight log at once, so that the analysis shows all of it at any time
  function log() {
    flogReset();
    const { F } = T,
      every = Math.max(1, F.secs / MOST_POINTS);
    for (let t = 0; t <= F.secs; t += every) {
      const x = A('x', t),
        z = A('z', t);
      FLOG.pts.push({ t, rt: 0, x, y: A('y', t), z, g: E.groundAt(x, z), v: A('v', t), vz: A('vy', t), hd: A('head', t) });
    }
  }
  function analyse() {
    if (!T || state !== 'flying') return;
    SW.analysis.openFlight(T.t, `${T.place.toUpperCase()}${T.date ? ` · ${T.date}` : ''}`);
  }
  function seen(t, live) {
    if (!T) return;
    if (!live) return toMenu();
    result.hidden = true;
    $('hud').hidden = false;
    if (state !== 'flying') again(); // (from the card at the end)
    jump(t < T.F.secs - 1 ? t : 0);
    T.run = true;
  }

  /* ---------- On the screen ---------- */
  const two = n => String(n).padStart(2, '0');
  function clock(s) {
    const m = Math.floor(s / 60);
    return `${m < 60 ? m : `${Math.floor(m / 60)}:${two(m % 60)}`}:${two(Math.floor(s % 60))}`;
  }
  const dayText = date =>
    date ? new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const make = (tag, id, html, parent) => {
    const el = document.createElement(tag);
    if (id) el.id = id;
    el.innerHTML = html;
    parent.appendChild(el);
    return el;
  };
  const ICON = { play: '<path d="M7 4l13 8-13 8z"/>', pause: '<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>' },
    icon = k => `<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="currentColor">${ICON[k]}</svg>`;
  const bar = make(
    'div',
    'igcBar',
    `<button id="igcPlay"></button><b id="igcNow"></b><input type="range" id="igcAt" min="0" max="1000" step="1" value="0" aria-label="Time in the flight"><button id="igcPath" title="The path flown so far">PATH</button><button id="igcTop" title="From straight above, north up">TOP VIEW</button><button id="igcAnal">ANALYSIS</button>`,
    $('hud')
  );
  bar.hidden = true;
  const play = $('igcPlay'),
    line = $('igcAt'),
    now = $('igcNow');
  const card = make(
    'div',
    'igcCard',
    `<div class="card" role="dialog" aria-modal="true" aria-labelledby="igcTitle"><span class="eyebrow">A REAL FLIGHT</span><h2 id="igcTitle">Watch your flight</h2>
      <p class="lede" id="igcSaid" role="status"></p><p class="fine" id="igcMaps"></p>
      <div class="row"><button class="btn" id="igcPick">CHOOSE A FILE</button><button class="btn ghost" id="igcBack">BACK</button></div><input type="file" id="igcFile" hidden></div>`,
    document.body
  );
  card.className = 'overlay';
  card.hidden = true;
  const ASK = 'Choose an IGC file from your vario or flight app. It stays on this device.';
  function ask(said = ASK) {
    $('igcSaid').textContent = said;
    $('igcMaps').textContent = `Places with a map: ${SW.igcFile.maps().join(', ')}.`;
    card.hidden = false;
    $('igcPick').focus();
  }
  async function take(file) {
    if (!file) return;
    const wrong = open(await file.text());
    if (wrong) ask(wrong);
  }
  let drawn = '';
  function draw() {
    const key = `${T.run}`;
    if (drawn !== key) {
      drawn = key;
      play.innerHTML = icon(T.run ? 'pause' : 'play');
      play.setAttribute('aria-label', T.run ? 'Pause' : 'Play');
    }
    if (!T.held) line.value = (1000 * T.t) / T.F.secs;
    line.style.setProperty('--at', `${line.value / 10}%`);
    const words = `${clock(T.t)} / ${clock(T.F.secs)}`;
    if (now.textContent !== words) now.textContent = words;
  }
  function hud(el) {
    draw();
    el.scoreTag.textContent = 'AIRTIME';
    el.score.textContent = clock(T.t);
    el.time.textContent = T.date;
    el.gate.textContent = 'REAL FLIGHT';
    el.comboLab.textContent = `${ffSummary()} · OUT ${dist1(FF.far)}`;
    el.comboPts.textContent = '';
  }
  const toggle = () => ((T.run = !T.run), draw());
  function tapped() {
    if (!T) return false;
    if (state === 'flying') toggle();
    return true;
  }
  function showEnd() {
    $('hud').hidden = pauseMenu.hidden = true;
    result.hidden = false;
    flightParts(false);
    const { F } = T,
      P = FLOG.pts,
      top = P.reduce((a, p) => Math.max(a, p.y), -1e9),
      climb = F.row.vy20.reduce((a, v) => Math.max(a, v), 0),
      rows = [
        ['Airtime', clock(F.secs)],
        ['Highest', `${fmtN(lenF(top))} ${lenU()}`],
        ['Over take-off', `${fmtN(lenF(F.row.gain[F.n - 1]))} ${lenU()}`],
        ['Best climb, 20 s', imperial ? `${Math.round(climb * 19.685) * 10} ft/min` : `${climb.toFixed(1)} m/s`],
        ['Farthest from take-off', dist1(F.row.far.reduce((a, v) => Math.max(a, v), 0))]
      ];
    $('resTag').textContent = 'REAL FLIGHT';
    $('resTitle').textContent = T.place;
    $('resSub').textContent = [T.date, F.down ? '' : 'The file ends in the air.'].filter(Boolean).join(' · ');
    $('resTable').hidden = true;
    $('resParts').hidden = false;
    $('resParts').innerHTML =
      `<table><tbody>${rows.map(([a, v]) => `<tr><td>${a}</td><td colspan="2">${escHtml(v)}</td></tr>`).join('')}</tbody></table>`;
    $('btnAnalysis').hidden = false;
    $('btnResBoard').hidden = $('btnResClips').hidden = true;
    $('btnAgain').textContent = 'WATCH AGAIN';
    $('btnAgain').focus();
  }
  play.addEventListener('click', () => (toggle(), play.blur())); // (Space would press it again)
  $('igcAnal').addEventListener('click', analyse);
  $('igcPath').addEventListener('click', e => (SW.igcView.path(!SW.igcView.hasPath()), e.currentTarget.blur()));
  $('igcTop').addEventListener('click', e => (SW.igcView.top(!SW.igcView.isTop()), e.currentTarget.blur()));
  line.addEventListener('input', () => {
    T.held = true;
    jump((line.value / 1000) * T.F.secs);
  });
  line.addEventListener('change', () => ((T.held = false), line.blur()));
  $('igcPick').addEventListener('click', () => $('igcFile').click());
  $('igcBack').addEventListener('click', () => (card.hidden = true));
  $('igcFile').addEventListener('change', e => {
    take(e.target.files[0]);
    e.target.value = ''; // (so that the same file can be picked again)
  });
  if (SW.FEAT.igc) {
    $('btnIgc').hidden = false;
    $('btnIgc').addEventListener('click', () => ask());
    const home = () => state === 'menu' && !$('menu').hidden;
    addEventListener('dragover', e => home() && e.preventDefault());
    addEventListener('drop', e => {
      if (!home() || !e.dataTransfer.files.length) return;
      e.preventDefault();
      take(e.dataTransfer.files[0]);
    });
  }
  return { on, starting: () => starting, step, hud, wind: windNow, again, tapped, showEnd, seen, leave, open, jump, T: () => T };
})();
