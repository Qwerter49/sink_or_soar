/* The animation of a launch that goes wrong (docs/LAUNCH-OUTCOMES.md, section 6), drawn on top of the physics. sim/launch-trouble.js moves the glider
   (S.pos, S.q) and says what is going on in S.trouble; nothing here is read by the flying.
   What is added, by the kind of trouble:
     the wing     rocks when it hangs stalled (N1, N2, N4); its low tip is held exactly on the place where it drags (S.trouble.tip); where it has hit
                  the hill nose and leading edge first, the tail goes on up and over (the half cartwheel of N3 and W3); thrown back onto the launch (N4)
                  it bounces once
     the sail     slack and flapping until it fills again (slack(), for moveSail in render/glider-model.js)
     the pilot    stumbles, is pulled off the feet, pedals in the air, is thrown to one side of the control frame, ends on the knees (pose(), for
                  render/pilot-pose.js)
     the ground   dust where the tip drags, leaves where it brushes a tree
     the sound    the scrape of the tip, the sail thundering and filling with a snap (audio/sound-engine.js)
     the camera   lets go of the glider and films from out in front of the launch, a little on the high wing's side, so that the launch, the hill
                  under it and the whole turn back into it are in the picture (camOn(), camera())
   To change: ROCK, SLACK, PILOT, END, CAM.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: sim/launch-trouble.js (S.trouble), sim/flight-state.js, render/glider-model.js (glider, rig), render/crash-fx.js (CRASH), render/wing-shape.js,
     render/camera.js (easeFov), input/input-state.js (camLook), audio/sound-engine.js, util/util.js, THREE (three.js r128, loaded from index.html).
   Used by: app/main-loop.js, sim/launch-stance.js, render/glider-model.js, render/camera.js, render/crash-fx.js. */
