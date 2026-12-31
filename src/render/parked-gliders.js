/* Your own gliders that stand on the ground while you don't fly them: at the set-up area, each in front of its storage box (src/ui/glider-boxes.js).
   The one you fly is the glider of render/glider-model.js as ever; these are copies of it, as the other pilots' are, without a pilot. Each looks like
   the glider it is: its size, its sail, and the parts that you put on it.

     init(scene, copy)     from glider-model.js, once: makes the copies. copy() returns one
     rest(at, k, pos, q, key)   how a glider stands by itself: on its base tube and the end of its keel, nose up. at: { x, z, yaw (rad to the left of straight
                           out) }, k: the scale of its rig, key: which glider it is. Sets pos (its hang point) and q. For the glider you fly too (ui/setup-area.js)
     dress(i, look)        copy i becomes the glider look: { key (in GLIDERS), wing (its name in career mode, for its sail; none: your own colors) }
     place(i, pos, q, size)   puts copy i there. size: { across, tall }, 1 is set up, less is folded (ui/glider-boxes.js)
     hide(i)
     shade(G, on, pos, q, across, size)   only the soft shadow, for a glider that is not one of these (modes/pilot-gliders.js)
     asIts(mesh, fn)       runs fn with the size, the setup and the bar of that copy's glider in place of the one you fly (render/ultra/craft.js)

   What one costs to draw: 7 to 9 calls, and with it a soft shadow on the ground. Computers draw its true shadow too.
   To change: whose colors a sail has is sailOf, who casts a true shadow is `casts` in place().
   Uses: util/util.js; once the game runs: render/glider-model.js, base-tube.js, sails.js, lesson-gear.js (wheels), config/glider-setup.js, ground-shadow.js, gfx.js, config/gliders.js, modes/rivals.js (onRig),
     world/engine-world.js, app/shared.js (V3, clamp), THREE (three.js r128, loaded from index.html).
   Used by: render/glider-model.js, render/ultra/craft.js, craft-max.js, ui/setup-area.js, ui/glider-boxes.js,
     modes/pilot-gliders.js. */
