/* Freestyle highlight reel ("a 30 second edit of your best parts of the performance as a drone style cinematic camera.
   If there's a great landing end with that, if there's a loop or great set of wing overs show that"; crashes are bloopers; it plays from a
   HIGHLIGHTS button on the result screen, never by itself; no music, only the game's own sounds).
   - Recorder: while a freestyle run is on, 20 samples a second of game time of what is DRAWN (glider position and attitude after the flare
     and launch flutter, the pilot's body pose, speed, proximity) go into one fixed Float32Array ring (the last 30 minutes, 2.6 MB, made
     once). It only reads the flight state, so the sim and the golden traces do not change.
   - Moments: award() (loops, rolls, wingovers: src/sim/tricks.js), fsEndSwoop (src/modes/freestyle.js), land() and the crash (CRASH.start,
     wrapped below: it keeps the random numbers the crash animation drew, so the blooper replays the same breakage) drop marks.
   - Picker (hlPick): marks -> clips (linked wingovers and back-to-back tricks merge), ranked by points x a weight per kind with a
     penalty for the same kind again, filled to ~30 s, played in the order they happened; a perfect or firm landing ends it, a crash
     ends it as a blooper. The launch opens it when there is room.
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
  HL_DT = 1 / HL_HZ,
  HL_N = 30 * 60 * HL_HZ,
  HL_F = 19; // values per sample (see hlRecord)
// A sample: 0 t, 1-3 glider position, 4-7 glider quaternion, 8-10 pilot body position, 11-13 pilot body rotation, 14 S.pose,
// 15 speed as felt (feelV), 16 proximity (S.prox), 17 flags (1 upright)
const HL = {
  buf: null,
  w: 0,
  clock: 0,
  lastT: -1,
  on: false,
  endT: null,
  marks: [],
  crash: null,
  launchT: null,
  reel: null,
  prev: null,
  blooper: false
};
const _hq = new THREE.Quaternion(),
  _hq2 = new THREE.Quaternion(),
  _hv = new THREE.Vector3();
function hlReset() {
  HL.on = !!SW.FEAT.highlights && freestyle();
  HL.flight = (HL.flight || 0) + 1;
  Object.assign(HL, { w: 0, clock: 0, lastT: -1, endT: null, marks: [], crash: null, launchT: null });
  if (HL.on && !HL.buf) HL.buf = new Float32Array(HL_N * HL_F);
}
// Each frame, after the flight pose and the flare pose (main-loop.js). reps: the sim speed (5x / 10x run that much game time a frame).
function hlRecord(dt, reps) {
  if (!HL.on || !HL.buf) return;
  if (state === 'launch') {
    if (HL.launchT == null) HL.launchT = HL.clock;
    HL.clock += dt;
  } else if (state === 'flying' || state === 'finished') HL.clock += dt * reps;
  else if (state === 'landed' && HL.endT != null && HL.clock - HL.endT < 6)
    HL.clock += dt; // the flare, touchdown and standing up
  else return;
  if (HL.clock - HL.lastT < HL_DT * 0.999) return;
  HL.lastT = HL.clock;
  const o = (HL.w % HL_N) * HL_F,
    B = HL.buf,
    p = glider.position,
    q = glider.quaternion;
  B[o] = HL.clock;
  B[o + 1] = p.x;
  B[o + 2] = p.y;
  B[o + 3] = p.z;
  B[o + 4] = q.x;
  B[o + 5] = q.y;
  B[o + 6] = q.z;
  B[o + 7] = q.w;
  B[o + 8] = body.position.x;
  B[o + 9] = body.position.y;
  B[o + 10] = body.position.z;
  B[o + 11] = body.rotation.x;
  B[o + 12] = body.rotation.y;
  B[o + 13] = body.rotation.z;
  B[o + 14] = S.pose;
  B[o + 15] = feelV();
  B[o + 16] = S.prox;
  B[o + 17] = S.upright ? 1 : 0;
  B[o + 18] = airCue(); // the wind sound's headwind cue (src/audio/audio.js)
  HL.w++;
}
// A moment worth showing. kind: loop, roll, wo, swoop, land, crash.
function hlMark(kind, name, pts, extra) {
  if (!HL.on) return;
  HL.marks.push(Object.assign({ kind, name, pts: pts || 0, t: HL.clock, x: S.pos.x, y: S.pos.y, z: S.pos.z }, extra || {}));
  if (kind === 'land') HL.endT = HL.clock;
}
/* ---------- reading the recording ---------- */
const hlLo = () => Math.max(0, HL.w - HL_N);
const hlT = i => HL.buf[(i % HL_N) * HL_F];
const hlT0 = () => (HL.w ? hlT(hlLo()) : 0),
  hlT1 = () => (HL.w ? hlT(HL.w - 1) : 0);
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
// Blend between the two samples around t. out: { p, q, bp, br (x, y, z), pose, v, prox, up }
function hlSample(t, out) {
  const i = hlIdx(t),
    j = Math.min(HL.w - 1, i + 1),
    B = HL.buf,
    a = (i % HL_N) * HL_F,
    b = (j % HL_N) * HL_F;
  const k = j > i ? clamp((t - B[a]) / Math.max(1e-4, B[b] - B[a]), 0, 1) : 0,
    L = n => B[a + n] + (B[b + n] - B[a + n]) * k;
  out.p.set(L(1), L(2), L(3));
  _hq.set(B[a + 4], B[a + 5], B[a + 6], B[a + 7]);
  _hq2.set(B[b + 4], B[b + 5], B[b + 6], B[b + 7]);
  out.q.copy(_hq).slerp(_hq2, k);
  out.bp.set(L(8), L(9), L(10));
  out.br.set(L(11), L(12), L(13));
  out.pose = L(14);
  out.v = L(15);
  out.prox = L(16);
  out.up = B[a + 17] > 0.5;
  out.air = L(18);
  return out;
}
function hlPos(t, out) {
  const i = hlIdx(t),
    j = Math.min(HL.w - 1, i + 1),
    B = HL.buf,
    a = (i % HL_N) * HL_F,
    b = (j % HL_N) * HL_F,
    k = j > i ? clamp((t - B[a]) / Math.max(1e-4, B[b] - B[a]), 0, 1) : 0;
  return out.set(B[a + 1] + (B[b + 1] - B[a + 1]) * k, B[a + 2] + (B[b + 2] - B[a + 2]) * k, B[a + 3] + (B[b + 3] - B[a + 3]) * k);
}
function hlHead(t, out) {
  // flat direction of travel around t (unit), or the glider's nose when it hardly moves
  hlPos(t + 0.4, out);
  hlPos(t - 0.4, _hv);
  out.sub(_hv);
  out.y = 0;
  if (out.lengthSq() < 0.04) {
    out.set(0, 0, -1).applyQuaternion(hlSample(t, HLS).q);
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
  air: 0,
  up: false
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
CRASH.start = function () {
  if (!HL.on || state === 'replay') return _crashStart();
  const snap = hlSnapS(),
    rnd = [],
    mr = Math.random;
  Math.random = () => {
    const v = mr();
    rnd.push(v);
    return v;
  };
  let r;
  try {
    r = _crashStart();
  } finally {
    Math.random = mr;
  }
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
  const mr = Math.random;
  Math.random = () => (i < c.rnd.length ? c.rnd[i++] : mr());
  try {
    _crashStart();
  } finally {
    Math.random = mr;
    hlPutS(keep);
  }
}

/* ---------- picking the moments ---------- */
const HL_W = { loop: 1.3, roll: 1.1, wo: 1.2, swoop: 1 };
const HL_SHOT = { loop: 'orbit', roll: 'lead', wo: 'track', swoop: 'flyby', land: 'dolly', crash: 'blooper', launch: 'reveal' };
const HL_LEN = 30,
  HL_SLOW = 0.8; // seconds of reel; about what a slow-motion moment adds
function hlWin(m) {
  // the stretch of flight a moment needs
  if (m.kind === 'loop') return [m.t - 4.5, m.t + 1.5];
  if (m.kind === 'roll') return [m.t - 3.5, m.t + 1.2];
  if (m.kind === 'wo') return [m.t - 4, m.t + 1.2];
  if (m.kind === 'swoop') {
    const s = m.t - 0.5 - m.dur;
    return [Math.max(s - 2, m.t + 0.5 - 7), m.t + 0.5];
  }
  return null;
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
function hlPick() {
  if (!HL.w || HL.w < 10) return null;
  const t0 = hlT0(),
    t1 = hlT1(),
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
  // The ending: a good landing, or the crash as a blooper.
  let end = null;
  const last = HL.marks[HL.marks.length - 1];
  if (HL.crash && last && last.kind === 'crash')
    end = { a: Math.max(t0, HL.crash.t - 5), b: HL.crash.t + (HL.crash.anim ? 4.5 : 1.5), kind: 'crash', items: [last] };
  else if (last && last.kind === 'land' && (last.name === 'perfect' || last.name === 'firm'))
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
  let budget = HL_LEN - (end ? end.b - end.a + HL_SLOW : 0);
  const pool = merged.filter(c => !c.gone && c.b - c.a >= 2.5);
  /* Pick by rank (the same kind again counts less) while each clip's shortest cut still fits, then share the time left out so the
       clips grow back toward their full length. Shortest cuts: a loop needs all of it; a wingover set 6 s, a swoop 4.5 s, a roll 4 s. */
  const picks = [],
    seen = {},
    MIN = { wo: 6, swoop: 4.5, roll: 4 },
    slowOf = c => (['loop', 'swoop'].includes(c.kind) ? HL_SLOW : 0);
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
    if (need + c.len + slowOf(c) > budget) continue;
    picks.push(c);
    seen[c.kind] = (seen[c.kind] || 0) + 1;
    need += c.len + slowOf(c);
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
  budget = spare;
  if (!picks.length && !end) return null;
  if (HL.launchT != null && budget >= 5) {
    // the launch opens the reel when there is room
    const a = Math.max(t0, HL.launchT),
      b = a + 5;
    if (!picks.some(c => c.a < b + 0.5)) picks.push({ a, b, kind: 'launch', items: [], score: 0 });
  }
  picks.sort((p, q) => p.a - q.a);
  if (end) picks.push(end);
  for (const c of picks) hlCaption(c);
  return picks;
}
function hlCaption(c) {
  const top = (c.items || []).filter(m => m.kind === c.kind).sort((p, q) => q.pts - p.pts)[0],
    pts = (c.items || []).reduce((s, m) => s + m.pts, 0);
  c.shot = HL_SHOT[c.kind] || 'track';
  if (c.kind === 'land') c.cap = `${c.items[0].name === 'perfect' ? 'PERFECT LANDING' : 'LANDED'}`;
  else if (c.kind === 'crash') c.cap = `BLOOPER · ${(typeof CAUSE !== 'undefined' && CAUSE[c.items[0].name]) || 'CRASHED'}`.toUpperCase();
  else if (c.kind === 'launch') c.cap = 'LAUNCH';
  else if (c.kind === 'wo') {
    const n = c.items.filter(m => m.kind === 'wo').length;
    c.cap = `${n > 1 ? `WINGOVER SET ×${n}` : 'WINGOVER'}  +${fmtN(pts)}`;
  } else c.cap = `${top ? top.name : c.kind.toUpperCase()}  +${fmtN(pts)}`;
  // slow motion: the top of a loop, the closest moment of a swoop, the flare
  c.slow = [];
  if (c.kind === 'loop') c.slow.push(hlFind(c.a, c.b, o => HL.buf[o + 2]));
  if (c.kind === 'swoop') c.slow.push(hlFind(c.a, c.b, o => -HL.buf[o + 16]));
  if (c.kind === 'land') c.slow.push(c.items[0].t - 0.5);
  if (c.kind === 'crash' && HL.crash) c.slow.push(HL.crash.t + 0.15);
}
const hlCan = () => !!(HL.on && HL.w > 10 && HL.marks.some(m => m.kind !== 'land' || m.name === 'perfect' || m.name === 'firm'));

/* ---------- the player ---------- */
const hlEl = { box: $('reel'), cap: $('reelCap'), fade: $('reelFade'), bar: $('reelBar') };
function hlPlay(save) {
  const clips = hlPick();
  if (!clips) {
    showFlash('NOTHING TO SHOW YET: TRICKS AND SWOOPS MAKE THE REEL', 'bad');
    return;
  }
  // Every first watch records itself, so SAVE REEL never has to play the reel again. Once this flight's video
  // exists, watching again just plays. save === true (SAVE REEL with no video yet): record and save at the end.
  if (REC.flight !== HL.flight) {
    REC.blob = null;
    REC.flight = HL.flight;
  }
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
    total: clips.reduce((s, c) => s + c.b - c.a + (c.slow.length ? HL_SLOW : 0), 0),
    shown: 0,
    rate: 1
  };
  recLabel();
  if (state !== 'replay') HL.prev = state;
  state = 'replay';
  HL.blooper = false;
  if (HL.crash) CRASH.reset();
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
  hlEl.cap.textContent = c.cap;
  hlEl.cap.classList.remove('on');
  void hlEl.cap.offsetWidth;
  hlEl.cap.classList.add('on');
}
function hlRate(R) {
  // slow motion near the clip's slow points
  const c = R.clips[R.i];
  let k = 0;
  for (const s of c.slow) k = Math.max(k, 1 - U.smooth(0.25, 1.1, Math.abs(R.tf - s)));
  return 1 - 0.55 * k;
}
// Main loop, in place of the flight pose (after updateFlarePose, before CRASH.step): move the reel on and pose the glider from it.
function hlReplayPose(dt) {
  const R = HL.reel;
  if (!R) return;
  R.rate = hlRate(R);
  const tPrev = R.tf;
  R.tf += dt * R.rate;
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
  hlSample(R.tf, HLS);
  glider.position.copy(HLS.p);
  glider.quaternion.copy(HLS.q);
  body.position.copy(HLS.bp);
  body.rotation.set(HLS.br.x, HLS.br.y, HLS.br.z);
  S.pose = HLS.pose;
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
function hlBeeps(c, t0, t1) {
  for (const m of c.items || []) {
    if (!(m.t > t0 && m.t <= t1)) continue;
    if (m.kind === 'swoop') {
      beep(m.launch ? 1175 : 880, 0.1, 0.14);
      setTimeout(() => beep(1568, 0.16, 0.14), 100);
    } else if (m.kind === 'land') {
      beep(660, 0.12, 0.12);
      setTimeout(() => beep(990, 0.18, 0.12), 120);
    } else if (m.kind !== 'crash') {
      beep(990, 0.1, 0.15);
      setTimeout(() => beep(1480, 0.16, 0.15), 100);
    }
  }
}
const hlCrashDt = dt => (state === 'replay' && HL.reel ? dt * HL.reel.rate : dt); // the blooper's slow motion
function hlStop(done) {
  recEnd(done === true);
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
/* ---------- SAVE REEL: record the reel to a video file (auto-record on first watch 2026-12-20) ----------
     The first watch of a flight's reel records it (SAVE REEL during playback saves when it ends; SAVE REEL after a finished watch saves
     at once; SAVE REEL with no video plays and records, then saves). While it plays a 2D canvas copies each rendered frame (scaled down, with the bars, caption, fade and
     progress line the DOM overlay would show) into MediaRecorder together with the game's sound (a MediaStreamDestination off the
     master gain). mp4 where the browser can, else webm. Saving: the artifact frame refuses downloads, so claude.use('downloads')
     (needs the capability declared on the artifact), else a plain download link (localhost, the PC dev server). */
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
const recMime = () => {
  if (!window.MediaRecorder) return '';
  for (const m of [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm'
  ]) {
    try {
      if (MediaRecorder.isTypeSupported(m)) return m;
    } catch (e) {
      /* next */
    }
  }
  return '';
};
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
function recShowBtn() {
  // beside HIGHLIGHTS on the result screen (menus.js showResult sets btnHighlights first)
  const ok = !$('btnHighlights').hidden && recOk();
  if (REC.flight !== HL.flight) {
    REC.blob = null;
    REC.flight = HL.flight;
  }
  recBtn.hidden = !ok;
  recLabel();
}
function recStart() {
  const mime = recMime(),
    src = SW.engine.renderer.domElement;
  if (!mime || REC.on) return false;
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
    REC.blob = null;
    REC.mime = mime;
    REC.flight = HL.flight;
    REC.rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: SW.PHONE ? 2500000 : 4500000, audioBitsPerSecond: 96000 });
    REC.rec.ondataavailable = e => {
      if (e.data && e.data.size) REC.chunks.push(e.data);
    };
    REC.rec.start(1000);
    REC.on = true;
    return true;
  } catch (e) {
    recClean();
    if (REC.want) showFlash('CANNOT RECORD HERE', 'bad');
    return false;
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
    c = R.clips[R.i],
    cx = REC.cx,
    W = REC.w,
    H = REC.h,
    bar = Math.round(H * 0.08);
  cx.drawImage(SW.engine.renderer.domElement, 0, 0, W, H);
  cx.fillStyle = '#000';
  cx.fillRect(0, 0, W, bar);
  cx.fillRect(0, H - bar, W, bar);
  if (c) {
    const ct = R.tf - c.a,
      a = ct < 0.4 ? ct / 0.4 : ct < 2.6 ? 1 : Math.max(0, (3.2 - ct) / 0.6);
    if (a > 0) {
      cx.globalAlpha = a;
      cx.fillStyle = '#fff';
      cx.font = `800 ${Math.round(Math.max(16, W * 0.03))}px system-ui, sans-serif`;
      cx.shadowColor = 'rgba(0,0,0,0.7)';
      cx.shadowBlur = 8;
      cx.textBaseline = 'alphabetic';
      cx.fillText(c.cap, W * 0.04, H - bar - 18);
      cx.shadowBlur = 0;
      cx.globalAlpha = 1;
    }
  }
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
    const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
    if (!dl && window.claude && window.claude.use) {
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
    showFlash(
      e && e.code === 'declined'
        ? 'SAVE CANCELLED'
        : e && e.code === 'host_unavailable'
          ? 'THIS APP CANNOT SAVE FILES: OPEN IT IN A BROWSER'
          : 'SAVE FAILED',
      'bad'
    );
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
SW.highlights = { REC, frame: hlFrame, recShow: recShowBtn, HL, pick: hlPick, play: hlPlay, stop: hlStop, can: hlCan, sample: hlSample };
