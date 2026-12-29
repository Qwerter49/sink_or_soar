/* A long glide: the glider flies its best glide, and time runs slowly faster until something comes up. A mode of sim/autopilot.js, which hands the bar and
   the speed over and back.

   It starts by itself near cloud base (AIM.under), after CRUISE.calm s of straight flight with the hands quiet, CRUISE.high m or more over the ground, out of lift, with room for a long
     glide. Lower down only the speed goes up (sim/hands-off.js). A slow pull all the way in (CRUISE.rise) starts it at once; a strong one does not, and one that stops half way neither.
   The speed through the air (bestSpeed): the one that gets farthest over the ground for each m of height, with the wind and the sink or lift of the
     moment: faster into the wind and in sink, slower with the wind behind. The bar goes over to it and back to the hands softly (grip).
   Near cloud base (AIM.under) it turns gently toward the next big thermal cloud ahead, and holds on to it lower down too. A short push of the bar to a
     side goes over to the next cloud on that side; with none there it stays on its way. A long firm push makes the turn yours.
   Else the wings are yours. The sim speed eases down, and up again after it, in a thermal that lies on the path, in other lift, near a turnpoint, before the ground
   and the start of a race.
   It ends, slowing down first, in a real turn, when you push out or pull in hard, with a tap on the screen, when you stay in lift with the bar let out, or with the ground near
     (CRUISE.room, looking ahead along the path). After a tap or a push it does not start by itself again until you have been in lift. A bar that is
     still all the way in at the end makes no dive until it has been let out some (rest).

   With the switch 'guide' it also takes you to lift: it steers to the next good thermal (find) and the ride up starts there (sim/thermal-ride.js). After
     CRUISE.locks s the bar can be let go, and pushing out ends it. Which thermal: strong enough, still working when you get there, and with room to climb above
     the height at which you get there. The straighter ahead, the nearer and the stronger, the better. A turnpoint or goal counts as well. A firm turn is
     yours, and it then goes to what is ahead on the new course. It starts by the slow pull, or by
     picking 10x or 20x on a straight glide, not by itself.

   To tune it: CRUISE below. Uses: util/util.js, sim/autopilot.js, app/tryouts.js; in flight sim/flight-state.js, sim/flight.js (nearSink), sim/fast-time.js, sim/wind.js
     (windHere), sim/thermal-ride.js (may be missing), modes/rivals.js (coreAt), modes/xc.js, app/run-state.js (onTask), config/gliders.js, ui/settings.js, ui/hud.js
     (showFlash), world/engine-world.js. Test: tests/easy-soaring.cjs. */
