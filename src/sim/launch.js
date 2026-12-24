/* Launch: the 'ready' state (stand at the start until a tap starts the run), the launch wind cycles, nose and wing control on the run,
   blown launches, and going prone after take-off (a second tap).
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: sim/flight-state.js, sim/wind.js, app/shared.js, app/run-state.js, world/worlds/lookout.js, util/util.js, config/gliders.js,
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
     LW.head / LW.cross in m/s (cross > 0 = from the right); LW.x / LW.z = the way the air moves (world). */
const LCYC = [
  { amp: 0, gust: 0, cross: 0, chop: 0 },
  { amp: 0.5, gust: 0.35, cross: 24, chop: 1.5 },
  { amp: 0.35, gust: 0.35, cross: 20, chop: 2.5 },
  { amp: 0.3, gust: 0.45, cross: 17, chop: 4 },
  { amp: 0.28, gust: 0.5, cross: 15, chop: 5 }
]; // (Very strong)
const LW = { speed: 0, from: 0, head: 0, cross: 0, dHead: 0, x: 0, z: 0, ph: [0, 0, 0, 0] },
  _lw = {};
function newLaunchCycle() {
  for (let i = 0; i < 4; i++) LW.ph[i] = Math.random() * 100;
  S.lA = 0;
  S.lB = 0;
}
function updateLaunchWind(dt) {
  const L = LCYC[wind.level],
    t = wind.t,
    ph = LW.ph;
  windAt(S.launchG + 3, _lw);
  const cyc = 0.6 * Math.sin(t * 0.41 + ph[0]) + 0.4 * Math.sin(t * 0.67 + ph[1]);
  const gust = Math.pow(Math.max(0, Math.sin(t * 0.29 + ph[2])), 10); // about 2.5 s long, every 22 s
  const spd = Math.max(0, _lw.speed * (1 + L.amp * cyc + L.gust * gust));
  // on a cross day the thermal cycles still come straight up the slope every so often (~5-10 s in every ~40 s, straighter than a normal day's): wait for one to launch
  const straight = wind.dayOff ? U.smooth(0.35, 0.8, Math.sin(t * 0.155 + ph[2] * 1.7)) : 0;
  const from =
    lerp(_lw.from, 0.5 * (_lw.from - wind.dayOff), straight) +
    L.cross * (1 - 0.6 * straight) * (0.65 * Math.sin(t * 0.19 + ph[3]) + 0.35 * Math.sin(t * 0.53 + ph[1]));
  const a = from * DEG,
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
  if (wind.level === 0 || LW.speed < 0.4) return ['CALM', true];
  const f = Math.abs(((LW.from + 540) % 360) - 180) > 90 ? 180 : Math.abs(LW.from),
    side = LW.from > 0 ? 'RIGHT' : 'LEFT';
  if (f >= 60) return [`STRONG CROSS FROM THE ${side}`, false];
  if (LW.speed > 9) return ['GUSTING · WAIT', false];
  if (f >= 25 && LW.speed > 3) return [`CROSS FROM THE ${side}`, false];
  if (LW.speed > 7.5) return ['STRONG · OK', true];
  return [f < 12 ? 'STRAIGHT IN · GOOD' : 'GOOD', true];
}
/* Nose and wing on the run: the airflow over the wing (run speed + headwind) lifts the nose; holding the bar pulled in a little
     keeps it level. Too little and the nose pops up; too much just holds it low (it no longer noses in). A crosswind lifts a wing; lean against it.
     S.lA = nose angle above the launch attitude (deg), S.lB = bank (deg, + = right wing down). Returns false if the launch is blown. */
// How strong the launch wind is for the launch technique (0 calm .. 1 strong): the day's wind level, or a gust.
const launchWK = () => Math.max([0, 0.1, 0.4, 0.8, 1][wind.level] || 0, U.smooth(3, 7, LW.speed));
const NOSE_POP = 15,
  NOSE_IN = -12,
  WING_UP = 15;
// Competition days: the day's wind and the time of day on the launch prompt (random comp wind, the sun at noon-2 pm).
function dayLine() {
  if (!isComp()) return '';
  const lift = E.world.key === 'hensons' ? SW.hensonsLift : SW.lookoutLift,
    sun = lift && lift.sun,
    h = sun ? sun.hour : 13,
    hh = Math.floor(h),
    mm = Math.floor((h - hh) * 60);
  return `DAY ${SW.comp.day + 1} · WIND ${WLEVELS[wind.level].name.toUpperCase()} · ${hh > 12 ? hh - 12 : hh}:${String(mm).padStart(2, '0')} PM · `;
}

