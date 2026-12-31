/* Golden Hour: the keys, and the helping hand. A first-time player on the keys has enough to do with left and right, so:
     - the turn keys answer at once and let go at once. The classic game moves the bar as an arm would (it is still coming back two seconds
       after the key is let go, and the glider turns on); here the bar is at the key's side in a quarter of a second and back in the middle
       in an eighth. (The classic "bank held" for the keys, input/key-bank.js, is off in this mode as well: golden/flight.js.)
     - up and down move the bar only part of the way (cfg.assist.keyUp, keyDown), so that Up is a climb and not a loop
   and while the bar is let go:
     - the wings level
     - it holds the trail's height, a little pulled in, so that it flies fast and turns well, and a boost does not climb into the sky
     - (the next two only while somebody is steering: after cfg.assist.idle s with no touch of the controls at all the hand lets go
       of the turn and the height, and the glider flies straight on wherever it points. Any touch brings the hand back)
     - the glider is kept near the trail, not flown along it: while the next lights are nearly ahead (cfg.assist.free degrees off the nose)
       the way is the player's, and it flies straight on. Further off, it eases back until they are. The lights themselves are the
       player's to fly to. The hand gets weaker and its limits wider from camp to camp (cfg.assist.stages, free)
   Any input on an axis takes that axis back at once, and gets all of it: the hand only helps a bar that is let go. cfg.assist says how much
   (line and height: 0 is none).
   SW.golden.assist, for the HUD and the tests:
     to      { x, y, z }: where the trail goes from here
     turn    rad that it is to the right of the nose (- = to the left)
     far     m to it
     lost    the trail is behind, or far off to the side: the HUD points the way (hud.js). It takes half a second to come on and a third to
             go, and stays off inside a thermal, which is flown in circles
     back    it is behind: "turn around"
     roll, pitch   what the hand adds to the bar now
     idle    s since the player last touched the controls; hand: 0 .. 1, how much of the turn and height help is there
   It wraps readInput (input/devices.js) and loads before golden/bot.js, whose pilot takes the bar over altogether.
   Uses: golden/core.js, course.js, rules.js, input/devices.js (readInput, keys, invertPitch), input/input-state.js, sim/flight-state.js (S),
     sim/wingover.js (WO). Used by: golden/hud.js. */
