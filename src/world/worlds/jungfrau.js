/* World: the Jungfrau region of the Bernese Oberland, Switzerland, from the real ground (docs/JUNGFRAU.md). A square of 41 km round Kleine
   Scheidegg: the Lauterbrunnen valley with its walls of 300 to 900 m, the Schilthorn, the Eiger, Mönch and Jungfrau, Grindelwald, the
   Wetterhorn and Finsteraarhorn, the head of the Aletsch glacier, Interlaken and the ends of its two lakes.

   The frame: metres, x to the east, z to the south (-z is north), 0,0 at the Swiss grid point 2,640,000 / 1,160,000. Heights are metres above
   the sea: the valley floor lies at 800 to 900 m, the Jungfrau is 4,158 m.

   The ground is read from two grids of lidar heights (jungfrau-data.js: every 40 m, the whole square; jungfrau-fine-data.js: every 10 m, the
   flying area, computers only), blended over EDGE metres where the fine one ends. Past the square the ground goes on as its edge.
   What covers the ground comes from a grid of land cover (jungfrau-cover-data.js: the kind of ground every 20 m) and from how steep the
   lidar ground is: woods, meadows, villages, snow and glaciers where they really are, rock where it is steep, scree where bare ground lies
   flatter, water at the lakes' levels.

   The launch is a timber deck that stands out over the edge on posts (deck()): the real ground is too steep and too rough to stand a
   glider on, and the engine draws it from points 10 m apart, which holds no ledge.

   One map, several sites: each is a world of its own in SW.worlds that only differs in where you launch and land, the wind and the sun (SITES).
   To add one: an entry in SITES, its key in FILES_OF (src/world/world-files.js) and in tools/make-site-cards.cjs, then `npm run site-cards`.
   Uses: util/util.js, world/worlds/jungfrau-data.js, jungfrau-cover-data.js, jungfrau-fine-data.js (when loaded); in build():
     world/worlds/jungfrau-air.js, world/worlds/jungfrau-thermals.js, world/worlds/jungfrau-rock.js, world/worlds/jungfrau-villages.js.
   Used by: world/engine-world.js (through SW.worlds), ui/menus.js.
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
      cleared(x, z) *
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
  /* Each: where the launch deck begins and the way it points (start: x, z, dx, dz; the pilot runs off its far end), the landing field
     (lz: its middle and the way to land), the wind's shape (src/sim/wind.js: it blows onto the launch, compass is the way the launch faces),
     and the sun the ground is painted for (compass, degrees up). */
  const SUN = { az: 158, elev: 52 }, // late morning in summer: the light rakes along both walls of the Lauterbrunnen valley
    // Where the house thermals start their way up the slope: Mürren's terrace, Birg, the Schilthorn's ridge, Wengen, Männlichen,
    // Kleine Scheidegg, Lauterbrunnen, Stechelberg, Grindelwald and First
    HOUSE = [[-5300, 3300], [-7906, 3113], [-9000, 3900], [-2954, -2007], [-1652, -2950], [43, 530], [-3940, -334], [-4481, 5250], [6165, -3838], [7153, -7703]]; // prettier-ignore
  const SITES = {
    murren: {
      name: 'Mürren',
      sub: 'Swiss Alps · 5,320 ft · 2,520 ft AGL',
      blurb:
        'The Lauterbrunnen valley in the Bernese Oberland: a trench a kilometre wide between walls up to 800 m high, with waterfalls down both. You run off a timber deck on the lip of the wall at Mürren, with the Eiger, Mönch and Jungfrau across the valley, and the air that climbs the sunlit wall carries you up.',
      start: { x: -4946, z: 3464, dx: 1, dz: 0 }, // the back of the deck, on the lip of the wall east of the village
      lz: { x: -4330, z: 3520, r: 260 }, // the meadows of the valley floor under the wall; r: m of it without woods
      // (gentle growth with height: over 2,000 m the engine adds its own wind aloft for a world with clouds, src/sim/wind.js ALOFT)
      wind: { alt0: 850, alt1: 2400, mph0: 5, mph1: 9, from0: 10, from1: 0, compass: 90 },
      sun: SUN
    },
    schilthorn: {
      name: 'Schilthorn',
      sub: 'Swiss Alps · 9,730 ft · 6,930 ft AGL',
      blurb:
        'The Schilthorn, 2,970 m, above Mürren. You run off a timber deck on the summit with the Eiger, Mönch and Jungfrau in a row across the valley, glide down past the Birg and over the terrace of Mürren, and then the ground drops away: the Lauterbrunnen wall, 800 m of it, with the landing field at its foot, 2,100 m under the launch.',
      start: { x: -9604, z: 3706, dx: 0.8829, dz: 0.4695 }, // just off the summit, toward the east-south-east: the Jungfrau a little left of ahead
      lz: { x: -4330, z: 3520, r: 260 }, // Mürren's field
      wind: { alt0: 850, alt1: 3000, mph0: 4, mph1: 10, from0: -10, from1: 0, compass: 118 },
      sun: SUN
    },
    mannlichen: {
      name: 'Männlichen',
      sub: 'Swiss Alps · 7,450 ft · 4,350 ft AGL',
      blurb:
        'Männlichen, 2,290 m, the grass ridge between Lauterbrunnen and Grindelwald. You run off a timber deck toward Grindelwald with the Wetterhorn ahead and the north face of the Eiger, 1,800 m of dark rock, to your right. The landing field is at Grund on the floor of the Grindelwald valley, 6 km out and 1,300 m down: into the wind that is a long glide, so use the lift of the slope and the thermals on the way.',
      start: { x: -1560, z: -2900, dx: 0.9848, dz: 0.1736 }, // on the east slope under the gondola station, toward the east
      lz: { x: 4150, z: -3650, r: 220 }, // the meadows at Grund
      wind: { alt0: 850, alt1: 2400, mph0: 4, mph1: 9, from0: 10, from1: 0, compass: 100 },
      sun: SUN
    }
  };

  /* The launch deck of a site: DECK.long m of planks from the site's start, level with the ground there, out over the falling ground.
     top(x, z): the height of its planks at (x, z), or far below where it is not (world.surface: solid, though not part of the drawn ground).
     draw(api): the planks, the beams under them and the trestle down to the rock. */
  const DECK = { long: 26, wide: 11, thick: 0.3, posts: [5, 12.5, 20, 25.4], storey: 6, rise: 0.4, back: 4, board: 0.22, gap: 0.03 }; // m; back: where the pilot stands, from its back end
  function deck(S) {
    const { x: bx, z: bz } = S.start,
      n = Math.hypot(S.start.dx, S.start.dz),
      ax = S.start.dx / n,
      az = S.start.dz / n,
      y = height(bx, bz) + DECK.rise,
      at = (u, v) => [bx + ax * u - az * v, bz + az * u + ax * v]; // u m along the deck, v m to its right
    function top(x, z) {
      const u = (x - bx) * ax + (z - bz) * az,
        v = (z - bz) * ax - (x - bx) * az;
      return u >= -1 && u <= DECK.long && Math.abs(v) <= DECK.wide / 2 ? y : -1e9;
    }
    function draw(api) {
      const { THREE, add, lin } = api,
        dark = new THREE.MeshLambertMaterial({ color: lin(0x4a3b2b) }),
        turn = Math.atan2(-az, ax),
        piece = (geometry, material, u, v, py) => {
          const m = new THREE.Mesh(geometry, material),
            [x, z] = at(u, v);
          m.position.set(x, py, z);
          m.rotation.y = turn;
          add(m, true, true);
        };
      // The planks: boards laid across, in four tones, the last one red (the line at the lip), on a dark slab that shows through the gaps
      const step = DECK.board + DECK.gap,
        n = Math.floor((DECK.long + 1) / step),
        tones = [0x9a7b55, 0x8c6e4a, 0xa4855d, 0x937352].map(h => new THREE.Color(lin(h))),
        boards = new THREE.InstancedMesh(new THREE.BoxGeometry(DECK.board, 0.06, DECK.wide), new THREE.MeshLambertMaterial(), n),
        one = new THREE.Object3D();
      for (let i = 0; i < n; i++) {
        const [x, z] = at(DECK.long - (i + 0.5) * step, 0);
        one.position.set(x, y - 0.03, z);
        one.rotation.y = turn;
        one.updateMatrix();
        boards.setMatrixAt(i, one.matrix);
        boards.setColorAt(i, i === 0 ? new THREE.Color(lin(0xd01818)) : tones[(i * 7) % 4]);
      }
      add(boards, true, true);
      piece(
        new THREE.BoxGeometry(DECK.long + 1, DECK.thick - 0.05, DECK.wide - 0.1),
        dark,
        DECK.long / 2 - 0.5,
        0,
        y - 0.05 - (DECK.thick - 0.05) / 2
      );
      for (const v of [-DECK.wide / 2 + 0.5, 0, DECK.wide / 2 - 0.5])
        piece(new THREE.BoxGeometry(DECK.long + 1, 0.45, 0.3), dark, DECK.long / 2 - 0.5, v, y - DECK.thick - 0.22);
      // The trestle: a post under each side at DECK.posts, and between the posts crossed braces with a rail under each pair, down as far
      // as the shorter post stands clear of the ground. (Bare posts read as a table on stilts from the air.)
      const sides = [-DECK.wide / 2 + 0.5, DECK.wide / 2 - 0.5],
        under = y - DECK.thick - 0.45, // the beams' underside
        clear = (u, v) => under - height(...at(u, v)), // how far a post stands clear of the ground
        strut = (u0, v0, y0, u1, v1, y1, thick) => {
          const [x0, z0] = at(u0, v0),
            [x1, z1] = at(u1, v1),
            from = new THREE.Vector3(x0, y0, z0),
            to = new THREE.Vector3(x1, y1, z1),
            m = new THREE.Mesh(new THREE.BoxGeometry(from.distanceTo(to), thick, thick), dark);
          m.position.copy(from).add(to).multiplyScalar(0.5);
          m.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), to.sub(from).normalize());
          add(m, true, true);
        },
        // crossed braces in storeys of at most DECK.storey m between two posts, with a rail under each storey
        brace = (u0, v0, u1, v1) => {
          const room = Math.min(clear(u0, v0), clear(u1, v1)) - 0.4,
            storeys = Math.ceil(room / DECK.storey);
          for (let k = 0; k < storeys && room > 1.2; k++) {
            const hi = under - (k * room) / storeys,
              lo = under - ((k + 1) * room) / storeys;
            strut(u0, v0, hi, u1, v1, lo, 0.16);
            strut(u0, v0, lo, u1, v1, hi, 0.16);
            strut(u0, v0, lo, u1, v1, lo, 0.2);
          }
        };
      for (const u of DECK.posts)
        for (const v of sides) {
          const tall = clear(u, v) + 1.5 + 0.45; // (from 1.5 m in the ground up to the planks' slab)
          if (tall > 0.5) piece(new THREE.CylinderGeometry(0.24, 0.3, tall, 8), dark, u, v, y - DECK.thick - tall / 2);
        }
      DECK.posts.forEach((u, i) => {
        brace(u, sides[0], u, sides[1]); // across, under each pair of posts
        if (i) for (const v of sides) brace(DECK.posts[i - 1], v, u, v); // and along each side
      });
    }
    return { top, draw };
  }

  const CLOUD_BASE = 3900, // m above sea level: a good summer day in the high Alps. Eiger, Mönch and Jungfrau stand into the clouds; the Jungfraujoch (3,463 m) is open under them
    THERMALS = { x0: -10500, z0: -7300, x1: 8000, z1: 7300 }; // where thermals stand: the flying area, a kilometre in from its edge

  /* The ground tiles (world/terrain-tiles.js): 10 m cells close by on a computer; a phone has no ground finer than 40 m. k: a tile is split
     while the camera is nearer than k of its sizes. Ultra and Max split further out than the other sites do, because here the far ground
     is rock faces that stand in full view: 1.8 times the tiles of `plain`, so its cache is larger too. */
  const TILES = {
    phone: { x0: BASE.x0, z0: BASE.z0, roots: [1, 1], levels: 8, cell: 10, base: 2, k: 1.4 },
    plain: { x0: BASE.x0, z0: BASE.z0, roots: [1, 1], levels: 8, cell: 10, k: 3, cache: 900 },
    fine: { x0: BASE.x0, z0: BASE.z0, roots: [1, 1], levels: 8, cell: 10, k: 4.5, cache: 1800 }
  };

  function world(key, S) {
    let air = null; // this build's air (worlds/jungfrau-air.js)
    const D = deck(S);
    function build(api) {
      air = SW.jungfrauAir.make({
        x0: BASE.x0,
        z0: BASE.z0,
        size: (BASE.nx - 1) * BASE.step,
        height,
        sun: () => S.sun,
        // woods warm less than open ground, snow hardly at all, water not
        cover: (x, z, y) => (isWater(x, y) ? 0 : 1 - 0.3 * share(KIND.woods, x, z) - 0.65 * share(KIND.snow, x, z))
      });
      api.setLift(P => air.lift(P));
      const therm = SW.jungfrauThermals.make(api, {
        box: THERMALS,
        base: CLOUD_BASE,
        height,
        warmth: air.heatAt,
        water: (x, z) => isWater(x, height(x, z)),
        house: HOUSE
      });
      api.setLift(P => therm.lift(P));
      W.rivalThermals = therm.strongOnes; // (the birds circle in them, and the glide help finds them)
      W.newFlight = therm.newFlight; // (made anew at every build, because world/cloud-detail.js wraps it)
      D.draw(api);
      SW.jungfrauVillages.make(api, {
        cover: COVER,
        built: KIND.built,
        box: { x0: THERMALS.x0 - 1000, z0: THERMALS.z0 - 1000, x1: THERMALS.x1 + 1000, z1: THERMALS.z1 + 1000 }, // the flying area
        height,
        keep: (x, z) => cleared(x, z) > 0.99 && !isWater(x, height(x, z))
      });
      SW.jungfrauRock.make(api, {
        step: SW.PHONE ? 40 : 10,
        x0: BASE.x0,
        z0: BASE.z0,
        near: W.near,
        color,
        shares,
        flat: (x, z) => flatness(x, z, 15),
        shade: (x, z) => lerp(1, W.canopyFarK, smooth(0.3, 0.62, canopy(x, z))), // (as world/engine-world.js darkens its tiles under solid woods)
        tint: W.shadowTint
      });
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
      only: ['free'], // the flight types it has (src/app/run-state.js modeOK)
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
      snowyTrees: false,
      treeCount: 900,
      farTrees: 0,
      treeScale: 0.75,
      canopyFarK: 0.6,
      // On the deck, DECK.back m from its back end; the run takes the rest of it, to half a metre from the far end
      start: {
        x: S.start.x + DECK.back * S.start.dx,
        z: S.start.z + DECK.back * S.start.dz,
        dx: S.start.dx,
        dz: S.start.dz,
        runLen: DECK.long - DECK.back - 0.5
      },
      timeBase: 60,
      wind: S.wind,
      lz: { x: S.lz.x, z: S.lz.z, out: 100, hgt: 15 }, // (no line of its own: the final is flown into the wind)
      gates: () => [],
      noGrass: (x, z) => D.top(x, z) > 0 || noGrass(x, z), // (none through the planks)
      landable: meadow,
      clearing: (x, z) => Math.hypot(x - S.start.x, z - S.start.z) < 70, // no trees round the launch
      openField: meadow,
      turbAt: P => (air ? air.turb(P) : 0),
      height,
      surface: D.top, // the deck is solid (src/world/engine-world.js gridH)
      color,
      land,
      treeDensity,
      treeScaleAt: (x, y) => lerp(1.1, 0.55, smooth(TREE_LINE - 500, TREE_LINE + 60, y)), // smaller toward the tree line
      canopy,
      canopyH: 13,
      // The colour of the engine's sheet of treetops (world/canopy.js), which mixes its own leafy greens: toward spruce on the slopes
      canopyCol: (x, z, col) => col.lerp(SHEET_SPRUCE || (SHEET_SPRUCE = U.lin(0x2c4c38)), 0.85 * spruceAt(height(x, z))),
      build
    };
    return W;
  }
  for (const [key, S] of Object.entries(SITES)) SW.worlds[key] = world(key, S);
  SW.jungfrau = { height, slope, woods, SITES }; // (for the tests and the tools)
})();
