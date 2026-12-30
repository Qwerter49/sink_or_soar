/* Highlight reel, in freestyle and free flight: a ~30 s edit of the best parts of a flight (loops, wingover sets, swoops, a good landing;
   free flight also the best climb, the closest pass and the highest point; a crash is the blooper) filmed by a drone-style camera. It plays from a HIGHLIGHTS button on the result screen, never by itself; no music, only the
   game's own sounds.
   - Recorder: while a freestyle run or a free flight is on, 20 samples a second of game time of what is DRAWN (glider position and attitude after the flare
     and launch flutter, the pilot's body pose, speed, proximity) go into one fixed Float32Array ring (the last 30 minutes, 2.6 MB, made
     once). It only reads the flight state, so the sim and the golden traces do not change.
   - Moments: award() (loops, rolls, wingovers: src/sim/tricks.js), fsEndSwoop (src/modes/freestyle.js), land() and the crash (CRASH.start,
     wrapped below: it keeps the random numbers the crash animation drew, so the blooper replays the same breakage) drop marks.
     Free flight has no swoop scoring, so its climb, pass and highest point are read from the recording at the end (hlScenes).
   - Picker (hlPick): marks -> clips (linked wingovers and back-to-back tricks merge), ranked by points x a weight per kind with a
     penalty for the same kind again, filled to ~30 s, played in the order they happened; a perfect or firm landing ends it, a crash
     ends it as a blooper. The launch always opens it.
   - Player: state 'replay' (main-loop.js): no flight step, no HUD; hlReplayPose puts the glider and pilot where the recording says
     (before CRASH.step), the drone camera (src/render/drone-cam.js) films it.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: util/util.js, modes/freestyle.js, app/run-state.js, render/glider-model.js, sim/flight-state.js, render/camera.js,
     app/shared.js, render/crash-fx.js, ui/menus.js, ui/hud.js, audio/audio.js, world/engine-world.js, audio/sound-engine.js,
     THREE (three.js r128, loaded from index.html).
   Used by: audio/audio.js, app/run-state.js, sim/tricks.js, sim/scoring.js, modes/freestyle.js, ui/menus.js, render/drone-cam.js,
     app/main-loop.js.
*/
'use strict';
const HL_HZ = 20,
  HL_N = 30 * 60 * HL_HZ,
  HL_F = 20; // values per sample (see hlRecord)
// A sample: 0 t, 1-3 glider position, 4-7 glider quaternion, 8-10 pilot body position, 11-13 pilot body rotation, 14 S.pose,
// 15 speed as felt (feelV), 16 proximity (S.prox), 17 flags (1 upright)
// What starts afresh each flight: w samples written, clock and lastT the recording's time now and at the last sample, endT when it landed.
const hlFresh = () => ({ w: 0, clock: 0, lastT: -1, endT: null, marks: [], crash: null, launchT: null });
// on: this flight is recorded; flight counts them; reel: the one playing; prev: the state to go back to; blooper: the crash is replaying.
const HL = { buf: null, on: false, free: false, flight: 0, reel: null, prev: null, blooper: false, ...hlFresh() };
const _hq = new THREE.Quaternion(),
  _hq2 = new THREE.Quaternion(),
  _hv = new THREE.Vector3();
