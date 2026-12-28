/* The lift of the full summer day at Lookout. The thermals: which of them are working at this hour, how strong they are, which have a cloud, and
   how rough their edges are. And the glass-off, the smooth lift of the evening (docs/FULL-DAY.md, "Thermals and the glass-off"). The numbers by the hour are curves in src/sim/day.js; this file says what they
   do. In every other flight (Midday) all of them work and nothing here changes anything: the answers are plain ones.

   How it works:
     - Every thermal keeps its place, its strength and its own cycle. On top of that it gets a turn (deal): `starts`, its place in the line as the
       day warms up, and `stops`, its place in the line as it cools down, both 0 .. nearly 1.
     - `places` in day.js is how much of the line is working. A thermal works while that has passed its turn, and comes and goes softly (SOFT).
     - The line follows the sun, and in the morning it runs across the valley: the ground that a morning sun hits squarely starts first, which is
       Sand Mountain's side, then the open valley. Lookout, with its back to the morning sun, comes last. In the evening the sun shines on
       Lookout's face, and it stops last.
     - Clouds go the same way, by `cover`: none in the morning, the first small ones just after 11 toward Sand Mountain, none over Lookout before
       about 1 PM, and in the evening a few that outlive their thermals.

   The glass-off: after 6 PM the low sun shines squarely on the mountain's face, and the air rises gently along Lookout, without a bump, on every wind
   pick. It comes in long swells that move along the ridge: in a good stretch you climb, in a weak one you sink slowly. It needs the sun: where the
   face lies in the shade there is none, and it is over when the sun goes off the mountain, just before sunset. sunLeaves() works out from the land
   when that is, at places along the ridge; it is the sun and the ground that the shadows on the screen come from too.

   To change: the hours in day.js; which sun sets the order, and how much luck there is in it, in ORDER; how rough the edges are in EDGE; how
   strong the glass-off is, how uneven, how high and how far out it reaches in GLASS.
   Uses: util/util.js, sim/day.js.
   Used by: world/worlds/site-air.js, world/worlds/lookout.js, world/worlds/valley-thermals.js, sim/flight.js, sim/wind.js. Tests: tests/day-lift.cjs. */
