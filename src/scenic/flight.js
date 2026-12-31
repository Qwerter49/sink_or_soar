/* Scenic Route: the calm flight. The glider is the simulator's own, with its own weight and handling (sim/flight.js flies every step). This
   file only takes the frights out of it and adds what the mode needs:
     - soft hands: the bar's travel is cut short (cfg.hands), so no steep spiral, no stall, no dive. Hands off is the glider's best glide.
     - the line: with no hand on the bar the glider flies to the target that was picked, by itself, and comes down on a field by itself.
       A hand on the bar has the glider at once; let go, and it goes back to the line.
     - the circle: under a cloud the glider circles up by itself, slowly and on rails round the middle, while time runs faster. At the top
       it stays in the circle, level, for as long as the player looks around.
       Both are modes of sim/autopilot.js, like the simulator's own ride, and go before it.
     - the landing: low over the ground the pilot goes upright and flares by himself.
     - no crash: whatever the glider touches, it is set down there, softly (setDown(), from rules.js touch()).
     - where the glide reaches: reach() follows the best glide down to the ground ahead; lineTo() says what a glide to a place needs.
   Uses: scenic/core.js, scenic/air.js; sim/autopilot.js (at load); in a trip sim/flight-state.js (S), config/gliders.js (GL, polarSink,
     V_STALL), input/input-state.js (input), sim/wind.js (windHere), sim/flight.js (axes, _r, _u, _f, TURN), dev/dev-tools.js (placeFlying),
     app/run-state.js (state, landed, resetPilot), world/engine-world.js (E), util/util.js, THREE.
   Used by: scenic/rules.js, scenic/view.js, scenic/hud.js. */
