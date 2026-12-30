/* The glider on the stand in the workshop: the one you fly, with everything that is on it. Its shapes are the ones that Max graphics draws in the air
   (render/ultra/craft-frame.js, wing-shape.js, airframe.js), on every device; the materials here are simpler ones of three.js, lit by the garage.

     SW.workshop.glider.make()        { group, dress(setup, vario), flash(what), key, scale }
     dress(setup, vario)              puts a setup on (config/glider-setup.js) and that vario: { kind, side }. The glider has to be the one you fly.
     flash('frame' or 'sail')         a short glow on what has just changed
     metal(setup)                     the material of tubes and fittings, for a setup's finishes; cloth(picture): that of a sail
     wing(key, setup)                 only the sail of glider `key`, in real metres (samples.js)
     GLOW, PIXEL                      light through the cloth 0..1; the size of a pixel 1 m away (stage.js sets both)
   To change: FINISH, and what a slot of the frame looks like: SLOTS in render/ultra/craft-slots.js.
   Uses: render/ultra/craft-slots.js, craft-frame.js, sail-picture.js, render/wing-shape.js, airframe.js, telltale.js, lesson-gear.js (wheels), base-tube.js, vario.js,
     sails.js, glider-model.js (SCHEMES), config/glider-setup.js, gliders.js, util/util.js, THREE. Used by: src/workshop/stage.js, samples.js, rack.js. */
