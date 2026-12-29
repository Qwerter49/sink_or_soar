/* World: Birg (inspired by the Schilthorn area above the Lauterbrunnen valley). Summer.
   Uses: util/util.js, THREE (three.js r128, loaded from index.html).
   Used by: it registers itself as SW.worlds.birg; the world engine (world/engine-world.js) builds it.
*/
(function () {
  'use strict';
  const U = SW.util,
    { clamp, lerp, smooth, fbm, vnoise } = U;

  const BIRG_H = 2680,
    MURREN_Z = -3360,
    VALLEY_Y = 800,
    FIELD_X = 0,
    FIELD_Z = -4470;
  // The launch ledge in front of the Birg terrace: a 55 m sheer drop, then down the face.
  const LAUNCH_CLIFF = { x: 0, z: -42, dx: 0, dz: -1, drop: 55, len: 230, half: 120 };
  const EDGE = x => MURREN_Z + 50 * Math.sin(x / 380) + 25 * Math.sin(x / 150 + 2);
  const PEAKS = [
    [-3600, -8200, 3967, 1.05],
    [-1200, -9000, 4107, 1.0],
    [1600, -9200, 4158, 0.95],
    [3200, -8500, 3690, 1.2],
    [5600, -7900, 3780, 1.0],
    [-6200, -7400, 3300, 1.1],
    [8200, -8800, 3600, 1.0],
    [-9000, -6500, 2900, 1.0]
  ];
  const faceMask = z => smooth(-120, -260, z) * smooth(-2560, -2340, z);
  const forestMask = (x, z) => smooth(-0.15, 0.2, fbm(x * 0.0035 + 7, z * 0.0035, 3));

  function height(x, z) {
    const ax = Math.abs(x);
    let h = BIRG_H + Math.max(0, z - 60) * 0.45;
    const face = 1700 + 740 * Math.pow(clamp((z + 2450) / 2290, 0, 1), 1.35);
    h = lerp(h, face, smooth(-45, -150, z));
    const terr = 1640 + 60 * clamp((z + 3300) / 850, 0, 1) + 10 * fbm(x * 0.006, z * 0.006, 3);
    h = lerp(h, terr, smooth(-2380, -2520, z));
    const e = EDGE(x),
      wallD = Math.max(0, -4620 - z);
    const valley = VALLEY_Y + 1400 * (1 - Math.exp(-wallD / 420)) + 3 * fbm(x * 0.01, z * 0.01, 2);
    h = lerp(h, valley, smooth(e, e - 40, z));
    h += 650 * smooth(700, 2000, ax) * smooth(-3200, -1200, z);
    const fm = faceMask(z);
    if (fm > 0) {
      const w = x + 140 * fbm(x * 0.0018, z * 0.0018, 3);
      h += 150 * (Math.pow(Math.abs(Math.sin(w / 240 + z / 1100)), 0.7) - 0.6) * fm;
    }
    h += fbm(x * 0.004 + 1.3, z * 0.004, 5) * (4 + 38 * fm + 40 * smooth(2200, 2700, h)) * (1 - smooth(70, 30, ax) * smooth(-60, -20, z));
    h = Math.max(h, 2970 - 0.85 * Math.hypot(x + 450, z - 650) + 30 * fbm(x * 0.005, z * 0.005, 3));
    const mb = smooth(-6200, -7600, z);
    if (mb > 0) {
      let mh = 2300 * mb + 420 * mb * (1 - Math.abs(fbm(x * 0.0006 + 3, z * 0.0006, 4)));
      for (const [px, pz, ph, k] of PEAKS)
        mh = Math.max(mh, ph - Math.hypot(x - px, (z - pz) * 0.9) * k * 1.35 + 90 * fbm(x * 0.003, z * 0.003, 3));
      const ar = 1 - Math.abs(fbm(x * 0.0016 + 5, z * 0.0016, 4));
      mh += (ar * ar * 320 - 120) * smooth(2400, 3400, mh);
      h = Math.max(h, mh);
    }
    const zr = -4050 + 30 * Math.sin(x / 500);
    h -= 5 * Math.exp(-(((z - zr) / 14) ** 2)) * smooth(e - 120, e - 200, z);
    h = U.launchCliff(h, x, z, LAUNCH_CLIFF);
    return lerp(h, VALLEY_Y + 1, smooth(130, 90, Math.hypot(x - FIELD_X, (z - FIELD_Z) * 0.7)));
  }

  let C = null;
  function color(x, y, z, ny, out) {
    if (!C) {
      const l = U.lin;
      C = {
        lush: l(0x557f2f),
        alpine: l(0x86904a),
        dry: l(0x9a8d5f),
        forest: l(0x34502a),
        scree: l(0x9a9286),
        rock: l(0x6c6661),
        lime: l(0xa39d93),
        snow: l(0xf2f5fa),
        field: l(0x6fa83e),
        river: l(0x4a8db0)
      };
    }
    const n = vnoise(x * 0.02, z * 0.02) * 0.5 + 0.5,
      n2 = fbm(x * 0.0025 + 9, z * 0.0025, 3);
    out.copy(C.lush).lerp(C.alpine, smooth(1100, 2000, y));
    out.lerp(C.dry, smooth(2000, 2450, y) * 0.6);
    const tl = 1950 + n2 * 90;
    out.lerp(C.forest, forestMask(x, z) * smooth(tl, tl - 60, y) * smooth(780, 830, y) * 0.75);
    out.lerp(C.scree, smooth(0.92, 0.78, ny) * smooth(1800, 2300, y) * 0.8);
    out.lerp(n2 > 0.05 ? C.rock : C.scree, smooth(2150, 2500, y) * clamp(0.55 + n2 * 1.5, 0, 0.95));
    out.lerp(y < 1750 && y > 790 ? C.lime : C.rock, smooth(0.8, 0.52, ny));
    const sl = 2620 + n2 * 300;
    out.lerp(C.snow, smooth(sl, sl + 120, y) * smooth(0.5, 0.78, ny));
    const fd = Math.hypot(x - FIELD_X, (z - FIELD_Z) * 0.7);
    if (fd < 140) out.lerp(C.field, smooth(140, 100, fd));
    const zr = -4050 + 30 * Math.sin(x / 500);
    if (Math.abs(z - zr) < 14 && y < VALLEY_Y + 2) out.lerp(C.river, smooth(14, 6, Math.abs(z - zr)));
    return out.multiplyScalar(1.12 * (0.9 + n * 0.2));
  }

  function treeDensity(x, y, z, slope) {
    const tl = 1950 + fbm(x * 0.0025 + 9, z * 0.0025, 3) * 90;
    if (y < VALLEY_Y + 1 || y > tl || slope > 0.75) return 0;
    if (Math.hypot(x - FIELD_X, (z - FIELD_Z) * 0.7) < 160) return 0;
    return forestMask(x, z) * 0.9 + 0.06;
  }

  // Race line: pole gates every 125 m down the face, through the forest lane and the village,
  // a ring for the cliff dive past the waterfall, then valley gates to the landing field.
  const LINE = [
    [0, -12],
    [-40, -420],
    [110, -820],
    [-80, -1220],
    [100, -1620],
    [-30, -1980],
    [130, -2300],
    [40, -2720],
    [-100, -3060],
    [40, -3320]
  ];
  function gates() {
    const path = U.makePath(LINE, 4),
      out = [];
    for (let s = 430; s < path.length - 20; s += 125) {
      const p = path.atS(s);
      out.push({ type: 'poles', x: p.x, z: p.z, width: 36, h: 26 });
    }
    const e = path.atS(path.length);
    out.push({ type: 'poles', x: e.x, z: e.z, width: 34, h: 22 });
    out.push({ type: 'ring', x: 140, y: 1150, z: -3880, r: 20 });
    out.push({ type: 'poles', x: 80, z: -4300, width: 36, h: 32 });
    out.push({ type: 'poles', x: FIELD_X, z: FIELD_Z + 30, width: 46, h: 18 });
    return out;
  }

  function build(api) {
    const { THREE, lin, add, addBox, gridH } = api,
      V3 = THREE.Vector3,
      rand = api.rand;
    const concrete = new THREE.MeshLambertMaterial({ color: lin(0xb9b5ad) });
    const glassM = new THREE.MeshLambertMaterial({ map: api.glassTex });
    const st = new THREE.Mesh(new THREE.BoxGeometry(40, 16, 30), [glassM, glassM, concrete, concrete, glassM, glassM]);
    st.position.set(0, BIRG_H + 4, 26);
    add(st, true, true);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(22, 0.6, 18), new THREE.MeshLambertMaterial({ color: lin(0x7d7a74) }));
    deck.position.set(0, BIRG_H + 0.2, 2);
    add(deck, false, true);
    addBox(0, 26, 20, 15, BIRG_H - 10, BIRG_H + 12, 0, 'station');

    const px = -320,
      pz = -1500,
      ptop = api.tower(px, pz, 46);
    const mx = -380,
      mz = -2950,
      mg = gridH(mx, mz);
    const ms = new THREE.Mesh(new THREE.BoxGeometry(24, 12, 16), [glassM, glassM, concrete, concrete, glassM, glassM]);
    ms.position.set(mx, mg + 5, mz);
    add(ms, true, true);
    addBox(mx, mz, 12, 8, mg - 2, mg + 11, 0, 'station');
    api.addCable({
      anchors: [new V3(-24, BIRG_H + 6, 15), new V3(px, ptop + 0.8, pz), new V3(mx, mg + 9, mz + 8)],
      offsets: [-4, 4],
      sags: [0.035, 0.02],
      minClear: 16,
      mode: 'shuttle',
      speed: 9,
      cabins: [
        { rope: 0, t: 0.2, dir: 1 },
        { rope: 1, t: 0.75, dir: -1 }
      ],
      cabin: { w: 5, h: 3.6, d: 8, hang: 9, color: 0xd8261d }
    });

    const chalets = [];
    const place = (n, x0, x1, z0, z1, maxRel) => {
      for (let k = 0; k < n * 30 && n > 0; k++) {
        const x = lerp(x0, x1, rand()),
          z = lerp(z0, z1, rand()),
          y = gridH(x, z);
        if (api.slopeAt(x, z) > 0.18 || y - (z < EDGE(x) ? VALLEY_Y : 1600) > maxRel) continue;
        if (z > EDGE(x) - 30 && z < EDGE(x) + 40) continue;
        if (Math.hypot(x - FIELD_X, (z - FIELD_Z) * 0.7) < 170) continue;
        if (chalets.some(c => Math.hypot(c.x - x, c.z - z) < 20) || api.nearCourse(x, z, 8)) continue;
        chalets.push({ x, y, z, w: 9 + rand() * 4, d: 11 + rand() * 5, h: 6 + rand() * 4, rot: rand() * Math.PI, wood: rand() < 0.55 });
        n--;
      }
    };
    place(80, -480, 460, -3290, -2620, 200);
    place(45, -700, 650, -4350, -3560, 30);
    api.chalets(chalets, 0x4a3428);
    api.church(250, -2900, 0xeeeae2);

    // Two waterfalls off the village cliff.
    const falls = [];
    for (const fx of [330, -560]) {
      const ez = EDGE(fx),
        top = gridH(fx, ez + 6),
        n = 700,
        pos = new Float32Array(n * 3),
        vel = new Float32Array(n);
      for (let k = 0; k < n; k++) {
        pos[k * 3] = fx + (rand() - 0.5) * 6;
        pos[k * 3 + 1] = lerp(VALLEY_Y, top, rand());
        pos[k * 3 + 2] = ez - 20;
        vel[k] = rand();
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      add(
        new THREE.Points(
          g,
          new THREE.PointsMaterial({ map: api.softDot, size: 5, color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false })
        )
      );
      for (let k = 0; k < 3; k++) {
        const mist = new THREE.Sprite(new THREE.SpriteMaterial({ map: api.cloudTex, transparent: true, opacity: 0.55, depthWrite: false }));
        mist.scale.set(90, 60, 1);
        mist.position.set(fx + (k - 1) * 20, VALLEY_Y + 25, ez - 50);
        add(mist);
      }
      falls.push({ fx, ez, top, pos, vel, g });
    }
    api.onUpdate(dt => {
      for (const f of falls) {
        for (let k = 0; k < f.vel.length; k++) {
          const i = k * 3,
            fallT = f.top - f.pos[i + 1];
          f.pos[i + 1] -= (8 + Math.sqrt(2 * 9.81 * Math.max(1, fallT)) * 0.55) * dt;
          f.pos[i + 2] = f.ez - Math.min(48, 6 + fallT * 0.35) - f.vel[k] * 4;
          f.pos[i] += Math.sin(f.pos[i + 1] * 0.02 + k) * dt * 2;
          if (f.pos[i + 1] < VALLEY_Y + 2) {
            f.pos[i + 1] = f.top - rand() * 4;
            f.pos[i] = f.fx + (rand() - 0.5) * 6;
          }
        }
        f.g.attributes.position.needsUpdate = true;
      }
    });

    for (let i = 0; i < 9; i++)
      api.cloud(lerp(-6000, 8000, rand()), 3400 + rand() * 700, lerp(-7000, -10500, rand()), 900 + rand() * 700, 7, 0.75);
    for (let i = 0; i < 6; i++) api.cloud(lerp(-3000, 3000, rand()), 1500 + rand() * 300, lerp(-4700, -5400, rand()), 350, 5, 0.5);
    for (let i = 0; i < 8; i++) api.cloud(lerp(-9000, 9000, rand()), 4600 + rand() * 800, lerp(-2000, -12000, rand()), 1500, 6, 0.6);
  }

  SW.worlds.birg = {
    key: 'birg',
    name: 'Birg',
    sub: '2,680 m · summer',
    tag: 'BIRG · 2,680 M',
    blurb:
      'Run off the Birg terrace, carve down the face past the cable car, thread the forest lane and village, then drop off the 800 m cliff.',
    seed: 7,
    near: { x0: -1700, x1: 1700, z0: -4900, z1: 700, gx: 284, gz: 467 },
    far: { x0: -14000, x1: 14000, z0: -16000, z1: 8000, gx: 320, gz: 280 },
    maxH: 4300,
    sun: [0.72, 0.52, 0.32],
    sunColor: 0xfff0d8,
    sunInt: 3.2,
    hemi: [0xc4dcff, 0x5d5a40, 1.1],
    haze: 0xb4cbe3,
    fog: 0.00006,
    exposure: 0.62,
    sky: { turbidity: 3.2, rayleigh: 1.1, mie: 0.004, g: 0.82 },
    shadowTint: [0.45, 0.5, 0.64],
    snowyTrees: false,
    treeCount: 7000,
    farTrees: 7000,
    start: { x: 0, z: -12, dx: 0, dz: -1 },
    timeBase: 170,
    height,
    color,
    treeDensity,
    gates,
    build
  };
})();
