/* Launch: the 'ready' state (stand at the start until a tap starts the run), the launch wind cycles, nose and wing control on the run,
   blown launches, and going prone after take-off (a second tap).
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: sim/day.js, sim/day-wind.js, sim/tail-launch.js, sim/flight-state.js, sim/flight.js, sim/landing.js, sim/wind.js, app/shared.js, app/run-state.js, world/worlds/lookout.js, util/util.js, config/gliders.js,
     input/input-state.js, audio/audio.js, input/devices.js, dev/dev-tools.js, render/glider-model.js, ui/settings.js,
     THREE (three.js r128, loaded from index.html).
   Used by: modes/rivals.js, input/devices.js, app/run-state.js, sim/flight.js, sim/landing.js, render/streamer.js, ui/scoreboard-ui.js,
     app/main-loop.js.
*/
'use strict';
/* ---------- Launch ----------
     ready  : the pilot stands at the start holding the glider. A tap (or Space) starts the run.
     launch : the run (ramp) or the lean and step (cliff edge), see stepLaunch.
     flying : the pilot leaves the ground still upright in the harness (a little extra drag) until a tap (or Space) swings them prone. */
/* Launch wind: the wind at the start as the wing feels it. On top of the slow swells of the wind itself (windAt) come the launch
     cycles: thermal cycles up the hill every 10 to 20 s, a sharper gust every 20 s or so, and swings across the slope.
     None = calm. Weak = soft cycles. Medium = good cycles with the odd cross. High = strong gusts: go in one and the wing gets away from you.
     LW.head / LW.cross in m/s (cross > 0 = from the right); LW.x / LW.z = the way the air moves (world).
     All of it is sums of waves of the wind clock, so what is coming is known: the trees below launch show it (src/render/ultra/tree-air.js). */
const LCYC = [
  { amp: 0, gust: 0, cross: 0, chop: 0 },
  { amp: 0.5, gust: 0.35, cross: 24, chop: 1.5 },
  { amp: 0.35, gust: 0.35, cross: 20, chop: 2.5 },
  { amp: 0.3, gust: 0.45, cross: 17, chop: 4 },
  { amp: 0.28, gust: 0.5, cross: 15, chop: 5 }
]; // (Very strong)
const LW = { speed: 0, from: 0, head: 0, cross: 0, dHead: 0, x: 0, z: 0, ph: [0, 0, 0, 0] },
  _lw = {},
  _lwNow = {};
function newLaunchCycle() {
  for (let i = 0; i < 4; i++) LW.ph[i] = Math.random() * 100;
  SW.launchStance.reset(); // the nose and the wings, S.lA and S.lB
}
// The launch wind `ahead` seconds from now (0: this moment), written into out: { speed (m/s), from (deg from the launch heading, + = right) }.
function launchWindIn(ahead, out) {
  const L = LCYC[wind.level],
    t = wind.t + ahead,
    ph = LW.ph;
  windAt(S.launchG + 3, _lw, false, ahead);
  const swell = SW.dayWind.swell() * wind.gustK(), // (1, but for the calm hours of a Full day and a site's steady wind)
    cyc = 0.6 * Math.sin(t * 0.41 + ph[0]) + 0.4 * Math.sin(t * 0.67 + ph[1]);
  const gust = Math.pow(Math.max(0, Math.sin(t * 0.29 + ph[2])), 10); // about 2.5 s long, every 22 s
  out.speed = Math.max(0, _lw.speed * (1 + swell * L.amp * cyc + swell * L.gust * gust));
  // on a cross day the thermal cycles still come straight up the slope every so often (~5-10 s in every ~40 s, straighter than a normal day's): wait for one to launch
  // (a Full day: when the wind has swung far across or behind, they no longer do: src/sim/day-weather.js)
  const { veer, aim } = SW.day.now,
    straight = (wind.dayOff ? U.smooth(0.35, 0.8, Math.sin(t * 0.155 + ph[2] * 1.7)) : 0) * (1 - veer * U.smooth(50, 80, Math.abs(aim)));
  out.from =
    lerp(_lw.from, 0.5 * (_lw.from - wind.dayOff), straight) +
    swell * L.cross * (1 - 0.6 * straight) * (0.65 * Math.sin(t * 0.19 + ph[3]) + 0.35 * Math.sin(t * 0.53 + ph[1]));
  if (SW.day.now.night) nightAtLaunch(out, t);
  return out;
}
/* How steady the air on launch is, over the next `span` seconds of the launch wind, in numbers that compare one site with another (docs/PHYSICS.md, "How steady the air on
   launch is"): { mean, low, high: headwind, m/s; gusty: (high - low) / mean, 0 dead steady; swing: deg between the sides it comes from; build, drop: the fastest it grows
   and dies within half a second, m/s per s; rough: 0..1, the share of the ordinary gusts and bumps }. It costs some 240 looks at the wind: ask once in a while, not every frame. */
