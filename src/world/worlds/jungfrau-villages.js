/* The villages of the Jungfrau map (docs/JUNGFRAU.md): chalets where the land cover says built up.
   The land cover (jungfrau-cover-data.js) marks every 20 m of Mürren, Wengen, Lauterbrunnen, Grindelwald and the hamlets between them
   as built up. A house stands on SHARE of every second one of those points, picked by the point's own numbers, so a village is the same
   in every flight and no two houses stand in each other. It is one of the engine's chalets (api.chalets: timber or plaster walls, a
   pitched roof, solid to the glider), turned so that its ridge runs down the slope or along it, set on the lowest ground under it and
   that much taller, the way a chalet stands on its stone base. On level ground the houses of one block share their street's way.
   None on water, on ground steeper than STEEP, at a launch or on a landing field, or outside the flying area.

   SW.jungfrauVillages.make(api, { cover, built, box, height, keep, timber, roof }): cover: the land cover grid { x0, z0, step, nx, nz, cells };
   built: the kind in it that is built up; box: { x0, z0, x1, z1 }, m, where houses may stand; height(x, z): the ground, m;
   keep(x, z): false where no house may stand; timber, roof: another TIMBER and ROOF, optional. Returns the number of houses.
   To change: SHARE (how dense), STEEP, SIZE, TIMBER, ROOF.
   Uses: util/util.js, world/engine-world.js (api.chalets). Used by: world/worlds/jungfrau.js.
*/
(function () {
  'use strict';
  const { hash, lerp } = SW.util;
  const SHARE = SW.PHONE ? 0.2 : 0.62, // of every second built-up point gets a house
    STEEP = 0.5, // rise over run: no house on steeper ground
    FLAT = 0.06, // under this the ground has no fall line to turn a house by: it takes its street's way
    BLOCK = 240, // m: the houses of a block this size share a street's way
    SHIFT = 4, // m: how far a house may stand off its point, each way
    SIZE = { w: [7.5, 11.5], d: [9, 14], h: [4.5, 7], base: 6 }, // m: across the gable, along the ridge, to the eaves; base: the most a house grows on its downhill side
    TIMBER = 0.72, // of the houses are dark timber, the others plaster
    ROOF = 0x4d463f; // weathered shingles and slate

  function make(api, o) {
    const G = o.cover,
      timber = o.timber === undefined ? TIMBER : o.timber,
      H = o.height,
      list = [],
      ix0 = Math.max(1, Math.ceil((o.box.x0 - G.x0) / G.step)),
      ix1 = Math.min(G.nx - 2, Math.floor((o.box.x1 - G.x0) / G.step)),
      iz0 = Math.max(1, Math.ceil((o.box.z0 - G.z0) / G.step)),
      iz1 = Math.min(G.nz - 2, Math.floor((o.box.z1 - G.z0) / G.step));
    for (let iz = iz0; iz <= iz1; iz++)
      for (let ix = ix0 + ((ix0 + iz) & 1); ix <= ix1; ix += 2) {
        if (G.cells[iz * G.nx + ix] !== o.built || hash(ix, iz) > SHARE) continue;
        const x = G.x0 + ix * G.step + SHIFT * (2 * hash(ix + 7919, iz) - 1),
          z = G.z0 + iz * G.step + SHIFT * (2 * hash(ix, iz + 7919) - 1);
        if (!o.keep(x, z)) continue;
        const y = H(x, z),
          gx = (H(x + 4, z) - H(x - 4, z)) / 8,
          gz = (H(x, z + 4) - H(x, z - 4)) / 8,
          fall = Math.hypot(gx, gz);
        if (fall > STEEP) continue;
        const r = hash(ix + 31, iz + 17),
          // the ridge (the chalet's own z) down the slope, or for one in four along it; on level ground the street's way or square to it
          rot =
            fall > FLAT
              ? Math.atan2(gx, gz) + (r < 0.25 ? Math.PI / 2 : 0)
              : Math.PI * hash(Math.floor(x / BLOCK) + 3, Math.floor(z / BLOCK)) + (r < 0.4 ? Math.PI / 2 : 0),
          w = lerp(SIZE.w[0], SIZE.w[1], hash(ix + 101, iz)),
          d = lerp(SIZE.d[0], SIZE.d[1], hash(ix, iz + 101)),
          c = Math.cos(rot),
          s = Math.sin(rot);
        let low = y; // the lowest ground under its four corners
        for (const [u, v] of [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1]
        ])
          low = Math.min(low, H(x + (u * w * c + v * d * s) / 2, z + (-u * w * s + v * d * c) / 2));
        if (y - low > SIZE.base) continue;
        list.push({
          x,
          y: low,
          z,
          w,
          d,
          h: lerp(SIZE.h[0], SIZE.h[1], hash(ix + 211, iz + 211)) + (y - low),
          rot,
          wood: hash(ix + 53, iz + 71) < timber
        });
      }
    api.chalets(list, o.roof || ROOF);
    return list.length;
  }

  SW.jungfrauVillages = { make };
})();
