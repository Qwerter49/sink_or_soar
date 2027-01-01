/* Your first flight off each Swiss launch, in Rio and at Moab, in career mode: the points of the chalk talk there as task points in the air. The next one stands as a
   see-through post with its name (a climb also has a ring at the height to reach), the HUD's pointer leads to it, and one line at the top says
   what to do there. None of it holds the flight. Behind SW_FEATURES.alpsGuide.
     SW.alpsGuide.step()     once a picture (app/main-loop.js)
     SW.alpsGuide.target()   { x, z, r } of the next point, or null (ui/hud.js)
     SW.alpsGuide.now()      the next point, or null (for tests)
   The points and when they are over: modes/career-alps.js, career-rio.js and career-moab.js GUIDE. A point is also over when you reach a later one, and a climb when you have
   sunk LOST m under the launch, so a weak day traps nobody.
   Uses: modes/career.js (guide), app/run-state.js, app/shared.js, sim/flight-state.js, util/util.js, THREE (three.js r128,
     loaded from index.html). Used by: app/main-loop.js, ui/hud.js. Test: tests/alps-guide.cjs. */
'use strict';
SW.alpsGuide = (() => {
  const LOST = 150, // m under launch: the climb is given up
    FIELD = 150, // m: the radius of the ring round the landing field, where the world has none of its own (fieldR)
    TALL = 500, // m: how high a post stands over its ground
    NEXT = 0xffb300,
    DONE = 0x38d27a,
    LIVE = ['ready', 'launch', 'flying'];
  const field = () => (E.world.lzAt ? E.world.lzAt(S.pos.x, S.pos.z) : E.world.lz); // (the nearer one, on a map with two)
  let run = null; // { site, points, at: the next one, marks: a group in the scene for each }
  let line = null; // the line of words at the top

  function label(text, color) {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 64;
    const c = cv.getContext('2d');
    if (c && c.fillRect) {
      c.fillStyle = color;
      c.fillRect(0, 0, 256, 64);
      c.fillStyle = '#fff';
      let fs = 40;
      do {
        c.font = `bold ${fs}px "Barlow Condensed", Arial Narrow, sans-serif`;
        fs -= 2;
      } while (fs > 18 && c.measureText && c.measureText(text).width > 244);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(text, 128, 34);
    }
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), fog: false, depthTest: false }));
    sprite.renderOrder = 5;
    (SW.labels = SW.labels || []).push(sprite.material); // (off in photos and recordings: modes/clips.js)
    return sprite;
  }
  // The post of point p, number n: its foot on the ground, a ring at the height to climb to
  function mark(p, n) {
    const land = p.kind === 'land',
      { x, z } = land ? field() : p,
      r = land ? E.world.fieldR || FIELD : p.r,
      ground = E.groundAt(x, z),
      alt = p.kind === 'climb' ? E.world.launchAlt + p.up : null,
      top = alt === null ? ground + (land ? 120 : TALL) : alt,
      color = SW.util.lin(land ? DONE : NEXT),
      group = new THREE.Group(),
      post = new THREE.Mesh(
        new THREE.CylinderGeometry(r, r, top - ground + 40, 48, 1, true),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.08, side: THREE.FrontSide, depthWrite: false, fog: false })
      ),
      circle = Array.from({ length: 65 }, (_, k) => new V3(Math.cos((k / 32) * Math.PI) * r, 0, Math.sin((k / 32) * Math.PI) * r)),
      ring = new THREE.BufferGeometry().setFromPoints(circle),
      edge = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9, fog: false });
    post.position.set(x, (ground - 40 + top) / 2, z);
    group.add(post);
    for (const y of [ground + 8, top]) {
      const l = new THREE.Line(ring, edge);
      l.position.set(x, y, z);
      group.add(l);
    }
    const name = label(`${n} \u00b7 ${p.name}`, land ? '#1f9d55' : '#e2231a');
    name.scale.set(r * 0.4, r * 0.1, 1);
    name.position.set(x, top + r * 0.1, z);
    group.add(name);
    scene.add(group);
    return group;
  }
  function end() {
    if (!run) return;
    for (const g of run.marks) {
      scene.remove(g);
      g.traverse(o => {
        if (o.isMesh || o.isLine) o.geometry.dispose(); // (three.js shares one geometry between all sprites: that one stays)
        if (!o.material) return;
        if (o.material.map) o.material.map.dispose();
        o.material.dispose();
      });
    }
    run = null;
  }
  function begin() {
    const C = SW.career,
      f = C.on() && C.current(),
      points = f && !f.event && !onTask() && SW.FEAT.alpsGuide && C.guide(E.world.key);
    if (!points) return;
    run = { site: E.world.key, points, at: 0, marks: points.map((p, i) => mark(p, i + 1)), home: field() };
  }

  const near = p => Math.hypot(S.pos.x - p.x, S.pos.z - p.z) < p.r;
  const made = p => (p.kind === 'climb' ? (near(p) && S.pos.y >= E.world.launchAlt + p.up) || S.pos.y < E.world.launchAlt - LOST : near(p));
  function advance() {
    const { points } = run;
    // (a later point reached: the ones before it are behind you; the field: all of them)
    for (let i = points.length - 1; i > run.at; i--) {
      const p = points[i];
      if (p.kind === 'land' ? Math.hypot(S.pos.x - field().x, S.pos.z - field().z) < 4 * FIELD : near(p)) return void (run.at = i);
    }
    if (points[run.at].kind !== 'land' && made(points[run.at])) {
      run.at++;
      beep(660, 0.12, 0.1);
    }
  }

  function words() {
    const p = run.points[run.at];
    const height = p.kind === 'climb' ? ` \u00b7 ${fAlt(E.world.launchAlt + p.up)}` : '';
    return `<b>${run.at + 1} of ${run.points.length} \u00b7 ${p.name}${height}</b><span>${escHtml(p.say)}</span>`;
  }
  let shown = '';
  function draw() {
    const on = !!run && LIVE.includes(state) && !SW.careerUi.open(),
      html = on ? words() : '';
    line = line || $('guideLine');
    line.hidden = !on;
    if (html !== shown) line.innerHTML = shown = html;
    if (run) run.marks.forEach((g, i) => (g.visible = i >= run.at && i <= run.at + 1 && atSetup === false));
  }

  function step() {
    if (run && (!E.world || E.world.key !== run.site || (!LIVE.includes(state) && state !== 'paused'))) end();
    if (!run && LIVE.includes(state) && E.world && SW.career.on() && SW.career.abroad()) begin();
    if (run && state === 'ready') run.at = 0;
    if (run && state === 'flying') advance();
    if (run && E.world.lzAt) follow();
    if (run || shown) draw();
  }

  // On a map with two fields the field's post stands on the nearer one, where the pointer leads (the last point is the field)
  function follow() {
    const to = field(),
      { home, marks } = run;
    marks[marks.length - 1].position.set(to.x - home.x, E.groundAt(to.x, to.z) - E.groundAt(home.x, home.z), to.z - home.z);
  }

  function target() {
    if (!run) return null;
    const p = run.points[run.at];
    return p.kind === 'land' ? { x: field().x, z: field().z, r: 0 } : p;
  }

  return { step, target, now: () => (run ? run.points[run.at] : null) };
})();
