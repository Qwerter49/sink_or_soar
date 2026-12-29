/* Along a ridge: fly in its lift for a while and time runs slowly faster, with a light hand on the bar that keeps you in front of the cliff. A mode of
   sim/autopilot.js, which hands the bar and the speed over and back.

   It starts by itself after RUN.after s along a ridge: in its lift, with more of it ahead (lookAhead).
   The line: from the glider on, RUN.step m at a time, to wherever the ridge lift is best near the course (worth): out in front of the edge, clear of the
     ground, not over the flat top or in the sink behind it. So it bends with the ridge.
   The bar stays yours, unlike on a thermal ride: what your hands do counts, and with them off the glider follows the line. Drifting or steering a
     little toward the back of the cliff is held back (RUN.guard). A firm turn that way is yours, to land on top. The pull is yours alone.
   The speed: up to RUN.speed, less in a turn, where the ridge or its lift ends ahead, and close to the ground.
   A tap on the screen ends it, until you have left the ridge's lift for a while. It also ends when you fly away from the ridge or turn round (it starts again along the new way), and when a thermal ride or a glide starts, which go before it.

   To tune it: RUN below. Uses: util/util.js, sim/autopilot.js, app/tryouts.js; in flight world/ridge-lift.js (inst), sim/flight-state.js, sim/wind.js (windHere),
     config/gliders.js, ui/settings.js (simpleCtl), ui/hud.js (showFlash), world/engine-world.js. Test: tests/easy-soaring.cjs. */