function launchAir(span = 120, out = {}) {
  const STEP = 0.5,
    n = Math.round(span / STEP),
    at = {};
  let sum = 0,
    last = null,
    left = 1e9,
    right = -1e9;
  Object.assign(out, { mean: 0, low: 1e9, high: -1e9, gusty: 0, swing: 0, build: 0, drop: 0, rough: SW.day.now.gusts * wind.gustK() });
  for (let i = 0; i <= n; i++) {
    launchWindIn(i * STEP, at);
    const head = at.speed * Math.cos(at.from * DEG);
    sum += head;
    out.low = Math.min(out.low, head);
    out.high = Math.max(out.high, head);
    left = Math.min(left, at.from);
    right = Math.max(right, at.from);
    if (last !== null) {
      out.build = Math.max(out.build, (head - last) / STEP);
      out.drop = Math.max(out.drop, (last - head) / STEP);
    }
    last = head;
  }
  out.mean = sum / (n + 1);
  out.gusty = Math.abs(out.mean) > 0.2 ? (out.high - out.low) / Math.abs(out.mean) : 0;
  out.swing = right - left;
  return out;
}
// The morning of a Full day: the night wind runs down the mountain and comes from behind, or a light headwind up it. clock: on the wind's clock.
const _ln = {};
function nightAtLaunch(out, clock) {
  const { x, z, dx, dz } = E.world.start,
    a = out.from * DEG,
    back = -out.speed / Math.hypot(dx, dz); // (the way the air moves is away from where it comes from)
  _ln.x = (Math.cos(a) * dx - Math.sin(a) * dz) * back;
  _ln.z = (Math.cos(a) * dz + Math.sin(a) * dx) * back;
  _ln.from = out.from;
  SW.dayWind.addNight(_ln, x, S.launchG + 3, z, clock);
  out.speed = _ln.speed;
  out.from = _ln.from;
}
function updateLaunchWind(dt) {
  const { speed: spd, from } = launchWindIn(0, _lwNow),
    a = from * DEG,
    h = S.heading,
    head = spd * Math.cos(a);
  if (dt > 0) LW.dHead += (clamp((head - LW.head) / dt, -5, 5) - LW.dHead) * Math.min(1, dt * 8); // how fast the headwind is building (a gust hitting)
  LW.speed = spd;
  LW.from = from;
  LW.head = head;
  LW.cross = spd * Math.sin(a);
  const dx = Math.cos(a) * h.x - Math.sin(a) * h.z,
    dz = Math.cos(a) * h.z + Math.sin(a) * h.x;
  LW.x = -dx * spd;
  LW.z = -dz * spd;
}
/* How the launch wind looks to the pilot right now: [text, good?] */
function launchWindGrade() {
  if (LW.speed < 0.4) return ['CALM', true];
  const f = Math.abs(((LW.from + 540) % 360) - 180) > 90 ? 180 : Math.abs(LW.from),
    side = LW.from > 0 ? 'RIGHT' : 'LEFT';
  if (SW.day.on) {
    if (LW.head < -0.4) {
      // the night wind, which is gone by 10, or a day's wind that has turned (src/sim/tail-launch.js: what it does to a launch)
      const risk = SW.tailLaunch.grade(-LW.head);
      return risk === 'fine'
        ? ['LIGHT FROM BEHIND \u00b7 OK', true]
        : [`FROM BEHIND \u00b7 ${risk === 'risky' ? 'RISKY' : "DON'T LAUNCH"}`, false];
    }
    if (f >= 25 && LW.speed < 1.5) return [`LIGHT CROSS FROM THE ${side}`, true];
  }
  if (f >= 60) return [`STRONG CROSS FROM THE ${side}`, false];
  if (LW.speed > 9) return ['GUSTING · WAIT', false];
  if (f >= 25 && LW.speed > 3) return [`CROSS FROM THE ${side}`, false];
  if (LW.speed > 7.5) return ['STRONG · OK', true];
  return [f < 12 ? 'STRAIGHT IN · GOOD' : 'GOOD', true];
}
/* Nose and wing on the run: the airflow over the wing (run speed + headwind) lifts the nose; holding the bar pulled in a little
     keeps it level. Too little and the nose pops up; too much just holds it low (it never noses in). A crosswind lifts a wing; lean against it.
     S.lA = nose angle above the launch attitude (deg), S.lB = bank (deg, + = right wing down). Returns false if the launch is blown. */
