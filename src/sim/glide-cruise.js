/* A long glide: pull in slowly, all the way, and time runs slowly faster until you let the bar out. A mode of sim/autopilot.js, which hands the bar
   and the speed over and back.

   It starts, CRUISE.high m over the ground, when the bar has come in slowly (CRUISE.rise) to all the way in and stays there for a moment. A strong pull or one
     that stops half way does not start it: the bar has to be let out first, and pulled in slowly. The keys always pull in slowly, so there the bar
     has to be held in longer.
   While it is on the wings are yours. The pull holds a fast glide (CRUISE.fast) in place of the dive that a bar all the way in makes.
   The speed eases down, and up again after it, in a thermal that lies on the path, in a turn, before the ground, a turnpoint and the start of a race.
   It ends when you let the bar out, tap the screen, the lit speed or its button, or the ground is near (CRUISE.room, looking ahead along the path). A bar still
     all the way in then makes no dive until it has been let out some (rest).

   With the switch 'guide' it also takes you to lift: it steers to the next good thermal (find) and the ride up starts there (sim/thermal-ride.js). After
     CRUISE.locks s the bar can be let go, and pushing out ends it. Which thermal: strong enough, still working when you get there, and with room to climb above
     the height at which you get there. The straighter ahead, the nearer and the stronger, the better. A turnpoint or goal counts as well. A firm turn is
     yours, and it then goes to what is ahead on the new course. Picking 10x or 20x on a straight glide starts it too.

   To tune it: CRUISE below. Uses: util/util.js, sim/autopilot.js, app/tryouts.js; in flight sim/flight-state.js, sim/flight.js (nearSink), sim/fast-time.js, sim/wind.js
     (windHere), sim/thermal-ride.js (may be missing), modes/rivals.js (coreAt), modes/xc.js, app/run-state.js (onTask), config/gliders.js, ui/settings.js, ui/hud.js
     (showFlash), world/engine-world.js. Test: tests/easy-soaring.cjs. */