function hlReset() {
  HL.free = mode === 'free';
  HL.on = freestyle() || HL.free;
  HL.flight++;
  Object.assign(HL, hlFresh());
  if (HL.on && !HL.buf) HL.buf = new Float32Array(HL_N * HL_F);
}
// Each frame, after the flight pose and the flare pose (main-loop.js). reps: the sim speed (5x / 10x run that much game time a frame).
function hlRecord(dt, reps) {
  if (!HL.on || !HL.buf || SW.breakup.on()) return; // (a glider that broke in the air: the reel ends before that)
  if (state === 'launch') {
    if (HL.launchT == null) HL.launchT = HL.clock;
    HL.clock += dt;
  } else if (state === 'flying' || state === 'finished') HL.clock += dt * reps;
  else if (state === 'landed' && HL.endT != null && HL.clock - HL.endT < 6)
    HL.clock += dt; // the flare, touchdown and standing up
  else return;
  if (HL.clock - HL.lastT < (1 / HL_HZ) * 0.999) return;
  HL.lastT = HL.clock;
  const o = (HL.w % HL_N) * HL_F,
    B = HL.buf,
    p = glider.position,
    q = glider.quaternion;
  // (the last one: the wind sound's headwind cue, src/audio/audio.js)
  B[o] = HL.clock;
  p.toArray(B, o + 1);
  q.toArray(B, o + 4);
  body.position.toArray(B, o + 8);
  B[o + 11] = body.rotation.x;
  B[o + 12] = body.rotation.y;
  B[o + 13] = body.rotation.z;
  B[o + 14] = S.pose;
  B[o + 15] = feelV();
  B[o + 16] = S.prox;
  B[o + 17] = S.upright ? 1 : 0;
  B[o + 18] = airCue();
  B[o + 19] = S.barK;
  HL.w++;
}
// A moment worth showing. kind: loop, roll, wo, swoop, monkey, land, crash.
function hlMark(kind, name, pts, extra) {
  if (!HL.on) return;
  HL.marks.push({ kind, name, pts: pts || 0, t: HL.clock, ...extra });
  if (kind === 'land') HL.endT = HL.clock;
}
/* ---------- reading the recording ---------- */
const hlLo = () => Math.max(0, HL.w - HL_N);
const hlT = i => HL.buf[(i % HL_N) * HL_F];
function hlIdx(t) {
  // the last sample at or before t (clamped)
  let lo = hlLo(),
    hi = HL.w - 1;
  if (t <= hlT(lo)) return lo;
  if (t >= hlT(hi)) return hi;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (hlT(m) <= t) lo = m;
    else hi = m;
  }
  return lo;
}
// The two samples around t: where they start in the buffer (a, b), and L(n), value n blended between them (k 0..1).
function hlAround(t) {
  const i = hlIdx(t),
    B = HL.buf,
    a = (i % HL_N) * HL_F,
    b = (Math.min(HL.w - 1, i + 1) % HL_N) * HL_F,
    k = a !== b ? clamp((t - B[a]) / Math.max(1e-4, B[b] - B[a]), 0, 1) : 0;
  return { a, b, k, L: n => B[a + n] + (B[b + n] - B[a + n]) * k };
}
// The whole pose at t, into HLS.
function hlSample(t) {
  const { a, b, k, L } = hlAround(t),
    B = HL.buf;
  HLS.p.set(L(1), L(2), L(3));
  HLS.q.copy(_hq.fromArray(B, a + 4)).slerp(_hq2.fromArray(B, b + 4), k);
  HLS.bp.set(L(8), L(9), L(10));
  HLS.br.set(L(11), L(12), L(13));
  HLS.pose = L(14);
  HLS.v = L(15);
  HLS.prox = L(16);
  HLS.air = L(18);
  HLS.barK = L(19);
  return HLS;
}
function hlPos(t, out) {
  const { L } = hlAround(t);
  return out.set(L(1), L(2), L(3));
}
function hlHead(t, out) {
  // flat direction of travel around t (unit), or the glider's nose when it hardly moves
  hlPos(t + 0.4, out);
  hlPos(t - 0.4, _hv);
  out.sub(_hv);
  out.y = 0;
  if (out.lengthSq() < 0.04) {
    out.set(0, 0, -1).applyQuaternion(hlSample(t).q);
    out.y = 0;
  }
  return out.lengthSq() > 1e-6 ? out.normalize() : out.set(0, 0, -1);
}
function hlFind(a, b, f) {
  // the sample time in [a, b] where f(sample) is largest
  let best = -Infinity,
    bt = a;
  for (let i = hlIdx(a); i < HL.w && hlT(i) <= b; i++) {
    const v = f((i % HL_N) * HL_F);
    if (v > best) {
      best = v;
      bt = hlT(i);
    }
  }
  return bt;
}
const HLS = {
  p: new THREE.Vector3(),
  q: new THREE.Quaternion(),
  bp: new THREE.Vector3(),
  br: new THREE.Vector3(),
  pose: 0,
  v: 0,
  prox: 99,
  air: 0
};

