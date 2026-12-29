/* The glide between two climbs: pull in with the VG rope at full, and the glider goes to the next good thermal by itself. Time runs slowly faster on the
   way and slowly back to 1x at the thermal, where the ride up starts (sim/thermal-ride.js). A mode of sim/autopilot.js, which hands the bar and the
   speed over and back.

   It starts, CRUISE.high m over the ground,
     - when the bar is held in for CRUISE.hold s with the rope at full; on a glider without a rope the pull alone does it, held longer. After each glide
       or ride the bar has to be let out once first
     - at once when you pick 10x or 20x on a straight glide.
   Which thermal (find): strong enough, still working when you get there, and with room to climb above the height at which you get there. The straighter
   ahead, the nearer and the stronger, the better. On a cross-country task the next turnpoint or goal counts as well. Once chosen it stays, unless it
   dies.
   The hands: while the speed goes up, letting the bar out ends it. After CRUISE.locks s it is locked on and the bar can be let go. A firm turn is
   yours, and the glider then goes to what is ahead on the new course. Pushing out, letting the rope off, the lit speed or its button end it.
   It ends too, slowing down first, at a turnpoint, before the ground comes near (CRUISE.room, looking ahead along the path) and before the start of a
   race.

   To tune it: CRUISE below. Uses: util/util.js, sim/autopilot.js, app/tryouts.js; in flight sim/flight-state.js, sim/flight.js (nearSink), sim/vg.js, sim/wind.js
     (windHere), sim/thermal-ride.js (may be missing), modes/rivals.js (coreAt), modes/xc.js, app/run-state.js (onTask), config/gliders.js, ui/settings.js, ui/hud.js
     (showFlash), world/engine-world.js. Test: tests/easy-soaring.cjs. */
(() => {
  'use strict';
  const CRUISE = {
    speed: 20, // the sim speed it goes up to
    soft: [0.75, 1.6], // 1/s, how gently: up (about 5 s to 20x) and down (sim/autopilot.js)
    quick: [0.75, 7], // ...and with a hill suddenly ahead or the bar pushed out
    rope: 0.9, // VG at least this much on (1 full)...
    pull: [0.35, 0.6], // ...and the bar pulled in this much, 0 .. 1 [with a rope, without]
    hold: [0.4, 1.2], // ...for this long, s
    out: 0.2, // bar under this: let out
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
    held = 0, // s the bar has been held in, before the start
    flown = 0, // s of real time since the start
    locked = false,
    fresh = false, // the bar was let out since the last glide or ride
    out = 0, // s of real time the bar has been pushed out
    mine = false, // the hands turn it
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

  function start({ fresh: picked, dt }) {
    const real = dt / (gamePace * simSpeed),
      k = vgOn() ? 0 : 1,
      roped = !vgOn() || vgS.v >= CRUISE.rope;
    if (input.pitch < CRUISE.out) fresh = true;
    held = fresh && roped && input.pitch > CRUISE.pull[k] ? held + real : 0;
    axes();
    const bank = Math.abs(Math.atan2(-_r.y, _u.y)),
      speed = picked >= 10 && bank < 15 * DEG;
    if (!SW.tryouts.on('cruise') || S.agl < CRUISE.high || (!speed && (held < CRUISE.hold[k] || bank > 60 * DEG))) return 0;
    track();
    if (untilLow(20) < 20) return 0;
    to = null;
    find();
    locked = speed;
    flown = out = held = 0;
    mine = false;
    going = true;
    return speed ? simSpeed : CRUISE.speed;
  }
  function end(text) {
    if (text) showFlash(text);
    going = false;
    return 0;
  }
  function frame(dt, now, cap) {
    const { hands } = SW.autopilot;
    axes();
    flown += dt;
    if (flown > CRUISE.locks) locked = true;
    out = hands.pitch < -0.35 ? out + dt : 0;
    if (out > 0.3) cruise.soft = CRUISE.quick;
    if (out > 0.3 || (vgOn() && vgS.target < 0.5) || (!locked && hands.pitch < CRUISE.out)) return end();
    const was = mine;
    mine = Math.abs(hands.roll) > CRUISE.turning;
    if (mine) to = null;
    if ((sinceLook += dt) > 0.4 || (was && !mine)) {
      sinceLook = 0;
      if (!mine) find();
    } else if (to) to.d = Math.hypot(to.x - S.pos.x, to.z - S.pos.z) - to.r;
    const over = track(),
      room = CRUISE.slow * gamePace; // s of the game at 1x that CRUISE.slow is
    let k = cap;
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
    if (low < room) return end('GROUND BELOW');
    k = Math.min(k, low / room);
    if (onTask() && !SW.xc.started) {
      const s = SW.xc.START_T - elapsed;
      if (s < room) return end('THE START IS NEAR');
      k = Math.min(k, s / room);
    }
    return Math.max(1, Math.min(k, CRUISE.turn / (Math.abs(turn) * gamePace + 1e-6)));
  }
  function steer() {
    if (!going) {
      // slowing down, in your hands: only no stall while time still runs fast
      if (SW.autopilot.pace() > 2) input.pitch = Math.max(input.pitch, -0.15);
      return;
    }
    axes();
    track();
    // the bar for the speed it flies at (pullSpeed, sim/flight.js, the other way round), from where the hands had it
    const want = clamp((GL.vTrim * (CRUISE.fast - 1)) / (GL.vMax - GL.vTrim), 0, 1) ** (1 / GL.pullE);
    input.pitch = lerp(input.pitch, Math.min(want, 0.5), clamp(flown, 0, 1));
    if (mine) return;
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
    holdsBar: true,
    soft: CRUISE.soft,
    start,
    frame,
    steer,
    felt,
    over() {
      going = fresh = false;
      held = 0;
    },
    text: () => `${to ? `${to.kind === 'lift' ? 'LIFT' : to.name} ${dist1(Math.max(0, to.d))} AHEAD` : 'ON GLIDE'} · TAP TO STOP`
  };
  SW.cruise = { CRUISE, on: () => SW.autopilot.is(cruise), to: () => to };
  SW.autopilot.modes.push(cruise);
  SW.tryouts.add(
    'cruise',
    'Fast glides',
    'full rope and pull in: the glider goes to the next good thermal by itself, time speeds up on the way, and the ride up starts there'
  );
})();
