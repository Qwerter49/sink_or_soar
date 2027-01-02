/* What career mode needs of the Valle de Bravo map (worlds/valle.js; docs/VALLE.md, "In career mode"), at its launch El Peñón: the place where you stand between the flights of a
   day (setup), on the turf behind the run, with your van beside it; the places to find from the air (sights); and a few measures of the ground.
   To change it: where things stand in SPOTS (valle-bowl.js's u, v; what else stands there is its launch), the places in SIGHTS.
   Uses: world/worlds/valle.js, valle-ground.js, valle-bowl.js. Used by: world/worlds/valle.js (the van, as it is built), and as worlds/rio-career.js.
   Loaded with the map: world/world-files.js. */
(function () {
  'use strict';
  const W = SW.worlds.penon,
    { PLACES, PIANO, LAKE } = SW.valle,
    { height } = SW.valleGround,
    { start } = W,
    // [m down the run, m to its right]. The slope steepens at -36: you stand above that. The cars of the others are at -60
    SPOTS = { you: [-43, 1], glider: [-38, -5.5], van: [-52, 9] },
    WALK = 20; // m you can walk from where you stand
  const at = ([u, v]) => {
      const [x, z] = SW.valleBowl.at(u, v);
      return { x, z };
    },
    you = at(SPOTS.you);
  const setup = {
    you: { ...you, look: Math.atan2(start.dx, -start.dz), up: -0.04 }, // (clockwise from north, the way of -z)
    glider: { ...at(SPOTS.glider), yaw: Math.atan2(-start.dx, -start.dz) },
    van: { ...at(SPOTS.van), yaw: Math.atan2(start.dx, start.dz), half: [3.6, 1.15], high: 3.3 }, // (its door to the launch)
    boxes: [],
    walk: { x: [you.x - WALK, you.x + WALK], edge: () => you.z - WALK, back: () => you.z + WALK, fences: [] }
  };

  // Places for career discovery (modes/discovery.js explains the fields). A key is saved with the career: do not change one
  const NEAR = { h: 5, r: 300, see: 1600, points: 1 },
    MID = { h: 8, r: 500, see: 2600, points: 2 },
    FAR = { h: 2, r: 800, see: 5000, points: 3 },
    // key, the map's name for it (or [x, z]), kind, what it is called in a sentence (none: the map's name)
    s = (key, where, kind, name = where) => {
      const { x, z } = Array.isArray(where) ? { x: where[0], z: where[1] } : PLACES.find(p => p.name === where);
      return { key: `va_${key}`, name, x, z, ...kind };
    };
  const SIGHTS = [
    s('piano', [PIANO.x, PIANO.z], NEAR, 'the field at the Piano'),
    s('rock', 'El Peñón, the rock', NEAR, 'El Peñón, the Devil’s Rock'),
    s('village', [-2000, 900], NEAR, 'the village under the rock'),
    s('wall', [-3800, -600], NEAR, 'the Wall'),
    s('espinazo', 'El Espinazo', MID),
    s('maguey', 'El Maguey', MID),
    s('agustin', 'San Agustín', MID),
    s('gordo', 'Cerro Gordo', MID, 'the round volcano of Cerro Gordo'),
    s('kings', 'Los Tres Reyes', FAR, 'the Three Kings'),
    s('avandaro', 'Avándaro', FAR),
    s('alto', 'Monte Alto', FAR),
    s('shore', [LAKE.x, LAKE.z], FAR, 'the field on the lake shore'),
    s('town', 'Valle de Bravo', FAR, 'the town of Valle de Bravo'),
    s('saucos', 'Saucos', FAR),
    s('temascal', 'Temascaltepec', FAR)
  ];
  Object.assign(W, {
    setup,
    sights: SIGHTS,
    launchAlt: height(start.x, start.z), // m above sea level
    fieldR: PIANO.r, // m: the landing field's ring on the first flight
    slopeAt: (x, z, d = 12) => ({
      gx: (height(x + d, z) - height(x - d, z)) / (2 * d),
      gz: (height(x, z + d) - height(x, z - d)) / (2 * d)
    })
  });
})();