/* ---------- the crash, kept for the blooper ---------- */
const _crashStart = CRASH.start;
function hlSnapS() {
  return {
    pos: S.pos.clone(),
    vel: S.vel.clone(),
    vdir: S.vdir.clone(),
    q: S.q.clone(),
    hit: S.hitProbe,
    cause: crashCause,
    airT: S.airT,
    landAnim: S.landAnim ? Object.assign({}, S.landAnim) : null,
    noseUp: S.noseUp
  };
}
function hlPutS(s) {
  S.pos.copy(s.pos);
  S.vel.copy(s.vel);
  S.vdir.copy(s.vdir);
  S.q.copy(s.q);
  S.hitProbe = s.hit;
  crashCause = s.cause;
  S.airT = s.airT;
  S.landAnim = s.landAnim;
  S.noseUp = s.noseUp;
}
// Run fn with random standing in for Math.random.
function hlWithRandom(random, fn) {
  const real = Math.random;
  Math.random = () => random(real);
  try {
    return fn();
  } finally {
    Math.random = real;
  }
}
CRASH.start = function () {
  if (!HL.on || state === 'replay') return _crashStart();
  const snap = hlSnapS(),
    rnd = [];
  const r = hlWithRandom(real => rnd[rnd.push(real()) - 1], _crashStart);
  HL.crash = { t: HL.clock, snap, rnd, anim: S.airT > 0 && !/^launch/.test(snap.cause) };
  hlMark('crash', snap.cause, 0);
  return r;
};
function hlBlooperStart() {
  // the crash animation again, with the same random numbers: the same tubes break the same way
  const c = HL.crash,
    keep = hlSnapS();
  HL.blooper = true;
  if (!c) return;
  CRASH.reset();
  if (!c.anim) return;
  hlPutS(c.snap);
  let i = 0;
  hlWithRandom(real => (i < c.rnd.length ? c.rnd[i++] : real()), _crashStart);
  hlPutS(keep);
}

/* ---------- picking the moments ---------- */
const HL_W = { loop: 1.3, roll: 1.1, wo: 1.2, swoop: 1 };
const HL_SHOT = {
  climb: 'track',
  high: 'lead',
  loop: 'orbit',
  roll: 'lead',
  wo: 'track',
  swoop: 'flyby',
  monkey: 'lead',
  land: 'dolly',
  crash: 'blooper',
  launch: 'reveal'
};
const HL_LEN = 30; // s of reel
const HL_LAUNCH = 5, // the launch clip that opens the reel, s
  HL_LAUNCH_MIN = 3; // the least of it when a moment comes right off the ramp
// The stretch of flight a moment needs, s before and after its mark (a swoop's depends on how long the pass was).
const HL_AROUND = { loop: [4.5, 1.5], roll: [3.5, 1.2], wo: [4, 1.2], monkey: [5, 0.7] };
function hlWin(m) {
  if (m.kind === 'swoop') {
    const s = m.t - 0.5 - m.dur;
    return [Math.max(s - 2, m.t + 0.5 - 7), m.t + 0.5];
  }
  const w = HL_AROUND[m.kind];
  return w && [m.t - w[0], m.t + w[1]];
}
function hlWeight(m) {
  let w = HL_W[m.kind] || 1;
  if (m.kind === 'wo') w += 0.1 * Math.min(4, (m.chain || 1) - 1);
  if (m.kind === 'swoop') {
    if (m.min < 4) w *= 1.3;
    if (m.launch) w *= 1.4;
  }
  return w;
}
const hlGood = m => HL.free || m.name === 'perfect' || m.name === 'firm'; // a landing worth showing (free flight: any landing)
/* Free flight's own moments, read from the recording: the closest pass by the terrain, the best climb and the highest point. None from just
   off the ramp, and no pass from the landing approach. A clip that would overlap one already there is left out. */
const HL_CLIMB_S = 8, // s: the climb clip, and the stretch the climb is measured over
  HL_CLIMB_MIN = 8, // m gained in it, at least
  HL_PASS_PROX = 8, // m: closer than this is a pass worth showing
  HL_HIGH_MIN = 15; // m over the start, at least, for the highest point
