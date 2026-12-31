/* What career mode needs of the Jungfrau map (worlds/jungfrau.js), added to each of its sites (docs/ALPS-TRIP.md): the place where you stand
   between the flights of a day (setup, with your van), the places to find from the air (sights), and a few measures of the ground. All of it follows from
   the site's own launch and landing field, so a launch that is moved takes it along.
   To change it: where you and your glider stand in STAND, the van in VANS, the places in SIGHTS.
   Uses: world/worlds/jungfrau.js. Used by: ui/setup-area.js, ui/setup-walk.js, ui/glider-boxes.js (setup), modes/discovery.js (sights),
     modes/day-rivals.js (launchAlt), sim/day-wind.js (slopeAt). Loaded with the map: world/world-files.js. */
(function () {
  'use strict';
  const { height, SITES } = SW.jungfrau;

  // Your van (ui/van-home.js), on the flat spot nearest to each launch: m behind it and to its right
  const VANS = {
    niederhorn: { back: 18, right: -10 },
    murren: { back: 16, right: -14 },
    mannlichen: { back: 26, right: -6 },
    schilthorn: { back: 18, right: 0 }
  };
  // It stands along the contour there, its door (local +z) toward your glider
  function vanOf({ start }, spot, glider) {
    const n = Math.hypot(start.dx, start.dz),
      fx = start.dx / n,
      fz = start.dz / n,
      x = start.x - fx * spot.back - fz * spot.right,
      z = start.z - fz * spot.back + fx * spot.right,
      { gx, gz } = slope(x, z, 4);
    let yaw = Math.atan2(-gx, -gz);
    if (Math.sin(yaw) * (glider.x - x) + Math.cos(yaw) * (glider.z - z) < 0) yaw += Math.PI;
    return { x, z, yaw, half: [3.6, 1.15], high: 3.3 };
  }

  // m behind the launch and to its right, seen the way you take off: you, and your glider, and how far you can walk from where you stand
  const STAND = { you: { back: 13, right: 5 }, glider: { back: 7, right: -4 }, walk: 22 };
  function setupOf({ start }) {
    const n = Math.hypot(start.dx, start.dz),
      fx = start.dx / n,
      fz = start.dz / n,
      at = ({ back, right }) => ({ x: start.x - fx * back - fz * right, z: start.z - fz * back + fx * right }),
      you = at(STAND.you),
      far = STAND.walk;
    return {
      you: { ...you, look: Math.atan2(fx, -fz), up: -0.04 }, // (clockwise from north, the way of -z)
      glider: { ...at(STAND.glider), yaw: Math.atan2(-fx, -fz) },
      boxes: [],
      walk: { x: [you.x - far, you.x + far], edge: () => you.z - far, back: () => you.z + far, fences: [] }
    };
  }

  /* Places for career discovery (modes/discovery.js explains the fields). A key is saved with the career: do not change one, and keep them all
     beginning with 'ju_' (modes/career-alps.js counts them). */
  const NEAR = { h: 5, r: 260, see: 1600, points: 1 },
    MID = { h: 8, r: 380, see: 2600, points: 2 },
    PEAK = { h: 2, r: 750, see: 5000, points: 3 },
    at = name => SW.jungfrau.PLACES.find(p => p.name === name),
    // key, the map's name for it (or [x, z]), kind, what it is called in a sentence (none: the map's name)
    s = (key, where, kind, name = where) => {
      const { x, z } = Array.isArray(where) ? { x: where[0], z: where[1] } : at(where);
      return { key: `ju_${key}`, name, x, z, ...kind };
    };
  const SIGHTS = [
    s('niederhorn', 'Niederhorn', NEAR, 'the top of the Niederhorn'),
    s('lehn', [SITES.niederhorn.lz.x, SITES.niederhorn.lz.z], NEAR, 'the landing field at Lehn'),
    s('beatenberg', 'Beatenberg', NEAR),
    s('unterseen', 'Unterseen', NEAR),
    s('justistal', [-15200, -13900], NEAR, 'the Justistal'),
    s('burgfeldstand', 'Burgfeldstand', NEAR, 'the Burgfeldstand'),
    s('laketh', 'Lake Thun', MID),
    s('gemmenalp', 'Gemmenalphorn', MID, 'the Gemmenalphorn'),
    s('rothorn', 'Sigriswiler Rothorn', MID, 'the Sigriswiler Rothorn'),
    s('harder', 'Harder Kulm', MID),
    s('merligen', 'Merligen', MID),
    s('leissigen', 'Leissigen', MID),
    s('wilderswil', 'Wilderswil', MID),
    s('lakebr', 'Lake Brienz', PEAK),
    s('augstmatt', 'Augstmatthorn', PEAK, 'the Augstmatthorn'),
    s('morgenberg', 'Morgenberghorn', PEAK, 'the Morgenberghorn'),
    s('field', [SITES.murren.lz.x, SITES.murren.lz.z], NEAR, 'the landing field at Stechelberg'),
    s('murren', 'Mürren', NEAR),
    s('stechelberg', 'Stechelberg', NEAR),
    s('gimmelwald', 'Gimmelwald', NEAR),
    s('lauterbrunnen', 'Lauterbrunnen', NEAR),
    s('staubbach', 'Staubbach falls', NEAR, 'the Staubbach falls'),
    s('grund', [SITES.mannlichen.lz.x, SITES.mannlichen.lz.z], NEAR, 'the landing field at Grund'),
    s('wengen', 'Wengen', MID),
    s('mannlichen', 'Männlichen', MID, 'the ridge of Männlichen'),
    s('scheidegg', 'Kleine Scheidegg', MID),
    s('lauberhorn', 'Lauberhorn', MID, 'the Lauberhorn'),
    s('grindelwald', 'Grindelwald', MID),
    s('birg', 'Birg', MID, 'the Birg'),
    s('first', 'First', MID),
    s('wall', [2700, 300], MID, 'the Eiger’s north face'),
    s('schilthorn', 'Schilthorn', PEAK, 'the summit of the Schilthorn'),
    s('eiger', 'Eiger', PEAK, 'the Eiger'),
    s('monch', 'Mönch', PEAK, 'the Mönch'),
    s('jungfrau', 'Jungfrau', PEAK, 'the Jungfrau'),
    s('joch', 'Jungfraujoch', PEAK, 'the Jungfraujoch'),
    s('wetterhorn', 'Wetterhorn', PEAK, 'the Wetterhorn'),
    s('schynige', 'Schynige Platte', PEAK, 'the Schynige Platte'),
    s('interlaken', 'Interlaken', MID)
  ];

  const slope = (x, z, d = 12) => ({
    gx: (height(x + d, z) - height(x - d, z)) / (2 * d),
    gz: (height(x, z + d) - height(x, z - d)) / (2 * d)
  });
  for (const [key, site] of Object.entries(SITES)) {
    const setup = setupOf(site);
    if (SW.FEAT.alpsCareer) setup.van = vanOf(site, VANS[key], setup.glider);
    Object.assign(SW.worlds[key], {
      setup,
      sights: SIGHTS,
      launchAlt: Math.max(height(site.start.x, site.start.z), site.ramp ? SW.worlds[key].surface(site.start.x, site.start.z) : 0), // m above sea level, on the planks of a ramp
      slopeAt: slope
    });
  }
})();
