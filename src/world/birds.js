/* Ground Horny: soaring birds. Lookout has flocks of hawks and vultures that mark the thermals.
   A flock searches spread out in a loose line, each bird weaving on its own. When any of them finds a working thermal
   the whole flock turns for it, gathers and circles up in it together, stacked at different heights and radii, then
   leaves at its own ceiling to search again. Now and then a flock comes down to perch for a few minutes on the trees
   or the open ground, so not every bird is always flying. They use the world's working thermals (world.rivalThermals,
   the same list the cross-country pilots use); (the Arcade worlds' circling pairs live in arcade/.)
   Far away the birds are drawn bigger than life so you can still spot a flock circling. One instanced mesh draws them all.
   Uses: util/util.js, modes/xc.js, world/canopy.js, world/worlds/milk-run.js, world/grass.js, world/engine-world.js, sim/wind.js,
     THREE (three.js r128, loaded from index.html).
   Used by: modes/rivals.js, world/engine-world.js.
*/
(function () {
  'use strict';
  const U = SW.util,
    { clamp, lerp } = U;
  const FLOCKS = 12,
    SPEED = 11,
    SINK = 0.7,
    SEE = 700,
    FAR = 4200,
    MAXV = 16;
  SW.worldHooks = SW.worldHooks || [];
  SW.worldHooks.push((api, world) => {
    if (!world.rivalThermals) return;
    const { THREE } = api,
      cam = api.camera,
      ground = api.sampleH,
      rnd = Math.random;
    const top = (x, z) => {
      const t = world.canopyTop ? world.canopyTop(x, z) : -1e9;
      return Math.max(ground(x, z), t);
    };
    let tl = [],
      tlAt = -1e9;
    const thermals = () => {
      const t = SW.wind ? SW.wind.t : 0;
      if (Math.abs(t - tlAt) > 1) {
        tl = world.rivalThermals(t);
        tlAt = t;
      }
      return tl;
    };
    // A bird: two long wings in a shallow V and a small body; perched birds fold their wings (scaled in).
    const geo = new THREE.BufferGeometry();
    geo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [0, 0, -0.35, 0, 0, 0.45, 0.95, 0.12, 0.05, 0, 0, -0.35, -0.95, 0.12, 0.05, 0, 0, 0.45, 0, 0.02, -0.5, 0.06, 0, 0.5, -0.06, 0, 0.5],
        3
      )
    );
    geo.computeVertexNormals();
    const flocks = [],
      birds = [];
    SW.birdMarks = () => flocks.filter(F => F.mode === 'circle' && F.th); // flocks circling a thermal: a sign the rival pilots can read (src/modes/rivals.js)
    for (let f = 0; f < FLOCKS; f++) {
      const n = 4 + Math.floor(rnd() * 6),
        F = { x: 0, y: 0, z: 0, yaw: rnd() * 6.28, mode: 'search', th: null, look: rnd() * 2, t: 0, birds: [] };
      for (let i = 0; i < n; i++) {
        const b = {
          f: F,
          x: 0,
          y: 0,
          z: 0,
          yaw: 0,
          bank: 0,
          side: (i - (n - 1) / 2) * (60 + 50 * rnd()),
          back: (rnd() - 0.5) * 80,
          dy: (rnd() - 0.5) * 50,
          ph: rnd() * 6.28,
          rad: 20 + 40 * rnd(),
          hy: (rnd() - 0.5) * 140,
          weave: rnd() * 9,
          span: 1.5 + 0.5 * rnd(),
          perch: { x: 0, y: 0, z: 0 }
        };
        F.birds.push(b);
        birds.push(b);
      }
      flocks.push(F);
    }
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0x2a2018, side: THREE.DoubleSide }), birds.length);
    mesh.frustumCulled = false;
    api.add(mesh);
    const m4 = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      e3 = new THREE.Euler(0, 0, 0, 'YXZ'),
      p3 = new THREE.Vector3(),
      s3 = new THREE.Vector3();

    function perch(F, x, z) {
      // come down to rest on the trees or the open ground around (x, z)
      F.mode = 'perch';
      F.t = 90 + rnd() * 240;
      F.x = x;
      F.z = z;
      for (const b of F.birds) {
        const a = rnd() * 6.28,
          d = 8 + rnd() * 45,
          px = x + Math.cos(a) * d,
          pz = z + Math.sin(a) * d;
        b.perch.x = px;
        b.perch.z = pz;
        b.perch.y = top(px, pz) + 0.3;
        b.yaw = rnd() * 6.28;
      }
      F.y = top(x, z);
    }
    function spawn(F, cx, cz, cy, near) {
      const a = rnd() * 6.28,
        d = near ? 300 + rnd() * 2000 : 2200 + rnd() * 1500,
        x = cx + Math.cos(a) * d,
        z = cz + Math.sin(a) * d;
      if (rnd() < 0.3) {
        perch(F, x, z);
        for (const b of F.birds) {
          b.x = b.perch.x;
          b.y = b.perch.y;
          b.z = b.perch.z;
        }
        return;
      }
      F.x = x;
      F.z = z;
      F.y = Math.max(ground(x, z) + 150 + rnd() * 400, cy + (rnd() - 0.5) * 300);
      F.mode = 'search';
      F.th = null;
      F.yaw = rnd() * 6.28;
      for (const b of F.birds) {
        b.x = F.x + b.side;
        b.y = F.y + b.dy;
        b.z = F.z + b.back;
      }
    }
    const st = world.start || { x: 0, z: 0 };
    flocks.forEach(F => spawn(F, st.x, st.z, ground(st.x, st.z) + 150, true));

    api.onUpdate(dt => {
      if (!(dt > 0)) return;
      dt = Math.min(dt, 0.25);
      const cx = cam.position.x,
        cz = cam.position.z,
        cy = cam.position.y;
      for (const F of flocks) {
        if (Math.hypot(F.x - cx, F.z - cz) > FAR) {
          spawn(F, cx, cz, cy, false);
          continue;
        }
        const g = ground(F.x, F.z);
        if (F.mode === 'perch') {
          if ((F.t -= dt) < 0) {
            F.mode = 'search';
            F.y = g + 30;
            F.yaw = rnd() * 6.28;
            F.look = 3;
            F.cool = 240;
          }
          continue;
        }
        if (F.mode === 'circle') {
          F.x = F.th.x;
          F.z = F.th.z;
          F.y += (F.th.w * 0.8 - SINK) * dt;
          if (F.y > F.ceil || (F.t -= dt) < 0) {
            F.mode = 'search';
            F.th = null;
            F.yaw += (rnd() - 0.5) * 2.5;
          }
          continue;
        }
        // searching / heading for a thermal one of them found
        F.look -= dt;
        F.cool = (F.cool || 0) - dt;
        if (F.look <= 0 && F.mode === 'search') {
          F.look = 2 + rnd() * 2;
          if (F.y < g + 220 && F.cool <= 0 && rnd() < 0.15) {
            perch(F, F.x - Math.sin(F.yaw) * 150, F.z - Math.cos(F.yaw) * 150);
            continue;
          } // low and nothing found: settle for a while
          let best = null,
            bd = 1e9;
          for (const th of thermals()) {
            if (th.top < F.y + 150 || th.w < 1.5) continue;
            for (const b of F.birds) {
              const d = Math.hypot(th.x - b.x, th.z - b.z);
              if (d < SEE && d < bd) {
                bd = d;
                best = th;
              }
            }
          }
          if (best) {
            F.th = best;
            F.mode = 'go';
          }
        }
        let want = F.yaw + 0.2 * Math.sin((F.look + F.x * 0.001) * 0.7);
        if (F.mode === 'go') {
          want = Math.atan2(-(F.th.x - F.x), -(F.th.z - F.z));
          if (Math.hypot(F.th.x - F.x, F.th.z - F.z) < F.th.r * 0.6) {
            F.mode = 'circle';
            F.t = 150 + rnd() * 200;
            F.ceil = Math.min(F.th.top - 150, ground(F.th.x, F.th.z) + 300 + rnd() * 600);
          }
        }
        let e = want - F.yaw;
        while (e > Math.PI) e -= 2 * Math.PI;
        while (e < -Math.PI) e += 2 * Math.PI;
        F.yaw += clamp(e * 1.2, -0.45, 0.45) * dt;
        F.x -= Math.sin(F.yaw) * SPEED * dt;
        F.z -= Math.cos(F.yaw) * SPEED * dt;
        F.y -= (F.y > g + 900 ? 2 : SINK) * dt;
        if (F.y < g + 80) F.y += (F.cool > 0 ? 2.5 : 1.5) * dt; // low: a few wingbeats (just off the perch: climbing out)
      }
      let i = 0;
      for (const b of birds) {
        const F = b.f;
        b.weave += dt;
        let tx,
          ty,
          tz,
          fold = 0;
        if (F.mode === 'perch') {
          tx = b.perch.x;
          ty = b.perch.y;
          tz = b.perch.z;
        } else if (F.mode === 'circle') {
          // all in the same thermal, each on its own circle and height
          b.ph += (SPEED / b.rad) * dt;
          tx = F.th.x + Math.cos(b.ph) * b.rad;
          tz = F.th.z + Math.sin(b.ph) * b.rad;
          ty = F.y + b.hy;
        } else {
          // spread in a loose line across the track, each weaving
          const cs = Math.cos(F.yaw),
            sn = Math.sin(F.yaw),
            w = 25 * Math.sin(b.weave * 0.3);
          tx = F.x + cs * (b.side + w) - sn * b.back;
          tz = F.z - sn * (b.side + w) - cs * b.back;
          ty = F.y + b.dy + 10 * Math.sin(b.weave * 0.2);
        }
        const dx = tx - b.x,
          dy = ty - b.y,
          dz = tz - b.z,
          d = Math.hypot(dx, dy, dz),
          step = Math.min(d, MAXV * dt);
        if (F.mode === 'perch' && d < 0.5) fold = 1;
        if (d > 1e-3) {
          b.x += (dx / d) * step;
          b.y += (dy / d) * step;
          b.z += (dz / d) * step;
          if (Math.hypot(dx, dz) > 0.3) {
            const yw = Math.atan2(-dx, -dz);
            let e = yw - b.yaw;
            while (e > Math.PI) e -= 2 * Math.PI;
            while (e < -Math.PI) e += 2 * Math.PI;
            b.yaw += e * Math.min(1, dt * 3);
            b.bank = lerp(b.bank, clamp(-e * 1.5, -0.6, 0.6), dt * 3);
          }
        }
        const gy = top(b.x, b.z) + 0.3;
        if (b.y < gy) b.y = gy;
        const dist = Math.hypot(b.x - cam.position.x, b.y - cam.position.y, b.z - cam.position.z),
          s = b.span * clamp(dist / 140, 1, 5);
        const flap = F.mode !== 'perch' && b.y < ground(b.x, b.z) + 70 ? 1 + 0.7 * Math.sin(b.weave * 14) : 1;
        e3.set(0, b.yaw, fold ? 0 : b.bank);
        q.setFromEuler(e3);
        p3.set(b.x, b.y, b.z);
        s3.set(fold ? s * 0.3 : s, s * (fold ? 1.2 : flap), s);
        m4.compose(p3, q, s3);
        mesh.setMatrixAt(i++, m4);
      }
      mesh.instanceMatrix.needsUpdate = true;
    });
    SW.birds = { flocks, birds };
  });
})();