function hlScenes(clips) {
  const B = HL.buf,
    lo = hlLo(),
    at = (i, n) => B[(i % HL_N) * HL_F + n],
    from = (HL.launchT != null ? HL.launchT : hlT(lo)) + 10,
    stop = (HL.endT != null ? HL.endT : HL.crash ? HL.crash.t : hlT(HL.w - 1)) - 20;
  let climb = null,
    high = null,
    pass = null;
  for (let i = lo, j = lo; i < HL.w; i++) {
    const t = at(i, 0),
      y = at(i, 2),
      prox = at(i, 16);
    if (t < from) continue;
    while (j < i && (at(j, 0) < from || t - at(j, 0) > HL_CLIMB_S)) j++;
    const gain = y - at(j, 2);
    if (gain >= HL_CLIMB_MIN && (!climb || gain > climb.v)) climb = { v: gain, a: at(j, 0), b: t };
    if (y - at(lo, 2) >= HL_HIGH_MIN && (!high || y > high.v)) high = { v: y, a: t - 3, b: t + 3 };
    if (t < stop && prox < HL_PASS_PROX && (!pass || prox < pass.v)) pass = { v: prox, a: t - 3, b: t + 2 };
  }
  const add = (s, kind, score) => {
    if (!s) return;
    const a = Math.max(hlT(lo), s.a),
      b = Math.min(hlT(HL.w - 1), s.b);
    if (b - a < 2.5 || clips.some(c => !c.gone && a < c.b && b > c.a)) return;
    clips.push({ a, b, kind, score, items: [{ kind, t: b, quiet: true }] });
  };
  add(pass, 'swoop', 250);
  add(climb, 'climb', 300);
  add(high, 'high', 200);
}
function hlPick() {
  if (HL.w < 10) return null;
  const t0 = hlT(hlLo()),
    t1 = hlT(HL.w - 1),
    clips = [];
  for (const m of HL.marks) {
    const W = hlWin(m);
    if (!W) continue;
    const a = Math.max(t0, W[0]),
      b = Math.min(t1, W[1]);
    if (b - a < 1.5) continue;
    clips.push({ a, b, items: [m], kinds: { [m.kind]: m.pts * hlWeight(m) } });
  }
  clips.sort((p, q) => p.a - q.a);
  const merged = [];
  for (const c of clips) {
    // back-to-back moments play as one sequence (a wingover set, a dive and swoop into a loop)
    const cur = merged[merged.length - 1],
      wo = cur && Object.keys(cur.kinds).every(k => k === 'wo') && c.items[0].kind === 'wo';
    if (cur && c.a <= cur.b + 0.8 && (wo || Math.max(cur.b, c.b) - cur.a <= 10)) {
      cur.b = Math.max(cur.b, c.b);
      cur.items.push(c.items[0]);
      const k = c.items[0].kind;
      cur.kinds[k] = (cur.kinds[k] || 0) + c.kinds[k];
      if (wo) cur.a = Math.max(cur.a, cur.b - 10); // a long wingover set: its last 10 s (the chain at its biggest)
    } else merged.push(c);
  }
  for (const c of merged) {
    c.score = Object.values(c.kinds).reduce((s, v) => s + v, 0);
    c.kind = Object.entries(c.kinds).sort((p, q) => q[1] - p[1])[0][0];
  }
  if (HL.free) hlScenes(merged);
  // The ending: a good landing, or the crash as a blooper.
  let end = null;
  const last = HL.marks[HL.marks.length - 1];
  if (HL.crash && last && last.kind === 'crash')
    end = { a: Math.max(t0, HL.crash.t - 5), b: HL.crash.t + (HL.crash.anim ? 4.5 : 1.5), kind: 'crash', items: [last] };
  else if (last && last.kind === 'land' && hlGood(last))
    end = { a: Math.max(t0, last.t - 6), b: Math.min(t1, last.t + 4), kind: 'land', items: [last] };
  if (end) {
    // a swoop or trick right before the landing or the crash: its own clip, cut straight into the ending
    const touch = end.items[0].t;
    for (const c of merged)
      if (c.b > end.a) {
        end.a = Math.max(end.a, Math.min(c.b, touch - 2.5));
        c.b = Math.min(c.b, end.a);
        if (c.b - c.a < 2.5) c.gone = true;
      }
  }
  // The launch opens every reel, so its time is set aside first (unless the ring has already dropped it: a flight over 30 minutes).
  const la = HL.launchT != null && hlLo() === 0 ? Math.max(t0, HL.launchT) : null;
  const budget = HL_LEN - (end ? end.b - end.a : 0) - (la != null ? HL_LAUNCH : 0);
  const pool = merged.filter(c => !c.gone && c.b - c.a >= 2.5);
  /* Pick by rank (the same kind again counts less) while each clip's shortest cut still fits, then share the time left out so the
       clips grow back toward their full length. Shortest cuts: a loop needs all of it; a wingover set 6 s, a swoop 4.5 s, a roll 4 s. */
  const picks = [],
    seen = {},
    MIN = { wo: 6, swoop: 4.5, roll: 4, climb: 5, high: 4 };
  let need = 0;
  while (pool.length && picks.length < 6) {
    let bi = -1,
      bs = -1;
    pool.forEach((c, i) => {
      const s = c.score * Math.pow(0.6, seen[c.kind] || 0);
      if (s > bs) {
        bs = s;
        bi = i;
      }
    });
    const c = pool.splice(bi, 1)[0];
    c.full = c.b - c.a;
    c.len = Math.min(c.full, MIN[c.kind] || c.full);
    if (need + c.len > budget) continue;
    picks.push(c);
    seen[c.kind] = (seen[c.kind] || 0) + 1;
    need += c.len;
  }
  let spare = budget - need;
  for (let pass = 0; pass < 3 && spare > 0.05; pass++) {
    const grow = picks.filter(c => c.full - c.len > 0.05),
      each = grow.length ? spare / grow.length : 0;
    for (const c of grow) {
      const d = Math.min(each, c.full - c.len);
      c.len += d;
      spare -= d;
    }
  }
  for (const c of picks) c.a = c.b - c.len; // (cut from the front: the end of a moment is the best part)
  if (!picks.length && !end) return null;
  picks.sort((p, q) => p.a - q.a);
  if (end) picks.push(end);
  if (la != null) hlOpenWithLaunch(picks, la);
  for (const c of picks) hlFilming(c);
  return picks;
}
// Put the launch (from time a) in front of the clips. A moment that starts during it is cut to follow on; one too close to the ramp
// to cut starts at the launch instead, so the launch is still the first thing seen.
function hlOpenWithLaunch(clips, a) {
  const next = clips[0];
  let b = a + HL_LAUNCH;
  if (next.a < b) {
    if (next.a >= a + HL_LAUNCH_MIN) b = next.a;
    else if (next.items[0].t >= a + HL_LAUNCH_MIN + 2) next.a = b = a + HL_LAUNCH_MIN;
    else {
      next.a = a;
      return;
    }
  }
  clips.unshift({ a, b, kind: 'launch', items: [], score: 0 });
}
// How a clip is filmed: which shot (render/drone-cam.js), and for a swoop its closest moment (the camera stands by it).
function hlFilming(c) {
  c.shot = HL_SHOT[c.kind] || 'track';
  if (c.kind === 'swoop') c.peak = hlFind(c.a, c.b, o => -HL.buf[o + 16]);
}
// Is there a reel to show? Freestyle: something was done. Free flight: any flight of more than a few seconds.
const hlCan = () => !!(HL.on && (HL.free ? HL.w > 5 * HL_HZ : HL.w > 10 && HL.marks.some(m => m.kind !== 'land' || hlGood(m))));

