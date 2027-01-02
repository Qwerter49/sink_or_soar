/* Balancing the glider before and during the launch run (docs/LAUNCH-PLAN.md).
   Two angles are held with the bar from the moment you stand on launch, and go on into the run as they are when it starts:
     S.lA  the nose, deg over the launch attitude. With no pressure on the bar it floats up, further in more wind; holding the bar in brings it down
     S.lB  the bank, deg, + = right wing down. In calm air the wing sinks slowly to one side and then the other. Wind steadies it, but every gust lifts
           one side, and a crosswind the side it comes from
   How it works:
     reset()      you step onto the launch: the wing as it is with no hands on the bar
     hold(dt)     standing, every step
     begin()      the run starts
     running(dt)  every step of it, and of the flight after it
     levelling()  the way a phone is held is still becoming level; levelAgain(): once more
     lift(q)      deg: how high the nose floats with q of the flying air over the wing, before the bar
     bar(pitch)   deg: how far the bar brings it down (pushed out: up)
     sway()       deg: how far the wing leans by itself now
     slowed()     the feet leave the ground: m/s lost by a nose that was too high
     dive(p)      the first moments in the air: how much of the launch dive is flown, and how much a held bar deepens it
     mush()       m/s more sink after the bar was let go too soon
     need()       the bar that holds the nose level now; a held pull-in key goes there
     cue()        what is wrong now, in words, or ''
     drawWing(glider), drawPilot(body)  the wing sways about the control bar; the pilot stays upright
     view(q)      the glider's attitude for the camera: most of the balancing taken out, so that the wing moves and the world does not
   To change: NOSE, SWAY, MOVES, DOWN, AIR.
   Uses: util/util.js, THREE (three.js r128, loaded from index.html); once the game runs: sim/launch.js (LW, LCYC, launchWK, staysUpright), sim/wind.js (wind),
     sim/flight-state.js (S, V_STALL), input/input-state.js, input/devices.js (calibrate, keyHold), sim/vg.js.
   Used by: sim/launch.js, sim/flight.js, sim/hill-flight.js, input/devices.js, app/main-loop.js, render/camera.js, modes/rivals.js. */
