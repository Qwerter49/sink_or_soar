/* Ground Horny: cross-country tasks. Fly from launch through each turnpoint cylinder in order,
   then into goal. Thermals are the only way to stay up. Score = distance along the task, plus a
   goal bonus that grows the faster you get there.
   Uses: world/thermals.js, world/scatter.js, world/grass.js, util/util.js, THREE (three.js r128, loaded from index.html).
   Used by: modes/rivals.js, world/engine-world.js, render/glider-model.js, app/run-state.js, sim/scoring.js, ui/hud.js, ui/menus.js,
     ui/scoreboard-ui.js, app/main-loop.js.
*/
(function () {
  'use strict';
  SW.worldHooks = SW.worldHooks || [];
  // Short legs (1.2-1.7 km); each turnpoint sits near a thermal so you can climb out at it.
  const TASKS = {
    birg: {
      name: 'Lauterbrunnen zigzag',
      ref: 600,
      tps: [
        { x: -300, z: -1300, r: 300, name: 'BIRG WALL' },
        { x: 1100, z: -2100, r: 300, name: 'GIMMELWALD' },
        { x: 1900, z: -3200, r: 300, name: 'STECHELBERG' },
        { x: 700, z: -3600, r: 300, name: 'MÜRREN' },
        { x: -500, z: -3000, r: 300, name: 'TRÜMMELBACH' }
      ],
      goal: { x: 0, z: -4470, r: 250, name: 'GOAL' }
    },
    streif: {
      name: 'Kitzbühel circuit',
      ref: 600,
      tps: [
        { x: 600, z: -1200, r: 300, name: 'HAHNENKAMM' },
        { x: 1600, z: -2200, r: 300, name: 'PENGELSTEIN' },
        { x: 1000, z: -3400, r: 300, name: 'EHRENBACH' },
        { x: -200, z: -4200, r: 300, name: 'SCHWARZSEE' },
        { x: -1300, z: -3200, r: 300, name: 'GANSLERN' }
      ],
      goal: { x: 150, z: -3330, r: 250, name: 'GOAL' }
    },
    mystery: {
      name: 'Canyon slalom',
      ref: 600,
      tps: [
        { x: -900, z: -1000, r: 300, name: 'RED BUTTE' },
        { x: 300, z: -2000, r: 300, name: 'ARCH GATE' },
        { x: 1600, z: -2800, r: 300, name: 'SKY MESA' },
        { x: 600, z: -3700, r: 300, name: 'HOODOOS' },
        { x: -800, z: -3500, r: 300, name: 'GEYSER FLATS' }
      ],
      goal: { x: 50, z: -4620, r: 220, name: 'GOAL' }
    }
  };
  // Everyone launches together, then has START_T seconds to climb before the race clock starts.
  const X = (SW.xc = {
    task: null,
    points: [],
    next: 0,
    legs: [],
    total: 0,
    reachedGoal: false,
    goalTime: 0,
    START_T: 180,
    started: false
  });

  SW.worldHooks.push((api, world) => {
    const t = TASKS[world.key];
    X.task = t || null;
    X.points = [];
    X.legs = [];
    if (!t) return;
    const { THREE, lin } = api,
      base = SW.cloudBase(world.key);
    const group = new THREE.Group();
    api.add(group);
    const pts = [...t.tps, t.goal];
    let prev = { x: world.start.x, z: world.start.z };
    X.total = 0;
    pts.forEach((p, i) => {
      const leg = Math.hypot(p.x - prev.x, p.z - prev.z);
      X.legs.push(leg);
      X.total += leg;
      prev = p;
      const g = api.sampleH(p.x, p.z),
        h = base - g + 200,
        isGoal = i === pts.length - 1;
      const mat = new THREE.MeshBasicMaterial({
        color: lin(isGoal ? 0x38d27a : 0xffb300),
        transparent: true,
        opacity: 0.1,
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: false
      });
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(p.r, p.r, h, 64, 1, true), mat);
      cyl.position.set(p.x, g - 50 + h / 2, p.z);
      group.add(cyl);
      const ringMat = new THREE.LineBasicMaterial({
        color: lin(isGoal ? 0x38d27a : 0xffb300),
        transparent: true,
        opacity: 0.9,
        fog: false
      });
      const circle = [];
      for (let k = 0; k <= 64; k++) {
        const a = (k / 64) * Math.PI * 2;
        circle.push(new THREE.Vector3(Math.cos(a) * p.r, 0, Math.sin(a) * p.r));
      }
      const ringGeo = new THREE.BufferGeometry().setFromPoints(circle);
      for (const y of [g + 10, base]) {
        const l = new THREE.Line(ringGeo, ringMat);
        l.position.set(p.x, y, p.z);
        group.add(l);
      }
      const label = api.canvasTex(
        256,
        64,
        (c, w, hh) => {
          c.fillStyle = isGoal ? '#1f9d55' : '#e2231a';
          c.fillRect(0, 0, w, hh);
          c.fillStyle = '#fff';
          c.font = 'bold 40px "Barlow Condensed", Arial Narrow, sans-serif';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText(isGoal ? p.name : `${i + 1} · ${p.name}`, w / 2, hh / 2 + 2);
        },
        true
      );
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: label, fog: false, depthTest: false }));
      sp.scale.set(p.r * 0.9, p.r * 0.225, 1);
      sp.position.set(p.x, Math.min(base - 100, g + 600), p.z);
      sp.renderOrder = 5;
      group.add(sp);
      X.points.push({ ...p, g, mat, ringMat, isGoal });
    });
    api.onMode(m => {
      group.visible = m === 'xc';
    });
  });

  X.reset = () => {
    X.next = 0;
    X.reachedGoal = false;
    X.goalTime = 0;
    X.started = false;
    X.points.forEach((p, i) => {
      p.done = false;
      p.mat.opacity = i === 0 ? 0.18 : 0.08;
    });
  };
  // Race time: the clock starts when the climb window ends.
  X.raceTime = t => Math.max(0, t - X.START_T);
  // Returns 'start', 'tp' or 'goal' when that happens this frame. t is time since launch.
  X.update = (pos, t) => {
    if (!X.task || X.reachedGoal) return null;
    if (!X.started) {
      if (t < X.START_T) return null;
      X.started = true;
      return 'start';
    }
    const p = X.points[X.next];
    if (Math.hypot(pos.x - p.x, pos.z - p.z) > p.r) return null;
    p.done = true;
    p.mat.opacity = 0.04;
    if (p.isGoal) {
      X.reachedGoal = true;
      X.goalTime = X.raceTime(t);
      return 'goal';
    }
    X.next++;
    X.points[X.next].mat.opacity = 0.18;
    return 'tp';
  };
  X.target = () => (X.task && !X.reachedGoal ? X.points[X.next] : null);
  // Task distance flown so far (m): finished legs plus progress into the current one.
  X.distance = pos => (!X.started ? 0 : X.reachedGoal ? X.total : X.progress(X.next, pos));
  // Task distance for any pilot heading for turnpoint index `next` (player or rival).
  X.progress = (next, pos) => {
    if (!X.task) return 0;
    if (next >= X.points.length) return X.total;
    let d = 0;
    for (let i = 0; i < next; i++) d += X.legs[i];
    const p = X.points[next],
      toGo = Math.max(0, Math.hypot(pos.x - p.x, pos.z - p.z) - p.r);
    return d + Math.max(0, X.legs[next] - toGo);
  };
  X.score = (pos, t) => {
    const km = X.distance(pos) / 1000;
    return Math.round(km * 100 + (X.reachedGoal ? 5000 + Math.max(0, X.task.ref - X.goalTime) * 5 : 0));
  };
})();
