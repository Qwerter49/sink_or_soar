/* Golden Hour: a pilot that flies the course by itself. It is how the course and the balance are tested (tests/playtest/golden.cjs flies whole
   runs with it and reports where the daylight ran out), and it can fly behind the start screen.
     SW.golden.bot.on        fly now (it takes the controls after the player's own are read)
     SW.golden.bot.skill     0 .. 1: how well it flies: how far ahead it looks, how hard it banks, how far it wanders off its line, whether it
                             goes for rings (from 0.4), how soon it spends a boost. 0.3 is a first-time player, 0.6 a regular, 0.9 a good one
   How it flies: it aims at the nearest light of the trail that is still ahead, or at the trail's own line when there is none near, banks toward it in proportion to how far off its heading is, pulls in when the aim is below its
   glide and eases out when it is above, and spends a boost as soon as it has one and is not climbing in a thermal.
   It wraps readInput (input/devices.js), which runs unchanged while the bot is off.
   Uses: golden/core.js, course.js, rules.js, input/devices.js, input/input-state.js. Used by: tests/playtest/golden.cjs. */
'use strict';
(() => {
  const GH = SW.golden,
    { clamp } = SW.util;
  const bot = (GH.bot = { on: false, skill: 0.8, aim: null, log: [], touches: [] });
  const _p = {},
    _r = new THREE.Vector3(),
    _u = new THREE.Vector3();
  let from = 0, // the first light that may still be ahead
    held = 0; // s (about) that a boost has been waiting
  GH.on('runStart', () => {
    from = 0;
    bot.log.length = bot.touches.length = 0;
    for (const l of GH.course.lights) l.skip = false;
  });
  // Where it touched the mountain (or sank away), and what it was flying to: how a test finds the places where the trail is too tight.
  const touched = kind => () => {
    const run = GH.run,
      to = bot.aim || {};
    bot.touches.push({
      t: Math.round(run.t),
      s: Math.round(run.at),
      off: Math.round(run.off),
      high: Math.round(run.high),
      v: Math.round(S.v),
      to: to.r ? 'ring' : to.spiral ? 'ladder' : to.s != null ? 'light' : 'line',
      toOff: to.s != null ? Math.round(GH.course.locate(to.x, to.z, {}).off) : 0,
      kind,
      what: S.proxKind
    });
  };
  GH.on('secondWind', touched('gust'));
  GH.on('scrape', touched('bump'));

  // Where to fly to: { x, y, z }.
  function aim() {
    const C = GH.course,
      run = GH.run,
      p = S.pos,
      L = C.lights,
      hx = S.vdir.x,
      hz = S.vdir.z,
      reach = 140 + 260 * bot.skill, // m ahead that a light is worth turning for
      tight = ((S.v * S.v) / (9.81 * Math.tan((38 + 22 * bot.skill) * DEG))) * 1.6; // m: nearer than this and well off the nose, it cannot be turned to
    while (from < L.length && (L[from].taken || L[from].s < run.at - 40)) from++;
    let best = null,
      bestD = 1e9;
    for (let i = from; i < L.length && L[i].s < run.at + reach; i++) {
      const l = L[i];
      if (l.taken || l.skip) continue;
      const dx = l.x - p.x,
        dy = l.y - p.y,
        dz = l.z - p.z,
        d = Math.hypot(dx, dz),
        ahead = dx * hx + dz * hz;
      if ((ahead < 0 && d > 18) || (d < tight && ahead < d * 0.6 && d > 18)) {
        l.skip = true; // behind, or too close beside it to turn to: let it go (or it would circle that light for ever)
        continue;
      }
      // the nearest in front, and not so far above that it cannot be reached
      const cost = d + Math.max(0, dy - d * 0.12) * 6 + (ahead < 0 ? 80 : 0);
      if (cost < bestD) {
        bestD = cost;
        best = l;
      }
    }
    // a ring ahead is worth more than a light: the next one of its chain that is still to come
    for (const r of C.rings) {
      if (bot.skill < 0.4) break; // (a beginner does not go for them)
      if (r.taken || r.missed || r.s < run.at - 60 || r.s > run.at + reach * 1.6) continue;
      const dx = r.x - p.x,
        dz = r.z - p.z,
        d = Math.hypot(dx, dz);
      if (dx * hx + dz * hz < 0 || r.y - p.y > d * 0.15 + 10) continue; // (behind, or too high to reach)
      if (d * 0.6 < bestD) {
        bestD = d * 0.6;
        best = r;
      }
      break;
    }
    if (best) return best.r ? best : { x: best.x, y: best.y + 9, z: best.z, s: best.s, spiral: best.spiral }; // (a light: over it, where it is caught as well)
    // no light near: the trail's own line, beside the rim
    C.at(run.at + 220, _p);
    return { x: _p.x + _p.nx * 55, y: _p.y + 25, z: _p.z + _p.nz * 55 };
  }
  function fly() {
    const run = GH.run,
      p = S.pos,
      to = (bot.aim = aim()),
      h = Math.hypot(S.vdir.x, S.vdir.z) || 1,
      hx = S.vdir.x / h,
      hz = S.vdir.z / h,
      // a weaker pilot wanders off the line it means to fly: up to 35 m to the side and half that up and down at skill 0
      loose = (1 - bot.skill) * 35,
      side = loose * (Math.sin(run.t * 0.7) + 0.5 * Math.sin(run.t * 1.9 + 1)),
      rise = loose * 0.5 * Math.sin(run.t * 1.1 + 2),
      tx = to.x - hz * side,
      tz = to.z + hx * side,
      ty = to.y + rise,
      dx = tx - p.x,
      dz = tz - p.z,
      d = Math.hypot(dx, dz) || 1;
    // bank: + is to the right
    let off = Math.atan2(hx * dz - hz * dx, hx * dx + hz * dz); // rad that the aim is to the right of the nose
    const most = (38 + 22 * bot.skill) * DEG,
      want = clamp(off * 1.5, -most, most);
    _r.set(1, 0, 0).applyQuaternion(S.q);
    _u.set(0, 1, 0).applyQuaternion(S.q);
    const bank = Math.atan2(-_r.y, _u.y);
    input.roll = clamp(want / GL.bankMax + (want - bank) * 0.5, -1, 1);
    // bar: + is pulled in. The glide to the aim against the glide it has now.
    const slope = (ty - p.y) / d, // + = the aim is above
      turning = Math.abs(bank) > 0.5 ? 0.25 : 0,
      slow = S.v < GL.vTrim * 0.9; // never hang on the bar: too slow only sinks
    input.pitch = clamp(0.5 - slope * 5 - turning, slow ? 0.1 : -0.45, 0.95);
    input.kb = false;
    // a boost: at once for a good pilot, after a while for a weak one
    if (run.flow >= 1 && !run.boostT && !run.thermal) {
      if ((held += GH.cfg.pace.fly / 60) > (1 - bot.skill) * 10) GH.boost();
    } else held = 0;
  }
  const readReal = readInput;
  readInput = dt => {
    readReal(dt);
    if (bot.on && GH.phase === 'run' && state === 'flying') fly();
  };
  // What a test wants to know, once a second of the run.
  let logged = -1;
  GH.on('frame', () => {
    const run = GH.run;
    if (!bot.on || GH.phase !== 'run' || Math.floor(run.t) === logged) return;
    logged = Math.floor(run.t);
    bot.log.push({
      t: logged,
      s: Math.round(run.at),
      day: +run.daylight.toFixed(1),
      v: +S.v.toFixed(1),
      high: Math.round(run.high),
      off: Math.round(run.off),
      light: run.light,
      camp: run.camp,
      touches: run.touches,
      flow: +run.flow.toFixed(2)
    });
  });
})();
