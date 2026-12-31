/* Scenic Route, things drawn in the world: the sights. Small scenes to fly over and look at: a red barn with a silo, a farmhouse, hay bales and a tractor, a
   pond with a dock, a rowing boat and ducks, a hot-air balloon that drifts, a camp with a fire, a wooden lookout tower and a small white chapel.
   Uses: core.js, fire.js, camp.js (FX = SW.scenicFx), THREE r128.   Used by: stage.js.

     const sight = FX.sights.place('barn', x, z, { parent: scene, groundAt: SW.engine.groundAt, seed: 1, heading: 0.4 });
       kind: 'barn' | 'pond' | 'balloon' | 'camp' | 'tower' | 'chapel'.  The ground height is read at (x, z); build on level ground.
       A pond where the map already has water: add water: false (the dock, the boat and the reeds only).
     sight.update(dt, { dusk: 0, wind: { x, z } });     // each frame: smoke, the balloon's drift, windows lit at dusk
     sight.dispose();
     FX.sights.kinds                                    // the names it knows

   Every scene is modelled a little larger than life (SCALE) so that it reads from a few hundred metres up, and its solid parts are one
   mesh with a colour for each corner (FX.mergeMeshes), plus one mesh of windows that glow at dusk where there are any. To add a kind:
   write a function in BUILD that fills `parts` (and `lit` for windows) and returns anything that moves. */