SW.workshop.glider = (() => {
  'use strict';
  const X = SW.ultra || SW.parts3d,
    { SLOTS, NAMES, slot } = X.slots,
    { lin } = SW.util,
    V3 = THREE.Vector3;
  const GLOW = { value: 0.5 },
    PIXEL = { value: 0.001 };

  /* ---------- Tubes, fittings and the instrument ----------
     One material for the whole frame: each point names its slot, and the slot has a colour and says how smooth and how much a metal it is. */
  const KIND = { carbon: 1, screen: 2, grip: 3 }; // what gets more than a plain colour
  function metal() {
    const tone = NAMES.map(n => lin(SLOTS[n].color)),
      made = NAMES.map(n => new V3(SLOTS[n].rough, SLOTS[n].metal || 0, KIND[n] || 0)),
      uniforms = { uTone: { value: tone }, uMade: { value: made }, uScreen: { value: null }, uFlash: { value: 0 } },
      m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
    m.defines = { ...m.defines, USE_UV: '' };
    m.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader =
        `attribute vec2 aWhat; uniform vec3 uTone[${NAMES.length}]; uniform vec3 uMade[${NAMES.length}]; varying vec4 vTone; varying vec3 vMade; varying vec2 vAt;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n  int slot = int(aWhat.x + 0.5); vTone = vec4(uTone[slot], aWhat.y); vMade = uMade[slot]; vAt = uv;'
        );
      shader.fragmentShader =
        'varying vec4 vTone; varying vec3 vMade; varying vec2 vAt; uniform sampler2D uScreen; uniform float uFlash;\n' +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `vec3 tone = vTone.rgb * mix(0.45, 1.0, vTone.a); bool screen = false;
  if (vMade.z > 2.5) tone *= 0.55 + 0.45 * smoothstep(0.0, 0.12, fract((vAt.y + vAt.x * 0.18) / 0.026)); // grip tape, wound round the bar
  else if (vMade.z > 1.5) { screen = true; tone = vec3(0.01); }
  else if (vMade.z > 0.5) { vec2 thread = floor(vAt / 0.0042); tone *= mix(0.55, 1.5, mod(thread.x + thread.y, 2.0)); } // woven carbon
  diffuseColor.rgb = tone;`
          )
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMade.x;')
          .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMade.y;')
          .replace(
            '#include <emissivemap_fragment>',
            'if (screen) { vec3 s = texture2D(uScreen, vAt).rgb; totalEmissiveRadiance += s * s * 0.9; } totalEmissiveRadiance += uFlash * vec3(0.5, 0.42, 0.3);'
          );
    };
    m.uniforms_ = uniforms;
    // The scheme's colours on the nose cone, the keel's pocket and the fittings (as render/ultra/craft-gear.js paint)
    m.paint = scheme => {
      NAMES.forEach((n, i) => SLOTS[n].as && scheme[SLOTS[n].as] && tone[i].copy(lin(scheme[SLOTS[n].as])));
      const c = lin(scheme.le);
      tone[slot.tint].setRGB(c.r * 0.8 + 0.05, c.g * 0.8 + 0.05, c.b * 0.8 + 0.05);
    };
    return m;
  }

  /* ---------- Cloth ----------
     Light comes through it: the lower skin, and the back of a single sheet, glow in their own colours. */
  function cloth(picture) {
    const uniforms = { uGlow: GLOW, uFlash: { value: 0 } },
      m = new THREE.MeshStandardMaterial({ map: picture, roughness: 0.62, side: THREE.DoubleSide });
    m.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader =
        'varying float vLower;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vLower = step(uv.y, 0.4999);');
      shader.fragmentShader =
        'varying float vLower; uniform float uGlow; uniform float uFlash;\n' +
        shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `bool under = vLower > 0.5 || !gl_FrontFacing;
  if (under) { totalEmissiveRadiance += diffuseColor.rgb * uGlow; diffuseColor.rgb *= 0.9; } totalEmissiveRadiance += uFlash * (0.1 + diffuseColor.rgb) * 0.35;`
        );
    };
    m.uniforms_ = uniforms;
    return m;
  }

  /* ---------- Wires ----------
     Ribbons that turn to the camera (craft-frame.js: ribbons). Never thinner than a pixel: a thinner one gets fainter instead. */
  function wire() {
    const uniforms = { uHalf: { value: 0.0013 }, uPixel: PIXEL, uTone: { value: lin(0xc4c8cc) } };
    const m = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `attribute vec3 aEnd; attribute vec3 aAt; uniform float uHalf; uniform float uPixel; varying float vAcross; varying float vThin;
void main() {
  vec4 here = modelViewMatrix * vec4(position, 1.0), there = modelViewMatrix * vec4(aEnd, 1.0);
  vec3 along = normalize(there.xyz - here.xyz), across = normalize(cross(along, here.xyz));
  float least = max(-here.z, 0.05) * uPixel * 0.55, half_ = max(uHalf, least);
  vThin = min(1.0, uHalf / least); vAcross = aAt.x; here.xyz += across * aAt.x * half_;
  gl_Position = projectionMatrix * here;
}`,
      fragmentShader: `uniform vec3 uTone; varying float vAcross; varying float vThin;
#include <common>
void main() {
  float up = sqrt(max(0.0, 1.0 - vAcross * vAcross));
  gl_FragColor = vec4(uTone * (0.35 + 0.9 * up * up), min(1.0, 0.25 + 0.75 * vThin));
  gl_FragColor = LinearTosRGB(gl_FragColor);
}`
    });
    return m;
  }

  /* ---------- A sail ---------- */
  const WIDE = 2048; // px across the picture of a sail
  // The colours that glider `key` wears with a setup, as the game has them in flight (glider-model.js wearSail)
  const schemeOf = setup => SW.gliderSetup.colors(setup, { ...baseColors(), ...(setup.wing ? SW.sails.ofWing(setup.wing) : null) });
  const sizeOf = key => sizeRig(GLIDERS[key], new V3());
  const wings = {};
  function wingShape(key, fine) {
    const id = `${key} ${fine.step}`;
    if (wings[id]) return wings[id];
    const shape = { ...fine, scale: sizeOf(key) },
      W = SW.wing.of(key);
    return (wings[id] = W ? SW.wing.build(W, shape) : SW.airframe.sheet({ ...shape, step: shape.step * 2, wrap: SW.airframe.wraps(key) }));
  }
  const FINE = { step: 6, top: 20, low: 12 },
    SMALL = { step: 2, top: 8, low: 5 };
  // px: how wide its picture is drawn
  function wing(key, setup, px = 512) {
    const picture = X.sailPicture(schemeOf(setup), px, false, key),
      mesh = new THREE.Mesh(wingShape(key, SMALL), cloth(picture));
    return mesh;
  }

  /* ---------- The whole glider ---------- */
  const std = (color, roughness = 0.8) => new THREE.MeshStandardMaterial({ color: lin(color), roughness, side: THREE.DoubleSide });
  // A picture of one of the pieces that lesson-gear.js and telltale.js keep: [{ geo, color }]
  const pieces = (list, rough) => {
    const g = new THREE.Group();
    for (const { geo, color } of list) g.add(new THREE.Mesh(geo, std(color, rough)));
    return g;
  };
  // The same points in a shape of its own, which can be thrown away without the game's
  function shareOf(geometry) {
    const g = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(geometry.attributes)) g.setAttribute(name, a);
    return g.setIndex(geometry.index);
  }
  /* You, prone in the harness under the glider: shown on the page of your gear. wear(scheme, corner): its colors, and where the base tube is. The sizes are
     those of the pilot in render/glider-model.js. */
  function hanging() {
    const g = new THREE.Group(),
      [pod, stripe, helmet] = [std('#ffffff', 0.7), std('#ffffff', 0.6), std('#ffffff', 0.3)],
      [suit, dark] = [std(0x23272e), std(0x101214, 0.15)],
      ball = new THREE.SphereGeometry(1, 32, 20),
      add = (mat, scale, at, shape = ball) => {
        const m = new THREE.Mesh(shape, mat);
        m.scale.set(...scale);
        m.position.set(...at);
        g.add(m);
        return m;
      };
    add(pod, [0.215, 0.205, 0.4], [0, 0, 0.25]);
    const race = [add(stripe, [0.222, 0.075, 0.31], [0, 0.06, 0.3])];
    add(pod, [0.185, 0.185, 0.58], [0, 0, 0.9]);
    race.push(add(stripe, [0.192, 0.068, 0.42], [0, 0.055, 0.84]));
    const libero = [add(stripe, [0.2, 0.034, 0.36], [0, 0.09, 0.3]), add(stripe, [0.172, 0.03, 0.54], [0, 0.082, 0.88])];
    const deck = [add(stripe, [0.15, 0.06, 0.34], [0, 0.156, 0.3]), add(stripe, [0.125, 0.052, 0.54], [0, 0.141, 0.88])];
    const cone = (radius, length) => new THREE.ConeGeometry(radius, length, 24).rotateX(Math.PI / 2),
      tenax = [add(pod, [1, 1, 1], [0, 0, 1.51], cone(0.1, 0.5)), add(stripe, [1, 1, 1], [0, 0, 1.67], cone(0.037, 0.19))];
    add(suit, [0.2, 0.13, 0.16], [0, 0.03, -0.04]);
    add(helmet, [0.155, 0.155, 0.165], [0, 0.118, -0.235]);
    add(dark, [0.12, 0.06, 0.1], [0, 0.105, -0.315]);
    const rod = new THREE.CylinderGeometry(1, 1, 1, 14),
      limbs = [-1, 1].map(sd => [sd, add(suit, [1, 1, 1], [0, 0, 0], rod), add(suit, [1, 1, 1], [0, 0, 0], rod), add(dark, [0.05, 0.045, 0.055], [0, 0, 0])]), // prettier-ignore
      strap = add(dark, [1, 1, 1], [0, 0, 0], rod),
      between = (m, a, b, r) => {
        m.position.copy(a).add(b).multiplyScalar(0.5);
        m.quaternion.setFromUnitVectors(new V3(0, 1, 0), b.clone().sub(a).normalize());
        m.scale.set(r, a.distanceTo(b), r);
      };
    g.position.set(0, -1.4, -0.45);
    g.visible = false;
    g.userData.wear = (sc, corner) => {
      for (const [m, c] of [
        [pod, sc.pod],
        [stripe, sc.stripe],
        [helmet, sc.helmet]
      ])
        m.color.copy(lin(c));
      for (const m of race) m.visible = !sc.harness;
      for (const m of deck) m.visible = sc.harness === 'tenax';
      for (const m of libero) m.visible = sc.harness === 'libero';
      for (const m of tenax) m.visible = sc.harness === 'tenax';
      for (const [sd, upper, fore, hand] of limbs) {
        const shoulder = new V3(sd * 0.19, 0.03, -0.05),
          grip = new V3(sd * 0.3, corner.y, corner.z).sub(g.position),
          elbow = shoulder
            .clone()
            .lerp(grip, 0.48)
            .add(new V3(sd * 0.1, -0.03, 0.04));
        between(upper, shoulder, elbow, 0.048);
        between(fore, elbow, grip, 0.038);
        hand.position.copy(grip);
      }
      between(strap, new V3(0, 0.15, 0.25), new V3(0, 1.4, 0.45), 0.012);
    };
    return g;
  }
  function make() {
    const group = new THREE.Group(),
      frame = new THREE.Mesh(new THREE.BufferGeometry(), metal()),
      wires = new THREE.Mesh(new THREE.BufferGeometry(), wire()),
      sail = new THREE.Mesh(new THREE.BufferGeometry(), cloth(null)),
      wheels = [new THREE.Group(), new THREE.Group()],
      telltale = new THREE.Group(),
      pilot = hanging(),
      made = { frame: '', sail: '', wheels: '', telltale: '' }, // what they show now: only what changed is built again
      flashing = new Map();
    wires.renderOrder = 3;
    wires.frustumCulled = false;
    group.add(frame, wires, sail, ...wheels, telltale, pilot);
    const own = { group, pilot, frame, sail, key: '', scale: new V3(1, 1, 1), low: 0, wheels: 'none', dress, flash, frameStep, free };

    // The corners of the control frame and the end of the keel, for standing it on the floor
    own.corner = () => FRAME.BR.clone().multiply(own.scale);
    own.tail = () => new V3(0, -0.053, (SW.wing.keelEnd(own.key) - 0.12) * own.scale.z);

    // Runs fn while the game's own parts (bar, vario) are as in this setup
    const wearing = (setup, vario, fn) =>
      SW.gliderSetup.as(setup, () => SW.baseTube.as(setup.key, () => SW.vario.as(vario.kind, vario.side, fn)));
    function dress(setup, vario) {
      const { key } = setup;
      own.key = key;
      own.scale.copy(rig.scale);
      wearing(setup, vario, () => {
        const id = `${X.frameWork.key()}`;
        if (made.frame !== id) {
          made.frame = id;
          const { solid, wires: thin } = X.frameWork.build(key);
          for (const [mesh, shape] of [
            [frame, solid],
            [wires, thin]
          ]) {
            mesh.geometry.dispose();
            mesh.geometry = shareOf(shape);
          }
        }
        wires.material.uniforms.uHalf.value = X.frameWork.WIRE[setup.wires] * 1.15;
      });
      const scheme = schemeOf(setup),
        look = `${key} ${['le', 'body', 'te', 'tip', 'pod'].map(k => scheme[k]).join()} ${JSON.stringify(setup)}`;
      frame.material.paint(scheme);
      pilot.userData.wear(scheme, own.corner());
      frame.material.uniforms_.uScreen.value = SW.workshop.samples.face(vario.kind);
      if (made.sail !== look) {
        made.sail = look;
        sail.geometry = wingShape(key, FINE);
        const old = sail.material.map;
        sail.material.map = X.sailPicture(scheme, WIDE, false, key);
        SW.sails.film(sail.material, scheme.film);
        sail.material.needsUpdate = !old;
        if (old) old.dispose();
      }
      if (made.wheels !== setup.wheels) {
        made.wheels = own.wheels = setup.wheels;
        for (const g of wheels) {
          g.clear();
          if (setup.wheels !== 'none') g.add(pieces(SW.wheels.shape(setup.wheels), 0.7));
        }
      }
      const at = own.corner(),
        roll = SW.wheels.WHEELS[setup.wheels];
      wheels.forEach((g, i) => roll && g.position.set((i ? 1 : -1) * (at.x - roll.in), at.y, at.z));
      if (made.telltale !== setup.telltale) {
        made.telltale = setup.telltale;
        telltale.clear();
        telltale.add(pieces(SW.telltale.shape(setup.telltale)));
      }
      telltale.visible = !GLIDERS[key].topless;
      telltale.position.set(0, 1.07, -0.4 * own.scale.z);
    }
    function flash(what) {
      flashing.set(what === 'sail' ? sail.material : frame.material, 1);
    }
    // Lets the glow fade; true while something glows
    function frameStep(dt) {
      for (const [m, k] of flashing) {
        const left = Math.max(0, k - dt / 0.45);
        m.uniforms_.uFlash.value = left * left;
        if (left) flashing.set(m, left);
        else flashing.delete(m);
      }
      return flashing.size > 0;
    }
    function free() {
      if (sail.material.map) sail.material.map.dispose();
      frame.geometry.dispose();
      wires.geometry.dispose();
    }
    return own;
  }
  return { make, metal, cloth, wing, pieces, std, schemeOf, GLOW, PIXEL, slot };
})();
