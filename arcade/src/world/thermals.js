/* Ground Horny: thermals for every world. Each thermal has a rising core, a ring of sink
   around it, a cumulus cloud at its top and a pair of birds circling in it, so you can spot it.
   Uses: util/util.js, modes/xc.js, world/scatter.js, world/grass.js, world/engine-world.js,
     THREE (three.js r128, loaded from index.html).
   Used by: modes/xc.js, modes/rivals.js, world/engine-world.js, sim/flight.js, ui/hud.js.
*/
(function () {
  'use strict';
  const U = SW.util,
    { lerp, smooth } = U;
  SW.worldHooks = SW.worldHooks || [];

  // Cloud base (m), how many thermals, the area they cover [x0, x1, z0, z1] and core strength range (m/s).
  const CFG = {
    birg: { base: 3700, n: 52, area: [-5500, 5500, -8000, 1500], w: [5, 8.5] },
    streif: { base: 2500, n: 52, area: [-4500, 5000, -9500, 2500], w: [4.8, 8] },
    mystery: { base: 2700, n: 46, area: [-5000, 5000, -7500, 1000], w: [5.5, 9] }
  };
  const thermals = (SW.thermals = []);
  SW.cloudBase = key => (CFG[key] ? CFG[key].base : 3000);

  // Gentle centering: inside a thermal you drift toward its core, so circling keeps you in the lift.
  SW.thermalPull = (p, climb, dt) => {
    for (const t of thermals) {
      const dx = t.x - p.x,
        dz = t.z - p.z,
        d = Math.hypot(dx, dz);
      if (d > t.r * 1.6 || d < 5 || p.y > t.top) continue;
      const k = (4 * smooth(t.r * 1.6, t.r * 0.4, d) * dt) / d;
      p.x += dx * k;
      p.z += dz * k;
      return;
    }
  };
  // Nearest thermal you are not already in (and that still has room above you), within maxD metres.
  SW.nearestThermal = (p, maxD) => {
    let best = null,
      bd = maxD;
    for (const t of thermals) {
      const d = Math.hypot(t.x - p.x, t.z - p.z);
      if (d < t.r || d > bd || t.top < p.y + 100) continue;
      bd = d;
      best = t;
    }
    return best ? { t: best, d: bd } : null;
  };

  SW.worldHooks.push((api, world) => {
    thermals.length = 0;
    const c = CFG[world.key];
    if (!c) return;
    const { THREE, rand } = api;
    const tryAdd = (x, z, force) => {
      const g = api.sampleH(x, z);
      if (g > c.base - 700) return false;
      if (!force && rand() > 0.35 + api.sunVis(x, g, z) * 0.65) return false;
      if (thermals.some(t => Math.hypot(t.x - x, t.z - z) < 520)) return false;
      thermals.push({ x, z, g, r: 130 + rand() * 70, w: lerp(c.w[0], c.w[1], rand()), top: c.base + (rand() - 0.5) * 250 });
      return true;
    };
    // One reliable thermal within reach of every launch.
    const st = world.start;
    for (let k = 0; k < 40; k++) {
      const a = rand() * 6.28,
        d = 500 + rand() * 600;
      if (tryAdd(st.x + st.dx * d + Math.cos(a) * 200, st.z + st.dz * d + Math.sin(a) * 200, true)) break;
    }
    for (let k = 0; k < c.n * 40 && thermals.length < c.n; k++)
      tryAdd(lerp(c.area[0], c.area[1], rand()), lerp(c.area[2], c.area[3], rand()), false);

    // Cumulus at the top of each thermal, birds circling inside.
    const birdGeo = new THREE.BufferGeometry();
    birdGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([0, 0, -0.4, -1.4, 0.25, 0.3, 0, 0, 0.3, 0, 0, -0.4, 1.4, 0.25, 0.3, 0, 0, 0.3], 3)
    );
    birdGeo.computeVertexNormals();
    const birdMat = new THREE.MeshBasicMaterial({ color: 0x2a2622, side: THREE.DoubleSide });
    const birds = [];
    for (const t of thermals) {
      api.cloud(t.x, t.top + 140, t.z, 420 + t.w * 45, 7, 0.88);
      for (let b = 0; b < 2; b++) {
        const m = new THREE.Mesh(birdGeo, birdMat);
        m.scale.setScalar(1.6);
        api.add(m);
        birds.push({
          m,
          t,
          a: rand() * 6.28,
          y: lerp(t.g + 120, t.top - 150, rand()),
          sp: 0.35 + rand() * 0.2,
          rr: t.r * (0.45 + rand() * 0.25)
        });
      }
    }
    api.onUpdate(dt => {
      for (const b of birds) {
        b.a += dt * b.sp;
        b.y = Math.min(b.y + dt * 1.5, b.t.top - 80);
        if (b.y >= b.t.top - 81) b.y = b.t.g + 120;
        b.m.position.set(b.t.x + Math.cos(b.a) * b.rr, b.y, b.t.z + Math.sin(b.a) * b.rr);
        b.m.rotation.set(0, -b.a, 0);
        b.m.rotateZ(0.5);
        b.m.scale.y = 1.6 * (0.6 + 0.4 * Math.abs(Math.sin(b.a * 9)));
      }
    });

    // A column of rising sparkles in every thermal: visible from a few km away.
    const PER = 46,
      n = thermals.length * PER,
      pos = new Float32Array(n * 3),
      spd = new Float32Array(n),
      own = new Uint16Array(n);
    thermals.forEach((t, ti) => {
      for (let k = 0; k < PER; k++) {
        const i = ti * PER + k,
          a = rand() * 6.28,
          rr = Math.sqrt(rand()) * t.r * 0.55;
        pos[i * 3] = t.x + Math.cos(a) * rr;
        pos[i * 3 + 1] = lerp(t.g, t.top, rand());
        pos[i * 3 + 2] = t.z + Math.sin(a) * rr;
        spd[i] = 4 + rand() * 6;
        own[i] = ti;
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const cols = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        map: api.softDot,
        size: 16,
        color: 0xfff3d6,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    cols.frustumCulled = false;
    api.add(cols);
    api.onMode(m => {
      cols.visible = m !== 'race';
    });
    api.onUpdate(dt => {
      for (let i = 0; i < n; i++) {
        const t = thermals[own[i]];
        pos[i * 3 + 1] += spd[i] * dt;
        if (pos[i * 3 + 1] > t.top) pos[i * 3 + 1] = t.g + 5;
      }
      geo.attributes.position.needsUpdate = true;
    });

    api.addLift(p => {
      if (SW.engine.mode === 'race') return 0;
      let L = 0;
      for (const t of thermals) {
        const dx = p.x - t.x,
          dz = p.z - t.z,
          d2 = dx * dx + dz * dz,
          R2 = t.r * t.r;
        if (d2 > 9 * R2 || p.y > t.top + 60) continue;
        const q = Math.sqrt(d2 / R2);
        const core = t.w * Math.exp(-q * q * 0.8),
          sink = -0.6 * Math.exp(-((q - 1.9) ** 2) / 0.3);
        L += (core + sink) * smooth(t.g, t.g + 60, p.y) * smooth(t.top + 60, t.top - 150, p.y);
      }
      return L;
    });
  });
})();