// How strong the launch wind is for the launch technique (0 calm .. 1 strong): the day's wind level, or a gust.
const launchWK = () => Math.max(([0, 0.1, 0.4, 0.8, 1][wind.level] || 0) * SW.day.now.wind, U.smooth(3, 7, LW.speed));
const NOSE_POP = 15,
  NOSE_IN = -12,
  WING_UP = 15;
// Competition days: the day's wind and the time of day, on the launch prompt.
function dayLine() {
  if (!isComp()) return '';
  const lift = E.world.key === 'hensons' ? SW.hensonsLift : SW.lookoutLift,
    sun = lift && lift.sun,
    h = sun ? sun.hour : 13,
    hh = Math.floor(h),
    mm = Math.floor((h - hh) * 60);
  return `DAY ${SW.comp.day + 1} · WIND ${WLEVELS[wind.level].name.toUpperCase()} · ${hh > 12 ? hh - 12 : hh}:${String(mm).padStart(2, '0')} PM`;
}

/* How much harder a cross wind pushes the wing over than an ordinary day's: more when a Full day's wind has swung round to the side (src/sim/day-weather.js).
   At TURNED a full lean no longer holds a Medium wind from 80 degrees off; in the straighter cycles of a wind 60 degrees off there is hardly a push. */
const TURNED = 0.9;
const crossPush = () => 1 + TURNED * SW.day.now.veer;
function launchControl(dt, vRun) {
  const L = LCYC[wind.level],
    va = Math.max(0, vRun + LW.head),
    q = Math.min((va / 17) ** 2, 2.2),
    t = wind.t;
  const chop = SW.day.now.gusts * wind.gustK() * L.chop * (0.6 * Math.sin(t * 3.1 + LW.ph[0]) + 0.4 * Math.sin(t * 5.3 + LW.ph[2]));
  const hk = hiWindK();
  const gusting = 40 * hk * U.smooth(7.5, 11, LW.speed),
    side = Math.abs(LW.from) < 90 ? Math.sign(LW.from) * U.smooth(22, 45, Math.abs(LW.from)) * Math.min(1, LW.speed / 5) : 0;
  const LS = SW.launchStance;
  // It goes on from how the glider was held standing: the pressure on the bar holds the nose, a lean stays until it is corrected
  LS.running(dt);
  const rough = hk * (1.5 * Math.max(0, LW.dHead) + 0.6 * chop) + 0.75 * gusting;
  const nose = Math.max(LS.NOSE.low, LS.lift(q) + rough - LS.bar(input.pitch));
  // (at the training hills a high nose is no crash: the wing lifts off too soon and sinks back onto the grass, src/sim/hill-flight.js)
  S.lA += 3 * (nose - S.lA) * dt;
  if (staysUpright()) S.lA = Math.min(S.lA, NOSE_POP - 0.5);
  const pushed =
    SW.career.launchEase() * LS.gentle() * hk * (crossPush() * (-3.2 * LW.cross * Math.min(va / 17, 1.5) - 30 * side) + 0.4 * chop) +
    LS.sway();
  S.lB += 3 * (pushed + LS.keeps() * S.lB + 22 * input.roll - S.lB) * dt;
  return launchHeld(dt, nose);
}
/* Is the glider still in hand? False: the run is over. At the training hills a mark passed is the end of the try; everywhere else it is where the launch
   starts to go wrong (src/sim/launch-trouble.js). nose: deg, where the air and the bar are taking it. */