(() => {
  'use strict';
  const CRUISE = {
    speed: 20, // the sim speed it goes up to
    soft: [0.65, 1.4], // 1/s, how gently: up (about 6 s to 20x) and down (sim/autopilot.js)
    brisk: [0.65, 2.2], // ...when the hands take over
    quick: [0.65, 7], // ...with a hill suddenly ahead
    // By itself:
    calm: 4, // s of real time of quiet straight flight...
    quiet: [0.15, 0.25], // ...with the bar this close to its middle, to the side and in or out,
    straight: 10 * DEG, // ...banked less than this,
    lift: 0.6, // ...in less lift than this, m/s,
    long: 60, // ...with so many s of the game to glide before the ground or a good thermal comes up
    grip: 1.8, // s in which the bar goes over to the best glide
    // The pull that starts it, by the bar, 0 .. 1 (all the way in)
    from: 0.15, // it begins here...
    full: 0.9, // ...and has to get here
    rise: [0.62, 0.34], // s of real time at least from the beginning, and from the half, to there (a finger that takes 1 s): a faster pull is a strong one
    hold: [0.15, 2.5], // s that it has to stay there [as a rule, on the keys]
    hard: [0.75, 0.35], // a pull this far in, within s of real time, takes over (a slower one goes on with the glide)
    bank: 25 * DEG, // a real turn takes over
    stay: [1.2, 2.5], // m/s of lift, and s of real time in it, that end it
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
    steer: [4, 0.5], // it corrects over this many s of the game, and at least this many real ones
    lean: [28 * DEG, 10 * DEG] // the most bank for that, at 1x and at 20x
  };
  // How a glide near cloud base aims at the next big cloud
  const AIM = {
    under: 500, // m under cloud base, or less: the glide starts by itself, and looks for one
    cloud: 300, // m under cloud base: a thermal that gets this high makes a cloud
    ahead: 35 * DEG, // how far to the side of the track it looks by itself...
    side: [6 * DEG, 150 * DEG], // ...and from the cloud it flew to, when you ask for the next one on a side
    lean: 9 * DEG, // the most bank by itself...
    rate: 16 * DEG, // ...and rad/s on the screen
    push: [0.2, 0.1], // bar to a side, for so many s of real time: the next cloud there
    firm: [0.5, 1.2] // the same: the turn is yours
  };
  const V = { x: 0, z: 0 }, // over the ground, m/s
    air = { x: 0, z: 0 },
    p = new V3();
  let to = null, // where to: { of, kind, name, x, z, r, w, d (m to the edge) }
    turn = 0, // rad/s of the game, averaged
    sinceLook = 1, // s of real time
    sinceAim = 1,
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
    fly = 0, // m/s: the speed it flies at now
    up = 0, // m/s: the lift (sink: under 0) around, averaged
    calm = 0, // s of real time of quiet straight flight
    off = false, // ended by hand: not again by itself before there was lift
    loose = false, // the bar is let out
    pulling = 0, // s of real time since it was
    grip = 0, // 0 .. 1: how much of the bar is the best glide's
    left = null, // { pace, grip } as it began to end
    turned = 0, // s of real time in a real turn
    inLift = 0, // s of real time
    ahead = Infinity, // s of the game to lift on the path (not guided)
    pushed = 0, // s of real time that the bar has been to a side, while it aims
    asked = false, // ...and that has picked another cloud
    chosen = false, // the hands picked the cloud
    firm = false, // it ended with the bar held to a side
    passed = '', // the cloud it has been to: not again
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
  // The speed through the air that gets farthest over the ground for each m of height, on the course of the moment (after track())
  const steady = {};
  function bestSpeed() {
    const over = Math.hypot(V.x, V.z) || 1,
      m = wind.mean(S.pos.y, steady),
      behind = (m.x * V.x + m.z * V.z) / over, // m/s of tail wind
      side = (m.x * V.z - m.z * V.x) / over,
      from = Math.max(V_STALL * 1.25, GL.vTrim * 0.92),
      to = pullSpeed(PULL_DIVE[0]),
      rise = clamp(up, -2.5, 1);
    let most = -Infinity,
      best = GL.vTrim;
    for (let n = 0; n <= 24; n++) {
      const v = lerp(from, to, n / 24),
        far = (Math.sqrt(Math.max(1, v * v - side * side)) + behind) / Math.max(0.25, nearSink(v) - rise);
      if (far > most) {
        most = far;
        best = v;
      }
    }
    return best;
  }
  // The bar that asks for v (commandedSpeed and pullSpeed, sim/flight.js, the other way round)
  function barFor(v) {
    if (v >= GL.vTrim) return Math.min(PULL_DIVE[0], clamp((v - GL.vTrim) / (GL.vMax - GL.vTrim), 0, 1) ** (1 / GL.pullE));
    const share = (GL.vTrim - v) / Math.max(0.1, GL.vTrim - GL.vSlow);
    let a = 0,
      b = 0.5;
    for (let n = 0; n < 10; n++) {
      const p = (a + b) / 2;
      if (p ** 0.7 * U.smooth(0, 0.3, p) < share) a = p;
      else b = p;
    }
    return -a;
  }
  /* The place to fly to, into `to`. aims: a big cloud only, for a glide that is not guided; dir: the next one to the left (-1) or right (1) of the one
     there is */
  function find(aims = false, dir = 0) {
    track();
    const v = fly,
      was = to;
    let cost = Infinity;
    const from = was ? aside(was.x, was.z) : 0,
      big = E.world.cloudBase - AIM.cloud;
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
      if (dir) {
        const step = near(aside(x, z) - from) * dir;
        if (same || d < 0 || step < AIM.side[0] || step > AIM.side[1] || step >= cost) return;
        cost = step;
        to = { of, kind, name, x, z, r, w, d };
        return;
      }
      if (!same && (d < CRUISE.least || a > (aims ? AIM.ahead : CRUISE.ahead))) return;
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
        if (t.w < CRUISE.good || (aims && (t.top < big || idOf(t) === passed))) continue;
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
    if (!aims && onTask() && SW.xc.started) {
      const tp = SW.xc.target();
      if (tp) weigh(tp, 'point', tp.isGoal ? 'GOAL' : tp.name, tp.x, tp.z, tp.r, 3);
    }
  }
  // s of the game until the path is room m over the ground, up to most
  function untilLow(most, room = CRUISE.room) {
    p.copy(S.pos);
    const down = Math.min(S.vel.y, -1);
    for (let t = 0; t < most; t += 4) {
      if (p.y - E.groundAt(p.x, p.z) < room) return t;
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
  // Is this a long glide with quiet hands? real: s since the last picture
  function onGlide(real, bank) {
    if (up > 1) off = false;
    const quiet = Math.abs(input.roll) < CRUISE.quiet[0] && Math.abs(input.pitch) < CRUISE.quiet[1] && bank < CRUISE.straight;
    calm =
      !off && quiet && (simSpeed === 1 || SW.handsOff.on()) && S.airT > 20 && S.pos.y > E.world.cloudBase - AIM.under && up < CRUISE.lift
        ? calm + real
        : 0;
    if (calm < CRUISE.calm) return false;
    calm -= 0.5; // (looks again in half a second)
    return untilLow(CRUISE.long) >= CRUISE.long && liftOnPath(track()) > CRUISE.long / 3;
  }
  function start({ fresh: picked, dt }) {
    const real = dt / (gamePace * simSpeed),
      pulled = pulledIn(real),
      guide = SW.tryouts.on('guide');
    axes();
    const bank = Math.abs(Math.atan2(-_r.y, _u.y)),
      speed = guide && picked >= 10 && bank < 15 * DEG;
    if (!SW.tryouts.on('cruise') || S.agl < CRUISE.high) {
      calm = 0;
      return 0;
    }
    track();
    if (!(speed || (pulled && bank < 60 * DEG) || (!guide && onGlide(real, bank)))) return 0;
    if (untilLow(20) < 20) return 0;
    to = null;
    pushed = 0;
    sinceAim = 1;
    asked = chosen = firm = false;
    fly = bestSpeed();
    guided = guide;
    if (guided) find();
    locked = speed;
    flown = out = held = calm = grip = turned = inLift = 0;
    slow = -1; // (the next one: after the bar was let out)
    mine = still = off = loose = false;
    going = true;
    return speed ? simSpeed : CRUISE.speed;
  }
  function end(text) {
    if (text) showFlash(text);
    if (going) left = { pace: SW.autopilot.pace(), grip };
    going = false;
    calm = 0;
    return 0;
  }
  // Is the bar finer than at 1x (sim/fast-time.js)?
  const fine = () => SW.fastTime.on() && !cruise.holdsBar;
  // Have the hands taken over? Any more than small corrections of a glide that only speeds up
  function handsOn(dt) {
    const { hands } = SW.autopilot;
    const far = CRUISE.hard[0] * (fine() ? 0.7 : 1);
    if (hands.pitch < CRUISE.quiet[1]) {
      loose = true;
      pulling = 0;
    } else pulling += dt;
    const strong = loose && hands.pitch > far && pulling < CRUISE.hard[1];
    if (hands.pitch > far) loose = false;
    turned = Math.abs(Math.atan2(-_r.y, _u.y)) > CRUISE.bank ? turned + dt : 0;
    return (turned > 0.25 && !to) || strong;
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
  /* A glide near cloud base: which cloud it flies to, and what the hands ask for. Returns true when they take the turn. dt: s of real time */
  function aim(dt, hands) {
    const side = Math.abs(hands.roll);
    if (to) {
      to.d = Math.hypot(to.x - S.pos.x, to.z - S.pos.z) - to.r;
      if (to.d < 0) {
        // there: what it is worth is up to you
        passed = to.of;
        to = null;
      }
    }
    if (to && side > AIM.push[0]) {
      pushed += dt;
      if (side > AIM.firm[0] && pushed > AIM.firm[1]) return true;
      if (!asked && pushed > AIM.push[1]) {
        const dir = Math.sign(hands.roll);
        asked = true;
        passed = '';
        const was = to;
        find(true, dir);
        if (to) {
          chosen = true;
          showFlash(`NEXT CLOUD ${dir < 0 ? 'LEFT' : 'RIGHT'} · ${dist1(Math.max(0, to.d))}`);
        } else {
          to = was;
          showFlash(`NO CLOUD IN REACH TO THE ${dir < 0 ? 'LEFT' : 'RIGHT'}`);
        }
      }
      return false;
    }
    if (side < CRUISE.quiet[0]) {
      pushed = 0;
      asked = false;
    }
    if (side > CRUISE.quiet[0]) return false; // (your own turn: it looks again after it)
    if ((sinceAim += dt) < 0.5) return false;
    sinceAim = 0;
    if (!to) chosen = false;
    if (to || S.pos.y > E.world.cloudBase - AIM.under) find(true);
    return false;
  }
  // The most speed for a glide that only speeds up, by what lies ahead
  function plain(dt, over, room) {
    if ((sinceLook += dt) > 0.15) {
      sinceLook = 0;
      ahead = liftOnPath(over);
    } else ahead -= dt * gamePace * SW.autopilot.pace();
    let k = up > CRUISE.stay[0] ? 1 : Math.max(1, ahead / room);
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
    fly += (bestSpeed() - fly) * Math.min(1, dt / 1.5);
    inLift = loose && up > CRUISE.stay[0] && now < 3 ? inLift + dt : 0;
    if (!guided && aim(dt, hands)) {
      cruise.soft = CRUISE.quick; // (the bar is held to a side: no turns at high speed)
      to = null;
      firm = true;
      return end();
    }
    if (!guided && handsOn(dt)) {
      cruise.soft = CRUISE.brisk;
      return end();
    }
    if (!guided && inLift > CRUISE.stay[1]) return end();
    if (guided && flown > CRUISE.locks) locked = true;
    out = hands.pitch < -0.35 * (fine() ? 0.6 : 1) ? out + dt : 0;
    if (out > 0.3) {
      cruise.soft = CRUISE.quick;
      off = true;
    }
    if (out > 0.3 || (guided && !locked && hands.pitch < CRUISE.out)) return end();
    const was = mine;
    mine = Math.abs(hands.roll) > CRUISE.turning;
    if (guided && mine) to = null;
    if (!guided) {
      // (aim() has done it)
    } else if ((sinceLook += dt) > 0.4 || (was && !mine)) {
      sinceLook = 0;
      if (!mine) find();
    } else if (to) to.d = Math.hypot(to.x - S.pos.x, to.z - S.pos.z) - to.r;
    const over = track(),
      room = CRUISE.slow * gamePace; // s of the game at 1x that CRUISE.slow is
    let k = guided ? cap : plain(dt, over, room);
    if (to && !guided) k = Math.min(k, Math.max(1, to.d / over / room));
    else if (to) {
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
    const pace = SW.autopilot.pace();
    axes();
    track();
    if (going) grip = Math.min(1, flown / CRUISE.grip);
    else grip = left.grip * clamp(Math.log(pace / 1.15) / Math.log(Math.max(1.5, left.pace) / 1.15), 0, 1);
    if (!going) {
      // slowing down, in your hands: no dive, and no stall while time still runs fast
      rest(0);
      if (pace > 2) input.pitch = Math.max(input.pitch, -0.15);
      if (firm) input.roll *= Math.min(1, 1.5 / pace);
    }
    input.pitch = lerp(input.pitch, barFor(fly), U.smooth(0, 1, grip));
    if (!going) return;
    if (!to && (mine || !guided)) return;
    const own = lerp(CRUISE.lean[0], CRUISE.lean[1], clamp((pace - 1) / 19, 0, 1)),
      most = guided || chosen ? own : Math.min(own, AIM.lean, Math.atan((AIM.rate * Math.max(S.v, 7)) / (pace * gamePace * G * TURN))),
      over = Math.max(CRUISE.steer[0], CRUISE.steer[1] * pace * gamePace),
      bank = Math.atan2(-_r.y, _u.y),
      full = simpleCtl() && !GL.tame ? 80 * DEG : GL.bankMax,
      level = to ? clamp((aside(to.x, to.z) / over) * (Math.max(S.v, 7) / (G * TURN)), -most, most) : 0;
    input.roll = clamp((level + (level - bank)) / full, -1, 1);
  }
  function felt(h) {
    if (S.airT < 20) {
      // a new flight
      up = 0;
      off = false;
      passed = '';
    }
    up += ((S.lift - up) * Math.min(h, 1)) / Math.max(8, 2 * SW.autopilot.pace());
    turn += ((-G * _r.y * TURN) / Math.max(S.v, 7)) * h - turn * Math.min(1, h);
  }
  const cruise = {
    exact: true,
    get holdsBar() {
      return guided || !!to; // (else the bar is as fine at 10x and 20x as without this)
    },
    soft: CRUISE.soft,
    start,
    frame,
    steer,
    felt,
    rest,
    tap() {
      off = true;
      still = SW.autopilot.hands.pitch > 0.3;
      rested = 0;
      cruise.soft = CRUISE.brisk;
      end();
    },
    over(byPlayer, tap) {
      if (tap) off = true;
      if (going) still = SW.autopilot.hands.pitch > 0.3;
      rested = 0;
      going = false;
      slow = -1;
      calm = 0;
    },
    text: () =>
      `${to ? `${to.kind !== 'lift' ? to.name : guided ? 'LIFT' : 'CLOUD'} ${dist1(Math.max(0, to.d))} AHEAD` : 'BEST GLIDE'} · TAP TO STOP`
  };
  SW.cruise = { CRUISE, AIM, ahead: { track, untilLow, plain, V }, fly: () => fly, on: () => SW.autopilot.is(cruise), to: () => to };
  SW.autopilot.modes.push(cruise);
  SW.tryouts.add(
    'cruise',
    'Fast glides',
    'near cloud base, hands off, the glider flies its best glide to the next big cloud and time speeds up; a push to a side picks the next cloud there. Anywhere high a slow pull all the way in starts it',
    true,
    true
  );
  SW.tryouts.add(
    'guide',
    'Glides take you to lift',
    'the fast glide also steers to the next good thermal, and the ride up starts there',
    false,
    true
  );
})();
