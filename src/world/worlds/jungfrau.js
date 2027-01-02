/* World: the Jungfrau region of the Bernese Oberland, Switzerland, from the real ground (docs/JUNGFRAU.md). A square of 41 km round Kleine
   Scheidegg: the Lauterbrunnen valley with its walls of 300 to 900 m, the Schilthorn, the Eiger, Mönch and Jungfrau, Grindelwald, the
   Wetterhorn and Finsteraarhorn, the head of the Aletsch glacier, Interlaken between its two lakes and the Niederhorn above Lake Thun.

   The frame: metres, x to the east, z to the south (-z is north), 0,0 at the Swiss grid point 2,640,000 / 1,160,000. Heights are metres above
   the sea: the valley floor lies at 800 to 900 m, the Jungfrau is 4,158 m.

   The ground is read from two grids of lidar heights (jungfrau-data.js: every 40 m, the whole square; jungfrau-fine-data.js: every 10 m, the
   flying area, computers only), blended over EDGE metres where the fine one ends. Past the square the ground goes on as its edge.
   What covers the ground comes from a grid of land cover (jungfrau-cover-data.js: the kind of ground every 20 m) and from how steep the
   lidar ground is: woods, meadows, villages, snow and glaciers where they really are, rock where it is steep, scree where bare ground lies
   flatter, water at the lakes' levels.

   The launches are the real ones, on the real ground. Three are a slope that you run down (SITES, RUN): Mürren's is the meadow of Wurmegg
   above the village, the Schilthorn's the scree under its summit, Männlichen's the meadow under the lift station toward Grindelwald. The
   Niederhorn's is the hang gliders' wooden ramp on the lip of the cliff over the Justistal (ramp()), with the transmitter tower, the
   mountain restaurant and the gondola's top station behind it. A windsock stands beside each, and one on each landing field (furnish()).

   One map, several sites: each is a world of its own in SW.worlds that only differs in where you launch and land, the wind and the sun (SITES).
   To add one: an entry in SITES, its key in FILES_OF (src/world/world-files.js) and in tools/make-site-cards.cjs, then `npm run site-cards`.
   Uses: util/util.js, world/worlds/jungfrau-data.js, jungfrau-cover-data.js, jungfrau-fine-data.js (when loaded); in build():
     world/worlds/jungfrau-air.js, world/worlds/jungfrau-thermals.js, world/worlds/jungfrau-rock.js, world/worlds/jungfrau-villages.js,
     world/worlds/site-parts.js (the windsocks, the buildings on the Niederhorn), world/worlds/jungfrau-labels.js (the names of PLACES in the air).
   Used by: world/engine-world.js (through SW.worlds), ui/menus.js, world/worlds/jungfrau-career.js.
*/
(function () {
  'use strict';
  const U = SW.util,
    { clamp, lerp, smooth, vnoise, fbm } = U;

  /* ---------- 1. The ground ---------- */
  const withEdges = G => Object.assign(G, { x1: G.x0 + (G.nx - 1) * G.step, z1: G.z0 + (G.nz - 1) * G.step }),
    BASE = withEdges(SW.jungfrauData.base),
    FLY = SW.jungfrauFine ? withEdges(SW.jungfrauFine.fly) : null,
    EDGE = 320; // m: over this far the fine ground gives way to the coarse one at its edge
  // Grid G's height at (x, z), m, between its four points around; past its edge, the edge's.
  function grid(G, x, z) {
    let fx = (x - G.x0) / G.step,
      fz = (z - G.z0) / G.step;
    fx = fx < 0 ? 0 : fx > G.nx - 1.001 ? G.nx - 1.001 : fx;
    fz = fz < 0 ? 0 : fz > G.nz - 1.001 ? G.nz - 1.001 : fz;
    const ix = fx | 0,
      iz = fz | 0,
      i = iz * G.nx + ix,
      c = G.cells,
      a = c[i] + (c[i + 1] - c[i]) * (fx - ix),
      b = c[i + G.nx] + (c[i + G.nx + 1] - c[i + G.nx]) * (fx - ix);
    return G.off + G.unit * (a + (b - a) * (fz - iz));
  }
  function height(x, z) {
    if (FLY) {
      const d = Math.min(x - FLY.x0, FLY.x1 - x, z - FLY.z0, FLY.z1 - z);
      if (d >= EDGE) return grid(FLY, x, z);
      if (d > 0) return lerp(grid(BASE, x, z), grid(FLY, x, z), smooth(0, EDGE, d));
    }
    return grid(BASE, x, z);
  }
  // How steep the ground is at (x, z), rise per metre, over 2 * d metres.
  function slope(x, z, d) {
    const gx = height(x + d, z) - height(x - d, z),
      gz = height(x, z + d) - height(x, z - d);
    return Math.sqrt(gx * gx + gz * gz) / (2 * d);
  }

  /* ---------- 2. What covers it ---------- */
  /* The kind of ground every 20 m, from ESA WorldCover (jungfrau-cover-data.js): where the woods, meadows, bare ground, snow and ice,
     villages and water really are. What a place looks like comes from its kind and from how steep the lidar ground is there. */
  const COVER = SW.jungfrauCover,
    KIND = { grass: 0, woods: 1, shrubs: 2, built: 3, bare: 4, snow: 5, water: 6 },
    LAKES = [
      { level: 564.4, where: x => x > -7000 }, // Lake Brienz (563.7 m)
      { level: 558.4, where: x => x < -9500 } // Lake Thun (557.8 m)
    ],
    ROCK = [0.8, 0.62], // ny (the normal's up part): from a slope of 37 degrees the ground shows rock, from 52 nothing else
    SNOW_CLIFF = [0.62, 0.42], // ny: snow and ice let go of a wall between these, 52 and 65 degrees
    SHOWS = [0.3, 0.7], // the share of a kind round a place at which it starts to show, and at which nothing else does
    TREE_LINE = 1900, // m: about where the woods end here; trees are drawn smaller toward it
    SPRUCE = [950, 1350]; // m: the woods turn from leafy to spruce between these heights
  const isWater = (x, y) => LAKES.some(L => y < L.level && L.where(x));
  // How much of the ground round (x, z) is of a kind, 0..1: between the four points of the cover grid.
  function share(kind, x, z) {
    const G = COVER,
      c = G.cells,
      fx = clamp((x - G.x0) / G.step, 0, G.nx - 1.001),
      fz = clamp((z - G.z0) / G.step, 0, G.nz - 1.001),
      ix = fx | 0,
      iz = fz | 0,
      i = iz * G.nx + ix,
      tx = fx - ix,
      tz = fz - iz;
    return (
      ((c[i] === kind) * (1 - tx) + (c[i + 1] === kind) * tx) * (1 - tz) +
      ((c[i + G.nx] === kind) * (1 - tx) + (c[i + G.nx + 1] === kind) * tx) * tz
    );
  }
  // The same with a ragged edge, 0 or 1 away from it: the grid's own edges are straight lines 20 m long.
  const patch = (kind, x, z) => smooth(SHOWS[0], SHOWS[1], share(kind, x, z) + 0.3 * (vnoise(x * 0.03, z * 0.03 + kind) - 0.5));
  // 0 at the launches and on the landing fields of all the sites, 1 away from them: no woods stand there.
  const OPEN = { clear: (x, z) => cleared(x, z) }; // (0 no woods .. 1: speed-course.js opens a race's lane in it)
  const cleared = (x, z) =>
    Object.values(SITES).reduce(
      (k, S) =>
        k * smooth(90, 170, Math.hypot(x - S.start.x, z - S.start.z)) * smooth(S.lz.r, S.lz.r + 80, Math.hypot(x - S.lz.x, z - S.lz.z)),
      1
    );
  /* The woods at (x, z), 0 none .. 1 solid, with an edge some 30 m wide that wanders: the grid's share from five points SOFT m apart
     and a noise on it. (The grid's own edges are steps of 20 m, and the engine paints the ground with a colour every 10 m or coarser:
     with a sharp edge the woods are jagged dark patches on the meadows.) No woods on the walls, and none within RIM.d m of a wall's rim
     or foot: the engine's sheet of treetops (world/canopy.js) has cells of up to 25 m, and one with a corner in the woods and the next
     down the wall hangs over the rock as a green curtain. */
  const SOFT = 16,
    RIM = { d: 40, keeps: 34, none: 48 }, // m: woods as they are while the ground d m away is no more than `keeps` higher or lower; none from `none`
    AROUND = [1, 0, 0.7, 0.7, 0, 1, -0.7, 0.7, -1, 0, -0.7, -0.7, 0, -1, 0.7, -0.7];
  const step = (x, z) => {
    const y = height(x, z);
    let most = 0;
    for (let i = 0; i < 16; i += 2) most = Math.max(most, Math.abs(height(x + AROUND[i] * RIM.d, z + AROUND[i + 1] * RIM.d) - y));
    return most;
  };
  const woods = (x, z) => {
    const s =
      0.36 * share(KIND.woods, x, z) +
      0.16 *
        (share(KIND.woods, x + SOFT, z) + share(KIND.woods, x - SOFT, z) + share(KIND.woods, x, z + SOFT) + share(KIND.woods, x, z - SOFT));
    if (s <= 0.03) return 0;
    return (
      clamp((s + 0.34 * (vnoise(x * 0.022, z * 0.022 + 1) - 0.5) - 0.2) / 0.6, 0, 1) *
      OPEN.clear(x, z) *
      smooth(0.5, 0.7, flatness(x, z, 15)) *
      smooth(RIM.none, RIM.keeps, step(x, z))
    );
  };
  // For the engine's sheet of treetops and the dark it paints under it (world/canopy.js, engine-world.js): both go from nothing at 0.3 to
  // all at 0.62, which here is the whole width of the woods' edge
  const canopy = (x, z) => {
    const w = woods(x, z);
    return w > 0.02 ? 0.3 + 0.4 * w : 0;
  };
  // The up part of the ground's normal at (x, z), from the lidar ground over 2d metres: 1 flat .. 0 a wall.
  const flatness = (x, z, d) => {
    const s = slope(x, z, d);
    return 1 / Math.sqrt(1 + s * s);
  };
  // How far the ground at (x, y, z) stands out of the ground RELIEF.d metres round it: 1 on a rib or a crest, -1 in a gully, 0 on an even slope.
  const RELIEF = { d: 45, full: 18 }; // m: full is the height above (or below) the ground around at which it counts in full
  const relief = (x, y, z) =>
    clamp(
      (y - (height(x + RELIEF.d, z) + height(x - RELIEF.d, z) + height(x, z + RELIEF.d) + height(x, z - RELIEF.d)) / 4) / RELIEF.full,
      -1,
      1
    );
  // The shares of the ground at (x, z) that is ny flat and stands out by rib (relief()), into out: [rock, snow, grass] (what is left of 1
  // after them is scree). Snow lies in the gullies of a face that is too steep for it on the ribs.
  function bare(x, z, ny, rib, out) {
    const stony = patch(KIND.bare, x, z);
    out[0] = Math.max(smooth(ROCK[0], ROCK[1], ny + 0.05 * vnoise(x * 0.012, z * 0.012 + 5)), stony * smooth(0.97, 0.86, ny)); // (bare ground is rock from 15 to 30 degrees up, scree where it lies flatter)
    out[1] = patch(KIND.snow, x, z) * smooth(SNOW_CLIFF[1], SNOW_CLIFF[0], ny - (rib > 0 ? 0.08 : 0.14) * rib);
    out[2] = 1 - stony;
    return out;
  }

  let C = null; // the colours, made when first asked for
  const spruceAt = y => smooth(SPRUCE[0], SPRUCE[1], y); // how much of the woods at this height is spruce, 0..1
  const MAX_ROCK = 0.215; // the darkest tone of rock on Max (see color())
  let SHEET_SPRUCE = null; // the sheet of treetops' spruce green (lighter than C.spruce: the engine darkens the sheet with its picture of crowns)
  const shares = [0, 0, 0];
  // The colour of the ground at (x, y, z). The engine's ny goes by its mesh, which is coarse far away; the lidar ground tells it better.
  function color(x, y, z, ny, out) {
    if (!C)
      C = {
        valley: U.lin(0x6da544), // the mown meadows of the valley floor
        alp: U.lin(0x8a9a50), // the high pastures
        forest: U.lin(0x34522c), // the leafy woods of the valley floors
        spruce: U.lin(0x26402f), // the spruce of the slopes: darker and a little blue
        dark: U.lin(0x24402a),
        scree: U.lin(0x8d877b),
        rock: U.lin(0x7d7b76),
        band: U.lin(0x4f4c49), // the darker beds of the limestone
        snow: U.lin(0xf4f7fb),
        ice: U.lin(0xb9d3e3), // bare glacier ice, low on the glaciers
        village: U.lin(0x9c948a), // roofs, yards and roads between the gardens
        water: U.lin(0x2f8f96), // the two lakes
        stream: U.lin(0x6f9fa3) // tarns, reservoirs and the wide beds of the glacier streams
      };
    if (isWater(x, y)) return out.copy(C.water);
    const flat = flatness(x, z, 15),
      rib = relief(x, y, z),
      [rock, snow, grass] = bare(x, z, flat, rib, shares),
      w = woods(x, z),
      n = vnoise(x * 0.02, z * 0.02),
      beds = 0.5 + 0.5 * Math.sin(y * 0.05 + 2.5 * vnoise(x * 0.0015, z * 0.0015 + 2)); // the rock's layers lie nearly level
    out.copy(C.valley).lerp(C.alp, smooth(1100, 2100, y)); // meadows, yellower with height
    out.lerp(C.scree, 1 - grass);
    out.lerp(C.village, 0.6 * patch(KIND.built, x, z));
    out
      .lerp(C.forest, w)
      .lerp(C.spruce, 0.9 * w * spruceAt(y))
      .lerp(C.dark, w * smooth(-0.2, 0.6, fbm(x * 0.0025 + 9, z * 0.0025, 3)) * 0.5);
    out.lerp(C.rock, rock).lerp(C.band, rock * beds * 0.6);
    out.lerp(C.snow, snow).lerp(C.ice, snow * smooth(0.2, 0.7, vnoise(x * 0.003 + 7, z * 0.003)) * smooth(3100, 2500, y) * 0.6);
    out.lerp(C.stream, 0.8 * patch(KIND.water, x, z) * smooth(0.9, 0.97, flat));
    // Gullies darker and ribs lighter, rock most of all: far off, where the engine's mesh is too coarse to shade them, this is the face's relief
    out.multiplyScalar((0.94 + 0.1 * n) * (1 + (0.1 + 0.22 * rock * (1 - snow)) * rib));
    /* Max paints the far ground from a picture of the country from above (render/ultra/country-photo.js), which reads two things into
       the world's own colour: dark ground is a wood's floor and gets brush (`bush`), and ground with more red than green is bare clay
       with grass creeping in. So the dark beds and gullies of a wall came out as green streaks on olive. On Max the rock keeps a tone
       above the first and loses the red of the second; the picture has shadows and beds of its own. */
    if (rock > 0 && SW.ultra && SW.ultra.max) {
      const k = smooth(0.15, 0.5, rock * (1 - snow));
      if (out.r > out.g) out.r = lerp(out.r, 0.97 * out.g, k);
      const tone = 0.25 * out.r + 0.65 * out.g + 0.1 * out.b; // (as that picture weighs it)
      if (tone < MAX_ROCK) out.multiplyScalar(lerp(1, MAX_ROCK / tone, k));
    }
    return out;
  }
  // For Ultra and Max: [open, built, water, a place with a look of its own]. All of it has its own look: no crops, hedges or barns up here.
  function land(x, z, out) {
    const y = height(x, z);
    out[0] = 1 - woods(x, z);
    out[1] = share(KIND.built, x, z);
    out[2] = isWater(x, y) ? 1 : 0;
    out[3] = 1;
    return out;
  }
  // Ground with no grass on it: rock, scree, snow and water.
  function noGrass(x, z) {
    if (isWater(x, height(x, z))) return true;
    bare(x, z, flatness(x, z, 6), 0, shares);
    return shares[0] > 0.3 || shares[1] > 0.3 || shares[2] < 0.5 || share(KIND.built, x, z) > 0.5;
  }
  // A place to land: open, not too steep, no water.
  const meadow = (x, z) => canopy(x, z) < 0.3 && slope(x, z, 8) < 0.25 && !isWater(x, height(x, z));
  function treeDensity(x, y, z, steep) {
    if (steep > 1.2) return 0;
    const w = woods(x, z);
    return 0.8 * smooth(0.1, 0.35, w) * smooth(0.95, 0.55, w); // single trees along the edge of the woods; inside it is one sheet of treetops
  }

  /* ---------- 3. The sites ---------- */
  /* Each: where the pilot stands and the way the run goes, down the slope (start: x, z, dx, dz), the landing field (lz: its middle and
     how far round it there are no woods), the wind's shape, and the sun the ground is painted for (compass, degrees up).
     The wind (src/sim/wind.js; from0 and from1 are degrees from the way the launch faces, compass) is a fine late morning's: on the
     valley floor (alt0) the valley wind, which blows up the valley as the mountains warm, from the north at Stechelberg and from the
     west at Grund; from alt1 up it comes up the sunlit slope onto the launch, as the air there does at that hour, and over 2,000 m the
     engine adds its own gentle growth with height (ALOFT). In between it turns from the one to the other, through north-east.
     So a landing is flown along the valley floor, into the valley wind, as the federation's board at Grund tells pilots to. The places are the real ones (docs/JUNGFRAU.md, "The real
     launches"): Wurmegg and the field at the Schilthorn cable car's valley station from the German federation's list of sites, Grund from
     the Swiss federation's board for Grindelwald, the Niederhorn's ramp and the field at Lehn from OpenStreetMap and the Interlaken club.
     The Niederhorn has the wind of a day with a light west wind, the one its ramp is for (it faces west; the paraglider launches on the
     same top face south and have that wind in their back): from the west off Lake Thun on the valley floor, as the valley wind
     blows there toward Interlaken, and from a little south of west onto the ramp.
     A site with a ramp: `ramp` (ramp() below), and `start` is where the pilot stands on its planks. sock: where the launch's windsock
     stands, m [down the run, to its right] from the start (10 down and 14 right unless given). */
  const SUN = { az: 158, elev: 52 }, // late morning in summer: the light rakes along both walls of the Lauterbrunnen valley
    // Where the house thermals start their way up the slope: Mürren's terrace, Birg, the Schilthorn's ridge, Wengen, Männlichen,
    // Kleine Scheidegg, Lauterbrunnen, Stechelberg, Grindelwald and First
    HOUSE = [[-5300, 3300], [-7906, 3113], [-9000, 3900], [-2954, -2007], [-1652, -2950], [43, 530], [-3940, -334], [-4481, 5250], [6165, -3838], [7153, -7703]], // prettier-ignore
    // The thermals in front of the launches, where a pilot reaches them straight off the hill: the lip of the wall under Mürren, which
    // lets go of the air that climbs the rock (450 m out, 1,500 m), and the meadows under Männlichen, 1,000 m out toward Grindelwald
    // (1,940 m): the slope in front of that launch falls little more steeply than a glider sinks, so any nearer one is still low over the grass.
    // (The Schilthorn's is a house thermal that climbs to the crest by itself: 225 m in front of the launch. The Niederhorn's is in NORTH.)
    FRONT = [[-5117, 3798], [-401, -2734]], // prettier-ignore
    // The landing fields. r: no woods within this of the middle, m; field: the meadow itself, to its edge (lzM)
    LEHN = { x: -10546, z: -10010, r: 200, field: 130 }, // Lehn, the hang gliders' and paragliders' field at Unterseen by Lake Thun, 565 m: a flat meadow, the place OpenStreetMap gives
    STECHELBERG = { x: -4442, z: 3802, r: 200, field: 130 }, // beside the Schilthorn cable car's valley station, 859 m
    GRUND = { x: 5310, z: -3290, r: 160, field: 120 }; // the meadow at Grindelwald Grund, 952 m: the flat of the valley floor, 100 m south of the federation's point, which lies at the slope's foot here
  const SITES = {
    niederhorn: {
      name: 'Niederhorn',
      sub: 'Swiss Alps · 6,340 ft · 4,490 ft AGL',
      blurb:
        'The Niederhorn, the last ridge of the Alps above Lake Thun, and the hang gliders’ launch there: a wooden ramp on the lip of a cliff that falls 800 m into the Justistal. You run off it toward the west with the lake at your feet. Turn left along the rim and round the corner: across Interlaken stand the Eiger, Mönch and Jungfrau. The landing field is Lehn, by the lake, 1,370 m down. The long tasks cross Interlaken to the Lauterbrunnen valley and the big walls.',
      // On the planks, 10.8 m from the ramp's lip, which is the place OpenStreetMap gives for the "Startrampe Niederhorn Delta" (wood, faces west): the rim of the
      // flat top 45 m south-west of the transmitter tower. The way it points is the way the cliff falls there, a little south of west
      start: { x: -14404.4, z: -13262.9, dx: -0.9848, dz: 0.1736 },
      ramp: { back: 1.2, long: 12, wide: 5, fall: 18, rise: 0.4 },
      sock: [10, 8], // on the cliff's lip to the right of the ramp, where the pilot sees it from the planks
      lz: LEHN,
      wind: { alt0: 570, alt1: 1900, mph0: 5, mph1: 8, from0: 15, from1: 0, compass: 260 },
      sun: SUN
    },
    murren: {
      name: 'Mürren',
      sub: 'Swiss Alps · 5,590 ft · 2,780 ft AGL',
      blurb:
        'The Lauterbrunnen valley in the Bernese Oberland: a trench a kilometre wide between walls up to 800 m high, with waterfalls down both. You run down the meadow of Wurmegg above Mürren, as the pilots there do, and 600 m out the ground is gone: the wall, with the Eiger, Mönch and Jungfrau across the valley. The air that climbs the sunlit wall carries you up. The landing field lies at its foot, beside the cable car station.',
      start: { x: -5567, z: 3798, dx: 1, dz: 0 }, // Wurmegg, 1,705 m: a meadow that falls 22 degrees to the east, 650 m back from the lip of the wall
      lz: STECHELBERG,
      wind: { alt0: 900, alt1: 1700, mph0: 5, mph1: 7, from0: -90, from1: 0, compass: 90 },
      sun: SUN
    },
    schilthorn: {
      name: 'Schilthorn',
      sub: 'Swiss Alps · 9,720 ft · 6,900 ft AGL',
      blurb:
        'The Schilthorn, 2,970 m, above Mürren. The launch is short and stony: a few steps off the summit and the scree falls away under you, with the Eiger, Mönch and Jungfrau in a row across the valley. You glide down past the Birg and over the terrace of Mürren, and then the ground drops away again: the Lauterbrunnen wall, with the landing field at its foot, 2,100 m under the launch.',
      start: { x: -9588, z: 3714.5, dx: 0.8829, dz: 0.4695 }, // 18 m off the summit toward the east-south-east, where the scree begins to fall (33 degrees): the Jungfrau a little left of ahead
      lz: STECHELBERG,
      wind: { alt0: 900, alt1: 2600, mph0: 4, mph1: 9, from0: -118, from1: 0, compass: 118 },
      sun: SUN
    },
    mannlichen: {
      name: 'Männlichen',
      sub: 'Swiss Alps · 7,270 ft · 4,140 ft AGL',
      blurb:
        'Männlichen, the grass ridge between Lauterbrunnen and Grindelwald. You run down the meadow by the lift station, 2,215 m, toward Grindelwald, with the Wetterhorn ahead and the north face of the Eiger, 1,800 m of dark rock, to your right. The landing field is at Grund on the floor of the Grindelwald valley, 7 km out and 1,260 m down: into the wind that is a long glide, so use the lift of the slope and the thermals on the way.',
      start: { x: -1386, z: -2560, dx: 0.9848, dz: 0.1736 }, // the east edge of the flat top, 50 m from the upper station of the chairlift from the Grindelwald side, where the meadow begins to fall (19 degrees): the site guides' marked east launch. Not the ridge from there to the summit, where they forbid a launch to the east
      lz: GRUND,
      wind: { alt0: 950, alt1: 2100, mph0: 5, mph1: 8, from0: -190, from1: 0, compass: 100 },
      sun: SUN
    }
  };
  const RUN = 12; // m: the run down the slope before the feet leave the ground

  /* The launch ramp of a site that has one (S.ramp): planks from `back` m behind the pilot to `long` m further, the way the launch points,
     `wide` m across. They begin `rise` m over the ground and fall `fall` degrees, on beams and posts down to the rock.
     Its place and that it is wood and faces west are real (the site's entry in SITES); its size, its steepness and its look are not known
     and are those of other alpine hang glider ramps (docs/JUNGFRAU.md, "The real launches").
     top(x, z): the height of its planks at (x, z), or far below where it is not (world.surface: solid, though not part of the drawn ground).
     draw(api): the planks, the beams under them and the posts. */
  const RAMP = { thick: 0.3, posts: [0.6, 4.2, 8, 11.6], board: 0.22, gap: 0.03 }; // m; posts: where they stand, from the back end
  function ramp(S) {
    const R = S.ramp,
      n = Math.hypot(S.start.dx, S.start.dz),
      ax = S.start.dx / n,
      az = S.start.dz / n,
      bx = S.start.x - ax * R.back, // its back end
      bz = S.start.z - az * R.back,
      fall = (R.fall * Math.PI) / 180,
      y0 = height(bx, bz) + R.rise,
      topAt = u => y0 - Math.tan(fall) * u, // the planks u m from the back end
      at = (u, v) => [bx + ax * u - az * v, bz + az * u + ax * v]; // u m along the ramp, v m to its right
    function top(x, z) {
      const u = (x - bx) * ax + (z - bz) * az,
        v = (z - bz) * ax - (x - bx) * az;
      return u >= -0.5 && u <= R.long && Math.abs(v) <= R.wide / 2 ? topAt(Math.max(0, u)) : -1e9;
    }
    function draw(api) {
      const { THREE, add, lin } = api,
        dark = new THREE.MeshLambertMaterial({ color: lin(0x4a3b2b) }),
        turn = Math.atan2(-az, ax),
        // a piece that lies along the ramp: its own x down the planks, tilted with them
        lie = m => {
          m.rotation.order = 'YXZ';
          m.rotation.y = turn;
          m.rotation.z = -fall;
          return m;
        },
        piece = (geometry, u, v, under, tilted) => {
          const m = new THREE.Mesh(geometry, dark),
            [x, z] = at(u, v);
          m.position.set(x, topAt(u) - under, z);
          if (tilted) lie(m);
          else m.rotation.y = turn;
          add(m, true, true);
        };
      // The planks: boards laid across, in four tones, on a dark slab that shows through the gaps
      const step = RAMP.board + RAMP.gap,
        count = Math.floor(R.long / step),
        tones = [0x9a7b55, 0x8c6e4a, 0xa4855d, 0x937352].map(h => new THREE.Color(lin(h))),
        boards = new THREE.InstancedMesh(new THREE.BoxGeometry(RAMP.board, 0.06, R.wide), new THREE.MeshLambertMaterial(), count),
        one = lie(new THREE.Object3D());
      for (let i = 0; i < count; i++) {
        const u = (i + 0.5) * step,
          [x, z] = at(u, 0);
        one.position.set(x, topAt(u) - 0.03, z);
        one.updateMatrix();
        boards.setMatrixAt(i, one.matrix);
        boards.setColorAt(i, tones[(i * 7) % 4]);
      }
      add(boards, true, true);
      const long = R.long / Math.cos(fall); // (along the planks)
      piece(new THREE.BoxGeometry(long, RAMP.thick - 0.05, R.wide - 0.1), R.long / 2, 0, 0.05 + (RAMP.thick - 0.05) / 2, true);
      const sides = [-R.wide / 2 + 0.4, R.wide / 2 - 0.4];
      for (const v of [sides[0], 0, sides[1]]) piece(new THREE.BoxGeometry(long, 0.4, 0.25), R.long / 2, v, RAMP.thick + 0.2, true); // the beams
      // The posts: under each side, from 1.5 m in the ground up to the beams, and a rail across each pair that stands clear of the ground
      const under = RAMP.thick + 0.4;
      for (const u of RAMP.posts) {
        let clear = 1e9;
        for (const v of sides) {
          const tall = topAt(u) - under - height(...at(u, v)) + 1.5;
          clear = Math.min(clear, tall - 1.5);
          if (tall > 0.5) piece(new THREE.CylinderGeometry(0.16, 0.2, tall, 8), u, v, under + tall / 2);
        }
        if (clear > 0.8) piece(new THREE.BoxGeometry(0.16, 0.16, R.wide - 0.8), u, 0, under + clear * 0.6);
      }
    }
    return { top, draw };
  }
  // The ramps of the map, made when first asked for, and the height of their planks at (x, z) (far below where none is)
  let RAMPS = null;
  const ramps = () =>
      RAMPS ||
      (RAMPS = Object.values(SITES)
        .filter(S => S.ramp)
        .map(ramp)),
    planks = (x, z) => ramps().reduce((y, D) => Math.max(y, D.top(x, z)), -1e9);

  /* ---------- Named places ----------
     The peaks, passes, villages, lakes and waterfalls of the map: [name, kind, x, z, height in m as the maps give it, rank]. x and z are this
     map's metres; a peak's are the highest point of this ground, which stands within 25 m of the height given (40 m ground, far out) or
     within 10 m (the flying area). rank 1: known far and wide, shown from far off; 2: the rest. Read by the name labels
     (worlds/jungfrau-labels.js) and by anything else that wants to know where things are (SW.jungfrau.PLACES, world.places). */
  const PLACES = [
    ['Eiger', 'peak', 3427, 1373, 3967, 1],
    ['Mönch', 'peak', 2829, 3490, 4110, 1],
    ['Jungfrau', 'peak', 194, 5931, 4158, 1],
    ['Schilthorn', 'peak', -9608, 3699, 2970, 1],
    ['Männlichen', 'peak', -1740, -3120, 2343, 1],
    ['Wetterhorn', 'peak', 11804, -5485, 3692, 1],
    ['Schreckhorn', 'peak', 12082, -74, 4078, 1],
    ['Finsteraarhorn', 'peak', 12726, 5760, 4274, 1], // the highest of the map, outside the flying area
    ['Aletschhorn', 'peak', 2636, 13876, 4193, 1],
    ['Gross Fiescherhorn', 'peak', 7751, 4243, 4049, 2],
    ['Breithorn', 'peak', -6354, 12439, 3780, 2],
    ['Grosshorn', 'peak', -3723, 11526, 3754, 2],
    ['Gspaltenhorn', 'peak', -10164, 8801, 3436, 2],
    ['Blüemlisalp', 'peak', -14366, 11319, 3661, 2],
    ['Mettenberg', 'peak', 9045, -2122, 3104, 2],
    ['Faulhorn', 'peak', 2920, -9437, 2681, 2],
    ['Schynige Platte', 'peak', -4066, -7202, 2076, 2],
    ['Birg', 'peak', -7860, 3180, 2677, 2],
    ['Lauberhorn', 'peak', -963, -254, 2472, 2],
    ['Tschuggen', 'peak', -850, -1119, 2521, 2],
    ['Niederhorn', 'peak', -14150, -13434, 1963, 1],
    ['Burgfeldstand', 'peak', -12735, -14646, 2063, 2],
    ['Gemmenalphorn', 'peak', -11881, -15646, 2061, 2],
    ['Sigriswiler Rothorn', 'peak', -14640, -15553, 2051, 2],
    ['Harder Kulm', 'peak', -8430, -11895, 1322, 2], // (the lookout over Interlaken at the end of the Harder's ridge)
    ['Augstmatthorn', 'peak', -2564, -16921, 2137, 2],
    ['Morgenberghorn', 'peak', -12800, -3500, 2249, 2],
    ['Sulegg', 'peak', -8360, -3420, 2413, 2],
    ['Schwalmere', 'peak', -11000, -250, 2777, 2],
    ['Dreispitz', 'peak', -15400, -200, 2520, 2],
    ['Kleine Scheidegg', 'pass', 36, 564, 2061, 1],
    ['Jungfraujoch', 'pass', 1471, 4667, 3463, 1],
    ['Grosse Scheidegg', 'pass', 10730, -7388, 1962, 2],
    ['First', 'pass', 7153, -7703, 2167, 2], // (the gondola's top station above Grindelwald, where the Swiss league's tasks start)
    ['Mürren', 'village', -5197, 3487, 1638, 1],
    ['Lauterbrunnen', 'village', -4024, -333, 795, 1],
    ['Wengen', 'village', -2954, -2007, 1274, 1],
    ['Grindelwald', 'village', 6165, -3838, 1034, 1],
    ['Interlaken', 'village', -7521, -10652, 566, 1],
    ['Gimmelwald', 'village', -5296, 4921, 1363, 2],
    ['Stechelberg', 'village', -4528, 5228, 910, 2],
    ['Isenfluh', 'village', -5046, -3418, 1081, 2],
    ['Zweilütschinen', 'village', -4540, -4621, 652, 2],
    ['Burglauenen', 'village', 1116, -5213, 890, 2],
    ['Wengernalp', 'village', -1099, 1616, 1874, 2],
    ['Alpiglen', 'village', 2929, -1090, 1616, 2],
    ['Beatenberg', 'village', -13638, -11395, 1226, 1],
    ['Unterseen', 'village', -8559, -10743, 568, 2],
    ['Bönigen', 'village', -5095, -10936, 567, 2],
    ['Wilderswil', 'village', -7522, -8106, 592, 2],
    ['Ringgenberg', 'village', -5016, -12680, 632, 2],
    ['Iseltwald', 'village', 131, -13384, 572, 2],
    ['Habkern', 'village', -7433, -15244, 1075, 2],
    ['Saxeten', 'village', -9822, -5162, 1099, 2],
    ['Merligen', 'village', -17055, -11733, 569, 2],
    ['Leissigen', 'village', -14340, -7036, 580, 2],
    ['Lake Thun', 'lake', -14500, -9200, 558, 1], // (a lake's place: out on the water, where its name stands)
    ['Lake Brienz', 'lake', -2500, -13200, 564, 1],
    ['Staubbach falls', 'falls', -4106, 1, 1100, 1], // (height: the lip of the wall it falls from, 297 m of free fall)
    ['Trümmelbach falls', 'falls', -3648, 2288, 830, 2], // (inside the east wall: the place is their mouth)
    ['Mürrenbach falls', 'falls', -4643, 3850, 1280, 2] // (the wall beside the cable car station: Switzerland's highest, 417 m in five steps)
  ].map(([name, kind, x, z, y, rank]) => ({ name, kind, x, z, y, rank }));

  /* ---------- Cross-country tasks ----------
     Each launch has four: two shorter ones, which the menu lists as its sport class, and two longer ones, its open class
     (src/ui/menus.js). They follow what pilots fly here (docs/JUNGFRAU.md, "The tasks"): the run along the wall of the waterfalls,
     the climb to the Schilthorn, the Eiger with the wide cylinder that a race across the Alps puts round it, the legs between the
     Schilthorn, Männlichen and Kleine Scheidegg of the Swiss league's tasks at Grindelwald, and the Eiger's north wall. From the
     Niederhorn: over the lake and home, the run along its ridge, and across Interlaken into the Lauterbrunnen valley and back.
     Each launch has one open class task over the high peaks: all three giants from Mürren, the Jungfrau from the Schilthorn, the
     Jungfrau one way into the Lauterbrunnen valley from the Niederhorn, and the Eiger and the foot of the Wetterhorn from Männlichen.
     A turnpoint is a cylinder (src/modes/xc.js): its middle and radius, any height. Round a summit it is SUMMIT m, so that only a glider
     up at the top is inside: the ground under the rest of it lies no more than 700 m lower.
     All are flown alone (solo): the other pilots of src/modes/rivals.js line up at a ramp that points north, and there is none here.
     To add one: a row in TASKS under its launch, with a mode key of SW.SPORT or SW.OPEN (src/modes/comp.js), then `npm run site-cards`. */
  const SUMMIT = 250;
  // Where the tasks turn: x, z, radius (m), the name on the cylinder, and the name in the menu's line. The summits are the highest
  // points of this ground, within 10 m of the map's.
  const TURNS = {
    eiger: [3427, 1373, SUMMIT, 'EIGER SUMMIT', 'Eiger'],
    monch: [2829, 3490, SUMMIT, 'MÖNCH SUMMIT', 'Mönch'],
    jungfrau: [194, 5931, SUMMIT, 'JUNGFRAU SUMMIT', 'Jungfrau'],
    eigerWide: [3427, 1373, 1500, 'EIGER', 'round the Eiger'], // (the cylinder of the race: you turn at the foot of its north wall)
    northWall: [3200, 300, 400, 'EIGER NORTH WALL', 'the Eiger north wall'], // over the foot of the wall, 1,700 m under the summit
    schilthorn: [-9608, 3699, 400, 'SCHILTHORN', 'the Schilthorn'],
    grosse: [10730, -7388, 600, 'GROSSE SCHEIDEGG', 'the Grosse Scheidegg under the Wetterhorn'],
    birg: [-7860, 3180, 400, 'BIRG', 'Birg'],
    murren: [-5197, 3487, 400, 'MÜRREN', 'Mürren'],
    stechelberg: [-4528, 5228, 400, 'STECHELBERG', 'Stechelberg'],
    staubbach: [-4106, 1, 400, 'STAUBBACH FALLS', 'the Staubbach falls'],
    scheidegg: [36, 564, 500, 'KLEINE SCHEIDEGG', 'Kleine Scheidegg'],
    mannlichen: [-1740, -3120, 500, 'MÄNNLICHEN', 'Männlichen'],
    grindelwald: [6165, -3838, 400, 'GRINDELWALD', 'Grindelwald'],
    pfingstegg: [7276, -2735, 400, 'PFINGSTEGG', 'Pfingstegg'],
    leissigen: [-14340, -7036, 600, 'LEISSIGEN', 'Leissigen'], // on the south shore of Lake Thun
    wengen: [-2954, -2007, 400, 'WENGEN', 'Wengen'],
    burgfeldstand: [-12735, -14646, 400, 'BURGFELDSTAND', 'the Burgfeldstand'],
    harder: [-8430, -11895, 400, 'HARDER KULM', 'Harder Kulm'],
    schynige: [-4066, -7202, 500, 'SCHYNIGE PLATTE', 'the Schynige Platte']
  };
  // By launch and mode key: the task's name, a good time (s, for the speed points: src/sim/free-score.js) and its turnpoints in order.
  // The goal is the launch's landing field, or another one that stands last in the row (GOALS). A good time is about what the pilot of tests/jungfrau-tasks.cjs takes on the class's
  // glider on a flight that goes well (the Sport 3; the Litespeed RX for an open class task): a player who climbs no more than is needed beats it.
  const TASKS = {
    niederhorn: {
      xc: ['Across Lake Thun', 1080, 'leissigen'],
      xs2: ['Along the ridge', 1200, 'burgfeldstand', 'harder'],
      xco: ['Waterfalls and back', 4800, 'schynige', 'staubbach'],
      xcp: ['Over the Jungfrau', 6000, 'schynige', 'jungfrau', 'stechelbergField']
    },
    murren: {
      xc: ['Waterfall wall', 1500, 'staubbach', 'stechelberg'],
      xs2: ['Up the Schilthorn', 2400, 'birg', 'schilthorn'],
      xco: ['Round the Eiger', 2700, 'scheidegg', 'eigerWide'],
      xcp: ['Three giants', 4800, 'eiger', 'monch', 'jungfrau']
    },
    schilthorn: {
      xc: ['Across to Wengen', 2100, 'murren', 'wengen'],
      xs2: ['Waterfall wall', 1200, 'murren', 'staubbach'],
      xco: ['Across to Männlichen', 2400, 'mannlichen', 'scheidegg'],
      xcp: ['Jungfrau and back', 4500, 'jungfrau', 'birg']
    },
    mannlichen: {
      xc: ['Eiger north wall', 1800, 'scheidegg', 'northWall'],
      xs2: ['Grindelwald valley', 1500, 'grindelwald', 'pfingstegg'],
      xco: ['Schilthorn and back', 3300, 'schilthorn', 'scheidegg'],
      xcp: ['Eiger and Wetterhorn', 3900, 'eiger', 'grosse']
    }
  };
  const GOALS = { stechelbergField: { x: STECHELBERG.x, z: STECHELBERG.z, name: 'STECHELBERG GOAL', word: 'Stechelberg' } };
  // Tasks whose course was once another one under the same key: their best scores are kept apart from the old course's (bestSuffix, ui/menus.js)
  const REVISED = { niederhorn: ['xc', 'xcp'], schilthorn: ['xc', 'xcp'], mannlichen: ['xcp'] };
  // The tasks of launch `key` as src/modes/xc.js reads them (world.xcTasks). The menu's line names the turnpoints and the length.
  function tasksOf(key, S) {
    const out = {};
    for (const [mode, [title, ref, ...all]] of Object.entries(TASKS[key])) {
      const away = GOALS[all[all.length - 1]], // (a goal in another valley)
        turns = away ? all.slice(0, -1) : all,
        goal = { x: (away || S.lz).x, z: (away || S.lz).z, r: 200, name: away ? away.name : 'LZ GOAL' };
      const tps = turns.map(k => ({ x: TURNS[k][0], z: TURNS[k][1], r: TURNS[k][2], name: TURNS[k][3] }));
      let km = 0,
        prev = S.start;
      for (const p of [...tps, goal]) {
        km += Math.hypot(p.x - prev.x, p.z - prev.z) / 1000;
        prev = p;
      }
      const words = turns.map(k => TURNS[k][4]).join(', ');
      out[mode] = {
        name: `${S.name}: ${title}`,
        short: title,
        cls: SW.OPEN.includes(mode) ? 'open' : 'sport', // sport: within reach of a Falcon or a Sport 3; open: long glides, for a Litespeed RX or a T3
        sub: `${words[0].toUpperCase()}${words.slice(1)}, ${away ? `goal at ${away.word}, ` : ''}${Math.round(km)} km`,
        solo: true,
        rev: (REVISED[key] || []).includes(mode) ? 2 : 1,
        ref,
        tps,
        goal
      };
    }
    return out;
  }

  /* What stands at the launches and on the landing fields of all the sites: a small windsock beside each run and a full one on each
     field, 60 m north of its middle. They show the wind as the glider feels it there. And the ramps, and what stands on the Niederhorn. */
  function furnish(api, world) {
    const { mat, windsock, parkVan } = SW.siteParts.builder(api),
      pole = mat(0x9a9d9f),
      fields = new Set();
    for (const S of Object.values(SITES)) {
      const n = Math.hypot(S.start.dx, S.start.dz),
        ax = S.start.dx / n,
        az = S.start.dz / n,
        [down, right] = S.sock || [10, 14]; // m down the run and to its right
      windsock(S.start.x + ax * down - az * right, S.start.z + az * down + ax * right, pole, 0.6);
      if (fields.has(S.lz)) continue;
      fields.add(S.lz);
      windsock(S.lz.x, S.lz.z - 60, pole);
    }
    for (const D of ramps()) D.draw(api);
    summit(api, mat);
    const van = world.setup && world.setup.van; // (yours, at the launch of this site: jungfrau-career.js)
    if (van) parkVan(van, 0.05);
  }
  /* The top of the Niederhorn, at the places OpenStreetMap gives: the transmitter tower 45 m north-east of the ramp, the mountain
     restaurant, and the top station of the gondola from Beatenberg, which the hang gliders ride up. Their places are real; their
     shapes and sizes are plain guesses (a round concrete tower with two decks and a banded mast, a long chalet, a hall).
     The restaurant and the station are houses as the villages' are (api.chalets), so on Max the real buildings take their place with
     all the others (render/ultra/alps-towns.js). The tower is this file's own on every level: Max puts no house so near a launch. */
  function summit(api, mat) {
    const { THREE, add, addBox, gridH } = api,
      tower = { x: -14400, z: -13303 },
      g = gridH(tower.x, tower.z),
      part = (r0, r1, tall, foot, hex) => {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, tall, 12), mat(hex));
        m.position.set(tower.x, g + foot + tall / 2, tower.z);
        add(m, true, true);
      };
    part(1.9, 2.3, 25, -1, 0xb9b5ad); // the shaft
    part(4.2, 3.6, 1.4, 13, 0xd8d5cf); // its two decks of aerials
    part(3.6, 3.1, 1.4, 18.5, 0xd8d5cf);
    for (let i = 0; i < 4; i++) part(0.4, 0.4, 3.5, 24 + i * 3.5, i % 2 ? 0xe8e6e0 : 0xc8372d); // the mast, in red and white
    addBox(tower.x, tower.z, 4.2, 4.2, g - 2, g + 38, 0, 'transmitter tower');
    api.chalets(
      [
        { x: -14321, y: gridH(-14321, -13295), z: -13295, w: 13, d: 26, h: 7, rot: Math.PI / 2, wood: true }, // the restaurant: its long side to the south
        { x: -14268, y: gridH(-14268, -13316), z: -13316, w: 14, d: 22, h: 8, rot: -0.317, wood: false } // the station: its long side along the cable, which leaves toward Beatenberg
      ],
      0x5b4a3f
    );
  }

  /* The sky (docs/JUNGFRAU.md, "The weather"). Cloud base, m above sea level: over the high ground on one of the summer's best days,
     when the main ridge of the Alps draws the air in from both sides and pilots climb over the four-thousanders (the film "Soaring
     giants" was flown on such a day: from the Jungfraujoch up 1,400 m, past the Eiger and the Mönch). The Jungfrau, 4,158 m, has 450 m
     of air over it, which the tasks over the three peaks need. An ordinary good day has its base at 3,000 to 3,800 m.
     REACH, m: how far over its ground a thermal climbs at the most ("very high" in the German federation's reading of a forecast is
     2,000 m over the ground). So one from a valley floor ends at 3,000 to 3,300 m in clear air, one from the terraces near 3,900 m, and
     only those from ground over 2,250 m reach the clouds (worlds/jungfrau-thermals.js). */
  const CREDIT = 'Mountains, air photos, buildings: \u00a9 swisstopo \u00b7 Land cover: ESA WorldCover 2021'; // shown small under the site's text in the menu (ui/menus.js); the terms are in README.md
  const CLOUD_BASE = 4600,
    REACH = 2200,
    THERMALS = { x0: -10500, z0: -7300, x1: 8000, z1: 7300 }, // where the thermals of the high Alps stand: from Wilderswil to the heads of the valleys
    /* The country north of them has a thermal field of its own: the Niederhorn's ridge, Beatenberg, Interlaken between its lakes, the
       Harder and the north side of the Schynige Platte and the Faulhorn. These are lower hills in front of the Alps, and the air over
       them climbs less high than over the main ridge: reach m over its ground at the most, so about 3,200 m over the Niederhorn's
       ridge and 1,900 m over Interlaken, in clear air. count: how many; seed: its own random numbers, so that the field of the high
       Alps is the same with it and without. house and front as HOUSE and FRONT: the Niederhorn's and the Burgfeldstand's south
       faces, Amisbühl, the Harder over Interlaken and further east, Interlaken, the Schynige Platte's north-west side; and one in
       front of the ramp, 400 m out, straight on the way you launch: the air that climbs the cliff. With the wind it leans back
       along that line, toward the ramp and then over the top (off the line it would lean onto the Flöschhorn, the knob south-west
       of the ramp), so a pilot who circles in it is carried over the ridge, to the side the tasks lead to. */
    NORTH = {
      box: { x0: -15600, z0: -14900, x1: 8000, z1: -7300 },
      reach: 1300,
      count: 70,
      seed: 47,
      house: [[-13900, -12600], [-12600, -13900], [-10700, -12400], [-8430, -11700], [-6400, -13300], [-7600, -10400], [-5200, -8400]], // prettier-ignore
      front: [[-14809, -13192]]
    },
    TOWNS = { x0: -16600, z0: -15300, x1: 9000, z1: 8300 }; // where houses stand: the flying area, as far as the fine ground and the thermals go

  /* The ground tiles (world/terrain-tiles.js): 10 m cells close by on a computer; a phone has no ground finer than 40 m. k: a tile is split
     while the camera is nearer than k of its sizes. Ultra and Max split further out than the other sites do, because here the far ground
     is rock faces that stand in full view: 1.8 times the tiles of `plain`, so its cache is larger too. */
  const TILES = {
    phone: { x0: BASE.x0, z0: BASE.z0, roots: [1, 1], levels: 8, cell: 10, base: 2, k: 1.4 },
    plain: { x0: BASE.x0, z0: BASE.z0, roots: [1, 1], levels: 8, cell: 10, k: 3, cache: 900 },
    fine: { x0: BASE.x0, z0: BASE.z0, roots: [1, 1], levels: 8, cell: 10, k: 4.5, cache: 1800 }
  };

  /* key: its name in SW.worlds. S: what differs (SITES). For a speed race (jungfrau-races.js) also: still: no lift and no gusts anywhere; keep(x, z): false where
     no house may stand; build(api): what it adds; more: fields of the world that it has its own way. */
  function world(key, S) {
    let air = null; // this build's air (worlds/jungfrau-air.js)
    function build(api) {
      air = SW.jungfrauAir.make({
        x0: BASE.x0,
        z0: BASE.z0,
        size: (BASE.nx - 1) * BASE.step,
        height,
        sun: () => S.sun,
        // woods warm less than open ground, snow and ice hardly at all (they throw the sun's light back), water not
        cover: (x, z, y) => (isWater(x, y) ? 0 : 1 - 0.3 * share(KIND.woods, x, z) - 0.9 * share(KIND.snow, x, z))
      });
      if (!S.still) api.setLift(P => air.lift(P));
      // Two fields of thermals: the high Alps' and the north's (NORTH), which adds its clouds' shadows to the first one's list
      const sky = { base: CLOUD_BASE, height, warmth: air.heatAt, water: (x, z) => isWater(x, height(x, z)) },
        therm = SW.jungfrauThermals.make(api, { ...sky, box: THERMALS, reach: REACH, house: HOUSE, front: FRONT }),
        north = SW.jungfrauThermals.make(api, { ...sky, ...NORTH, shadows: therm.shadows });
      if (!S.still) api.setLift(P => therm.lift(P) + north.lift(P));
      W.rivalThermals = t => (S.still ? [] : therm.strongOnes(t).concat(north.strongOnes(t))); // (the birds circle in them, and the glide help finds them)
      // (made anew at every build, because world/cloud-detail.js wraps it)
      W.newFlight = () => {
        therm.newFlight();
        north.newFlight();
      };
      furnish(api, W);
      SW.jungfrauLabels.make(api, { places: PLACES, height });
      SW.jungfrauVillages.make(api, {
        cover: COVER,
        built: KIND.built,
        box: TOWNS,
        height,
        keep: W.houseAt
      });
      SW.jungfrauRock.make(api, {
        step: SW.PHONE ? 40 : 10,
        x0: BASE.x0,
        z0: BASE.z0,
        near: W.near,
        color: W.color,
        shares,
        flat: (x, z) => flatness(x, z, 15),
        shade: (x, z) => lerp(1, W.canopyFarK, smooth(0.3, 0.62, W.canopy(x, z))), // (as world/engine-world.js darkens its tiles under solid woods)
        tint: W.shadowTint
      });
      if (S.build) S.build(api);
    }
    const az = (S.sun.az * Math.PI) / 180,
      up = (S.sun.elev * Math.PI) / 180,
      R = 200; // m: the fine ground round the launch reaches this far to each side
    const W = {
      key,
      name: S.name,
      sub: S.sub,
      tag: 'JUNGFRAU REGION · SWITZERLAND',
      blurb: S.blurb,
      credit: CREDIT,
      only: ['free', ...Object.keys(TASKS[key] || {})], // free flight and this launch's cross-country tasks
      xcTasks: TASKS[key] ? tasksOf(key, S) : {},
      cloudBase: CLOUD_BASE,
      feature: 'jungfrau', // the switch it is behind (SW.FEAT, docs/DEV-ONLY.md): without it the site is not on the menu and its files never load
      bearing: 0, // the compass bearing of -z: the map lies north up
      seed: 46,
      near: { x0: S.start.x - R, x1: S.start.x + R, z0: S.start.z - R, z1: S.start.z + R, gx: R, gz: R }, // 2 m
      mid: FLY ? { x0: FLY.x0, x1: FLY.x1, z0: FLY.z0, z1: FLY.z1, gx: (FLY.x1 - FLY.x0) / 40, gz: (FLY.z1 - FLY.z0) / 40 } : undefined, // 40 m: the flying area (the mountains' shadows read it)
      far: { x0: BASE.x0, x1: BASE.x1, z0: BASE.z0, z1: BASE.z1, gx: 256, gz: 256 }, // 160 m, all of the map
      // The ground tiles, by the device and the graphics level at this build (TILES)
      get tiles() {
        return SW.PHONE ? TILES.phone : ['ultra', 'max'].includes(SW.gfx && SW.gfx.level ? SW.gfx.level() : '') ? TILES.fine : TILES.plain;
      },
      fine: (x, z) => height(x, z), // the ground the engine draws and shades between the points of its 40 m grid
      maxH: 4280, // m: nothing here is higher (Finsteraarhorn, 4,274 m)
      sun: [Math.sin(az) * Math.cos(up), Math.sin(up), -Math.cos(az) * Math.cos(up)],
      sunColor: 0xfff3e0,
      sunInt: 3.0,
      hemi: [0xc8defd, 0x6a6a60, 1.05],
      skyGrad: { top: 0x2259b8, mid: 0x5590d8, hor: 0xb6cfe6 },
      haze: 0xb6cfe6,
      fog: 0.00005, // thin mountain air: the far side of the map still shows
      exposure: 0.6,
      sky: { turbidity: 4, rayleigh: 1.3, mie: 0.005, g: 0.82 },
      shadowTint: [0.6, 0.65, 0.78],
      // For Max (render/ultra/alps.js): the ground's real heights and the air photos that it is painted from; and the clear air of the high Alps
      alpine: {
        base: BASE,
        fine: FLY,
        photos: [
          { url: 'src/world/worlds/jungfrau-photo-all.webp', x0: -20480, z0: -20480, w: 40960, h: 40960 },
          { url: 'src/world/worlds/jungfrau-photo-fly.webp', x0: -11520, z0: -8320, w: 20480, h: 16640 }
        ]
      },
      maxAir: { haze: 0.7e-5, lid: CLOUD_BASE - 100, thin: 0.55 },
      snowyTrees: false,
      treeCount: 900,
      farTrees: 0,
      treeScale: 0.75,
      canopyFarK: 0.6,
      // (the run follows the ground, or the planks of a ramp to half a metre from their lip: src/sim/flight.js runLaunch)
      start: { x: S.start.x, z: S.start.z, dx: S.start.dx, dz: S.start.dz, runLen: S.ramp ? S.ramp.long - S.ramp.back - 0.5 : RUN },
      timeBase: 60,
      wind: S.wind,
      lz: { x: S.lz.x, z: S.lz.z, out: 100, hgt: 15 }, // (no line of its own: the final is flown into the wind)
      lzM: (x, z) => Math.hypot(x - S.lz.x, z - S.lz.z) / S.lz.field, // where in the landing field: 0 its middle, 1 its edge (career mode asks: src/modes/career-tasks.js)
      places: PLACES,
      houseAt: (x, z) => cleared(x, z) > 0.99 && !isWater(x, height(x, z)) && (!S.keep || S.keep(x, z)), // may a house stand there? (Max asks too: render/ultra/alps-towns.js)
      gates: () => [],
      surface: planks, // a ramp's planks are solid (src/world/engine-world.js gridH)
      noGrass: (x, z) => planks(x, z) > 0 || noGrass(x, z), // (none through the planks)
      landable: meadow,
      clearing: (x, z) => Math.hypot(x - S.start.x, z - S.start.z) < 70, // no trees round the launch
      openField: meadow,
      turbAt: P => (air && !S.still ? air.turb(P) : 0),
      height,
      color,
      land,
      treeDensity,
      treeScaleAt: (x, y) => lerp(1.1, 0.55, smooth(TREE_LINE - 500, TREE_LINE + 60, y)), // smaller toward the tree line
      canopy,
      canopyH: 13,
      // The colour of the engine's sheet of treetops (world/canopy.js), which mixes its own leafy greens: toward spruce on the slopes
      canopyCol: (x, z, col) => col.lerp(SHEET_SPRUCE || (SHEET_SPRUCE = U.lin(0x2c4c38)), 0.85 * spruceAt(height(x, z))),
      build,
      ...S.more
    };
    return W;
  }
  for (const [key, S] of Object.entries(SITES)) SW.worlds[key] = world(key, S);
  // For the tests, the tools and other code: the ground, and the map's plain data. SITES: launches and landing fields; PLACES: named peaks,
  // passes, villages and waterfalls; TURNS and TASKS: the tasks as written above (each world also has them ready to fly, as world.xcTasks).
  // world, open: for jungfrau-races.js.
  SW.jungfrau = { height, slope, woods, SITES, PLACES, TURNS, TASKS, world, open: OPEN };
})();