function launchHeld(dt, nose) {
  if (SW.day.on) SW.tailLaunch.run(dt); // (a run with the wind from behind has to be a tidy one)
  if (!staysUpright()) return SW.launchTrouble.run(dt, nose);
  if (S.lA > NOSE_POP) return blowLaunch('launch-pop');
  if (S.lA < NOSE_IN) return blowLaunch('launch-nose');
  if (Math.abs(S.lB) > WING_UP) return blowLaunch('launch-wing');
  return true;
}
const BLOWN = { 'launch-pop': 'NOSE POPPED!', 'launch-nose': 'NOSED IN!', 'launch-wing': 'WING LIFTED!' };
// Back at the start after a blown launch
function standAgain() {
  if (state !== 'crashed') return;
  clearWhack();
  resetPilot();
  crashCause = '';
  state = 'ready';
}
function blowLaunch(cause) {
  const pitch = cause === 'launch-pop' ? 40 : cause === 'launch-nose' ? -30 : 12;
  setAttitude(pitch * DEG, headYaw(), cause === 'launch-wing' ? -Math.sign(S.lB) * 35 * DEG : 0);
  endAttempt(cause, BLOWN[cause]);
  return false;
}
// This try is over and nothing broke. words: what to say; the glider stays as it is
function endAttempt(cause, words) {
  crashCause = cause;
  if (xcMode() && launchTries < 2) {
    // cross-country: three launch attempts a day; the day and the other pilots go on
    launchTries++;
    state = 'crashed';
    showFlash(`${words} · ATTEMPT ${launchTries + 1} OF 3 NEXT`, 'bad');
    vibrate([60, 40, 160]);
    beep(90, 0.4, 0.3);
    if (cause === 'launch-nose') showWhack('WHACK!');
    setTimeout(standAgain, 2200);
    return;
  }
  if (staysUpright() || (SW.launchTrouble.slope() && !xcMode())) {
    // the training hills and the launches on a grass slope: you jog to a stop, walk back up and try again
    state = 'crashed';
    showFlash(`${words} · TRY AGAIN`, 'bad');
    vibrate(60);
    beep(120, 0.3, 0.2);
    setTimeout(standAgain, staysUpright() ? 1500 : 2200);
    return;
  }
  showFlash(words, 'bad');
  crash();
}
const flightsFlown = () => parseInt(store.get('flights') || '0', 10) || 0;
const coarseUI = () => !!(window.matchMedia && matchMedia('(pointer:coarse)').matches);
function startLaunch() {
  if (state !== 'ready') return;
  const stop = SW.career.stop(); // (career mode: the wind or the hour changed while you stood here)
  if (stop) return SW.career.timeShut() ? SW.careerUi.page('hours') : showFlash(stop, 'bad');
  SW.launchStance.begin(); // (the bar, the nose and the wings stay as they are held)
  state = 'launch';
  SW.flightLog.begin('foot');
  store.set('flights', String(flightsFlown() + 1));
  showFlash('GO!', 'trick');
  beep(1040, 0.2, 0.15);
}
// At the training hills everybody hangs upright from the run to the landing (uprightOnly in src/world/worlds/hills.js).
const staysUpright = () => !!(E.world && E.world.uprightOnly);
// ...and so does the first flight at Lookout in career mode (src/modes/career.js). Only the going prone: launch and landing stay the site's own
const noProne = () => staysUpright() || SW.career.upright();
function goProne() {
  if (noProne() || state !== 'flying' || !S.upright || SW.launchTrouble.busy()) return;
  // Still skimming the ramp (a strong wind can hold the glider over it): swinging prone there would sweep the legs into the ramp, so the tap
  // waits and the pilot goes prone once there are 3.4 m under the glider (moveGlider, src/sim/flight.js).
  if (S.ldT0 && S.airT < 3 && S.pos.y - E.groundAt(S.pos.x, S.pos.z) < 3.4) {
    S.proneWait = true;
    return;
  }
  S.proneWait = false;
  S.upright = false;
  beep(780, 0.08, 0.1);
  vibrate(20);
}
/* A tap on the screen (or Space): start the run when ready, go prone after take-off. */
function launchTap() {
  if (SW.igc.tapped()) return; // a real flight from a file: pause, play (src/modes/igc-play.js)
  if (SW.scenic && SW.scenic.tapped()) return; // Scenic Route: a tap circles up under a cloud, or goes on to the next screen (src/scenic/rules.js)
  if (SW.breakup.tapped()) return; // broken in the air: it throws the parachute (src/sim/breakup.js)
  if (SW.controlsCard.open()) return SW.controlsCard.close(); // Space on the controls card means GOT IT (src/ui/controls-card.js)
  if (SW.dream.on()) return; // (a tap would sit you up: scenes/dream-flight.js)
  if (SW.aerotow && SW.aerotow.tapped()) return; // on the cart: go; on the rope: release (src/sim/aerotow.js)
  if (SW.tow && SW.tow.on && state === 'flying') {
    SW.tow.release();
    return;
  } // dev aerotow starts: a tap releases the rope (src/dev/dev-tools.js)
  if (state === 'ready') startLaunch();
  else if (staysUpright()) return;
  else if (state === 'flying' && S.upright && S.airT <= 8) goProne();
  else if (state === 'flying' && S.upright && (S.agl >= FINAL_AGL || !landArea()))
    goProne(); // went upright too soon: back to prone
  else if (state === 'flying' && !S.upright) goUpright(); // on final (src/sim/landing.js)
}
/* m/s that hanging upright costs at speed v. A glider's own (GL.uprightSink) is its value at trim and grows with the square of the speed, as drag does.
   At the training hills it grows much faster above trim: pulled in, a Falcon then goes hardly farther than hands off and stays short of its barrels. */
