/* AEROTOW FROM THE FIELD: the glider starts on a cart in Lookout's landing field, on 60 m of rope behind the Dragonfly, and is towed up to
   2,500 ft over the field. (The older start in the air, 2000 ft over launch, is `TOW` in src/dev/dev-tools.js; it stays until this replaces it.)

   What happens, in order (A.phase):
     'wait'  on the cart, the tug standing. A tap, or WAIT_S, and the tug goes.
     'roll'  the tug pulls the cart down the field. Hold the wings level and leave the bar alone: the glider flies off the cart by itself at
             POP_K x its stall speed. Pushed out it comes off too slow (below EARLY_K: it drops back, a crash); a wing tip on the ground is one too.
     'tow'   flying on the rope. The glider's place is counted from where it should be: the tug's track, GAP m behind it, with the tug on the
             horizon. x: m to the right of that, y: m above it. The bar moves it: weight to a side banks the wing and it goes that way, pulled in it
             sinks, pushed out it climbs; the air pushes it about too. The rope pulls it back toward the middle, but past LOCK_FROM m to a side the
             rope rolls the wing further away (a lockout). Weight held against that in time still gets the
             glider back (SAVE). Too far out to a side or too high or low, and the tug pilot lets go of the rope.
             The rope keeps the wing level and takes the glider round the tug's turn (KEEP, TURN), so the work is mostly height, with the bar.
             Once out of the field the sim speed goes to OUT.speed by itself. It drops to 1x while there is a warning (drifting, too high, too low),
             comes back once you have held your place for OUT.calm s, and is 1x again at the release. A speed that you pick stays (pace()).
             Only the RELEASE button (Space, A on a controller) lets go: a tap on the picture never does.
     'free'  released: the flight model has the glider again (src/sim/flight.js), from where and how it was. The tug turns away left and goes down.

   The tug: rolls to V_TOW through the air, climbs CLIMB m/s without a pause, straight down the field to TURN_AGL, then a wide circle to the left around
   a point between the field and the mountain (circle()). Where it meets lift (WAVE_LIFT) its pilot waves. At TOP m over the field (or the height bought)
   the tug rocks its wings and its pilot waves: release now. STAY_S real seconds later the tug pilot lets go.

     SW.aerotow.on()         is the glider on the cart or on the rope? main-loop.js then calls step() in place of the flight model
     SW.aerotow.picked()     is this start chosen in the menu? (menus.js: LAUNCH on the Glider and wind page; scoreboard-ui.js starts it)
     SW.aerotow.start()      puts everything in the field, from the end that the wind comes over (after beginCountdown has made a fresh run)
     SW.aerotow.step(dt)     one step of the game
     SW.aerotow.dropPicked() DEV switch: is free flight set to begin released over the Jungfrau? SW.aerotow.drop() does it
     SW.aerotow.tapped()     a tap on the cart, Space or A: true when it was used up (launch.js launchTap)
     SW.aerotow.pictureTap() true on a rope (also the old start's, src/dev/dev-tools.js), where a tap on the picture does nothing (input/devices.js)
     SW.aerotow.draw(dt)     the plane, the cart and the rope, once a picture (main-loop.js)
     SW.aerotow.state        A: phase, x, y, bank, why (the words of the release), for the tests and the pictures; SW.aerotow.tug: T

   To change: every number is in the constants below, with its unit.
   Uses: audio/tug-sound.js, render/tow-plane.js, render/tow-cart.js, render/own-body.js (closeUp), render/glider-model.js (glider, rig, CORNERS, PILOT_HELMET, poseAtOnce), render/wing-shape.js (SW.wing.keelEnd), sim/wind.js,
     sim/flight.js (setAttitude, axes), sim/collision.js (measureProx), sim/scoring.js (crash), sim/free-score.js (ffReset), dev/dev-tools.js
     (steadyFlight), ui/hud.js (showFlash), app/shared.js (V3, clamp, lerp, DEG, G, store), util/util.js (U.smooth), world/worlds/jungfrau.js (SW.jungfrau.PLACES, its sites' feature), modes/full-day.js, modes/career.js,
     the globals S, E, GL, input, state, mode, worldKey.
   Used by: app/main-loop.js, sim/launch.js, ui/menus.js, ui/scoreboard-ui.js, testdrive/entries.js. */