(() => {
  'use strict';
  const CRUISE = {
    speed: 20, // the sim speed it goes up to
    soft: [0.75, 1.6], // 1/s, how gently: up (about 5 s to 20x) and down (sim/autopilot.js)
    quick: [0.75, 7], // ...and with a hill suddenly ahead or the bar pushed out
    // The pull that starts it, by the bar, 0 .. 1 (all the way in)
    from: 0.15, // it begins here...
    full: 0.9, // ...and has to get here
    rise: [0.62, 0.34], // s of real time at least from the beginning, and from the half, to there (a finger that takes 1 s): a faster pull is a strong one
    hold: [0.15, 2.5], // s that it has to stay there [as a rule, on the keys]
    keep: [0.55, 0.35], // under this the bar is let out [as a rule, at 10x and up, where it is finer: sim/fast-time.js]
    out: 0.2, // bar under this: let out, before it is locked on (guided)
    locks: 4, // s after which the bar can be let go
    turning: 0.3, // bar to a side: the hands turn it
    high: 300, // m over the ground to start
    room: 200, // m over the ground where it ends
    ahead: 100 * DEG, // how far to the side of your track it looks
    best: 35 * DEG, // a thermal this far to the side counts as twice as far away
    good: 1.8, // m/s: a thermal worth flying to
    climb: 250, // m of climb that it must still have above you when you get there
    least: 300, // m: one nearer than this (to its edge) is no reason to start
    slow: 2.5, // s of real time: the speed falls to about a third in this time on the way in
    turn: 60 * DEG, // rad/s on the screen: a turn faster than this slows it down
    fast: 1.3, // times the trim speed that it flies at
    steer: [4, 0.5], // it corrects over this many s of the game, and at least this many real ones
    bank: [28 * DEG, 10 * DEG] // the most bank for that, at 1x and at 20x
  };
  const V = { x: 0, z: 0 }, // over the ground, m/s
    air = { x: 0, z: 0 },
    p = new V3();
  let to = null, // where to: { of, kind, name, x, z, r, w, d (m to the edge) }
    turn = 0, // rad/s of the game, averaged
    sinceLook = 1, // s of real time
    rise = 0, // s since the pull began
    half = 0, // s since it was half way in
    slow = 0, // how it got all the way in: 0 not yet, 1 slowly, -1 too fast
    held = 0, // s it has been all the way in
    guided = false, // it takes you to lift
    still = false, // it has ended with the bar all the way in...
    rested = 0, // ...so many s of the game ago
    flown = 0, // s of real time since the start
    locked = false,
    out = 0, // s of real time the bar has been pushed out
    mine = false, // the hands turn it
    ahead = Infinity, // s of the game to lift on the path (not guided)
    going = false; // it is on and has not begun to end

  function track() {
    windHere(S.pos, air);
    V.x = S.vel.x + air.x * S.gradK;
    V.z = S.vel.z + air.z * S.gradK;
    return Math.max(3, Math.hypot(V.x, V.z));
  }
  const near = a => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
  // How far to the right of the track (x, z) lies, rad
  const aside = (x, z) => near(Math.atan2(x - S.pos.x, -(z - S.pos.z)) - Math.atan2(V.x, -V.z));
  const idOf = t => `${Math.round(t.x)},${Math.round(t.z)}`;
  function find() {
    track();
    const v = GL.vTrim * CRUISE.fast,
      was = to;
    let cost = Infinity;
    to = null;
    // over: m/s over the ground toward (x, z)
    const over = (x, z) => {
      const d = Math.hypot(x - S.pos.x, z - S.pos.z) || 1;
      return Math.max(4, v + (air.x * (x - S.pos.x) + air.z * (z - S.pos.z)) / d);
    };
    const weigh = (of, kind, name, x, z, r, w) => {
      const d = Math.hypot(x - S.pos.x, z - S.pos.z) - r,
        a = Math.abs(aside(x, z)),
        same = !!was && was.of === of;
      if (!same && (d < CRUISE.least || a > CRUISE.ahead)) return;
      const c = same ? -1 : (d + 300) * (1 + (a / CRUISE.best) ** 2) * (3 / (1.5 + Math.min(w, 4)));
      if (c >= cost) return;
      cost = c;
      to = { of, kind, name, x, z, r, w, d };
    };
    if (E.world.rivalThermals) {
      const sink = nearSink(v) * 1.25, // (some sink on the way)
        later = new Map(); // which ones still work so many minutes from now
      const works = (id, secs) => {
        const min = Math.ceil(secs / 60);
        if (!later.has(min)) later.set(min, new Set(E.world.rivalThermals(wind.t + min * 60).map(idOf)));
        return later.get(min).has(id);
      };
      for (const t of E.world.rivalThermals(wind.t)) {
        if (t.w < CRUISE.good) continue;
        let [x, z] = SW.rivals.coreAt(t, S.pos.y);
        const secs = Math.hypot(x - S.pos.x, z - S.pos.z) / over(x, z),
          y = S.pos.y - secs * sink; // the height there
        if (y < E.groundAt(x, z) + CRUISE.room + 50 || y > t.top - CRUISE.climb || (t.ymin && y < t.ymin + 50)) continue;
        [x, z] = SW.rivals.coreAt(t, y);
        const id = idOf(t);
        if (!(was && was.of === id) && !works(id, secs + 60)) continue;
        weigh(id, 'lift', '', x, z, t.r, t.w);
      }
    }
    if (onTask() && SW.xc.started) {
      const tp = SW.xc.target();
      if (tp) weigh(tp, 'point', tp.isGoal ? 'GOAL' : tp.name, tp.x, tp.z, tp.r, 3);
    }
  }
  // s of the game until the path is CRUISE.room over the ground, up to most
  function untilLow(most) {
    p.copy(S.pos);
    const down = Math.min(S.vel.y, -1);
    for (let t = 0; t < most; t += 4) {
      if (p.y - E.groundAt(p.x, p.z) < CRUISE.room) return t;
      p.x += V.x * 4;
      p.z += V.z * 4;
      p.y += down * 4;
    }
    return most;
  }

  // Has the bar come in slowly, all the way? real: s since the last picture
  function pulledIn(real) {
    const p = input.pitch;
    if (p < CRUISE.from) rise = half = slow = held = 0;
    else {
      rise += real;
      if (p > 0.5) half += real;
      if (!slow && p >= CRUISE.full) slow = rise >= CRUISE.rise[0] && half >= CRUISE.rise[1] ? 1 : -1;
      held = slow > 0 && p >= CRUISE.full ? held + real : 0;
    }
    return held >= CRUISE.hold[input.kb ? 1 : 0];
  }
  function start({ fresh: picked, dt }) {
    const pulled = pulledIn(dt / (gamePace * simSpeed)),
      guide = SW.tryouts.on('guide');
    axes();
    const bank = Math.abs(Math.atan2(-_r.y, _u.y)),
      speed = guide && picked >= 10 && bank < 15 * DEG;
    if (!SW.tryouts.on('cruise') || S.agl < CRUISE.high || (!speed && (!pulled || bank > 60 * DEG))) return 0;
    track();
    if (untilLow(20) < 20) return 0;
    to = null;
    guided = guide;
    if (guided) find();
    locked = speed;
    flown = out = held = 0;
    slow = -1; // (the next one: after the bar was let out)
    mine = still = false;
    going = true;
    return speed ? simSpeed : CRUISE.speed;
  }
  function end(text) {
    if (text) showFlash(text);
    going = false;
    return 0;
  }
  // s of the game to a good thermal that the path goes through, 0 in its first half; Infinity for none
  function liftOnPath(over) {
    let first = Infinity;
    if (E.world.rivalThermals)
      for (const t of E.world.rivalThermals(wind.t)) {
        if (t.w < CRUISE.good || S.pos.y > t.top - 100 || (t.ymin && S.pos.y < t.ymin)) continue;
        const [x, z] = SW.rivals.coreAt(t, S.pos.y),
          dx = x - S.pos.x,
          dz = z - S.pos.z,
          along = (dx * V.x + dz * V.z) / over;
        if (along > 0 && Math.abs(dx * V.z - dz * V.x) / over < 0.8 * t.r) first = Math.min(first, Math.max(0, along - t.r) / over);
      }
    return first;
  }
  // The most speed for a glide that only speeds up, by what lies ahead
  function plain(dt, over, room) {
    if ((sinceLook += dt) > 0.15) {
      sinceLook = 0;
      ahead = liftOnPath(over);
    } else ahead -= dt * gamePace * SW.autopilot.pace();
    let k = Math.max(1, ahead / room);
    if (onTask() && SW.xc.started) {
      const tp = SW.xc.target(),
        d = tp ? Math.hypot(tp.x - S.pos.x, tp.z - S.pos.z) - tp.r : Infinity;
      if (d < 3000 && Math.abs(aside(tp.x, tp.z)) < 40 * DEG) k = Math.min(k, Math.max(1, d / over / room));
    }
    return k;
  }
  function frame(dt, now, cap) {
    const { hands } = SW.autopilot;
    axes();
    flown += dt;
    if (!guided && hands.pitch < CRUISE.keep[SW.fastTime.on() ? 1 : 0]) return end();
    if (guided && flown > CRUISE.locks) locked = true;
    out = hands.pitch < -0.35 ? out + dt : 0;
    if (out > 0.3) cruise.soft = CRUISE.quick;
    if (out > 0.3 || (guided && !locked && hands.pitch < CRUISE.out)) return end();
    const was = mine;
    mine = Math.abs(hands.roll) > CRUISE.turning;
    if (mine) to = null;
    if (!guided) to = null;
    else if ((sinceLook += dt) > 0.4 || (was && !mine)) {
      sinceLook = 0;
      if (!mine) find();
    } else if (to) to.d = Math.hypot(to.x - S.pos.x, to.z - S.pos.z) - to.r;
    const over = track(),
      room = CRUISE.slow * gamePace; // s of the game at 1x that CRUISE.slow is
    let k = guided ? cap : plain(dt, over, room);
    if (to) {
      if (to.kind === 'lift') {
        if (to.d < to.r * 0.3 && SW.ride && SW.ride.ready()) {
          SW.ride.ask();
          return end();
        }
        if (to.d < -0.7 * to.r) return end(); // (in the middle, and no ride)
      } else if (to.d < 0) return end(to.name);
      k = Math.min(k, to.d / over / room);
    }
    const low = untilLow(cap * room);
    cruise.soft = low / room < 0.7 * now ? CRUISE.quick : CRUISE.soft;
    if (low < room) {
      still = true;
      return end('GROUND BELOW');
    }
    k = Math.min(k, low / room);
    if (onTask() && !SW.xc.started) {
      const s = SW.xc.START_T - elapsed;
      if (s < room) return end('THE START IS NEAR');
      k = Math.min(k, s / room);
    }
    return Math.max(1, Math.min(cap, k, CRUISE.turn / (Math.abs(turn) * gamePace + 1e-6)));
  }
  // After it has ended with the bar all the way in: no dive, until it is let out some
  function rest(h) {
    if (!still) return;
    rested += h;
    // (at first the bar only comes back to where the hands have it)
    if (input.pitch < 0.2 || (input.pitch < 0.45 && rested > 1.5) || state !== 'flying') still = false;
    else input.pitch = Math.min(input.pitch, 0.5);
  }
  function steer() {
    if (!going) {
      rest(0);
      // slowing down, in your hands: only no stall while time still runs fast
      if (SW.autopilot.pace() > 2) input.pitch = Math.max(input.pitch, -0.15);
      return;
    }
    axes();
    track();
    // the bar for the speed it flies at (pullSpeed, sim/flight.js, the other way round), from where the hands had it
    const want = clamp((GL.vTrim * (CRUISE.fast - 1)) / (GL.vMax - GL.vTrim), 0, 1) ** (1 / GL.pullE);
    input.pitch = lerp(input.pitch, Math.min(want, 0.5), clamp(flown / 0.7, 0, 1));
    if (mine || !guided) return;
    const pace = SW.autopilot.pace(),
      most = lerp(CRUISE.bank[0], CRUISE.bank[1], clamp((pace - 1) / 19, 0, 1)),
      over = Math.max(CRUISE.steer[0], CRUISE.steer[1] * pace * gamePace),
      bank = Math.atan2(-_r.y, _u.y),
      full = simpleCtl() && !GL.tame ? 80 * DEG : GL.bankMax,
      level = to ? clamp((aside(to.x, to.z) / over) * (Math.max(S.v, 7) / (G * TURN)), -most, most) : 0;
    input.roll = clamp((level + (level - bank)) / full, -1, 1);
  }
  function felt(h) {
    turn += ((-G * _r.y * TURN) / Math.max(S.v, 7)) * h - turn * Math.min(1, h);
  }
  const cruise = {
    exact: true,
    get holdsBar() {
      return guided; // (else the bar is as fine at 10x and 20x as without this)
    },
    soft: CRUISE.soft,
    start,
    frame,
    steer,
    felt,
    rest,
    over() {
      if (going) still = SW.autopilot.hands.pitch > 0.3;
      rested = 0;
      going = false;
      slow = -1;
    },
    text: () => `${to ? `${to.kind === 'lift' ? 'LIFT' : to.name} ${dist1(Math.max(0, to.d))} AHEAD` : 'ON GLIDE'} · TAP TO STOP`
  };
  SW.cruise = { CRUISE, on: () => SW.autopilot.is(cruise), to: () => to };
  SW.autopilot.modes.push(cruise);
  SW.tryouts.add('cruise', 'Fast glides', 'pull in slowly, all the way, and time speeds up until you let the bar out');
  SW.tryouts.add(
    'guide',
    'Glides take you to lift',
    'the fast glide also steers to the next good thermal, and the ride up starts there',
    false
  );
})();