const uprightSink = v => {
  if (GL.uprightSink == null) return UPRIGHT_SINK;
  const fast = v / GL.vTrim;
  return GL.uprightSink * fast ** (fast > 1 && staysUpright() ? 5 : 2);
};
const UPRIGHT_SINK = 0.45; // m/s: hanging upright in the harness is draggy; going prone cleans it up
/* Keep the launch action and checks at the foot of the screen. Update only the readings that change. */
function launchCheck(id, words, good) {
  const label = $(id);
  if (label.textContent !== words) label.textContent = words;
  label.classList.toggle('lwBad', !good);
}
function launchInfo(stance) {
  const steer =
    steering.by() === 'tilt' && stance.levelling()
      ? 'HOLD PHONE IN FLYING POSITION'
      : steering.tiltFailed() && coarseUI()
        ? 'NO TILT · DRAG TO STEER'
        : '';
  const retry = xcMode() && launchTries ? `LAUNCH ATTEMPT ${launchTries + 1} OF 3` : '';
  return [SW.careerUi.cue(), dayLine(), retry, steer].filter(Boolean).join(' · ');
}
function updateLaunchUI() {
  $('lessonCue').textContent = SW.lessons.cue(); // (in the air, during a lesson: src/modes/lessons.js)
  if (SW.lessons.on() && (state === 'ready' || state === 'launch')) updatePip(); // (the lesson's barrel, from the start: ui/hud.js)
  const tap = pad.on ? tapWord() : coarseUI() ? 'TAP' : 'SPACE',
    ready = state === 'ready',
    run = state === 'launch',
    prone = !SW.igc.on() && !noProne() && !SW.breakup.on() && state === 'flying' && S.upright && (S.airT <= 8 || S.agl >= FINAL_AGL);
  const broke = SW.breakup.cue(tap) || (SW.launchTrouble.cue() && [SW.launchTrouble.cue()]); // the launch going wrong (src/sim/launch-trouble.js), or (broken in the air: src/sim/breakup.js)
  const fin =
    !ready && !run && !prone && state === 'flying' && !SW.igc.on() && !SW.lessons.on() && !SW.breakup.on() ? landingCue(tap) : null; // (a lesson has its own cues)
  count.classList.toggle('broke', !!broke);
  count.hidden = !(ready || run || prone || fin || broke);
  if (count.hidden) return;
  count.classList.add('ready');
  const cs = $('countS'),
    card = $('launchCard'),
    line = $('launchBrief');
  card.hidden = !ready;
  cs.hidden = ready;
  count.classList.toggle('launching', ready || run);
  const quiet = SW.careerUi.quiet();
  $('lessonLine').textContent = ready && !quiet ? SW.lessons.task() : '';
  if (!ready) line.textContent = '';
  if (ready) {
    const [txt, good] = launchWindGrade(),
      LS = SW.launchStance,
      off = LS.cue(),
      brief = quiet ? '' : launchInfo(LS),
      action = `${tap} TO ${!quiet && S.edgeD >= 0 ? 'STEP OFF' : 'RUN'}`,
      windText = quiet ? '' : `WIND ${spdF(LW.speed)} ${spdU()} · ${txt}`,
      trim = off || (quiet ? '' : good ? 'LEVEL · GO' : 'LEVEL · HOLD IT');
    if (line.textContent !== brief) line.textContent = brief;
    if ($('launchAction').textContent !== action) $('launchAction').textContent = action;
    $('launchChecks').hidden = !windText && !trim;
    launchCheck('launchWind', windText, good);
    launchCheck('launchTrim', trim, !off);
  } else if (run && !broke) {
    const cue =
      S.lA > 7
        ? 'NOSE HIGH · PULL IN'
        : S.lA < -5
          ? 'NOSE LOW · EASE OFF'
          : S.lB < -7
            ? 'RIGHT WING UP · LEAN RIGHT'
            : S.lB > 7
              ? 'LEFT WING UP · LEAN LEFT'
              : '';
    cs.innerHTML = `<span class="${cue ? 'lwBad' : 'lwGood'}">${cue || 'NOSE LEVEL'}</span>`;
  } else if (broke) cs.innerHTML = `<span class="lwBad">${broke[0]}</span>`;
  else if (fin) cs.innerHTML = `<span class="${fin[1] ? 'lwGood' : 'lwBad'}">${fin[0]}</span>`;
  else cs.textContent = `${tap} TO GO PRONE`;
}