function launchControl(dt, vRun) {
  const L = LCYC[wind.level],
    va = Math.max(0, vRun + LW.head),
    q = Math.min((va / 17) ** 2, 2.2),
    t = wind.t;
  const chop = L.chop * (0.6 * Math.sin(t * 3.1 + LW.ph[0]) + 0.4 * Math.sin(t * 5.3 + LW.ph[2]));
  const hk = wind.level >= 3 && GL.hiWindK ? GL.hiWindK : 1; // (the Falcon in the strongest wind: gusts and crosses upset it ~40% less)
  const gusting = 40 * hk * U.smooth(7.5, 11, LW.speed),
    side = Math.abs(LW.from) < 90 ? Math.sign(LW.from) * U.smooth(22, 45, Math.abs(LW.from)) * Math.min(1, LW.speed / 5) : 0;
  // Pulling in hard only pins the nose low: the bar alone can never nose it in (too much pull-in on launch is not a whack)
  // Easier to hold in every wind: pushing out lifts the nose gently (a full push alone no longer pops it in calm air),
  // leaning swings the wing less, and the chop is softer. Strong wind still wants a firm pull-in to hold the nose down.
  const pb = input.pitch > 0 ? 45 * input.pitch : 11 * input.pitch;
  S.lA +=
    3 *
    (Math.max(NOSE_IN + 3, (12 - 3 * launchWK()) * q + hk * (1.5 * Math.max(0, LW.dHead) + 0.6 * chop) + 0.75 * gusting - pb) - S.lA) *
    dt; // a strong gust is more than the bar can hold
  S.lB += 3 * (hk * (-3.2 * LW.cross * Math.min(va / 17, 1.5) - 30 * side + 0.4 * chop) + 22 * input.roll - S.lB) * dt; // and so is a strong cross
  if (S.lA > NOSE_POP) return blowLaunch('launch-pop');
  if (S.lA < NOSE_IN) return blowLaunch('launch-nose');
  if (Math.abs(S.lB) > WING_UP) return blowLaunch('launch-wing');
  return true;
}
const BLOWN = { 'launch-pop': 'NOSE POPPED!', 'launch-nose': 'NOSED IN!', 'launch-wing': 'WING LIFTED!' };
function blowLaunch(cause) {
  const yaw = Math.atan2(-S.heading.x, -S.heading.z);
  S.q.setFromEuler(
    new THREE.Euler(
      (cause === 'launch-pop' ? 40 : cause === 'launch-nose' ? -30 : 12) * DEG,
      yaw,
      cause === 'launch-wing' ? -Math.sign(S.lB) * 35 * DEG : 0,
      'YXZ'
    )
  );
  crashCause = cause;
  if (xcMode() && launchTries < 2) {
    // cross-country: three launch attempts a day; the day and the other pilots go on
    launchTries++;
    state = 'crashed';
    showFlash(`${BLOWN[cause]} · ATTEMPT ${launchTries + 1} OF 3 NEXT`, 'bad');
    vibrate([60, 40, 160]);
    beep(90, 0.4, 0.3);
    if (cause === 'launch-nose') showWhack('WHACK!');
    setTimeout(() => {
      if (state !== 'crashed') return;
      clearWhack();
      resetPilot();
      crashCause = '';
      state = 'ready';
      hintShown = false;
    }, 2200);
    return false;
  }
  showFlash(BLOWN[cause], 'bad');
  crash();
  return false;
}
const flightsFlown = () => parseInt(store.get('flights') || '0', 10) || 0;
const firstFlights = () => false; // (the tutorial pop-up at the start of a flight came too late and said too much. This also drops the extra
// beginner clauses on the launch, prone and final prompts. The tips stay in HOW TO FLY.) Was: flightsFlown() <= (ready ? 2 : 3) && hudShown('hint', true); // (the counter goes up when the run starts, so flight 4's ready screen already reads 3) // first 3 flights get the longer prompts; HUD settings > Tips switches them off
const coarseUI = () => !!(window.matchMedia && matchMedia('(pointer:coarse)').matches);
function startLaunch() {
  if (state !== 'ready') return;
  S.lA = 0;
  S.lB = 0;
  calibrate();
  touch.x0 = touch.x;
  touch.y0 = touch.y;
  input.roll = 0;
  input.pitch = 0;
  state = 'launch';
  store.set('flights', String(flightsFlown() + 1));
  showFlash('GO!', 'trick');
  beep(1040, 0.2, 0.15);
}
function goProne() {
  if (state !== 'flying' || !S.upright) return;
  // (SOS-3, Build 430) Still skimming the ramp (a strong wind can hold the glider over it): swinging prone there would sweep the legs back
  // into the ramp, so the tap waits and the pilot goes prone once there are 3.4 m under the glider (flight.js).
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
  if (SW.tow && SW.tow.on && state === 'flying') {
    SW.tow.release();
    return;
  } // dev starts on aerotow: a tap releases the rope (src/dev/dev-tools.js)
  if (state === 'ready') startLaunch();
  else if (state === 'flying' && S.upright && S.airT <= 8) goProne();
  else if (state === 'flying' && S.upright && (S.agl >= FINAL_AGL || !landArea()))
    goProne(); // went upright too soon: back to prone
  else if (state === 'flying' && !S.upright) goUpright(); // on final (src/sim/landing.js)
}
/* (SOS-3, Build 430: "the glider touches the ground on Lookout launches") Standing, on the run and for the first seconds after take-off the
     pilot hangs plumb under the hang point, as a real pilot does, instead of tilting with the glider. The glider runs nose down (runAtt, up to
     ~20 deg), so the tilted body swung its feet back up the ramp and drew them 0.2-0.4 m into it. Hanging plumb, the feet sit exactly 2.7 m
     under the glider, which is where the run holds it above the ground. Visual only; the same correction as the flare's (landing.js).
     Called each frame after main-loop.js sets the body pose. */