(function () {
  'use strict';
  const HOW_MANY = 3, // one for each storage box
    KEEL_Y = -0.075; // m: the underside of the keel
  const list = []; // each: { mesh, cloth (the material of its sail), shadow (its soft one, made when it first stands there), look: what it wears now, saved: the save that this comes from }
  let ground = null; // the scene, for the shadows

  function init(scene, copy) {
    ground = scene;
    for (let i = 0; i < HOW_MANY; i++) {
      const mesh = copy(),
        { pilot } = mesh.userData;
      mesh.visible = false;
      mesh.userData.parked = true;
      pilot.rb.visible = pilot.strap.visible = false; // (nobody hangs in it)
      for (const a of pilot.arms) a.arm.visible = a.fore.visible = a.hand.visible = false;
      scene.add(mesh);
      list.push({ mesh, cloth: mesh.getObjectByName('sail').material, shadow: null, look: '', saved: '' });
    }
  }

  const _e = new THREE.Euler();
  function rest(at, k, pos, q, key = GL.key) {
    const base = { y: FRAME.BL.y * k.y, z: FRAME.BL.z * k.z }, // in the glider's own frame: the base tube
      keel = { y: KEEL_Y * k.y, z: SW.wing.keelEnd(key) * k.z },
      sin = Math.sin(at.yaw),
      cos = Math.cos(at.yaw),
      ground = z => E.gridH(at.x + sin * z, at.z + cos * z); // z m behind the hang point
    const long = Math.hypot(keel.y - base.y, keel.z - base.z),
      slope = Math.atan2(ground(keel.z) - ground(keel.z - long), long),
      noseUp = Math.atan2(keel.y - base.y, keel.z - base.z) - slope;
    const baseZ = base.y * Math.sin(noseUp) + base.z * Math.cos(noseUp),
      baseY = base.y * Math.cos(noseUp) - base.z * Math.sin(noseUp);
    pos.set(at.x, ground(baseZ) + 0.04 - baseY, at.z);
    q.setFromEuler(_e.set(noseUp, at.yaw, 0, 'YXZ'));
  }

  // The colors of its sail: those you picked in the menu, over them the design that comes with the glider (render/sails.js), and what you picked for it in
  // the workshop
  const sailOf = setup => SW.gliderSetup.colors(setup, { ...baseColors(), ...(setup.wing ? SW.sails.ofWing(setup.wing) : null) });
  const asIts = (mesh, fn) =>
    SW.rivals.onRig(mesh, () => SW.gliderSetup.as(mesh.userData.setup, () => SW.baseTube.as(mesh.userData.glider, fn)));
  function dress(i, what) {
    const { key, wing, sale } = what,
      G = list[i],
      { mesh } = G,
      // (asked every frame, so only a changed save is looked into)
      saved = sale ? `${key} ${JSON.stringify(sale)} ${schemeKey}` : `${key} ${wing} ${schemeKey} ${store.get(wing ? 'career' : 'setups')}`;
    if (G.saved === saved) return;
    G.saved = saved;
    G.what = what;
    const setup = sale ? SW.gliderSetup.forSale(key, sale.paint, sale) : SW.gliderSetup.of(key, wing || null),
      look = `${JSON.stringify(setup)} ${schemeKey}`;
    if (G.look === look) return;
    G.look = look;
    mesh.userData.setup = setup;
    styleCopy(mesh, key, setup);
    asIts(mesh, () => {
      const bar = mesh.getObjectByName('bar');
      if (!(SW.ultra && SW.ultra.on)) bar.geometry = SW.baseTube.plainOf(key); // (Ultra puts its own on: craft.js)
      SW.wheels.onCopy(bar, setup.wheels);
    });
    mesh.userData.scheme = sailOf(setup); // (Ultra draws its own picture of it)
    if (G.cloth.map) G.cloth.map.dispose();
    G.cloth.map = drawSail(mesh.userData.scheme, key);
    SW.sails.film(G.cloth, mesh.userData.scheme.film);
    G.cloth.needsUpdate = true;
  }

  function place(i, pos, q, { across, tall }) {
    const G = list[i],
      { mesh } = G,
      size = mesh.getObjectByName('rig').scale,
      casts = SW.gfx.quality === 'high'; // (phones: only the soft one, which costs next to nothing)
    mesh.visible = true;
    mesh.position.copy(pos);
    mesh.quaternion.copy(q);
    mesh.scale.set(across, tall, 1);
    if (mesh.userData.casts !== casts) {
      mesh.userData.casts = casts;
      mesh.getObjectByName('rig').traverse(o => o.isMesh && (o.castShadow = casts));
    }
    shade(G, true, pos, q, across, size);
  }
  // The soft shadow under a glider on the ground. G keeps it (G.shadow); on: is the glider there?
  function shade(G, on, pos, q, across, size) {
    if (!on) return void (G.shadow && (G.shadow.visible = false));
    if (!G.shadow) ground.add((G.shadow = gShadow.forParked()));
    const { shadow } = G;
    shadow.visible = gShadow.dark > 0.005;
    shadow.material.opacity = gShadow.dark;
    shadow.position.copy(shadowUnder(pos));
    shadow.rotation.set(0, Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x)), 0);
    shadow.scale.set(10.6 * size.x * across, 1, SHADOW_LONG * size.z);
  }
  function hide(i) {
    list[i].mesh.visible = false;
    if (list[i].shadow) list[i].shadow.visible = false;
  }

  // Lend copy i out, wearing what (as dress takes it), to fn(mesh), which may place it; then it is back where it stood, in what it wore
  // (the photos of the gliders for sale, ui/setup-shop.js)
  function lend(i, what, fn) {
    const G = list[i],
      { mesh } = G,
      was = G.what,
      stood = mesh.visible && { pos: mesh.position.clone(), q: mesh.quaternion.clone(), across: mesh.scale.x, tall: mesh.scale.y };
    dress(i, what);
    fn(mesh);
    hide(i);
    if (was) dress(i, was);
    if (stood) place(i, stood.pos, stood.q, stood);
  }

  SW.parked = {
    list,
    init,
    rest,
    dress,
    lend,
    place,
    shade,
    hide,
    asIts,
    // Ultra was switched off: the game's own tubes go back on
    again() {
      for (const G of list) G.saved = G.look = '';
    }
  };
})();