(function () {
  'use strict';
  const { clamp, lerp, smooth } = SW.util,
    RAD = Math.PI / 180;

  const NOSE = {
      floats: [6.5, 13], // deg up with no pressure: in calm air, in very strong wind
      hills: 9, // deg more at the training hills in medium wind: there you have to pull in a lot to cut through it
      run: 5, // deg more once the air over the wing is that of flight
      bar: 26, // deg down for the whole bar: so a quarter of it holds the nose in calm air, half of it in very strong wind
      push: [3, 11], // deg up for the bar pushed all the way out: calm, very strong
      low: -9, // deg: the bar alone brings it no lower (no nosing in)
      gust: 0.8 // deg for each m/s per s that the headwind is building
    },
    SWAY = {
      calm: 8, // deg to a side, in calm air: enough that it has to be levelled before the run
      calmRun: 0.5, // the share of that on the run
      steady: [0.4, 3.6], // m/s of headwind: from the first the wing sways less, from the second hardly at all
      rest: 0.12, // the share of it that is always left
      gust: [0, 6, 9, 12, 14], // deg that a gust lifts one side, by wind pick
      running: 0.7, // the share of that on the run, where the crosswind counts for more
      cross: 2.2, // deg for each m/s from the side, standing: enough to feel that the run will need a lean
      bar: 16, // deg for the whole bar, standing
      keeps: [0.75, 0.3] // on the run: how much of a lean stays by itself, and how much more in strong wind
    },
    MOVES = { nose: 6, bank: 6, most: 10 }, // deg/s, and the most bank while standing, deg: slow, whatever the wind does
    HILLS = 0.75, // at the training hills: this share of the sway and the gusts
    AIR = {
      hold: 1.1, // s after the start of the run for which the pressure has to stay on, also past take-off
      free: 5, // deg: a nose up to here costs nothing at take-off...
      cost: 0.55, // ...and m/s for each degree more
      flat: [0, 0.75], // let go too soon: the share of the launch dive that is lost, in calm air and in very strong wind. Without it the speed goes
      mush: 3, // m/s: ...and how fast the wing sinks while it hangs there
      least: [1.25, 1.05], // x stall speed: no slower than this off the ground, in calm air and in very strong wind. Near 1 it stalls
      deeper: [0.6, 2] // s after take-off: a bar still held in begins to deepen the dive, does all of it
    },
    /* At a cliff in High wind and up a wing that stays too far over pulls the pilot a step aside: they set the glider down and begin again. deg, s, and
       how long it then stands still, s. It costs time, no attempt. */
    DOWN = { wind: 3, bank: 8, after: 2, lasts: 3 },
    // The way a phone is held becomes level once it has been held still (deg) for so long after you step onto the launch, or resume there; at the latest after `most`. Real seconds
    LEVEL = { least: 1.2, still: 0.6, within: 3, most: 4 },
    VIEW_S = 1.2, // s after take-off in which the view takes over the wing's own angles
    OFF = { high: 3.5, low: -5.5, bank: 3.5 }, // deg: from here on it is worth a word
    VIEW = { nose: 0.7, bank: 1 }; // the share of the balancing that the camera does not follow

  let over = 0, // s that the wing has been too far over
    down = 0, // s for which the glider still stands on the ground
    off = false, // this flight began with a run (and not in the air, as the tow and the DEV starts do)
    ran = 0, // s since the start of the run
    kept = false, // the pull-in key has been down since before the run
    slack = 0; // 0 .. 1: how much of the launch dive is lost because the bar was let go too soon

  // The day's wind, 0 calm .. 1 very strong, without its gusts: the standing angle goes by it and stays put when a gust comes
  const steadyWK = () => ([0, 0.1, 0.4, 0.8, 1][wind.level] || 0) * SW.day.now.wind;
  const gentle = () => (staysUpright() ? HILLS : 1);

  /* ---------- The nose ---------- */
  const windy = () => (staysUpright() ? smooth(0.12, 0.4, steadyWK()) : 0); // 0 .. 1: how much of the hills' medium wind there is
  // (start.floats: a site's share of it. In smooth wind up a grass slope the nose nearly stays put by itself)
  const lift = q =>
    (lerp(NOSE.floats[0], NOSE.floats[1], Math.min(1, steadyWK())) + NOSE.hills * windy() + NOSE.run * Math.min(q, 1.3)) * ((E.world && E.world.start.floats) || 1);
  const bar = pitch => (pitch > 0 ? NOSE.bar : lerp(NOSE.push[0], NOSE.push[1], Math.min(1, launchWK()))) * pitch;
  const air = () => (clamp((state === 'launch' ? S.v : 0) + LW.head, 0, 30) / 17) ** 2;
  const need = () => (lift(state === 'ready' ? 0 : air()) - (state === 'flying' ? NOSE.hills * windy() : 0)) / NOSE.bar;
  // The hard pull for the hills' medium wind is still on the bar when the feet leave the ground: 0 .. 1, how much of it flies the glider then
  const eased = () => (off && staysUpright() ? 1 - 0.65 * windy() * smooth(2.6, 0.8, S.airT) : 1);

  /* ---------- The bank ---------- */
  // Which side the gust of this moment lifts, and how much of it there is: the gust of the launch wind (launchWindIn), about one in 22 s, and
  // smaller puffs between them. A gust keeps its side.
  const sideOf = n => (Math.sin(n * 91.7 + LW.ph[3]) < 0 ? -1 : 1);
  function gust(t) {
    const big = t * 0.29 + LW.ph[2],
      small = t * 0.62 + LW.ph[0],
      part = (at, sharp) => Math.pow(Math.max(0, Math.sin(at)), sharp) * sideOf(Math.floor(at / (2 * Math.PI)));
    return clamp(part(big, 10) + 0.55 * part(small, 8), -1, 1) * SW.day.now.gusts * wind.gustK();
  }
  function sway() {
    const t = wind.t,
      ph = LW.ph,
      steadies = E.world.start.steadies || 1, // (smooth wind up a grass slope holds the wing level better than the broken air at a cliff)
      still = 1 - (1 - SWAY.rest / steadies) * smooth(SWAY.steady[0], SWAY.steady[1], Math.max(0, LW.head) * steadies),
      lean = Math.tanh(2 * (0.65 * Math.sin(t * 1.02 + ph[1]) + 0.45 * Math.sin(t * 1.63 + ph[3])));
    return (
      gentle() *
      (SWAY.calm * (state === 'launch' ? SWAY.calmRun : 1) * still * lean +
        (state === 'launch' ? SWAY.running : 1) * SWAY.gust[wind.level] * hiWindK() * gust(t))
    );
  }
  const keeps = () => SWAY.keeps[0] + SWAY.keeps[1] * Math.min(1, launchWK());

  /* ---------- Standing ---------- */
  function reset() {
    ran = slack = over = down = 0;
    off = false;
    levelAgain();
    S.lB = 0;
    S.lA = settling() ? 0 : lift(0);
  }
  // A phone that is still on its way up to where it will be held must not become level half way.
  const phone = { open: true, t: 0, still: 0, roll: 0, pitch: 0 };
  const levelAgain = () => Object.assign(phone, { open: true, t: 0, still: 0, roll: tilt.roll, pitch: tilt.pitch });
  function takeLevel(s) {
    if (!phone.open) return;
    if (SW.careerUi.open()) levelAgain(); // (reading a card, the phone is not held as it will be flown)
    phone.t += s;
    phone.still += s;
    if (Math.max(Math.abs(tilt.roll - phone.roll), Math.abs(tilt.pitch - phone.pitch)) > LEVEL.within)
      Object.assign(phone, { still: 0, roll: tilt.roll, pitch: tilt.pitch });
    calibrate();
    if ((phone.t >= LEVEL.least && phone.still >= LEVEL.still) || phone.t >= LEVEL.most) phone.open = false;
  }
  const levelling = () => phone.open;
  /* Nothing asks for the bar until the phone has its level: the wing stands still and level. Otherwise a pilot tips the phone to bring the nose
     down, that becomes level, and the glider then flies with the bar pushed out. */
  const settling = () => state !== 'launch' && phone.open && steering.by() === 'tilt';
  function hold(dt) {
    takeLevel(dt / simSpeed);
    const go = (now, to, most) => now + clamp((to - now) * 2.5, -most, most) * dt;
    if (settling()) {
      const left = Math.exp(-6 * dt); // (after a pause, or when the first tilt reading comes late, the wing may be off level)
      S.lA *= left;
      S.lB *= left;
      return;
    }
    if (setDown(dt)) {
      S.lA = go(S.lA, 0, MOVES.nose);
      S.lB = go(S.lB, 0, MOVES.bank);
      return;
    }
    S.lA = go(S.lA, Math.max(NOSE.low, lift(0) + NOSE.gust * gentle() * clamp(LW.dHead, 0, 3) - bar(input.pitch)), MOVES.nose);
    S.lB = clamp(go(S.lB, sway() - SWAY.cross * LW.cross + SWAY.bar * input.roll, MOVES.bank), -MOVES.most, MOVES.most);
  }
  // True: the glider stands on the ground for a moment
  function setDown(dt) {
    down = Math.max(0, down - dt);
    const cliff = E.world.start.runLen && !staysUpright() && !SW.launchTrouble.slope() && SW.career.launchEase() === 1;
    over = !down && cliff && wind.level >= DOWN.wind && Math.abs(S.lB) > DOWN.bank ? over + dt : 0;
    if (over > DOWN.after) {
      over = 0;
      down = DOWN.lasts;
      showFlash('SET IT DOWN \u00b7 START AGAIN', 'bad');
    }
    return down > 0;
  }
  // A pull-in key is down, or both hands' keys on the two-hand bar
  const keysIn = () => keyHold.sign.p > 0 || (bar2On() && keyHold.sign.l < 0 && keyHold.sign.rr < 0);
  function begin() {
    ran = slack = 0;
    off = true;
    kept = keysIn();
    phone.open = false;
  }

  /* ---------- Off the ground ---------- */
  const slowed = () =>
    clamp(
      AIR.cost * (S.lA - AIR.free),
      0,
      Math.max(0, S.v - V_STALL * lerp(AIR.least[0], AIR.least[1], Math.max(Math.min(1, launchWK()), windy())))
    );
  // The bar let go in the first moments of the run and the flight adds up; after them it is forgotten again.
  function running(dt) {
    ran += dt;
    if (!keysIn()) kept = false;
    if (ran < AIR.hold) slack = Math.min(1, slack + (dt / 0.7) * clamp(1 - input.pitch / (0.6 * need()), 0, 1));
    else slack *= Math.exp(-dt / 1.8);
  }
  const _dive = { share: 1, deeper: 1 };
  function dive(p) {
    _dive.share = 1 - lerp(AIR.flat[0], AIR.flat[1], Math.min(1, S.lwK || 0)) * slack;
    _dive.deeper = p > 0 ? smooth(AIR.deeper[0], AIR.deeper[1], S.airT) : 1;
    return _dive;
  }

  // m/s more sink, while the wing still suffers from it
  const mush = () => (off && !staysUpright() && !S.missing ? AIR.mush * slack * smooth(5, 3, S.airT) : 0);

  /* ---------- Keys, words, camera ---------- */
  // (At the training hills as long as it has been down since before the run: let go and press again to dive.)
  // A pull-in key held on the launch: the bar comes in to where the nose is level, and stays there until a moment after take-off.
  const keysHold = () =>
    state === 'ready' || state === 'launch' || (state === 'flying' && off && (S.airT < AIR.deeper[0] || (kept && staysUpright())));
  const keyPull = held => (Math.min(1, need() + 0.03) * smooth(0, 0.9, held)) / (1 + 0.4 * vgS.v); // (readInput adds the VG's part)

  function cue() {
    if (settling() && state === 'ready') return 'HOLD THE PHONE STILL';
    if (down && state === 'ready') return 'PICKING IT UP AGAIN';
    if (S.lA > OFF.high) return 'NOSE HIGH \u00b7 HOLD THE BAR IN';
    if (S.lB < -OFF.bank) return 'RIGHT WING HIGH \u00b7 LEAN RIGHT';
    if (S.lB > OFF.bank) return 'LEFT WING HIGH \u00b7 LEAN LEFT';
    return S.lA < OFF.low ? 'NOSE LOW \u00b7 EASE OFF' : '';
  }

  const _e = new THREE.Euler(0, 0, 0, 'YXZ');
  const seen = { x: 0, z: 0 }, // rad: pitch and roll of the view when it was last placed on the launch
    part = { x: 0, z: 0 }; // rad: what was taken out of the wing's
  let handed = false;
  /* True: q was changed. At take-off the view goes on from where it was and takes over the wing's angles within VIEW_S, whatever step the wing
     itself makes there. A pause keeps what it found. */
  function view(q) {
    const standing = state === 'ready' || state === 'launch',
      flying = state === 'flying' && off && S.airT < VIEW_S;
    if (!(standing || flying || state === 'paused')) {
      part.x = part.z = 0;
      return false;
    }
    if (state === 'paused' && !part.x && !part.z) return false;
    _e.setFromQuaternion(q, 'YXZ');
    if (standing) {
      handed = false;
      part.x = -VIEW.nose * 0.7 * S.lA * RAD;
      part.z = VIEW.bank * S.lB * RAD;
      seen.x = _e.x + part.x;
      seen.z = _e.z + part.z;
    } else if (flying) {
      if (!handed) {
        handed = true;
        seen.x -= _e.x; // (from here on: how far the view was from the wing at take-off)
        seen.z -= _e.z;
      }
      const left = 1 - smooth(0, VIEW_S, S.airT);
      part.x = seen.x * left;
      part.z = seen.z * left;
    }
    _e.x += part.x;
    _e.z += part.z;
    q.setFromEuler(_e);
    return true;
  }

  /* ---------- What is drawn ---------- */
  /* Only the wing sways. The pilot stands upright and holds the control bar about where it is, so the glider is drawn turned about the middle of
     the bar (BAR, m in its own frame) and not about the hang point, and the pilot's body is turned back by as much. */
  const BAR = new THREE.Vector3(0, -1.8, -1),
    _level = new THREE.Quaternion(),
    _back = new THREE.Quaternion(),
    _there = new THREE.Vector3(),
    ALONG = new THREE.Vector3(0, 0, 1);
  let rolled = 0; // rad, about the keel: what the pilot does not go along with
  const moved = new THREE.Vector3(); // m: how far the glider is drawn from where it is because of that (no step of the pilot's)
  function drawWing(glider) {
    // (a wingtip on the ground: the glider turns about that and no longer about the bar, src/render/launch-fall.js)
    const share = (state === 'ready' || state === 'launch' ? 1 : state === 'flying' && off ? 1 - smooth(0, 1, S.airT) : 0) * SW.launchFall.sways();
    moved.set(0, 0, 0);
    if ((state === 'paused' || state === 'watch') && rolled) return shift(glider);
    rolled = share ? share * _e.setFromQuaternion(glider.quaternion, 'YXZ').z : 0;
    if (rolled) shift(glider);
  }
  function shift(glider) {
    _back.setFromAxisAngle(ALONG, -rolled);
    _level.copy(glider.quaternion).multiply(_back);
    moved.copy(BAR).applyQuaternion(_level).sub(_there.copy(BAR).applyQuaternion(glider.quaternion));
    glider.position.add(moved);
  }
  function drawPilot(body) {
    if (!rolled) return;
    _back.setFromAxisAngle(ALONG, -rolled);
    body.quaternion.premultiply(_back);
    body.position.sub(BAR).applyQuaternion(_back).add(BAR);
  }

  SW.launchStance = {
    gentle,
    drawWing,
    drawPilot,
    moved,
    steadyWK,
    reset,
    hold,
    begin,
    running,
    lift,
    windy,
    bar,
    sway,
    keeps,
    need,
    eased,
    slowed,
    levelling,
    levelAgain,
    dive,
    mush,
    keysHold,
    keyPull,
    cue,
    view,
    NOSE
  };
})();
