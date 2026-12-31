/* The landing pattern shown where it is flown: arrows on the ground along downwind, base and final, the leg you are on bright and the other two pale,
   with a name over each. The HUD's marker (ui/hud.js) goes to the turn at the end of the leg you are on.
   When: career mode's guided flights at Lookout (sim/school-ferry.js), from before the landing field on, whoever has the bar; and low over the field while a
   task asks for the box pattern (pattern() in ui/career-ui.js).
     SW.approachMarks.leg()      the leg you are on: 0 downwind, 1 base, 2 final, -1: no pattern is shown
     SW.approachMarks.corner()   the end of that leg: { label, x, z }, or null
     SW.approachMarks.LEGS       their names
     SW.approachMarks.frame()    draws it, once a picture
   Places are as in school-ferry.js: u m along the way you land, from the target; v m to the farmhouse's side.
   Uses: sim/school-ferry.js, modes/career.js, ui/career-ui.js, sim/flight-state.js (S), app/run-state.js, world/engine-world.js, render/camera.js, THREE.
   Used by: ui/hud.js, ui/flight-talk.js, app/main-loop.js. Test: tests/flight-talk.cjs. */
'use strict';
SW.approachMarks = (() => {
  const LEGS = ['DOWNWIND', 'BASE', 'FINAL'],
    NEAR = 900, // m from the target: from here on they show while the instructor flies you in
    FIELD = 600, // ...and once you have the bar
    ABREAST = 60, // m: where downwind begins, past the target
    ARROW = { every: 20, wide: 11, long: 7, thick: 4, up: 0.9 }, // m
    ACTIVE = { color: 0xff9a00, opacity: 1 },
    PALE = { color: 0xffffff, opacity: 0.75 };
  let guide = null; // { d: the flight's approach, side, out: m from the final's line, end: m before the target to base, leg }

  function plan() {
    const F = SW.ferry,
      d = F.approach(),
      shown = F.kind() === 'shown' && SW.career.guided(),
      { v } = F.field(S.pos.x, S.pos.z);
    // On the side where you are; the instructor always comes by the farmhouse. Kept even if you overshoot a leg
    const side = F.on() || v >= 0 ? 1 : -1;
    return {
      d,
      side,
      out: SW.career.guided() ? 90 : clamp(Math.abs(v), 55, 90),
      end: shown ? 170 : GL.key === 'alpha' ? 105 : 130,
      leg: 0
    };
  }
  function shows() {
    if (state !== 'flying' || !E.world || !SW.career.on()) return false;
    if (SW.careerUi.pattern()) return true;
    if (!SW.career.guided()) return false;
    const { x, z } = E.world.lz,
      far = Math.hypot(S.pos.x - x, S.pos.z - z);
    return SW.ferry.on() ? SW.ferry.leg() > 0 && far < NEAR : SW.ferry.released() && far < FIELD;
  }
  function leg() {
    if (!shows()) {
      if (state !== 'paused') guide = null;
      return -1;
    }
    const F = SW.ferry;
    if (!guide || guide.d !== F.approach()) guide = plan();
    const g = guide;
    if (F.on()) {
      g.leg = Math.max(0, F.leg() - 2);
      return g.leg;
    }
    const { u, v } = F.field(S.pos.x, S.pos.z);
    // The turn comes about two seconds early. Cut the pattern short if low; still high: hold at the downwind end, until the pilot turns in
    const past = -u >= g.end - 20;
    if (!g.leg && ((past && (S.agl < 60 || turnsIn(g))) || S.agl < 28)) g.leg = 1;
    if (g.leg === 1 && (v * g.side <= 20 || S.agl < 16)) g.leg = 2;
    return g.leg;
  }
  // Does the pilot fly across, toward the final's line?
  function turnsIn({ side }) {
    const { x, z } = S.pos,
      { v } = SW.ferry.field(x, z),
      ahead = SW.ferry.field(x + S.vdir.x, z + S.vdir.z).v;
    return (ahead - v) * side < -0.7;
  }
  // The legs, each [u, v] from and to
  const lines = ({ side, out, end }) => [
    [[ABREAST, out * side], [-end, out * side]],
    [[-end, out * side], [-end, 0]],
    [[-end, 0], [0, 0]]
  ]; // prettier-ignore
  function corner() {
    const at = leg();
    if (at < 0) return null;
    const { x, y } = SW.ferry.spot(...lines(guide)[at][1]);
    return { label: LEGS[at], x, z: y };
  }

  /* ---------- The arrows ---------- */
  // (made the first time they are needed: objects made while the scripts load would shift the random numbers of the tests)
  let drawn = null, // the guide they are drawn for
    meshes = [];
  function strip([from, to]) {
    const a = SW.ferry.spot(...from),
      b = SW.ferry.spot(...to),
      far = a.distanceTo(b),
      way = b.clone().sub(a).normalize(),
      n = Math.max(1, Math.round(far / ARROW.every) - 1),
      { wide, long, thick, up } = ARROW,
      at = [];
    const point = (s, along, across) => {
      const x = a.x + way.x * (s + along) - way.y * across,
        z = a.y + way.y * (s + along) + way.x * across;
      at.push(x, E.groundAt(x, z) + up, z);
    };
    for (let i = 1; i <= n; i++) {
      const s = (far * i) / (n + 1);
      for (const half of [-1, 1]) {
        const w = (half * wide) / 2;
        for (const [along, across] of [[long, 0], [0, w], [-thick, w], [long, 0], [-thick, w], [long - thick, 0]]) point(s, along, across); // prettier-ignore
      }
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    return shape;
  }
  function make() {
    drop();
    drawn = guide;
    meshes = lines(guide).map(line => {
      const mesh = new THREE.Mesh(
        strip(line),
        new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })
      );
      scene.add(mesh);
      return mesh;
    });
  }
  function drop() {
    for (const mesh of meshes) {
      scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    meshes = [];
    drawn = null;
  }

  /* ---------- The names over the two other legs: the HUD's marker names this one ---------- */
  const _at = new V3(),
    tags = LEGS.map(name => {
      const el = document.createElement('span');
      el.textContent = name;
      el.hidden = true;
      $('legTags').append(el);
      return el;
    });
  function tag(el, [a, b]) {
    const { x, y } = SW.ferry.spot((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    _at.set(x, E.groundAt(x, y) + 4, y).project(camera);
    el.hidden = _at.z > 1 || Math.abs(_at.x) > 0.92 || Math.abs(_at.y) > 0.8;
    if (!el.hidden)
      el.style.transform = `translate(${Math.round((_at.x * 0.5 + 0.5) * window.innerWidth)}px,${Math.round((0.5 - _at.y * 0.5) * window.innerHeight)}px)`;
  }
  function frame() {
    const now = leg();
    if (now < 0) {
      if (drawn && state !== 'paused') drop();
      if (!drawn) for (const el of tags) el.hidden = true;
      return;
    }
    if (drawn !== guide) make();
    const legs = lines(guide);
    meshes.forEach(({ material }, i) => {
      const { color, opacity } = i === now ? ACTIVE : PALE;
      material.color.setHex(color).convertSRGBToLinear();
      material.opacity = opacity;
    });
    tags.forEach((el, i) => (i === now ? (el.hidden = true) : tag(el, legs[i])));
  }
  return { LEGS, leg, corner, frame };
})();