'use strict';
SW.launchFall = (() => {
  const { smooth } = SW.util,
    RAD = Math.PI / 180;

  /* How the stalled wing rocks from side to side: [deg each way, times a second]. */
  const ROCK = { N1: [5, 1.1], N2: [5, 1.4], N4: [15, 1.1] };
  /* How far the back edge of the sail flaps, m (a Falcon's in a stall: 0.05), while it is not full. */
  const SLACK = { N1: 0.05, N2: 0.045, N3: 0.04, W3: 0.035, N4: 0.09 };
  const PILOT = {
    stumble: 0.25, // s: a trip is at its deepest; it is over after...
    up: 0.6, // ...s
    stoop: 0.35, // 0..1 of a stumble: bent under a wing whose tip drags
    out: 0.42, // m: how far the pilot swings out to the side of the control frame, at most
    lean: 0.5, // rad: and how far the body leans over with that
    pulled: 0.3 // s into the pivot: the pilot is pulled off the feet
  };
  const END = {
    over: [28, 24], // deg: how far up the tail stands where the nose has hit: always, and more with `size`
    takes: 0.55, // s
    leans: 22, // deg: onto the low wing
    nose: 1.5, // m ahead of the glider's middle: what it turns about
    bounce: [0.35, 0.35] // m, s: the one bounce of a glider thrown back onto the launch
  };
  const CAM = {
    kinds: ['N3', 'N4', 'W3', 'W4'], // the ones where the glider is lost; in the others the view stays as it is
    stays: 0.3, // s: where it is, at first
    ease: 1.2, // s: to its place
    holds: 1.4, // s after it has hit something, before the crash camera takes over (render/crash-fx.js)
    far: { N3: 24, W3: 24, N4: 15, W4: 14 }, // m from the glider
    high: 22 * RAD,
    most: 65 * RAD,
    round: 125 * RAD, // from straight behind the launch, toward the high wing's side: out in front of the hill
    nearer: 0.65, // x as far, once it lies still
    over: 3, // m over the launch, at least, while it goes round
    launch: 0.3, // how much of the way back to the launch it looks
    fov: 58,
    back: 0.9 // s: it flies again, and the view goes back behind the glider
  };

  const K = {
    on: false, // there is trouble, or was until the pilot stands on the launch again
    kind: '',
    t: 0, // s, as drawn: since the kind of now began
    all: 0, // s since the trouble began
    down: 0, // s since it hit something
    rock: 0, // 0..1: how much of the rocking is there
    phase0: 0, // where the rocking starts, so that no two launches rock alike
    slack: 0,
    end: 0, // 0..1: the half cartwheel
    pinned: 0, // 0..1: the tip is held on its place
    dust: 0, // s until the next dust
    noise: 0,
    leaves: false,
    out: 0, // m to the right: the pilot in the control frame
    vOut: 0,
    stumble: 0,
    pedal: 0,
    knees: 0,
    cam: -1, // s since the camera took over; -1: it has not
    camBack: 0 // s since it flies again
  };
  const POSE = { stumble: 0, pedal: 0, aside: 0, roll: 0, knees: 0 },
    NONE = Object.freeze({ ...POSE });
  const _q = new THREE.Quaternion(),
    _end = new THREE.Quaternion(),
    _lies = new THREE.Quaternion(),
    _eu = new THREE.Euler(),
    _a = new THREE.Vector3(),
    _b = new THREE.Vector3(),
    _tip = new THREE.Vector3(),
    ALONG = new THREE.Vector3(0, 0, 1),
    ACROSS = new THREE.Vector3(1, 0, 0),
    home = new THREE.Vector3(), // where it began: the launch
    way = new THREE.Vector3(), // the way the launch faces, level
    from = new THREE.Vector3(),
    fromQ = new THREE.Quaternion(),
    spot = new THREE.Vector3(),
    aim = new THREE.Vector3(),
    onWay = new THREE.Vector3(),
    start = { az: 0, el: 0, far: 0 }; // where the camera was when it took over, round what it looks at
  let high = CAM.high;

  const ease = (now, to, dt, rate) => now + (to - now) * (1 - Math.exp(-dt * rate));
  const sound = name => SW.audio && SW.audio[name];

  function reset() {
    Object.assign(K, { on: false, kind: '', t: 0, all: 0, down: 0, rock: 0, slack: 0, end: 0, pinned: 0, dust: 0, noise: 0, leaves: false }); // prettier-ignore
    Object.assign(K, { out: 0, vOut: 0, stumble: 0, pedal: 0, knees: 0, cam: -1, camBack: 0 });
    Object.assign(POSE, NONE);
  }
  function begin() {
    reset();
    K.on = true;
    K.phase0 = Math.random() * 6.28;
    home.copy(S.pos);
    way.set(S.heading.x, 0, S.heading.z).normalize();
  }

  // How a glider lies that went into the hill nose first: the way it pointed, the tail up and over, leaning on the low wing.
  function lies(T, out) {
    _eu.setFromQuaternion(S.q, 'YXZ');
    _eu.set(-(END.over[0] + END.over[1] * T.size) * RAD, _eu.y, -(T.side || 1) * END.leans * RAD, 'YXZ');
    return out.setFromEuler(_eu);
  }
  // Where a wingtip of the glider as it is drawn now is, in the world.
  function tipAt(g, side, out) {
    return out
      .set(side * SW.wing.HALF * rig.scale.x, 0.05, 1.55 * rig.scale.z)
      .add(rig.position)
      .applyQuaternion(g.quaternion)
      .add(g.position);
  }
  // Turns the drawn glider by q (in its own frame) about the place `at` of its own frame.
  function turnAbout(g, q, at) {
    _a.copy(at).applyQuaternion(g.quaternion);
    g.quaternion.multiply(q);
    g.position.add(_a).sub(_b.copy(at).applyQuaternion(g.quaternion));
  }

  /* Every picture, once the glider is where the physics has it (app/main-loop.js). dt: s of the game. */
  function draw(g, dt) {
    const T = S.trouble;
    if (!T) {
      if (K.on) reset();
      return;
    }
    if (!K.on) begin();
    if (state === 'paused') dt = 0;
    if (T.kind !== K.kind) {
      K.kind = T.kind;
      K.t = 0;
    }
    K.t += dt;
    K.all += dt; // (kinds follow each other quickly: what swings goes by this clock, and does not start again)
    const air = T.phase === 'air',
      down = T.phase === 'down',
      saved = T.phase === 'saved',
      side = T.side || 1;
    if (saved) K.camBack += dt;
    K.down = down ? K.down + dt : 0;

    /* The tip that drags stays on its place, whatever the rest does. (The physics turns about it already: this takes out what is left.) */
    K.pinned = ease(K.pinned, T.tip ? 1 : 0, dt, T.tip ? 30 : 8);
    if (T.tip && K.pinned > 0.01) {
      _a.copy(T.tip).sub(tipAt(g, side, _tip));
      if (_a.length() > 1.2) _a.setLength(1.2);
      g.position.addScaledVector(_a, K.pinned);
    }

    /* A stalled wing rocks. */
    const R = ROCK[T.kind];
    K.rock = ease(K.rock, R && air ? 1 : 0, dt, R && air ? 5 : 3);
    if (K.rock > 0.01) {
      const [deg, hz] = R || ROCK.N2;
      g.quaternion.multiply(_q.setFromAxisAngle(ALONG, K.rock * deg * RAD * Math.sin(K.phase0 + K.all * hz * 6.283)));
    }

    /* Where it ends. Nose and leading edge into the hill: the tail goes on, up and over. (A glider that broke is crash-fx.js's, from wreck() on.) */
    const nosedIn = down && ['N3', 'W3'].includes(T.kind) && !CRASH.wreck;
    K.end = nosedIn ? Math.min(1, K.end + dt / END.takes) : down ? K.end : 0;
    if (K.end > 0) {
      // about its nose, to where it lies: nose in, tail up, on the low wing
      _q.copy(g.quaternion)
        .conjugate()
        .multiply(_end.copy(g.quaternion).slerp(lies(T, _lies), 1 - (1 - K.end) ** 3));
      turnAbout(g, _q, _a.set(0, -0.3, -END.nose));
    }
    if (down && T.kind === 'N4' && K.down < END.bounce[1] && !CRASH.wreck)
      g.position.y += END.bounce[0] * Math.sin((K.down / END.bounce[1]) * Math.PI);

    /* The sail. */
    const loose = down || saved ? 0 : T.kind === 'N1' ? (K.t < 1.2 ? 1 : 0) : T.kind === 'N2' ? (air && K.t > 0.9 ? 1 : 0.3) : 1,
      slack = (SLACK[T.kind] || 0) * loose;
    if (K.slack > 0.03 && slack < 0.01 && !down && sound('sailSnap')) SW.audio.sailSnap(); // it fills
    K.slack = slack > K.slack ? ease(K.slack, slack, dt, 6) : slack;

    /* Dust and noise where the tip drags; leaves where it brushes a tree; the sail thundering. */
    K.dust -= dt;
    K.noise -= dt;
    if (T.tip && K.dust <= 0 && dt > 0) {
      K.dust = 0.11;
      CRASH.puff(_a.copy(T.tip).setY(T.tip.y + 1), 0.04 + 0.08 * T.size, 0xc9bda6);
    }
    if (T.tip && K.noise <= 0 && dt > 0) {
      K.noise = 0.16;
      if (sound('scrape')) SW.audio.scrape(0.5 + 0.5 * T.size);
    }
    if (T.kind === 'N4' && !down && K.noise <= 0 && dt > 0) {
      K.noise = 0.2 + 0.1 * Math.random();
      if (sound('thunder')) SW.audio.thunder(0.6 + 0.4 * T.size);
    }
    if (T.kind === 'W1' && air && !K.leaves && K.t > 0.35 && E.treeClear && E.treeClear(tipAt(g, side, _tip)) < 5) {
      K.leaves = true;
      CRASH.puff(_a.copy(_tip).setY(_tip.y + 1), 0.35, 0x4f6b2f);
    }

    /* The pilot. */
    const pivot = T.kind === 'W3' && !air && !down,
      hooked = air && ['N3', 'W3'].includes(T.kind),
      // to the high side round the tip that has caught and when leaving banked (that is where the weight goes); to the low side once it falls
      out = pivot ? -side * smooth(0, PILOT.pulled, K.t)
        : hooked ? side
        : T.kind === 'W1' && air ? -side * (1 - smooth(1, 1.8, K.t)) * (0.5 + 0.5 * T.size)
        : T.kind === 'N4' && down ? side
        : 0, // prettier-ignore
      trip = T.kind === 'trip' ? smooth(0, PILOT.stumble, K.t) * (1 - smooth(PILOT.stumble, PILOT.up, K.t)) * (0.5 + 0.5 * T.size) : 0,
      stumble = Math.max(trip, T.kind === 'W2' ? PILOT.stoop : 0),
      pedal = (air && ['N2', 'N4'].includes(T.kind)) || (pivot && K.t > PILOT.pulled) ? 1 : 0,
      knees = down && T.kind === 'W4' ? 1 : 0;
    for (let left = dt; left > 1e-6;) {
      const h = Math.min(1 / 120, left);
      left -= h;
      const w = hooked || pivot ? 9 : 6; // (a swing on the strap, a little loose)
      K.vOut += (w * w * (out * PILOT.out - K.out) - 2 * 0.55 * w * K.vOut) * h;
      K.out += K.vOut * h;
    }
    K.stumble = ease(K.stumble, stumble, dt, 18);
    K.pedal = ease(K.pedal, pedal, dt, 8);
    K.knees = ease(K.knees, knees, dt, 5);
    POSE.stumble = K.stumble;
    POSE.pedal = K.pedal;
    POSE.knees = K.knees;
    POSE.aside = K.out;
    POSE.roll = (-K.out / PILOT.out) * PILOT.lean;
  }

  /* ---------- For the others ---------- */
  // 0..1: how much the wing's own sway about the control bar is left (sim/launch-stance.js drawWing): none while a tip is on the ground.
  const sways = () => 1 - K.pinned;
  // m: how far the sail's back edge flaps now, on any glider (render/glider-model.js moveSail).
  const slack = () => (K.on ? K.slack : 0);
  // What the pilot does because of it (render/pilot-pose.js step, I.trouble), or nothing.
  const pose = () => (K.on ? POSE : NONE);
  /* A glider that broke on the ground (render/crash-fx.js wreckStart): the wreck W goes on from where the fall is drawn, does not slide off along the
     ground, and where the nose went in first it ends with the tail up and over. */
  function wreck(W) {
    const T = S.trouble;
    if (!T || !K.on) return;
    W.p0.copy(glider.position);
    W.q0.copy(glider.quaternion);
    W.p1.lerp(W.p0, 0.7).setY(W.p1.y);
    if (['N3', 'W3'].includes(T.kind)) {
      lies(T, W.q1);
      W.p1.y += Math.sin((END.over[0] + END.over[1] * T.size) * RAD) * END.nose * 0.6; // (the middle is that much higher when it stands on its nose)
      W.dur = END.takes;
    }
  }

  /* ---------- The camera ---------- */
  const watched = () => {
    const T = S.trouble;
    return !!T && K.on && (CAM.kinds.includes(T.kind) || (K.cam >= 0 && T.phase !== 'saved'));
  };
  // True while this file has the camera: from the moment the glider is lost until the crash camera takes it, or it flies again and the view is back.
  function camOn() {
    const T = S.trouble;
    if (!T || !K.on || typeof state === 'undefined' || !['launch', 'flying', 'crashed'].includes(state)) return false;
    if (T.phase === 'saved') return K.cam >= 0 && K.camBack < CAM.back;
    if (T.phase === 'down' && CRASH.camOn() && K.down > CAM.holds) return false;
    return watched();
  }
  const turned = () => -(camLook.yawS || 0);
  function place(az, el, far) {
    return spot.set(
      aim.x + Math.sin(az + turned()) * far * Math.cos(el),
      aim.y + far * Math.sin(el),
      aim.z + Math.cos(az + turned()) * far * Math.cos(el)
    );
  }
  // Clear of the ground and the trees, there and on the way to the glider (as render/breakup-cam.js)
  function free() {
    for (const k of [0, 0.35, 0.65]) {
      onWay.copy(spot).lerp(aim, k);
      if (onWay.y < E.groundAt(onWay.x, onWay.z) + 2 || E.treeClear(onWay) < 4 - 5 * k) return false;
    }
    return true;
  }
  function camera3(dt) {
    const T = S.trouble,
      side = T.side || 1;
    // (the glider as it is drawn: a wreck slides on from where the flight ended)
    aim.copy(glider.position).lerp(home, CAM.launch * smooth(40, 15, S.pos.distanceTo(home)) * (1 - 0.6 * smooth(0, 1, K.down)));
    if (K.cam < 0) {
      K.cam = 0;
      // where the view is now, as a place on a ball round what it will look at: it goes round the glider to its new place, not through it
      from.copy(camera.position).sub(aim);
      start.far = Math.max(6, from.length());
      start.az = Math.atan2(from.x, from.z);
      start.el = Math.asin(clamp(from.y / start.far, -1, 1));
      fromQ.copy(camera.quaternion);
      high = CAM.high;
    }
    K.cam += dt;
    // out in front of the launch, on the high wing's side: the glider turns away from it, so it is seen from above and then from the front
    const to = Math.atan2(-way.x, -way.z) + side * CAM.round,
      far = (CAM.far[T.kind] || CAM.far[T.was] || 20) * lerp(1, CAM.nearer, smooth(0, 1.5, K.down)),
      k = smooth(CAM.stays, CAM.stays + CAM.ease, K.cam),
      az = start.az + k * (((((to - start.az) % 6.2832) + 9.4248) % 6.2832) - 3.1416); // (the short way round)
    let el = CAM.high;
    while (place(to, el, far) && !free() && el < CAM.most) el += 7 * RAD;
    high = ease(high, el, dt, 2);
    place(az, clamp(lerp(start.el, high, k) - (camLook.pitS || 0), 2 * RAD, 80 * RAD), lerp(start.far, far, k));
    // (on its way round it stays over the launch: the glider drops below the edge, and the view would follow it through the ramp)
    spot.y = Math.max(spot.y, E.groundAt(spot.x, spot.z) + 2, home.y + CAM.over - 60 * smooth(0.55, 1, k));
    if (T.phase === 'saved') {
      // back to behind the glider, where the chase view picks it up
      _a.copy(S.pos)
        .addScaledVector(S.vdir, -10.5)
        .setY(S.pos.y + 2.8);
      spot.lerp(_a, smooth(0, CAM.back, K.camBack));
    }
    camera.up.set(0, 1, 0);
    camera.position.copy(spot);
    camera.lookAt(aim);
    if (k < 1) camera.quaternion.copy(fromQ.slerp(camera.quaternion, 1 - Math.exp(-dt * 5)));
    easeFov(CAM.fov, dt);
  }

  return { draw, sways, slack, pose, wreck, camOn, camera: camera3, reset, ROCK, SLACK, PILOT, END, CAM };
})();