(function () {
  'use strict';
  const FX = SW.scenicFx;
  const SCALE = 1.25;

  /* ---------- Shapes ---------- */
  const mat = color => new THREE.MeshLambertMaterial({ color });
  function box(w, h, d, color, x, y, z, ry) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
    m.position.set(x, y + h / 2, z);
    if (ry) m.rotation.y = ry;
    return m;
  }
  function cyl(rTop, rBottom, h, color, x, y, z, sides) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, sides || 12), mat(color));
    m.position.set(x, y + h / 2, z);
    return m;
  }
  // A beam from a to b ([x, y, z]), r thick.
  function beam(a, b, r, color) {
    const A = new THREE.Vector3(...a),
      B = new THREE.Vector3(...b),
      m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 6), mat(color));
    m.position.copy(A).add(B).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize());
    return m;
  }
  // A gable roof over a w x d building whose walls end at height y: the ridge runs along z, `rise` high, `over` m of eaves.
  function gable(w, d, rise, over, color, x, y, z, ry) {
    const hw = w / 2 + over,
      hd = d / 2 + over,
      v = [
        -hw,
        0,
        -hd,
        -hw,
        0,
        hd,
        0,
        rise,
        hd,
        -hw,
        0,
        -hd,
        0,
        rise,
        hd,
        0,
        rise,
        -hd, // one slope
        hw,
        0,
        hd,
        hw,
        0,
        -hd,
        0,
        rise,
        -hd,
        hw,
        0,
        hd,
        0,
        rise,
        -hd,
        0,
        rise,
        hd, // the other
        hw,
        0,
        -hd,
        -hw,
        0,
        -hd,
        0,
        rise,
        -hd,
        -hw,
        0,
        hd,
        hw,
        0,
        hd,
        0,
        rise,
        hd // the two gable ends
      ];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3));
    const m = new THREE.Mesh(g, mat(color));
    m.position.set(x, y, z);
    if (ry) m.rotation.y = ry;
    return m;
  }

  /* ---------- The scenes. Each fills parts (solid) and lit (windows), in metres round its own origin on the ground. ---------- */
  const BUILD = {
    barn(S) {
      const RED = 0x9a2f24,
        TRIM = 0xf0ece0,
        ROOF = 0x4a4d52;
      // the barn: 16 x 10 m, the big door in the gable end towards +z
      S.parts.push(box(10, 6, 16, RED, 0, 0, 0), gable(10, 16, 4.2, 0.6, ROOF, 0, 6, 0));
      S.parts.push(box(4.2, 4.4, 0.2, TRIM, 0, 0, 8.05), box(3.6, 3.9, 0.22, 0x7c241c, 0, 0, 8.1)); // door frame and door
      S.parts.push(box(1.4, 1.2, 0.2, TRIM, 0, 6.6, 8.05)); // the hay loft's hatch
      for (const s of [-1, 1]) for (const z of [-4.5, 0, 4.5]) S.parts.push(box(0.15, 1.2, 1.3, TRIM, s * 5.02, 2.6, z)); // side windows
      // the silo, with its dome
      S.parts.push(cyl(2.4, 2.4, 13, 0xcfd3d6, 8.6, 0, -4, 14));
      const dome = new THREE.Mesh(new THREE.SphereGeometry(2.4, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x9aa0a6));
      dome.position.set(8.6, 13, -4);
      S.parts.push(dome);
      // the farmhouse, with a chimney that smokes
      S.parts.push(box(8, 4.6, 6.5, 0xe9e2cf, -17, 0, 6, 0.25), gable(8, 6.5, 2.6, 0.4, 0x6a3b2c, -17, 4.6, 6, 0.25));
      S.parts.push(box(0.9, 3.2, 0.9, 0x8a5a48, -18.6, 4.6, 5.2, 0.25), box(1.1, 2.1, 0.15, 0x5a3d26, -16.2, 0, 9.35, 0.25));
      S.lit.push(box(1.1, 1.1, 0.12, 0xffd58a, -18.6, 1.6, 8.75, 0.25), box(1.1, 1.1, 0.12, 0xffd58a, -14.0, 1.6, 9.9, 0.25));
      S.smokeAt = [-18.6, 7.8, 5.2];
      // a paddock fence
      for (let i = 0; i < 9; i++) S.parts.push(box(0.14, 1.2, 0.14, 0x6b5138, -9 + i * 3, 0, 14));
      S.parts.push(box(24.2, 0.12, 0.1, 0x6b5138, 3, 0.95, 14), box(24.2, 0.12, 0.1, 0x6b5138, 3, 0.5, 14));
      // what a look from close finds: white boards at the barn's corners and across the door, a cupola with a weathervane on the ridge,
      // hoops round the silo, round bales of hay in the paddock, and a green tractor by the door
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) S.parts.push(box(0.3, 6, 0.3, TRIM, sx * 5.03, 0, sz * 8.03));
      S.parts.push(beam([-1.7, 0.2, 8.24], [1.7, 3.7, 8.24], 0.08, TRIM), beam([1.7, 0.2, 8.24], [-1.7, 3.7, 8.24], 0.08, TRIM));
      S.parts.push(box(1.7, 1.5, 1.7, RED, 0, 9.5, 0), gable(1.7, 1.7, 0.9, 0.25, ROOF, 0, 11, 0));
      S.parts.push(beam([0, 11.9, 0], [0, 13.1, 0], 0.04, 0x33363a), box(1, 0.07, 0.07, 0x33363a, 0, 12.75, 0, 0.6));
      for (const y of [2.6, 6.2, 9.8]) S.parts.push(cyl(2.46, 2.46, 0.2, 0x8f959b, 8.6, y, -4, 14));
      for (const [bx, bz, turn] of [
        [-5.5, 18.5, 0.3],
        [-2.6, 19.4, -0.2],
        [0.4, 18.2, 0.5],
        [5.2, 20.3, 0.1],
        [7.9, 19.2, -0.4]
      ]) {
        const bale = cyl(0.8, 0.8, 1.5, 0xd8c178, bx, 0, bz, 12);
        bale.rotation.set(0, turn, Math.PI / 2); // (on its side)
        bale.position.y = 0.8;
        S.parts.push(bale);
      }
      const GREEN = 0x2f6b3c,
        TYRE = 0x26282b,
        wheel = (r, w, x, z) => {
          const m = cyl(r, r, w, TYRE, x, 0, z, 12);
          m.rotation.z = Math.PI / 2;
          m.position.y = r;
          return m;
        };
      S.parts.push(box(1.1, 0.9, 2.5, GREEN, -3.6, 0.7, 11.6), box(1.2, 1.3, 1.1, GREEN, -3.6, 1.5, 10.8)); // bonnet, cab
      S.parts.push(box(1.4, 0.08, 1.3, 0x1f4a29, -3.6, 2.8, 10.8), beam([-3.25, 1.6, 12.4], [-3.25, 2.5, 12.4], 0.05, 0x33363a)); // roof, exhaust
      for (const sx of [-1, 1]) S.parts.push(wheel(0.85, 0.4, -3.6 + sx * 0.85, 10.7), wheel(0.45, 0.25, -3.6 + sx * 0.7, 12.5));
    },
    chapel(S) {
      const WHITE = 0xf3f0e8,
        SLATE = 0x4b5058;
      S.parts.push(box(6.5, 5, 11, WHITE, 0, 0, 0), gable(6.5, 11, 3.6, 0.4, SLATE, 0, 5, 0));
      // the tower over the door, at +z, and its spire
      S.parts.push(box(3, 10.5, 3, WHITE, 0, 0, 6.2));
      const spire = new THREE.Mesh(new THREE.ConeGeometry(2.35, 6, 4), mat(SLATE));
      spire.position.set(0, 13.5, 6.2);
      spire.rotation.y = Math.PI / 4;
      S.parts.push(spire, box(0.12, 1.5, 0.12, 0x3a3a3a, 0, 16.4, 6.2), box(0.8, 0.12, 0.12, 0x3a3a3a, 0, 17.3, 6.2)); // a small cross
      S.parts.push(box(1.5, 2.6, 0.15, 0x5a3d26, 0, 0, 7.72)); // the door
      S.lit.push(box(0.9, 0.9, 0.12, 0xffd58a, 0, 7.6, 7.72)); // the tower's window
      for (const s of [-1, 1]) for (const z of [-3.2, 0, 3.2]) S.lit.push(box(0.12, 2.2, 0.9, 0xffd58a, s * 3.27, 1.6, z)); // tall side windows
      // a low stone wall round the yard, open at the front
      for (const s of [-1, 1]) S.parts.push(box(0.5, 0.9, 24, 0x8d8a82, s * 9, 0, 1));
      S.parts.push(
        box(18.5, 0.9, 0.5, 0x8d8a82, 0, 0, -11),
        box(6.5, 0.9, 0.5, 0x8d8a82, -6, 0, 13),
        box(6.5, 0.9, 0.5, 0x8d8a82, 6, 0, 13)
      );
    },
    tower(S) {
      const WOOD = 0x7a5a3a,
        DARK = 0x5a4028,
        H = 13; // m to the deck
      const foot = 3.2,
        top = 1.9;
      const corners = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1]
      ];
      corners.forEach(([cx, cz], i) => {
        const [nx, nz] = corners[(i + 1) % 4];
        S.parts.push(beam([cx * foot, 0, cz * foot], [cx * top, H, cz * top], 0.16, WOOD));
        // cross braces on each side, in two storeys
        for (let k = 0; k < 2; k++) {
          const f0 = k / 2,
            f1 = (k + 1) / 2,
            w0 = foot + (top - foot) * f0,
            w1 = foot + (top - foot) * f1;
          S.parts.push(beam([cx * w0, H * f0, cz * w0], [nx * w1, H * f1, nz * w1], 0.08, DARK));
          S.parts.push(beam([nx * w0, H * f0, nz * w0], [cx * w1, H * f1, cz * w1], 0.08, DARK));
          S.parts.push(beam([cx * w1, H * f1, cz * w1], [nx * w1, H * f1, nz * w1], 0.09, WOOD));
        }
        // roof posts and the rail between them
        S.parts.push(beam([cx * 2.3, H + 0.3, cz * 2.3], [cx * 2.3, H + 2.9, cz * 2.3], 0.1, WOOD));
        S.parts.push(beam([cx * 2.4, H + 1.3, cz * 2.4], [nx * 2.4, H + 1.3, nz * 2.4], 0.07, DARK));
      });
      S.parts.push(box(5.4, 0.3, 5.4, WOOD, 0, H, 0)); // the deck
      const roof = new THREE.Mesh(new THREE.ConeGeometry(4.3, 2.2, 4), mat(0x4e5a44));
      roof.position.set(0, H + 4, 0);
      roof.rotation.y = Math.PI / 4;
      S.parts.push(roof);
      // the stair: a zigzag of two flights
      S.parts.push(
        beam([-foot, 0, foot + 0.6], [top + 0.4, H / 2, foot * 0.8], 0.12, DARK),
        beam([top + 0.4, H / 2, foot * 0.8], [-top, H, top + 0.5], 0.12, DARK)
      );
    },
    pond(S, o) {
      // water: an oval that lies flat at the lowest ground under it (ponds fill hollows), with a sandy rim
      const R = 26;
      let low = 1e9;
      for (let a = 0; a < 6.28; a += 0.4) low = Math.min(low, o.groundAt(o.x + Math.cos(a) * R * 0.7, o.z + Math.sin(a) * R * 0.5));
      const y = Math.min(low, o.y) - o.y + 0.25; // water level, from the scene's origin
      // (water: false where the map has water of its own there: only the dock, the boat and the reeds are built)
      if (o.water !== false) {
        const rim = new THREE.Mesh(new THREE.CircleGeometry(R + 2.5, 40), mat(0x9c8f6c));
        rim.rotation.x = -Math.PI / 2;
        rim.scale.set(1, 0.72, 1);
        rim.position.y = y - 0.08;
        S.parts.push(rim);
        const water = new THREE.Mesh(
          new THREE.CircleGeometry(R, 40),
          new THREE.MeshPhongMaterial({ color: 0x3f6f86, specular: 0xfff0d0, shininess: 90, transparent: true, opacity: 0.9 })
        );
        water.rotation.x = -Math.PI / 2;
        water.scale.set(1, 0.72, 1);
        water.position.y = y;
        S.extra.push(water);
      }
      // the dock, out from the near bank, and a rowing boat tied to it
      S.parts.push(box(1.8, 0.2, 11, 0x8a6a48, 4, y + 0.45, 14.5));
      for (const z of [10, 14, 18.5]) for (const s of [-1, 1]) S.parts.push(cyl(0.12, 0.12, 1.6, 0x5a4028, 4 + s * 0.9, y - 0.7, z, 6));
      const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat(0x2f5d50));
      hull.scale.set(0.75, 0.55, 2.1);
      hull.position.set(6.4, y + 0.35, 11.5);
      hull.rotation.y = 0.2;
      S.parts.push(hull, box(1.1, 0.08, 0.3, 0xc9b48a, 6.4, y + 0.22, 11.5, 0.2));
      // three ducks by the dock
      for (const [dx, dz, turn] of [
        [9.5, 6.5, 0.4],
        [10.6, 5.4, 0.9],
        [11.2, 7.2, 0.1]
      ]) {
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), mat(0xf4f1e6));
        body.scale.set(0.75, 0.6, 1.3);
        body.position.set(dx, y + 0.12, dz);
        body.rotation.y = turn;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 5), mat(0xf4f1e6));
        head.position.set(dx + Math.sin(turn) * 0.3, y + 0.36, dz + Math.cos(turn) * 0.3);
        S.parts.push(body, head, box(0.07, 0.05, 0.14, 0xe0902a, dx + Math.sin(turn) * 0.44, y + 0.32, dz + Math.cos(turn) * 0.44, turn));
      }
      // reeds at the far bank
      const rnd = FX.rand(o.seed * 7 + 3);
      for (let i = 0; i < 26; i++) {
        const a = 3.4 + rnd() * 2.4,
          r = R * (0.97 + rnd() * 0.06);
        S.parts.push(cyl(0.02, 0.05, 1.2 + rnd() * 0.9, 0x6f7f3a, Math.cos(a) * r, y, Math.sin(a) * r * 0.72, 4));
      }
      S.flat = true;
    },
    balloon(S, o) {
      // the envelope: a teardrop of 12 gores in three colours, 17 m across and 20 m tall, mouth down
      const COLORS = [0xe9dfc6, 0xc8553a, 0x2f7f86],
        profile = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12, // 0 at the mouth, 1 at the crown
          r = 8.5 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 0.85) * (t < 1 ? 1 : 0) + (i === 0 ? 1.5 : 0);
        profile.push(new THREE.Vector2(Math.max(0.02, i === 0 ? 1.6 : r), t * 20));
      }
      const GORES = 12;
      for (let g = 0; g < GORES; g++) {
        const gore = new THREE.Mesh(
          new THREE.LatheGeometry(profile, 2, (g / GORES) * Math.PI * 2, (Math.PI * 2) / GORES),
          mat(COLORS[g % 3])
        );
        gore.position.y = 4.2;
        S.parts.push(gore);
      }
      // the basket and its lines
      S.parts.push(box(1.7, 1.3, 1.7, 0x8a6238, 0, 0, 0));
      for (const [x, z] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1]
      ])
        S.parts.push(beam([x * 0.8, 1.3, z * 0.8], [x * 1.25, 4.4, z * 1.25], 0.03, 0x3a3028));
      const flame = FX.flame({ width: 0.9, height: 2.4, planes: 2, seed: 3 });
      flame.position.y = 2.0;
      S.extra.push(flame);
      S.float = { flame, height: 150 + 60 * FX.rand(o.seed * 13 + 1)(), phase: o.seed * 1.7 };
    },
    camp(S, o) {
      S.camp = FX.camp({ parent: S.group, x: 0, y: 0, z: 0, seed: o.seed + 1, beam: false, quality: o.quality });
      S.camp.setLit(true);
    }
  };

  function place(kind, x, z, opts) {
    opts = opts || {};
    const build = BUILD[kind] || BUILD.barn,
      groundAt = opts.groundAt || (() => 0),
      P = FX.piece(opts, 'sight-' + kind),
      g = P.group,
      y = groundAt(x, z),
      seed = opts.seed || Math.abs(Math.round(x * 3 + z * 7)) % 97;
    g.position.set(x, y, z);
    g.rotation.y = opts.heading == null ? (seed * 0.61) % 6.283 : opts.heading;
    const S = { group: g, parts: [], lit: [], extra: [] };
    build(S, { x, y, z, groundAt, seed, quality: P.quality, water: opts.water });
    if (kind !== 'camp') g.scale.setScalar(SCALE);
    if (S.parts.length) g.add(FX.mergeMeshes(S.parts));
    S.extra.forEach(m => g.add(m));
    let windows = null;
    if (S.lit.length) {
      // windows: dark glass by day, lamplight at dusk
      windows = FX.mergeMeshes(S.lit, { emissive: new THREE.Color(1, 0.62, 0.25), emissiveIntensity: 0 });
      windows.material.color.setRGB(0.22, 0.24, 0.28);
      g.add(windows);
    }
    let smoke = null;
    if (S.smokeAt) {
      smoke = FX.smoke({ count: P.quality === 'phone' ? 10 : 20, height: 34, drift: { x: 0.3, z: 0.12 } });
      smoke.position.set(...S.smokeAt);
      g.add(smoke);
    }
    let time = 0;
    return FX.extend(P, {
      kind,
      update(dt, ctx) {
        time += dt;
        const dusk = (ctx && ctx.dusk) || 0;
        if (windows) windows.material.emissiveIntensity = dusk * 1.1;
        if (smoke) smoke.power = 0.45 + 0.55 * dusk; // a thin thread by day, a full chimney in the evening
        if (S.camp) S.camp.update(dt, ctx);
        if (S.float) {
          // the balloon drifts round a wide, slow oval and rides up and down; its burner roars now and then
          const F = S.float,
            a = time * 0.012 + F.phase;
          g.position.set(x + Math.cos(a) * 260, y + F.height + Math.sin(time * 0.05 + F.phase) * 25, z + Math.sin(a) * 170);
          g.rotation.y = a * 0.3;
          F.flame.power = 0.25 + 1.1 * Math.max(0, Math.sin(time * 0.35 + F.phase) - 0.55) * 2.2;
        }
      }
    });
  }

  FX.sights = { place, kinds: Object.keys(BUILD) };
})();
