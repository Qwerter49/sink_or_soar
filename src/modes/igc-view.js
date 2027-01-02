/* Real flights, part 3: two buttons on the bar while the flight of an IGC file plays. PATH draws the way flown so far behind the glider, colored by climb and sink
   as in the analysis. TOP VIEW takes the camera up until it looks straight down, north up; the wheel or two fingers set its height. Only what is seen: the
   flight itself is modes/igc-play.js.

     SW.igcView.fresh(F, pts)  a flight starts: F of igc-file.js, pts the points of its log
     SW.igcView.frame(dt)      after the camera is set (app/main-loop.js), dt s of real time
     SW.igcView.top(on)        up, or back down (also the camera button: toggleCam, render/camera.js). -> is it up?
     SW.igcView.path(on)       the path on or off
     SW.igcView.gone()         the flight is left

   Uses: util/util.js, app/shared.js (store, $), render/camera.js, ui/analysis.js (vzColor), modes/igc-play.js, engine world (E). Style: ui/igc.css. Test: tests/igc.cjs. */
SW.igcView = (() => {
  'use strict';
  const { clamp, smooth } = SW.util,
    V3 = THREE.Vector3;
  const HIGH = [250, 1400, 3500], // m over the glider: the lowest, the first, the highest
    RISE = 1.4, // s up there, and back
    WIDE = [0.12, 0.0022], // half the width of the path: m, and of its distance from the camera
    ARROW = 0.022; // the size of the arrow on the glider in the top view, of the camera's height
  let F = null,
    pts = null,
    line = null, // the mesh of the path
    arrow = null,
    shown = store.get('igcPath') === '1',
    up = false,
    k = 0, // 0 the usual camera .. 1 the top view
    high = HIGH[1],
    drawn = 0; // stretches of the path
  const down = new V3(),
    north = new V3(),
    top = new V3(),
    eyes = new THREE.Quaternion(),
    turn = new THREE.Matrix4();

  /* ---------- The path ---------- */
  // Each point twice, one for either edge; the shader pulls them apart, across the line of sight. Points still to come (aT > uT) lie on the glider.
  const VERT = `#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aWay, aCol; attribute float aT, aSide; uniform vec3 uHead; uniform float uT; varying vec3 vCol; varying float vFar;
void main() { vec3 at = aT > uT ? uHead : position, sight = at - cameraPosition; vFar = length(sight);
  vec3 side = cross(aWay, sight);
  at += side / max(length(side), 0.0001) * aSide * max(${WIDE[0]}, ${WIDE[1]} * vFar);
  vCol = aCol; gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  #include <logdepthbuf_vertex>
}`,
    FRAG = `#include <logdepthbuf_pars_fragment>
varying vec3 vCol; varying float vFar;
void main() {
  #include <logdepthbuf_fragment>
  gl_FragColor = vec4(vCol, 0.9 * smoothstep(3.0, 12.0, vFar));
  #include <encodings_fragment>
}`;
  function build() {
    const n = pts.length,
      at = new Float32Array(n * 6),
      way = new Float32Array(n * 6),
      col = new Float32Array(n * 6),
      t = new Float32Array(n * 2),
      side = new Float32Array(n * 2),
      idx = new Uint32Array((n - 1) * 6),
      c = new THREE.Color();
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)],
        b = pts[Math.min(n - 1, i + 1)];
      vzColor(p.vz, c);
      for (let e = 0; e < 2; e++) {
        const j = 2 * i + e;
        at.set([p.x, p.y, p.z], j * 3);
        way.set([b.x - a.x, b.y - a.y, b.z - a.z], j * 3);
        col.set([c.r, c.g, c.b], j * 3);
        t[j] = p.t;
        side[j] = e ? 1 : -1;
      }
      if (i) idx.set([2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i], (i - 1) * 6);
    });
    const g = new THREE.BufferGeometry();
    for (const [name, a, size] of [
      ['position', at, 3],
      ['aWay', way, 3],
      ['aCol', col, 3],
      ['aT', t, 1],
      ['aSide', side, 1]
    ])
      g.setAttribute(name, new THREE.BufferAttribute(a, size));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    line = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { uHead: { value: new V3() }, uT: { value: 0 } },
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    );
    line.frustumCulled = false;
    line.renderOrder = 4;
    line.name = 'igc-path';
    scene.add(line);
  }
  function drawPath() {
    if (!line) build();
    const t = elapsed;
    line.material.uniforms.uT.value = t;
    line.material.uniforms.uHead.value.copy(glider.position);
    line.material.depthTest = k < 0.5; // (from above nothing hides it, no cloud and no tree)
    let i = Math.min(pts.length - 1, Math.floor((t / F.secs) * pts.length)); // the first point still to come
    while (i > 0 && pts[i - 1].t > t) i--;
    while (i < pts.length - 1 && pts[i].t <= t) i++;
    line.geometry.setDrawRange(0, (drawn = i) * 6);
  }

  /* ---------- The top view ---------- */
  function makeArrow() {
    const s = new THREE.Shape(
      [
        [0, 1.3],
        [0.95, -1],
        [0, -0.45],
        [-0.95, -1]
      ].map(([x, y]) => new THREE.Vector2(x, y))
    );
    arrow = new THREE.Group();
    const part = (color, size, order) => {
      const m = new THREE.Mesh(
        new THREE.ShapeGeometry(s),
        new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, depthTest: false, transparent: true, fog: false, toneMapped: false })
      );
      m.rotation.x = -Math.PI / 2;
      m.scale.setScalar(size);
      m.renderOrder = order;
      m.frustumCulled = false;
      arrow.add(m);
    };
    part(0x1b2026, 1.35, 6);
    part(0xffffff, 1, 7);
    scene.add(arrow);
  }
  function look() {
    const s = smooth(0, 1, k),
      st = E.world.start,
      a = ((E.world.wind && E.world.wind.compass) || 0) * DEG; // the start heading, turned back by its own bearing: north
    north.set(st.dx, 0, st.dz).normalize();
    north.set(north.x * Math.cos(a) + north.z * Math.sin(a), 0, north.z * Math.cos(a) - north.x * Math.sin(a));
    down.set(0, -1, 0);
    eyes.setFromRotationMatrix(turn.lookAt(top.set(0, 0, 0), down, north));
    top.copy(glider.position);
    top.y += high;
    camera.position.lerp(top, s * s); // (slowly off, so that you see where you are going)
    camera.quaternion.slerp(eyes, s);
    setPilotSelfVisible(true);
    scene.fog.density = E.air.fog * (1 - 0.9 * s); // (the map shows clearly from up there)
    if (!arrow) makeArrow();
    arrow.position.copy(glider.position);
    arrow.rotation.y = -Math.atan2(S.heading.x, -S.heading.z);
    arrow.scale.setScalar(Math.max(0.01, ARROW * (camera.position.y - glider.position.y)));
  }
  function frame(dt) {
    if (!F || ['menu', 'loading', 'analysis'].includes(state)) {
      if (line) line.visible = false;
      if (arrow) arrow.visible = false;
      return;
    }
    const was = k;
    k = clamp(k + (up ? dt : -dt) / RISE, 0, 1);
    if (k) look();
    else if (was) scene.fog.density = E.air.fog;
    if (arrow) arrow.visible = k > 0.4;
    if (shown) drawPath();
    if (line) line.visible = shown;
  }

  /* ---------- The buttons ---------- */
  const mark = () => {
    $('igcPath').setAttribute('aria-pressed', shown);
    $('igcTop').setAttribute('aria-pressed', up);
  };
  function path(on) {
    shown = on;
    store.set('igcPath', on ? '1' : '0');
    mark();
  }
  function setTop(on) {
    const was = up;
    if (on && !up && k === 0) high = HIGH[1];
    up = on;
    mark();
    return was;
  }
  const zoom = by => (high = clamp(high * by, HIGH[0], HIGH[2]));
  function gone() {
    for (const o of [line, arrow])
      if (o) {
        scene.remove(o);
        o.traverse(m => m.geometry && (m.geometry.dispose(), m.material.dispose()));
      }
    line = arrow = F = pts = null;
    if (k) scene.fog.density = E.air.fog;
    up = false;
    k = 0;
  }
  function fresh(flight, points) {
    gone();
    F = flight;
    pts = points.slice();
    mark();
  }
  const live = () => F && up && state === 'flying';
  let apart = 0; // px between the two fingers
  addEventListener('wheel', e => live() && zoom(Math.exp(e.deltaY * 0.0012)), { passive: true });
  addEventListener('touchstart', () => (apart = 0), { passive: true });
  addEventListener(
    'touchmove',
    e => {
      if (!live() || e.touches.length !== 2) return;
      const [a, b] = e.touches,
        d = Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY));
      if (apart) zoom(apart / d);
      apart = d;
    },
    { passive: true }
  );
  return { fresh, frame, gone, path, top: setTop, isTop: () => up, hasPath: () => shown, height: () => high, drawn: () => drawn };
})();
