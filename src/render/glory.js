/* The pilot's glory: your glider's shadow on a cloud, and round it the rings of coloured light that pilots see there.

   What it looks like and where the numbers come from: docs/CLOUDS.md, "The pilot's glory". In short: water drops send a little sunlight straight
   back the way it came, brightest in rings round the point opposite the sun, which is where your own shadow lies. So the rings are the same
   size to the eye however far the cloud is, blue inside and red outside. The shadow in the middle shrinks and blurs with distance; here it does so
   less than in life, so that it can always be seen.

   When you see it: only within about 1,500 ft of the cloud (LOOK.RANGE), only in sunlight, and only while your shadow lies on the cloud, so that
   the glider's shadow is always in the middle of the rings.

   How it works. Nothing is drawn by this file. It keeps a few numbers up to date every frame (frame()): where the glider, the pilot's eye and the
   sun are, how far down the sunbeam the cloud begins (toCloud()), and how much of the glory shows. The shaders that draw clouds hand each point of
   a cloud to one function (GLSL):
     swGlory(col, p, lit, dark)  the colour col of the cloud at the place p with the rings and the glider's shadow laid over it; lit: how much of its light
                           comes straight from the sun, 0..1 (there are no rings in the shade); dark: how dark the shadow is (LOOK.SHADOW)
     swGloFlat(p, cam)     for clouds drawn as flat pictures: p moved along the view from cam to where the cloud begins, so that the pictures that
                           lie one behind the other all show the shadow in the same place
   The rings go round the shadow of the pilot's head (uGloEye), in the helmet cam and in the chase cam alike. In life the middle is the shadow
   of whoever looks: in the helmet cam that is the same point; a chase cam would see them round its own shadow, 12 m behind the glider's.
   The clouds that ask: render/ultra/clouds.js (Ultra), clouds-max.js (Max), render/cloud-puffs.js (the clouds near you on High, and the small ones
   on every level) and the distant look in world/engine-world.js (phones, Low, and High farther off).
   While no glory shows uGloEye.w is 0 and the shaders skip all of it.

   To change: LOOK below. DROPS makes the rings larger or smaller, BRIGHT and COLOUR stronger or fainter, RANGE sets from how far they show.
   On the morning fog of a Full day the glory shows too: render/fog-glory.js.
   Uses: util/util.js, sim/day.js, THREE (three.js r128, loaded from index.html); in flight also world/engine-world.js, world/cloud-detail.js,
     render/fog-glory.js, app/run-state.js (state), render/glider-model.js (glider, rig, SPAN, ownEye).
   Used by: render/gfx.js (frame(), once a frame before drawing), render/fog-glory.js, and the files that draw clouds, named above.
*/
(function () {
  'use strict';
  const { clamp, smooth } = SW.util;

  /* ---------- Numbers to tune ---------- */
  const LOOK = {
    DROPS: 10, // thousandths of a mm: the radius of the cloud's drops. The first red ring is 24 / DROPS degrees from the middle (2.4 here); 5 to 12 is real
    BRIGHT: 0.4, // how much brighter the rings are than the cloud (natural logs). As in life: about 0.2
    COLOUR: 3.4, // how strong their colours are. As in life: about 0.2
    PUFFS: 2.4, // on the puffs near you on High: how much of the rings a puff shows, times how sunlit it is
    FLAT: 0.9, // on the flat white clouds of phones, Low and the distance: how much of the rings they show
    NEAR: [25, 90], // m from the pilot: no rings nearer than the first, all of them from the second on (so that no mist beside you turns rainbow)
    RANGE: [340, 460], // m from the glider to the cloud: all of the glory up to the first (1,100 ft), none from the second on (1,500 ft)
    SHADOW: { flat: 0.65, bright: 0.9 }, // how dark the glider's shadow is, 0 none .. 1 black; bright: in the bright picture of Ultra and Max, which washes it out
    BLUR: 0.4, // how soft the shadow's edges are. As in life: 1, but then it is only a smudge from 1,000 ft up
    WIDE: 3.2 // degrees: the shadow never looks narrower than this. In life it is down to 1.2 at 1,500 ft, a speck on a phone
  };
  const SUN = 0.00465, // rad: half the sun's width. A shadow's edge is 1 m wide 110 m on
    NOSE = -2.5; // m along the glider (+ = back), in its rig: the sail's front edge in the middle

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
    // half span (m); how much larger than drawn the sail is; how soft the shadow's edges are (m on the wing); m along the sunbeam to the cloud
    uGloWing: { value: new THREE.Vector4(5, 1, 1, 100) },
    // how far back the front edge runs to the tip; the back edge in the middle, and how far back that runs to the tip (m in its rig)
    uGloEdge: { value: new THREE.Vector3(2.9, 0.95, 0) }
  };
  const f = v => v.toFixed(4);
  // How wide the rings are: the tangent of the angle from the middle, x this, is the place along the table, 0..1
  const WIDTH = ((180 / Math.PI) * (LOOK.DROPS / TABLE.drops)) / TABLE.angle;
  const GLSL = `
uniform sampler2D tGloRings; uniform vec4 uGloEye; uniform vec3 uGloSun; uniform vec3 uGloAt; uniform vec3 uGloX; uniform vec3 uGloZ; uniform vec4 uGloWing; uniform vec3 uGloEdge;
float swGloShade(vec3 p) { // how much of the sun the sail covers, seen from p: 0..1
  vec3 v = p - uGloAt; if (dot(v, uGloSun) > -2.0) return 0.0;
  float x = abs(dot(v, uGloX)), z = dot(v, uGloZ), half_ = uGloWing.x, soft = uGloWing.z;
  if (x > half_ + soft) return 0.0;
  // A step at each edge, as wide as the sun's blur, one taken from the other.
  float out_ = min(x / half_, 1.0), front = uGloWing.y * (${f(NOSE)} + uGloEdge.x * out_), back = uGloWing.y * (uGloEdge.y + uGloEdge.z * out_);
  float along = smoothstep(-soft, soft, z - front) - smoothstep(-soft, soft, z - back);
  return max(along, 0.0) * (smoothstep(-soft, soft, x + half_) - smoothstep(-soft, soft, x - half_));
}
// The light of the rings at a place along the table: more or less than the cloud's even white
vec3 swGloRing(float place) { return texture2D(tGloRings, vec2(place, 0.5)).rgb * ${f(TABLE.high - TABLE.low)} + ${f(TABLE.low)}; }
vec3 swGloFlat(vec3 p, vec3 cam) {
  float from = dot(uGloAt - cam, uGloSun), to = dot(uGloAt - p, uGloSun); // m down the sunbeam from the glider, of the camera and of p
  if (abs(to - uGloWing.w) > 300.0) return p; // (another cloud)
  return cam + (p - cam) * (uGloWing.w - from) / max(to - from, 1.0);
}
vec3 swGlory(vec3 col, vec3 p, float lit, float dark) {
  if (uGloEye.w <= 0.0) return col;
  vec3 v = p - uGloEye.xyz; float down = -dot(v, uGloSun);
  if (down <= 0.0) return col;
  float angle = length(v + uGloSun * down) / down; // from the point opposite the sun (its tangent, which is the angle in rad so close to it)
  float place = angle * ${f(WIDTH)};
  if (place >= 1.0) return col;
  float much = uGloEye.w * smoothstep(${f(LOOK.NEAR[0])}, ${f(LOOK.NEAR[1])}, down) * smoothstep(300.0, 150.0, down - uGloWing.w); // (none on a cloud far below this one)
  vec3 ring = swGloRing(place);
  float most = max(ring.r, max(ring.g, ring.b));
  // Colour is laid on by taking the other colours away: a cloud is close to the brightest white there is, and more light would only go white.
  col *= exp(much * lit * (${f(LOOK.BRIGHT)} * dot(ring, vec3(0.2126, 0.7152, 0.0722)) - ${f(LOOK.COLOUR)} * (most - ring)));
  return col * (1.0 - dark * uGloEye.w * swGloShade(p));
}
`;

  /* ---------- Each frame ---------- */
  const eye = new THREE.Vector3(),
    right = new THREE.Vector3(),
    up = new THREE.Vector3(),
    back = new THREE.Vector3(),
    SHOWN = ['flying', 'finished', 'launch', 'ready', 'replay', 'paused']; // the states in which your own glider is in the air or about to be
  let shown = 0, // 0..1: how much of the glory shows, eased
    onFog = false, // is it on the morning fog (render/fog-glory.js), not on a cloud?
    goal = 0, // where that is going
    far = 100, // m along the sunbeam from the glider to the cloud, eased
    first = 100, // where that is going
    looked = -1, // s: when the sky was last searched for clouds; under 0: not since the last break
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
  /* The clouds near the sunbeam, as simple bodies: [x, y, z, radius, height]. With a height it is a dome of that height on the level y (how Ultra and
     Max build a cloud from its puffs), without one a ball round y. */
  const bodies = [];
  function gather() {
    const E = SW.engine,
      G = SW.ultra && SW.ultra.on && SW.ultra.clouds,
      small = SW.cloudDetail && SW.cloudDetail.layer(),
      g = glider.position,
      add = (x, y, z, r, tall = 0) => {
        if (Math.abs(x - g.x) < r + LOOK.RANGE[1] && Math.abs(z - g.z) < r + LOOK.RANGE[1]) bodies.push([x, y, z, r, tall]);
      };
    bodies.length = 0;
    if (G) {
      // (the billows cut away about a quarter of a puff)
      const domes = ({ at, tall, n }, base) => {
        for (let i = 0; i < n; i++)
          if (at.array[i * 4 + 3] > 0.35)
            add(
              at.array[i * 4],
              base,
              at.array[i * 4 + 1],
              0.85 * at.array[i * 4 + 2],
              0.75 * tall.array[i] * (0.35 + 0.65 * at.array[i * 4 + 3])
            );
      };
      domes(G.puffs, E.world.cloudBase);
      if (SW.ultra.max && G.low.at) domes(G.low, G.low.base);
    } else {
      for (const { mat, grp, at } of E.puffSets) {
        if (mat.opacity < 0.35 || !grp.visible) continue;
        grp.updateWorldMatrix(true, false);
        const e = grp.matrixWorld.elements,
          k = Math.hypot(e[0], e[2]);
        for (let i = 0; i < at.length; i += 4)
          add(
            e[0] * at[i] + e[8] * at[i + 2] + e[12],
            at[i + 1] * e[5] + e[13],
            e[2] * at[i] + e[10] * at[i + 2] + e[14],
            0.5 * k * at[i + 3]
          );
      }
    }
    // The small puffs: tiny low clouds, and on High the big ones close up
    if (small) {
      const { puffs, SIZE } = small;
      for (let i = 0; i < small.count() * SIZE; i += SIZE)
        if (puffs[i + 7] === 0 && puffs[i + 8] > 0.5)
          add(puffs[i], puffs[i + 1], puffs[i + 2], 0.33 * Math.min(puffs[i + 3], puffs[i + 4]));
    }
  }
  /* How far down the sunbeam past the glider the first cloud begins, m: Infinity when there is none as near as RANGE. That is where the glider's
     shadow lies. */
  function toCloud() {
    gather();
    const g = glider.position,
      s = SW.engine.SUN_DIR;
    for (let m = 0; m < LOOK.RANGE[1]; m += 10) {
      const x = g.x - s.x * m,
        y = g.y - s.y * m,
        z = g.z - s.z * m;
      for (const [cx, cy, cz, r, tall] of bodies) {
        const out = ((x - cx) ** 2 + (z - cz) ** 2) / (r * r),
          up = (y - cy) / (tall || r);
        if (out < 1 && (!tall || up > 0) && out + up * up < 1) return m;
      }
    }
    return Infinity;
  }

  function frame() {
    const E = SW.engine,
      now = performance.now() / 1000,
      dt = clamp(now - last, 0, 0.5),
      on = !!E.world && SHOWN.includes(state);
    last = now;
    if (!on) {
      U.uGloEye.value.w = 0;
      if (onFog) SW.fogGlory.draw(0, far, glider.position, E.SUN_DIR);
      looked = -1;
      return;
    }
    const s = E.SUN_DIR,
      fresh = looked < 0;
    if (fresh || now - looked > 0.1) {
      looked = now;
      let m = toCloud();
      goal = m < LOOK.RANGE[1] ? smooth(LOOK.RANGE[1], LOOK.RANGE[0], m) * inSun() : 0;
      if (SW.day.on) {
        // a Full day: no cloud on the way, but perhaps the morning's fog
        const fog = goal > 0 ? null : SW.fogGlory.reach(glider.position, s);
        if (fog && fog.much > 0) {
          goal = fog.much;
          m = fog.m;
        }
        if (goal > 0) onFog = !!fog;
      }
      if (goal > 0) first = Math.max(m, 5);
      if (shown === 0) far = first; // (it begins at the right size)
    }
    shown = fresh ? goal : shown + clamp(goal - shown, -dt * 1.5, dt * 1.5); // (there or gone in two thirds of a second)
    far += (first - far) * (fresh ? 1 : 1 - Math.exp(-dt * 4));
    U.uGloEye.value.w = shown;
    if (SW.day.on || onFog) {
      onFog = onFog && SW.day.on;
      SW.fogGlory.draw(onFog ? shown : 0, far, glider.position, s);
    }
    if (!(shown > 0)) return;
    glider.updateMatrixWorld();
    ownEye(eye).applyMatrix4(glider.matrixWorld);
    U.uGloEye.value.set(eye.x, eye.y, eye.z, shown);
    U.uGloSun.value.copy(s);
    U.uGloAt.value.setFromMatrixPosition(glider.matrixWorld);
    /* The wing as a flat plate. From p on a cloud a sunbeam runs back up and meets that plate; the plate's right and back axes tell where. The part of
       each axis that leans with the beam is taken off, so that one dot product does it. */
    glider.matrixWorld.extractBasis(right, up, back);
    let tilt = s.dot(up);
    if (Math.abs(tilt) < 0.2) {
      // edge on to the sun: a thin shadow, not an endless one. The plate leans toward the sun a little, so its shadow stays in the middle of the rings
      const lean = tilt < 0 ? -0.2 : 0.2;
      up.addScaledVector(s, lean - tilt);
      tilt = lean;
    }
    const larger = Math.max(1, (far * LOOK.WIDE * (Math.PI / 180)) / (2 * SPAN)); // (WIDE)
    U.uGloX.value
      .copy(right)
      .addScaledVector(up, -s.dot(right) / tilt)
      .divideScalar(larger);
    U.uGloZ.value
      .copy(back)
      .addScaledVector(up, -s.dot(back) / tilt)
      .divideScalar(larger);
    const e = SW.wing.edges(GL.key),
      near = e.length - 6; // (just inside the tip, where it is still a wing)
    U.uGloEdge.value.set(e[near] - NOSE, e[1], e[near + 1] - e[1]);
    U.uGloWing.value.set(SPAN, rig.scale.z, Math.max(far * SUN * LOOK.BLUR, 0.1) / larger / Math.max(Math.abs(tilt), 0.35), far);
  }

  SW.glory = { U, GLSL, WIDTH, LOOK, TABLE, frame, toCloud };
})();
