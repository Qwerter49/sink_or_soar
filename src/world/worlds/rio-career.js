/* What career mode needs of the Rio map (worlds/rio.js; docs/RIO.md, "In career mode"): the place where you stand between the flights of a day (setup), on the
   deck behind the ramp, with your van beside it; the places to find from the air (sights); and a few measures of the ground.
   To change it: where things stand in SPOTS (rio-launch.js's u, v), the places in SIGHTS.
   Uses: world/worlds/rio.js, rio-launch.js. Used by: world/worlds/rio.js (the van, as it is built), ui/setup-area.js, ui/setup-walk.js, ui/glider-boxes.js,
     ui/van-home.js (setup), modes/discovery.js (sights), modes/day-rivals.js, sim/wind.js (launchAlt), sim/day-wind.js (slopeAt), ui/alps-guide.js (fieldR).
   Loaded with the map: world/world-files.js. */
(function () {
  'use strict';
  const L = SW.rioLaunch,
    { PLACES, LZ, height } = SW.rio;
  // [m along the run, m to its right]. The rear of the deck is yours; the van stands on the grass behind its left corner
  const SPOTS = { you: [-28, 3], glider: [-23.5, -3.2], van: [-35, -11] },
    WALK = 20; // m you can walk from where you stand
  const at = ([u, v]) => {
      const [x, z] = L.at(u, v);
      return { x, z };
    },
    you = at(SPOTS.you);
  const setup = {
    you: { ...you, look: Math.atan2(L.dx, -L.dz), up: -0.04 }, // (clockwise from north, the way of -z)
    glider: { ...at(SPOTS.glider), yaw: Math.atan2(-L.dx, -L.dz) },
    van: { ...at(SPOTS.van), yaw: Math.atan2(L.dx, L.dz), half: [3.6, 1.15], high: 3.3 }, // (its door to the deck)
    boxes: [],
    walk: { x: [you.x - WALK, you.x + WALK], edge: () => you.z - WALK, back: () => you.z + WALK, fences: [] }
  };

  // Places for career discovery (modes/discovery.js explains the fields). A key is saved with the career: do not change one
  const NEAR = { h: 5, r: 260, see: 1600, points: 1 },
    MID = { h: 8, r: 400, see: 2600, points: 2 },
    FAR = { h: 2, r: 750, see: 5000, points: 3 },
    // key, the map's name for it (or [x, z]), kind, what it is called in a sentence (none: the map's name)
    s = (key, where, kind, name = where) => {
      const { x, z } = Array.isArray(where) ? { x: where[0], z: where[1] } : PLACES.find(p => p.name === where);
      return { key: `ri_${key}`, name, x, z, ...kind };
    };
  const SIGHTS = [
    s('bonita', 'Pedra Bonita', NEAR, 'the top of Pedra Bonita'),
    s('beach', [LZ.x, LZ.z], NEAR, 'the landing beach'),
    s('conrado', 'São Conrado', NEAR),
    s('gavea', 'Pedra da Gávea', NEAR, 'Pedra da Gávea'),
    s('rocinha', 'Rocinha', NEAR),
    s('brothers', 'Dois Irmãos', MID, 'Dois Irmãos, the Two Brothers'),
    s('leblon', 'Leblon', MID),
    s('ipanema', 'Ipanema', MID),
    s('lagoon', 'Lagoa', MID, 'the lagoon'),
    s('christ', 'Corcovado', MID, 'the Christ statue'),
    s('copacabana', 'Copacabana', FAR),
    s('sugarloaf', 'Sugarloaf', FAR, 'the Sugarloaf'),
    s('tijuca', 'Pico da Tijuca', FAR, 'the top of the Tijuca forest'),
    s('maracana', 'Maracanã', FAR),
    s('barra', 'Barra da Tijuca', FAR)
  ];
  Object.assign(SW.worlds.rio, {
    setup,
    sights: SIGHTS,
    launchAlt: L.top(SW.worlds.rio.start.x, SW.worlds.rio.start.z), // m above sea level, on the planks
    fieldR: LZ.r, // m: the landing field's ring on the first flight
    slopeAt: (x, z, d = 12) => ({
      gx: (height(x + d, z) - height(x - d, z)) / (2 * d),
      gz: (height(x, z + d) - height(x, z - d)) / (2 * d)
    })
  });
})();
