/* Ground Horny: cross-country tasks. Fly from launch through each turnpoint cylinder in order,
   then into goal. Thermals are the only way to stay up. Score = distance along the task, plus a
   goal bonus that grows the faster you get there.
   Uses: world/birds.js, world/canopy.js, world/worlds/milk-run.js, world/grass.js, util/util.js, world/cloud-base.js, modes/comp.js,
     THREE (three.js r128, loaded from index.html).
   Used by: 14 other files (most of the game).
*/
(function () {
  'use strict';
  SW.worldHooks = SW.worldHooks || [];
  // (The Arcade worlds' short xc tasks went with them to arcade/. Lookout and Henson's bring their own: world.xcTasks.)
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

  // A world can bring its own tasks: world.xcTasks maps a mode key to a task (Lookout: 'xc' sport class, 'xco' open class),
  // or world.xcTask is a single task for 'xc'. X.task / points / legs / total follow the current mode.
  X.tasks = {};
  X.has = k => !!X.tasks[k];
  // Draw only task k's turnpoints and goal (the others' 3D markers are hidden).
  X.showOnly = k => {
    for (const [key, b] of Object.entries(X.tasks)) b.group.visible = k === key;
  };
  X.select = m => {
    const b = X.tasks[m] || X.tasks.xc;
    if (!b) return;
    X.key = X.tasks[m] ? m : 'xc';
    X.task = b.task;
    X.points = b.points;
    X.legs = b.legs;
    X.total = b.total;
  };
  SW.worldHooks.push((api, world) => {
    const set = world.xcTasks || (world.xcTask ? { xc: world.xcTask } : {});
    X.tasks = {};
    X.task = null;
    X.points = [];
    X.legs = [];
    X.total = 0;
    const { THREE, lin } = api;
    for (const [key, t] of Object.entries(set)) {
      if (!t) continue; // (a task that is not there on this load: the milk run needs the joined site)
      const base = t.base || SW.cloudBase(world.key);
      const group = new THREE.Group();
      api.add(group);
      const pts = [...t.tps, t.goal],
        b = { task: t, points: [], legs: [], total: 0, group };
      let prev = { x: world.start.x, z: world.start.z };
      pts.forEach((p, i) => {
        const leg = Math.hypot(p.x - prev.x, p.z - prev.z);
        b.legs.push(leg);
        b.total += leg;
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
            const txt = isGoal ? p.name : `${i + 1} · ${p.name}`;
            let fs = 40;
            do {
              c.font = `bold ${fs}px "Barlow Condensed", Arial Narrow, sans-serif`;
              fs -= 2;
            } while (fs > 18 && c.measureText && c.measureText(txt).width > w - 12); // long names shrink to fit
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.fillText(txt, w / 2, hh / 2 + 2);
          },
          true
        );
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: label, fog: false, depthTest: false }));
        sp.scale.set(p.r * 0.9, p.r * 0.225, 1);
        sp.position.set(p.x, Math.min(base - 100, g + 600), p.z);
        sp.renderOrder = 5;
        group.add(sp);
        b.points.push({ ...p, g, mat, ringMat, isGoal });
      });
      X.tasks[key] = b;
    }
    X.select('xc');
    api.onMode(m => {
      // (comp: today's open task, src/modes/comp.js)
      const k = SW.comps[m] ? SW.comps[m].taskKey() : m;
      if (SW.comps[m] || SW.SPORT.includes(m) || SW.OPEN.includes(m) || SW.MILK.includes(m)) X.select(k);
      X.showOnly(k);
    });
  });

  /* Menu preview (picking a site must not rebuild the world). The task list of a world that is not built yet: just the task data, no 3D.
     X.unpreview() puts the built world's own tasks back when the menu returns to the world that is loaded. */
  X.preview = world => {
    if (!X.real) X.real = { tasks: X.tasks, task: X.task, points: X.points, legs: X.legs, total: X.total, key: X.key };
    const set = world.xcTasks || (world.xcTask ? { xc: world.xcTask } : {}),
      tasks = {};
    for (const key of Object.keys(set)) {
      const t =
        key === 'milk'
          ? {
              short: 'Milk run',
              menu: 'to ' + (world.key === 'hensons' ? 'Lookout' : 'Henson\u2019s Gap'),
              name: 'Milk run',
              sub: '',
              tps: [],
              goal: world.start
            }
          : set[key];
      if (!t) continue;
      let total = 0,
        prev = { x: world.start.x, z: world.start.z };
      for (const p of [...t.tps, t.goal]) {
        total += Math.hypot(p.x - prev.x, p.z - prev.z);
        prev = p;
      }
      tasks[key] = { task: t, points: [], legs: [], total, group: { visible: false } };
    }
    X.tasks = tasks;
    X.task = null;
    X.points = [];
    X.legs = [];
    X.total = 0;
    X.select('xc');
  };
  /* One task of a site that is not loaded, as data only (turnpoints, legs, total; no 3D): what the other pilots need to work a day out
     without flying it (src/modes/rivals.js quickDay), for a 14-day competition's Henson's Gap days when you miss days or are out at Lookout.
     X.unpreview() puts the loaded site's tasks back. */
  X.useData = (world, key) => {
    if (!X.real) X.real = { tasks: X.tasks, task: X.task, points: X.points, legs: X.legs, total: X.total, key: X.key };
    const t = (world.xcTasks || {})[key];
    if (!t) return false;
    const pts = [...t.tps, t.goal];
    let prev = { x: world.start.x, z: world.start.z };
    X.task = t;
    X.key = key;
    X.legs = [];
    X.total = 0;
    X.points = pts.map((p, i) => {
      const leg = Math.hypot(p.x - prev.x, p.z - prev.z);
      X.legs.push(leg);
      X.total += leg;
      prev = p;
      return { ...p, g: 0, isGoal: i === pts.length - 1, mat: { opacity: 0.1 }, ringMat: { opacity: 0.9 } };
    });
    return true;
  };
  X.unpreview = () => {
    if (X.real) {
      Object.assign(X, X.real);
      X.real = null;
    }
  };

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