'use strict';
(() => {
  const N = SW.scenic,
    { cfg } = N,
    { smooth, lerp } = SW.util;
  const RIDE = cfg.ride,
    TURN_MOST = 42 * DEG, // rad/s of real time: the fastest the glider goes round in a circle, about 9 s a circle, however fast time runs
    EASE = 2; // 1/s of real time: how quickly bank, nose and radius come to those of the circle
  const heading = () => Math.atan2(S.vdir.x, -S.vdir.z); // rad, + to the right
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

  /* ---------- What the glider in hand flies ---------- */
  // Hands off: { rest: the bar's pull there, ld: m forward for each m down, v: its speed, m/s }. Measured (cfg.gliders), or from the glider's
  // trim where nobody has measured it.
  const best = { key: '', ld: 6, v: 10, rest: 0 };
  function bestGlide() {
    if (best.key === GL.key) return best;
    const got = cfg.gliders[GL.key];
    if (got) return Object.assign(best, { key: GL.key }, got);
    return Object.assign(best, { key: GL.key, rest: 0, v: GL.vTrim, ld: (GL.vTrim / polarSink(GL.vTrim)) * 0.9 });
  }

  /* ---------- Soft hands, and the line ---------- */
  /* Before each flight step of a glide (the `glide` mode below). `input` holds the bar as the player has it: sim/autopilot.js keeps the
     player's bar apart from what a mode makes of it, and puts it back before the controls are read again.
     The bar's travel is the mode's own (cfg.hands): hands off is the best glide; a push out goes to the slowest sink and no further; a pull
     in is the way down. bar: what is asked of the bar, by the player or by the line, -1 pushed out .. 1 pulled in. h: game s in the step. */
  let bar = 0,
    idle = 99, // s of real time since a hand was on the bar
    following = false,
    round = 1; // which way it circles down over a field, 1 right
  function hands(h) {
    const H = cfg.hands,
      leg = N.leg;
    idle = Math.abs(input.roll) > H.felt || Math.abs(input.pitch) > H.felt ? 0 : idle + h / gamePace;
    following = !!(leg && leg.target) && idle >= H.idle;
    let roll = input.roll;
    bar = clamp(input.pitch, -1, 1);
    if (following) roll = follow(leg.target);
    const rest = S.upright ? 0 : bestGlide().rest;
    input.roll = clamp(roll, -H.roll, H.roll);
    input.pitch = bar < 0 ? lerp(rest, -H.push, -bar) : lerp(rest, H.pull, bar);
    if (S.v < V_STALL * 1.14) input.pitch = Math.max(input.pitch, 0.12); // (slow already: no further)
    landing();
  }
  // The line to the target t: returns the roll that holds it, and sets the bar for the way down to a field.
  function follow(t) {
    const F = cfg.follow,
      // off the line, rad: by the way the glider goes over the ground, so that a wind from the side does not bend the line
      over = Math.hypot(S.vel.x, S.vel.z) > 3 ? Math.atan2(S.vel.x, -S.vel.z) : heading(),
      off = wrap(Math.atan2(t.x - S.pos.x, -(t.z - S.pos.z)) - over);
    bar = 0;
    if (t.kind !== 'field') return clamp(off * F.gain, -1, 1);
    const d = Math.hypot(t.x - S.pos.x, t.z - S.pos.z),
      spare = spareTo(t.x, t.y, t.z, 0);
    if (d < F.circle && S.agl > F.high) return round; // still too high over the field: a circle down
    round = off >= 0 ? 1 : -1;
    if (Math.abs(off) < 0.6 && S.agl > 40 && !S.upright) bar = clamp((spare - Math.max(F.keep, d * F.far)) / F.full, 0, 1);
    return clamp(off * F.gain, -1, 1);
  }
  // Low over the ground: upright by itself, and a flare where the player has not made one.
  function landing() {
    const L = cfg.land;
    if (!S.upright && S.airT > 8 && S.agl < L.upright && S.vel.y < 0.5) S.upright = true;
    if (S.upright && S.agl > L.upright * 1.6) S.upright = false; // (climbed away again)
    if (S.upright && S.agl < L.flare) input.pitch = -1;
    else if (S.upright) input.pitch = Math.max(input.pitch, -0.2); // (no flare high up: it would balloon)
  }

  /* ---------- The circle under a cloud ---------- */
  const ring = { x: 0, z: 0, ex: 0, ez: 0, vx: 0, vz: 0, r: 0, psi: 0, bank: 0, nose: 0 };
  const part = new THREE.Quaternion();
  let asked = null, // the thermal a circle was asked for (rules.js)
    askedHold = null, // the height to stay at from the start, m above sea level, or null: climb
    thermal = null, // the one being circled in
    dir = 1, // the turn, 1 right
    hold = null, // m above sea level: the height the circle stays at, once it is at the top or the player has said that it is enough
    leaving = false;
  const bankNow = () => Math.atan2(-_r.y, _u.y);
  const turnAt = bank => Math.max(0.05, (G * Math.abs(Math.sin(bank)) * TURN) / Math.max(S.v, 7)); // rad/s of the game
  function ringStart() {
    axes();
    const bank = bankNow(),
      psi = heading(),
      side = S.vdir.x * (thermal.z - S.pos.z) - S.vdir.z * (thermal.x - S.pos.x); // + : the middle is to the right
    dir = Math.sign(Math.abs(bank) > 6 * DEG ? bank : side) || 1;
    const r = Math.min(60, Math.max(S.v, 7) / turnAt(bank || 0.2));
    Object.assign(ring, { r, psi, bank, vx: 0, vz: 0, nose: Math.asin(clamp(_f.y, -1, 1)) });
    // the middle of the circle lies to the side that the glider turns to; what is left to the thermal's middle goes to nothing in settle()
    ring.x = S.pos.x + dir * Math.cos(psi) * r;
    ring.z = S.pos.z + dir * Math.sin(psi) * r;
    ring.ex = ring.x - thermal.x;
    ring.ez = ring.z - thermal.z;
  }
  const circle = {
    lesson: true, // (what sim/autopilot.js gives a lesson's helper: no button on the screen, and a tap does not end it)
    holdsBar: true,
    exact: true,
    soft: [1.4, 2.2],
    // Each picture while nothing flies the glider: a circle that was asked for starts.
    start() {
      if (!N.active || !asked || !['fly', 'plan', 'flyover'].includes(N.phase)) return 0;
      thermal = asked;
      hold = askedHold;
      asked = askedHold = null;
      leaving = false;
      if (hold === null && S.pos.y > thermal.top - 6) hold = S.pos.y; // (came in above the top: it stays as high as it is)
      ringStart();
      N.rules.climbBegan(thermal, hold !== null);
      return RIDE.pace;
    },
    // The sim speed it wants: all of it on the way up and less over the last stretch; 1 while it waits at the top; 0 ends it.
    frame() {
      if (leaving) return 0;
      if (hold !== null) return 1;
      const left = thermal.top - S.pos.y;
      if (left < 5) {
        hold = thermal.top;
        N.rules.topped(thermal);
        return 1;
      }
      return Math.max(1, left / Math.max(1, S.vel.y) / gamePace / 1.6);
    },
    // Before each flight step: the circle's bank, at the speed of the slowest sink.
    steer() {
      S.v = Math.max(S.v, V_STALL * 1.12);
      axes();
      const want = RIDE.bank * dir;
      input.roll = clamp((want + (want - bankNow()) * 1.5) / GL.bankMax, -1, 1);
      input.pitch = clamp(-0.08 + (V_STALL * 1.28 - S.v) * 0.2, -0.08, 0.4);
    },
    /* The rails. After the steps of each picture the glider is put on a ring whose middle moves over to the thermal's and stays there. It goes
       round no faster than TURN_MOST of real time, however fast time runs, so the climb looks as calm as it is. All of it starts from where the
       glider is, and it is the glider's real place and heading, so nothing jumps at either end. dt: s of real time. */
    settle(dt) {
      axes();
      const w = 3 / RIDE.over; // 1/s: critically damped, most of the way in RIDE.over s
      ring.vx -= w * (w * ring.ex + 2 * ring.vx) * dt;
      ring.vz -= w * (w * ring.ez + 2 * ring.vz) * dt;
      ring.ex += ring.vx * dt;
      ring.ez += ring.vz * dt;
      ring.x = thermal.x + ring.ex;
      ring.z = thermal.z + ring.ez;
      const ease = 1 - Math.exp(-EASE * dt);
      ring.r += (RIDE.ring - ring.r) * ease;
      ring.bank += (dir * RIDE.bank - ring.bank) * ease;
      ring.nose += (Math.asin(clamp(_f.y, -1, 1)) - ring.nose) * ease;
      ring.psi += dir * Math.min(TURN_MOST, turnAt(ring.bank) * gamePace * SW.autopilot.pace()) * dt;
      if (hold !== null) {
        // waiting at the top: level, at the height it has
        S.pos.y += (hold - S.pos.y) * ease;
        S.vdir.y *= 1 - ease;
      }
      const { psi, r } = ring,
        up = clamp(S.vdir.y, -0.9, 0.9),
        flat = Math.sqrt(1 - up * up);
      S.pos.x = ring.x - dir * Math.cos(psi) * r;
      S.pos.z = ring.z - dir * Math.sin(psi) * r;
      S.vdir.set(Math.sin(psi) * flat, up, -Math.cos(psi) * flat);
      S.q.setFromAxisAngle(AY, -psi).multiply(part.setFromAxisAngle(AX, ring.nose)).multiply(part.setFromAxisAngle(AZ, -ring.bank));
      axes();
    },
    over() {
      const was = thermal;
      thermal = null;
      hold = null;
      idle = 99; // (it goes straight to the line)
      if (N.active) N.rules.climbEnded(was);
    },
    text: () => ''
  };
  /* The glide: on for the whole of it, from the circle to the touchdown, so that the player's bar and what the mode makes of it stay apart
     (hands() above). It follows the line or the player's hands, at the game's own speed. */
  const glide = {
    lesson: true, // (as above; a lesson's helper also goes on while the pilot is upright, as this must on the way in to a field)
    exact: true,
    yields: true, // the circle takes over when it is asked for
    start: () => (N.active && N.phase === 'fly' && state === 'flying' ? 1 : 0),
    frame: () => (N.active && N.phase === 'fly' ? 1 : 0),
    steer: hands,
    text: () => ''
  };
  SW.autopilot.modes.unshift(circle, glide); // (before the simulator's own helpers: in this mode they have nothing to do)
  // A tap on the screen or Space would end any ride of the simulator's autopilot (input/devices.js). In this mode a tap is the mode's own.
  const tapBefore = SW.autopilot.tapped;
  SW.autopilot.tapped = () => (N.active ? N.tapped() : tapBefore());

  /* ---------- Where the glide reaches ---------- */
  const _w = { x: 0, z: 0, speed: 0 };
  // m forward for each m down along the level direction (dx, dz), with the wind at the glider's height counted in.
  function glideAlong(dx, dz) {
    const { ld, v } = bestGlide();
    windHere(S.pos, _w, true);
    return (ld * Math.max(2, v + _w.x * dx + _w.z * dz)) / v;
  }
  /* Where the glide ends, flown from here along the heading at best glide: out = { x, y, z, d (m from here), far (true: it never came down
     within MOST m) }. The ground is looked at every STEP m. */
  const STEP = 30,
    MOST = 9000;
  function reach(out) {
    const h = Math.hypot(S.vdir.x, S.vdir.z) || 1,
      dx = S.vdir.x / h,
      dz = S.vdir.z / h,
      slope = 1 / glideAlong(dx, dz);
    let d = 0,
      y = S.pos.y - 2;
    for (; d < MOST; d += STEP) {
      y = S.pos.y - 2 - d * slope;
      if (y < E.groundAt(S.pos.x + dx * d, S.pos.z + dz * d)) break;
    }
    out.d = d;
    out.x = S.pos.x + dx * d;
    out.z = S.pos.z + dz * d;
    out.y = E.groundAt(out.x, out.z);
    out.far = d >= MOST;
    return out;
  }
  // m of height to spare over what the straight glide to (x, z), ground height y, needs. Above 0: it reaches. spare: the share kept back.
  function spareTo(x, y, z, spare = 0.08) {
    const d = Math.hypot(x - S.pos.x, z - S.pos.z) || 1;
    return S.pos.y - 2 - y - (d / glideAlong((x - S.pos.x) / d, (z - S.pos.z) / d)) * (1 + spare);
  }
  /* What the straight glide from here to the target t ({ kind, x, z }) comes to, with cfg.plan.spare of the height it needs kept back:
     out = { d: m, at: m above sea level on arrival, over: m over the ground there, clear: the least m over the ground on the way,
     ok: it gets there with enough in hand (cfg.plan) }. */
  const WAY = 60; // m between the looks at the ground on the way
  function lineTo(t, out = {}) {
    const P = cfg.plan,
      d = Math.hypot(t.x - S.pos.x, t.z - S.pos.z) || 1,
      dx = (t.x - S.pos.x) / d,
      dz = (t.z - S.pos.z) / d,
      slope = (1 + P.spare) / glideAlong(dx, dz),
      end = t.kind === 'field' ? d - 250 : d; // (a field is come down on: the last stretch is low by nature)
    let clear = 1e9;
    for (let s = WAY; s < end; s += WAY) clear = Math.min(clear, S.pos.y - s * slope - E.groundAt(S.pos.x + dx * s, S.pos.z + dz * s));
    out.d = d;
    out.at = S.pos.y - d * slope;
    out.over = out.at - E.groundAt(t.x, t.z);
    out.clear = clear;
    out.ok = out.over >= (t.kind === 'field' ? P.field : P.cloud) && clear >= P.clear;
    return out;
  }

  /* ---------- Starts and stops ---------- */
  const _h = new THREE.Vector3();
  // In the air on the circle at the top of thermal t. The circle itself is asked for with askCircle(t, t.top).
  function placeAtTop(t) {
    if (SW.autopilot.on()) SW.autopilot.stop();
    resetPilot();
    landed = false;
    placeFlying(_h.set(0, 0, -1), t.x - RIDE.ring, t.top, t.z);
    S.upright = false;
    asked = askedHold = null;
    idle = 99;
  }
  /* Whatever the glider touched: it is set down there, softly. Returns the place and what it was: { x, y, z, kind: 'ground' | 'tree' | ...,
     soft: 0..1 how gentle the touchdown was, slope }. */
  function setDown(kind) {
    const g = E.groundAt(S.pos.x, S.pos.z),
      yaw = Math.atan2(-S.vdir.x, -S.vdir.z),
      hl = Math.hypot(S.vdir.x, S.vdir.z) || 1,
      slope = (Math.abs(E.groundAt(S.pos.x + 4, S.pos.z) - g) + Math.abs(E.groundAt(S.pos.x, S.pos.z + 4) - g)) / 4,
      soft = smooth(V_STALL * 1.5, V_STALL * 0.8, S.v) * smooth(-4.5, -1.5, S.vel.y) * (S.upright ? 1 : 0.4);
    if (SW.autopilot.on()) SW.autopilot.stop();
    state = 'landed';
    landed = true;
    S.upright = true;
    S.landKind = soft > 0.5 ? 'perfect' : 'firm';
    S.landAnim = { kind: S.landKind, t: 0, v: 0, dx: S.vdir.x / hl, dz: S.vdir.z / hl };
    S.pos.y = Math.max(S.pos.y, g + 2.7);
    if (kind === 'ground') S.pos.y = g + 2.7;
    S.v = 0;
    S.climb = S.vario = 0;
    S.q.setFromEuler(new THREE.Euler(8 * DEG, yaw, 0, 'YXZ'));
    return { x: S.pos.x, y: g, z: S.pos.z, kind, soft, slope };
  }

  N.flight = {
    ring,
    bar: () => (N.phase === 'fly' && state === 'flying' ? bar : 0),
    following: () => N.phase === 'fly' && following,
    circling: () => SW.autopilot.is(circle),
    waiting: () => SW.autopilot.is(circle) && hold !== null,
    // Circle in thermal t. at: the height to stay at from the start (m above sea level); left out: climb to the top.
    askCircle(t, at = null) {
      asked = t;
      askedHold = at;
    },
    // High enough: the circle stays at the height it has.
    enough() {
      if (SW.autopilot.is(circle) && hold === null) hold = S.pos.y;
    },
    // Out of the circle and on to the line.
    leaveCircle() {
      leaving = true;
    },
    bestGlide,
    reach,
    spareTo,
    lineTo,
    placeAtTop,
    setDown
  };
})();
