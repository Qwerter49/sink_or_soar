/* The sea of the Rio map (docs/RIO.md, "The sea"): one flat sheet at height 0 that reaches past the horizon, over a bed that the ground makes
   (rio-ground.js). Where the bed comes up through it is the shore, so the shoreline is sharp at any distance.
   Its look is worked out for each pixel: ripples from a tiling picture of waves laid on at three sizes, the sky mirrored in them (more the flatter you
   look), the sun's glitter, green and clear over the shallows, and surf. The surf goes by the distance to the shore, a texture of the map's own coast
   grid: bands of swell, rows of breakers that run in over the sand with lace behind them, a thin white line at rocks.
   Golden rule for changes: the sheet is flat for the game (world.surface gives 0), only its light moves.
   To change: COLOURS (linear light), SURF, the three sizes in FRAG.
   make(api, opts): opts.coast, opts.sand: grids { x0, z0, nx, nz, step, unit, off, cells }; opts.sky: [horizon, zenith] as 0xrrggbb.
   Uses: util/util.js, a world build's api (add, onUpdate, SUN_DIR, camera), THREE. Used by: world/worlds/rio.js. */
(function () {
  'use strict';
  const U = SW.util;
  const WHITE = new THREE.Color(1, 1, 1),
    SIZE = 90000, // m: a side of the sheet
    TILE = 256, // texels a side of the picture of waves
    COLOURS = { deep: [0.008, 0.05, 0.085], mid: [0.01, 0.115, 0.14], shoal: [0.06, 0.34, 0.32] };
  // A tiling picture of waves: rg the slope of the water, b how high it stands (for the foam's edges)
  function waves() {
    const px = new Uint8Array(TILE * TILE * 4),
      rand = U.makeRand(77),
      sets = Array.from({ length: 30 }, () => {
        const way = rand() * 6.283,
          n = 2 + 15 * rand() * rand(),
          i = Math.round(n * Math.cos(way)),
          j = Math.round(n * Math.sin(way)),
          k = Math.hypot(i, j) || 1;
        return [i, j, rand() * 6.283, 1 / k];
      }),
      sin = Float32Array.from({ length: 4096 }, (_, i) => Math.sin((i / 4096) * 6.28318531));
    for (let y = 0, o = 0; y < TILE; y++)
      for (let x = 0; x < TILE; x++, o += 4) {
        let sx = 0,
          sy = 0,
          h = 0;
        for (const [i, j, ph, amp] of sets) {
          const at = ((i * x + j * y) / TILE + ph) * 4096,
            c = sin[(at + 1024) & 4095];
          sx += i * amp * c;
          sy += j * amp * c;
          h += amp * sin[at & 4095];
        }
        px[o] = Math.max(0, Math.min(255, 128 + sx * 17));
        px[o + 1] = Math.max(0, Math.min(255, 128 + sy * 17));
        px[o + 2] = Math.max(0, Math.min(255, 128 + h * 42));
        px[o + 3] = 255;
      }
    const t = new THREE.DataTexture(px, TILE, TILE, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  }
  // r: the coast grid's own bytes, g: the sand grid's
  function shore(coast, sand) {
    const px = new Uint8Array(coast.nx * coast.nz * 4);
    for (let i = 0; i < coast.nx * coast.nz; i++) {
      px[i * 4] = coast.cells[i];
      px[i * 4 + 1] = sand.cells[i];
      px[i * 4 + 3] = 255;
    }
    const t = new THREE.DataTexture(px, coast.nx, coast.nz, THREE.RGBAFormat);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  }
  const vec = a => `vec3(${a.map(v => v.toFixed(4)).join(', ')})`;
  const HEAD = `varying vec3 vSea; uniform sampler2D tWaves, tShore; uniform vec4 uShore; uniform vec3 uSun, uGlow, uLow, uHigh, uEye, uHour; uniform float uT;
vec3 seaWave(vec2 p) { return texture2D(tWaves, p).xyz - 0.5; }`;
  const FRAG = `
  vec2 p = vSea.xz; vec3 eye = uEye - vSea; float far = length(eye); eye /= far;
  vec2 st = (p - uShore.xy) * uShore.zw; vec2 raw = texture2D(tShore, clamp(st, 0.001, 0.999)).rg * 255.0;
  float d = -(raw.r * 2.0 - 254.0), sandy = smoothstep(-44.0, -6.0, raw.g * 2.0 - 60.0 + max(0.0, d) * 0.6);
  if (st.x < 0.0 || st.y < 0.0 || st.x > 1.0 || st.y > 1.0) { d = 254.0; sandy = 0.0; }
  vec3 a = seaWave(p / 19.0 + vec2(uT * 0.035, uT * 0.021)), b = seaWave(p / 83.0 - vec2(uT * 0.013, -uT * 0.017)), c = seaWave(p / 610.0 + vec2(uT * 0.004, 0.0));
  float calm = 1.0 / (1.0 + far * 0.0011);
  vec2 tilt = (a.xy * 0.34 * calm + b.xy * 0.26 * sqrt(calm) + c.xy * 0.12);
  vec3 n = normalize(vec3(tilt.x, 1.0, tilt.y));
  float face = max(0.0, dot(n, eye)), mirror = 0.02 + 0.98 * pow(1.0 - face, 5.0); mirror = min(mirror, 0.72);
  vec3 up = reflect(-eye, n); up.y = abs(up.y);
  vec3 sky = mix(uLow, uHigh, pow(clamp(up.y, 0.0, 1.0), 0.5));
  float shoal = exp(-max(0.0, d) / 46.0), shelf = smoothstep(254.0, 60.0, d);
  vec3 water = mix(${vec(COLOURS.deep)}, ${vec(COLOURS.mid)}, shelf * 0.8 + 0.18 * c.z + 0.1);
  water = mix(water, ${vec(COLOURS.shoal)}, shoal * mix(0.45, 0.9, sandy));
  vec3 lit = mix(water, sky, mirror);
  float glint = pow(max(0.0, dot(up, uSun)), mix(260.0, 60.0, smoothstep(300.0, 6000.0, far)));
  lit += uGlow * glint * mix(2.4, 0.5, smoothstep(300.0, 6000.0, far));
  /* Surf over a sandy bed: the swell shows as long bands far out, then stands up in rows that break, each a white front that runs in and leaves lace
     behind it, which thins out into a net of lines. Not every row breaks along all its length. */
  float along = b.z * 0.45 + c.z * 0.8, roll = d / 25.0 + uT * 0.105 + along, in1 = fract(roll), row = floor(roll);
  float thin = smoothstep(300.0, 1300.0, far);
  float lineA = 1.0 - smoothstep(0.0, 0.055, abs(seaWave(p / 8.5 + vec2(0.0, uT * 0.014)).z)), lineB = 1.0 - smoothstep(0.0, 0.075, abs(seaWave(p / 3.1 - vec2(uT * 0.021, 0.0)).z));
  float web = mix(max(lineA, 0.8 * lineB), 0.42, thin);
  float part = smoothstep(-0.16, 0.02, seaWave(vec2(p.x / 330.0 + row * 0.37, row * 0.173 + p.y / 900.0)).z + 0.12 * smoothstep(70.0, 30.0, d));
  float zone = smoothstep(96.0, 62.0, d + 18.0 * along) * smoothstep(0.0, 5.0, d);
  float front = smoothstep(0.0, 0.025, in1) * smoothstep(0.17, 0.06, in1), tail = smoothstep(0.0, 0.04, in1) * smoothstep(0.8, 0.12, in1);
  float foam = sandy * zone * part * max(front, tail * clamp(web * 1.1 + tail * tail * tail * 1.3 - 0.3, 0.0, 1.0));
  float swell = sandy * smoothstep(330.0, 110.0, d) * smoothstep(20.0, 70.0, d) * sin(6.2832 * roll);
  lit *= 1.0 + 0.13 * swell; lit += sky * 0.05 * max(0.0, swell);
  float wash = 7.0 + 4.0 * sin(uT * 0.7 + along * 3.0);
  foam = max(foam, sandy * smoothstep(wash, wash - 3.0, d) * clamp(0.3 + web, 0.0, 1.0));
  foam = max(foam, (1.0 - sandy) * smoothstep(13.0, 2.0, d + 9.0 * b.z) * clamp(0.25 + web, 0.0, 1.0));
  foam = clamp(foam, 0.0, 1.0);
  lit = mix(lit, vec3(0.8, 0.86, 0.87) + 0.12 * front, foam * 0.94);
  float clear = mix(0.12, 1.0, smoothstep(0.0, 34.0, d)); clear = max(clear, foam); clear = max(clear, smoothstep(1500.0, 5000.0, far));
  vec4 diffuseColor = vec4(lit * uHour, clear);`;
  function make(api, { coast, sand, sky }) {
    const uniforms = {
      tWaves: { value: waves() },
      tShore: { value: shore(coast, sand) },
      uShore: {
        value: new THREE.Vector4(
          coast.x0 - coast.step / 2,
          coast.z0 - coast.step / 2,
          1 / (coast.nx * coast.step),
          1 / (coast.nz * coast.step)
        )
      },
      uSun: { value: api.SUN_DIR },
      uGlow: { value: new THREE.Color(1, 0.9, 0.72) },
      uLow: { value: U.lin(sky[0]) },
      uHigh: { value: U.lin(sky[1]) },
      uEye: { value: new THREE.Vector3() },
      uT: { value: 0 },
      uHour: { value: new THREE.Color(1, 1, 1) } // the hour's light, as a share of the day's (a sunset or a sunrise: render/day-light.js)
    };
    const low = U.lin(sky[0]),
      high = U.lin(sky[1]),
      glow = new THREE.Color(1, 0.9, 0.72);
    const material = new THREE.MeshBasicMaterial({ transparent: true });
    material.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSea;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSea = (modelMatrix * vec4(position, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\n${HEAD}`)
        .replace('vec4 diffuseColor = vec4( diffuse, opacity );', FRAG);
    };
    material.customProgramCacheKey = () => 'rio-sea';
    // (cut into squares: the corners of one huge triangle pair lose their precision near the eye on a phone)
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE, 48, 48).rotateX(-Math.PI / 2), material);
    sheet.frustumCulled = false;
    sheet.renderOrder = -0.5; // before the clouds and other see-through things, which stand over it
    api.add(sheet);
    api.onUpdate(() => {
      uniforms.uT.value = (SW.wind ? SW.wind.t : 0) % 4000;
      const now = SW.dayLight && SW.dayLight.now;
      uniforms.uHour.value.copy(now ? now.sky : WHITE).multiplyScalar(now ? 1.1 : 1);
      uniforms.uLow.value.copy(low);
      uniforms.uHigh.value.copy(high);
      uniforms.uGlow.value.copy(glow);
      if (now) {
        // (the sky low over the water is the colour of the sun's band, and so is its glitter)
        uniforms.uLow.value.lerp(now.warm, 0.6 * now.band);
        uniforms.uGlow.value.multiply(now.sun).multiplyScalar(1.6);
      }
      api.camera.getWorldPosition(uniforms.uEye.value);
      sheet.position.set(Math.round(uniforms.uEye.value.x / 1000) * 1000, 0, Math.round(uniforms.uEye.value.z / 1000) * 1000);
    });
    return sheet;
  }
  SW.rioSea = { make };
})();
