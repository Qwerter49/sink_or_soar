/* Graphics rig: the same views on every build, in a real browser, with the time each picture takes the graphics chip.
   Node's software 3D (look.cjs) shows neither the PC's real picture nor its speed, so this runs inside the open game page.

   Use: serve the repo, open http://localhost:8000/?gfx=full&menu=live, wait for the menu, then in the browser's console:
     await new Promise(r => document.head.append(Object.assign(document.createElement('script'), { src: 'tests/playtest/gfx-rig.js', onload: r })));
     RIG.start();            // hides the menu, picks a fixed sun (day 182, 1 pm) and weather, and builds the site again
     RIG.from({ at: new THREE.Vector3(...), to: ..., fov: 60 }); // the last view's place, with the camera somewhere else
     RIG.view('ridge');      // one of RIG.names. The ones for close by: bar, helmet, face, wing, grass, tree, cliff; for far off: base, down,
                              // beside, valley; low over the farms: farms, final; into the sun: glare
     await RIG.time();       // { frame, gpu, cpu, calls, tris }: ms for a whole picture, of the graphics chip, and of the page's draw calls
     await RIG.all();        // the times of every view
   gpu is null where the browser has no timer (Firefox, Safari).
   Uses: the game's globals (E, S, camera, glider, placeFlying, state). Used by: views.cjs, and people by hand. Not loaded by the game.
*/
'use strict';
window.RIG = (() => {
  let view = null,
    timing = null;
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const ground = (x, z, up) => v(x, E.groundAt(x, z) + up, z);
  // Fly level at this point toward (dx, dz), then stop the clock there.
  function hold(x, y, z, dx, dz) {
    freshRun();
    placeFlying(v(dx, 0, dz).normalize(), x, y, z);
    S.pose = 1;
    state = 'paused';
  }
  const start = () => E.world.start;
  const lz = () => E.world.lz || findLandingSpot();
  // The camera at a place on the glider, metres right, up and ahead of the hang point as the glider is turned.
  const on = (r, u, a) => {
    glider.position.copy(S.pos);
    glider.quaternion.copy(S.q);
    glider.updateMatrixWorld(true);
    return glider.localToWorld(v(r, u, -a));
  };
  // The nearest big cumulus to a place: its middle on the ground and how far it reaches (m).
  function cloudBy(x, z) {
    const list = E.puffSets
      .filter(s => s.grp.visible && s.grp.parent && s.mat.opacity > 0.6 && s.mesh.geometry.boundingSphere.radius < 1500)
      .map(s => {
        const b = s.mesh.geometry.boundingSphere,
          c = b.center.clone().applyMatrix4(s.mesh.matrixWorld);
        return { x: c.x, z: c.z, r: b.radius };
      })
      .filter(c => c.r > 380 && Math.hypot(c.x, c.z) > 60);
    const far = c => Math.hypot(c.x - x, c.z - z);
    return list.sort((p, q) => far(p) - far(q))[0] || { x: x + 900, z, r: 400 };
  }
  const base = () => E.world.cloudBase;
  // Each view places the glider, then returns where the camera is and looks: { at, to, fov }. null: where the game puts it.
  const VIEWS = {
    ramp() {
      freshRun();
      const s = start();
      return { at: v(s.x + 15, S.pos.y + 3.5, s.z + 24), to: v(s.x - 3, S.pos.y - 2, s.z - 8), fov: 60 };
    },
    glider() {
      const s = start();
      hold(s.x + 60, E.gridH(s.x, s.z) + 45, s.z - 90, 1, -0.35);
      return { at: v(S.pos.x - 5.5, S.pos.y + 1.6, S.pos.z + 6), to: v(S.pos.x, S.pos.y - 0.7, S.pos.z), fov: 55 };
    },
    pilot() {
      const s = start();
      hold(s.x + 60, E.gridH(s.x, s.z) + 45, s.z - 90, 1, -0.35);
      return { at: v(S.pos.x + 1.9, S.pos.y - 1.1, S.pos.z + 1.7), to: v(S.pos.x + 0.35, S.pos.y - 1.55, S.pos.z), fov: 55 };
    },
    standing() {
      freshRun();
      const s = start();
      return { at: v(s.x + 2.6, S.pos.y - 0.6, s.z - 3.2), to: v(s.x, S.pos.y - 1.2, s.z), fov: 55 };
    },
    under() {
      const s = start();
      hold(s.x + 60, E.gridH(s.x, s.z) + 45, s.z - 90, 1, -0.35);
      return { at: v(S.pos.x + 4, S.pos.y - 3.2, S.pos.z - 4), to: v(S.pos.x, S.pos.y - 0.6, S.pos.z), fov: 60 };
    },
    ridge() {
      const s = start();
      hold(s.x + 200, E.gridH(s.x, s.z) + 60, s.z - 70, 1, -0.1);
      return { at: v(S.pos.x - 13, S.pos.y + 3, S.pos.z + 1.3), to: v(S.pos.x + 10, S.pos.y, S.pos.z), fov: 65 };
    },
    canopy() {
      const s = start();
      hold(s.x + 260, E.gridH(s.x + 260, s.z - 200) + 32, s.z - 200, 0.8, -0.6);
      return { at: v(S.pos.x - 9.5, S.pos.y + 3, S.pos.z + 7), to: v(S.pos.x + 8, S.pos.y - 2.5, S.pos.z - 6), fov: 65 };
    },
    high() {
      const s = start();
      hold(s.x, 1500, s.z - 900, -0.4, -1);
      return { at: v(S.pos.x + 5, S.pos.y + 3.5, S.pos.z + 12), to: v(S.pos.x - 4, S.pos.y - 1, S.pos.z - 10), fov: 65 };
    },
    sun() {
      const s = start();
      hold(s.x, 1500, s.z - 900, E.SUN_DIR.x, E.SUN_DIR.z);
      const a = Math.atan2(E.SUN_DIR.z, E.SUN_DIR.x);
      return { at: v(S.pos.x - Math.cos(a) * 14, S.pos.y - 3, S.pos.z - Math.sin(a) * 14), to: v(S.pos.x, S.pos.y + 3, S.pos.z), fov: 75 };
    },
    // Into the sun, which is in the picture.
    glare() {
      const s = start(),
        d = E.SUN_DIR,
        a = Math.atan2(d.z, d.x);
      hold(s.x + 200, E.gridH(s.x, s.z) + 60, s.z - 70, d.x, d.z);
      const at = v(S.pos.x - Math.cos(a) * 12, S.pos.y - 2.5, S.pos.z - Math.sin(a) * 12),
        up = Math.asin(d.y) * 0.62;
      return { at, to: v(at.x + Math.cos(a) * 20, at.y + Math.tan(up) * 20, at.z + Math.sin(a) * 20), fov: 75 };
    },
    lz() {
      const q = lz();
      hold(q.x + 60, E.groundAt(q.x + 60, q.z + 90) + 14, q.z + 90, -0.5, -1);
      return { at: v(S.pos.x + 5, S.pos.y + 2, S.pos.z + 11), to: v(S.pos.x - 5, S.pos.y - 2, S.pos.z - 10), fov: 65 };
    },
    // Close by: the hands on the bar, the pilot's own view, the pilot's face, the sail from just under it, the turf from a pilot's height
    // lying on the ground, a tree and the cliff from a few metres.
    bar() {
      const s = start();
      hold(s.x + 60, E.gridH(s.x, s.z) + 45, s.z - 90, 1, -0.35);
      return { at: on(0.05, -1.5, 1.75), to: on(0.42, -1.8, 1.0), fov: 42 };
    },
    helmet() {
      const s = start();
      hold(s.x + 60, E.gridH(s.x, s.z) + 45, s.z - 90, 1, -0.35);
      camMode = 'helmet'; // the game's own helmet cam: it needs a few frames to get there
      return null;
    },
    face() {
      const s = start();
      hold(s.x + 60, E.gridH(s.x, s.z) + 45, s.z - 90, 1, -0.35);
      return { at: on(0.75, -1.35, 2.1), to: on(0, -1.55, 0.5), fov: 45 };
    },
    wing() {
      const s = start();
      hold(s.x + 60, E.gridH(s.x, s.z) + 45, s.z - 90, 1, -0.35);
      return { at: on(1.6, 1.1, 2.2), to: on(-0.6, 0, -0.6), fov: 55 };
    },
    grass() {
      const q = lz();
      hold(q.x + 70, E.groundAt(q.x + 70, q.z + 40) + 4.5, q.z + 40, -0.5, -1);
      return { at: ground(q.x + 150, q.z + 130, 0.45), to: ground(q.x + 140, q.z + 120, 0.1), fov: 60 };
    },
    tree() {
      const s = start(),
        list = E.treeList(),
        t = list.map(k => ({ k, d: Math.hypot(k.x - s.x - 40, k.z - s.z - 40) })).sort((a, b) => a.d - b.d)[0].k;
      hold(s.x + 60, E.gridH(s.x, s.z) + 45, s.z - 90, 1, -0.35);
      // from 8 m off, on the side where the next tree is farthest from the camera
      let best = null;
      for (let i = 0; i < 24; i++) {
        const x = t.x + 8 * Math.cos(i * 0.2618),
          z = t.z + 8 * Math.sin(i * 0.2618),
          room = Math.min(...list.map(k => Math.hypot(k.x - x, k.z - z)).filter(d => d > 0));
        if (!best || room > best.room + 0.01) best = { x, z, room };
      }
      return { at: ground(best.x, best.z, 1.8), to: ground(t.x, t.z, 3.6), fov: 60 };
    },
    cliff() {
      const s = start();
      hold(s.x + 46, S.pos.y - 9, s.z - 40, 1, -0.05);
      return { at: v(s.x + 34, E.gridH(s.x, s.z) - 6, s.z - 46), to: v(s.x + 60, E.gridH(s.x, s.z) - 12, s.z - 8), fov: 60 };
    },
    // Far off, from cloud base: out along the base, down at the country, a cumulus from beside it, and the valley from 1,000 m.
    base() {
      const s = start();
      hold(s.x, base() - 60, s.z - 900, 0.6, -1);
      return { at: on(1.2, 1.4, -8), to: on(0, -0.2, 20), fov: 65 };
    },
    down() {
      const s = start();
      hold(s.x, base() - 60, s.z - 900, 0.6, -1);
      return { at: on(3, 2.5, -7), to: on(-1, -5, 9), fov: 65 };
    },
    beside() {
      const s = start(),
        c = cloudBy(s.x, s.z - 900),
        d = Math.hypot(E.SUN_DIR.x, E.SUN_DIR.z), // (from the sunny side)
        x = c.x + (E.SUN_DIR.x / d) * (c.r + 260),
        z = c.z + (E.SUN_DIR.z / d) * (c.r + 260);
      hold(x, base() + 130, z, E.SUN_DIR.z, -E.SUN_DIR.x);
      return { at: v(x + (x - c.x) * 0.02, base() + 134, z + (z - c.z) * 0.02), to: v(c.x, base() + 190, c.z), fov: 65 };
    },
    // Clouds: one from 1.4 km off with the sun from the side, one against the sun from below, the ceiling from just under it, and inside one.
    cumulus() {
      const s = start(),
        c = cloudBy(s.x, s.z - 900),
        d = Math.hypot(E.SUN_DIR.x, E.SUN_DIR.z),
        x = c.x + (E.SUN_DIR.z / d) * (c.r + 900),
        z = c.z - (E.SUN_DIR.x / d) * (c.r + 900);
      hold(x, base() - 40, z, c.x - x, c.z - z);
      return { at: on(3, 1.5, -9), to: v(c.x, base() + 160, c.z), fov: 55 };
    },
    against() {
      const s = start(),
        c = cloudBy(s.x, s.z - 900),
        up = 1100,
        k = (base() + 420 - up) / E.SUN_DIR.y;
      hold(c.x - E.SUN_DIR.x * k + 120, up, c.z - E.SUN_DIR.z * k + 120, 1, 0.2);
      return { at: v(S.pos.x + 2, up - 4, S.pos.z + 6), to: v(S.pos.x + E.SUN_DIR.x * 9, up + 7, S.pos.z + E.SUN_DIR.z * 9 - 3), fov: 80 };
    },
    // The sun itself, high in the sky, past the wing.
    glare() {
      const s = start();
      hold(s.x + 1500, 1250, s.z - 2300, E.SUN_DIR.x, E.SUN_DIR.z);
      const d = E.SUN_DIR;
      return {
        at: v(S.pos.x - 6, S.pos.y - 7, S.pos.z + 1),
        to: v(S.pos.x - 6 + d.x * 9, S.pos.y - 7 + d.y * 9 - 2.5, S.pos.z + 1 + d.z * 9),
        fov: 75
      };
    },
    ceiling() {
      const s = start(),
        c = cloudBy(s.x, s.z - 900);
      hold(c.x - 350, base() - 90, c.z + 250, 1, -0.6);
      return { at: on(1.5, -1.5, -9), to: on(0, 3.5, 12), fov: 70 };
    },
    inside() {
      const s = start(),
        c = cloudBy(s.x, s.z - 900);
      hold(c.x, base() + 90, c.z, 1, -0.6);
      return { at: on(1.5, 1, -9), to: on(0, 0, 12), fov: 65 };
    },
    valley() {
      const s = start();
      hold(s.x, 1000, s.z - 1200, -0.5, -1);
      return { at: on(1, 1.6, -8), to: on(0, -2.2, 14), fov: 65 };
    },
    // Low over the valley's farms: 260 m up, and 90 m up on the way in to the landing field.
    farms() {
      const s = start(),
        x = s.x - 1500,
        z = s.z - 2300;
      hold(x, E.groundAt(x, z) + 260, z, -1, -0.35);
      return { at: on(2, 1.8, -8), to: on(0, -3.4, 14), fov: 65 };
    },
    final() {
      const q = lz();
      hold(q.x + 700, E.groundAt(q.x + 700, q.z + 160) + 90, q.z + 160, -1, -0.2);
      return { at: on(1.5, 1.7, -8), to: on(0, -1.6, 14), fov: 65 };
    },
    field() {
      const q = lz();
      hold(q.x + 70, E.groundAt(q.x + 70, q.z + 40) + 4.5, q.z + 40, -0.5, -1);
      return { at: ground(S.pos.x + 6, S.pos.z + 9, 1.7), to: v(S.pos.x - 2, S.pos.y - 1.5, S.pos.z - 5), fov: 60 };
    }
  };
  function start0(world = 'lookout') {
    const seeded = SW.util.makeRand(20261224),
      real = Math.random;
    Math.random = () => 0.5; // (the sun: SW.siteAir.rollSun)
    E.loadWorld(world);
    Math.random = seeded; // the same flight every time
    wind.t = 400;
    mode = 'free';
    E.setMode(mode);
    resetRun();
    Math.random = real;
    document.head.append(
      Object.assign(document.createElement('style'), {
        textContent: 'body > *:not(canvas):not(#glare) { display: none !important }'
      })
    );
    if (!RIG.hooked) {
      const draw = SW.gfx.render,
        gl = E.renderer.getContext(),
        ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
      SW.gfx.render = () => {
        if (view) {
          camera.position.copy(view.at);
          camera.up.set(0, 1, 0);
          camera.lookAt(view.to);
          camera.fov = view.fov;
          camera.near = 0.3;
          camera.updateProjectionMatrix();
          skyObj.position.copy(camera.position);
          E.gradSky.position.copy(camera.position);
        }
        const T = timing;
        if (!T || !ext) return draw();
        const q = gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
        const t0 = performance.now();
        draw();
        T.cpu.push(performance.now() - t0);
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        T.q.push(q);
      };
      RIG.hooked = true;
    }
  }
  function look(name) {
    camMode = 'chase';
    // (the same thermals and clouds in every run: a new flight draws them from these two)
    const random = Math.random,
      now = Date.now;
    Math.random = SW.util.makeRand(20261224);
    Date.now = () => 1.7e12;
    wind.t = 400;
    view = VIEWS[name]();
    Math.random = random;
    Date.now = now;
    RIG.now = name;
    settle();
    return name;
  }
  const from = v => {
    view = v;
    settle();
  };
  function settle() {
    for (let i = 0; i < 240; i++) {
      // let the streamed ground and forest round this place finish building
      if (view) camera.position.copy(view.at);
      E.update(0, 0.02);
    }
    if (SW.ultra && SW.ultra.max && SW.ultra.country) {
      camera.updateMatrixWorld(); // (Max: the country is read and painted over some seconds; have it done)
      SW.ultra.country.settle();
    }
  }
  /* Draws the view over and over without waiting for the screen, and waits for the chip after each picture. A browser window in the background
     is held to a few frames a second, and the graphics card then slows itself down to save power, so timing ordinary frames says nothing. */
  async function time(seconds = 1.5) {
    const gl = E.renderer.getContext(),
      px = new Uint8Array(4),
      one = () => {
        const t0 = performance.now();
        SW.gfx.render();
        const cpu = performance.now() - t0;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); // (returns when the picture is done)
        return [cpu, performance.now() - t0];
      };
    const cpu = [],
      all = [],
      q = [];
    for (const [until, keep] of [
      [seconds, false], // the card comes up to speed
      [seconds, true]
    ]) {
      const t0 = performance.now();
      while (performance.now() - t0 < until * 1000) {
        timing = keep ? { q, cpu: [] } : null;
        const [c, a] = one();
        if (keep) {
          cpu.push(c);
          all.push(a);
        }
      }
    }
    timing = null;
    await new Promise(r => setTimeout(r, 200));
    const ms = q.filter(k => gl.getQueryParameter(k, gl.QUERY_RESULT_AVAILABLE)).map(k => gl.getQueryParameter(k, gl.QUERY_RESULT) / 1e6);
    q.forEach(k => gl.deleteQuery(k));
    const mid = a => (a.length ? +a.sort((x, y) => x - y)[a.length >> 1].toFixed(2) : null),
      R = E.renderer.info.render;
    return { frame: mid(all), gpu: mid(ms), cpu: mid(cpu), calls: R.calls, tris: R.triangles };
  }
  async function all(seconds = 1.5) {
    const out = {};
    for (const k of Object.keys(VIEWS)) {
      look(k);
      out[k] = await time(seconds);
    }
    return out;
  }
  return {
    start: start0,
    view: look,
    from,
    time,
    all,
    camera: () => view,
    names: Object.keys(VIEWS),
    views: VIEWS,
    on,
    hold,
    hooked: false
  };
})();
/* Which part of an Ultra picture costs what: the view's GPU ms with everything, then without each part in turn. */
RIG.parts = async (seconds = 0.4) => {
  const L = SW.ultra.forest.look(),
    sun = E.sun,
    hide = m => [() => (m.visible = false), () => (m.visible = true)],
    out = {};
  const tries = {
    all: [() => {}, () => {}],
    shadows: [() => (sun.castShadow = false), () => (sun.castShadow = true)],
    woods: hide(L.woods.leaf),
    trees: hide(L.single.leaf),
    ground: hide(SW.ultra.groundMaterial()),
    sheet: hide(SW.ultra.canopyMaterial()),
    grass: hide(SW.ultra.grassLook().leaf),
    again: [() => {}, () => {}]
  };
  for (const [k, [off, on]] of Object.entries(tries)) {
    off();
    for (let i = 0; i < 5; i++) SW.gfx.render();
    out[k] = (await RIG.time(seconds)).gpu;
    on();
  }
  return out;
};
/* What each full-screen pass of an Ultra picture costs the graphics chip, ms (the middle of n pictures): [name, ms], in the order they are drawn.
   Passes without a name count under their number in the picture. The scene itself is not in it. */