/* ---------- the player ---------- */
const hlEl = { box: $('reel'), fade: $('reelFade'), bar: $('reelBar') };
function hlPlay(save) {
  const clips = hlPick();
  if (!clips) {
    showFlash('NOTHING TO SHOW YET: TRICKS AND SWOOPS MAKE THE REEL', 'bad');
    return;
  }
  // Every first watch records itself, so SAVE REEL never has to play the reel again. Once this flight's video
  // exists, watching again just plays. save === true (SAVE REEL with no video yet): record and save at the end.
  recNewFlight();
  REC.want = save === true;
  if (!REC.blob && recOk()) recStart();
  if (save === true && !REC.on) {
    REC.want = false;
    return;
  }
  HL.reel = {
    clips,
    i: -1,
    tf: 0,
    fade: 0,
    total: clips.reduce((s, c) => s + c.b - c.a, 0),
    shown: 0
  };
  recLabel();
  if (state !== 'replay') HL.prev = state;
  state = 'replay';
  HL.blooper = false;
  if (HL.crash || SW.breakup.on()) CRASH.reset();
  SW.parachute.hide();
  result.hidden = true;
  hud.hidden = true;
  hlEl.box.hidden = false;
  hlNext();
}
function hlNext() {
  const R = HL.reel;
  R.i++;
  if (R.i >= R.clips.length) {
    hlStop(true);
    return;
  }
  const c = R.clips[R.i];
  R.tf = c.a;
  R.fade = 0.3;
  droneSetup(c);
}
// Is the glider still in the air at this moment of the reel? (for the pilot's legs: glider-model.js poseOwnPilot)
const hlFlying = () => HL.endT == null || !HL.reel || HL.reel.tf < HL.endT;
// Main loop, in place of the flight pose (after updateFlarePose, before CRASH.step): move the reel on and pose the glider from it.
function hlReplayPose(dt) {
  const R = HL.reel;
  if (!R) return;
  const tPrev = R.tf;
  R.tf += dt;
  R.shown += dt;
  R.fade = Math.max(0, R.fade - dt);
  let c = R.clips[R.i];
  if (R.tf >= c.b) {
    hlNext();
    if (!HL.reel) return;
    c = R.clips[R.i];
  } else hlBeeps(c, tPrev, R.tf);
  hlEl.bar.style.width = `${Math.min(100, (100 * R.shown) / R.total).toFixed(1)}%`;
  const f = R.fade,
    fadeIn = c.b - R.tf < 0.25 && R.i < R.clips.length - 1 ? 1 - (c.b - R.tf) / 0.25 : 0;
  hlEl.fade.style.opacity = Math.max(f / 0.3, fadeIn).toFixed(2);
  if (c.kind === 'crash' && HL.crash && R.tf >= HL.crash.t) {
    if (!HL.blooper) hlBlooperStart();
    return;
  } // from the impact on the crash animation runs
  hlSample(R.tf);
  glider.position.copy(HLS.p);
  glider.quaternion.copy(HLS.q);
  body.position.copy(HLS.bp);
  body.rotation.set(HLS.br.x, HLS.br.y, HLS.br.z);
  S.pose = HLS.pose;
  S.barK = HLS.barK;
}
// The game's own sounds in the reel (no music): wind by the recorded speed, the swoop hiss by the recorded proximity, and the
// trick and landing beeps again as each moment comes round. (The crash crunch comes from the blooper's CRASH.start.)
function hlAudio() {
  const R = HL.reel,
    on = !!R && !HL.blooper;
  return {
    flying: on,
    running: false,
    v: on ? HLS.v : 0,
    prox: on ? Math.min(25, Math.max(0, HLS.prox)) : 99,
    air: on ? HLS.air || 0 : 0,
    climb: 0,
    stalled: false,
    hush: 0,
    push: 0,
    vario: false
  };
}
const twoBeeps = (hz, len, vol, wait, hz2, len2) => {
  beep(hz, len, vol);
  setTimeout(() => beep(hz2, len2, vol), wait);
};
function hlBeeps(c, t0, t1) {
  for (const m of c.items) {
    if (m.quiet || !(m.t > t0 && m.t <= t1)) continue;
    if (m.kind === 'swoop') twoBeeps(m.launch ? 1175 : 880, 0.1, 0.14, 100, 1568, 0.16);
    else if (m.kind === 'land') twoBeeps(660, 0.12, 0.12, 120, 990, 0.18);
    else if (m.kind !== 'crash') twoBeeps(990, 0.1, 0.15, 100, 1480, 0.16);
  }
}
function hlStop(done) {
  recEnd(done);
  if (HL.crash && HL.crash.anim) {
    // put the wreck back as the crash left it
    if (!HL.blooper) hlBlooperStart();
    for (let k = 0; k < 360 && CRASH.t < 6; k++) CRASH.step(1 / 60);
  }
  HL.reel = null;
  HL.blooper = false;
  $('reelSave').hidden = true;
  hlEl.box.hidden = true;
  hlEl.fade.style.opacity = '0';
  state = HL.prev || 'landed';
  result.hidden = false;
}
/* ---------- SAVE REEL: record the reel to a video file ----------
     The first watch of a flight's reel records it (SAVE REEL during playback saves when it ends; SAVE REEL after a finished watch saves
     at once; SAVE REEL with no video plays and records, then saves). While it plays a 2D canvas copies each rendered frame (scaled down, with the bars, fade and
     progress line the DOM overlay would show) into MediaRecorder together with the game's sound (a MediaStreamDestination off the
     master gain). mp4 where the browser can, else webm. Saving: the artifact frame refuses downloads, so claude.use('downloads')
     (needs the capability declared on the artifact), else a plain download link (localhost, the PC dev server). */
