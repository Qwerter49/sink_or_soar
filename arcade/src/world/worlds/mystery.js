/* World: Mystery Park. A red-rock canyon full of things to fly through: stone arches, a fin
   with a hole, a hoodoo slalom, a tunnel through a butte, geysers, floating islands with
   waterfalls, a spinning stone wheel, drifting balloons, a needle's eye and a stone finish gate.
   Uses: util/util.js, THREE (three.js r128, loaded from index.html).
   Used by: it registers itself as SW.worlds.mystery; the world engine (world/engine-world.js) builds it.
*/
(function () {
  'use strict';
  const U = SW.util,
    { clamp, lerp, smooth, fbm, vnoise } = U;

  const cx = z => 160 * Math.sin(z / 820) + 70 * Math.sin(z / 330 + 0.7);
  const halfW = z => 95 + 40 * Math.sin(z / 600 + 1.1) + smooth(-4300, -4900, z) * 380;
  const floorY = z => Math.max(290, 600 - 0.06 * Math.max(0, -z));
  const LAUNCH = { x: cx(80), z: 80, top: 1040, r: 110 };
  const FINISH_Z = -4620;

  function height(x, z) {
    const c = cx(z),
      d = Math.abs(x - c),
      w = halfW(z),
      f = floorY(z);
    const wall = smooth(w, w + 28, d);
    const t2 = smooth(0.12, 0.2, fbm(x * 0.0011 + 5, z * 0.0011, 3)) * smooth(w + 90, w + 200, d);
    const t3 = smooth(0.3, 0.36, fbm(x * 0.0009 + 2, z * 0.0009 - 3, 3)) * smooth(w + 300, w + 500, d);
    let h = f + 250 * wall + 170 * t2 + 160 * t3;
    h += 6 * fbm(x * 0.01, z * 0.01, 3) * (0.3 + wall) + 2 * vnoise(x * 0.05, z * 0.05);
    h -= 7 * smooth(26, 6, d);
    if (z > 150) h = Math.max(h, lerp(h, f + 260 + (z - 150) * 0.25, smooth(150, 320, z)));
    const db = Math.hypot(x - LAUNCH.x, z - LAUNCH.z);
    h = Math.max(h, lerp(h, LAUNCH.top + 2 * fbm(x * 0.02, z * 0.02, 2), smooth(LAUNCH.r + 25, LAUNCH.r, db)));
    const R = Math.hypot(x, (z + 2500) * 0.8),
      far = smooth(4500, 8500, R);
    if (far > 0) {
      const ar = 1 - Math.abs(fbm(x * 0.0007 + 9, z * 0.0007, 4));
      h = Math.max(h, 700 + far * (1300 + ar * ar * 900));
    }
    return h;
  }

  let C = null;
  function color(x, y, z, ny, out) {
    if (!C) {
      const l = U.lin;
      C = {
        red: l(0xa9472a),
        orange: l(0xd4793f),
        cream: l(0xe9cfa6),
        sand: l(0xcfae78),
        oasis: l(0x6f9a3a),
        river: l(0x2fb3b0),
        purple: l(0x8c6f8f)
      };
    }
    const band = 0.5 + 0.5 * Math.sin(y * 0.11 + fbm(x * 0.003, z * 0.003, 2) * 3),
      band2 = 0.5 + 0.5 * Math.sin(y * 0.031 + 1.7);
    out
      .copy(C.red)
      .lerp(C.orange, band)
      .lerp(C.cream, smooth(0.75, 0.95, band2) * 0.7);
    out.lerp(C.sand, smooth(0.86, 0.96, ny) * 0.8);
    const d = Math.abs(x - cx(z)),
      fl = floorY(z);
    out.lerp(C.oasis, smooth(fl + 25, fl + 5, y) * smooth(0.8, 0.95, ny) * smooth(90, 35, d) * 0.85);
    out.lerp(C.river, smooth(12, 4, d) * smooth(fl + 2, fl - 3, y));
    out.lerp(C.purple, smooth(1100, 1900, y) * 0.45);
    return out.multiplyScalar(0.92 + (vnoise(x * 0.03, z * 0.03) * 0.5 + 0.5) * 0.14);
  }

  function treeDensity(x, y, z, slope) {
    if (slope > 0.6) return 0;
    const d = Math.abs(x - cx(z)),
      f = floorY(z);
    if (d < 14 || Math.hypot(x - LAUNCH.x, z - LAUNCH.z) < LAUNCH.r + 30) return 0;
    if (y < f + 15 && d < halfW(z)) return 0.4 * smooth(90, 25, d) + 0.05;
    return 0.035;
  }

  /* ---------- Feature layout (shared by gates and build) ---------- */
  const at = (z, off, up) => ({ x: cx(z) + (off || 0), z, y: floorY(z) + (up || 0) });
  const fwdAt = z => {
    const dx = cx(z - 5) - cx(z + 5);
    const l = Math.hypot(dx, -10);
    return { x: dx / l, z: -10 / l };
  };
  const F = {
    arch1: at(-650, 0, 0),
    fin: at(-1000, 0, 0),
    hoodoo: [-1300, -1440, -1580, -1720],
    tunnel: at(-2080, 0, 0),
    geysers: [at(-2380, -10), at(-2440, 15), at(-2500, -5)],
    islands: [at(-2770, -60, 150), at(-2820, 55, 185), at(-2880, -10, 225)],
    wheel: at(-3180, 0, 45),
    arch2: at(-3500, 0, 0),
    balloons: at(-3800, 0, 70),
    geyser2: at(-4000, 0),
    needle: at(-4200, 0, 0),
    finish: at(FINISH_Z, 0, 0)
  };
  const HOODOO_OFF = [-24, 24, -26, 22];

  function gates() {
    const g = [];
    g.push({ type: 'ring', x: F.arch1.x, y: F.arch1.y + 14, z: F.arch1.z, r: 13 });
    g.push({ type: 'ring', x: F.fin.x, y: F.fin.y + 40, z: F.fin.z, r: 12 });
    F.hoodoo.forEach((z, i) => {
      const p = at(z, HOODOO_OFF[i]);
      g.push({ type: 'poles', x: p.x, z: p.z, width: 30, h: 22 });
    });
    g.push({ type: 'ring', x: F.tunnel.x, y: F.tunnel.y + 32, z: F.tunnel.z, r: 12 });
    g.push({ type: 'ring', x: F.geysers[1].x, y: F.geysers[1].y + 120, z: F.geysers[1].z - 170, r: 20 });
    g.push({ type: 'ring', x: F.islands[1].x - 55, y: F.islands[1].y - 30, z: F.islands[1].z, r: 20 });
    g.push({ type: 'ring', x: F.wheel.x, y: F.wheel.y, z: F.wheel.z, r: 21 });
    g.push({ type: 'ring', x: F.arch2.x, y: F.arch2.y + 16, z: F.arch2.z, r: 14 });
    g.push({ type: 'ring', x: F.balloons.x, y: F.balloons.y - 25, z: F.balloons.z, r: 22 });
    g.push({ type: 'ring', x: F.needle.x, y: F.needle.y + 80, z: F.needle.z, r: 8 });
    g.push({ type: 'poles', x: F.finish.x, z: F.finish.z, width: 44, h: 34, hidden: true });
    return g;
  }

  /* ---------- Shape distance helpers (local frame: right, up, forward) ---------- */
  function frame(p0, fwd) {
    return { o: p0, r: { x: -fwd.z, z: fwd.x }, f: fwd };
  }
  const toLocal = (F0, p) => {
    const vx = p.x - F0.o.x,
      vy = p.y - F0.o.y,
      vz = p.z - F0.o.z;
    return [vx * F0.r.x + vz * F0.r.z, vy, vx * F0.f.x + vz * F0.f.z];
  };
  const sdBox = (x, y, z, hx, hy, hz) => {
    const qx = Math.abs(x) - hx,
      qy = Math.abs(y) - hy,
      qz = Math.abs(z) - hz;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0);
  };
  function basisQuat(THREE, fr) {
    const m = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(fr.r.x, 0, fr.r.z),
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(-fr.f.x, 0, -fr.f.z)
    );
    return new THREE.Quaternion().setFromRotationMatrix(m);
  }

  function build(api) {
    const { THREE, lin, add, addBox, gridH } = api,
      V3 = THREE.Vector3,
      rand = api.rand;

    // Stone arch: a torus mostly above ground, spanning the canyon.
    const arch = (p, R, t, sink, kind) => {
      const fr = frame({ x: p.x, y: p.y - sink, z: p.z }, fwdAt(p.z)),
        q = basisQuat(THREE, fr);
      api.rockMesh(new THREE.TorusGeometry(R, t, 14, 64), t * 0.22, m => {
        m.position.set(fr.o.x, fr.o.y, fr.o.z);
        m.quaternion.copy(q);
      });
      api.addObstacle({
        x: p.x,
        z: p.z,
        r: R + t,
        y0: fr.o.y - R - t,
        y1: fr.o.y + R + t,
        kind,
        fn: P => {
          const [lx, ly, lz] = toLocal(fr, P);
          return Math.hypot(Math.hypot(lx, ly) - R, lz) - t * 0.9;
        }
      });
    };
    // Slab with a round hole (fin, tunnel butte, needle).
    const holed = (p, W, H, T, hy, hr, amp, kind) => {
      const fr = frame(p, fwdAt(p.z)),
        q = basisQuat(THREE, fr);
      const sh = new THREE.Shape();
      sh.moveTo(-W / 2, -30);
      sh.lineTo(W / 2, -30);
      sh.lineTo((W / 2) * 0.85, H);
      sh.lineTo((-W / 2) * 0.85, H);
      sh.lineTo(-W / 2, -30);
      const hole = new THREE.Path();
      hole.absarc(0, hy, hr, 0, Math.PI * 2, true);
      sh.holes.push(hole);
      const geo = new THREE.ExtrudeGeometry(sh, {
        depth: T,
        bevelEnabled: true,
        bevelThickness: 2,
        bevelSize: 2,
        bevelSegments: 1,
        curveSegments: 36,
        steps: Math.max(1, Math.round(T / 20))
      });
      geo.translate(0, 0, -T / 2);
      api.rockMesh(
        geo,
        amp,
        m => {
          m.position.set(p.x, p.y, p.z);
          m.quaternion.copy(q);
        },
        v => Math.hypot(v.x, v.y - hy) < hr + 6
      );
      api.addObstacle({
        x: p.x,
        z: p.z,
        r: Math.hypot(W / 2, T / 2) + 4,
        y0: p.y - 30,
        y1: p.y + H + 3,
        kind,
        fn: P => {
          const [lx, ly, lz] = toLocal(fr, P);
          const hx = (W / 2) * (1 - 0.15 * clamp((ly + 30) / (H + 30), 0, 1)) + 1.5;
          return Math.max(sdBox(lx, ly - (H - 30) / 2, lz, hx, (H + 30) / 2 + 1.5, T / 2 + 1.5), hr - 2.5 - Math.hypot(lx, ly - hy));
        }
      });
    };

    arch(F.arch1, 72, 13, 28, 'stone arch');
    holed(F.fin, 2 * halfW(F.fin.z) + 90, 130, 14, 40, 20, 2.5, 'rock fin');

    // Hoodoos: pillars with cap rocks beside and between the slalom gates.
    const hoodoo = (x, z, h, r0) => {
      const y = gridH(x, z),
        prof = [
          [r0, -4],
          [r0 * 0.92, h * 0.25],
          [r0 * 0.62, h * 0.55],
          [r0 * 0.78, h * 0.72],
          [r0 * 0.5, h * 0.86],
          [r0 * 1.35, h * 0.9],
          [r0 * 1.2, h],
          [0.1, h + 1]
        ];
      const geo = new THREE.LatheGeometry(
        prof.map(([a, b]) => new THREE.Vector2(a, b)),
        10
      );
      api.rockMesh(geo, 1.4, m => m.position.set(x, y, z));
      const rAt = U.linear(prof.map(([a, b]) => [b, a]));
      api.addObstacle({
        x,
        z,
        r: r0 * 1.4,
        y0: y - 4,
        y1: y + h + 1,
        kind: 'hoodoo',
        fn: P => Math.hypot(P.x - x, P.z - z) - rAt(P.y - y) * 0.95
      });
    };
    F.hoodoo.forEach((z, i) => {
      const off = HOODOO_OFF[i];
      hoodoo(cx(z) + off + 15 + 4, z, 55 + rand() * 25, 4.5);
      hoodoo(cx(z) + off - 15 - 4, z, 45 + rand() * 30, 4);
      hoodoo(cx(z + 60) - off * 1.6, z + 60, 70 + rand() * 30, 6);
    });
    for (let i = 0; i < 26; i++) {
      const z = lerp(-1200, -1800, rand()),
        x = cx(z) + (rand() * 2 - 1) * (halfW(z) - 10);
      if (api.nearCourse(x, z, 6)) continue;
      hoodoo(x, z, 30 + rand() * 50, 3 + rand() * 3);
    }

    // Tunnel through a butte that fills the canyon.
    holed(F.tunnel, 2 * halfW(F.tunnel.z) + 160, 300, 120, 32, 20, 4, 'butte');

    // Geysers: updrafts that throw you up toward the floating islands.
    const geysers = [...F.geysers.map(g => ({ ...g, top: 240, lift: 40 })), { ...F.geyser2, top: 200, lift: 40 }];
    for (const g of geysers) {
      const n = 420,
        pos = new Float32Array(n * 3),
        spd = new Float32Array(n);
      for (let k = 0; k < n; k++) {
        pos[k * 3] = g.x + (rand() - 0.5) * 16;
        pos[k * 3 + 1] = g.y + rand() * g.top;
        pos[k * 3 + 2] = g.z + (rand() - 0.5) * 16;
        spd[k] = 18 + rand() * 20;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      add(
        new THREE.Points(
          geo,
          new THREE.PointsMaterial({ map: api.softDot, size: 6, color: 0xf2fbff, transparent: true, opacity: 0.6, depthWrite: false })
        )
      );
      const pool = new THREE.Mesh(new THREE.CircleGeometry(16, 24), new THREE.MeshLambertMaterial({ color: lin(0x5fd4d2) }));
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(g.x, gridH(g.x, g.z) + 0.4, g.z);
      add(pool, false, true);
      g.pos = pos;
      g.spd = spd;
      g.geo = geo;
    }
    api.onUpdate(dt => {
      for (const g of geysers) {
        for (let k = 0; k < g.spd.length; k++) {
          const i = k * 3;
          g.pos[i + 1] += g.spd[k] * dt * (1 - (g.pos[i + 1] - g.y) / (g.top * 1.15));
          const spread = (g.pos[i + 1] - g.y) * 0.05;
          if (g.pos[i + 1] > g.y + g.top || rand() < 0.004) {
            g.pos[i] = g.x + (rand() - 0.5) * 14;
            g.pos[i + 1] = g.y;
            g.pos[i + 2] = g.z + (rand() - 0.5) * 14;
          } else {
            g.pos[i] += (rand() - 0.5) * spread * dt * 6;
            g.pos[i + 2] += (rand() - 0.5) * spread * dt * 6;
          }
        }
        g.geo.attributes.position.needsUpdate = true;
      }
    });
    api.setLift(P => {
      let L = 0;
      for (const g of geysers) {
        const r2 = ((P.x - g.x) ** 2 + (P.z - g.z) ** 2) / (22 * 22);
        if (r2 < 1 && P.y < g.y + g.top) L += g.lift * (1 - r2) * smooth(g.y + g.top, g.y + g.top - 60, P.y);
      }
      return L;
    });

    // Floating islands with trees and waterfalls.
    const falls = [];
    F.islands.forEach((is, i) => {
      const R = 34 + i * 6,
        depth = 70 + i * 10,
        top = is.y,
        bottom = top - depth;
      const cone = new THREE.ConeGeometry(R, depth, 14, 5);
      cone.rotateX(Math.PI);
      cone.translate(0, -depth / 2, 0);
      api.rockMesh(cone, 3, m => m.position.set(is.x, top - 4, is.z));
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.02, R, 5, 18), new THREE.MeshLambertMaterial({ color: lin(0x6f9a3a) }));
      cap.position.set(is.x, top - 1.5, is.z);
      add(cap, true, true);
      for (let k = 0; k < 5; k++) {
        const a = rand() * 6.28,
          rr = rand() * R * 0.6,
          tx = is.x + Math.cos(a) * rr,
          tz = is.z + Math.sin(a) * rr;
        const tr = new THREE.Mesh(new THREE.IcosahedronGeometry(3.4, 0), new THREE.MeshLambertMaterial({ color: lin(0x55702e) }));
        tr.position.set(tx, top + 6, tz);
        add(tr, true);
        api.addObstacle({
          x: tx,
          z: tz,
          r: 4,
          y0: top,
          y1: top + 10,
          kind: 'tree',
          fn: P => Math.hypot(P.x - tx, P.y - top - 6, P.z - tz) - 3.4
        });
      }
      api.addObstacle({
        x: is.x,
        z: is.z,
        r: R + 2,
        y0: bottom - 4,
        y1: top + 1,
        kind: 'floating island',
        fn: P => {
          const hd = Math.hypot(P.x - is.x, P.z - is.z);
          if (P.y > top) return Math.hypot(Math.max(0, hd - R), P.y - top);
          if (P.y < bottom) return Math.hypot(hd, bottom - P.y);
          return hd - ((R * (P.y - bottom)) / (top - bottom)) * 0.95;
        }
      });
      const fx = is.x + R * 0.9,
        n = 380,
        pos = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) {
        pos[k * 3] = fx + (rand() - 0.5) * 3;
        pos[k * 3 + 1] = lerp(is.y - 300, top, rand());
        pos[k * 3 + 2] = is.z + (rand() - 0.5) * 3;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      add(
        new THREE.Points(
          g,
          new THREE.PointsMaterial({ map: api.softDot, size: 4, color: 0xe8fbff, transparent: true, opacity: 0.55, depthWrite: false })
        )
      );
      falls.push({ x: fx, z: is.z, top, ground: gridH(fx, is.z), pos, g });
    });
    api.onUpdate(dt => {
      for (const f of falls) {
        for (let k = 0; k < f.pos.length / 3; k++) {
          const i = k * 3;
          f.pos[i + 1] -= (12 + (f.top - f.pos[i + 1]) * 0.15) * dt;
          if (f.pos[i + 1] < f.ground) {
            f.pos[i + 1] = f.top;
            f.pos[i] = f.x + (rand() - 0.5) * 3;
          }
        }
        f.g.attributes.position.needsUpdate = true;
      }
    });

    // Spinning stone wheel: fly through the gaps between the spokes.
    (() => {
      const p = F.wheel,
        fr = frame(p, fwdAt(p.z)),
        q = basisQuat(THREE, fr),
        R = 27,
        t = 4.5,
        HUB = 10;
      api.rockMesh(new THREE.TorusGeometry(R, t, 12, 60), 0.8, m => {
        m.position.set(p.x, p.y, p.z);
        m.quaternion.copy(q);
      });
      for (const sd of [-1, 1]) {
        const lx = sd * (R + 2),
          x = p.x + fr.r.x * lx,
          z = p.z + fr.r.z * lx,
          gy = gridH(x, z),
          h = p.y - gy;
        api.rockMesh(new THREE.CylinderGeometry(3, 5, h, 8, 3), 0.8, m => m.position.set(x, gy + h / 2, z));
        addBox(x, z, 3.5, 3.5, gy - 2, p.y, 0, 'wheel stand');
      }
      const spokes = new THREE.Group();
      spokes.position.set(p.x, p.y, p.z);
      spokes.quaternion.copy(q);
      const sm = new THREE.MeshLambertMaterial({ color: lin(0xc98a55) });
      for (let k = 0; k < 3; k++) {
        const s = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, R - HUB, 8), sm);
        s.position.set((Math.cos(k * 2.094) * (R + HUB)) / 2, (Math.sin(k * 2.094) * (R + HUB)) / 2, 0);
        s.rotation.z = k * 2.094 - Math.PI / 2;
        s.castShadow = true;
        spokes.add(s);
      }
      const hub = new THREE.Mesh(new THREE.TorusGeometry(HUB, 1.4, 8, 24), sm);
      spokes.add(hub);
      add(spokes);
      let ang = 0;
      api.onUpdate(dt => {
        ang += dt * 0.55;
        spokes.rotation.set(0, 0, 0);
        spokes.quaternion.copy(q);
        spokes.rotateZ(ang);
      });
      api.addObstacle({
        x: p.x,
        z: p.z,
        r: R + t,
        y0: p.y - R - t,
        y1: p.y + R + t,
        kind: 'stone wheel',
        fn: P => {
          const [lx, ly, lz] = toLocal(fr, P),
            yy = ly;
          let d = Math.hypot(Math.hypot(lx, yy) - R, lz) - t * 0.9;
          d = Math.min(d, Math.hypot(Math.hypot(lx, yy) - HUB, lz) - 1.5);
          for (let k = 0; k < 3; k++) {
            const a = ang + k * 2.094,
              dx = Math.cos(a),
              dy = Math.sin(a),
              s = clamp(lx * dx + yy * dy, HUB, R);
            d = Math.min(d, Math.hypot(lx - dx * s, yy - dy * s, lz) - 2.6);
          }
          return d;
        }
      });
    })();

    arch(F.arch2, 86, 15, 36, 'stone arch');
    arch(at(-3530, 0, 0), 46, 9, 4, 'stone arch');

    // Drifting hot-air balloons.
    const stripes = ['#e2231a', '#ffb300', '#1d5fbf', '#2a9d5c', '#7b3fa0'];
    for (let i = 0; i < 6; i++) {
      const tex = api.canvasTex(
        128,
        64,
        (g, w, h) => {
          for (let k = 0; k < 8; k++) {
            g.fillStyle = k % 2 ? '#f6f1e7' : stripes[i % stripes.length];
            g.fillRect((k * w) / 8, 0, w / 8, h);
          }
        },
        true
      );
      const grp = new THREE.Group();
      const env = new THREE.Mesh(new THREE.SphereGeometry(10, 20, 14), new THREE.MeshLambertMaterial({ map: tex }));
      env.scale.y = 1.2;
      env.castShadow = true;
      grp.add(env);
      const basket = new THREE.Mesh(new THREE.BoxGeometry(3, 2.4, 3), new THREE.MeshLambertMaterial({ color: lin(0x7a5232) }));
      basket.position.y = -17;
      grp.add(basket);
      add(grp);
      const b = {
        a: rand() * 6.28,
        r: 40 + rand() * 60,
        y: F.balloons.y + (rand() - 0.5) * 80 + 20,
        z0: F.balloons.z + (rand() - 0.5) * 300,
        sp: 0.04 + rand() * 0.05,
        grp
      };
      b.box = api.addObstacle({
        x: 0,
        z: 0,
        r: 13,
        y0: 0,
        y1: 0,
        kind: 'balloon',
        dynamic: true,
        fn: P => {
          const c = b.grp.position;
          return Math.min(Math.hypot(P.x - c.x, (P.y - c.y) / 1.2, P.z - c.z) - 10, Math.hypot(P.x - c.x, P.y - c.y + 17, P.z - c.z) - 2.2);
        }
      });
      api.onUpdate(dt => {
        b.a += dt * b.sp;
        const x = cx(b.z0) + Math.cos(b.a) * b.r,
          z = b.z0 + Math.sin(b.a) * b.r * 0.6,
          y = b.y + Math.sin(b.a * 3) * 6;
        b.grp.position.set(x, y, z);
        Object.assign(b.box, { x, z, y0: y - 20, y1: y + 13 });
      });
    }

    // Needle's eye: a tall thin spire with a small hole high up.
    holed(F.needle, 40, 170, 16, 80, 16, 1.8, 'needle spire');

    // Stone finish gate.
    (() => {
      const p = F.finish,
        fr = frame(p, fwdAt(p.z));
      for (const sd of [-1, 1]) {
        const x = p.x + fr.r.x * 26 * sd,
          z = p.z + fr.r.z * 26 * sd,
          gy = gridH(x, z);
        api.rockMesh(new THREE.BoxGeometry(9, 46, 9, 2, 6, 2), 0.8, m => m.position.set(x, gy + 21, z));
        addBox(x, z, 4.8, 4.8, gy - 2, gy + 44, 0, 'finish stone');
      }
      const rot = Math.atan2(-fr.r.z, fr.r.x),
        gy = gridH(p.x, p.z);
      api.rockMesh(new THREE.BoxGeometry(66, 8, 10, 8, 1, 1), 0.8, m => {
        m.position.set(p.x, gy + 46, p.z);
        m.rotation.y = rot;
      });
      addBox(p.x, p.z, 33.5, 5.2, gy + 41.5, gy + 50.5, rot, 'finish stone');
    })();

    // River water ribbon.
    (() => {
      const pos = [],
        idx = [];
      for (let z = 300, i = 0; z > -5200; z -= 8, i++) {
        const c = cx(z),
          y = floorY(z) - 3.6,
          f = fwdAt(z),
          w = 11;
        pos.push(c - f.z * w, y, z + f.x * w, c + f.z * w, y, z - f.x * w);
        if (i) {
          const a = (i - 1) * 2;
          idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      add(
        new THREE.Mesh(
          g,
          new THREE.MeshPhongMaterial({
            color: lin(0x2fb3b0),
            shininess: 80,
            specular: 0x9fe8ff,
            transparent: true,
            opacity: 0.88,
            side: THREE.DoubleSide
          })
        ),
        false,
        true
      );
    })();

    // Orbs in the tricky spots, boost rings on the straights.
    const orb = (x, y, z, v) => api.addPickup({ type: 'orb', pos: new V3(x, y, z), value: v || 150 });
    orb(F.arch1.x, F.arch1.y + 8, F.arch1.z, 200);
    orb(F.fin.x, F.fin.y + 40, F.fin.z + 6, 250);
    F.hoodoo.forEach((z, i) => orb(cx(z + 60) + HOODOO_OFF[i] * 0.5, floorY(z) + 6, z + 60));
    for (const dz of [-30, 0, 30]) orb(F.tunnel.x, F.tunnel.y + 30, F.tunnel.z + dz, 250);
    F.islands.forEach(is => orb(is.x, is.y - 85, is.z, 300));
    orb(F.wheel.x, F.wheel.y + 14, F.wheel.z, 300);
    orb(F.needle.x, F.needle.y + 80, F.needle.z + 4, 500);
    for (let z = -400; z > -4500; z -= 230) orb(cx(z) + (rand() - 0.5) * 50, floorY(z) + 4, z);
    for (let i = 0; i < 10; i++) {
      const z = lerp(-200, -4400, rand());
      orb(cx(z) + (rand() < 0.5 ? -1 : 1) * (halfW(z) + 20), floorY(z) + 262, z, 120);
    }
    const boost = z => {
      const f = fwdAt(z);
      api.addPickup({ type: 'boost', pos: new V3(cx(z), floorY(z) + 14, z), dir: new V3(f.x, 0, f.z), r: 8 });
    };
    [-860, -1900, -2300, -3380, -3680, -4420].forEach(boost);

    for (let i = 0; i < 10; i++) api.cloud(lerp(-8000, 8000, rand()), 2300 + rand() * 900, lerp(2000, -12000, rand()), 1200, 6, 0.55);
  }

  SW.worlds.mystery = {
    key: 'mystery',
    name: 'Mystery Park',
    sub: 'red-rock canyon',
    tag: 'MYSTERY PARK',
    blurb:
      'Jump off the butte into a canyon of stone arches, holes, hoodoos, a tunnel, geysers, floating islands, a spinning wheel and drifting balloons.',
    seed: 31,
    near: { x0: -900, x1: 900, z0: -5200, z1: 400, gx: 180, gz: 560 },
    far: { x0: -14000, x1: 14000, z0: -16000, z1: 9000, gx: 300, gz: 300 },
    maxH: 3200,
    sun: [0.5, 0.33, 0.6],
    sunColor: 0xffd7a8,
    sunInt: 3.1,
    hemi: [0xd7c6ff, 0x9a6a48, 1.0],
    haze: 0xe6c7a6,
    fog: 0.00007,
    exposure: 0.55,
    sky: { turbidity: 6, rayleigh: 2.0, mie: 0.006, g: 0.85 },
    shadowTint: [0.52, 0.44, 0.62],
    snowyTrees: false,
    treeStyle: 'round',
    treeCount: 3500,
    farTrees: 2000,
    start: { x: LAUNCH.x, z: 10, dx: 0, dz: -1 },
    timeBase: 230,
    height,
    color,
    treeDensity,
    gates,
    build
  };
})();