RIG.passes = async (n = 40) => {
  const X = SW.ultra,
    gl = E.renderer.getContext(),
    ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'),
    draw = X.draw,
    px = new Uint8Array(4),
    all = new Map();
  let at = 0;
  X.draw = (mat, target) => {
    const q = gl.createQuery(),
      name = mat.name || 'pass ' + at;
    at++;
    gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
    draw(mat, target);
    gl.endQuery(ext.TIME_ELAPSED_EXT);
    if (!all.has(name)) all.set(name, []);
    all.get(name).push(q);
  };
  const fixed = X.fixed;
  X.fixed = true;
  for (let i = 0; i < n * 2; i++) {
    if (i === n) all.clear(); // (the card comes up to speed)
    at = 0;
    SW.gfx.render();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  }
  X.draw = draw;
  X.fixed = fixed;
  await new Promise(r => setTimeout(r, 300));
  const mid = a => +a.sort((x, y) => x - y)[a.length >> 1].toFixed(3);
  return [...all].map(([k, qs]) => [k, mid(qs.map(q => gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6))]);
};
/* The view with the camera on the move, as in flight, for what a picture that builds up over several frames leaves behind (ghosts, smears):
   side and ahead in m/s, turn in degrees a second, for n frames of 1/60 s. The last frame stays on the screen. */
RIG.fly = (n = 40, { side = 12, ahead = 8, turn = 40 } = {}) => {
  const c = RIG.camera(),
    up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const to = c.to.clone().sub(c.at),
      way = to.clone().setY(0).normalize(),
      right = way.clone().cross(up),
      step = way.multiplyScalar(ahead / 60).addScaledVector(right, side / 60);
    to.applyAxisAngle(up, (-turn * Math.PI) / 180 / 60);
    c.at.add(step);
    c.to.copy(c.at).add(to);
    SW.gfx.render();
  }
};
