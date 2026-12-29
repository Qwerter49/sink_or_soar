/* Max graphics: the sail, close up. The wing has the outline of the game's own (render/glider-model.js), so wires, shadows and what it may touch
   still fit; its two skins are finer than Ultra's, the lower one is drawn in to the keel, and each glider has its own amount of lower skin. A single surface wing (the Falcon) has one sheet and a sleeve instead: render/airframe.js.

   What the cloth looks like is worked out per pixel from the place on the wing, in metres, so it is sharp from 10 cm away:
     - pockets over the battens with a row of stitches on each side, the batten showing through as a ridge; double seams behind the front edge,
       along the colours' edges and at the hems; the cloth puckers along all of them
     - woven dacron on the Falcon and the Sport 3; on the Litespeed RX a laminate of film with a net of threads in it; film on every front edge
     - light: the cloth lets part of the sun through in its own colour. From below, the lit upper skin, the front tube, the crossbar and the
       battens show as soft shadows on the lower skin, moved as far as the sun stands aslant

   The colours come from the scheme's picture (sailPicture in craft.js).
   To change: SKINS (where the lower skin ends, part of the chord), CLOTH.
   Uses: render/ultra/core.js, craft-gear.js, surface.js (BUMP_GLSL), render/glider-model.js, util/util.js, THREE.
   Used by: render/ultra/craft.js, craft-frame.js.
*/
(function () {
  'use strict';
  const X = SW.ultra,
    G = X.gear,
    { smooth, lerp } = SW.util,
    AF = SW.airframe, // a single surface wing: one sheet and a sleeve in front (render/airframe.js)
    RIBS = 12, // bays between battens on each half of a wing with two skins (as in craft.js)
    THICK = 0.1, // part of the chord
    KEEL_TOP = -0.008; // m
  const SKINS = { falcon: 0, alpha: 0, sport: 0.72, rx: 0.8 },
    // film: 0 woven, 1 laminate; through: how much light the cloth lets through
    CLOTH = {
      falcon: { film: 0, through: 0.4 },
      alpha: { film: 0, through: 0.4 },
      sport: { film: 0, through: 0.38 },
      rx: { film: 1, through: 0.46 }
    };
  const foil = c => 5 * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1036 * c ** 4);

  // A point of the wing in the rig's frame. sign: 1 the upper skin, -1 the lower; u: -1 .. 1 across; c: 0 the front edge .. 1 the back.
  let low = SKINS.rx,
    one = false; // a single surface wing
  const lowEnd = s => (one ? AF.sleeveEnd(s) : low);
  function use(key) {
    low = SKINS[key];
    one = AF.single(key);
  }
  function skin(sign, u, c, out) {
    if (one) return AF.cloth(sign, u, c, out);
    const s = Math.abs(u),
      bay = Math.sin(((s * RIBS) % 1) * Math.PI), // 0 on a batten .. 1 between two
      leZ = -2.5 + 2.9 * s + 0.05 * s ** 6,
      leY = -0.16 * s * s,
      teZ = 0.98 - 0.1 * s - 0.04 * bay * bay * (1 - 0.6 * s),
      teY = 0.12 - 0.24 * s * s,
      chord = teZ - leZ,
      camber = 0.125 * Math.sin(Math.PI * Math.pow(c, 0.75)) * (1 - 0.6 * s),
      back = smooth(low * 0.55, low, c),
      half = THICK * chord * foil(c) * (sign > 0 ? 1 : 0.62 * (1 - back) - 0.95 * back),
      puff = 0.014 * bay * bay * smooth(0, 0.25, c) * (1 - 0.5 * s) * (sign > 0 ? 1 : 0.35);
    let y = lerp(leY, teY, c) + camber + sign * half + sign * puff;
    if (sign < 0 && y > KEEL_TOP) y = lerp(y, KEEL_TOP, Math.exp(-((s / 0.03) ** 2)) * smooth(0.01, 0.09, c)); // sewn to the keel
    return out.set(u * Math.abs(sailBase[0]), y, lerp(leZ, teZ, c));
  }
  const _p = new THREE.Vector3();
  // How high the cloth is over the keel at z (rig's frame): the lower skin, or the upper one behind it.
  function rootY(z) {
    const c = (z + 2.5) / 3.48;
    return skin(c < lowEnd(0) + 0.03 ? -1 : 1, 0.008, Math.max(0, Math.min(1, c)), _p).y;
  }

  const shapes = {};
  function build(key) {
    if (shapes[key]) return shapes[key];
    use(key);
    const NS = (one ? AF.BAYS : RIBS) * 8 * (one ? 2 : 1),
      TOP = 24,
      LOW = 16,
      W = NS * 2 + 1,
      pos = [],
      nor = [],
      uv = [],
      side = [],
      idx = [],
      S_ = rig.scale,
      p = new THREE.Vector3(),
      a = new THREE.Vector3(),
      b = new THREE.Vector3(),
      n = new THREE.Vector3(),
      sheet = (rows, end, sign) => {
        const base = pos.length / 3;
        for (let j = 0; j <= rows; j++) {
          const q = j / rows,
            part = q * q * (1.6 - 0.6 * q); // (closer together at the front, where it curves most)
          for (let i = -NS; i <= NS; i++) {
            const u = i / NS,
              c = part * end(Math.abs(u));
            skin(sign, u, c, p).multiply(S_);
            // the slope: along the wing, and from front to back (at the very front both skins meet in one round edge)
            const e = 0.0015,
              c0 = Math.max(0, c - 0.004),
              c2 = Math.min(1, c + 0.004);
            skin(sign, Math.min(1, u + e), c, a).multiply(S_);
            a.sub(skin(sign, Math.max(-1, u - e), c, b).multiply(S_));
            if (j) n.copy(skin(sign, u, c2, _p).multiply(S_)).sub(skin(sign, u, c0, b).multiply(S_));
            else n.set(0, sign, 0);
            n.crossVectors(n, a).normalize();
            if (j && sign < 0) n.negate();
            if (!j && n.z > 0) n.negate();
            pos.push(p.x, p.y, p.z);
            nor.push(n.x, n.y, n.z);
            uv.push(u, c);
            side.push(sign);
            if (j < rows && i < NS) {
              const k = base + j * W + i + NS,
                m = k + W;
              if (sign > 0) idx.push(k, m, k + 1, k + 1, m, m + 1);
              else idx.push(k, k + 1, m, k + 1, m + 1, m);
            }
          }
        }
      };
    sheet(TOP, () => 1, 1);
    sheet(LOW, lowEnd, -1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
    g.setIndex(idx);
    return (shapes[key] = g);
  }

  // ribs: bays between battens on each half; single: a single surface wing
  const SAIL_GLSL = (RIBS, single) => `
varying vec3 vSail; uniform vec4 uMade; // uMade: film or woven, light let through, where the lower skin ends, 1 for a sail with a design of its own (render/sails.js)
${'' /* the pieces of craft-gear.js: the light, lines and stitches */}
#define SW_NO_SAIL
${G.LIGHT_GLSL}
float swH = 0.0, swRough = 0.5, swMetal = 0.0, swCoat = 0.0, swOpen = 1.0, swGloss = 0.7; vec3 swThrough = vec3(0.0); // swThrough: the light that shines through here, part of the sun
void swCloth(inout vec3 c) {
  float u = vSail.x, s = abs(u), cc = vSail.y, over = step(0.0, vSail.z), film = uMade.x;
  float front = -2.5 + 2.9 * s + 0.05 * pow(s, 6.0), chord = (0.98 - 0.1 * s - front) * uWing.z;
  vec2 m = vec2(u * uWing.x, cc * chord), f = max(fwidth(m), 1e-6); // m along the wing and back from the front edge
  c = pow(texture2D(tSail, vec2(u * 0.5 + 0.5, 1.0 - cc)).rgb, vec3(2.2));
  float bay = uWing.x / ${RIBS}.0, rx = (fract(s * ${RIBS}.0 + 0.5) - 0.5) * bay; if (s > 0.995 || s < 0.5 / ${RIBS}.0) rx = 1.0; // m to the nearest batten
  float mylar = smoothstep(0.1797 + 0.001, 0.1797 - 0.001, cc); // the front edge is film on every glider
  // edges of the colours, as sailPicture() lays them: their distance in m
  float px = (0.5 - 0.5 * s) * 1024.0, t = (600.0 - sqrt(max(0.0, 360000.0 - 352.0 * px))) / 176.0, yb = (1.0 - t) * (1.0 - t) * 96.0 + 2.0 * t * (1.0 - t) * 176.0 + t * t * 206.0;
  float dFront = (cc - 0.1797) * chord, dBack = (cc - yb / 256.0) * chord, dTip = (px - 62.0) / 512.0 * uWing.x, low = ${single ? 'min(0.2 / chord, 0.5)' : 'uMade.z'}, end = mix(low, 1.0, over), dHem = (end - cc) * chord;
  dTip = uMade.w > 0.5 ? 1.0 : dTip; dBack = dTip < 0.0 || uMade.w > 0.5 ? 1.0 : dBack; dFront = dTip < -0.02 ? 1.0 : dFront;
  float pocket = swStripe(rx, 0.0155, f.x) * step(0.012, cc), seam = max(swStripe(dFront + 0.006, 0.010, f.y), max(swStripe(dBack, 0.008, f.y), swStripe(dTip, 0.008, f.x)));
  float hem = swStripe(dHem - 0.010, 0.012, f.y);
  float sew = max(swStitch(vec2(m.y, abs(rx) - 0.0125), f.yx) * step(0.012, cc), max(swStitch(vec2(m.x, dFront + 0.002), f), swStitch(vec2(m.x, dFront + 0.012), f)));
  sew = max(sew, max(swStitch(vec2(m.x, abs(dBack) - 0.0045), f), swStitch(vec2(m.y, abs(dTip) - 0.0045), f.yx))); sew = max(sew, max(swStitch(vec2(m.x, dHem - 0.006), f), swStitch(vec2(m.x, dHem - 0.018), f)));
  // the cloth: long soft wrinkles, puckers along every seam and pocket
  vec4 broad = texture2D(tCloth, vec2(m.x * 0.42 + m.y * 0.16 * sign(u), m.y * 0.85)), fine = texture2D(tCloth, m * vec2(1.6, 0.5) + 0.3);
  float at = exp(-abs(dFront) / 0.045) + exp(-abs(dBack) / 0.04) + exp(-max(dHem, 0.0) / 0.05), by = exp(-max(abs(rx) - 0.013, 0.0) / 0.028);
  float puck = texture2D(tCloth, vec2(m.x * 6.5, m.y * 0.9)).r * at + texture2D(tCloth, vec2(m.y * 5.0, rx * 1.5 + floor(s * ${RIBS}.0 + 0.5) * 0.17)).r * by * (1.0 - 0.45 * mylar);
  float soft = 0.006 + f.x + f.y, fineSew = smoothstep(0.0016, 0.0006, max(f.x, f.y)); // (relief that is thinner than a pixel would only sparkle)
  swH = broad.g * mix(0.0042, 0.0034, film) + fine.r * 0.0011 + puck * 0.0011 + 0.0034 * exp(-rx * rx / 0.00005) * over + 0.0006 * (swStripe(rx, 0.0155, soft) + swStripe(dHem - 0.010, 0.012, soft) + swStripe(dFront + 0.006, 0.010, soft) + swStripe(dBack, 0.008, soft)) + 0.0003 * sew * fineSew;
  // threads: woven cloth, or the net inside the film
  float close = smoothstep(0.0009, 0.0003, max(f.x, f.y)); float weave = close > 0.0 ? textureLod(tCloth, m * 13.0, max(0.0, log2(max(f.x, f.y) * 13312.0))).b : 0.5; // (its level by hand: it is only looked up close by)
  float net = 0.0;
  if (film > 0.5 && mylar < 0.5) { const float P = 0.0095; vec2 g1 = vec2(m.x * 0.8 + m.y * 0.6, m.x * 0.8 - m.y * 0.6), fg = f.x * 0.8 + vec2(f.y * 0.6);
    net = max(swStripe((fract(g1.x / P) - 0.5) * P, 0.0004, fg.x), swStripe((fract(g1.y / P) - 0.5) * P, 0.0004, fg.y)); net = max(net, 0.8 * swStripe((fract(m.x / (P * 1.25)) - 0.5) * P * 1.25, 0.0004, f.x)); }
  else swH += weave * 0.00010 * close * (1.0 - mylar);
  float worn = fine.g, lot = fract(sin(floor(s * ${RIBS}.0) * 12.9898 + step(0.0, dBack) * 7.0 + sign(u)) * 43758.5); // no two panels came off the same roll, and no sail is new
  c *= (0.94 + 0.05 * broad.g + 0.05 * (weave - 0.5) * close * (1.0 - film)) * (0.95 + 0.06 * worn) * (0.97 + 0.04 * lot); c = mix(c, c * 0.80, max(pocket, max(seam, hem)) * 0.7);
  swH += 0.012 * (0.5 - 0.5 * cos(s * ${RIBS}.0 * 6.2832)) * smoothstep(0.02, 0.3, cc) * (1.0 - 0.5 * s); // the cloth stands up between the battens
  c = mix(c, c * 0.9 + 0.015, net * 0.5); c = mix(c, mix(vec3(0.62), vec3(0.06), step(0.35, dot(c, vec3(0.3, 0.6, 0.1)))), sew * 0.55);
  float shine = max(mylar, film * 0.75); swRough = mix(0.68, 0.33, shine); swCoat = 0.5 * mylar + 0.28 * film * (1.0 - mylar);
  // light from behind: doubled cloth lets less through; between the skins stand the front tube, the crossbar and the battens
  vec3 tint = mix(c, sqrt(c), 0.25) * uMade.y * (1.0 - 0.45 * max(pocket, max(seam, hem))) * (1.0 - 0.25 * net) * (1.0 - 0.4 * sew);
  if (cc < low) { // two skins
    vec2 q = m + uSunG.xz / max(abs(uSunG.y), 0.2) * 0.055 * (over > 0.5 ? -1.0 : 1.0); float qs = abs(q.x) / uWing.x; soft = 0.010 + f.y;
    float qr = (fract(qs * ${RIBS}.0 + 0.5) - 0.5) * bay, tube = swStripe(q.y - 0.085, 0.026, soft), k = qs / 0.56;
    float beam = ${single ? 'false' : 'true'} && k < 1.0 ? swStripe((q.y - mix(chord * 0.46, 0.13, k)) * 0.86, 0.030, soft) : 0.0;
    tint *= (1.0 - 0.72 * max(tube, beam)) * (1.0 - 0.5 * swStripe(qr, 0.0075, 0.008 + f.x) * step(0.04, qs)) * mix(vec3(0.62), sqrt(max(c, 0.0)), 0.5);
  } else tint *= 1.0 - 0.55 * swStripe(rx, 0.006, 0.004 + f.x);
  swThrough = tint; c *= (1.0 - 0.95 * uMade.y) * mix(1.0, 0.86, smoothstep(0.35, 0.8, dot(c, vec3(0.3, 0.6, 0.1)))); // (light that goes through does not come back)
}
`;
  // V: the craft's values (craft-gear.js); flap: { value: Vector3 }: how far the back edge trembles (m), how fast (rad/s), and 1 for only up (a single sheet, off its battens).
  function material(V, key, flap) {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
      K = CLOTH[key];
    m.extensions = { derivatives: true };
    const single = AF.single(key),
      ribs = single ? AF.BAYS : RIBS;
    m.swUltra = true;
    m.swMade = { value: new THREE.Vector4(K.film, K.through, SKINS[key], 0) };
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, V, { uFlap: flap, uTime: X.SHARED.uTime, uMade: m.swMade });
      sh.vertexShader =
        'attribute float aSide; uniform vec3 uFlap; uniform float uTime; uniform vec3 uSunD; varying vec3 vCraft; varying vec3 vSail;\n' +
        sh.vertexShader
          .replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\n  vCraft = position; vSail = vec3(uv, aSide); transformed.y += uFlap.x * uv.y * uv.y * mix(sin(uTime * uFlap.y + position.x * 4.3 + position.z * 2.0), 0.5 + 0.5 * sin(uTime * uFlap.y + position.x * 4.3 + position.z * 2.0), uFlap.z);'
          )
          .replace('#include <shadowmap_vertex>', G.CLEAR);
      sh.fragmentShader = G.lightUp(
        '#define SW_SAIL_SHUTS 0.0\n#define SW_SHADED (vSail.z > 0.0)\n' + // (the frame hangs under the lower skin: only the upper one has anything over it)
          X.BUMP_GLSL +
          sh.fragmentShader
            .replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + SAIL_GLSL(ribs, single))
            .replace('#include <color_fragment>', 'swCloth(diffuseColor.rgb);')
            .replace('#include <normal_fragment_maps>', 'vec3 swSmooth = normal; normal = swBump(-vViewPosition, normal, swH);'),
        {
          ambient: 'irradiance = mix(irradiance, swAround(uCamM * normal, 0.72) * PI, 0.8);', // (the country from below, the sky and its clouds from above)
          after: `
  { vec3 v = geometry.viewDir;
#if NUM_DIR_LIGHTS > 0
    reflectedLight.directDiffuse += directLight.color * swThrough * max(0.0, -dot(normal, directionalLights[0].direction));
#endif
    reflectedLight.indirectDiffuse += swThrough * 0.35 * hemisphereLights[0].skyColor * max(0.0, -swNG.y);
    float f = 0.045 + 0.955 * pow(1.0 - saturate(dot(v, swSmooth)), 5.0); vec3 n = normalize(mix(swSmooth, normal, 0.6)), r = reflect(-v, n);
    reflectedLight.indirectSpecular += swAround(uCamM * r, 0.12) * f * swCoat * step(0.0, dot(v, swSmooth));
#if NUM_DIR_LIGHTS > 0
    float s = max(dot(r, directionalLights[0].direction), 0.0); reflectedLight.directSpecular += directLight.color * swCoat * f * (1.5 * pow(s, 90.0) + 7.0 * pow(s, 700.0));
#endif
  }`
        }
      );
    };
    m.customProgramCacheKey = () => 'sw-sail' + (single ? '-single' : '');
    return SW.cloudShade.add(m);
  }
  X.sail = { skin, rootY, use, build, material, SKINS };
})();
