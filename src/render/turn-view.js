/* Fast turns that are easy on the eyes, in the chase camera. In a hard turn the land behind the glider sweeps past at 75 to 190 degrees a second, and
   fastest at the edges of a wide view. Two things against that:

     trail   the camera lets the glider turn ahead of it and comes round after it, so a roll into a turn no longer whips the view. You see the glider a
             little from the inside of the turn. In a turn that goes on the camera has to come round as fast as the glider does: only the start, the end
             and short turns get slower. Gentle turns are as they always were.
     blur    the edges of the view are smeared along the way they move, as a film camera does it. It goes by the angle from the middle of the view
             (EDGE), so a wide view gets more of it, a narrow one hardly any, and the glider and what lies ahead stay sharp.
             Ultra and Max do it in their last pass, which runs anyway (GLSL below; render/ultra/post.js, lens.js): no more pictures, no memory.
             Below them over() copies the finished picture and draws its edges once more, and only while it is needed.
             The player can switch it off: GRAPHICS SETTINGS, "Blur in fast turns" (render/gfx-options.js).

   Camera and picture only: nothing in the flight reads any of it. Not at 5x to 20x and not in wingovers, which have a calm camera of their own.
   Numbers and why: docs/TURN-VIEW.md. To tune it: TRAIL and BLUR.
   Uses: util/util.js, app/shared.js, app/run-state.js, app/main-loop.js (gamePace), sim/flight-state.js, render/gfx-options.js, world/engine-world.js, THREE.
   Used by: render/camera.js (trail), app/main-loop.js (see), render/gfx.js (over), render/ultra/post.js and lens.js. Test: tests/turn-view.cjs. */
