/* The pilot's glory: your glider's shadow on a cloud, and round it the rings of coloured light that pilots see there.

   What it looks like and where the numbers come from: docs/CLOUDS.md, "The pilot's glory". In short: water drops send a little sunlight straight
   back the way it came, brightest in rings round the point opposite the sun, which is where your own shadow lies. So the rings are the same
   size to the eye however far the cloud is, blue inside and red outside, while the shadow in the middle shrinks and blurs with distance.

   How it works. Nothing is drawn by this file. It keeps a few numbers up to date every frame (frame()), and the shaders that draw clouds ask two
   questions with them (GLSL):
     swGloShade(p)          how much of the sun the glider takes away from a place p on a cloud, 0..1
     swGloRings(col, p, k)  the colour col of the cloud at p with the rings laid over it; k: how much of its light comes straight from the sun,
                            0..1 (there are no rings in the shade)
   The rings go round the shadow of the pilot's head (uGloEye), in the helmet cam and in the chase cam alike. In life the middle is the shadow
   of whoever looks: in the helmet cam that is the same point; a chase cam would see them round its own shadow, 12 m behind the glider's.
   The clouds that ask: render/ultra/clouds.js (Ultra), clouds-max.js (Max), render/cloud-puffs.js (the clouds near you on High, and the small ones
   on every level) and the distant look in world/engine-world.js (phones, Low, and High farther off).
   While you are under every cloud uGloEye.w is 0 and the shaders skip all of it.

   To change: LOOK below. DROPS makes the rings larger or smaller, BRIGHT and COLOUR stronger or fainter.
   Uses: util/util.js, THREE (three.js r128, loaded from index.html); in flight also world/engine-world.js, world/cloud-detail.js,
     app/run-state.js (state), render/glider-model.js (glider, rig, SPAN, helmetEyeLocal).
   Used by: render/gfx.js (frame(), once a frame before drawing), and the files that draw clouds, named above.
*/
(function () {
  'use strict';
  const { clamp, smooth } = SW.util;

  /* ---------- Numbers to tune ---------- */
  const LOOK = {
    DROPS: 5, // thousandths of a mm: the radius of the cloud's drops. The first red ring is 24 / DROPS degrees from the middle (4.8 here); 5 to 12 is real
    BRIGHT: 0.4, // how much brighter the rings are than the cloud (natural logs). As in life: about 0.2
    COLOUR: 3.4, // how strong their colours are. As in life: about 0.2
    PUFFS: 2.4, // on the puffs near you on High: how much of the rings a puff shows, times how sunlit it is
    FLAT: 0.9, // on the flat white clouds of phones, Low and the distance: how much of the rings they show
    SHADE: 0.94, // how much of the sun the glider takes away (a little comes through the sail)
    NEAR: [25, 90] // m from the pilot: no rings nearer than the first, all of them from the second on (so that no mist beside you turns rainbow)
  };
  const SUN = 0.00465, // rad: half the sun's width. A shadow's edge is 1 m wide 110 m on, so far down the glider's is only a smudge
    WING = { nose: -2.5, sweep: 2.9, tail: 0.95 }; // m along the glider (+ = back): the sail's front edge in the middle, how far back it runs to the tip, its back edge

  /* ---------- The colours of the rings ----------
     Made by tools/make-glory-table.mjs for drops of TABLE.drops, nearly all of one size: how much light comes back at 0 to TABLE.angle degrees from
     the middle, more or less than the cloud's even white. Each pair of digits is a number from TABLE.low (00) to TABLE.high (ff). */
  const TABLE = { drops: 6, angle: 14, low: -0.1, high: 0.8 };
  const RINGS = // red, green, blue for 96 angles
    'b1a0a4ae9d9faa97979f8b87927d75836e6574615b6657595b536054556e525d81556a965c7ba7688db2769eb387acaa' +
    '97b598a5b67fb0b063b7a347b8902fb58123ac69179e50148b3a187528215e1b2e47143a32134421174a151f4b0e2948' +
    '0d3341113c3819432f2346262e472039441c423f1b49381c4b331d4c2c214925244421273c1d29331c2a2a1c2a221e28' +
    '1c202617232414252214272016281f19291f1c281f2127202525212823222a20232b1f232c1d232b1c222a1b22281b21' +
    '251b1f221b1f201b1e1e1c1e1d1c1e1c1c1e1c1c1e1d1d1f1d1d1f1e1d1f1f1d1f201d1e211d1e211d1d211d1d211d1c' +
    '201c1c1f1c1c1e1c1c1d1c1c1c1c1c1c1c1c1b1c1c1b1c1c1b1c1c1b1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c1c';
  function ringTexture() {
    const n = RINGS.length / 6,
      data = new Uint8Array(n * 4).fill(255);
    for (let i = 0; i < n * 3; i++) data[Math.floor(i / 3) * 4 + (i % 3)] = parseInt(RINGS.substr(i * 2, 2), 16);
    const t = new THREE.DataTexture(data, n, 1, THREE.RGBAFormat);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    t.swShared = true; // (kept when a world is thrown away)
    return t;
  }

  /* ---------- What the shaders read ---------- */
  const U = {
    tGloRings: { value: ringTexture() },
    uGloEye: { value: new THREE.Vector4(0, 0, 0, 0) }, // the pilot's eye (m), and how much of the glory shows: 0 none .. 1 all of it
    uGloSun: { value: new THREE.Vector3(0, 1, 0) }, // toward the sun
    uGloAt: { value: new THREE.Vector3() }, // the glider (its hang point, m)
    // How far across the wing, and how far back along it, a sunbeam passes that ends at p: dot(p - uGloAt, these), m
    uGloX: { value: new THREE.Vector3(1, 0, 0) },
    uGloZ: { value: new THREE.Vector3(0, 0, 1) },
    uGloWing: { value: new THREE.Vector3(5, 1, 1) } // half span (m), how much larger than drawn the sail is, how much wider the sun's blur lies on the tilted wing
  };
  const f = v => v.toFixed(4);
  const GLSL = `
uniform sampler2D tGloRings; uniform vec4 uGloEye; uniform vec3 uGloSun; uniform vec3 uGloAt; uniform vec3 uGloX; uniform vec3 uGloZ; uniform vec3 uGloWing;
float swGloShade(vec3 p) {
  if (uGloEye.w <= 0.0) return 0.0;
  vec3 v = p - uGloAt; float down = -dot(v, uGloSun); // m from the glider along the sun's rays
  if (down < 2.0) return 0.0;
  float x = abs(dot(v, uGloX)), z = dot(v, uGloZ), half_ = uGloWing.x, soft = max(down * ${f(SUN)}, 0.1) * uGloWing.z;
  if (x > half_ + soft) return 0.0;
  // The share of the sun's disc that the sail covers: a step at each edge, as wide as the sun's blur, one taken from the other. So far down, where the
  // blur is wider than the wing, it comes out faint by itself.
  float out_ = min(x / half_, 1.0), front = uGloWing.y * (${f(WING.nose)} + ${f(WING.sweep)} * out_), back = uGloWing.y * ${f(WING.tail)};
  float along = smoothstep(-soft, soft, z - front) - smoothstep(-soft, soft, z - back);
  float across = smoothstep(-soft, soft, x + half_) - smoothstep(-soft, soft, x - half_);
  return ${f(LOOK.SHADE)} * uGloEye.w * max(along, 0.0) * across;
}
vec3 swGloRings(vec3 col, vec3 p, float lit) {
  if (uGloEye.w <= 0.0) return col;
  vec3 v = p - uGloEye.xyz; float down = -dot(v, uGloSun);
  if (down <= 0.0) return col;
  float angle = length(v + uGloSun * down) / down; // from the point opposite the sun (its tangent, which is the angle in rad so close to it)
  float place = angle * ${f(((180 / Math.PI) * (LOOK.DROPS / TABLE.drops)) / TABLE.angle)}; // 0..1 along the table
  if (place >= 1.0) return col;
  vec3 ring = texture2D(tGloRings, vec2(place, 0.5)).rgb * ${f(TABLE.high - TABLE.low)} + ${f(TABLE.low)};
  float much = uGloEye.w * lit * smoothstep(${f(LOOK.NEAR[0])}, ${f(LOOK.NEAR[1])}, down), most = max(ring.r, max(ring.g, ring.b));
  // Colour is laid on by taking the other colours away: a cloud is close to the brightest white there is, and more light would only go white.
  return col * exp(much * (${f(LOOK.BRIGHT)} * dot(ring, vec3(0.2126, 0.7152, 0.0722)) - ${f(LOOK.COLOUR)} * (most - ring)));
}
`;

  /* ---------- Each frame ---------- */
  const eye = new THREE.Vector3(),
    right = new THREE.Vector3(),
    up = new THREE.Vector3(),
    back = new THREE.Vector3(),
    SHOWN = ['flying', 'finished', 'launch', 'ready', 'replay', 'paused']; // the states in which your own glider is in the air or about to be
  let sun = 0, // 0..1: how much of the sun reaches you, eased
    clear = 1, // where that is going
    looked = -1, // s: when the sky was last searched for a cloud before the sun; under 0: not since the last break
    last = 0;

  /* Is there a cloud between the glider and the sun? Only a pilot under the big clouds can be in the shade of one. 1 = sun, 0 = shade. */
  function inSun() {
    const E = SW.engine,
      base = E.world.cloudBase,
      s = E.SUN_DIR,
      far = (base + 60 - glider.position.y) / Math.max(s.y, 0.15); // m along the ray to the clouds
    if (!base || far <= 0) return 1;
    const x = glider.position.x + s.x * far,
      z = glider.position.z + s.z * far;
    let shade = 0;
    for (const set of E.puffSets) {
      const o = set.mat.opacity;
      if (o < 0.05 || !set.grp.visible) continue;
      const e = set.grp.matrixWorld.elements;
      for (let i = 0; i < set.at.length; i += 4) {
        const dx = e[0] * set.at[i] + e[8] * set.at[i + 2] + e[12] - x,
          dz = e[2] * set.at[i] + e[10] * set.at[i + 2] + e[14] - z,
          r = set.at[i + 3] * 0.8 * Math.hypot(e[0], e[2]);
        shade = Math.max(shade, o * smooth(r, r * 0.6, Math.hypot(dx, dz)));
      }
    }
    return 1 - shade;
  }
  // Is there any cloud lower than the glider: the big ones, or on a flight with low cloud (world/cloud-detail.js) those.
  function cloudBelow(y) {
    const w = SW.engine.world,
      D = SW.cloudDetail,
      low = w.lowCloud && D && (D.pick.low === 'auto' ? D.low : D.pick.low) !== 'none';
    return !!w.cloudBase && (low || y > w.cloudBase - 250); // (torn cloud hangs that far under the base)
  }

  function frame() {
    const E = SW.engine,
      now = performance.now() / 1000,
      dt = clamp(now - last, 0, 0.5),
      on = !!E.world && SHOWN.includes(state) && cloudBelow(glider.position.y);
    last = now;
    if (!on) {
      U.uGloEye.value.w = 0;
      looked = -1;
      return;
    }
    if (looked < 0) sun = clear = inSun();
    else sun += clamp(clear - sun, -dt * 1.5, dt * 1.5); // (in or out of a shadow in two thirds of a second)
    if (looked < 0 || now - looked > 0.25) {
      looked = now;
      clear = inSun();
    }
    const s = E.SUN_DIR;
    glider.updateMatrixWorld();
    helmetEyeLocal(eye).applyMatrix4(glider.matrixWorld);
    U.uGloEye.value.set(eye.x, eye.y, eye.z, sun);
    U.uGloSun.value.copy(s);
    U.uGloAt.value.setFromMatrixPosition(glider.matrixWorld);
    /* The wing as a flat plate. From p on a cloud a sunbeam runs back up and meets that plate; the plate's right and back axes tell where. The part of
       each axis that leans with the beam is taken off, so that one dot product does it. */
    glider.matrixWorld.extractBasis(right, up, back);
    let tilt = s.dot(up);
    if (Math.abs(tilt) < 0.2) tilt = tilt < 0 ? -0.2 : 0.2; // (edge on to the sun: a thin shadow, not an endless one)
    U.uGloX.value.copy(right).addScaledVector(up, -s.dot(right) / tilt);
    U.uGloZ.value.copy(back).addScaledVector(up, -s.dot(back) / tilt);
    U.uGloWing.value.set(SPAN, rig.scale.z, 1 / Math.max(Math.abs(tilt), 0.35));
  }

  SW.glory = { U, GLSL, LOOK, TABLE, frame };
})();
