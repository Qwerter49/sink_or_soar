/* World: Streif (inspired by the Hahnenkamm downhill above Kitzbühel). Winter.
   Course follows the classic sections: start, Mausefalle jump, Steilhang, Brückenschuss,
   Gschöss, Alte Schneise, Seidlalm, Lärchenschuss, Hausbergkante, Traverse, Zielschuss.
   Uses: util/util.js, THREE (three.js r128, loaded from index.html).
   Used by: it registers itself as SW.worlds.streif; the world engine (world/engine-world.js) builds it.
*/
(function () {
  'use strict';
  const U = SW.util,
    { clamp, lerp, smooth, fbm, vnoise } = U;

  const PROFILE = U.monotone([
    [0, 1665],
    [40, 1660],
    [160, 1602],
    [230, 1586],
    [245, 1580],
    [320, 1500],
    [480, 1446],
    [560, 1405],
    [760, 1330],
    [900, 1300],
    [1250, 1256],
    [1500, 1172],
    [1800, 1092],
    [1880, 1080],
    [1930, 1052],
    [2200, 986],
    [2420, 946],
    [2470, 939],
    [2530, 906],
    [2800, 892],
    [2980, 872],
    [3120, 812],
    [3420, 804]
  ]);
  const CTRL = [
    [0, 40],
    [0, 0],
    [8, -150],
    [-25, -290],
    [40, -420],
    [150, -560],
    [130, -700],
    [40, -860],
    [-30, -1100],
    [-60, -1350],
    [20, -1600],
    [95, -1800],
    [60, -2000],
    [-20, -2250],
    [-85, -2450],
    [-55, -2560],
    [70, -2700],
    [150, -2850],
    [160, -3000],
    [150, -3150],
    [150, -3420]
  ];
  const path = U.makePath(CTRL, 3);
  const widthAt = U.linear([
    [0, 34],
    [200, 30],
    [330, 34],
    [560, 36],
    [800, 40],
    [950, 22],
    [1250, 22],
    [1350, 30],
    [1500, 26],
    [1850, 26],
    [2000, 40],
    [2450, 40],
    [2550, 32],
    [2850, 44],
    [3000, 60],
    [3150, 78],
    [3450, 96]
  ]);
  const START_S = 14,
    FINISH_S = 3230,
    NET_FROM = 120,
    NET_TO = 3130;
  // Launch ledge just below the start hut: a 45 m sheer drop onto the piste.
  const LC0 = path.atS(START_S + 28),
    LAUNCH_CLIFF = { x: LC0.x, z: LC0.z, dx: LC0.tx, dz: LC0.tz, drop: 45, len: 200, half: 90 };
  const forestMask = (x, z) => smooth(-0.2, 0.15, fbm(x * 0.004 + 3, z * 0.004, 3));
  const local = (x, z) => {
    const q = path.byZ(z);
    return { q, d: (x - q.x) * Math.abs(q.tz || 1), W: widthAt(q.s) / 2 };
  };

  function height(x, z) {
    const { q, d, W } = local(x, z),
      ad = Math.abs(d),
      s = q.s;
    let h = PROFILE(s / 1.08) + Math.max(0, z - 60) * 0.25;
    const tilt = 0.3 * U.bump(s, 560, 780, 60) - 0.26 * U.bump(s, 2560, 2800, 60);
    h += tilt * clamp(d, -300, 300);
    const off = smooth(W, W + 45, ad);
    h += off * (fbm(x * 0.006 + 2, z * 0.006, 4) * 16 + fbm(x * 0.0016 + 3, z * 0.0016, 3) * 110 * smooth(W + 40, W + 500, ad));
    h += smooth(350, 1600, ad) * 260 * smooth(-3400, -600, z) + 150 * fbm(x * 0.0004 + 8, 0.5, 3) * smooth(500, 2000, ad);
    h = Math.max(h, 1800 - Math.hypot(x + 650, z - 420) * 0.55 + 25 * fbm(x * 0.004, z * 0.004, 3));
    const vb = smooth(-3350, -3750, z);
    h = lerp(h, 762 + 5 * fbm(x * 0.003, z * 0.003, 3) + smooth(1500, 4000, Math.abs(x)) * 320, vb);
    h = Math.max(h, 1996 - Math.hypot(x - 2600, (z + 7800) * 0.85) * 0.3 + 60 * fbm(x * 0.002, z * 0.002, 4));
    h = Math.max(h, (900 + 260 * fbm(x * 0.0005 + 1, z * 0.0005, 4)) * smooth(-8000, -10000, z));
    const zr = -16200 + 700 * Math.sin(x / 1700),
      ar = 1 - Math.abs(fbm(x * 0.0011 + 4, z * 0.0011, 4));
    h = Math.max(h, (2300 - Math.abs(z - zr) * 0.75 + (ar * ar * ar * 520 - 260)) * smooth(9000, 6000, Math.abs(x + 800)));
    return U.launchCliff(h, x, z, LAUNCH_CLIFF);
  }

  let C = null;
  function color(x, y, z, ny, out) {
    if (!C) {
      const l = U.lin;
      C = { snow: l(0xe8eef6), piste: l(0xf7f9fc), forest: l(0xc3cdd8), rock: l(0x6d6a66), lime: l(0xb6b0a6), field: l(0xdfe7f1) };
    }
    const { d, W } = local(x, z),
      ad = Math.abs(d);
    const n = vnoise(x * 0.03, z * 0.03) * 0.5 + 0.5;
    out.copy(C.snow);
    if (z > -3420) out.lerp(C.piste, smooth(W + 2, W - 3, ad));
    out.lerp(C.forest, forestMask(x, z) * smooth(W + 6, W + 30, ad) * 0.45 * smooth(1850, 1700, y));
    out.lerp(y > 1500 ? C.rock : C.lime, smooth(0.62, 0.42, ny));
    out.lerp(C.lime, smooth(0.72, 0.5, ny) * smooth(1400, 1700, y) * smooth(-12000, -14000, z));
    return out.multiplyScalar(0.93 + n * 0.1);
  }

  function treeDensity(x, y, z, slope) {
    if (y > 1850 || slope > 1.0) return 0;
    const { d, W, q } = local(x, z),
      ad = Math.abs(d);
    if (z > -3420 && ad < W + 4) return 0;
    if (z < -3300 && Math.hypot(x - 150, z + 3330) < 260) return 0;
    if (z < -3420) return Math.abs(x) < 1100 && z > -4500 ? 0.05 : 0.25 * forestMask(x, z);
    if (q.s > 3050 && ad < 140) return 0;
    if (ad < W + 40) return 0.95;
    return forestMask(x, z) * 0.85 + 0.08;
  }

  // Downhill gates: a pole pair every 130 m, width set by the piste.
  function gates() {
    const out = [];
    for (let s = 110; s < FINISH_S - 80; s += 130) {
      const p = path.atS(s);
      out.push({ type: 'poles', x: p.x, z: p.z, width: Math.max(26, widthAt(s) - 4), h: s > 300 && s < 420 ? 32 : 24 });
    }
    const f = path.atS(FINISH_S);
    out.push({ type: 'poles', x: f.x, z: f.z, width: 60, h: 21, hidden: true });
    return out;
  }

  function build(api) {
    const { THREE, lin, add, addBox, gridH } = api,
      V3 = THREE.Vector3,
      rand = api.rand;
    const wood = new THREE.MeshLambertMaterial({ color: lin(0x6a4a33) });
    const snowRoof = new THREE.MeshLambertMaterial({ color: lin(0xeef3f8) });

    // Start hut.
    const sp = path.atS(0),
      sy = gridH(sp.x, sp.z + 14);
    const hut = new THREE.Mesh(new THREE.BoxGeometry(12, 7, 9), wood);
    hut.position.set(sp.x, sy + 3.5, sp.z + 16);
    add(hut, true, true);
    const hr = new THREE.Mesh(new THREE.BoxGeometry(14, 0.8, 11), snowRoof);
    hr.position.set(sp.x, sy + 7.4, sp.z + 16);
    add(hr, true);
    addBox(sp.x, sp.z + 16, 7, 5.5, sy - 2, sy + 8, 0, 'start hut');

    // Safety nets along both piste edges.
    const netTex = api.canvasTex(
      64,
      64,
      g => {
        g.clearRect(0, 0, 64, 64);
        g.strokeStyle = 'rgba(255,90,30,.95)';
        g.lineWidth = 3;
        for (let i = 0; i <= 64; i += 16) {
          g.beginPath();
          g.moveTo(i, 0);
          g.lineTo(i, 64);
          g.stroke();
          g.beginPath();
          g.moveTo(0, i);
          g.lineTo(64, i);
          g.stroke();
        }
        g.fillStyle = 'rgba(255,90,30,.95)';
        g.fillRect(0, 0, 64, 6);
      },
      true
    );
    netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping;
    const netMat = new THREE.MeshLambertMaterial({ map: netTex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide });
    const NET_H = 4.5;
    for (const side of [-1, 1]) {
      const pos = [],
        uv = [],
        idx = [];
      let prev = null,
        u = 0;
      for (let s = NET_FROM; s <= NET_TO; s += 8) {
        const p = path.atS(s),
          off = widthAt(s) / 2 + 1.5;
        const nx = p.x - p.tz * off * side,
          nz = p.z + p.tx * off * side;
        const g = gridH(nx, nz);
        if (prev) {
          u += Math.hypot(nx - prev.x, nz - prev.z) / 4;
          const sdx = nx - prev.x,
            sdz = nz - prev.z,
            len = Math.hypot(sdx, sdz);
          addBox(
            (nx + prev.x) / 2,
            (nz + prev.z) / 2,
            len / 2,
            0.3,
            Math.min(g, prev.g) - 1,
            Math.max(g, prev.g) + NET_H,
            Math.atan2(-sdz, sdx),
            'safety net'
          );
        }
        const i = pos.length / 3;
        pos.push(nx, g - 0.3, nz, nx, g + NET_H, nz);
        uv.push(u, 0, u, 1.1);
        if (prev) idx.push(i - 2, i, i - 1, i - 1, i, i + 1);
        prev = { x: nx, z: nz, g };
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      add(new THREE.Mesh(geo, netMat));
    }

    // Finish arch (fly under the beam), grandstands.
    const f = path.atS(FINISH_S),
      fy = gridH(f.x, f.z),
      rx = -f.tz,
      rz = f.tx,
      rot = Math.atan2(-rz, rx);
    const banner = api.canvasTex(
      512,
      64,
      (g, w, h) => {
        g.fillStyle = '#d8261d';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#fff';
        g.font = 'bold 44px "Barlow Condensed", Arial Narrow, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('ZIEL  ·  FINISH', w / 2, h / 2 + 2);
      },
      true
    );
    const steel = new THREE.MeshLambertMaterial({ color: lin(0x2a2e35) });
    for (const sd of [-1, 1]) {
      const tx = f.x + rx * 32 * sd,
        tz = f.z + rz * 32 * sd,
        ty = gridH(tx, tz);
      const tw = new THREE.Mesh(new THREE.BoxGeometry(3, 28, 3), steel);
      tw.position.set(tx, ty + 13, tz);
      add(tw, true);
      addBox(tx, tz, 1.6, 1.6, ty - 2, ty + 27, 0, 'finish arch');
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(68, 4, 1.2), [
      steel,
      steel,
      steel,
      steel,
      new THREE.MeshLambertMaterial({ map: banner }),
      new THREE.MeshLambertMaterial({ map: banner })
    ]);
    beam.position.set(f.x, fy + 25, f.z);
    beam.rotation.y = rot;
    add(beam, true);
    addBox(f.x, f.z, 34, 0.8, fy + 23, fy + 27, rot, 'finish arch');
    const crowd = api.canvasTex(
      256,
      64,
      (g, w, h) => {
        g.fillStyle = '#39404a';
        g.fillRect(0, 0, w, h);
        const cols = ['#d8261d', '#f4f5f7', '#1d5fbf', '#ffb300', '#2a9d5c', '#111'];
        for (let i = 0; i < 900; i++) {
          g.fillStyle = cols[(Math.random() * cols.length) | 0];
          g.fillRect(Math.random() * w, Math.random() * h, 3, 3);
        }
      },
      true
    );
    const crowdMat = new THREE.MeshLambertMaterial({ map: crowd });
    // Stands run along the finish straight on both sides, tiers stepping outward.
    const g2 = path.atS(FINISH_S + 110),
      along = Math.atan2(-g2.tz, g2.tx);
    for (const sd of [-1, 1]) {
      const cx = g2.x + rx * 58 * sd,
        cz = g2.z + rz * 58 * sd,
        gy = gridH(cx, cz);
      for (let t = 0; t < 4; t++) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(46, 3, 5), [steel, steel, steel, steel, crowdMat, crowdMat]);
        m.position.set(cx + rx * t * 4.5 * sd, gy + 1.5 + t * 3, cz + rz * t * 4.5 * sd);
        m.rotation.y = along;
        add(m, true, true);
      }
      addBox(cx + rx * 7 * sd, cz + rz * 7 * sd, 23, 10, gy - 2, gy + 13, along, 'grandstand');
    }

    // Gondola from town to the top, along the west side.
    const bottom = new V3(-520, gridH(-520, -3620) + 8, -3620),
      top = new V3(-560, gridH(-560, 140) + 10, 140);
    const anchors = [bottom];
    for (let i = 1; i < 8; i++) {
      const t = i / 8,
        x = lerp(bottom.x, top.x, t),
        z = lerp(bottom.z, top.z, t);
      anchors.push(new V3(x, api.tower(x, z, 30) + 0.8, z));
    }
    anchors.push(top);
    for (const a of [bottom, top]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(18, 10, 22), wood);
      b.position.set(a.x, a.y - 4, a.z);
      add(b, true, true);
      addBox(a.x, a.z, 9, 11, a.y - 12, a.y + 1, 0, 'gondola station');
    }
    const cabins = [];
    for (let i = 0; i < 36; i++) cabins.push({ rope: i % 2, t: i / 36, dir: 1 });
    api.addCable({
      anchors,
      offsets: [-3, 3],
      sags: anchors.slice(1).map(() => 0.02),
      minClear: 20,
      mode: 'loop',
      speed: 5,
      cabins,
      cabin: { w: 2.4, h: 2.4, d: 2.6, hang: 4, color: 0xc62820 }
    });

    // Kitzbühel town in the valley.
    const houses = [];
    for (let k = 0; k < 4000 && houses.length < 110; k++) {
      const x = lerp(-1200, 1300, rand()),
        z = lerp(-4500, -3480, rand()),
        y = gridH(x, z);
      if (api.slopeAt(x, z) > 0.12 || Math.hypot(x - 150, z + 3330) < 270 || Math.abs(x + 520) < 30) continue;
      if (houses.some(c => Math.hypot(c.x - x, c.z - z) < 20)) continue;
      houses.push({
        x,
        y,
        z,
        w: 10 + rand() * 6,
        d: 12 + rand() * 6,
        h: 7 + rand() * 5,
        rot: (Math.round(rand() * 4) * Math.PI) / 2 + (rand() - 0.5) * 0.3,
        wood: rand() < 0.35
      });
    }
    api.chalets(houses, 0xe9eef5);
    api.church(-80, -3980, 0xf1ece0);
    api.church(320, -4150, 0xf1ece0);

    for (let i = 0; i < 10; i++) api.cloud(lerp(-9000, 9000, rand()), 2900 + rand() * 900, lerp(-6000, -18000, rand()), 1300, 6, 0.65);
    for (let i = 0; i < 5; i++) api.cloud(lerp(-2500, 3000, rand()), 950 + rand() * 120, lerp(-4800, -6500, rand()), 420, 5, 0.4);
  }

  const st = path.atS(START_S);
  SW.worlds.streif = {
    key: 'streif',
    name: 'Streif',
    sub: 'Kitzbühel · winter',
    tag: 'STREIF · KITZBÜHEL',
    blurb:
      'Drop out of the start hut onto the most famous downhill in the world. Mausefalle, Steilhang, Hausbergkante, under the finish arch.',
    seed: 19,
    near: { x0: -720, x1: 760, z0: -3720, z1: 220, gx: 185, gz: 493 },
    far: { x0: -12000, x1: 12000, z0: -20000, z1: 6000, gx: 300, gz: 320 },
    maxH: 2700,
    sun: [0.7, 0.4, 0.36],
    sunColor: 0xffe3bf,
    sunInt: 3.0,
    hemi: [0xbcd4ff, 0x9aa4b4, 1.0],
    haze: 0xc2d4ea,
    fog: 0.000045,
    exposure: 0.5,
    sky: { turbidity: 2.2, rayleigh: 1.3, mie: 0.003, g: 0.8 },
    shadowTint: [0.56, 0.64, 0.86],
    snowyTrees: true,
    treeCount: 9000,
    farTrees: 8000,
    start: { x: st.x, z: st.z, dx: st.tx, dz: st.tz },
    timeBase: 150,
    height,
    color,
    treeDensity,
    gates,
    build
  };
})();
