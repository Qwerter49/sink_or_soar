/* The training hills on the Lookout map, where they really are: in the valley by the creek, 5 miles south-west of launch (docs/TRAINING-HILLS.md,
   step 9). Career mode sends the pilot there on their first cross-country flight (src/modes/career-tasks.js HILLS_TASK).
   The hills' own world (hills.js) says what the ground looks like; this file turns its frame into Lookout's and lays it over Lookout's ground,
   fading in over FADE m at the edge of the hills' fine ground, so that the two meet without a step. It adds the windsock and the dirt road.
   The barrels and the launches stay at the hills' own site.
   Lookout's frame: x = compass 30, z = compass 120. The hills' frame: x east, z south. So the hills stand turned 60 degrees.
   It is there with SW.FEAT.trainingHills on. It must load after lookout.js and hills.js, and before joined.js, which takes the ground as it is then.
   Uses: util/util.js, world/worlds/lookout.js, world/worlds/hills-ground.js, world/worlds/hills.js, world/worlds/site-parts.js,
     THREE (three.js r128, loaded from index.html).
   Used by: world/engine-world.js (through SW.worlds.lookout), modes/career-tasks.js (places.hills).
*/
(function () {
  'use strict';
  const L = SW.worlds.lookout,
    H = SW.worlds.hills,
    G = SW.hillsGround;
  if (!SW.FEAT.trainingHills || !L || !H || !G) return;
  const { smooth, lerp } = SW.util;
  // The middle of the big field in Lookout's frame (from its latitude and longitude: tools/make-hills-data.mjs HOME and valley())
  const HX = -7716,
    HZ = -2283,
    TURN = Math.PI / 3,
    C = Math.cos(TURN),
    S = Math.sin(TURN),
    FADE = 70; // m
  const toLookout = (hx, hz) => [HX + C * hx - S * hz, HZ + S * hx + C * hz];
  // The hills' frame at Lookout's (x, z), in q; returns how much the hills rule there: 0 not at all .. 1 alone
  const q = { x: 0, z: 0 },
    { BOX } = G;
  function at(x, z) {
    const dx = x - HX,
      dz = z - HZ;
    if (Math.abs(dx) > 600 || Math.abs(dz) > 600) return 0;
    q.x = C * dx + S * dz;
    q.z = -S * dx + C * dz;
    return smooth(0, FADE, Math.min(q.x - BOX.x0, BOX.x1 - q.x, q.z - BOX.z0, BOX.z1 - q.z));
  }

  const own = {};
  for (const k of ['height', 'fine', 'color', 'land', 'treeDensity', 'treeScaleAt', 'canopy', 'canopyHAt', 'openField', 'noGrass', 'build'])
    own[k] = L[k];

  L.height = (x, z) => {
    const k = at(x, z);
    return k <= 0 ? own.height(x, z) : lerp(own.height(x, z), H.height(q.x, q.z), k);
  };
  // (the 40 m grid's points are too far apart for a hill this small, and Lookout's real ground has the big one too low)
  L.fine = (x, z, v) => {
    const u = own.fine ? own.fine(x, z, v) : v,
      k = at(x, z);
    return k <= 0 ? u : lerp(u, H.height(q.x, q.z), k);
  };
  const cT = new THREE.Color();
  L.color = (x, y, z, ny, out) => {
    const k = at(x, z);
    if (k <= 0) return own.color(x, y, z, ny, out);
    const hx = q.x,
      hz = q.z;
    if (k >= 1) return H.color(hx, y, hz, ny, out);
    own.color(x, y, z, ny, out);
    return out.lerp(H.color(hx, y, hz, ny, cT), k);
  };
  L.land = (x, z, out) => (at(x, z) > 0.5 ? H.land(q.x, q.z, out) : own.land(x, z, out));
  L.treeDensity = (x, y, z, slope) => (at(x, z) > 0.5 ? H.treeDensity(q.x, y, q.z, slope) : own.treeDensity(x, y, z, slope));
  L.treeScaleAt = (x, y, z) => (at(x, z) > 0.5 ? H.treeScaleAt(q.x, y, q.z) : own.treeScaleAt(x, y, z));
  L.canopy = (x, z) => (at(x, z) > 0.5 ? H.canopy(q.x, q.z) : own.canopy(x, z));
  if (own.canopyHAt) L.canopyHAt = (x, z, usual) => (at(x, z) > 0.5 ? H.canopyHAt(q.x, q.z, usual) : own.canopyHAt(x, z, usual));
  L.openField = (x, z) => (at(x, z) > 0.5 ? H.openField(q.x, q.z) : own.openField(x, z));
  L.noGrass = (x, z) => (at(x, z) > 0.5 ? H.noGrass(q.x, q.z) : own.noGrass(x, z));
  L.tallGrass = (x, z) => (at(x, z) > 0.5 ? G.tall(q.x, q.z) : 0);
  const fineTiles = L.tileFiner;
  L.tileFiner = (x0, z0, size) =>
    (x0 < HX + 450 && x0 + size > HX - 450 && z0 < HZ + 450 && z0 + size > HZ - 450) || !!(fineTiles && fineTiles(x0, z0, size));

  // The windsock and the dirt road
  L.build = api => {
    own.build(api);
    const { THREE, lin } = api,
      { mat, windsock, road, draped, decal } = SW.siteParts.builder(api),
      dirt = new THREE.MeshLambertMaterial({ color: lin(0x93805c), side: THREE.DoubleSide, ...decal(-2) });
    for (const [points, w] of [
      [G.BIG_ROAD, 2.6],
      [G.ROAD, 2.8]
    ]) {
      const P = points.map(([hx, hz]) => toLookout(hx, hz)),
        last = P.length - 1;
      road(
        P.map(([x, z], i) => {
          const [ax, az] = P[Math.max(0, i - 1)],
            [bx, bz] = P[Math.min(last, i + 1)],
            wide = Math.max(0.05, Math.min(1, Math.min(i, last - i) / 5)) / Math.hypot(bx - ax, bz - az); // (it thins out at its ends)
          return { x, z, nx: -(bz - az) * wide, nz: (bx - ax) * wide };
        }),
        w,
        dirt,
        draped(0.06)
      );
    }
    windsock(...toLookout(G.windsock.x, G.windsock.z), mat(0x9a9d9f), 0.6);
  };

  L.places.hills = { x: HX, z: HZ };
})();
