/* The thermals of the full summer day at Lookout: which of them are working at this hour, how strong they are, which have a cloud, and how rough
   their edges are (docs/FULL-DAY.md, "Thermals and the glass-off"). The numbers by the hour are curves in src/sim/day.js; this file says what they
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

   To change: the hours in day.js; which sun sets the order, and how much luck there is in it, in ORDER; how rough the edges are in EDGE.
   Uses: util/util.js, sim/day.js.
   Used by: world/worlds/site-air.js, world/worlds/lookout.js, world/worlds/valley-thermals.js, sim/flight.js, sim/wind.js. */
(function () {
  'use strict';
  const { hash, smooth } = SW.util,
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

  SW.dayLift = { deal, works, cloud, nearEdge, edgeRough, ORDER, EDGE };
})();