(() => {
  'use strict';
  const TRAIL = {
      easy: 55 * DEG, // rad/s of real time: as fast as the glider turns up to here the camera comes along as ever...
      over: 0.25, // ...and of what it turns faster than that, the camera takes this share,
      most: 42 * DEG, // until it is this far behind: from there on it has to keep up
      back: 1.6, // 1/s: how it comes round again after the turn...
      top: 60 * DEG // ...and no faster than this
    },
    BLUR = {
      from: 40 * DEG, // rad/s of real time that the view turns: no blur under this...
      full: 100 * DEG, // ...and all of it from here
      shutter: 0.02, // s: how long the film is open
      most: 0.035, // of the picture's width: the longest smear
      ease: 0.1, // s
      cut: 0.5 // rad from one picture to the next: another view, not a turn
    },
    EDGE = [0.5, 1.25], // where the blur starts and where it is full: how far from the middle, as a tangent (1 = 45 degrees)
    SOFT = 0.15; // s: smooths the glider's own turn against bumps
  const near = a => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;

  /* ---------- The trail ---------- */
  let was = null, // the glider's compass angle at the last picture
    rate = 0, // rad/s of real time that it turns, smoothed
    behind = 0; // rad that the camera is behind
  function rest() {
    was = null;
    rate = behind = 0;
  }
  /* Once a picture, from the chase camera. dt: s of real time. share: how much of it counts now, 0 to 1 (less on final, in a wingover, at 10x).
     Returns how far to turn the chase spot back round the glider, rad. */
  function trail(dt, share) {
    if (!(dt > 0)) return behind * share;
    const v = S.vdir,
      to = Math.hypot(v.x, v.z) > 0.35 ? Math.atan2(v.x, v.z) : null, // (straight up or down there is no heading)
      step = to === null || was === null ? 0 : near(to - was),
      turned = Math.abs(step) < BLUR.cut ? step : 0;
    was = to;
    rate += (turned / dt - rate) * (1 - Math.exp(-dt / SOFT));
    const fast = Math.max(0, Math.abs(rate) - TRAIL.easy) * Math.sign(rate), // what is too fast
      left = behind * fast > 0 ? 1 - (behind / TRAIL.most) ** 2 : 1, // how much further behind it may get
      home = clamp(behind * TRAIL.back, -TRAIL.top, TRAIL.top) * (1 - U.smooth(0, TRAIL.easy / 2, Math.abs(fast)));
    behind = clamp(behind + (fast * (1 - TRAIL.over) * left - home) * dt, -TRAIL.most, TRAIL.most);
    return behind * share;
  }

  /* ---------- The blur ---------- */
  const uTurn = { value: new THREE.Vector4() }, // how the view turns (x, y, z: rad while the film is open, in the camera's own axes) and how much blur there is (w)
    uTurnTan = { value: new THREE.Vector2(1, 1) }, // the tangent of half the view, sideways and up
    uniforms = { uTurn, uTurnTan },
    now = new THREE.Quaternion(),
    last = new THREE.Quaternion(0, 0, 0, 2), // (w = 2: none yet)
    spin = new THREE.Vector3(),
    _s = new THREE.Vector3();
  /* smear(u): how far the picture moves at u while the film is open, as a share of the picture (xy), and how much of an edge this is (z).
     noise: where between two looks a pixel starts, so that a smear shows no steps. */
  const GLSL = `uniform vec4 uTurn; uniform vec2 uTurnTan;
vec3 smear(vec2 u) { vec2 p = (u * 2.0 - 1.0) * uTurnTan; float e = uTurn.w * smoothstep(${EDGE[0].toFixed(2)}, ${EDGE[1].toFixed(2)}, length(p));
  vec3 v = cross(vec3(p, -1.0), uTurn.xyz); vec2 m = (v.xy + p * v.z) * 0.5 / uTurnTan; float l = length(m * vec2(1.0, uTurnTan.y / uTurnTan.x));
  return vec3(m * e * min(1.0, ${BLUR.most.toFixed(3)} / max(l, 1e-5)), e); }
float smearAt(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;
  const flying = () => state === 'flying' && camMode === 'chase' && SW.gfxOptions.get('turnBlur');
  // Once a picture, when the camera has its final place. dt: s of real time since the last one.
  function see(dt) {
    const c = E.camera;
    now.copy(c.quaternion);
    const on = flying() && dt > 0 && last.w !== 2;
    if (on) {
      last.conjugate().multiply(now); // from the last view to this one, in the camera's own axes
      if (last.w < 0) last.set(-last.x, -last.y, -last.z, -last.w);
      const a = 2 * Math.acos(Math.min(1, last.w)),
        s = Math.sin(a / 2);
      if (a < BLUR.cut) _s.set(last.x, last.y, last.z).multiplyScalar(s > 1e-6 ? a / s / dt : 0);
      else _s.set(0, 0, 0);
      spin.lerp(_s, 1 - Math.exp(-dt / BLUR.ease));
    } else spin.set(0, 0, 0);
    last.copy(now);
    // (looking around in level flight is no turn: both the glider and the view have to)
    const w = on ? U.smooth(BLUR.from, BLUR.full, Math.min(spin.length(), Math.abs(rate) * 1.2)) : 0,
      th = Math.tan((c.fov * DEG) / 2);
    uTurn.value.set(spin.x * BLUR.shutter, spin.y * BLUR.shutter, spin.z * BLUR.shutter, w > 0.01 ? w : 0);
    uTurnTan.value.set(th * c.aspect, th);
  }

  /* Below Ultra and Max the picture goes straight to the screen. So: a copy of it, and its edges drawn again from that. The middle, where nothing is
     smeared, is left out of the drawing (a frame of four strips). */
  const LOOKS = SW.PHONE ? 5 : 8;
  let pass = null; // { mesh, flat, copy, w, h }
  function build() {
    const geo = new THREE.BufferGeometry(),
      at = new THREE.BufferAttribute(new Float32Array(8 * 3), 3);
    geo.setAttribute('position', at);
    geo.setIndex([0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]);
    const mesh = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        uniforms: { ...uniforms, t: { value: null } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: `varying vec2 vUv; uniform sampler2D t;
${GLSL}void main() { vec3 m = smear(vUv); if (m.z < 0.01) discard; vec3 c = vec3(0.0); float o = smearAt(gl_FragCoord.xy);
  for (int i = 0; i < ${LOOKS}; i++) c += texture2D(t, vUv + m.xy * ((float(i) + o) / ${LOOKS}.0 - 0.5)).rgb;
  gl_FragColor = vec4(c / ${LOOKS}.0, 1.0); }`,
        depthTest: false,
        depthWrite: false,
        fog: false,
        toneMapped: false
      })
    );
    mesh.frustumCulled = false;
    const flat = new THREE.Scene();
    flat.add(mesh);
    flat.autoUpdate = false;
    pass = { mesh, flat, camera: new THREE.Camera(), copy: null, size: new THREE.Vector2(), at };
  }
  function copyPicture(r) {
    const { x: w, y: h } = r.getDrawingBufferSize(pass.size),
      gl = r.getContext();
    if (!pass.copy || pass.copy.image.width !== w || pass.copy.image.height !== h) {
      if (pass.copy) pass.copy.dispose();
      const alpha = gl.getContextAttributes().alpha; // (a copy has to be of the same kind as the picture)
      pass.copy = new THREE.DataTexture(null, w, h, alpha ? THREE.RGBAFormat : THREE.RGBFormat);
      pass.copy.minFilter = pass.copy.magFilter = THREE.LinearFilter;
      pass.copy.needsUpdate = true;
      pass.mesh.material.uniforms.t.value = pass.copy;
      r.initTexture(pass.copy);
    }
    r.setRenderTarget(null);
    r.state.bindTexture(gl.TEXTURE_2D, r.properties.get(pass.copy).__webglTexture);
    gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, w, h);
    r.state.unbindTexture();
  }
  function over() {
    if (!uTurn.value.w) return;
    if (!pass) build();
    const r = E.renderer,
      auto = r.autoClear,
      shadows = r.shadowMap.autoUpdate,
      tan = uTurnTan.value,
      x = Math.min(1, (EDGE[0] * Math.SQRT1_2) / tan.x), // the corner of the largest square inside the sharp middle
      y = Math.min(1, (EDGE[0] * Math.SQRT1_2) / tan.y);
    copyPicture(r);
    pass.at.array.set([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0, -x, -y, 0, x, -y, 0, x, y, 0, -x, y, 0]);
    pass.at.needsUpdate = true;
    r.autoClear = r.shadowMap.autoUpdate = false;
    r.render(pass.flat, pass.camera);
    r.autoClear = auto;
    r.shadowMap.autoUpdate = shadows;
  }

  SW.turnView = { TRAIL, BLUR, EDGE, GLSL, uniforms, trail, rest, see, over, amount: () => uTurn.value.w, behind: () => behind };
})();
