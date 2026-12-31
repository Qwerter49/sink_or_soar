/* Max graphics: the rivers and waterfalls of the high mountains (the Jungfrau map, docs/JUNGFRAU-MAX.md).

   Rivers: jungfrau-rivers-data.js has their lines as the ground makes them (tools/jungfrau/rivers.mjs). They become one strip that is never drawn
   itself: country.js reads it like any stream of the world (userData.stream: its width) and paints it into the picture of the ground as water, with
   the look of STREAM below: milky green, white where it falls. The picture's water mirrors the sky.
   Waterfalls: a ribbon for each place of the kind 'falls' (world.places; y: the lip it falls from). From the lip its path follows the wall down, held
   a little off it, to where the ground is gentle. It widens as it falls, and its water runs down in shreds. At its foot hangs spray.
   A picture only: nothing to hit, no change to the air.

   To change: FALL (widths, speed), STREAM (the colours).
   Uses: render/ultra/core.js, textures.js (X.tex.ground), alps.js (X.alps.on), THREE. Used by: render/ultra/country.js (X.alps.STREAM); the rest goes through X.parts,
   and must come before country.js reads the world's streams (index.html's order). */
(function () {
  'use strict';
  const X = SW.ultra,
    E = SW.engine;
  const FALL = {
    step: 6, // m between two points of a path
    most: 700, // m: the longest fall
    off: 2.5, // m the ribbon hangs off the wall
    wide: [7, 26], // m: at the lip, at the foot
    speed: 17, // m/s
    look: 170, // m round a place where its lip is looked for
    end: 0.7 // rise over run: on gentler ground the fall ends
  };
  // As country.js's own STREAM: vR.x m from the middle, vR.y m along, vR.z the width; tint.r: how steep the bed is, 0..1
  X.alps.STREAM = `void main() { float h = vR.z * 0.5, c = cover(abs(vR.x), h), b = cover(abs(vR.x), h + 3.0);
  float n = texture2D(tGround, vec2(vR.x / 26.0, vR.y / 90.0)).a, m = texture2D(tGround, vec2(vR.x / 9.0 + 0.3, vR.y / 21.0)).a;
  vec3 water = mix(vec3(0.075, 0.115, 0.108), vec3(0.12, 0.165, 0.15), n), bank = vec3(0.24, 0.235, 0.215) * (0.75 + 0.5 * m);
  float foam = smoothstep(0.62 - 0.4 * vTint.r, 0.85 - 0.3 * vTint.r, 0.5 * n + 0.5 * m) * smoothstep(0.02, 0.25, vTint.r);
  water = mix(water, vec3(0.5, 0.54, 0.55), foam * 0.8);
  gl_FragColor = vec4(mix(bank, water, c), max(c, b * 0.45)); }`;

  /* ---------- Rivers ---------- */
  // Two points for each place of a line, one on each bank, as the world's own strips have them.
  function rivers(D, made) {
    for (const line of D.lines) {
      const at = [],
        n = line.p.length / 2;
      for (let i = 0; i < n; i++) {
        const a = Math.max(0, i - 1),
          b = Math.min(n - 1, i + 1),
          dx = line.p[b * 2] - line.p[a * 2],
          dz = line.p[b * 2 + 1] - line.p[a * 2 + 1],
          l = Math.hypot(dx, dz) || 1,
          h = line.w / 2;
        for (const s of [-1, 1]) at.push(line.p[i * 2] - (s * dz * h) / l, 0, line.p[i * 2 + 1] + (s * dx * h) / l);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial());
      m.material.color.setRGB(line.steep, 0, 0);
      m.userData.stream = line.w;
      m.visible = false;
      made.add(m);
    }
  }

  /* ---------- Waterfalls ---------- */
  const height = (x, z) => E.sampleH(x, z);
  // Down the wall from (x, z): the points of the path, or null where there is no fall.
  function path(x, z) {
    const out = [];
    let dx = 0,
      dz = 0;
    for (let n = 0; n < 90; n++) {
      const e = 8,
        y = height(x, z),
        gx = (height(x + e, z) - height(x - e, z)) / (2 * e),
        gz = (height(x, z + e) - height(x, z - e)) / (2 * e),
        steep = Math.hypot(gx, gz);
      if (steep < 1e-3) break;
      // (a fall keeps its way: it does not swing about with every bump of the wall)
      const k = out.length ? 0.25 : 1;
      dx += (-gx / steep - dx) * k;
      dz += (-gz / steep - dz) * k;
      const l = Math.hypot(dx, dz) || 1;
      out.push({ x, y, z, dx: dx / l, dz: dz / l });
      if (out.length > 3 && steep < FALL.end) break;
      const go = FALL.step / Math.hypot(1, steep); // (m on the map for `step` m down the face)
      x += (dx / l) * Math.max(go, 1.2);
      z += (dz / l) * Math.max(go, 1.2);
    }
    return out;
  }
  // The fall of a place: of all lips round it at the right height, the one with the longest way down.
  function fallOf(p) {
    let best = null,
      most = 60; // m: less is no waterfall to be seen from the air
    for (let a = -FALL.look; a <= FALL.look; a += 17)
      for (let b = -FALL.look; b <= FALL.look; b += 17) {
        const x = p.x + a,
          z = p.z + b;
        if (Math.abs(height(x, z) - p.y) > 22) continue;
        const way = path(x, z),
          drop = way.length ? way[0].y - way[way.length - 1].y : 0,
          score = Math.min(drop, FALL.most) - 0.25 * Math.hypot(a, b);
        if (score > most) {
          most = score;
          best = way;
        }
      }
    return best && straighten(best);
  }
  // Falling water does not follow every bump of the wall: the way's bends are drawn straight, on the face as it is there
  function straighten(way) {
    for (let k = 0; k < 40; k++)
      for (let i = 1; i < way.length - 1; i++)
        for (const c of ['x', 'z']) way[i][c] += ((way[i - 1][c] + way[i + 1][c]) / 2 - way[i][c]) * 0.5;
    for (const p of way) p.y = height(p.x, p.z);
    return way;
  }
  function ribbon(way) {
    const pos = [],
      nor = [],
      uv = [],
      idx = [],
      n = way.length,
      put = (p, side, w, out, u, v) => {
        pos.push(p.x - p.dz * side * w + p.dx * out, p.y + 1, p.z + p.dx * side * w + p.dz * out);
        nor.push(p.dx * 0.8, 0.6, p.dz * 0.8);
        uv.push(u, v);
      };
    let along = 0;
    way.forEach((p, i) => {
      if (i) along += Math.hypot(p.x - way[i - 1].x, p.y - way[i - 1].y, p.z - way[i - 1].z);
      const k = i / (n - 1),
        w = FALL.wide[0] + (FALL.wide[1] - FALL.wide[0]) * k * k;
      for (const s of [-1, 1]) put(p, s, w / 2, FALL.off + 3 * Math.sin(Math.PI * k), s, along);
      if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('fall', new THREE.Float32BufferAttribute(new Float32Array(n * 2).fill(along), 1));
    g.setIndex(idx);
    return g;
  }
  let water = null;
  // A plain lit material (so sun, shadow, haze and depth are the game's own) whose alpha is the water's shreds
  function material() {
    if (water) return water;
    water = new THREE.MeshLambertMaterial({ color: 0xdfe8ee, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    water.swKeep = true; // (surface.js leaves it as it is)
    water.onBeforeCompile = sh => {
      sh.uniforms.uTime = X.SHARED.uTime;
      sh.uniforms.tShred = { value: X.tex.ground };
      sh.vertexShader =
        'attribute float fall; varying vec3 vFall;\n' +
        sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vFall = vec3(uv, fall);');
      sh.fragmentShader =
        'varying vec3 vFall; uniform sampler2D tShred;\n' +
        (/uniform float uTime;/.test(sh.fragmentShader) ? '' : 'uniform float uTime;\n') +
        sh.fragmentShader.replace(
          '#include <alphatest_fragment>',
          `{ float k = vFall.y / vFall.z, run = vFall.y - mod(uTime, 600.0) * ${FALL.speed.toFixed(1)}, side = abs(vFall.x);
    float big = texture2D(tShred, vec2(vFall.x * 0.07, run / 210.0)).a, small = texture2D(tShred, vec2(vFall.x * 0.23 + 0.4, run / 60.0)).a;
    float body = 1.0 - smoothstep(0.05 + 0.45 * big, 0.5 + 0.5 * small, side); // (its sides fray)
    diffuseColor.a = clamp(body * mix(0.6 + 0.35 * small, 0.2 + 0.7 * (0.5 * big + 0.5 * small), smoothstep(0.0, 0.7, k)), 0.0, 1.0) * smoothstep(0.0, 0.02, k) * smoothstep(1.0, 0.86, k); }
#include <alphatest_fragment>`
        );
    };
    water.customProgramCacheKey = () => 'alps-water';
    return water;
  }

  /* ---------- On and off ---------- */
  let group = null;
  function free() {
    if (!group) return;
    for (const m of group.children) {
      m.geometry.dispose();
      if (m.material !== water) m.material.dispose();
    }
    if (group.parent) group.parent.remove(group);
    group = null;
  }
  function follow() {
    free();
    if (!X.alps.on()) return;
    group = new THREE.Group();
    if (SW.jungfrauRivers) rivers(SW.jungfrauRivers, group);
    for (const p of E.world.places || []) {
      const way = p.kind === 'falls' ? fallOf(p) : null;
      if (!way) continue;
      const m = new THREE.Mesh(ribbon(way), material());
      m.name = p.name;
      group.add(m);
    }
    E.worldGroup.add(group);
  }
  X.parts.push({ set: follow, world: follow });
})();