(function () {
  'use strict';
  const FT = 0.3048;
  // The rope and the tug
  const ROPE = 60, // m
    UP = 2.4, // m: the glider's hang point over the tug's wheels when it is where it should be (the tug on the horizon)
    V_TOW_MIN = 13.4, // m/s through the air (30 mph), more for a glider that stalls faster: TOW_K x its stall speed
    TOW_K = 1.45,
    ACCEL = 1.3, // m/s2 on the ground
    CLIMB = 900 * (FT / 60), // m/s: 900 ft a minute
    TOP = 2500 * FT, // m over the field: the tug pilot lets go
    TURN_AGL = 60, // m over the field: from here the tug steers for its circle
    CIRCLE_R = 330, // m
    TURN_MOST = 0.055, // rad/s: the tug's steepest turn (a wide, slow one)
    WAVE_LIFT = 1.3, // m/s of rising air at the tug: its pilot waves
    WAVE_S = 2.5, // s of waving
    WAVE_AGAIN = 25, // s before the next
    WAVE_AGL = 120, // m over the field: no waving below
    STAY_S = 10, // real s on the rope after the signal to release, then the tug pilot lets go
    NAG_S = 3.5, // real s between the words on the screen after that signal
    ROCK = { bank: 0.35, rate: 3.6 }; // the tug's wings rocking for that signal: rad to each side, rad/s
  // On the cart
  const WAIT_S = 4,
    NOSE_UP = 9 * DEG, // how the glider sits on the cart
    POP_K = 1.22, // it flies off at this x its stall speed with the bar left alone...
    POP_BAR = 0.55, // ...pushed out fully that much sooner, pulled in fully that much later
    EARLY_K = 1.06, // off the cart below this x the stall speed: it drops back
    CART_ROLL = 0.5, // rad/s of bank for a full weight shift at flying speed, on the cart
    TIP_WARN = 9 * DEG,
    TIP_DOWN = 24 * DEG, // a wing tip is on the ground
    CART_BRAKE = 2.2; // m/s2: the empty cart rolls out
  // On the rope
  const ROLL = 0.75, // rad/s of bank for a full weight shift
    BANK_MOST = 50 * DEG,
    PULL = 0.075, // 1/s2: the rope's pull back to the middle, per m to the side...
    DAMP = 0.3, // ...and what slows the swing, 1/s
    LOCK_FROM = 13, // m to a side: from here the rope rolls the wing further out...
    LOCK_FULL = 26, // ...and here with LOCK_ROLL rad/s, more than the pilot has (but see SAVE)
    LOCK_ROLL = 1.0,
    SIDE_OUT = 30, // m to a side: the tug pilot lets go
    /* Getting back. Weight held against the drift counts for more than its roll alone, all of it from `full` of the bar on: rolled against a bank it
       also takes that bank off (`level`, 1/s), and held toward the tug it takes `hold` of the lockout's roll away and makes the rope's pull to the middle
       `pull` times as strong. So a prompt, full correction saves the tow from far out, and nothing changes for a pilot who does nothing. */
    SAVE = { full: 0.4, level: 2.2, hold: 0.75, pull: 1.6 },
    HIGH_OUT = 11, // m too high: it lifts the tug's tail
    LOW_OUT = 9, // m too low
    WARN_K = 0.55, // of those: a warning
    DRIFT = { out: 9, ahead: 1.2 }, // the first warning to a side: where the glider will be in `ahead` s is `out` m off
    RISE = 3.2, // m/s up or down for the bar fully out or in
    RISE_S = 0.7, // s to get there
    /* The tug's turn. A glider behind a turning tug has to turn too: the bank that takes is the tug's own. The rope does that work for a glider that
       sits `in` m to the inside of the turn, as long as the turn asks for no more than `easy` of bank; from `out` m (less than 0: on the outside) the
       glider has to bank for all of it, and `far` m to the outside it is swung wide and needs `wide` as much again. */
    TURN = { easy: 6 * DEG, in: -4, out: -14, far: 24, wide: 1 },
    /* The rope keeps the wings as the tug's: a bank of its own goes back to the tug's bank by `level` 1/s with the bar let go, and less the more weight
       is held to a side (`bar`: what is left at full weight). It wears off from `from` to `to` m to a side, where the rope starts to roll the wing out.
       So roll is a small part of the work: staying behind the tug is mostly height, with the bar out and in. */
    KEEP = { level: 0.65, bar: 0.35, from: 12, to: 24 },
    /* The inside of the tug's turn is the safe side. The rope goes slack-ward there and swings the glider back out: its pull to the middle grows to
       `pull` times by `deep` m inside, it takes off the bank that goes further into the turn than the tug's own (`level`, 1/s), and it does not roll
       the wing into a lockout there. So a pilot who over-rolls into the turn is held, and has to work at it to be let go. */
    INSIDE = { deep: 8, pull: 6, level: 5 },
    /* How the glider points: `trim` up from level, `bar` more or less with the bar fully out or in, and `path` of the way it climbs. The tug is on the
       horizon, so a nose as high as the climb is steep would dip the base tube's front down through the tow line. */
    NOSE = { trim: 4 * DEG, bar: 6 * DEG, path: 0.3 },
    HOLD_UP = 0.06, // 1/s: the rope's pull back to the tug's height
    CAM_UP = -0.4, // m: the chase camera's height on tow, from where it is in free flight. Lower shows better where you are behind the tug; too low and the wing hides it
    FLOOR = 1.9, // m over the ground: the hang point's lowest while on the rope (the pilot's body skims)
    OUT = { speed: 2, past: 30, over: 30, calm: 3 }, // out of the field: past m beyond its ends from its middle, and over m up
    GUST = { roll: 0.08, s: 2.5, lift: 1.1, liftS: 6.5 }; // the air: rad/s of roll that comes and goes over about s seconds, m/s up and down over liftS

  const A = {
      phase: 'off',
      t: 0,
      x: 0,
      vx: 0,
      y: 0,
      vy: 0,
      bank: 0,
      gRoll: 0,
      gLift: 0,
      warnT: 0,
      wave: 0,
      waveT: 0,
      sinceWave: 99,
      top: false, // the signal to release has been given...
      held: 0, // ...this many real s ago
      nagT: 0,
      end: null,
      dropped: false // (released without a tow: no cart to show)
    },
    T = { pos: new V3(), h: new V3(0, 0, -1), v: 0, vy: 0, air: false, turn: 0, s: 0, after: 0, lz: 0 }, // the tug
    CART = { pos: new V3(), yaw: 0, v: 0, pitch: 0, seat: null }, // the cart; seat: how the glider sits on it
    trail = []; // the tug's track: { x, z, hx, hz, s (m along it) }, oldest first
  let vTow = V_TOW_MIN,
    plane = null,
    cart = null,
    rope = null, // the tow line: { lines, cords, ring } (makeLine)
    field = null; // { n, s (the two ends), mid, half (m from mid to an end), toHill: where the circle's middle lies }
  const _w = {},
    _p = new V3(),
    _q = new V3(),
    _e = new THREE.Euler();

  const feat = () => !!(window.SW_FEATURES && window.SW_FEATURES.aerotow);
  const hasField = () => !!(E.world && (E.world.towField || (E.world.places && E.world.places.gazebos)));
  // A site with no launch on foot: every flight there starts on the cart (world.towOnly: worlds/florida.js)
  const towSite = () => !!(SW.worlds[worldKey] && SW.worlds[worldKey].towOnly);
  const picked = () =>
    towSite() ||
    (feat() &&
      (mode === 'free' || mode === 'trick') &&
      worldKey === 'lookout' &&
      store.get('launchKind') === 'field' &&
      !SW.fullDay.picked() &&
      !SW.career.on());
  const on = () => A.phase === 'wait' || A.phase === 'roll' || A.phase === 'tow';
  const pushOut = () => clamp(-input.pitch, -1, 1); // the bar: 1 pushed out fully, -1 pulled in fully (input.pitch counts a pull in as +)
  const noise = (now, sd, dt, s = GUST.s) =>
    now + (-now / s) * dt + sd * Math.sqrt((2 * dt) / s) * (Math.random() + Math.random() + Math.random() - 1.5) * 2;

  /* ---------- The start ---------- */
  // How the glider sits on the cart: its base tube in the cradles and its keel on the fork, NOSE_UP. up, back: the hang point from the cart's origin (m)
  function seatOn(cartMesh) {
    const k = glider.scale,
      base = { y: (CORNERS.BL.y - 0.03) * k.y, z: CORNERS.BL.z * k.z },
      keel = { y: -0.075 * k.y, z: SW.wing.keelEnd(GL.key) * k.z },
      slope = Math.atan2(keel.y - base.y, keel.z - base.z) - NOSE_UP, // of the line from the base tube to the keel's end, as it sits
      { cradleY, keel: fork, setKeel } = cartMesh.userData;
    setKeel(cradleY + Math.tan(slope) * fork.z);
    return {
      up: cradleY - (base.y * Math.cos(NOSE_UP) - base.z * Math.sin(NOSE_UP)),
      back: -(base.y * Math.sin(NOSE_UP) + base.z * Math.cos(NOSE_UP))
    };
  }
  function build() {
    plane = SW.towPlane.make();
    cart = SW.towCart.make();
    scene.add(plane, cart);
  }
  // The field's two ends (its pavilions) and where the tug circles: a third of the way from the field to the launch, CIRCLE_R at the least from the field
  function findField() {
    const [n, s] = E.world.places.gazebos,
      st = E.world.start,
      mid = new V3((n.x + s.x) / 2, 0, (n.z + s.z) / 2),
      to = new V3(st.x - mid.x, 0, st.z - mid.z),
      far = to.length();
    field = {
      n,
      s,
      mid,
      half: Math.hypot(s.x - n.x, s.z - n.z) / 2,
      hill: mid.clone().addScaledVector(to.normalize(), Math.min(far * 0.4, CIRCLE_R + 250))
    };
  }
  /* The same for a site with runways of its own (world.towField.ways: each [where the tug starts, the runway's other end], { x, z }): the one that
     points best into the wind W (in calm air the way the world's start looks), and a circle that the tug goes straight into from the end of its climb-out. */
  function findStrip(W) {
    const { dx, dz } = E.world.start;
    let best = null;
    for (const [a, b] of E.world.towField.ways) {
      const h = new V3(b.x - a.x, 0, b.z - a.z).normalize(),
        into = W.speed > 0.3 ? -(W.x * h.x + W.z * h.z) / W.speed : dx * h.x + dz * h.z;
      if (!best || into > best.into + 0.02) best = { a, b, h, into };
    }
    const { a, b, h } = best,
      mid = new V3((a.x + b.x) / 2, 0, (a.z + b.z) / 2);
    field = {
      mid,
      half: Math.hypot(b.x - a.x, b.z - a.z) / 2,
      hill: new V3(b.x + h.x * 250 + h.z * CIRCLE_R, 0, b.z + h.z * 250 - h.x * CIRCLE_R)
    }; // (to the left of the way it flies)
    return best;
  }
  // end: where the tug pilot lets go, { ft, from: 'launch' } or { ft, from: 'field' }; nothing: TOP over the field
  function start(end) {
    if (!hasField()) return false;
    S.launchG = E.gridH(E.world.start.x, E.world.start.z);
    if (!plane) build();
    let from, h;
    if (E.world.towField) {
      const { x, z } = E.world.start;
      ({ a: from, h } = findStrip(SW.wind.mean(E.groundAt(x, z) + 10, {})));
    } else {
      findField();
      // into the wind: from the end that the wind blows toward. In calm air from the north end.
      const { n, s } = field,
        W = SW.wind.mean(E.groundAt(field.mid.x, field.mid.z) + 10, {}),
        south = new V3(s.x - n.x, 0, s.z - n.z).normalize(),
        fromNorth = !(W.speed > 0.3) || W.x * south.x + W.z * south.z <= 0;
      from = fromNorth ? n : s;
      h = fromNorth ? south : south.clone().negate();
    }
    vTow = Math.max(V_TOW_MIN, TOW_K * GL.vStall);
    Object.assign(A, {
      phase: 'wait',
      t: 0,
      x: 0,
      vx: 0,
      y: 0,
      vy: 0,
      bank: 0,
      gRoll: 0,
      gLift: 0,
      warnT: 0,
      wave: 0,
      waveT: 0,
      sinceWave: 99,
      top: false,
      held: 0,
      nagT: 0,
      end: end || null,
      dropped: false,
      pace: 0, // the sim speed the tow has set: 0 none yet, -1 the player has picked one
      calmT: 0
    });
    // the cart 30 m out from the pavilion, the tug a rope's length further
    CART.pos.set(from.x + h.x * 30, 0, from.z + h.z * 30);
    CART.pos.y = E.groundAt(CART.pos.x, CART.pos.z);
    CART.yaw = Math.atan2(-h.x, -h.z);
    CART.v = 0;
    CART.seat = seatOn(cart);
    const gap = Math.sqrt(ROPE * ROPE - UP * UP);
    T.h.copy(h);
    T.pos.copy(CART.pos).addScaledVector(h, gap + CART.seat.back);
    T.pos.y = E.groundAt(T.pos.x, T.pos.z);
    Object.assign(T, { v: 0, vy: 0, air: false, turn: 0, s: 0, after: 0, lz: T.pos.y });
    trail.length = 0;
    for (let d = gap + CART.seat.back + 4; d >= 0; d -= 2)
      trail.push({ x: T.pos.x - h.x * d, z: T.pos.z - h.z * d, hx: h.x, hz: h.z, s: -d });
    S.heading.copy(h);
    S.vdir.copy(h);
    S.v = S.prevV = S.gs = 0;
    S.vel.set(0, 0, 0);
    S.airT = 0;
    steadyFlight();
    S.upright = false;
    poseAtOnce(); // (prone in the harness from the start)
    state = 'flying';
    onCart();
    snapCamera();
    showFlash('ON THE CART · TAP WHEN READY', 'trick');
    return true;
  }

  /* ---------- The tug ---------- */
  // The heading (unit, level) that takes the tug onto its circle to the left around c: along the circle, leaning in or out to get onto it
  function circle(c) {
    const ex = T.pos.x - c.x,
      ez = T.pos.z - c.z,
      r = Math.hypot(ex, ez) || 1,
      lean = clamp((CIRCLE_R - r) / 150, -1, 1); // inside the circle: outward
    return _p.set(ez / r + (ex / r) * lean, 0, -ex / r + (ez / r) * lean).normalize();
  }
  function stepTug(dt) {
    const wantAir = A.phase === 'tow' || A.phase === 'free';
    windAt(T.pos.y, _w, true);
    const agl = T.pos.y - E.groundAt(T.pos.x, T.pos.z),
      wk = clamp(agl / 20, 0.3, 1), // (less wind near the ground)
      wx = (_w.x || 0) * wk,
      wz = (_w.z || 0) * wk,
      head = -(wx * T.h.x + wz * T.h.z);
    if (!T.air) {
      // on its wheels: up to towing speed through the air, and off once the glider flies
      if (A.phase !== 'wait') T.v = Math.min(vTow, T.v + ACCEL * dt);
      const roll = Math.max(0, T.v - Math.max(0, head));
      T.pos.addScaledVector(T.h, roll * dt);
      T.pos.y = E.groundAt(T.pos.x, T.pos.z);
      T.s += roll * dt;
      if (wantAir && T.v >= vTow * 0.97) T.air = true;
    } else {
      const over = T.pos.y - T.lz,
        free = A.phase === 'free';
      let turn = 0;
      if (free)
        turn = TURN_MOST * 3 * Math.min(1, T.after / 3); // let go of the glider: away to the left and down
      else if (over > TURN_AGL) {
        const to = circle(field.hill);
        turn = clamp(Math.asin(clamp(T.h.z * to.x - T.h.x * to.z, -1, 1)) * 0.6, -TURN_MOST, TURN_MOST); // (+ = to the left)
      }
      T.turn += (turn - T.turn) * Math.min(1, dt * 1.5);
      const a = T.turn * dt,
        hx = T.h.x * Math.cos(a) + T.h.z * Math.sin(a),
        hz = T.h.z * Math.cos(a) - T.h.x * Math.sin(a);
      T.h.set(hx, 0, hz).normalize();
      T.vy += clamp((free ? -3 * Math.min(1, T.after / 3) : CLIMB) - T.vy, -1.5 * dt, 1.5 * dt);
      T.pos.x += (T.h.x * T.v + wx) * dt;
      T.pos.z += (T.h.z * T.v + wz) * dt;
      T.pos.y = Math.max(T.pos.y + T.vy * dt, E.groundAt(T.pos.x, T.pos.z));
      T.s += Math.hypot(T.h.x * T.v + wx, T.h.z * T.v + wz) * dt;
    }
    const last = trail[trail.length - 1];
    if (T.s - last.s > 1) trail.push({ x: T.pos.x, z: T.pos.z, hx: T.h.x, hz: T.h.z, s: T.s });
  }
  // Where the glider should be: on the tug's track, `gap` m behind it. Sets _p (x, z) and returns the track's heading there as [hx, hz]
  function behind(gap) {
    const s = T.s - gap;
    while (trail.length > 2 && trail[1].s <= s) trail.shift();
    const a = trail[0],
      b = trail[1],
      k = clamp((s - a.s) / (b.s - a.s || 1), 0, 1),
      hx = lerp(a.hx, b.hx, k),
      hz = lerp(a.hz, b.hz, k),
      n = Math.hypot(hx, hz) || 1;
    _p.set(lerp(a.x, b.x, k), 0, lerp(a.z, b.z, k));
    return [hx / n, hz / n];
  }

  /* ---------- The glider ---------- */
  // On the cart: the glider where the cart is, as it sits on it, banked by A.bank
  function onCart() {
    const { up, back } = CART.seat,
      h = S.heading;
    S.pos.set(CART.pos.x + h.x * back * -1, CART.pos.y + up, CART.pos.z + h.z * back * -1);
    S.q.setFromEuler(_e.set(NOSE_UP, CART.yaw, -A.bank, 'YXZ'));
  }
  function stepCart(dt) {
    const gap = Math.sqrt(ROPE * ROPE - UP * UP) + CART.seat.back,
      [hx, hz] = behind(gap),
      was = _q.copy(CART.pos);
    CART.pos.set(_p.x, E.groundAt(_p.x, _p.z), _p.z);
    CART.v = dt > 0 ? Math.hypot(CART.pos.x - was.x, CART.pos.z - was.z) / dt : 0;
    S.heading.set(hx, 0, hz);
    CART.yaw = Math.atan2(-hx, -hz);
    windAt(CART.pos.y + 2, _w, true);
    const air = Math.max(0, CART.v - 0.3 * ((_w.x || 0) * hx + (_w.z || 0) * hz)), // m/s over the wing
      fly = air / (POP_K * GL.vStall); // 1: it flies off with the bar left alone
    // the wings: a weight shift and the air roll it, more the faster it goes; standing, the cart holds it level
    A.gRoll = noise(A.gRoll, GUST.roll * 0.8, dt);
    A.bank += (CART_ROLL * input.roll + A.gRoll) * Math.min(1, fly * fly) * dt - A.bank * 1.2 * (1 - Math.min(1, fly)) * dt;
    S.v = S.gs = CART.v;
    S.vel.set(hx * CART.v, 0, hz * CART.v);
    onCart();
    warn(dt, Math.abs(A.bank) > TIP_WARN ? (A.bank > 0 ? 'RIGHT' : 'LEFT') + ' WING LOW · LEVEL IT' : '');
    if (Math.abs(A.bank) > TIP_DOWN) return wreck('tow-tip');
    // off the cart: sooner pushed out, later pulled in, and at the latest at the tug's own speed
    const need = 1 - POP_BAR * pushOut() * 0.5;
    if (fly * fly >= need * need || T.v >= vTow) {
      if (air < EARLY_K * GL.vStall) return wreck('tow-early');
      A.phase = 'tow';
      A.t = 0;
      A.x = A.vx = A.vy = 0;
      A.y = S.pos.y - (T.pos.y + UP);
      showFlash('FLYING · STAY BEHIND THE TUG', 'trick');
    }
  }
  function stepTow(dt) {
    const gap = Math.sqrt(ROPE * ROPE - UP * UP),
      [hx, hz] = behind(gap),
      r = clamp(input.roll, -1, 1),
      p = pushOut(),
      side = Math.abs(A.x);
    A.t += dt;
    // the air, rougher where the tug has just found lift
    A.gRoll = noise(A.gRoll, GUST.roll * (1 + A.wave), dt);
    A.gLift = noise(A.gLift, GUST.lift * (1 + 0.5 * A.wave), dt, GUST.liftS);
    // bank: the weight shift, the air, and past LOCK_FROM the rope rolling the wing away from the tug
    const turnBank = -Math.atan((T.v * T.turn) / G), // (the tug turning left: bank left)
      inside = -Math.sign(T.turn) * A.x, // m toward the middle of the tug's turn
      turning = U.smooth(0, 3 * DEG, Math.abs(turnBank)),
      held = turning * U.smooth(0, INSIDE.deep, inside), // 0..1: how much the inside of the turn holds the glider (INSIDE)
      over = Math.max(0, (A.bank - turnBank) * Math.sign(turnBank)), // rad of bank further into the turn than the tug's
      back = U.smooth(0, SAVE.full, -r * Math.sign(A.x)), // 0..1: the weight held toward the tug (SAVE)
      against = U.smooth(0, SAVE.full, -r * Math.sign(A.bank - turnBank)), // 0..1: ...and against the bank
      keep = KEEP.level * lerp(1, KEEP.bar, Math.abs(r)) * (1 - U.smooth(KEEP.from, KEEP.to, side)), // 1/s: the rope levels the wing (KEEP)
      lock = Math.sign(A.x) * LOCK_ROLL * U.smooth(LOCK_FROM, LOCK_FULL, side) * (1 - held) * (1 - SAVE.hold * back);
    A.bank = clamp(
      A.bank +
        (ROLL * r +
          A.gRoll +
          lock -
          keep * (A.bank - turnBank) -
          SAVE.level * against * (A.bank - turnBank) -
          Math.sign(turnBank) * INSIDE.level * turning * U.smooth(-2, INSIDE.deep, inside) * over) *
          dt,
      -BANK_MOST,
      BANK_MOST
    );
    // sideways: a banked wing turns; the tug's own turn asks for a little bank; the rope pulls back to the middle
    const pull = PULL * (1 + (INSIDE.pull - 1) * held) * (1 + (SAVE.pull - 1) * back),
      // On the inside the rope pulls the glider round and it needs no bank of its own, up to an easy turn; on the outside it is swung wide
      easy = Math.min(1, TURN.easy / (Math.abs(turnBank) || 1e-6)),
      own = 1 - easy * U.smooth(TURN.out, TURN.in, inside) + TURN.wide * U.smooth(0, TURN.far, -inside);
    A.vx += (G * (Math.tan(A.bank) - Math.tan(turnBank) * own) * 0.35 - pull * A.x - DAMP * A.vx) * dt;
    A.x += A.vx * dt;
    // up and down: the bar, the air, the rope
    A.vy += ((RISE * p + A.gLift - HOLD_UP * A.y - A.vy) / RISE_S) * dt;
    A.y += A.vy * dt;
    const base = T.pos.y + UP;
    S.pos.set(_p.x - hz * A.x, base + A.y, _p.z + hx * A.x);
    const floor = E.groundAt(S.pos.x, S.pos.z) + FLOOR;
    if (S.pos.y < floor) {
      S.pos.y = floor;
      A.y = floor - base;
      A.vy = Math.max(A.vy, 0);
    }
    // how it points: along the track, turned a little toward where it is going, the nose with the climb
    S.heading.set(hx, 0, hz);
    const up = T.air ? T.vy : 0,
      yaw = Math.atan2(-hx, -hz) - clamp(A.vx / vTow, -0.5, 0.5) + clamp(A.x / ROPE, -0.4, 0.4) * 0.5; // (the rope turns the nose toward the tug)
    S.q.setFromEuler(_e.set(Math.atan2(up + A.vy * 0.5, vTow) * NOSE.path + NOSE.trim + NOSE.bar * p, yaw, -A.bank, 'YXZ'));
    S.v = S.prevV = T.v;
    S.vel.set(hx * T.v - hz * A.vx, up + A.vy, hz * T.v + hx * A.vx);
    S.vdir.set(S.vel.x, 0, S.vel.z).normalize(); // (level: the chase camera stays behind and above, with the tug in view over the wing)
    S.gs = Math.hypot(S.vel.x, S.vel.z);
    S.climb = S.vario = S.vel.y;
    S.airT = Math.min(A.t, 5); // (stays a fresh take-off: the camera's and the landing's low-flight changes wait for the release)
    measureProx(); // (the height over the ground, for the instruments)
    // the tug pilot's patience
    const high = A.y / HIGH_OUT,
      low = -A.y / LOW_OUT,
      out = side / SIDE_OUT;
    if (out >= 1) return release('LOCKOUT · THE TUG PILOT RELEASED YOU', true);
    if (high >= 1) return release('TOO HIGH · THE TUG PILOT RELEASED YOU', true);
    if (low >= 1 && S.pos.y > floor + 0.5) return release('TOO LOW · THE TUG PILOT RELEASED YOU', true);
    const drifting = out > WARN_K || (held < 0.5 && side + DRIFT.ahead * A.vx * Math.sign(A.x) > DRIFT.out);
    pace(dt, A.top || drifting || high > WARN_K || (low > WARN_K && S.pos.y > floor + 0.5));
    warn(
      dt,
      drifting
        ? `DRIFTING ${A.x > 0 ? 'RIGHT · ROLL LEFT' : 'LEFT · ROLL RIGHT'}`
        : high > WARN_K
          ? 'TOO HIGH · PULL IN'
          : low > WARN_K && S.pos.y > floor + 0.5
            ? 'TOO LOW · EASE OUT'
            : ''
    );
    signals(dt);
  }
  // The sim speed on the rope, dt s on: OUT.speed out of the field, 1x while there is trouble
  function pace(dt, trouble) {
    if (A.pace < 0) return;
    if (!A.pace) {
      const out = Math.hypot(S.pos.x - field.mid.x, S.pos.z - field.mid.z) > field.half + OUT.past && S.pos.y - T.lz > OUT.over;
      if (out && !trouble) SW.setSimSpeed((A.pace = OUT.speed));
      return;
    }
    if (simSpeed !== A.pace) {
      A.pace = -1;
      return;
    }
    A.calmT = trouble ? 0 : A.calmT + dt;
    const want = trouble ? 1 : A.calmT > OUT.calm ? OUT.speed : A.pace;
    if (want !== A.pace) SW.setSimSpeed((A.pace = want));
  }
  // The tug pilot's signals: a wave of the arm in lift, and at the height the wings rocking too: release. STAY_S later they let go themselves
  function signals(dt) {
    const over = T.pos.y - T.lz,
      real = dt / (gamePace * simSpeed); // s of the player's time, whatever the sim speed
    A.sinceWave += dt;
    if (!A.top && over >= topOver()) {
      A.top = true;
      A.held = A.nagT = 0;
      beep(880, 0.15, 0.14);
      vibrate(60);
    }
    if (A.top) {
      A.held += real;
      A.nagT -= real;
      A.waveT = 1; // (the arm stays out until you are off)
      if (A.held >= STAY_S) return release(`${topWords()} · THE TUG PILOT RELEASED YOU`);
      if (A.nagT <= 0 && A.warnT <= 0) {
        A.nagT = NAG_S;
        showFlash(`${topWords()} · PRESS RELEASE`, 'trick');
      }
    } else if (A.waveT > 0) A.waveT -= dt;
    else if (over > WAVE_AGL && A.sinceWave > WAVE_AGAIN && E.liftAt(T.pos) > WAVE_LIFT) {
      A.waveT = WAVE_S;
      A.sinceWave = 0;
      showFlash('THERMAL · RELEASE HERE IF YOU LIKE', 'trick');
    }
  }
  // Where the tug pilot lets go: m over the field, and in words
  function topOver() {
    const e = A.end;
    if (!e) return TOP;
    // (the glider hangs UP over the tug's wheels)
    return e.ft * FT + (e.from === 'launch' ? S.launchG - T.lz : 0) - UP;
  }
  const topWords = () => (A.end ? `${A.end.ft.toLocaleString('en-US')} FT${A.end.from === 'launch' ? ' OVER LAUNCH' : ''}` : '2,500 FT');
  // A warning on the screen, no more often than every 2.5 s
  function warn(dt, text) {
    A.warnT -= dt;
    if (!text || A.warnT > 0) return;
    A.warnT = 2.5;
    showFlash(text, 'bad');
    beep(520, 0.12, 0.1);
  }
  // Off the rope: the flight model takes over the glider as it flies now
  function release(text, early) {
    A.phase = 'free';
    if (A.pace === OUT.speed && simSpeed === OUT.speed) SW.setSimSpeed(1);
    A.pace = 0;
    A.why = text;
    A.waveT = 0;
    T.after = 0;
    axes();
    S.vdir.set(S.vel.x, early ? S.vel.y : 0, S.vel.z).normalize();
    S.v = S.prevV = Math.max(T.v, GL.vStall * 1.25);
    S.vel.copy(S.vdir).multiplyScalar(S.v);
    S.airT = 30;
    steadyFlight();
    S.upright = false;
    ffReset(); // free-flight points count from the release
    SW.careerTasks.released(S.pos.y); // and so does height for career tasks
    showFlash(text, early ? 'bad' : 'trick');
    beep(early ? 300 : 1040, 0.2, 0.14);
  }
  // It went wrong on the cart
  function wreck(cause) {
    A.phase = 'free';
    T.after = 0;
    crashCause = cause;
    crash();
  }

  function step(dt) {
    if (state !== 'flying') return;
    if (A.phase === 'wait') {
      A.t += dt;
      onCart();
      if (A.t >= WAIT_S) go();
      return;
    }
    stepTug(dt);
    if (A.phase === 'roll') stepCart(dt);
    else if (A.phase === 'tow') stepTow(dt);
  }
  function go() {
    A.phase = 'roll';
    A.t = 0;
    showFlash('GO · WINGS LEVEL, LEAVE THE BAR ALONE', 'trick');
  }
  function tapped() {
    if (state !== 'flying' || !on()) return false;
    if (A.phase === 'wait') go();
    else if (A.phase === 'tow') release('RELEASED');
    return true;
  }
  // The rope of the old start in the air (src/dev/dev-tools.js) is let go the same way
  const oldRope = () => !!(SW.tow && SW.tow.on);
  const onRope = () => state === 'flying' && (A.phase === 'tow' || oldRope());
  function letGo() {
    if (!onRope()) return;
    if (oldRope()) SW.tow.release();
    else release('RELEASED');
  }

  /* ---------- The RELEASE button ---------- */
  const btn = document.getElementById('btnRelease');
  // At once under a finger, also while another one steers. (A click without a pointer: Enter on the button)
  btn.addEventListener('pointerdown', e => {
    e.preventDefault();
    e.stopPropagation();
    letGo();
  });
  btn.addEventListener('click', e => {
    if (!e.detail) letGo();
  });
  // Its two rows: what it does, and when to press it
  const btnDoes = document.getElementById('relDoes'),
    btnWhen = document.getElementById('relWhen');
  const say = (el, text) => el.textContent === text || (el.textContent = text);
  function drawButton() {
    const show = onRope(),
      towed = A.phase === 'tow',
      now = show && towed && A.top;
    if (btn.hidden === show) btn.hidden = !show;
    btn.classList.toggle('now', now);
    if (!show) return;
    say(btnDoes, now ? 'RELEASE NOW' : 'RELEASE ROPE');
    const left = Math.ceil((topOver() - (T.pos.y - T.lz)) / FT / 50) * 50; // ft to climb to where the tug pilot signals
    say(btnWhen, !towed ? 'ANY TIME' : now ? 'LET GO OF THE TUG' : `IN ${Math.max(50, left).toLocaleString('en-US')} FT`);
  }

  /* ---------- DEV: released over the Jungfrau (SW_FEATURES.summitDrop, the DEV screen's ALPS SUMMIT switch) ---------- */
  // No tow up: free flight and freestyle begin at the release, DROP.ft over the Jungfrau, heading for the Jungfraujoch
  const DROP = { site: 'murren', peak: 'Jungfrau', toward: 'Jungfraujoch', ft: 800 };
  const dropOn = () => !!(window.SW_FEATURES && window.SW_FEATURES.summitDrop && window.SW_FEATURES.jungfrau);
  const dropPicked = () =>
    dropOn() && store.get('summitDrop') === '1' && (mode === 'free' || mode === 'trick') && !SW.fullDay.picked() && !SW.career.on();
  // The Alps site to go to before the run, or '' when the site picked is one of the Alps' already (they share one map)
  const inAlps = () => (SW.worlds[worldKey] || {}).feature === 'jungfrau';
  const dropSite = () => (dropPicked() && !inAlps() ? DROP.site : '');
  // After beginCountdown has made a fresh run: false when the map built is not the Alps
  function drop() {
    if (!inAlps()) return false;
    const at = name => SW.jungfrau.PLACES.find(p => p.name === name),
      { x, z, y: top } = at(DROP.peak),
      to = at(DROP.toward),
      h = new V3(to.x - x, 0, to.z - z).normalize();
    if (!plane) build();
    vTow = Math.max(V_TOW_MIN, TOW_K * GL.vStall);
    placeFlying(h, x, Math.max(top, E.groundAt(x, z)) + DROP.ft * FT, z);
    S.vel.copy(h).multiplyScalar(vTow);
    // the tug just ahead on its rope, as at any release: it turns away left and goes down
    T.h.copy(h);
    T.pos.copy(S.pos).addScaledVector(h, Math.sqrt(ROPE * ROPE - UP * UP));
    T.pos.y -= UP;
    Object.assign(T, { v: vTow, vy: 0, air: true, turn: 0, s: 0, after: 0, lz: T.pos.y });
    trail.length = 0;
    trail.push({ x: T.pos.x, z: T.pos.z, hx: h.x, hz: h.z, s: 0 });
    CART.v = 0;
    Object.assign(A, { t: 0, x: 0, vx: 0, y: 0, vy: 0, bank: 0, wave: 0, waveT: 0, end: null, dropped: true });
    release(`${DROP.ft} FT OVER THE ${DROP.peak.toUpperCase()}`);
    return true;
  }
  const dropBox = document.getElementById('optSummit');
  document.getElementById('devSummitRow').hidden = !dropOn();
  dropBox.checked = store.get('summitDrop') === '1';
  dropBox.addEventListener('change', () => store.set('summitDrop', dropBox.checked ? '1' : '0'));

  /* ---------- The picture ---------- */
  /* The tow line on the glider's side: a leg from each of the pilot's shoulders, past the head, to a ring just ahead of the base tube, and from there
     the rope to the tug. The line always runs over the base tube: where it would pass lower than CLEAR over it, it rests on the tube.
     tie: where the rope is tied to the tug. Writes the three pieces into `at`. */
  const SHOULDER = { x: 0.2, y: -0.06, seen: -0.17, z: 0.2 }, // m from the middle of the helmet, as the glider lies: to a side, up (seen: out of your own eyes, clear of them), back
    RING = { ahead: 0.12, leg: 0.5 }, // m: the ring ahead of the base tube, and at least that far ahead of the shoulders
    CLEAR = 0.07; // m over the middle of the base tube
  /* A line is one pixel thin however close it is, and the camera cuts it off at its near plane (30 cm on a phone). So what is close to your eyes in the
     helmet cam, the two legs and the first CORD.near m of the rope, is a round cord as well, drawn whole up to the eye (own-body.js closeUp). */
  const CORD = { r: 0.0025, near: 3, ring: 0.018 }; // m: the cord's radius, how far ahead it is round, the ring's radius
  const _s = [new V3(), new V3()],
    _ring = new V3(),
    _far = new V3(),
    _d = new V3(),
    UPRIGHT = new V3(0, 1, 0);
  function makeLine() {
    const color = 0xf2f2ea,
      lines = new THREE.LineSegments(
        new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(18), 3)),
        new THREE.LineBasicMaterial({ color })
      ),
      mat = new THREE.MeshLambertMaterial({ color, emissive: 0x55554f }),
      cord = new THREE.CylinderGeometry(CORD.r, CORD.r, 1, 6, 16, true), // (rings along it: closeUp works corner by corner)
      cords = [0, 1, 2].map(() => new THREE.Mesh(cord, mat)),
      ring = new THREE.Mesh(new THREE.TorusGeometry(CORD.ring, CORD.r * 1.3, 6, 14).rotateX(Math.PI / 2), mat);
    SW.ownBody.closeUp(mat);
    lines.name = 'tow line';
    for (const o of [lines, ...cords, ring]) {
      o.frustumCulled = false;
      scene.add(o);
    }
    return { lines, cords, ring };
  }
  // The tow line to `tie` on the tug, or none (null)
  function showLine(tie) {
    if (!rope) {
      if (!tie) return;
      rope = makeLine();
    }
    for (const o of [rope.lines, ...rope.cords, rope.ring]) o.visible = !!tie;
    if (!tie) return;
    drawLine(tie, rope.lines.geometry.attributes.position);
    rope.ring.position.copy(_ring);
    rope.ring.quaternion.copy(glider.quaternion);
    _far.copy(tie).sub(_ring).setLength(CORD.near).add(_ring);
    [_s[0], _s[1], _far].forEach((end, i) => {
      const m = rope.cords[i],
        long = _d.subVectors(end, _ring).length();
      m.position.copy(_ring).addScaledVector(_d, 0.5);
      m.quaternion.setFromUnitVectors(UPRIGHT, _d.divideScalar(long));
      m.scale.set(1, long, 1);
    });
  }
  function drawLine(tie, at) {
    rig.updateWorldMatrix(true, false);
    PILOT_HELMET.getWorldPosition(_q);
    _s.forEach((s, i) =>
      s
        .set(i ? SHOULDER.x : -SHOULDER.x, SW.ownBody.on ? SHOULDER.seen : SHOULDER.y, SHOULDER.z)
        .applyQuaternion(glider.quaternion)
        .add(_q)
    );
    // in the rig, where the base tube lies still: straight from between the shoulders toward the tug, but never under the tube
    const mid = rig.worldToLocal(_q.addVectors(_s[0], _s[1]).multiplyScalar(0.5)),
      to = rig.worldToLocal(_ring.copy(tie)),
      bar = CORNERS.BL,
      z = Math.min(bar.z - RING.ahead / rig.scale.z, mid.z - RING.leg / rig.scale.z),
      k = (z - mid.z) / (to.z - mid.z);
    to.set(lerp(mid.x, to.x, k), Math.max(lerp(mid.y, to.y, k), bar.y + CLEAR / rig.scale.y), z);
    rig.localToWorld(to);
    [tie, _ring, _ring, _s[0], _ring, _s[1]].forEach((v, i) => at.setXYZ(i, v.x, v.y, v.z));
    at.needsUpdate = true;
  }
  function draw(dt) {
    drawButton();
    if (oldRope()) showLine(SW.tow.tie);
    else if (!on()) showLine(null);
    if (!plane) return;
    const shown = A.phase !== 'off' && !['menu', 'ready', 'launch', 'loading', 'watch'].includes(state);
    if (!shown || (A.phase === 'free' && T.after > 45)) {
      plane.visible = false;
      cart.visible = shown && !A.dropped;
      SW.tugSound.set(0, 0);
      if (!shown) A.phase = 'off';
      return;
    }
    if (state === 'paused') return;
    // its engine: idling while it waits, full power on the roll and the climb, throttled back once it has let go; silent after a crash
    SW.tugSound.set(
      state !== 'flying' && state !== 'landed' ? 0 : A.phase === 'wait' ? SW.tugSound.IDLE : A.phase === 'free' ? 0.7 : 1,
      S.pos.distanceTo(T.pos)
    );
    if (A.phase === 'free') {
      // the tug flies on by itself, the empty cart rolls out
      T.after += dt;
      if (state === 'flying' && T.air) stepTug(dt);
    }
    if (A.phase !== 'wait' && A.phase !== 'roll' && CART.v > 0) {
      CART.v = Math.max(0, CART.v - CART_BRAKE * dt);
      CART.pos.x -= Math.sin(CART.yaw) * CART.v * dt;
      CART.pos.z -= Math.cos(CART.yaw) * CART.v * dt;
      CART.pos.y = E.groundAt(CART.pos.x, CART.pos.z);
    }
    plane.visible = true;
    cart.visible = !A.dropped;
    plane.position.copy(T.pos);
    const tail = U.smooth(vTow * 0.35, vTow * 0.75, T.v); // the tail comes up as it gathers speed
    plane.rotation.set(
      T.air ? 0.05 + T.vy * 0.012 : SW.towPlane.GROUND_PITCH * (1 - tail),
      Math.atan2(-T.h.x, -T.h.z),
      clamp(T.turn * 7, -0.6, 0.6) + (A.phase === 'tow' && A.top ? ROCK.bank * Math.sin(elapsed * ROCK.rate) : 0),
      'YXZ'
    );
    plane.userData.prop.rotation.z += dt * (A.phase === 'wait' ? 25 : 70);
    A.wave += ((A.phase === 'tow' && A.waveT > 0 ? 1 : 0) - A.wave) * Math.min(1, dt * 6);
    SW.towPlane.wave(plane, A.wave, Math.sin(elapsed * 9));
    cart.position.copy(CART.pos);
    cart.rotation.y = CART.yaw;
    for (const w of cart.userData.wheels) w.rotation.x -= (CART.v * dt) / 0.2;
    if (on()) {
      plane.updateMatrixWorld(true);
      showLine(_p.copy(plane.userData.towPoint).applyMatrix4(plane.matrixWorld));
    }
  }

  SW.aerotow = {
    CAM_UP,
    GUST,
    TURN,
    KEEP,
    INSIDE,
    on,
    picked,
    feat,
    dropPicked,
    dropSite,
    drop,
    start,
    step,
    tapped,
    pictureTap: onRope,
    draw,
    state: A,
    tug: T,
    cart: CART,
    TOP,
    ROPE
  };
})();
