/* Flies a glider from a launch of the Dolomites map to a landing on its field, with the bar and the tap of a player: down the slope, up in the thermal in front of the
   launch (or along the slope) until it is `climb` m over the launch (after a long try: less), out to the field, circles over it until it is low, then the final into the wind, upright
   below 50 ft, and the flare.
   fly(run, shot, climb): climb 0: straight to the field. run(code) runs code in the game's own scope, shot(name) takes a picture (or does nothing). The site must be built, and no key held.
   Returns { ok, text, kind, x, z, highest, time, lowest }; ok: it landed on its feet, on open ground within 250 m of the target.
   fly() stands alone, because dolomites.cjs sends its text into the page. Used by: tests/playtest/dolomites.cjs, tests/dolomites.cjs, and those of Valle de Bravo and of the made maps (made.cjs). */
'use strict';
function fly(run, shot, climb = 450) {
  run(`globalThis.PILOT_CLIMB = ${climb}`);
  run(`globalThis.DOLO_PILOT = (() => {
    resetRun();
    // On a map of the map maker: back and forth over the 300 m of the hill that lift best 30 m over the launch. [m out from the launch, m to its right]
    function alongHill() {
      const s = E.world.start, V = new THREE.Vector3(), y = E.world.height(s.x, s.z) + 30,
        rows = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map(k => [60, 80, 110, 140, 170, 200, 230].map(u => ({ u, v: 100 * k, w: E.world.air().lift(V.set(s.x + s.dx * u - s.dz * 100 * k, y, s.z + s.dz * u + s.dx * 100 * k)) })).sort((a, b) => b.w - a.w)[0]),
        [a, b] = rows.slice(3).map((b, i) => [rows[i], b]).sort((p, q) => Math.min(q[0].w, q[1].w) - Math.min(p[0].w, p[1].w))[0];
      return [[a.u, a.v], [a.u + 50, a.v + 40], [b.u, b.v], [b.u + 50, b.v - 40]];
    }
    const LZ = E.world.lz, CLIMB = PILOT_CLIMB, ST = E.world.start, along = (x, z) => (x - ST.x) * ST.dx + (z - ST.z) * ST.dz, DT = 1 / 60, LOW = E.world.key === 'rodella' ? 55 : E.world.steadyWind ? 34 : E.world.made ? 50 : 44, // m: from here the final may begin
      w = wind.level ? wind.meanAt({ x: LZ.x, y: E.world.height(LZ.x, LZ.z) + 20, z: LZ.z }, { x: 0, z: 0, speed: 0 }) : { x: 1, z: 1, speed: 1.414 }, n = Math.hypot(w.x, w.z) || 1,
      UP = globalThis.PILOT_UP || { x: -w.x / n, z: -w.z / n }, // the way of the final: into the wind, or the way a field asks for (tests/valle.cjs)
      BEATS = (E.world.made ? alongHill() : E.world.key === 'penon' ? [[190, -40], [330, 0], [190, 200], [330, 160]] : [[110, -190], [230, -150], [110, 190], [230, 150]]).map(([u, v]) => [ST.x + ST.dx * u - ST.dz * v, ST.z + ST.dz * u + ST.dx * v]), // along the slope and back, turning away from it (left of El Peñón's launch a spur stands in the way; on a map of the map maker close along the hill)
      OVER_WATER = globalThis.PILOT_OVER_WATER, // for a small field that is reached over water (Valle de Bravo's lake): { back: m before the field to circle at, glide: the final's, turn: m of height that the turn to it takes, aim: m before the target where it ends }
      FIELD_Y = E.world.height(LZ.x, LZ.z),
      HOLD = OVER_WATER ? { x: LZ.x - UP.x * OVER_WATER.back, z: LZ.z - UP.z * OVER_WATER.back } : E.world.key === 'rodella' ? { x: LZ.x + 160, z: LZ.z } : { x: LZ.x - UP.x * 130, z: LZ.z - UP.z * 130 }; // it circles here, downwind of the field (at Campitello along the meadows, clear of the wooded slope)
    // A field at the foot of the slope, with the wind blowing toward the hill: it circles beside the field instead, lower, and turns in from there
    const BESIDE = E.world.made && E.world.height(HOLD.x, HOLD.z) > FIELD_Y + 10;
    if (BESIDE) {
      const [side] = [1, -1].map(k => ({ x: LZ.x - UP.x * 70 - UP.z * 150 * k, z: LZ.z - UP.z * 70 + UP.x * 150 * k })).sort((a, b) => E.world.height(a.x, a.z) - E.world.height(b.x, b.z));
      Object.assign(HOLD, side);
    }
    const o = { LZ, phase: 'launch', beat: 0, highest: 0, time: 0, lowest: 1e9 };
    state = 'ready';
    for (let n = 0; n < 60 * 90; n++) { wind.t += DT; E.update(DT, 0); updateLaunchWind(DT); if (n > 30 && launchWindGrade()[1]) break; } // (it waits for a good cycle, as the game tells a player to)
    startLaunch();
    const clampTo = (v, m) => Math.max(-m, Math.min(m, v));
    // Towards a compass way (x, z), with at most this much of the bar
    function head(x, z, most) {
      let off = Math.atan2(x, -z) - Math.atan2(S.vdir.x, -S.vdir.z);
      off = Math.atan2(Math.sin(off), Math.cos(off));
      axes();
      input.roll = clampTo(2.2 * (clampTo(1.1 * off, 0.55) - Math.atan2(-_r.y, _u.y)), most);
      return Math.abs(off);
    }
    function steer() {
      const P = S.pos, h = S.agl, ahead = (P.x - LZ.x) * UP.x + (P.z - LZ.z) * UP.z, side = (P.z - LZ.z) * UP.x - (P.x - LZ.x) * UP.z;
      input.pitch = 0;
      const spare = P.y - FIELD_Y - 3 + (ahead + (OVER_WATER ? OVER_WATER.aim : 15)) / (OVER_WATER ? OVER_WATER.glide : 7); // m over the line that ends a little before the target
      if (o.phase === 'climb') {
        // The nearest thermal that stands clear of the slope at this height; without one the lift along the slope
        const m = wind.mean(P.y, { x: 0, z: 0, speed: 0 }), near = E.world.rivalThermals(wind.t)
          .map(t => ({ x: t.x + m.x * t.lk * (P.y - t.g0), z: t.z + m.z * t.lk * (P.y - t.g0), top: t.top, at: t.at }))
          .map(t => { if (t.at) [t.x, t.z] = t.at(P.y, [0, 0]); return t; })
          .filter(t => (along(t.x, t.z) > 60 || P.y - E.world.height(t.x - 60 * ST.dx, t.z - 60 * ST.dz) > 120) && t.top > P.y + 80 && Math.hypot(t.x - P.x, t.z - P.z) < 1100)
          .sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0];
        if (near) {
          const a = Math.atan2(P.z - near.z, P.x - near.x), t = a + 1.57 + clampTo((Math.hypot(P.x - near.x, P.z - near.z) - 55) / 40, 1);
          head(Math.cos(t), Math.sin(t), 0.9);
        } else {
          const [x, z] = BEATS[o.beat % 4];
          head(x - P.x, z - P.z, 0.8);
          if (Math.hypot(x - P.x, z - P.z) < 55) o.beat++;
        }
        if (P.y > S.launchG + (o.time > 900 ? CLIMB / 2 : CLIMB)) o.phase = 'out';
      } else if (o.phase === 'out') {
        head(HOLD.x - P.x, HOLD.z - P.z, 0.7);
        if (Math.hypot(HOLD.x - P.x, HOLD.z - P.z) < 90) o.phase = 'down';
      } else if (o.phase === 'down') {
        const a = Math.atan2(P.z - HOLD.z, P.x - HOLD.x), r = Math.hypot(P.z - HOLD.z, P.x - HOLD.x), t = a + 1.57 + clampTo((r - 60) / 40, 1),
          off = head(Math.cos(t), Math.sin(t), 0.9);
        input.pitch = h > 120 ? 0.35 : 0.1;
        if (OVER_WATER) {
          // (from 100 m up it flies away from the field beside the line of its final, and turns back as soon as the way home is a glide and no longer a dive)
          if (P.y - FIELD_Y < 100 && S.vdir.x * UP.x + S.vdir.z * UP.z < -0.8) o.phase = 'away';
        } else if ((E.world.made ? P.y - FIELD_Y : h) < (BESIDE ? 34 : LOW) && ahead < (BESIDE ? -60 : -100) && S.vdir.x * UP.x + S.vdir.z * UP.z > 0.5 && off < 1) { o.phase = 'final'; o.from = [Math.round(ahead), Math.round(h)]; }
      } else if (o.phase === 'away') {
        const over = Math.sign(side || 1) * 70 - side; // m to the line it flies along
        head(-UP.x * 80 - UP.z * over, -UP.z * 80 + UP.x * over, 0.7);
        if (ahead < -100 && spare < OVER_WATER.turn) { o.phase = 'final'; o.from = [Math.round(ahead), Math.round(h)]; }
      } else {
        // (to the middle line, more firmly over the water, and the nose far enough into a wind from the side that it does not carry the glider off it)
        const firm = OVER_WATER ? 22 : 60, air = wind.meanAt(P, { x: 0, z: 0, speed: 0 }), off = side + ((air.z * UP.x - air.x * UP.z) * firm) / Math.max(8, S.v);
        head(UP.x * firm + UP.z * off, UP.z * firm - UP.x * off, h < 4 ? 0.5 : 0.8);
        input.pitch = Math.max(0, OVER_WATER ? clampTo(spare / 14, 0.7) : clampTo((h - 4 + ahead * 0.14) / 20, 0.6));
        if (h < 13) goUpright();
        if (h < 6) input.pitch = (o.flare = o.flare || h < 2.2) ? -1 : 0; // (once it flares it holds it, also over a dip in the field)
      }
    }
    o.go = until => {
      for (let n = 0; n < 60 * 3000 && !until(o); n++) {
        o.time += DT; wind.t += DT; E.update(DT, 0); updateLaunchWind(DT); updateVG(DT);
        if (state === 'launch') {
          input.pitch = clampTo(0.12 + S.lA / 12, 1); input.roll = clampTo(-S.lB / 10, 1); stepLaunch(DT);
        } else if (state === 'flying') {
          if (o.phase === 'launch') { input.pitch = 0; input.roll = 0; if (S.airT > 4) o.phase = CLIMB ? 'climb' : 'out'; }
          else steer();
          step(DT);
          o.highest = Math.max(o.highest, S.pos.y);
          if (o.phase === 'out') o.lowest = Math.min(o.lowest, S.agl);
          if (measureProx() < 0) { if (canLand()) land(); else crash(); }
        } else break;
      }
    };
    return o;
  })()`);
  const to = until => run(`DOLO_PILOT.go(o => ${until})`);
  to(`state === 'flying' && S.airT > 2.5`);
  shot('fly-1-off');
  to(`o.phase === 'out'`);
  shot('fly-2-high');
  to(`o.phase === 'down' || o.phase === 'final'`);
  shot('fly-3-over');
  to(`o.phase === 'final'`);
  shot('fly-4-final');
  to(`S.upright && S.agl < 7`);
  shot('fly-5-low');
  to('false');
  const r = JSON.parse(
    run(`JSON.stringify({ state, kind: S.landKind, why: crashCause, x: S.pos.x, z: S.pos.z, phase: DOLO_PILOT.phase, highest: DOLO_PILOT.highest,
      time: DOLO_PILOT.time, from: DOLO_PILOT.from, lowest: DOLO_PILOT.lowest, off: Math.hypot(S.pos.x - DOLO_PILOT.LZ.x, S.pos.z - DOLO_PILOT.LZ.z), open: E.world.landable(S.pos.x, S.pos.z) })`)
  );
  r.ok = (r.state === 'landed' || r.state === 'finished') && r.open && r.off < 250; // (the pilot is no spot lander; the ground round the fields is open)
  r.text =
    `${r.ok ? 'landed at the field' : 'NO LANDING'} (${r.state} ${r.ok ? r.kind : r.why}, ${r.phase}) at ${Math.round(r.x)}/${Math.round(r.z)} after ` +
    `${Math.round(r.time)} s, up to ${Math.round(r.highest)} m, never under ${Math.round(r.lowest)} m over the ground on the way, ${Math.round(r.off)} m from the target`;
  return r;
}
module.exports = { fly };
