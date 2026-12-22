/* Ground Horny: rival pilots for cross-country. Five AI gliders launch with you and fly the same
   task: glide toward the next turnpoint, top up in thermals when they get low, and land in goal.
   Each has a skill level that sets glide speed, sink, how well they climb and how they pick thermals.
   Rivals are drawn as copies of your glider in other sail colours, with a name tag above them.
   Uses: util/util.js, world/engine-world.js, world/thermals.js, modes/xc.js, THREE (three.js r128, loaded from index.html).
   Used by: render/glider-model.js, app/run-state.js, ui/hud.js, ui/menus.js, app/main-loop.js.
*/
(function () {
  'use strict';
  const U = SW.util,
    { clamp, lerp, smooth } = U;
  const G = 9.81,
    DIVE_T = 1.4,
    DIVE_SINK = 8,
    TURN_RATE = 0.55,
    CIRCLE_SPEED = 13,
    LAND_SINK = 2.6,
    MIN_CLEAR = 40;
  const PILOTS = [
    { name: 'MARA', skill: 0.95, delay: 0.55, side: -26 },
    { name: 'JONAS', skill: 0.78, delay: 0.62, side: 26 },
    { name: 'LIA', skill: 0.6, delay: 0.7, side: -52 },
    { name: 'THEO', skill: 0.42, delay: 0.6, side: 52 },
    { name: 'NINA', skill: 0.25, delay: 0.75, side: -78 }
  ];
  const R = (SW.rivals = { list: [], factory: null, events: [] });
  let scene = null,
    shown = false;

  function makeLabel(name) {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 64;
    const g = cv.getContext('2d');
    if (g && g.fillRect) {
      g.fillStyle = 'rgba(12,24,40,.75)';
      g.fillRect(0, 0, 256, 64);
      g.fillStyle = '#fff';
      g.font = 'bold 40px "Barlow Condensed", Arial Narrow, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(name, 128, 34);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.encoding = THREE.sRGBEncoding;
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, sizeAttenuation: false, fog: false })
    );
    sp.scale.set(0.15, 0.0375, 1);
    sp.position.set(0, 2.8, 0);
    sp.renderOrder = 6;
    return sp;
  }

  // game.js calls this once the player's glider exists. factory(index) returns a glider copy.
  R.init = (sc, factory) => {
    scene = sc;
    R.factory = factory;
    R.list = PILOTS.map((p, i) => {
      const mesh = factory(i);
      mesh.visible = false;
      mesh.add(makeLabel(p.name));
      scene.add(mesh);
      const s = p.skill;
      return {
        ...p,
        mesh,
        pos: new THREE.Vector3(),
        yaw: 0,
        bank: 0,
        mode: 'wait',
        th: null,
        phase: 0,
        rad: 0,
        next: 0,
        goalTime: 0,
        vG: 23 + 8 * s,
        sinkG: 1.3 - 0.4 * s,
        eff: 0.75 + 0.35 * s,
        lowAGL: 480 - 230 * s,
        leave: 200 + s * 250,
        course: 0.2 + 0.7 * s
      };
    });
  };

  R.reset = () => {
    for (const r of R.list) {
      r.mode = 'wait';
      r.placed = false;
      r.next = 0;
      r.goalTime = 0;
      r.th = null;
      r.bank = 0;
      r.mesh.visible = false;
    }
    R.events.length = 0;
  };

  // Line up on the launch edge beside the player, then dive off together.
  function place(r) {
    const E = SW.engine,
      st = E.world.start,
      len = Math.hypot(st.dx, st.dz) || 1,
      dx = st.dx / len,
      dz = st.dz / len;
    let x = st.x - dz * r.side,
      z = st.z + dx * r.side;
    const d = U.findEdge(E.groundAt, x, z, dx, dz);
    if (d > 0) {
      x += dx * (d - 1.2);
      z += dz * (d - 1.2);
    }
    r.pos.set(x, E.groundAt(x, z) + 2.7, z);
    r.yaw = Math.atan2(-dx, -dz);
    r.placed = true;
  }
  function launch(r) {
    r.mode = 'glide';
    r.launchT = 4;
    r.diveT = DIVE_T;
  }

  // Best thermal for this pilot: weak pilots take the nearest, strong ones weigh it against the course.
  function pickThermal(r, tp) {
    let best = null,
      bc = Infinity;
    for (const t of SW.thermals) {
      const d = Math.hypot(t.x - r.pos.x, t.z - r.pos.z);
      if (d > 2600 || t.top < r.pos.y + 200) continue;
      const cost = d + r.course * Math.hypot(t.x - tp.x, t.z - tp.z) - r.course * 60 * t.w;
      if (cost < bc) {
        bc = cost;
        best = t;
      }
    }
    return best;
  }

  function steer(r, ax, az, dt) {
    const want = Math.atan2(-(ax - r.pos.x), -(az - r.pos.z));
    let e = want - r.yaw;
    while (e > Math.PI) e -= 2 * Math.PI;
    while (e < -Math.PI) e += 2 * Math.PI;
    const rate = clamp(e * 1.5, -TURN_RATE, TURN_RATE);
    r.yaw += rate * dt;
    r.pos.x -= Math.sin(r.yaw) * r.vG * dt;
    r.pos.z -= Math.cos(r.yaw) * r.vG * dt;
    return rate;
  }

  function step(r, dt, t) {
    const X = SW.xc,
      E = SW.engine,
      base = SW.cloudBase(E.world.key);
    if (r.mode === 'down' || r.mode === 'out' || r.mode === 'wait') return 0;
    const tp = X.points[Math.min(r.next, X.points.length - 1)];
    let rate = 0;
    if (r.mode === 'circle') {
      const th = r.th;
      r.rad = lerp(r.rad, th.r * 0.4, Math.min(1, dt * 0.8));
      const omega = CIRCLE_SPEED / Math.max(30, r.rad);
      r.phase += omega * dt;
      rate = omega;
      r.pos.x = th.x + Math.cos(r.phase) * r.rad;
      r.pos.z = th.z - Math.sin(r.phase) * r.rad;
      r.yaw = r.phase;
      r.pos.y += (th.w * r.eff * smooth(th.top + 40, th.top - 250, r.pos.y) - 1.0) * dt;
      // Before the start everyone tops out the same climb; once racing, each leaves at their own height.
      const ceil = Math.min(X.started ? th.top - r.leave : th.top - 100, base - 120);
      if (!X.started) r.pos.y = Math.min(r.pos.y, ceil);
      else if (r.pos.y >= ceil) r.mode = 'glide';
    } else if (r.mode === 'land') {
      rate = steer(r, tp.x, tp.z, dt);
      r.pos.y -= clamp((r.pos.y - E.groundAt(r.pos.x, r.pos.z)) / 30, LAND_SINK, 8) * dt;
    } else {
      const agl = r.pos.y - E.groundAt(r.pos.x, r.pos.z);
      const wantClimb = X.started ? agl < r.lowAGL && r.pos.y < base - 300 : true;
      if (r.mode === 'glide' && r.launchT <= 0 && wantClimb) {
        const th = pickThermal(r, X.started ? tp : r.pos);
        if (th) {
          r.th = th;
          r.mode = 'go';
        }
      }
      const aim = r.mode === 'go' ? r.th : tp;
      rate = steer(r, aim.x, aim.z, dt);
      r.pos.y -= (r.diveT > 0 ? DIVE_SINK : r.sinkG) * dt;
      r.launchT -= dt;
      r.diveT -= dt;
      if (r.mode === 'go' && Math.hypot(r.th.x - r.pos.x, r.th.z - r.pos.z) < r.th.r * 0.55) {
        r.mode = 'circle';
        r.phase = Math.atan2(-(r.pos.z - r.th.z), r.pos.x - r.th.x);
        r.rad = Math.hypot(r.th.x - r.pos.x, r.th.z - r.pos.z);
      }
    }
    // Terrain: ride up over ridges instead of hitting them; land out if stuck low with no thermal.
    const g = E.groundAt(r.pos.x, r.pos.z);
    if (r.mode === 'land') {
      if (r.pos.y <= g + 1.5) {
        r.pos.y = g + 1.5;
        r.mode = 'down';
      }
    } else if (r.pos.y < g + MIN_CLEAR) {
      r.pos.y = g + MIN_CLEAR;
      if (r.mode === 'glide' && !pickThermal(r, tp) && r.launchT <= 0) {
        r.pos.y = g + 1.5;
        r.mode = 'out';
      }
    }
    // Turnpoints.
    if (X.started && r.next < X.points.length && Math.hypot(r.pos.x - tp.x, r.pos.z - tp.z) < tp.r) {
      if (tp.isGoal) {
        r.goalTime = X.raceTime(t);
        r.mode = 'land';
        r.next = X.points.length;
        R.events.push({ type: 'goal', name: r.name, t });
      } else r.next++;
    }
    return rate;
  }

  function pose(r, rate, dt) {
    const flying = r.mode !== 'down' && r.mode !== 'out';
    const want = flying ? Math.atan((r.vG * rate) / G) : 0;
    r.bank = lerp(r.bank, clamp(want, -0.7, 0.7), Math.min(1, dt * 3));
    r.mesh.position.copy(r.pos);
    r.mesh.rotation.set(r.mode === 'wait' ? 0.17 : r.diveT > 0 ? -0.7 : flying ? 0.05 : 0, r.yaw, r.bank, 'YXZ');
  }

  // active: cross-country run in progress. t: run clock (s).
  R.update = (dt, t, active) => {
    const X = SW.xc;
    shown = !!(active && X.task);
    for (const r of R.list) {
      if (!shown) {
        r.mesh.visible = false;
        continue;
      }
      if (r.mode === 'wait') {
        if (!r.placed) place(r);
        if (t >= r.delay) launch(r);
      }
      r.mesh.visible = true;
      pose(r, step(r, dt, t), dt);
    }
  };

  // Everyone's standing, best first: goal times, then distance flown.
  R.standings = (playerDist, playerGoalTime) => {
    const X = SW.xc;
    const rows = R.list
      .filter(r => r.mode !== 'wait')
      .map(r => ({ name: r.name, goal: r.goalTime || 0, dist: r.goalTime ? X.total : X.progress(r.next, r.pos), out: r.mode === 'out' }));
    rows.push({ name: 'YOU', you: true, goal: playerGoalTime || 0, dist: playerGoalTime ? X.total : playerDist });
    rows.sort((a, b) => (a.goal && b.goal ? a.goal - b.goal : a.goal ? -1 : b.goal ? 1 : b.dist - a.dist));
    return rows;
  };
  R.place = (playerDist, playerGoalTime) => R.standings(playerDist, playerGoalTime).findIndex(r => r.you) + 1;
  R.count = () => R.list.length + 1;
})();
