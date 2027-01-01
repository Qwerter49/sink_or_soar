/* The launch of the Moab map (docs/MOAB.md, "The launch"): a bare cliff edge on the north-west side of Anticline Overlook, which pilots call Antichrist. There is no ramp: you run
   over the slickrock and off the edge, 90 m above the slope.
   What is real: the cliff and the slab, from the 1 m laser survey. What is a guess: the very spot on the edge and the way the run goes.
   To move the launch: LIP and BEARING here, then the grid `rim` in tools/moab/make-data.py, which has to lie round it.

   u: metres along the run, 0 at the edge, under 0 behind it. v: metres to the right of its middle line.
   ground(x, z, bed): the height of the ground there; bed(x, z): what the survey says. Only the run's own strip is smoothed by hand.
   draw(api, height): gliders, pilots and a windsock. open(x, z): 0 where no bush stands .. 1.
   Uses: util/util.js; in draw(): world/worlds/rio-props.js, site-parts.js. Used by: world/worlds/moab-ground.js, world/worlds/moab.js. */
(function () {
  'use strict';
  const U = SW.util,
    { smooth, lerp } = U;
  const LIP = { x: -158, z: 145 }, // m: the edge
    BEARING = 315, // degrees, compass: the way the run goes, square to the cliff
    RUN = { long: 14, half: 5, side: 7, fall: 0.1 }; // m: the strip that is smoothed, half its width, how wide it fades out at its sides; its fall a metre
  const a = (BEARING * Math.PI) / 180,
    dx = Math.sin(a),
    dz = -Math.cos(a);
  const along = (x, z) => (x - LIP.x) * dx + (z - LIP.z) * dz,
    across = (x, z) => (z - LIP.z) * dx - (x - LIP.x) * dz,
    at = (u, v) => [LIP.x + u * dx - v * dz, LIP.z + u * dz + v * dx];
  let lip; // m above the sea: the edge, as the survey has it
  function ground(x, z, bed) {
    const y = bed(x, z);
    if (Math.abs(x - LIP.x) > 40 || Math.abs(z - LIP.z) > 40) return y;
    const u = along(x, z),
      side = smooth(RUN.half + RUN.side, RUN.half, Math.abs(across(x, z)));
    if (side <= 0) return y;
    if (lip === undefined) lip = bed(LIP.x, LIP.z);
    // In front of the edge no ground stands in the way; behind it the slab falls evenly toward it
    if (u > 0) return u > 20 ? y : lerp(y, Math.min(y, lip - 1.6 * u), side);
    return lerp(y, lip - RUN.fall * u, side * smooth(-RUN.long - 12, -RUN.long, u));
  }
  const open = (x, z) => {
    const u = along(x, z),
      v = Math.abs(across(x, z));
    return u < -30 ? 1 : smooth(9, 13, v);
  };
  function draw(api) {
    const R = SW.rioProps,
      S = R.pile(),
      rand = U.makeRand(811),
      down = Math.atan2(dx, dz), // the turn of a thing that looks down the run
      put = (u, v, turn, size = 1) => {
        const [x, z] = at(u, v);
        return S.at(x, api.drawnH(x, z) - 0.03, z, turn, size);
      },
      someone = (u, v, turn, poses) => {
        put(u, v, turn, 0.94 + 0.12 * rand());
        R.person(S, poses[(rand() * poses.length) | 0], R.anyone(rand, 'town'));
      };
    for (const [u, v, turn, sail] of [
      [-26, 13, -0.4, 0],
      [-33, -11, 0.5, 2]
    ]) {
      put(u, v, down + turn);
      R.glider(S, R.SAILS[sail], R.SAILS[sail + 1]);
      someone(u + 0.4, v + (v < 0 ? 2.6 : -2.6), down + turn, ['hips', 'stand']);
    }
    for (const [u, v, turn] of [
      [-9, 11, -0.3],
      [-10.5, 12, -0.5],
      [-12, -10.5, 0.4],
      [-20, -12, 0.3]
    ])
      someone(u, v, down + turn, ['look', 'photo', 'stand', 'hips', 'sit']);
    put(-38, 6, down + 1.3);
    R.bag(S, R.SAILS[4]);
    api.add(S.mesh(), true, true);
    const { mat, windsock } = SW.siteParts.builder(api),
      [sx, sz] = at(-5, -12);
    windsock(sx, sz, mat(0xd8d6d0), 0.6);
  }
  SW.moabLaunch = { ground, open, draw, at, along, across, LIP, BEARING, dx, dz };
})();
