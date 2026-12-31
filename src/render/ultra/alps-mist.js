/* Max graphics: banks of low cloud along the flanks of the high mountains (the Jungfrau map, docs/JUNGFRAU-MAX.md), far under the cumulus. They
   give the walls their size: rock below, a torn white bank across it, rock and snow above.

   They are the low layer of the volumetric clouds (X.clouds.low, clouds-max.js), which this file fills every frame. A bank belongs to a square of
   the map (CELL). From a point in it the ground is followed up or down its slope to the height where this flight's low clouds hang; if a steep
   flank passes through that height there, puffs are laid along it, level, half sunk in the slope. The ground cuts them off, as it does real ones.
   They only are a picture: no lift, no white-out. So that nobody loses sight of a wall they fly along, a bank thins out as you come near (CLEAR),
   and none hangs over a launch or a landing field. How much there is follows the flight's low cloud as at Lookout (SW.cloudDetail.low, which
   strong wind mixes away); a Full day has none, as it has a morning fog of its own.

   To change: HANG (their height), CHANCE, LONG, PUFFS.
   Uses: render/ultra/core.js, alps.js (X.alps.on), clouds-max.js (X.clouds.low), world/cloud-detail.js (low, salt), sim/day.js, util/util.js.
   Used by: nobody by name; the frame goes through X.parts, and must come before clouds.js draws its map (index.html's order). */
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine,
    { hash, lerp, clamp, smooth } = SW.util;
  const CELL = 900, // m
    RANGE = 5600, // m: banks farther off than this are not there (the low layer's map ends at 6.2 km)
    FADE = 900, // m: over which they come in at that distance
    CLEAR = [450, 1100], // m from the camera: gone, all there
    HANG = [2150, 2500], // m above sea level: the height of a flight's banks
    CHANCE = { none: 0, some: 0.3, lots: 0.6 }, // of a square with a flank at that height
    STEEP = 0.45, // rise over run: no bank on gentler ground
    LONG = [260, 780], // m
    PUFFS = 9, // of a long bank
    LIFE = 900; // s: in which a bank grows, stands and goes
  const banks = new Map(); // square: its bank, or null where there is none
  let base = 0,
    salt = null;

  const height = (x, z) => E.sampleH(x, z);
  function slope(x, z) {
    const e = 40;
    return [(height(x + e, z) - height(x - e, z)) / (2 * e), (height(x, z + e) - height(x, z - e)) / (2 * e)];
  }
  // Is (x, z) well away from the launch and the landing field?
  function free(x, z) {
    const { start, lz } = E.world;
    return Math.hypot(x - start.x, z - start.z) > 1100 && (!lz || Math.hypot(x - lz.x, z - lz.z) > 900);
  }
  // The bank of a square: { x, z: its middle, puffs: [x, z, radius, height over base, strength], phase }, or null.
  function find(i, j, chance) {
    const q = n => hash(i * 31 + n * 7 + salt, j * 17 + n * 13);
    if (q(1) > chance) return null;
    let x = (i + q(2)) * CELL,
      z = (j + q(3)) * CELL;
    // to the height of the base: a few steps up or down the slope
    for (let n = 0; n < 5; n++) {
      const [gx, gz] = slope(x, z),
        g2 = gx * gx + gz * gz;
      if (g2 < 0.02) return null;
      const k = clamp((base + 30 - height(x, z)) / g2, -500, 500);
      x += gx * k;
      z += gz * k;
    }
    const [gx, gz] = slope(x, z),
      steep = Math.hypot(gx, gz);
    if (Math.abs(height(x, z) - base - 30) > 60 || steep < STEEP || !free(x, z)) return null;
    const long = lerp(LONG[0], LONG[1], q(4) * q(5) + 0.2),
      count = Math.max(4, Math.round((PUFFS * long) / LONG[1])),
      puffs = [];
    let px = x,
      pz = z;
    // along the slope, one half to each side of the middle, each step corrected back to the height of the base
    for (const way of [1, -1]) {
      px = x;
      pz = z;
      for (let n = way > 0 ? 0 : 1; n <= count / 2; n++) {
        const [ax, az] = slope(px, pz),
          s = Math.hypot(ax, az) || 1,
          out = n / (count / 2), // 0 in the middle .. 1 at the end
          r = lerp(125, 55, out) * (0.75 + 0.5 * q(20 + n * way)),
          off = r * 0.35; // m out from the slope, into the free air
        puffs.push([px - (ax / s) * off, pz - (az / s) * off, r, r * lerp(0.6, 1.25, q(40 + n * way)), lerp(1, 0.6, out)]);
        const step = (way * long) / count;
        px += (-az / s) * step;
        pz += (ax / s) * step;
        const back = clamp((base + 30 - height(px, pz)) / Math.max(s * s, 0.1), -90, 90);
        px += ax * back;
        pz += az * back;
      }
    }
    return { x, z, puffs, phase: q(9) };
  }

  function frame() {
    if (!X.alps.on() || !X.clouds.low) return;
    const low = X.clouds.low,
      detail = SW.cloudDetail,
      chance = SW.day.on ? 0 : CHANCE[(detail && detail.low) || 'some'];
    low.n = 0;
    if (detail && detail.salt !== salt) {
      salt = detail.salt;
      banks.clear();
      base = lerp(HANG[0], HANG[1], hash(salt, 91));
    }
    low.base = base;
    if (!chance) return;
    const eye = E.camera.matrixWorld.elements,
      ex = eye[12],
      ez = eye[14],
      t = SW.wind ? SW.wind.t : 0;
    if (banks.size > 1200) banks.clear();
    for (let j = Math.floor((ez - RANGE) / CELL); j <= (ez + RANGE) / CELL; j++)
      for (let i = Math.floor((ex - RANGE) / CELL); i <= (ex + RANGE) / CELL; i++) {
        const key = i + ',' + j;
        if (!banks.has(key)) banks.set(key, find(i, j, chance));
        const b = banks.get(key);
        if (!b) continue;
        const far = Math.hypot(b.x - ex, b.z - ez, base - eye[13]),
          turn = (t / LIFE + b.phase) % 1,
          show = smooth(CLEAR[0], CLEAR[1], far) * smooth(RANGE, RANGE - FADE, far) * smooth(0, 0.2, turn) * smooth(1, 0.8, turn);
        if (show > 0.02)
          for (const [x, z, r, tall, k] of b.puffs) low.put(x, z, r * (0.7 + 0.3 * show), tall * (0.6 + 0.4 * show), k * show);
      }
  }
  X.parts.push({ frame, world: () => ((salt = null), banks.clear()) });
})();