// on: recording now; want: save it when the reel ends; blob: this flight's video; cv, cx: the canvas copied into; dst: the sound's tap;
// flight: the flight blob belongs to; saving: a save is under way; w, h: the video's size.
const REC = {
  on: false,
  want: false,
  rec: null,
  chunks: [],
  blob: null,
  mime: '',
  cv: null,
  cx: null,
  dst: null,
  flight: 0,
  saving: false,
  w: 0,
  h: 0
};
// The best video format this browser records ('' for none).
const recMime = () =>
  (window.MediaRecorder &&
    ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find(
      m => MediaRecorder.isTypeSupported(m)
    )) ||
  '';
const recBtn = $('btnSaveReel'),
  recOk = () => !!recMime() && !!HTMLCanvasElement.prototype.captureStream;
function recLabel() {
  recBtn.textContent = REC.saving ? 'SAVING…' : REC.blob ? `SAVE REEL · ${(REC.blob.size / 1048576).toFixed(1)} MB` : 'SAVE REEL';
  // during playback: shown while this watch is recording; once tapped, the video saves itself when the reel ends
  const rs = $('reelSave');
  rs.hidden = !(HL.reel && REC.on);
  rs.textContent = REC.want ? 'SAVES AT THE END ✓' : '● SAVE REEL';
  rs.disabled = REC.want;
}
// A video belongs to the flight it shows: drop the last flight's.
function recNewFlight() {
  if (REC.flight !== HL.flight) REC.blob = null;
  REC.flight = HL.flight;
}
function recShowBtn() {
  // beside HIGHLIGHTS on the result screen (menus.js showResult sets btnHighlights first)
  const ok = !$('btnHighlights').hidden && recOk();
  recNewFlight();
  recBtn.hidden = !ok;
  recLabel();
}
function recStart() {
  const mime = recMime(),
    src = SW.engine.renderer.domElement;
  if (!mime || REC.on) return;
  try {
    const W = Math.min(src.width, SW.PHONE ? 960 : 1280) & ~1,
      H = Math.round((W * src.height) / src.width) & ~1;
    REC.cv = REC.cv || document.createElement('canvas');
    REC.cv.width = REC.w = W;
    REC.cv.height = REC.h = H;
    REC.cx = REC.cv.getContext('2d', { alpha: false });
    REC.cx.fillStyle = '#000';
    REC.cx.fillRect(0, 0, W, H);
    const stream = REC.cv.captureStream(30),
      ac = SW.audio.ctx(),
      out = SW.audio.out();
    if (ac && out) {
      REC.dst = ac.createMediaStreamDestination();
      out.connect(REC.dst);
      const at = REC.dst.stream.getAudioTracks()[0];
      if (at) stream.addTrack(at);
    }
    REC.chunks = [];
    REC.mime = mime;
    REC.rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: SW.PHONE ? 2500000 : 4500000, audioBitsPerSecond: 96000 });
    REC.rec.ondataavailable = e => {
      if (e.data && e.data.size) REC.chunks.push(e.data);
    };
    REC.rec.start(1000);
    REC.on = true;
  } catch (e) {
    recClean();
    if (REC.want) showFlash('CANNOT RECORD HERE', 'bad');
  }
}
function recClean() {
  if (REC.dst) {
    try {
      SW.audio.out().disconnect(REC.dst);
    } catch (e) {
      /* gone */
    }
    REC.dst = null;
  }
  REC.on = false;
  REC.rec = null;
}
function recEnd(done) {
  // the reel ended (done) or was skipped (a skipped watch keeps no video: the next watch records again)
  if (!REC.on) return;
  const r = REC.rec,
    mime = REC.mime,
    want = REC.want;
  REC.on = false;
  REC.want = false;
  r.onstop = () => {
    REC.blob = done && REC.chunks.length ? new Blob(REC.chunks, { type: mime.split(';')[0] }) : null;
    REC.chunks = [];
    recClean();
    recLabel();
    if (want) {
      if (REC.blob) recSave();
      else showFlash('REEL SKIPPED: NOT SAVED', 'bad');
    } // SAVE was tapped while watching
  };
  try {
    r.stop();
  } catch (e) {
    recClean();
  }
}
// Main loop, right after SW.gfx.render(): copy the finished frame while the drawing buffer is still valid.
function hlFrame() {
  if (!REC.on || !HL.reel) return;
  const R = HL.reel,
    cx = REC.cx,
    W = REC.w,
    H = REC.h,
    bar = Math.round(H * 0.08);
  cx.drawImage(SW.engine.renderer.domElement, 0, 0, W, H);
  cx.fillStyle = '#000';
  cx.fillRect(0, 0, W, bar);
  cx.fillRect(0, H - bar, W, bar);
  cx.fillStyle = '#ffd34d';
  cx.fillRect(0, H - bar - 3, W * Math.min(1, R.shown / R.total), 3);
  const f = +hlEl.fade.style.opacity;
  if (f > 0.01) {
    cx.globalAlpha = f;
    cx.fillStyle = '#000';
    cx.fillRect(0, 0, W, H);
    cx.globalAlpha = 1;
  }
}
async function recSave() {
  if (!REC.blob || REC.saving) return;
  const name = `sink-or-soar-reel-${HL.flight}.${REC.mime.startsWith('video/mp4') ? 'mp4' : 'webm'}`;
  REC.saving = true;
  recLabel();
  try {
    const inApp = window.claude && window.claude.use,
      dl = inApp ? await window.claude.use('downloads') : null;
    if (inApp && !dl) {
      showFlash('SAVING IS ONLY FOR THE OWNER IN THIS APP: USE THE PC BUILD', 'bad');
    } else if (dl) {
      await dl.save({ filename: name, data: REC.blob });
      showFlash('REEL SAVED', 'trick');
    } else {
      const u = URL.createObjectURL(REC.blob),
        a = document.createElement('a');
      a.href = u;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 60000);
      showFlash('REEL SAVED TO DOWNLOADS', 'trick');
    }
  } catch (e) {
    const why = { declined: 'SAVE CANCELLED', host_unavailable: 'THIS APP CANNOT SAVE FILES: OPEN IT IN A BROWSER' };
    showFlash(why[e && e.code] || 'SAVE FAILED', 'bad');
  }
  REC.saving = false;
  recLabel();
}
$('reelSave').addEventListener('click', e => {
  e.stopPropagation();
  if (HL.reel && REC.on) {
    REC.want = true;
    recLabel();
    showFlash('SAVING WHEN THE REEL ENDS', 'trick');
  }
});
recBtn.addEventListener('click', () => {
  if (REC.blob) recSave();
  else hlPlay(true);
});
$('btnHighlights').addEventListener('click', () => hlPlay(false));
$('reelSkip').addEventListener('click', e => {
  e.stopPropagation();
  if (HL.reel) hlStop();
});
window.addEventListener(
  'keydown',
  e => {
    if (HL.reel && e.key === 'Escape') {
      e.stopImmediatePropagation();
      hlStop();
    }
  },
  true
);
SW.highlights = { frame: hlFrame, recShow: recShowBtn };
