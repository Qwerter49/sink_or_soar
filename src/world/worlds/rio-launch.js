/* The launch at Pedra Bonita, Rio (docs/RIO.md, "The launch"): the hang gliders' wooden ramp, the deck behind it where they set up, and the grass slope
   under the ramp where the paragliders start. The ground there is the city's laser survey, in which the ramp stands on a knoll of 525 m; only the deck's
   floor is levelled and the way in front of the ramp cut free by hand.
   What is real: the place of the ramp and of the grass slope, and the way both point (OpenStreetMap), and the height of the knoll (the survey). What is a guess: the ramp's size and steepness, the deck and every look.

   u: metres along the run, 0 at the ramp's lip, under 0 behind it. v: metres to the right of its middle line.
   ground(x, z, bed): the height of the ground there. bed(x, z): what it is without the launch.
   open(x, z): 0 where no trees stand .. 1. paint(x, z, out): the colours of grass and deck ground.
   top(x, z): the planks' height, or far below where there are none (world.surface). draw(api): the ramp and the deck.
   Uses: util/util.js; in draw() a world build's api. Used by: world/worlds/rio-ground.js, world/worlds/rio.js. */
(function () {
  'use strict';
  const U = SW.util,
    { smooth, clamp, lerp } = U;
  const BEARING = 148, // degrees, compass: the way the run goes, over the beach of Sao Conrado
    LIP = 522, // m above the sea: so that the deck lies level with the top of the knoll
    RAMP = { long: 11, wide: 6.4, fall: 19, clear: 3.2 }, // m, m, degrees, m: how high the lip stands over the grass
    DECK = { long: 19, wide: 17 }, // m: behind the ramp, level
    GRASS = { fall: 0.42, half: 13, widen: 0.34, side: 0.75 }; // the slope's fall a metre; half its width at the lip, how much it widens a metre, how steep its sides rise
  const a = (BEARING * Math.PI) / 180,
    dx = Math.sin(a),
    dz = -Math.cos(a),
    TAN = Math.tan((RAMP.fall * Math.PI) / 180),
    FLOOR = LIP + RAMP.long * TAN; // m: the deck's height
  const along = (x, z) => x * dx + z * dz,
    across = (x, z) => z * dx - x * dz,
    at = (u, v) => [u * dx - v * dz, u * dz + v * dx];
  const NEAR = 420; // m from the lip: further off nothing here counts
  // How far (u, v) lies outside the deck's ground, m (0 on it)
  const offDeck = (u, v, front = 1) =>
    Math.hypot(Math.max(0, -u - RAMP.long - DECK.long - 3, (u + RAMP.long) * front), Math.max(0, Math.abs(v) - DECK.wide / 2 - 3));

  function ground(x, z, bed) {
    const y = bed(x, z);
    if (Math.abs(x) > NEAR || Math.abs(z) > NEAR) return y;
    const u = along(x, z),
      v = across(x, z);
    let g = y;
    // The slope in front: no ground stands over it
    if (u > -RAMP.long) {
      const floor = LIP - RAMP.clear - GRASS.fall * u + (u < 0 ? 0.1 * u : 0),
        half = GRASS.half + GRASS.widen * Math.max(0, u),
        cap = floor + GRASS.side * Math.max(0, Math.abs(v) - half);
      g = g > cap ? lerp(cap, g, smooth(260, NEAR, u)) : lerp(cap, g, smooth(0, 60, u + Math.max(0, Math.abs(v) - half) * 2)); // (and under the lip the hill comes up to it)
    }
    const d = offDeck(u, v, 7); // (in front the ground drops away from under the planks at once)
    return d >= 26 ? g : lerp(FLOOR - 0.25, g, smooth(0, 26, d));
  }
  function open(x, z) {
    if (Math.abs(x) > NEAR || Math.abs(z) > NEAR) return 1;
    const u = along(x, z),
      v = Math.abs(across(x, z)),
      slopeK = u < -RAMP.long ? 1 : Math.max(smooth(0, 26, v - GRASS.half - 4 - GRASS.widen * Math.max(0, u)), smooth(130, 190, u));
    return slopeK * smooth(12, 44, offDeck(u, across(x, z))); // (wide: the sheet of treetops rises with it, and a narrow edge stands there as a wall)
  }
  let C = null;
  function paint(x, z, out) {
    if (Math.abs(x) > 120 || Math.abs(z) > 120) return out;
    C = C || { grass: U.lin(0x506a2d), earth: U.lin(0x6e5f43) };
    const u = along(x, z),
      v = Math.abs(across(x, z));
    out.lerp(C.grass, 0.85 * smooth(44, 26, offDeck(u, across(x, z))));
    out.lerp(C.grass, smooth(-RAMP.long - 2, -RAMP.long + 4, u) * smooth(70, 46, u) * smooth(GRASS.half + 5, GRASS.half - 2, v - 0.2 * u));
    return out.lerp(C.earth, 0.8 * smooth(6, 1, offDeck(u, across(x, z))));
  }

  // The planks' height u m along the run (the deck behind, the ramp in front)
  const plank = u => (u < -RAMP.long ? FLOOR : LIP - u * TAN);
  function top(x, z) {
    if (Math.abs(x) > 40 || Math.abs(z) > 40) return -1e9;
    const u = along(x, z),
      v = Math.abs(across(x, z));
    if (u > 0 || u < -RAMP.long - DECK.long) return -1e9;
    return v <= (u < -RAMP.long ? DECK.wide : RAMP.wide) / 2 ? plank(u) : -1e9;
  }
  function draw(api) {
    const { THREE, add, lin } = api,
      dark = new THREE.MeshLambertMaterial({ color: lin(0x54422f) }),
      paintWhite = new THREE.MeshLambertMaterial({ color: lin(0xe9e6dc) }),
      turn = Math.atan2(-dz, dx),
      // A box whose own x runs along the run: its middle (u, v, y), its size, and whether it lies with the ramp's planks
      beam = (u, v, y, l, h, w, mat, tilted) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(l, h, w), mat),
          [x, z] = at(u, v);
        m.position.set(x, y, z);
        m.rotation.order = 'YXZ';
        m.rotation.y = turn;
        if (tilted) m.rotation.z = (-RAMP.fall * Math.PI) / 180;
        add(m, true, true);
      };
    // The boards, laid across the run, in four tones of weathered wood
    // (one mesh with its colours in its points, marked as a thing of its own colours: Max painted boards coloured one by one white, with weeds on them)
    const STEP = 0.25,
      tones = [0x86705a, 0x78634c, 0x917b64, 0x7e6953],
      fall = (RAMP.fall * Math.PI) / 180,
      onRamp = Math.floor(RAMP.long / Math.cos(fall) / STEP),
      onDeck = Math.floor(DECK.long / STEP),
      boards = SW.rioProps.pile();
    for (let i = 0; i < onRamp + onDeck; i++) {
      const tilted = i < onRamp,
        u = tilted ? -((i + 0.5) / onRamp) * RAMP.long : -RAMP.long - (i - onRamp + 0.5) * STEP,
        [x, z] = at(u, 0);
      boards.at(x, plank(u) - 0.03, z, Math.atan2(dx, dz), 1, tilted ? fall : 0);
      boards.box([0, 0, 0], [tilted ? RAMP.wide : DECK.wide, 0.06, STEP - 0.02], tones[(i * 7 + (i >> 3)) % 4]);
    }
    add(boards.mesh(), true, true);
    // What carries them: beams under the ramp, a frame round the deck, posts down to the ground
    const slant = RAMP.long / Math.cos((RAMP.fall * Math.PI) / 180),
      mid = -RAMP.long / 2;
    for (const v of [-RAMP.wide / 2 + 0.3, 0, RAMP.wide / 2 - 0.3]) beam(mid, v, plank(mid) - 0.28, slant, 0.36, 0.2, dark, true);
    for (const v of [-RAMP.wide / 2, RAMP.wide / 2]) beam(mid, v, plank(mid) + 0.02, slant, 0.1, 0.12, paintWhite, true); // (its white edges)
    beam(-0.12, 0, LIP - 0.02, 0.22, 0.1, RAMP.wide, paintWhite, true); // (and its lip)
    for (const v of [-DECK.wide / 2 + 0.1, DECK.wide / 2 - 0.1])
      beam(-RAMP.long - DECK.long / 2, v, FLOOR - 0.24, DECK.long, 0.34, 0.2, dark);
    for (const u of [-RAMP.long, -RAMP.long - DECK.long + 0.1]) beam(u, 0, FLOOR - 0.24, 0.2, 0.34, DECK.wide, dark);
    for (const u of [-0.8, -3.6, -6.6])
      for (const v of [-RAMP.wide / 2 + 0.3, RAMP.wide / 2 - 0.3]) {
        const [x, z] = at(u, v),
          head = plank(u) - 0.4,
          foot = api.drawnH(x, z) - 1;
        if (head - foot > 0.4) beam(u, v, (head + foot) / 2, 0.22, head - foot, 0.22, dark);
      }
    life(api);
  }
  // Who and what is there: gliders set up on the deck, their pilots, people who watch from the grass, bags, and boulders beside the slope
  function life(api) {
    const R = SW.rioProps,
      S = R.pile(),
      rand = U.makeRand(507),
      down = Math.atan2(dx, dz), // the turn of a thing that looks down the run
      spot = (u, v, planks) => {
        const [x, z] = at(u, v);
        return [x, planks ? plank(u) : api.drawnH(x, z) - 0.03, z];
      },
      someone = (u, v, planks, turn, poses, kind = 'town') => {
        S.at(...spot(u, v, planks), turn, 0.94 + 0.12 * rand());
        R.person(S, poses[(rand() * poses.length) | 0], R.anyone(rand, kind));
      };
    // (the rear left of the deck is free: in career mode your own glider stands there, rio-career.js)
    [
      [-37.5, 9.5, 0.3, 0, false],
      [-17.5, 3.6, -0.45, 2, true]
    ].forEach(([u, v, turn, sail, planks]) => {
      // prettier-ignore
      S.at(...spot(u, v, planks), down + turn);
      R.glider(S, R.SAILS[sail], R.SAILS[sail + 1]);
      someone(u + 0.3, v - 2.4, planks, down + turn + 1.2, ['hips', 'stand']);
    });
    someone(-12.2, -7.3, true, down + 0.2, ['look', 'hips']);
    someone(-12.6, 7.5, true, down - 0.3, ['photo', 'stand']);
    someone(-13.4, 6.7, true, down - 0.1, ['stand', 'hips']);
    for (let i = 0; i < 12; i++) {
      const side = i % 2 ? 1 : -1,
        u = -31 + 24 * rand(),
        v = side * (10.5 + 5 * rand());
      someone(u, v, false, down - side * (0.2 + 0.5 * rand()), ['stand', 'hips', 'look', 'photo', 'sit', 'sit', 'wave']);
    }
    for (const [u, v, turn] of [
      [-33, -5, 1.3],
      [-33.5, 3, 1.75]
    ]) {
      // prettier-ignore
      S.at(...spot(u, v, false), down + turn);
      R.bag(S, R.SAILS[(rand() * 6) | 0]);
    }
    for (let i = 0; i < 14; i++) {
      const u = -8 + 90 * rand(),
        v = (i % 2 ? 1 : -1) * (GRASS.half + GRASS.widen * Math.max(0, u) + 2 + 9 * rand());
      S.at(...spot(u, v, false), 6.283 * rand(), 1, 0.3 * (rand() - 0.5));
      R.rock(S, rand, 0.7 + 1.8 * rand() * rand());
    }
    api.add(S.mesh(), true, true);
  }
  SW.rioLaunch = { ground, open, paint, top, draw, at, along, across, BEARING, LIP, RAMP, DECK, FLOOR, dx, dz };
})();
