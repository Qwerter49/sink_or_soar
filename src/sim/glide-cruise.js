/* The glide between two climbs: high up, time runs faster toward the next good thermal ahead and is back at 1x when it is near. A mode of
   sim/autopilot.js, which hands the speed over and back.

   Which thermal: the one that you fly toward (find): inside CRUISE.ahead of your track, within glide, strong enough, and tall enough to be marked by its
   cloud. The straighter ahead, the nearer and the stronger, the better. On a cross-country task the next turnpoint or goal counts as well. It looks again all
   the time, so when you turn toward another one, that is the next one.
   The hands: the bar stays yours. With it let go, the glider corrects gently toward the thermal, wind and all. While you turn, the speed goes down so that
   you see what you do, and in a real turn it ends.

   It starts
     - by itself, after CRUISE.calm s of straight flight, CRUISE.high m over the ground, out of the lift, with something ahead that is worth the time
     - at once when you pick a sim speed on such a glide, up to that speed and also with nothing ahead.
   It ends, slowing down over the last stretch, at the edge of the thermal or the turnpoint, in any other good lift on the way, before the ground
   comes near (CRUISE.room, looking ahead along the path) and before the start of a race. After the lit speed or its button was tapped it does not start again by
   itself until you have circled in a thermal or picked a speed.

   To tune it: CRUISE below. Uses: util/util.js, sim/autopilot.js, app/tryouts.js; in flight sim/flight-state.js, sim/wind.js (windHere), modes/rivals.js (coreAt), modes/xc.js,
     app/run-state.js (onTask), sim/coring.js, config/gliders.js, ui/settings.js, ui/hud.js (showFlash), world/engine-world.js. Test: tests/easy-soaring.cjs. */
