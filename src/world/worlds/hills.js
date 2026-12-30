/* World: the training hills of Lookout Mountain Flight Park as a small site of its own (docs/TRAINING-HILLS.md). The hills themselves are
   hills-ground.js; this file puts light, colours, woods and roads on them and says where you start.
   It is there with SW.FEAT.trainingHills on (index.html), and it loads without Lookout's and Henson's files (src/world/world-files.js).

   Two launches: SW.hill() (src/ui/menus.js) says which hill is picked, 'small' or 'big'; start and lz follow it. The wind comes at the launch, as
   at the other sites. There is no lift: lessons are flown in quiet morning air, and
   every flight starts at a sunrise (sunrise: the sky and the light only, not the clock, wind or fog of a Full day). Wisps of mist drift over the field (wisps()).
   Mown: the launches, the landing areas and the set-up area. The rest of the field is tall grass.
   Off the big hill five barrels stand in the field, for turns, with a windsock behind the middle one. Every glider has its own set of places, just
   past its longest glide (barrels in hills-ground.js), so they move when you change the glider.
   Uses: sim/flight-state.js (S), config/gliders.js (GL), util/util.js, world/worlds/site-parts.js, world/worlds/hills-ground.js, world/engine-world.js, ui/menus.js (SW.hill),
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

  /* The barrels: orange drums with a white band, a little bigger than real ones so that they show from the hilltop. They are no obstacle: one that
     the pilot runs into, which takes wind from behind, falls over and does nothing else. */
  const DRUM = { r: 0.36, h: 1.1, reach: 1 }; // m; reach: how near the pilot has to come
  function drums(api, mat) {
    const { THREE, add } = api,
      shape = (r, h, y) => new THREE.CylinderGeometry(r, r, h, 18).translate(0, y, 0),
      body = shape(DRUM.r, DRUM.h, DRUM.h / 2),
      band = shape(DRUM.r + 0.01, DRUM.h * 0.3, DRUM.h / 2),
      orange = mat(0xff5a14),
      white = mat(0xf4f4f0),
      all = [0, 1, 2, 3, 4].map(() => {
        const g = add(new THREE.Group());
        for (const [geometry, material] of [
          [body, orange],
          [band, white]
        ]) {
          const m = new THREE.Mesh(geometry, material);
          m.castShadow = m.receiveShadow = true;
          g.add(m);
        }
        return { g, fall: 0, down: false, axis: new THREE.Vector3(1, 0, 0) };
      });
    function place() {
      G.barrels(GL.key).forEach(({ x, z }, i) => {
        const b = all[i];
        b.down = false;
        b.fall = 0;
        b.g.position.set(x, api.gridH(x, z), z);
        b.g.quaternion.set(0, 0, 0, 1);
      });
    }
    api.onUpdate(dt => {
      for (const b of all) {
        const p = b.g.position;
        if (!b.down && S.pos.y - p.y < 3 && Math.hypot(S.pos.x - p.x, S.pos.z - p.z) < DRUM.reach) {
          b.down = true;
          b.axis.set(S.vel.z, 0, -S.vel.x); // it falls the way the glider goes
          if (b.axis.lengthSq() < 0.01) b.axis.set(1, 0, 0);
          b.axis.normalize();
        }
        if (!b.down || b.fall >= 1) continue;
        b.fall = Math.min(1, b.fall + dt * (0.6 + 3 * b.fall)); // (slowly at first)
        b.g.quaternion.setFromAxisAngle(b.axis, (b.fall * Math.PI) / 2);
        p.y = api.gridH(p.x, p.z) + DRUM.r * b.fall; // (it ends on its side)
      }
    });
    place();
    return place;
  }

  /* Wisps: thin streaks of mist that lie just over the grass, in the field and along the edges of the woods, and catch the low sun. Each is a
     see-through picture that always faces you, so it shows from the low view at the start too. They drift slowly to and fro, and thin away as you
     come near, so that none covers a launch, a marker or the view from inside. Their places are made from a fixed seed: every flight has the same. */
  const WISP = {
    field: 40, // how many in the open
    edge: 50, // how many along the woods
    seed: 61,
    keepOut: 45, // m from each launch with none
    near: [15, 70], // m from the camera: not seen, and seen in full
    drift: 6, // m to and fro
    color: 0xffdfcc,
    ultra: 0.65 // x how solid they are on Ultra and Max, whose bright air shows them more
  };
  function wisps(api) {
    const { THREE } = api,
      canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    let s = WISP.seed;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    // Soft streaks, long and thin, all well inside the picture so that no edge of it shows
    for (let i = 0; i < 60; i++) {
      const rx = 20 + rnd() * 70,
        ry = 1 + rnd() * 3.5,
        x = rx + rnd() * (256 - 2 * rx),
        y = 18 + rnd() * 28,
        g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      g.addColorStop(0, `rgba(255,255,255,${0.2 + rnd() * 0.3})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, ry / rx);
      ctx.fillStyle = g;
      ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
      ctx.restore();
    }
    const map = new THREE.CanvasTexture(canvas),
      launches = [G.LAUNCHES.small, G.LAUNCHES.big],
      cover = [0, 0, 0, 0],
      all = [];
    for (let tries = 0, field = 0, edge = 0; (field < WISP.field || edge < WISP.edge) && tries < 20000; tries++) {
      const x = -300 + rnd() * 660,
        z = -320 + rnd() * 640,
        woods = G.cover(x, z, G.height(x, z), cover)[0],
        atEdge = woods > 0.1 && woods < 0.6;
      if (atEdge ? edge >= WISP.edge : woods > 0.1 || field >= WISP.field) continue;
      if (launches.some(L => Math.hypot(x - L.x, z - L.z) < WISP.keepOut)) continue;
      if (atEdge) edge++;
      else field++;
      const wide = 50 + rnd() * 70,
        high = 4 + rnd() * 6,
        sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: WISP.color, transparent: true, depthWrite: false }));
      sprite.scale.set(wide, high, 1);
      sprite.position.set(x, api.gridH(x, z) + high * 0.4 + rnd() * 1.5, z);
      api.add(sprite);
      all.push({ sprite, x, z, most: 0.5 + rnd() * 0.3, phase: rnd() * 7, speed: 0.04 + rnd() * 0.05 });
    }
    let t = 0;
    api.onUpdate(dt => {
      t += dt;
      const eye = SW.engine.camera.position;
      for (const w of all) {
        const p = w.sprite.position;
        p.x = w.x + WISP.drift * Math.sin(w.phase + t * w.speed);
        w.sprite.material.opacity =
          w.most * (SW.ultra && SW.ultra.on ? WISP.ultra : 1) * smooth(...WISP.near, Math.hypot(eye.x - p.x, eye.z - w.z));
      }
    });
  }

  function build(api) {
    const { THREE, lin } = api,
      { mat, windsock, box, road, draped, decal } = PARTS.builder(api),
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
    windsock(G.windsock.x, G.windsock.z, mat(0x9a9d9f), 0.6);
    wisps(api);
    SW.worlds.hills.newFlight = drums(api, mat); // (made anew at every build, because cloud-detail.js wraps it)
  }

  // The sun that light and shade are painted for: in the east, as high as at about 10 AM. A flight's own stands where its hour has it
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
    morning: [8, 10], // the hours that a flight here can be at, 9.5 = 9:30 AM: each one picks its own (src/render/day-light.js)
    /* A sunrise at the start of every flight (src/render/day-light.js, day-sky.js). It is painted to look good rather than to be true to the map. */
    sunrise: {
      hours: [7.1, 7.6], // the hour that a flight has, in place of a lesson's own
      lift: 20, // degrees the light on the land comes from above the true sun, so that the trees do not leave the field in shade
      // The sun you see, [compass, degrees up], on each hill: ahead of the pilot and a little to the right, just over the ridge or the horizon
      disc: { small: [174, 8.6], big: [9, 3.6] },
      sky: { top: 0x5877bd, mid: 0xee9aa6, hor: 0xffb257 }, // overhead, 10 degrees up, at the horizon
      // In place of the hour's light, as shares of midday's (the names are those of `light` in day-light.js)
      light: {
        sun: [1, 0.66, 0.36],
        sky: [0.76, 0.68, 0.8],
        warm: [1, 0.55, 0.24],
        rose: [0.95, 0.46, 0.52],
        band: 0.95,
        blush: 0.6,
        haze: 2.2,
        eye: 1.5
      }
    },
    bearing: 0, // the compass bearing of -z: this map lies north up, whichever hill you launch from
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
