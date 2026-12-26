/* Pictures of your own arms and shoulders in the helmet cam (src/render/own-body.js), on any graphics level: at trim, pulled in, pushed out hard,
   banking, looking down and to the sides, over to the vario, standing on the ramp and in the flare; and the same push-out from the chase cam.
   Run: xvfb-run -a node arms.cjs <game folder> <picture folder> [level] [glider] [only] [side]
     level    max, ultra, high (if you name none), low or phone
     glider   falcon, sport (if you name none) or rx
     only     names of pictures with commas between, such as push-hard,down (they are below); on Max every picture takes a while
     side     the word side: each moment from the side too, with the camera's place in the head marked
   (set up: PLAYTEST.md). Uses: playtest.cjs, look.cjs. */
'use strict';
const { start } = require('./playtest.cjs'),
  { launch, land, freeFlight } = require('./look.cjs');
const [root, out, level = 'high', glider = 'sport', names = '', sides = ''] = process.argv.slice(2),
  phone = level === 'phone',
  only = names ? names.split(',') : null,
  wanted = what => !only || only.includes(what);

(async () => {
  const P = start({
    root,
    out,
    width: 960,
    height: 540,
    gfx: phone ? 'phone' : 'full',
    level: phone ? null : level,
    seed: 3,
    saved: { glider, windLevel: 1, cam: 'helmet' }
  });
  if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));
  /* A picture through the helmet cam; and with `sides`, the same moment from the side, with the camera's place in the head marked (red) and the edges of its
     view (yellow): the pilot inside and outside are one and the same. */
  P.run(`var markEye = on => {
    if (!markEye.g) {
      const g = (markEye.g = new THREE.Group()), see = { depthTest: false, transparent: true, fog: false };
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff2010, ...see })));
      g.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)),
        new THREE.LineBasicMaterial({ color: 0xffe020, ...see })));
      for (const o of g.children) o.renderOrder = 999;
      scene.add(g);
    }
    const g = markEye.g, a = g.children[1].geometry.attributes.position, t = Math.tan((camera.fov * DEG) / 2) * 1.1;
    a.array.set([0, 0, 0, 0, t, -1.1, 0, 0, 0, 0, -t, -1.1]);
    a.needsUpdate = true;
    g.position.copy(camera.position);
    g.quaternion.copy(camera.quaternion);
    g.visible = on;
  }`);
  const SIDE = { at: [3.1, -1.1, 0.35], look: [0, -1.25, 0.3], fov: 36 },
    AHEAD = { at: [0.5, -1.3, 4.2], look: [0, -1.25, 0], fov: 36 }; // (in a bank the wing hides the pilot from the side)
  const shot = (what, view) => {
    if (!wanted(what)) return;
    P.shot([level, glider, what].join('-'), view);
    if (!sides || view) return;
    P.run('markEye(true); setPilotSelfVisible(true); updatePilot(performance.now() / 1000)');
    P.shot([level, glider, what, 'side'].join('-'), /shift|bank/.test(what) ? AHEAD : SIDE);
    P.run('markEye(false); setPilotSelfVisible(false)');
  };

  // On the ramp and the run
  if (wanted('ramp') || wanted('run')) {
    await freeFlight(P);
    shot('ramp');
    console.log('Launch: ' + launch(P, i => i === 20 && shot('run')));
  }

  // In the air. heldBar: the bar, held where it is told to (pitch: -1 pushed out .. 1 pulled in) with the head turned (yaw, pit: -1..1), on top
  // of the keys.
  P.tick(0.1);
  P.run(`var heldBar = null, keysInput = readInput;
    readInput = dt => {
      keysInput(dt);
      if (!heldBar) return;
      input.pitch = lerp(input.pitch, heldBar.pitch, Math.min(1, dt * 8));
      input.roll = lerp(input.roll, heldBar.roll, Math.min(1, dt * 8));
      Object.assign(camLook, { mouse: true, yaw: heldBar.yaw, pit: heldBar.pit });
    };
    camMode = 'helmet'; startAirborne('l2000')`);
  P.tick(0.5);
  P.down('Space'); // let go of the tug
  P.up('Space');
  P.tick(1);
  const hold = (pitch = 0, roll = 0, yaw = 0, pit = 0) => P.run(`heldBar = { pitch: ${pitch}, roll: ${roll}, yaw: ${yaw}, pit: ${pit} }`);
  // The bar at trim for a while, then held as `how` says for some seconds, with a key (Q or E: the look at the vario); then the picture.
  const picture = (what, how, seconds, key, view) => {
    if (!wanted(what)) return;
    hold();
    P.tick(3);
    hold(...how);
    if (key) P.down(key);
    P.tick(seconds);
    shot(what, view);
    if (key) P.up(key);
  };
  picture('trim', [0], 1);
  picture('pulled-half', [0.5], 1.5);
  picture('pulled-in', [1], 1.5);
  picture('push-start', [-1], 0.35); // (the nose on its way up: the view lags farthest behind the wing)
  picture('push-hard', [-1], 0.8);
  picture('push-bank', [-1, 1], 0.8);
  // Out hard from full speed: the nose goes up fastest and the arms have the most to do.
  if (wanted('zoom')) {
    hold(1);
    P.tick(4);
    hold(-1);
    P.tick(0.6);
    shot('zoom');
  }
  picture('shift-left', [0, -1], 0.8);
  picture('shift-right', [0, 1], 0.8);
  picture('down', [0, 0, 0, -1], 1.5);
  picture('down-in', [1, 0, 0, -1], 1.5);
  picture('down-push', [-1, 0, 0, -1], 1);
  picture('left', [0, 0, -0.8, -0.6], 1.5);
  picture('right', [0, 0, 0.8, -0.6], 1.5);
  P.run("SW.vario.side = 'left'");
  picture('vario-left', [0], 1.2, 'KeyQ');
  picture('vario-left-half', [0.5], 1.5, 'KeyQ');
  picture('vario-left-in', [1], 1.5, 'KeyQ');
  picture('vario-left-push', [-1], 1.2, 'KeyQ');
  P.run("SW.vario.side = 'right'");
  picture('vario-right', [0], 1.2, 'KeyE');
  P.run("SW.vario.side = 'left'; camMode = 'chase'");
  picture('chase-push', [-1], 0.8, null, { at: [1.9, -1.1, 0.9], look: [0, -1.6, 0.4], fov: 50 });
  P.run("camMode = 'helmet'; heldBar = null");

  // Final and the flare
  if (wanted('final') || wanted('flare')) {
    P.run('skipToFinal()');
    P.tick(0.5);
    let final = false,
      flare = false;
    console.log(
      'Landing: ' +
        land(P, 2.2, agl => {
          if (!final && agl < 9) ((final = true), shot('final'));
          if (!flare && agl < 1.3) ((flare = true), shot('flare'));
        })
    );
  }
})();
