/* What career mode needs of the Moab map (worlds/moab.js; docs/MOAB.md, "In career mode"): the place where you stand between the flights of a day (setup), on the
   slab behind the cliff edge, with your van beside it; the places to find from the air (sights); and a few measures of the ground.
   To change it: where things stand in SPOTS (moab-launch.js's u, v), the places in SIGHTS.
   Uses: world/worlds/moab.js, moab-launch.js. Used by: as worlds/rio-career.js. Loaded with the map: world/world-files.js. */
(function () {
  'use strict';
  const L = SW.moabLaunch,
    { PLACES, LZ, RIVER } = SW.moab,
    { height } = SW.worlds.moab;
  // [m along the run, m to its right]; the other pilots' gliders stand further back (moab-launch.js draw)
  const SPOTS = { you: [-20, 3], glider: [-15.5, -3.2], van: [-27, -4.5] },
    WALK = 20, // m you can walk from where you stand
    EDGE = 3; // m: ...and this far from the edge of the cliff you stop
  const at = ([u, v]) => {
      const [x, z] = L.at(u, v);
      return { x, z };
    },
    you = at(SPOTS.you);
  const setup = {
    you: { ...you, look: Math.atan2(L.dx, -L.dz), up: -0.04 }, // (clockwise from north, the way of -z)
    glider: { ...at(SPOTS.glider), yaw: Math.atan2(-L.dx, -L.dz) },
    van: { ...at(SPOTS.van), yaw: Math.atan2(L.dx, L.dz), half: [3.6, 1.15], high: 3.3 },
    boxes: [],
    walk: {
      x: [you.x - WALK, you.x + WALK],
      edge: x => Math.max(you.z - WALK, L.LIP.z + (-EDGE - (x - L.LIP.x) * L.dx) / L.dz), // (the cliff lies to the north-west)
      back: () => you.z + WALK,
      fences: []
    }
  };

  // Places for career discovery (modes/discovery.js explains the fields). A key is saved with the career: do not change one
  const NEAR = { h: 5, r: 300, see: 1600, points: 1 },
    MID = { h: 8, r: 500, see: 2600, points: 2 },
    FAR = { h: 2, r: 900, see: 5000, points: 3 },
    // key, the map's name for it (or [x, z]), kind, what it is called in a sentence (none: the map's name)
    s = (key, where, kind, name = where) => {
      const { x, z } = Array.isArray(where) ? { x: where[0], z: where[1] } : PLACES.find(p => p.name === where);
      return { key: `mo_${key}`, name, x, z, ...kind };
    };
  const SIGHTS = [
    s('overlook', 'Anticline Overlook', NEAR, 'the tip of Anticline Overlook'),
    s('bench', [RIVER.x, RIVER.z], NEAR, 'the field by the river'),
    s('creek', [LZ.x, LZ.z], NEAR, 'the field at Kane Creek'),
    s('river', 'Colorado River', NEAR, 'the Colorado River'),
    s('ponds', 'Potash ponds', MID, 'the potash ponds'),
    s('town', 'Moab', FAR, 'the town of Moab'),
    s('castleton', 'Castleton Tower', FAR),
    s('fisher', 'Fisher Towers', FAR, 'the Fisher Towers')
  ];
  const { start } = SW.worlds.moab;
  Object.assign(SW.worlds.moab, {
    setup,
    sights: SIGHTS,
    launchAlt: height(start.x, start.z), // m above sea level
    fieldR: LZ.r, // m: the landing field's ring on the first flight
    slopeAt: (x, z, d = 12) => ({
      gx: (height(x + d, z) - height(x - d, z)) / (2 * d),
      gz: (height(x, z + d) - height(x, z - d)) / (2 * d)
    })
  });
})();