(() => {
  'use strict';
  const RUN = {
    after: 4, // s of real time along the ridge before it starts
    speed: 10, // the most sim speed
    soft: [0.6, 1.8], // 1/s, how gently: up (about 5 s) and down (sim/autopilot.js)
    quick: [0.6, 7], // ...and with the ground suddenly ahead
    lift: 0.3, // m/s of ridge lift: less is no ridge
    step: 80, // m between the points of the line...
    steps: 8, // ...and how many
    gap: 2, // so many of them may be without lift
    side: [-80, -40, 0, 40, 80], // m: how far to the side it may go from one to the next
    along: 60 * DEG, // a course this close to the ridge's is along it...
    away: 80 * DEG, // ...and one farther off than this has left it
    clear: 45, // m over the ground that it keeps where it can
    aim: [100, 9], // it steers for the point this many m ahead, or this many s of the game
    bank: [22 * DEG, 12 * DEG], // the most bank for that, at 1x and at 10x
    hands: 1.6, // the bar moved by 1 / this: the line does not count any more...
    firm: 0.6, // but steering toward the back of the cliff counts little, unless it is as firm as this...
    guard: 12 * DEG, // ...and next to nothing this far off the line
    low: 18, // m over the ground or the trees: a path that comes this close slows it down
    slow: 2, // s of real time: the speed falls to about a third in this time toward the end of the ridge
    turn: 40 * DEG // rad/s on the screen: a turn faster than this slows it down
  };
  const V = { x: 0, z: 0 },
    air = { x: 0, z: 0 },
    p = new V3(),
    aim = { x: 0, z: 0 };
  let here = 0, // s of real time along the ridge
    gone = 0, // s of real time without it
    turn = 0, // rad/s of the game, averaged
    sinceLook = 1, // s of real time
    good = 0, // m of ridge ahead
    tapped = false, // ended by a tap: not again before the glider has left the ridge's lift
    noLift = 0, // s of real time out of it
    way = 0; // rad: the course along the ridge

  const ridge = () => SW.ridgeLift && E.world && SW.ridgeLift.inst[E.world.key];
  const near = a => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
  function track() {
    windHere(S.pos, air);
    V.x = S.vel.x + air.x * S.gradK;
    V.z = S.vel.z + air.z * S.gradK;
    return Math.max(3, Math.hypot(V.x, V.z));
  }
  // How good (x, z) is at the glider's height, m/s: the lift there, less for what is bad about the place
  function worth(R, x, z) {
    const ground = E.groundAt(x, z),
      { top } = R.sample(x, z), // the edge's height
      { lift, sink, lee, shadow } = R.info(p.set(x, S.pos.y, z)),
      onTop = U.smooth(top - 60, top - 10, ground);
    return lift - 2 * sink - 1.5 * Math.max(lee, shadow) - 0.6 * onTop - 0.06 * Math.max(0, RUN.clear - (S.pos.y - ground));
  }
  // Which way the ridge goes on, as a course (rad): across the wind that blows onto it, the way the glider flies, and then as the line has found it
  function newWay() {
    const c = Math.atan2(V.x, -V.z),
      a = Math.atan2(air.z, air.x);
    way = Math.cos(a - c) >= 0 ? a : a + Math.PI;
  }
  // The line along the ridge from here: how many m of it are good, with the point to steer for in aim
  function lookAhead(R) {
    const far = clamp((RUN.aim[1] * track()) / 2, RUN.aim[0], RUN.step * 3),
      { x: x0, z: z0 } = S.pos;
    let x = x0,
      z = z0,
      dir = way,
      ok = 0,
      gap = 0,
      done = false;
    aim.x = x + Math.sin(dir) * far;
    aim.z = z - Math.cos(dir) * far;
    if (Math.abs(near(way - Math.atan2(V.x, -V.z))) > RUN.away) return 0;
    for (let n = 1; n <= RUN.steps; n++) {
      const sin = Math.sin(dir),
        cos = Math.cos(dir),
        ax = x + sin * RUN.step,
        az = z - cos * RUN.step;
      // between the best place to the side and its neighbors, by how good each is: so it does not jump from one to another
      let sum = 0,
        off = 0,
        best = -9;
      for (const a of RUN.side) {
        const w = worth(R, ax + cos * a, az + sin * a),
          share = Math.exp(w * 6);
        sum += share;
        off += share * a;
        best = Math.max(best, w);
      }
      if (best < RUN.lift * 0.3) {
        // a gap in the lift: straight across, if it goes on soon after
        if (++gap > RUN.gap) break;
        x = ax;
        z = az;
        continue;
      }
      gap = 0;
      ok = n;
      off /= sum;
      x = ax + cos * off;
      z = az + sin * off;
      dir += 0.3 * Math.atan2(off, RUN.step);
      if (!done && n * RUN.step >= far) {
        aim.x = x;
        aim.z = z;
        done = true;
      }
    }
    if (ok > 2) way += 0.05 * near(Math.atan2(x - x0, -(z - z0)) - way);
    return ok * RUN.step;
  }
  // s of the game until the path, bending as now, comes RUN.low close to the ground or the trees, up to most
  function untilLow(most) {
    const step = 0.5,
      c = Math.cos(turn * step),
      s = Math.sin(turn * step);
    let vx = V.x,
      vz = V.z;
    p.copy(S.pos);
    const least = Math.min(RUN.low, 0.6 * S.agl);
    for (let t = 0; t < most; t += step) {
      if (Math.min(p.y - E.groundAt(p.x, p.z), E.treeClear(p)) < least) return t;
      p.x += vx * step;
      p.z += vz * step;
      p.y += Math.min(S.vel.y, 0) * step;
      [vx, vz] = [vx * c - vz * s, vx * s + vz * c];
    }
    return most;
  }

  function start({ dt }) {
    const real = dt / (gamePace * simSpeed),
      R = ridge();
    if (!R || !SW.tryouts.on('ridge') || S.airT < 12 || S.agl < 30 || Math.abs(turn) > 0.25) {
      here = 0;
      if (S.airT < 12) tapped = false; // (another flight)
      return 0;
    }
    if ((sinceLook += real) < 0.25) return 0;
    const lift = R.info(p.copy(S.pos)).lift;
    if (here <= 0) {
      track();
      newWay();
    }
    noLift = lift > RUN.lift / 2 ? 0 : noLift + sinceLook;
    if (noLift > 3) tapped = false;
    good = !tapped && lift > RUN.lift && Math.abs(near(way - Math.atan2(V.x, -V.z))) < RUN.along ? lookAhead(R) : 0;
    here = good >= RUN.step * 3 ? here + sinceLook : 0;
    sinceLook = 0;
    if (here < RUN.after) return 0;
    gone = here = 0;
    return simSpeed > 1 && !SW.handsOff.on() ? simSpeed : RUN.speed;
  }
  function frame(dt, now, cap) {
    const R = ridge();
    if (!R) return 'stop';
    if ((sinceLook += dt) > 0.15) {
      sinceLook = 0;
      good = lookAhead(R);
    }
    gone = good < RUN.step * 1.5 || S.agl < 25 ? gone + dt : 0;
    if (gone > 1.5) return 0;
    const over = track(),
      room = RUN.slow * gamePace, // s of the game at 1x that RUN.slow is
      low = untilLow(Math.min(cap * room, 40)) / room,
      ahead = good >= (RUN.steps - RUN.gap) * RUN.step ? cap : good / over / room;
    run.soft = low < 0.7 * now && low < cap ? RUN.quick : RUN.soft;
    return Math.max(1, Math.min(cap, low >= 40 / room ? cap : low, ahead, RUN.turn / (Math.abs(turn) * gamePace + 1e-6)));
  }
  function steer() {
    axes();
    const over = track(),
      pace = SW.autopilot.pace(),
      a = near(Math.atan2(aim.x - S.pos.x, -(aim.z - S.pos.z)) - Math.atan2(V.x, -V.z)), // to the line, rad, + to the right
      most = lerp(RUN.bank[0], RUN.bank[1], clamp((pace - 1) / 9, 0, 1)),
      secs = Math.max(RUN.aim[0] / over / 2, 0.5 * pace * gamePace),
      want = clamp((a / secs) * (Math.max(S.v, 7) / (G * TURN)), -most, most),
      bank = Math.atan2(-_r.y, _u.y),
      full = simpleCtl() && !GL.tame ? 80 * DEG : GL.bankMax,
      line = (want + (want - bank)) / full;
    const hands = input.roll,
      firm = Math.abs(hands) > RUN.firm,
      back = Math.sign(V.z * -air.x + V.x * air.z), // the side of the track that lies downwind, 1 right
      behind = !firm && hands * back > 0 && hands * a < 0; // toward the back of the cliff, off the line
    if (behind) input.roll = hands * lerp(0.5, 0.05, clamp(Math.abs(a) / RUN.guard, 0, 1)) + line;
    else input.roll = hands + line * Math.max(0, 1 - Math.abs(hands) * RUN.hands);
    input.roll = clamp(input.roll, -1, 1);
  }
  function felt(h) {
    turn += ((-G * _r.y * TURN) / Math.max(S.v, 7) - turn) * Math.min(1, h);
  }
  const run = {
    holdsBar: true,
    exact: true,
    yields: true,
    soft: RUN.soft,
    start,
    frame,
    steer,
    felt,
    over(byPlayer, tap) {
      here = 0;
      if (tap) tapped = true;
    },
    text: () => 'ALONG THE RIDGE · TAP TO STOP'
  };
  SW.ridgeRun = { RUN, on: () => SW.autopilot.is(run), good: () => good };
  SW.autopilot.modes.push(run); // (after the others)
  SW.tryouts.add(
    'ridge',
    'Ridge running',
    'fly along a ridge for a while and time speeds up, with a light hand that keeps you from drifting behind the cliff',
    { career: 'vario' }
  );
})();
