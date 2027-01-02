/* What career mode needs of the Dolomites map (worlds/dolomites.js; docs/DOLOMITES.md, "In career mode"), at both of its launches: the place where you stand between the flights of a
   day (setup), with your van beside it; the places to find from the air (sights); and a few measures of the ground.
   At Col Rodella the launch is a slope of 30 degrees, so you stand on the level ground above it, 45 m higher.
   To change it: where things stand in SPOTS, the places in SIGHTS.
   Uses: world/worlds/dolomites.js, dolomites-ground.js. Used by: world/worlds/dolomites.js (the van, as it is built), and as worlds/rio-career.js.
   Loaded with the map: world/world-files.js. */
(function () {
  'use strict';
  const { PLACES, SITES, FIELDS } = SW.dolomites,
    { height } = SW.dolomitesGround,
    // By launch, [m down the run, m to its right]
    SPOTS = {
      rodella: { you: [-58, -21], glider: [-54, -26], van: [-66, -25] },
      cortina: { you: [-34, 4], glider: [-29, -2], van: [-43, 3] }
    },
    WALK = 20; // m you can walk from where you stand
  const slopeAt = (x, z, d = 12) => ({
    gx: (height(x + d, z) - height(x - d, z)) / (2 * d),
    gz: (height(x, z + d) - height(x, z - d)) / (2 * d)
  });
  function setupOf({ start: s }, spots) {
    const at = ([u, v]) => ({ x: s.x + s.dx * u - s.dz * v, z: s.z + s.dz * u + s.dx * v }),
      you = at(spots.you),
      glider = at(spots.glider),
      van = at(spots.van),
      { gx, gz } = slopeAt(van.x, van.z, 4);
    // The van stands along the slope, its door (local +z) toward your glider
    let yaw = Math.atan2(-gx, -gz);
    if (Math.sin(yaw) * (glider.x - van.x) + Math.cos(yaw) * (glider.z - van.z) < 0) yaw += Math.PI;
    return {
      you: { ...you, look: Math.atan2(s.dx, -s.dz), up: -0.04 }, // (clockwise from north, the way of -z)
      glider: { ...glider, yaw: Math.atan2(-s.dx, -s.dz) },
      van: { ...van, yaw, half: [3.6, 1.15], high: 3.3 },
      boxes: [],
      walk: { x: [you.x - WALK, you.x + WALK], edge: () => you.z - WALK, back: () => you.z + WALK, fences: [] }
    };
  }

  // Places for career discovery (modes/discovery.js explains the fields). A key is saved with the career: do not change one
  const NEAR = { h: 5, r: 300, see: 1600, points: 1 },
    MID = { h: 8, r: 500, see: 2600, points: 2 },
    FAR = { h: 2, r: 800, see: 5000, points: 3 },
    // key, the map's name for it (or [x, z]), kind, what it is called in a sentence (none: the map's name)
    s = (key, where, kind, name = where) => {
      const { x, z } = Array.isArray(where) ? { x: where[0], z: where[1] } : PLACES.find(p => p.name === where);
      return { key: `do_${key}`, name, x, z, ...kind };
    };
  const [CAMPITELLO, SOTTO] = FIELDS;
  const SIGHTS = [
    s('field', [CAMPITELLO.x, CAMPITELLO.z], NEAR, 'the field at Campitello'),
    s('campitello', 'Campitello', NEAR),
    s('canazei', 'Canazei', NEAR),
    s('sellapass', 'Sella Pass', NEAR, 'the Sella Pass'),
    s('dita', 'Cinque Dita', MID, 'the Cinque Dita, the Five Fingers'),
    s('sassolungo', 'Sassolungo', MID, 'the summit of the Sassolungo'),
    s('sasspordoi', 'Sass Pordoi', MID, 'the Sass Pordoi'),
    s('pordoi', 'Pordoi Pass', MID, 'the Pordoi Pass'),
    s('selva', 'Selva', FAR),
    s('boe', 'Piz Boè', FAR, 'the Piz Boè'),
    s('marmolada', 'Marmolada', FAR, 'the Marmolada'),
    s('fedaia', 'Lago Fedaia', FAR, 'the lake at the foot of the Marmolada'),
    s('vajolet', 'Vajolet towers', FAR, 'the Vajolet towers'),
    s('arabba', 'Arabba', FAR),
    s('sotto', [SOTTO.x, SOTTO.z], NEAR, 'the field at Campo di Sotto'),
    s('cortina', 'Cortina d’Ampezzo', NEAR, 'the town of Cortina'),
    s('torri', 'Cinque Torri', MID, 'the Cinque Torri, the Five Towers'),
    s('falzarego', 'Falzarego Pass', MID, 'the Falzarego Pass'),
    s('rozes', 'Tofana di Rozes', MID, 'the Tofana di Rozes'),
    s('croda', 'Croda da Lago', MID, 'the Croda da Lago'),
    s('pelmo', 'Monte Pelmo', FAR),
    s('civetta', 'Civetta', FAR, 'the Civetta')
  ];
  for (const [key, site] of Object.entries(SITES))
    Object.assign(SW.worlds[key], {
      setup: setupOf(site, SPOTS[key]),
      sights: SIGHTS,
      launchAlt: height(site.start.x, site.start.z), // m above sea level
      fieldR: site.lz.r, // m: the landing field's ring on the first flight
      slopeAt
    });
})();
