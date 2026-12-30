/* The swoop assist: diving past a slope, treetops, a building or a cable, the glider skims it instead of clipping it.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, app/run-state.js, sim/flight-state.js, config/gliders.js, sim/landing.js, sim/wingover.js, sim/autopilot.js.
   Used by: sim/flight.js (step).

   How it works. With speed to spare, the wing's own path is looked up a good second ahead: its speed, and the turn or pull-up the pilot is
   already in. If the wing would pass closer than CLEAR to something, the smallest shift of the path that keeps it clear is looked for (up,
   to the sides, between, or down), and the course bends that way just hard enough to get there in time. The pilot flies on: the bar, the speed and
   the nose's own way back to where the bar holds it are untouched, and a pilot who pulls out in time gets no help at all.
   Head on stays a crash: the path is never shifted by more than the last of SHIFTS, and the course is never bent more than BEND off the one flown.
   It has to stay unnoticed: a pilot who feels it has too much of it. Turn RATE_MOST and BEND down first.
   Off: at trim speed or slower, upright, stalled, in a loop or wingover, for the first seconds after the launch, at the training hills, on
   tow, on the autopilot, above 2x, and for the ground of a landing area (sim/ground-effect.js rounds out there). */
'use strict';
SW.swoopAssist = (() => {
  const FAST = [1.1, 1.3], // x trim speed: none .. all of it
    AFTER = [8, 10], // s after take-off: none .. all of it
    // s ahead where the path is looked up. Close together: a treetop is only 2 m wide
    AHEAD = [0.12, 0.24, 0.37, 0.5, 0.65, 0.8, 1, 1.25],
    OPEN = 12, // m: this much round the middle of the wing, and the tips need no look
    CLEAR = 1.6, // m between the wing and what it skims
    SHIFTS = [1.2, 2.5, 4, 5.5], // m: shifts of the path that are tried; needing more is head on
    BEND = [10 * DEG, 16 * DEG], // how far the course is bent off the one flown: from here the help fades .. and is gone
    RATE_MOST = 0.5, // rad/s: the quickest bend
    EASE = [0.1, 0.25], // s: the bend comes in over this, and goes over this
    TOUCH = 0.6, // m: closer than this the air holds the wing off...
    TOUCH_MOST = 3; // m/s: ...by at most this
  const hull = [new V3(), new V3(), new V3(), new V3(), new V3(), new V3()], // the middle of the wing, the pilot, the wingtips, half way to the tips; from S.pos
    MARGIN = [0.1, 0.4, 0.1, 0.1, 0.1, 0.1], // m (as in sim/collision.js)
    WAYS = [
      [0, 1],
      [-0.7, 0.7],
      [0.7, 0.7],
      [-1, 0],
      [1, 0],
      [0, -1] // (under a cable or a branch, not over a landing area)
    ]; // ways to shift the path: right, up
  const vel = new V3(), // m/s over the ground
    own = new V3(), // m/s2: the turn or pull-up that the pilot flies
    was = new V3(), // the direction of travel a step ago
    bendV = new V3(), // rad/s, as a change of direction: the help
    want = new V3(),
    best = new V3(),
    right = new V3(),
    up = new V3(0, 1, 0),
    way = new V3(),
    at = new V3(),
    p = new V3(),
    axis = new V3(),
    q = new Q();
  let bent = 0, // rad: how far the course is bent now
    fresh = true, // no last step to compare with
    ground = true; // the ground counts (not over a landing area)
  // The room round the wing with its middle at c, m.
  function room(c) {
    let least = 1e9;
    for (let i = 0; i < 6; i++) {
      p.addVectors(c, hull[i]);
      if (ground) least = Math.min(least, p.y - E.groundAt(p.x, p.z) - MARGIN[i]);
      least = Math.min(least, E.treeClear(p) - MARGIN[i], E.boxClear(p) - 0.2, E.cableClear(p));
      if (i === 0 && least > OPEN) return least;
    }
    return least;
  }
  const ahead = t =>
    at
      .copy(S.pos)
      .addScaledVector(vel, t)
      .addScaledVector(own, 0.5 * t * t);
  // The smallest shift that keeps the wing clear t s ahead: its length, the way in best. 0: clear as it is, Infinity: head on.
  function shift(t) {
    const now = room(ahead(t));
    if (now >= CLEAR) return 0;
    let least = Infinity;
    for (const [r, u] of WAYS) {
      if (u < 0 && !r && !ground) continue;
      way.set(0, 0, 0).addScaledVector(right, r).addScaledVector(up, u).normalize();
      let before = now,
        from = 0;
      for (const s of SHIFTS) {
        if (from >= least) break;
        const d = room(ahead(t).addScaledVector(way, s));
        if (d >= CLEAR) {
          const need = from + (s - from) * clamp((CLEAR - before) / (d - before), 0, 1);
          if (need < least) {
            least = need;
            best.copy(way);
          }
          break;
        }
        if (now > 0 && d < now) break; // (it would pass as it is: never shift it through the thing)
        before = d;
        from = s;
      }
    }
    return least;
  }
  const on = woOn =>
    state === 'flying' &&
    !S.upright &&
    !S.stalled &&
    !S.loopOn &&
    !S.rollOn &&
    !woOn &&
    !S.missing &&
    simSpeed <= 2 &&
    !staysUpright() &&
    !SW.autopilot.on() &&
    !(SW.tow && SW.tow.on);
  function reset() {
    fresh = true;
    bent = 0;
    bendV.set(0, 0, 0);
    own.set(0, 0, 0);
  }
  // Once a step, after the wing has turned: bends the course (the wing and its direction of travel together).
  function step(dt, woOn) {
    const k = on(woOn) ? U.smooth(GL.vTrim * FAST[0], GL.vTrim * FAST[1], S.v) * (S.ldT0 ? U.smooth(AFTER[0], AFTER[1], S.airT) : 1) : 0;
    if (!(k > 0 && dt > 0)) {
      reset();
      return;
    }
    if (fresh) was.copy(S.vdir);
    fresh = false;
    // the pilot's own turn (the help of the step before is not in it: was is taken after that)
    way
      .subVectors(S.vdir, was)
      .multiplyScalar(S.v / dt)
      .clampLength(0, 15);
    own.lerp(way, 1 - Math.exp(-dt / 0.1));
    vel.copy(S.vel);
    vel.x += _carry.x;
    vel.z += _carry.z;
    hull[1].copy(_u).multiplyScalar(-1.55);
    hull[2].copy(_r).multiplyScalar(SPAN);
    hull[3].copy(_r).multiplyScalar(-SPAN);
    hull[4].copy(_r).multiplyScalar(SPAN * 0.5);
    hull[5].copy(_r).multiplyScalar(-SPAN * 0.5);
    right.set(-S.vdir.z, 0, S.vdir.x).normalize();
    ground = !landArea();
    const left = 1 - U.smooth(BEND[0], BEND[1], bent);
    want.set(0, 0, 0);
    let most = 0;
    for (const t of AHEAD) {
      const s = shift(t);
      if (s === Infinity) break; // (nothing past it matters)
      const rate = (2 * s) / (t * t) / S.v;
      if (rate > most) {
        most = rate;
        want.copy(best);
      }
    }
    want.multiplyScalar(Math.min(most, RATE_MOST) * k * left);
    bendV.lerp(want, 1 - Math.exp(-dt / (want.lengthSq() > bendV.lengthSq() ? EASE[0] : EASE[1])));
    const rate = bendV.length();
    bent = Math.max(0, bent + (rate - GL.pGain * 0.5 * bent) * dt); // (the bar brings the nose back meanwhile)
    if (rate > 1e-4) {
      axis.crossVectors(S.vdir, bendV);
      const l = axis.length();
      if (l > 1e-6) {
        q.setFromAxisAngle(axis.divideScalar(l), rate * dt);
        S.q.premultiply(q).normalize();
        S.vdir.applyQuaternion(q);
        axes();
      }
    }
    // a last bit of air between the wing and what it skims
    if (most > 0 && left > 0) {
      const near = room(at.copy(S.pos));
      if (near < TOUCH && want.lengthSq() > 0)
        S.pos.addScaledVector(way.copy(want).normalize(), Math.min(TOUCH_MOST, (TOUCH - near) * 8) * k * left * dt);
    }
    was.copy(S.vdir);
  }
  return { step, reset, bent: () => bent };
})();