(() => {
  'use strict';
  const CRUISE = {
    speed: 20, // the sim speed it goes up to when it started by itself
    calm: 3, // s of real time of straight flight first...
    straight: 10 * DEG, // ...banked less than this
    high: 300, // m over the ground to start
    room: 200, // m over the ground where it ends
    ahead: 28 * DEG, // how far to the side of your track it looks
    best: 12 * DEG, // a thermal this far to the side counts as twice as far away
    good: 1.8, // m/s: a thermal worth flying to
    least: 450, // m: one nearer than this (to its edge) is no reason to start
    edge: 120, // m from the edge of the thermal: there it is back at 1x
    lift: 1.2, // m/s, averaged over 3 s: lift on the way that ends it
    slow: 1.8, // s of real time before something comes up: it starts to slow down
    turn: 60 * DEG, // rad/s on the screen: a turn faster than this slows it down
    bank: 28 * DEG, // a real turn: it ends
    steer: [5, 0.5], // it corrects over this many s of the game, and at least this many real ones
    most: 8 * DEG // of bank for that
  };
  const V = { x: 0, z: 0 }, // over the ground, m/s
    air = { x: 0, z: 0 },
    p = new V3();
  let to = null, // where to: { of, kind, name, x, z, r, w, d (m to the edge) }
    lift = 0, // m/s, averaged over 3 s
    turn = 0, // rad/s of the game, averaged
    calm = 0, // s of real straight flight
    sinceLook = 1, // s of real time
    off = false, // the player stopped it
    hush = 0, // s of real time with the hands off
    told = null; // the thermal it brought you to last

  function track() {
    windHere(S.pos, air);
    V.x = S.vel.x + air.x * S.gradK;
    V.z = S.vel.z + air.z * S.gradK;
    return Math.max(3, Math.hypot(V.x, V.z));
  }
  const near = a => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
  // How far to the right of the track (x, z) lies, rad
  const aside = (x, z) => near(Math.atan2(x - S.pos.x, -(z - S.pos.z)) - Math.atan2(V.x, -V.z));
  function find() {
    const over = track(),
      base = (E.world && E.world.cloudBase) || 1829,
      ratio = (0.8 * over) / Math.max(0.6, GL.vTrim * (GL.pa / GL.vTrim ** 2 + GL.pb * GL.vTrim ** 2)), // m along for each m down
      was = to;
    let cost = Infinity;
    to = null;
    const weigh = (of, kind, name, x, z, r, w) => {
      const d = Math.hypot(x - S.pos.x, z - S.pos.z) - r,
        a = Math.abs(aside(x, z));
      if (d < 0 || a > CRUISE.ahead) return;
      let c = (d + 300) * (1 + (a / CRUISE.best) ** 2) * (3 / (1.5 + Math.min(w, 4)));
      if (was && was.of === of) c *= 0.7; // (it does not waver between two)
      if (c >= cost) return;
      cost = c;
      to = { of, kind, name, x, z, r, w, d };
    };
    if (E.world.rivalThermals)
      for (const t of E.world.rivalThermals(wind.t)) {
        if (t.w < CRUISE.good || t.top < base - 320 || S.pos.y > t.top - 150 || (t.ymin && S.pos.y < t.ymin + 50)) continue;
        const [x, z] = SW.rivals.coreAt(t, S.pos.y),
          id = `${Math.round(t.x)},${Math.round(t.z)}`;
        if (id === told || Math.hypot(x - S.pos.x, z - S.pos.z) > (S.pos.y - E.groundAt(x, z) - 100) * ratio) continue; // (out of glide)
        weigh(id, 'lift', '', x, z, t.r + CRUISE.edge, t.w);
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
  const secs = () => (to ? to.d / track() : Infinity); // of the game, to its edge

  function start({ fresh, dt }) {
    const real = dt / (gamePace * simSpeed);
    if (SW.coring.held() > 0.5) off = false;
    if (fresh > 1) off = false;
    axes();
    const level = Math.abs(Math.atan2(-_r.y, _u.y)) < CRUISE.straight;
    if (!SW.tryouts.on('cruise') || S.agl < CRUISE.high || !level || lift > 0.7 * CRUISE.lift || S.airT < 15) {
      calm = 0;
      return 0;
    }
    calm += real;
    const picked = simSpeed > 1;
    if (!picked && (off || calm < CRUISE.calm)) return 0;
    if ((sinceLook += real) < 0.4 && !fresh) return 0;
    sinceLook = 0;
    find();
    track();
    if (untilLow(40) < 40) return 0;
    if (!picked && (!to || to.d < CRUISE.least)) return 0;
    hush = 0;
    if (to) showFlash(to.kind === 'lift' ? 'ON GLIDE · LIFT AHEAD' : `ON GLIDE · ${to.name}`);
    return picked ? simSpeed : CRUISE.speed;
  }
  // What ends it is said once, and it is over
  function end(text) {
    showFlash(text);
    if (to && to.kind === 'lift') told = to.of;
    return 0;
  }
  function frame(dt, now, cap) {
    const { hands } = SW.autopilot,
      room = CRUISE.slow * gamePace; // s of the game at 1x in which it slows down
    axes();
    if (Math.abs(Math.atan2(-_r.y, _u.y)) > CRUISE.bank) return end('NORMAL SPEED · TURNING');
    hush = Math.abs(hands.roll) < 0.02 ? hush + dt : 0;
    if ((sinceLook += dt) > 0.4) {
      sinceLook = 0;
      find();
    } else if (to) to.d = Math.hypot(to.x - S.pos.x, to.z - S.pos.z) - to.r;
    if (lift > CRUISE.lift) return end('LIFT HERE');
    let k = cap;
    if (to) {
      const s = secs();
      if (s < room) return end(to.kind === 'lift' ? `GOOD LIFT AHEAD · ${vzS(to.w)}` : `${to.name} AHEAD`);
      k = Math.min(k, s / room);
    }
    track();
    const low = untilLow(cap * room);
    if (low < room) return end('NORMAL SPEED · GROUND BELOW');
    k = Math.min(k, low / room);
    if (onTask() && !SW.xc.started) {
      const s = SW.xc.START_T - elapsed;
      if (s < room) return end('THE START IS NEAR');
      k = Math.min(k, s / room);
    }
    return Math.max(1, Math.min(k, CRUISE.turn / (Math.abs(turn) * gamePace + 1e-6)));
  }
  function steer() {
    if (!to || hush < 0.5) return;
    const a = aside(to.x, to.z),
      over = Math.max(CRUISE.steer[0], CRUISE.steer[1] * simSpeed * gamePace),
      want = clamp((a / over) * (Math.max(S.v, 7) / (G * TURN)), -CRUISE.most, CRUISE.most),
      bank = Math.atan2(-_r.y, _u.y),
      full = simpleCtl() && !GL.tame ? 80 * DEG : GL.bankMax;
    input.roll = clamp((want + (want - bank)) / full, -1, 1);
  }
  function felt(h) {
    lift += ((S.lift - lift) * Math.min(1, h)) / 3;
    turn += ((-G * _r.y * TURN) / Math.max(S.v, 7)) * h - turn * Math.min(1, h);
  }
  const cruise = {
    start,
    frame,
    steer(h) {
      axes();
      track();
      steer(h);
    },
    felt,
    over(byPlayer) {
      calm = 0;
      if (byPlayer) off = true;
    },
    text: () => `${to ? `${to.kind === 'lift' ? 'LIFT' : to.name} ${dist1(Math.max(0, to.d))} AHEAD` : 'ON GLIDE'} · TAP TO STOP`
  };
  SW.cruise = { CRUISE, on: () => SW.autopilot.is(cruise), to: () => to };
  SW.autopilot.modes.push(cruise);
  SW.tryouts.add(
    'cruise',
    'Fast glides',
    'high up, time speeds up toward the next good thermal ahead and slows down for it, for other lift, a turnpoint or the ground'
  );
})();