(function () {
  'use strict';
  const { hash, lerp, smooth } = SW.util,
    day = SW.day,
    RAD = Math.PI / 180;

  const ORDER = {
      morning: 10, // the sun of this hour says who starts first...
      evening: 17, // ...and of this one who stops last
      luck: 0.5, // how much chance there is in it: the heat of a place counts for up to this share more
      lookout: 0.85 // how much less the morning's heat counts on Lookout: 1 would put every place there at the end of the line
    },
    PEAK = 14.75, // before this hour thermals start, after it they stop
    SOFT = 0.06, // the share of the line that is coming or going at any time
    // The chop at the edge of a thermal, for the hours when it is rougher there than the open air (day.js, edges and gusts)
    EDGE = {
      rough: 0.4, // turbulence strength for each 1 of `edges` over `gusts` (inside a cloud it is 1.8, in the rotor behind a ridge about 1)
      from: [0.45, 0.85], // in radii from the middle: smooth core up to the first, all of it from the second...
      to: [1.5, 1.05], // ...and none any more at the first
      climb: [0.2, 1] // m/s: a thermal of the first has no edge to feel, one of the second all of it
    },
    // The glass-off at its best (`glass` in day.js says how much of it there is)
    GLASS = {
      strength: 2.2, // m/s, in the middle of a swell: the gliders sink 1.4 to 1.8, so this is a climb of 50 to 120 ft a minute...
      weak: 0.45, // ...and the share of it between two swells
      swells: [
        [1900, 420], // [m from one to the next, s until the next one comes by]: two sets that run opposite ways, so no two evenings along the ridge are alike
        [1150, -610]
      ],
      out: [800, 1500], // m out from the cliff's edge: all of it to the first (half a mile), only the valley's share from the second
      valley: 0.3, // that share: over the valley the air only holds you up a little
      behind: [40, 250], // m back from the edge over the mountain top: all of it to the first, none from the second
      ground: [8, 45], // m over the slopes: it starts at the first and is whole at the second
      floor: [60, 160], // m over the valley floor, the same: a landing there is as in still air
      top: [150, 500], // m over launch: whole up to the first, gone at the second
      // Where the sun has to be: m out from the cliff's edge, on the face for the lift along the ridge and on the valley floor for the valley's share
      face: [70, 160, 300, 450],
      field: [1800, 2600],
      every: 300, // m along the ridge between two places that are asked...
      fades: 0.04 // h: ...and how long the lift takes to go when the sun has left one
    };

  /* ---------- Who works when ---------- */
  // Toward the sun at an hour, [x, y, z] in the game's axes. xCompass: the compass direction of the game's +x, degrees.
  function toSun(hour, xCompass) {
    const { az, el } = day.sunAt(hour),
      turned = (az - xCompass) * RAD;
    return [Math.cos(el * RAD) * Math.cos(turned), Math.sin(el * RAD), Math.cos(el * RAD) * Math.sin(turned)];
  }
  /* Gives every thermal of a list ({ x, z, S: 0 = not used }) its turn. heat(f, sun): how hard that sun bakes the ground where thermal f starts;
     onLookout(f): 1 on the mountain and its slope .. 0 out over the valley; xCompass: as in toSun().
     It draws no random numbers from the layout, so it may run at any time and in any order. */
  function deal(list, heat, onLookout, xCompass) {
    const used = list.filter(f => f.S > 0),
      byHeat = (hour, share) => {
        const sun = toSun(hour, xCompass),
          luck = f => 1 + ORDER.luck * hash(Math.round(f.x) + hour, Math.round(f.z));
        return used
          .map(f => ({ f, warm: heat(f, sun) * luck(f) * share(f) }))
          .sort((a, b) => b.warm - a.warm)
          .map(({ f }) => f);
      };
    const place = i => ((1 - SOFT) * i) / Math.max(1, used.length - 1);
    byHeat(ORDER.morning, f => 1 - ORDER.lookout * onLookout(f)).forEach((f, i) => (f.starts = place(i)));
    byHeat(ORDER.evening, () => 1).forEach((f, i) => (f.stops = place(i))); // (the hottest is the last to stop, so the line runs out from its end)
  }
  const inLine = (f, share) => smooth(0, SOFT, share - (day.now.hour < PEAK ? f.starts : f.stops));
  // How strong thermal f (or anything else with a turn) is, against midday: 0 when it is not its hour.
  const works = f => (day.on ? day.now.strength * inLine(f, day.now.places) : 1);
  // How much of its cloud is there, 0..1.
  const cloud = f => (day.on ? inLine(f, day.now.cover) : 1);

  /* ---------- Rough edges ---------- */
  // How near the edge a point is that lies u radii from the middle of a thermal climbing at `climb` m/s: 0..1.
  const nearEdge = (u, climb) => smooth(...EDGE.from, u) * smooth(...EDGE.to, u) * smooth(...EDGE.climb, climb);
  /* The turbulence that an edge adds, near: from nearEdge(). The open air has its own roughness already (gusts), so only what is missing counts:
     a lot from 11:30 to 1, nothing in the afternoon. */
  const edgeRough = near => EDGE.rough * Math.max(0, day.now.edges - day.now.gusts) * near;

  /* ---------- The glass-off ---------- */
  /* The hour of the evening when the sun leaves the ground at (x, z), from GLASS_FROM to sunset: by halves, looking along the sun's rays for land in
     the way. land: { height(x, z), xCompass }. */
  const GLASS_FROM = 17.5;
  function sunLeaves(land, x, z) {
    const y = land.height(x, z) + 2;
    const lit = hour => {
      const [sx, sy, sz] = toSun(hour, land.xCompass),
        level = Math.hypot(sx, sz),
        up = sy / level;
      if (up <= 0) return false;
      for (let s = 40; s < 14000 && s * up < 600; s = s * 1.05 + 15)
        if (land.height(x + (sx / level) * s, z + (sz / level) * s) > y + up * s) return false;
      return true;
    };
    let [early, late] = [GLASS_FROM, day.SUNSET];
    if (!lit(early)) return early;
    for (let i = 0; i < 7; i++) {
      const mid = (early + late) / 2;
      if (lit(mid)) early = mid;
      else late = mid;
    }
    return early;
  }
  // The share of the sun left at place number i along the ridge: [on the face, on the valley floor]. The hours are worked out once, when first asked for.
  let hours = new Map(),
    hoursOf = null; // the land they are for
  function sunAlong(land, i, out) {
    if (hoursOf !== land) {
      hours = new Map();
      hoursOf = land;
    }
    if (!hours.has(i)) {
      const x = i * GLASS.every,
        leaves = m => sunLeaves(land, x, land.rimZ(x) - m);
      hours.set(i, [GLASS.face.map(leaves), GLASS.field.map(leaves)]);
    }
    const share = list => list.reduce((sum, h) => sum + smooth(h, h - GLASS.fades, day.now.hour), 0) / list.length;
    const [face, field] = hours.get(i);
    out[0] = share(face);
    out[1] = share(field);
    return out;
  }
  // Is the sun at x m along the ridge worked out already? If not, asking for the lift there takes some milliseconds
  const sunKnown = (land, x) => hoursOf === land && [0, 1].every(k => hours.has(Math.floor(x / GLASS.every) + k));
  // How much of the lift there is `x` m along the ridge at time t (s): GLASS.weak .. 1
  function swell(x, t) {
    const waves = GLASS.swells.reduce((sum, [long, passes]) => sum + Math.sin(2 * Math.PI * (x / long + t / passes)), 0);
    return lerp(GLASS.weak, 1, 0.5 + waves / (2 * GLASS.swells.length));
  }
  /* Its lift, m/s, at a point x m along the ridge, `out` m out from the cliff's edge (below 0: back over the mountain), `over` m over launch and
     `agl` m over the ground, at time t (s). land: { height(x, z), rimZ(x) (the cliff's edge), xCompass }. */
  const here = [0, 0], // (sunAlong's answers for the two places next to the point)
    next = [0, 0];
  function glassOff(land, x, out, over, agl, t) {
    if (!day.now.glass || over > GLASS.top[1] || out < -GLASS.behind[1]) return 0;
    const G = GLASS,
      i = Math.floor(x / G.every),
      k = x / G.every - i,
      face = lerp(sunAlong(land, i, here)[0], sunAlong(land, i + 1, next)[0], k),
      field = lerp(here[1], next[1], k),
      ridge = smooth(G.out[1], G.out[0], out), // 1 along the ridge .. 0 out over the valley
      across =
        lerp(G.valley * field * smooth(...G.floor, agl), face * smooth(...G.ground, agl), ridge) * smooth(-G.behind[1], -G.behind[0], out);
    return G.strength * day.now.glass * swell(x, t) * across * smooth(G.top[1], G.top[0], over);
  }

  SW.dayLift = { deal, works, cloud, nearEdge, edgeRough, glassOff, sunLeaves, sunKnown, ORDER, EDGE, GLASS };
})();
