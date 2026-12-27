/* World: the training hills of Lookout Mountain Flight Park as a small site of its own (docs/TRAINING-HILLS.md). The hills themselves are
   hills-ground.js; this file puts light, colours, woods and roads on them and says where you start.
   It is on DEV only (SW.FEAT.trainingHills, index.html), and it loads without Lookout's and Henson's files (src/world/world-files.js).

   Two launches: SW.hill() (src/ui/menus.js) says which hill is picked, 'small' or 'big'; start and lz follow it. The wind comes at the launch, as
   at the other sites. There is no lift: lessons are flown in quiet morning air.
   Mown: the launches, the landing areas and the set-up area. The rest of the field is tall grass.
   Still to come: the training glider and its launch, the barrels and the windsock. Until then a launch here is the one of the other sites, which
   is too strong for a hill of this size.
   Uses: util/util.js, world/worlds/site-parts.js, world/worlds/hills-ground.js, world/engine-world.js, ui/menus.js (SW.hill),
     THREE (three.js r128, loaded from index.html).
   Used by: world/engine-world.js (loadWorld), ui/menus.js.
*/
(function () {
  'use strict';
  const U = SW.util,
    { smooth, lerp, vnoise, fbm } = U,
    PARTS = SW.siteParts,
    G = SW.hillsGround,
    launch = () => G.LAUNCHES[SW.hill ? SW.hill() : 'small'];

  const kinds = [0, 0, 0, 0],
    woodsAt = (x, z) => G.cover(x, z, G.height(x, z), kinds)[0];

  let C = null; // the colours, made when first asked for
  function color(x, y, z, ny, out) {
    if (!C) C = PARTS.fieldColors({ short: 0x7fb149, long: 0x779143, dry: 0x949c50, dirt: 0x9a8762 });
    const n = vnoise(x * 0.02, z * 0.02) * 0.5 + 0.5,
      [, open, built, water] = G.cover(x, z, y, kinds),
      near = smooth(700, 450, Math.max(Math.abs(x), Math.abs(z)));
    PARTS.forestFloor(C, x, z, out);
    if (near < 1) out.lerp(PARTS.cropColor(C, x, z), open * (1 - near) * 0.85);
    if (near > 0) {
      const patches = smooth(-0.3, 0.5, fbm(x * 0.02 + 7, z * 0.02, 3)),
        tufts = 0.88 + 0.12 * vnoise(x * 0.16, z * 0.16 + 5), // (uneven grass)
        hillside = 1 - 2.2 * (1 - ny); // (a little darker where it is steep, so that the hills show against the field)
      out.lerp(C.long, open * near).lerp(C.dry, open * near * patches * 0.55);
      out.lerp(C.short, open * near * G.mown(x, z));
      out.multiplyScalar(lerp(1, tufts * hillside, open * near));
      out.lerp(C.dirt, 0.35 * smooth(6, 16, G.inside(G.CLEARING, x, z)) + 0.5 * smooth(3.5, 1, G.toRoad(x, z))); // (trodden)
    }
    out.lerp(C.built, built * 0.6).lerp(C.water, water);
    return out.multiplyScalar(0.95 * (0.9 + n * 0.2));
  }
  const { BOX } = G,
    inBox = (x, z) => x > BOX.x0 && x < BOX.x1 && z > BOX.z0 && z < BOX.z1;
  // For Ultra and Max: [open, built, water, a place with a look of its own]
  const landKinds = [0, 0, 0, 0];
  function land(x, z, out) {
    const k = G.cover(x, z, G.height(x, z), landKinds);
    out[0] = k[1];
    out[1] = k[2];
    out[2] = k[3];
    out[3] = inBox(x, z) ? smooth(-12, 0, G.open(x, z)) : 0; // (the whole field: no crops, hedges or barns on it)
    return out;
  }

  /* Woods: one sheet of treetops where they are thick (canopy), single trees along their edges (treeDensity). */
  function treeDensity(x, y, z, slope) {
    if (slope > 1.1) return 0;
    const w = G.cover(x, z, y, kinds)[0];
    return 0.8 * smooth(0.12, 0.35, w) * smooth(0.95, 0.6, w);
  }
  const canopyHAt = (x, z, usual) => (inBox(x, z) ? Math.min(24, Math.max(5, G.treeHeight(x, z))) : usual);

  function build(api) {
    SW.worlds.hills.newFlight = () => {}; // (made anew at every build, because cloud-detail.js wraps it)
    const { THREE, lin } = api,
      { box, road, draped, decal } = PARTS.builder(api),
      dirt = new THREE.MeshLambertMaterial({ color: lin(0x93805c), side: THREE.DoubleSide, ...decal(-2) });
    // A dirt road w m wide along the points P (hills-ground.js); it narrows to nothing over its last few points, where the grass takes over
    const track = (P, w) => {
      const last = P.length - 1,
        pts = P.map(([x, z], i) => {
          const [ax, az] = P[Math.max(0, i - 1)],
            [bx, bz] = P[Math.min(last, i + 1)],
            wide = Math.max(0.05, Math.min(1, Math.min(i, last - i) / 5)) / Math.hypot(bx - ax, bz - az);
          return { x, z, nx: -(bz - az) * wide, nz: (bx - ax) * wide };
        });
      road(pts, w, dirt, draped(0.06));
    };
    track(G.BIG_ROAD, 2.6);
    track(G.ROAD, 2.8);
    for (const [x, z, w, d, h, turn] of G.BUILDINGS) box(x, z, w, h, d, 'chalet', turn, 0xc9c2b2);
  }

  // The morning sun over Lookout Mountain, in the east
  const SUN_AZ = (108 * Math.PI) / 180,
    SUN_UP = (34 * Math.PI) / 180;
  SW.worlds.hills = {
    key: 'hills',
    name: 'Training Hills',
    sub: 'two grass hills, 48 and 76 ft',
    tag: 'LOOKOUT VALLEY · GA',
    blurb:
      'The training hills of Lookout Mountain Flight Park, down in the valley by the creek: a small round hill and a bigger one that face each other across a wide field.',
    uprightOnly: true, // nobody goes prone here, and the pilot wears an apron harness (src/sim/launch.js staysUpright, src/render/lesson-gear.js)
    gliders: ['alpha', 'falcon'], // what you can fly here; the first is the one you begin with (src/ui/menus.js)
    only: ['free'], // the flight types it has (src/app/run-state.js modeOK)
    seed: 61,
    near: { x0: -336, x1: 396, z0: -346, z1: 346, gx: 366, gz: 346 }, // 2 m, on the lidar grid's own points
    far: { x0: -8000, x1: 8000, z0: -8000, z1: 8000, gx: 200, gz: 200 },
    tiles: { x0: -20480, z0: -20480, roots: [2, 2], levels: 7, cell: 10, k: SW.FEAT.fineTiles ? 1.4 : 1.0 },
    maxH: 730, // m: nothing here is higher (Lookout Mountain's top)
    sun: [Math.sin(SUN_AZ) * Math.cos(SUN_UP), Math.sin(SUN_UP), -Math.cos(SUN_AZ) * Math.cos(SUN_UP)],
    sunColor: 0xffe9c8,
    sunInt: 2.9,
    hemi: [0xc4dcff, 0x5d5a40, 0.95],
    skyGrad: { top: 0x2f6cc6, mid: 0x6c9edb, hor: 0xc4d6e4 },
    haze: 0xc0d2e2,
    fog: 0.00017,
    exposure: 0.64,
    sky: { turbidity: 5, rayleigh: 1.4, mie: 0.006, g: 0.82 },
    shadowTint: [0.5, 0.55, 0.68],
    snowyTrees: false,
    treeCount: 1600,
    farTrees: 2500,
    treeScale: 0.6,
    canopyFarK: 0.4,
    // Where the run starts, on the picked hill
    start: {
      get x() {
        return launch().x;
      },
      get z() {
        return launch().z;
      },
      get dx() {
        return launch().dx;
      },
      get dz() {
        return launch().dz;
      },
      get runLen() {
        return launch().run;
      }
    },
    timeBase: 60,
    // The same wind at every height: these hills are too low for it to change. compass: the way the launch faces.
    wind: {
      alt0: 200,
      alt1: 400,
      mph0: 10,
      mph1: 10,
      from0: 0,
      from1: 0,
      get compass() {
        return launch().compass;
      }
    },
    get lz() {
      const L = launch();
      return { x: L.x + L.dx * L.field, z: L.z + L.dz * L.field, hx: L.dx, hz: L.dz, out: 100, hgt: 15 };
    },
    gates: () => [],
    noGrass: (x, z) => G.mown(x, z) > 0.4 || G.toRoad(x, z) < 2,
    tallGrass: G.tall, // (src/world/grass.js, render/ultra/ground.js and max-grass.js: how much taller than elsewhere, 0..1)
    landable: (x, z) => woodsAt(x, z) < 0.3,
    openField: (x, z) => G.open(x, z) > 5,
    height: G.height,
    color,
    land,
    treeDensity,
    treeScaleAt: (x, y, z) => lerp(0.7, 1.1, smooth(6, 22, G.treeHeight(x, z))),
    canopy: woodsAt,
    canopyH: 11,
    canopyHAt,
    build
  };
})();