'use strict';
(() => {
  const GH = SW.golden,
    cfg = GH.cfg,
    { clamp, smooth } = SW.util;
  const A = (GH.assist = { to: { x: 0, y: 0, z: 0 }, turn: 0, far: 0, lost: false, back: false, roll: 0, pitch: 0, idle: 0, hand: 1 });
  const _p = {},
    _r = new THREE.Vector3(),
    _u = new THREE.Vector3();
  let from = 0, // the first light that may still be ahead
    mineR = 0, // what the hand added to the bar at the last picture
    mineP = 0,
    keyR = 0, // where the keys have the bar, -1 .. 1
    keyP = 0,
    offR = 0, // s that the player has let the roll (the pitch) of the bar go
    offP = 0,
    lostT = 0, // 0 .. 1: how sure it is that the trail is lost
    saidT = -99, // run s at which "nobody is steering" was last said
    work = 0; // s of real steering lately: it falls while the bar is let go (cfg.assist.work, workFall)
  GH.on('runStart', () => {
    from = 0;
    mineR = mineP = keyR = keyP = lostT = 0;
    offR = offP = 1; // (a run starts with the hand on: the first lights are caught with no key down)
    A.lost = A.back = false;
    A.idle = 0;
    A.hand = 1;
    saidT = -99;
    work = cfg.assist.work + 0.5;
  });

  // Where the trail goes: the middle of the next few lights that are still there, or a point beside the rim where there are none.
  function ahead() {
    const C = GH.course,
      run = GH.run,
      L = C.lights,
      K = cfg.assist,
      T = A.to;
    while (from > 0 && L[from - 1].s > run.at + K.near) from--; // (flown back: the lights behind count again)
    while (from < L.length && L[from].s < run.at + K.near) from++;
    let n = 0,
      x = 0,
      y = 0,
      z = 0;
    for (let i = from; i < L.length && L[i].s < run.at + K.reach && n < K.lights; i++) {
      const l = L[i];
      if (l.taken) continue;
      x += l.x;
      y += l.y;
      z += l.z;
      n++;
    }
    if (n) {
      T.x = x / n;
      T.y = y / n;
      T.z = z / n;
    } else {
      C.at(Math.min(C.len, run.at + 220), _p);
      T.x = _p.x + _p.nx * K.out;
      T.y = _p.y + K.up;
      T.z = _p.z + _p.nz * K.out;
    }
    return T;
  }
  // Is the glider in a thermal's column, or right beside it?
  function inThermal(p) {
    for (const t of GH.course.thermals) if (Math.abs(t.s - GH.run.at) < 1500 && Math.hypot(p.x - t.x, p.z - t.z) < t.r * 1.3) return true;
    return false;
  }
  // One axis of the bar on the keys: toward the key at `into` a second, back to the middle (or over to the other side) at `back` a second.
  const toKey = (v, key, into, back, dt) =>
    v + clamp(key - v, -(key < v && v > 0 ? back : into) * dt, (key > v && v < 0 ? back : into) * dt);

  const real = readInput;
  readInput = dt => {
    // (the game's own filter of the bar runs on the player's part alone)
    input.roll -= mineR;
    input.pitch -= mineP;
    real(dt);
    mineR = mineP = 0;
    if (!GH.arcade || GH.phase !== 'run' || state !== 'flying' || !GH.course) {
      A.roll = A.pitch = keyR = keyP = lostT = 0;
      A.lost = A.back = false;
      return;
    }
    const K = cfg.assist,
      run = GH.run;
    // the keys, taken as they are
    if (input.kb) {
      const flip = typeof invertPitch !== 'undefined' && invertPitch ? -1 : 1,
        kr = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0),
        kp = ((keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0)) * flip;
      keyR = toKey(keyR, kr, K.keyIn, K.keyBack, dt);
      keyP = toKey(keyP, kp > 0 ? K.keyDown : kp < 0 ? -K.keyUp : 0, K.keyInP, K.keyBack, dt);
      input.roll = keyR;
      input.pitch = keyP;
    } else keyR = keyP = 0;

    const p = S.pos,
      T = ahead(),
      h = Math.hypot(S.vdir.x, S.vdir.z) || 1,
      hx = S.vdir.x / h,
      hz = S.vdir.z / h,
      dx = T.x - p.x,
      dz = T.z - p.z,
      d = Math.hypot(dx, dz) || 1;
    A.turn = Math.atan2(hx * dz - hz * dx, hx * dx + hz * dz);
    A.far = d;
    // the arrow: on after half a second of it, off after a third without, and not while a thermal is flown
    const off = Math.abs(A.turn) > K.arrow * DEG && d > 50 && !inThermal(p) && !(run.safeT > 0); // (not right after a crash either)
    lostT = clamp(lostT + (off ? dt / 0.5 : -dt / 0.35), 0, 1);
    A.lost = A.lost ? lostT > 0 : lostT >= 1;
    A.back = A.lost && Math.abs(A.turn) > (A.back ? 95 : 120) * DEG;
    offR = Math.abs(input.roll) < K.dead ? offR + dt : 0;
    offP = Math.abs(input.pitch) < K.dead ? offP + dt : 0;
    // the hand comes back for a player who steers, not for a tap on a key now and then
    const steers = !(offR && offP);
    work = clamp(work + (steers ? dt : -K.workFall * dt), 0, K.work + 0.5);
    if (!steers) A.idle += dt;
    else if (work >= K.work) A.idle = 0;
    A.hand = smooth(K.idle + K.idleEase, K.idle, A.idle);
    // (said twice a minute at most, and not where a camp's pay is on the screen)
    if (
      A.idle > K.idle + K.idleEase + 1 &&
      run.t - saidT > 30 &&
      !(run.daylight <= 0) &&
      !GH.course.camps.some(c => c.s - run.s > -200 && c.s - run.s < 300)
    ) {
      saidT = run.t;
      GH.toast('NOBODY IS STEERING · ' + (SW.PHONE ? 'TILT TO FLY' : '← → TO FLY'), 'info', 3);
    }
    if (WO.on || S.rolling || S.upright) {
      A.roll = A.pitch = 0;
      return; // (a wingover or a roll is the player's own)
    }
    const kLevel = smooth(0.02, 0.1, offR), // (the wings level at once)
      stage = Math.min(run.camp, K.stages.length - 1),
      kR = A.hand * K.line * K.stages[stage] * smooth(K.wait, K.wait + K.ease, offR), // (the turn back comes in after a moment)
      kP = A.hand * K.height * smooth(K.wait, K.wait + K.ease, offP);
    if (kLevel > 0) {
      // a gentle bank toward the trail, by how far it is outside what is left to the player; a firm one when it is well off the nose
      const most = (K.bank + (K.bankLost - K.bank) * smooth(35 * DEG, 80 * DEG, Math.abs(A.turn))) * DEG,
        over = Math.sign(A.turn) * Math.max(0, Math.abs(A.turn) - K.free[stage] * DEG),
        want = kR * clamp(over * K.gain, -most, most);
      _r.set(1, 0, 0).applyQuaternion(S.q);
      _u.set(0, 1, 0).applyQuaternion(S.q);
      const bank = Math.atan2(-_r.y, _u.y);
      mineR = kLevel * clamp(want / GL.bankMax + (want - bank) * 1.1, -1, 1);
    }
    if (kP > 0) {
      // pulled in a little, more when the trail is below the glide and less (down to pushed out) when it is above
      const slope = (T.y + K.over - p.y) / Math.max(90, d);
      mineP = kP * clamp(K.pull - slope * K.slope, -0.45, 0.9);
    }
    input.roll = clamp(input.roll + mineR, -1, 1);
    input.pitch = clamp(input.pitch + mineP, -1, 1);
    A.roll = mineR;
    A.pitch = mineP;
  };
})();