function launchHangPose() {
  const k = state === 'ready' || state === 'launch' ? 1 : state === 'flying' && S.upright && S.ldT0 ? 1 - U.smooth(1.5, 3.5, S.airT) : 0;
  const w = k * (1 - S.pose);
  if (w < 1e-3) return;
  axes();
  const a = w * Math.asin(clamp(_f.y, -1, 1)); // the glider's pitch (nose down < 0), cancelled for the body
  body.rotation.x -= a;
  const by = body.position.y,
    bz = body.position.z; // keep the body under the hang point in the world: rotate its offset back too
  body.position.y = by * Math.cos(a) + bz * Math.sin(a);
  body.position.z = -by * Math.sin(a) + bz * Math.cos(a);
}
const UPRIGHT_SINK = 0.45; // m/s: hanging upright in the harness is draggy; going prone cleans it up
/* The prompt in the middle of the screen: tap to launch, then tap to go prone. */
function updateLaunchUI() {
  const tap = coarseUI() ? 'TAP' : 'SPACE',
    ready = state === 'ready',
    run = state === 'launch',
    prone = state === 'flying' && S.upright && (S.airT <= 8 || S.agl >= FINAL_AGL);
  const fin = !ready && !run && !prone && state === 'flying' ? landingCue(tap) : null;
  count.hidden = !(ready || run || prone || fin);
  if (count.hidden) return;
  count.classList.toggle('ready', true);
  $('countN').textContent = ready ? tap : '';
  const cs = $('countS');
  if (ready) {
    const [txt, good] = launchWindGrade();
    cs.innerHTML =
      dayLine() +
      (xcMode() && launchTries ? `LAUNCH ATTEMPT ${launchTries + 1} OF 3 · ` : '') +
      (steering.by() === 'tilt'
        ? 'HOLD YOUR PHONE THE WAY YOU WANT TO FLY · '
        : steering.tiltFailed() && coarseUI()
          ? 'NO TILT HERE, DRAG TO STEER · '
          : '') +
      `${tap} TO ${S.edgeD >= 0 ? 'STEP OFF' : 'RUN'}` +
      (firstFlights(true) ? ` · PULL IN A LITTLE AS YOU GO · ${coarseUI() ? 'SLIDE' : 'DRAG'} TO LOOK AROUND` : '') +
      `<br><span class="${good ? 'lwGood' : 'lwBad'}">LAUNCH WIND ${spdF(LW.speed)} ${spdU()} · ${txt}</span>`;
  } else if (run) {
    const cue =
      S.lA > 7
        ? ['NOSE HIGH · PULL IN', 0]
        : S.lA < -5
          ? ['NOSE LOW · EASE OFF', 0]
          : S.lB < -7
            ? ['RIGHT WING UP · LEAN RIGHT', 0]
            : S.lB > 7
              ? ['LEFT WING UP · LEAN LEFT', 0]
              : ['NOSE LEVEL', 1];
    cs.innerHTML = `<span class="${cue[1] ? 'lwGood' : 'lwBad'}">${cue[0]}</span>`;
  } else if (fin) cs.innerHTML = `<span class="${fin[1] ? 'lwGood' : 'lwBad'}">${fin[0]}</span>`;
  else cs.textContent = `${tap} TO GO PRONE` + (firstFlights() ? ' · LIE FLAT FOR A CLEANER GLIDE' : '');
}
