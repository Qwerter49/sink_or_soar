/* A launch that goes wrong (docs/LAUNCH-OUTCOMES.md): what happens after the nose or a wing has got away, a trip, or a dive off the launch.
   The marks that used to end a launch (nose 15 deg over the launch attitude, 15 deg of bank) are where it starts to go wrong now. How bad it gets
   depends on how far past them it goes, on the wind, and on what the pilot does about it: bar in and lean to the high wing helps, pushing out or
   leaning with the turn makes it worse.

   THE HAND-OVER to the animation (render/launch-fall.js): S.trouble, null on a clean launch and from the next time the pilot stands on the launch.
     kind   what is going on now. It can change on the way (trip -> W2 -> W3):
              'N1' mush: too little wind, falls off the launch stalled        'N2' popped up off the ground, climbs, stops, drops
              'N3' stalled and turned back into the hill                      'N4' ripped up by strong wind and thrown back onto the launch
              'W1' leaves banked and off line                                 'W2' the low wingtip drags on the ground
              'W3' the tip has caught: round it, over the edge, back into the hill    'W4' the same where the ground does not fall away: a ground loop
              'trip' a stumble on the run                                     'dive' the pilot dived off before the wing carried
     was    the kind it began with
     side   the side everything turns to, the low wing's: 1 right, -1 left
     size   0 .. 1, how bad
     t      game seconds since the trouble began;  tk: since the kind of now began
     phase  'ground' feet or tip on the ground | 'air' | 'saved' it flies again
            | 'down' it has hit something or stands on its feet again: state is 'crashed' from then on, and crash-fx.js has the glider if it broke
     tip    { x, y, z } world, m: the wingtip while it touches the ground, else null
   This file owns S.pos, S.q and S.v all the way. The animation only reads S.trouble and draws on top of them.

   How it works:
     run()     every step of the run (sim/launch.js launchHeld): looks for a stumble, a nose or a wing past its mark, and a tip on the ground.
               False: the run is over and step() flies from here
     leave()   the feet leave the ground (sim/flight.js): N1, W1 and the dive begin here. The ordinary flight model goes on flying the glider and
     fly()     adds what the trouble does to it, every step, until it is saved or lost
     owns(), step()   the kinds that no flight model covers are moved here: the climb of N2, the pivot and the fall, the way back into the hill, N4
     touch()   the ground met again in the first seconds at a launch on a slope: set down on the feet, to try again
     blame()   it hit something (sim/scoring.js crash): what that costs. struck(), hurts(): what crash-fx.js and scoring.js ask
     busy()    it is still going wrong: nobody goes prone now
     cue()     what would help now, for the line on the screen
     rehearse(kind, side, size, help)   from 'ready', plays any of them whatever the wind is. help: -1 .. 1, what the pilot does about it
   LUCK is the gust of the moment, one number for each launch (0 .. 1). It comes out of the launch cycle, so it costs no throw of the dice and is the
   same again in a test. fix({ luck, trips }) holds it.
   To change: MARK, COSTS and the block of each kind below. Lengths m, speeds m/s, angles deg, times s.
   Uses: util/util.js, THREE (three.js r128, loaded from index.html); once the game runs: sim/flight-state.js, sim/flight.js, sim/launch.js,
     sim/launch-stance.js, sim/tail-launch.js, sim/collision.js, sim/scoring.js, modes/career.js, sim/tired.js, world/engine-world.js.
   Used by: app/run-state.js, app/main-loop.js, sim/launch.js, sim/flight.js, sim/scoring.js, render/crash-fx.js, render/launch-fall.js. */
'use strict';
SW.launchTrouble = (() => {
  const { clamp, lerp, smooth } = SW.util,
    KINDS = ['N1', 'N2', 'N3', 'N4', 'W1', 'W2', 'W3', 'W4', 'trip', 'dive'],
    AHEAD = new THREE.Vector3(0, 0, 1);

  /* ---------- The numbers ---------- */
  const MARK = {
      nose: [11, 15], // over the launch attitude: from here on it has popped. In calm air, and from the first wind below up: in calm air only a bar pushed out does that
      wing: 15, // of bank: from here on the wing is lifted
      luck: 0.2, // a lucky launch has this share more room before either
      untidy: [7, 7], // nose, bank: over one of them a run is untidy, and only an untidy one can trip
      wind: [0.4, 0.8] // launchWK() from which a popped nose lifts the pilot off (N2), and from which it can rip the glider up (N4)
    },
    /* WHAT IT COSTS. Everything a blown launch can do to the glider and the pilot is here (docs/LAUNCH-OUTCOMES.md, section 5). */
    COSTS = {
      on: true, // false: a blown launch never costs anything, as before
      least: 1, // what breaks at least when it ends in the trees or on the hill (a crash tier, render/crash-fx.js: 1 a tube, 2 the control frame)
      onRamp: [1, 2], // N4, thrown back onto the launch: one tube, or half the time the frame
      loop: 0.35, // the chance that the worst ground loop bends a downtube
      hurt: 12.3, // m/s into trees or rock: the pilot is hurt from here on. In a competition that is 3 days, in daily flying the end of the day
      school: false // the first flights, with the gentle launch wind (career.launchEase): may they cost anything?
    },
    TRIP = {
      fresh: 0.04, // the chance on an untidy run...
      tired: 0.15, // ...and with no energy left in career mode. Doubled where the site says its launch is rough (start.rough)
      nose: 8,
      wing: 8, // deg added to each, over...
      over: 0.25, // s
      slower: 2 // m/s off the run
    },
    TIP = { y: -0.16, z: 0.4, touch: 0.12, free: 0.4, stoop: 0.6 }, // where the wingtip is on the glider, how close to the ground counts as on it, and how far off as free again, how far the pilot goes down under a low wing
    SCRAPE = {
      bend: [25, 60], // deg per s that the run turns toward the dragging tip, by size
      brake: 3.5, // m/s per s
      catches: [0.28, 0.55], // s until it catches: the worst, the luckiest
      most: 31 // deg of bank at which it catches at once
    },
    PIVOT = { rate: [80, 125], over: 60, bank: 42, step: 1.6, slide: 2.4 }, // deg per s round the tip, by size; deg until the tip lets go; then m/s per s that the slide slows
    FALL = {
      far: 155, // deg that it has turned in the end
      turn: [25, 65], // deg per s, at first and at the fastest
      out: [7.5, 2], // m/s: how it goes over the edge, out and toward the low wing
      bank: 52,
      nose: -26,
      g: 0.75, // share of gravity: the wing still carries a little
      most: 10.5, // m/s, the fastest it sinks
      speed: [2, 10], // m/s over the ground along the nose, at first and once it has fallen for a while
      clear: 1.35, // s in which the launch itself is no obstacle
      least: 7, // m/s on out from the launch when a wing takes the glider round just after the feet left it
      swings: [0.25, 1.7], // per s that the path follows the nose, at first and from 1.6 s on
      away: 0.8 // luck from which the turn stops short and it flies out along the hill
    },
    LOOP = { far: 110, slide: 3, lean: 16 }, // the ground loop: deg round, m until it stops, deg on the tip
    OFF = {
      turned: 0.8, // deg off the heading for each deg of bank over 5...
      veers: 0.6, // ...within so many s
      holds: 0.6, // the share of the ordinary turn of a banked wing that is missing: it slips toward the low wing more than it turns
      slower: 0.1, // m/s for each deg past the mark
      push: [0.35, 1.15], // rad/s that the wing goes on down, by size
      turn: 0.5, // share of that as turn
      lean: 0.85, // rad/s that the whole lean lifts the low wing, with speed
      grows: 1.1, // per s that the push grows for each of size over...
      fades: 0.45, // ...this (less with bad luck): smaller ones die down by themselves
      cure: 2.4, // per s that the right input takes off it, all of it
      worse: 1.6, // per s that the wrong one adds
      lost: 50, // deg of bank...
      round: 75, // ...or off the heading: now it goes into the hill (N3, W3)
      most: 6 // s: whatever is left after that is ordinary flying
    },
    MUSH = { missing: [0.5, 1.9], least: [0.95, 0.72], push: [0.1, 0.55], back: 0.5, speed: 3.5 }, // m/s of air missing, x stall speed it leaves with, the wing's drop, by size; the share that the save forgives, and the m/s per s it gives
    POP = {
      up: [1, 2.6], // m that it climbs, by size
      lasts: [0.65, 1], // s
      nose: [14, 30],
      save: [0.18, 0.5], // s of the right input that it takes, by size
      missing: [0.6, 1.7]
    },
    HOP = { nose: 9, after: 0.5, until: 5 }, // on a slope: a nose this high (deg) as the feet leave is a hop; s in which feet back on the grass end the try
    RIP = { over: 8, up: [3, 5], back: 2.6, nose: 56, bank: 72 },
    DIVE = { bar: 0.85, held: 0.25, wind: 0.15, slower: 1.5, nose: 20, rate: 0.9, sink: 2.5, lasts: 1.6 }; // bar in more than this for so many s before the lip, in no more wind than this (launchWK)

  /* ---------- State ---------- */
  const M = { mode: '', force: null }; // what S.trouble doesn't need to know
  let fixed = null; // for tests
  const _tip = new THREE.Vector3(),
    _q = new THREE.Quaternion();
  const frac = x => x - Math.floor(x),
    drawn = n => frac(Math.sin(LW.ph[0] * 12.9898 + LW.ph[1] * 78.233 + n * 37.719) * 43758.5453);
  const luck = () => (M.force ? 0.5 : fixed && fixed.luck != null ? fixed.luck : drawn(1)),
    trips = () => (fixed && fixed.trips != null ? fixed.trips : drawn(2));
  const by = ([a, b], k) => lerp(a, b, clamp(k, 0, 1)),
    flying = mode => mode === 'off' || mode === 'drop' || mode === 'dive', // the ordinary flight model flies these
    school = () => SW.career.launchEase() < 1;
  // A launch on a slope: the feet leave by airspeed and the ground is never far (start.kind, the sites' files)
  const slope = () => !!E.world && E.world.start.kind === 'slope';

  function reset() {
    S.trouble = null;
    Object.assign(M, { mode: '', force: null, untidy: 0, trip: 0, tripped: false, scrape: 0, held: 0, good: 0, hit: '', hurt: false, tier: 0, wind: 0, stoop: 0, veer: 0, tell: false, down: false });
  }
  function begin(kind, side, size, phase) {
    size = clamp(size, 0.05, 1);
    const T = S.trouble;
    if (!T || T.phase === 'saved') S.trouble = { kind, was: kind, side, size, t: 0, tk: 0, phase, tip: null };
    else Object.assign(T, { side, size, phase }, kind !== T.kind && { kind, tk: 0 });
    return S.trouble;
  }
  const say = (text, good) => {
    showFlash(text, good ? 'trick' : 'bad');
    beep(good ? 880 : 240, good ? 0.15 : 0.25, 0.14);
    if (!good) vibrate([50, 30, 80]);
  };

  /* ---------- What the pilot does about it ---------- */
  // -1 .. 1. Bar in and weight to the high wing: more. Pushed out, or leaning with the turn: less
  function help(side, lean = 0.6) {
    if (M.force && M.force.help != null) return M.force.help;
    const high = -side * input.roll,
      to = clamp(high * 1.6, -1, 1),
      pull = clamp(input.pitch * 2.2, -1, 1);
    return clamp(lean * to + (1 - lean) * pull + 0.4 * Math.min(0, pull), -1, 1);
  }
  const axesNow = () => {
    axes();
    return { bank: Math.atan2(-_r.y, _u.y) / DEG, turned: turnedNow() };
  };
  // deg that the nose points to the right of the way the run went
  function turnedNow() {
    const now = Math.atan2(-_f.x, -_f.z),
      d = (M.yaw0 ?? headYaw()) - now;
    return Math.atan2(Math.sin(d), Math.cos(d)) / DEG;
  }
  const pose = (pitch, turned, bank) => setAttitude(pitch * DEG, M.yaw0 - turned * DEG, -bank * DEG);
  const pitchNow = () => Math.asin(clamp(_f.y, -1, 1)) / DEG;
  const sideNow = () => (Math.abs(S.lB) > 1 ? Math.sign(S.lB) : drawn(3) < 0.5 ? -1 : 1);

  /* ---------- The low wingtip ---------- */
  const tipAt = side => _tip.set(side * SPAN, TIP.y, TIP.z).applyQuaternion(S.q).add(S.pos);
  const stoop = bank => TIP.stoop * smooth(12, 24, Math.abs(bank));
  function tipLow(side) {
    const p = tipAt(side);
    return p.y - E.groundAt(p.x, p.z);
  }
  const putTip = p => (S.trouble.tip = { x: p.x, y: E.groundAt(p.x, p.z), z: p.z });

  /* ---------- On the run ---------- */
  function run(dt, nose) {
    const room = 1 + MARK.luck * luck(),
      wk = launchWK();
    M.wind = wk;
    if (M.force) return forced(dt);
    M.held = input.pitch > DIVE.bar ? M.held + dt : 0;
    stumble(dt);
    const T = S.trouble;
    if (T) tick(dt);
    lip(dt);
    const mark = by(MARK.nose, wk / MARK.wind[0]) * room,
      over = S.lA - mark,
      low = Math.abs(S.lB) - MARK.wing * room;
    if (over > 0) {
      const most = Math.max(S.lA, nose) - mark; // (how far up the air would take it)
      if (wk >= MARK.wind[1] && most > RIP.over && !slope()) return rip(most / 16);
      if (wk >= MARK.wind[0]) return pop(Math.max(0.15, most / 9));
      if (!T || T.kind === 'trip') {
        begin('N1', sideNow(), over / 8, 'ground');
        say('NOSE POPPED!');
      } else if (T.kind === 'N1') T.size = clamp(Math.max(T.size, over / 8), 0, 1);
    }
    if (low > 0) {
      const side = Math.sign(S.lB);
      if (!S.trouble || S.trouble.kind === 'trip' || S.trouble.kind === 'N1') {
        begin('W1', side, low / 12, 'ground');
        say(BLOWN['launch-wing']);
      }
      S.trouble.side = side;
      if (S.trouble.kind === 'W1') S.trouble.size = clamp(Math.max(S.trouble.size, low / 12), 0, 1);
    }
    return drag(dt, room);
  }
  function tick(dt) {
    S.trouble.t += dt;
    S.trouble.tk += dt;
  }
  // The wing nearer the edge meets the lift of the cliff first (start.lipLift): over the last metres a wing that is up already goes up further
  function lip(dt) {
    const st = E.world.start;
    if (!st.lipLift || Math.abs(S.lB) < MARK.untidy[1]) return;
    S.lB += Math.sign(S.lB) * 4 * st.lipLift * smooth(3, 0, st.runLen - S.runD) * Math.min(1, M.wind) * SW.career.launchEase() * dt;
  }
  // Only an untidy run can trip
  function stumble(dt) {
    if (M.trip > 0) {
      const part = Math.min(dt, M.trip) / TRIP.over;
      M.trip -= dt;
      S.lA += TRIP.nose * part;
      S.lB += S.trouble.side * TRIP.wing * part;
      S.v = Math.max(1, S.v - TRIP.slower * part);
    }
    if (M.tripped || school()) return;
    M.untidy = S.lA > MARK.untidy[0] || Math.abs(S.lB) > MARK.untidy[1] ? M.untidy + dt : 0;
    if (M.untidy < 0.12) return;
    M.tripped = true;
    const tired = clamp(SW.tired.slow(SW.career.energyNow()), 0, 1);
    if (trips() > by([TRIP.fresh, TRIP.tired], tired) * (E.world.start.rough ? 2 : 1)) return;
    M.trip = TRIP.over;
    begin('trip', sideNow(), 0.5, 'ground');
    say('TRIPPED!');
  }
  // The tip on the ground: it scrapes, turns the run toward it, and catches unless the wing comes up
  function drag(dt, room) {
    if (!S.trouble || S.trouble.kind[0] !== 'W') return true;
    const T = S.trouble,
      att = (S.runAtt ?? standAtt()) * DEG;
    let low = 0;
    // (the ground stops the wing: it goes no lower than the tip lies on it)
    for (let i = 0; i < 3; i++) {
      M.stoop = stoop(S.lB);
      S.pos.y = E.groundAt(S.pos.x, S.pos.z) + 2.7 - M.stoop;
      setAttitude(att, headYaw(), -S.lB * DEG);
      low = tipLow(T.side);
      if (low >= 0) break;
      S.lB += (T.side * low) / (SPAN * DEG);
    }
    if (low > (T.kind === 'W2' ? TIP.free : TIP.touch) && Math.abs(S.lB) < SCRAPE.most * room) {
      T.tip = null;
      if (T.kind === 'W2') begin('W1', T.side, T.size, 'ground'); // (it came free)
      return true;
    }
    if (T.kind !== 'W2') {
      begin('W2', T.side, T.size, 'ground');
      say('WINGTIP DRAGGING!');
    }
    putTip(tipAt(T.side));
    M.scrape += dt * (1 - 0.5 * help(T.side, 0.85));
    S.heading.applyAxisAngle(AY, -T.side * by(SCRAPE.bend, T.size) * DEG * dt);
    S.v = Math.max(1.2, S.v - SCRAPE.brake * dt);
    if (M.scrape < by(SCRAPE.catches, luck()) && Math.abs(S.lB) < SCRAPE.most * room) return true;
    return pivot();
  }

  /* ---------- The feet leave the ground ---------- */
  // True: this is no clean launch, and the words have been said. tail: wind from behind, m/s (sim/tail-launch.js has its own way down)
  function leave() {
    const T = S.trouble,
      F = M.force;
    M.yaw0 = headYaw();
    if (F) {
      if (F.kind === 'W1' || (F.kind === 'W3' && !T)) return offLine(F.size);
      if (F.kind === 'N1' || F.kind === 'N3') return mush(F.size);
      if (F.kind === 'dive') return diveOff();
    }
    if (T && T.kind[0] === 'W') return offLine(T.size);
    if (T && T.kind === 'N1') return mush(T.size);
    if (T) T.phase = 'saved'; // (tripped, and caught it)
    if (slope() && S.lA > HOP.nose) {
      pop((S.lA - HOP.nose) / 10);
      return true;
    }
    if (M.held >= DIVE.held && M.wind <= DIVE.wind && !staysUpright()) return diveOff();
    return false;
  }
  function offLine(size) {
    const side = S.trouble ? S.trouble.side : sideNow(),
      bank = Math.abs(S.lB);
    begin('W1', side, size, 'air').tip = null;
    Object.assign(M, { mode: 'off', push: by(OFF.push, size), veer: Math.max(6, OFF.turned * (bank - 5)) });
    axes();
    pose(pitchNow(), 0, side * bank);
    S.v = S.prevV = Math.max(V_STALL * 1.02, S.v - OFF.slower * Math.max(0, bank - MARK.wing));
    return true;
  }
  // The path: the way the nose points, `down` deg below level
  function aim(down) {
    axes();
    S.vdir.set(_f.x, 0, _f.z).normalize().multiplyScalar(Math.cos(down * DEG)).setY(-Math.sin(down * DEG)); // prettier-ignore
  }
  function mush(size) {
    begin('N1', S.trouble ? S.trouble.side : sideNow(), size, 'air');
    drop(by(MUSH.missing, size), by(MUSH.least, size));
    return true;
  }
  function drop(missing, least) {
    const T = S.trouble;
    Object.assign(M, { mode: 'drop', push: by(MUSH.push, T.size), good: 0 });
    SW.tailLaunch.drop(missing, T.side, least);
  }
  function diveOff() {
    begin('dive', sideNow(), 0.6, 'air');
    Object.assign(M, { mode: 'dive', good: 0 });
    S.v = S.prevV = Math.max(V_STALL, S.v - DIVE.slower);
    say('DIVED OFF!');
    return true;
  }

  /* ---------- In the air, with the flight model ---------- */
  // After every step of the ordinary flight (sim/flight.js moveGlider)
  function fly(dt) {
    if (slope() && S.airT > HOP.after && S.airT < HOP.until && S.pos.y < E.groundAt(S.pos.x, S.pos.z) + 2.7 && S.vel.y < -0.5) return sink();
    const T = S.trouble;
    if (!T) return;
    M.stoop *= Math.exp(-3 * dt);
    if (M.tell) told(dt);
    if (!flying(M.mode)) return;
    tick(dt);
    const { bank, turned } = axesNow(),
      low = bank * T.side,
      h = help(T.side);
    if (M.mode === 'dive') return diving(dt);
    if (M.mode === 'drop' && T.tk < 1.2 && h > 0) {
      // bar in at once: speed is what a wing that doesn't carry needs
      S.v += MUSH.speed * h * dt;
      S.stallWait = Math.max(0.1, S.stallWait - MUSH.back * h * dt);
    }
    const speed = smooth(0.85 * V_STALL, 1.5 * V_STALL, S.v),
      lean = OFF.lean * (0.3 + 0.7 * speed) * Math.max(0, h);
    M.push *= Math.exp(dt * (OFF.grows * (T.size - OFF.fades - 0.3 * (luck() - 0.5)) - OFF.cure * Math.max(0, h) + OFF.worse * Math.max(0, -h)));
    M.push = Math.min(M.push, 1.6);
    const roll = T.side * (M.push - (low > 2 ? lean : 0));
    S.q.multiply(_q.setFromAxisAngle(AHEAD, -roll * dt));
    // (more yaw than the bank gives at first, and then less than an ordinary turn has)
    const veer = T.tk < OFF.veers ? (M.veer * DEG) / OFF.veers : 0,
      usual = ((G * Math.sin(bank * DEG)) / Math.max(S.v, 7)) * TURN * OFF.holds;
    S.q.premultiply(_q.setFromAxisAngle(AY, (usual - T.side * (veer + OFF.turn * M.push)) * dt));
    if (low > OFF.lost || turned * T.side > OFF.round) return intoHill();
    if ((T.tk > 0.6 && low < 10 && M.push < 0.3 && !S.stalled && S.v > 1.12 * V_STALL) || T.t > OFF.most) saved();
  }
  function diving(dt) {
    const T = S.trouble,
      held = M.force ? T.tk < 1.2 : input.pitch > 0.35;
    if (held && T.tk < DIVE.lasts) {
      if (pitchNow() > -DIVE.nose - 12) S.q.multiply(_q.setFromAxisAngle(AX, -DIVE.rate * dt));
      S.pos.y -= DIVE.sink * smooth(DIVE.lasts, 0.4, T.tk) * dt; // (nothing carries yet)
    } else if (S.v > 1.35 * V_STALL) saved();
  }
  function saved() {
    const T = S.trouble;
    T.phase = 'saved';
    T.tip = null;
    M.mode = '';
    S.missing = 0;
    S.pdT = Math.min(S.pdT || 0, 0.4); // (it has its speed: no long dive on top)
    T.tk = 0;
    M.tell = true;
  }
  // Said once the glider has stopped going down: that is what it cost
  function told(dt) {
    const T = S.trouble;
    T.tk += dt;
    if (S.vel.y < -1.5 && T.tk < 2.5) return;
    M.tell = false;
    say(`SAVED IT \u00b7 ${Math.max(0, Math.round((S.launchG + 2.7 - S.pos.y) / 0.3048))} FT LOWER`, true);
  }

  /* ---------- Moved here ---------- */
  const owns = () => !!M.mode && !flying(M.mode);
  // One step. True: it hit something
  function step(dt) {
    tick(dt);
    S.airT += state === 'flying' ? dt : 0;
    const x = S.pos.x,
      y = S.pos.y,
      z = S.pos.z;
    const hit = STEPS[M.mode](dt, S.trouble) === true;
    if (dt > 0) {
      S.vel.set(S.pos.x - x, S.pos.y - y, S.pos.z - z).divideScalar(dt);
      S.gs = Math.hypot(S.vel.x, S.vel.z);
      S.climb = S.vario = S.vel.y;
    }
    return hit;
  }
  const towards = (now, to, rate) => now + clamp(to - now, -rate, rate);

  // N2. The wind has the wing: up and off, nose high, slower and slower
  function pop(size) {
    begin('N2', sideNow(), size, 'air');
    M.yaw0 = headYaw();
    axes();
    M.held = 0;
    Object.assign(M, { mode: 'pop', good: 0, v: Math.max(3, S.v), y: S.pos.y, pitch: pitchNow(), last: by(POP.lasts, size) });
    takeOff();
    S.lwK = launchWK();
    say('NOSE POPPED!');
    return false;
  }
  function popping(dt, T) {
    const h = help(T.side, 0.3),
      k = Math.min(1, T.tk / M.last);
    M.good = Math.max(0, M.good + h * dt);
    if (h < 0) T.size = Math.min(1, T.size - 0.9 * h * dt);
    if (!M.force && M.wind >= MARK.wind[1] && T.size > 0.95 && T.tk < 0.4 && h < -0.3 && !slope()) return rip(0.3);
    const need = by(POP.save, T.size) * (1.25 - 0.5 * luck()),
      cured = clamp(M.good / need, 0, 1);
    M.pitch = towards(M.pitch, lerp(by(POP.nose, T.size), -6, cured), 75 * dt);
    M.v = Math.max(1.5, M.v - 5.5 * (1 - 0.8 * cured) * dt);
    pose(M.pitch, 0, lerp(S.lB, T.side * 6 * Math.sin(T.tk * 7), smooth(0, 0.3, T.tk)));
    S.pos.addScaledVector(S.heading, M.v * dt);
    S.pos.y = Math.max(M.y + by(POP.up, T.size) * (1 - 0.6 * cured) * Math.sin((k * Math.PI) / 2), E.groundAt(S.pos.x, S.pos.z) + 2.7);
    S.v = S.prevV = Math.max(5, M.v + Math.max(0, LW.head));
    if (slope() && k >= 1 && cured < 1) {
      M.mode = 'settle';
      return;
    }
    if (cured >= 1) {
      // a flat launch: it flies from here, with little to spare
      M.mode = '';
      handOver(1.22, 6);
      return saved();
    }
    if (k < 1) return;
    S.v = S.prevV = V_STALL;
    aim(2);
    S.ldT0 = 1;
    drop(by(POP.missing, T.size) * (1 - 0.6 * cured), 0.85);
  }
  // Back to the flight model: x the stall speed, deg down
  function handOver(k, down) {
    S.v = S.prevV = Math.max(S.v, k * V_STALL);
    S.ldT0 = 1;
    S.ldT = 0;
    S.stalled = false;
    aim(down);
  }
  // On a slope the hill is right under the feet: the wind sets the pilot down again
  function settling(dt, T) {
    M.pitch = towards(M.pitch, 4, 30 * dt);
    M.v = Math.max(0.8, M.v - 3 * dt);
    pose(M.pitch, 0, T.side * 5 * Math.exp(-2 * T.tk));
    S.pos.addScaledVector(S.heading, M.v * dt);
    S.pos.y -= 2.6 * dt;
    if (S.pos.y > E.groundAt(S.pos.x, S.pos.z) + 2.7) return;
    S.pos.y = E.groundAt(S.pos.x, S.pos.z) + 2.7;
    setDown();
  }

  // N4. Up over the launch, stopped, carried back, and down on a wingtip and the keel
  function rip(size) {
    begin('N4', sideNow(), size, 'air');
    M.yaw0 = headYaw();
    axes();
    Object.assign(M, { mode: 'rip', y: S.pos.y, pitch: pitchNow(), v: Math.max(0, S.v), good: 0, up: by(RIP.up, size), vy: 0, lay: (Math.atan2(-_r.y, _u.y) / DEG) * S.trouble.side });
    if (state !== 'flying') takeOff();
    S.ldT0 = 1;
    say('RIPPED OFF THE GROUND!');
    return false;
  }
  function ripping(dt, T) {
    M.good = clamp(M.good + Math.max(0, input.pitch) * dt, 0, 1);
    const t = T.tk,
      soft = 1 - 0.45 * M.good;
    M.v = towards(M.v, -RIP.back * soft, 14 * dt);
    S.pos.addScaledVector(S.heading, M.v * dt);
    const over = smooth(0.95, 1.6, t); // going over onto the wing
    M.pitch = towards(M.pitch, lerp(RIP.nose * soft, -18, over), (t < 0.5 ? 130 : 110) * dt);
    if (M.down) M.bank = towards(M.bank, 18, 170 * dt);
    else M.bank = lerp(0, RIP.bank, over) + 14 * (1 - over) * Math.sin(t * 9) * smooth(0, 0.3, t) + M.lay * smooth(0.5, 0, t);
    pose(M.pitch, T.side * 50 * over, T.side * M.bank);
    if (!M.down && t < 1) {
      S.pos.y = M.y + M.up * soft * smooth(0, 1, t);
      return;
    }
    if (!M.down) {
      M.vy = Math.max(-9, M.vy - 0.85 * G * dt);
      S.pos.y += M.vy * dt;
    }
    const low = tipLow(T.side);
    if (M.down || low < TIP.touch) {
      // the tip is down: the rest comes down round it
      M.down = true;
      S.pos.y -= clamp(low, -20 * dt, 20 * dt);
      S.v = Math.max(S.v, -M.vy);
      putTip(tipAt(T.side));
    }
    if (S.pos.y < E.groundAt(S.pos.x, S.pos.z) + 2.1) {
      M.tier = COSTS.onRamp[drawn(4) < 0.5 ? 0 : 1];
      crashCause = 'ground';
      return true;
    }
  }

  // W3, W4. The tip stays where it is and everything else goes round it
  function pivot() {
    const T = S.trouble,
      side = T.side;
    M.yaw0 = headYaw();
    axes();
    putTip(tipAt(side)).y = _tip.y; // (from where it is: pivoting brings it to the ground)
    begin('W3', side, T.size, 'ground');
    Object.assign(M, { mode: 'pivot', turn: 0, rate: Math.max((S.v / SPAN / DEG) * 0.9, 40), bank: Math.abs(S.lB), pitch: pitchNow(), v: Math.max(2, S.v) });
    say('THE WINGTIP CAUGHT!');
    return false;
  }
  function pivoting(dt, T) {
    const side = T.side,
      P = T.tip;
    M.rate = towards(M.rate, by(PIVOT.rate, T.size), 260 * dt);
    M.turn += M.rate * dt;
    M.bank = towards(M.bank, PIVOT.bank, 45 * dt);
    M.pitch = towards(M.pitch, -12, 40 * dt);
    pose(M.pitch, side * M.turn, side * M.bank);
    P.y = towards(P.y, E.groundAt(P.x, P.z), 2 * dt);
    _tip.set(side * SPAN, TIP.y, TIP.z).applyQuaternion(S.q);
    S.pos.set(P.x - _tip.x, P.y - _tip.y, P.z - _tip.z);
    if (M.turn < PIVOT.over) return;
    // the tip lets go: on along the way it was swinging
    const way = (M.yaw0 - side * 35 * DEG) % (2 * Math.PI);
    M.v = Math.max(3, M.v * 0.8);
    (M.way = M.way || new THREE.Vector3()).set(-Math.sin(way), 0, -Math.cos(way));
    T.tip = null;
    M.mode = 'slide';
    M.slid = 0;
  }
  // Sideways over the ground: over the edge, or to a stop
  function sliding(dt, T) {
    const g0 = E.groundAt(S.pos.x, S.pos.z),
      stay = M.force && M.force.kind === 'W4',
      goes = M.force && M.force.kind === 'W3' && !slope();
    S.pos.addScaledVector(M.way, M.v * dt);
    M.slid += M.v * dt;
    const g = E.groundAt(S.pos.x, S.pos.z),
      steep = (g0 - g) / Math.max(1e-3, M.v * dt);
    if (!goes) M.v = Math.max(0, M.v - (PIVOT.slide - 6 * clamp(steep, 0, 1)) * dt);
    const edge = E.groundAt(S.pos.x + M.way.x * 1.5, S.pos.z + M.way.z * 1.5) < S.pos.y - 4.6;
    if (edge && !stay) return fall(T);
    // round and down onto the tip
    M.turn = towards(M.turn, LOOP.far, M.rate * clamp(M.v / 3, 0.25, 1) * dt);
    M.bank = towards(M.bank, LOOP.lean, 40 * dt);
    M.pitch = towards(M.pitch, 1, 30 * dt);
    pose(M.pitch, T.side * M.turn, T.side * M.bank);
    S.pos.y = Math.max(g + 1.95, towards(S.pos.y, S.pos.y - tipLow(T.side), 5 * dt));
    if (T.kind !== 'W4' && M.slid > 1.2 && !goes) begin('W4', T.side, T.size, 'ground');
    putTip(tipAt(T.side));
    if (M.v < 0.3 || M.slid > (goes ? 30 : LOOP.slide)) {
      if (M.turn > LOOP.far - 5) return groundLoop(T);
      M.v = Math.max(M.v, 0.3);
    }
  }
  function groundLoop(T) {
    M.mode = '';
    if (COSTS.on && !school() && !M.force && drawn(4) < COSTS.loop * T.size) {
      M.tier = 1;
      crashCause = 'downtube';
      if (state !== 'flying') S.airT = Math.max(S.airT, 0.1);
      return true;
    }
    setDown('GROUND LOOP!');
  }
  function fall(T) {
    begin('W3', T.side, T.size, 'air').tip = null;
    if (state !== 'flying') takeOff();
    S.ldT0 = 1;
    const a = M.yaw0,
      [out, across] = FALL.out;
    Object.assign(M, {
      mode: 'fall', from: 0, far: FALL.far, vy: -1, rate: Math.min(M.rate, 40),
      vx: -Math.sin(a) * out + Math.cos(a) * T.side * across, vz: -Math.cos(a) * out - Math.sin(a) * T.side * across // prettier-ignore
    });
  }
  // N3, and W1 or W3 that got away: what is left of the flight is a hook back into the hill
  function intoHill() {
    const T = S.trouble,
      { bank, turned } = axesNow();
    begin(T.kind[0] === 'W' ? 'W3' : 'N3', T.side, T.size, 'air');
    S.missing = 0;
    S.stalled = true;
    Object.assign(M, {
      mode: 'fall', turn: Math.max(0, turned * T.side), bank: bank * T.side, pitch: pitchNow(), vx: S.vel.x, vy: S.vel.y, vz: S.vel.z, from: S.airT < 1.6 ? 0 : 1, far: FALL.far + 15, rate: 45 // prettier-ignore
    });
    if (!M.from) {
      const a = M.yaw0,
        more = Math.max(0, FALL.least + M.vx * Math.sin(a) + M.vz * Math.cos(a));
      M.vx -= Math.sin(a) * more;
      M.vz -= Math.cos(a) * more;
    }
    say('TURNING INTO THE HILL!');
  }
  function falling(dt, T) {
    const t = T.tk,
      out = !M.force && luck() > FALL.away && M.turn < 80 && E.groundAt(S.pos.x, S.pos.z) < S.pos.y - 30;
    if (out) M.far = Math.min(M.far, 85);
    M.rate = towards(M.rate, M.turn < M.far ? by(FALL.turn, t / 1.1) : 0, 120 * dt);
    M.turn += M.rate * dt;
    M.bank = towards(M.bank, M.turn < M.far ? FALL.bank : 5, 45 * dt);
    M.pitch = towards(M.pitch, FALL.nose, 45 * dt);
    pose(M.pitch, T.side * M.turn, T.side * M.bank);
    axes();
    const n = Math.hypot(_f.x, _f.z) || 1,
      pull = 1 - Math.exp(-dt * by(FALL.swings, smooth(0.5, 1.6, t))),
      fast = by(FALL.speed, smooth(0.2, 1.8, t));
    M.vx += ((_f.x / n) * fast - M.vx) * pull;
    M.vz += ((_f.z / n) * fast - M.vz) * pull;
    M.vy = Math.max(-FALL.most, M.vy - G * FALL.g * (M.from ? 0.55 : 1) * dt);
    S.pos.x += M.vx * dt;
    S.pos.y += M.vy * dt;
    S.pos.z += M.vz * dt;
    S.v = S.prevV = clamp(Math.hypot(M.vx, M.vy, M.vz), 5, GL.vMax);
    if (!M.from && t < FALL.clear) {
      // going over the edge: the launch under it is no crash, but nothing goes through it
      S.pos.y = Math.max(S.pos.y, E.groundAt(S.pos.x, S.pos.z) + 1.6);
      return;
    }
    S.vel.set(M.vx, M.vy, M.vz);
    if (measureProx() < 0) return true;
    // room enough: it flies again
    if ((M.turn >= M.far && M.bank < 12) || t > 6) {
      M.mode = '';
      handOver(1.3, 24);
      saved();
    }
  }
  const STEPS = { pop: popping, settle: settling, rip: ripping, pivot: pivoting, slide: sliding, fall: falling };

  /* ---------- Down ---------- */
  // On the feet again: try once more. In a competition it was one of the attempts (sim/launch.js blowLaunch)
  function setDown(words = 'SET DOWN AGAIN') {
    const T = S.trouble;
    T.phase = 'down';
    M.mode = '';
    S.v = S.gs = 0;
    S.vel.set(0, 0, 0);
    crashCause = T.kind[0] === 'N' || T.kind === 'dive' ? 'launch-pop' : 'launch-wing';
    endAttempt(crashCause, words);
  }
  // It did not carry: the feet are on the grass again
  function sink() {
    if (!S.trouble) begin('N1', sideNow(), 0.2, 'ground');
    S.pos.y = E.groundAt(S.pos.x, S.pos.z) + 2.7;
    setDown();
  }
  // The ground met in the first seconds after the launch, before it counts as a crash. True: it is dealt with
  function touch() {
    if (flying(M.mode) && !slope() && S.airT < 1.6 && ['ground', 'rock', 'cliff'].includes(crashCause)) {
      // a wing that has dropped onto the launch just after the feet left it drags the glider round
      intoHill();
      return true;
    }
    if (!slope() || state !== 'flying' || S.airT > 7 || crashCause !== 'ground') return false;
    const { bank } = axesNow();
    if (S.vel.y < -6 || Math.abs(bank) > 35) return false;
    begin(Math.abs(bank) > 22 ? 'W4' : S.trouble ? S.trouble.kind : 'N1', Math.sign(bank) || 1, 0.4, 'ground');
    S.pos.y = Math.max(S.pos.y, E.groundAt(S.pos.x, S.pos.z) + 2.2);
    setDown(Math.abs(bank) > 22 ? 'GROUND LOOP!' : undefined);
    return true;
  }
  /* A crash (sim/scoring.js): was it the launch? Then it is called that, and M.hit keeps what was really hit, for what it breaks. */
  function blame() {
    const T = S.trouble;
    if (!T || T.phase === 'down' || S.airT > (T.phase === 'saved' ? 4 : 12)) return false;
    const v = S.vel.length(),
      free = !COSTS.on || (school() && !COSTS.school);
    T.phase = 'down';
    M.mode = '';
    M.hit = free ? '' : crashCause;
    M.tier = free ? 0 : Math.max(M.tier, COSTS.least);
    M.hurt = !free && T.kind !== 'N4' && T.kind !== 'W4' && T.kind !== 'dive' && v > COSTS.hurt;
    if (M.hurt) S.injured = true;
    crashCause = { N: 'launch-pop', W: 'launch-wing', t: 'launch-trip', d: 'launch-dive' }[T.was === 'trip' ? 't' : T.kind[0]];
    return true;
  }

  /* ---------- For the screen ---------- */
  function cue() {
    const T = S.trouble;
    if (!T || T.phase === 'saved' || T.phase === 'down' || T.kind === 'N4') return '';
    if (M.mode === 'dive') return 'EASE THE BAR OUT';
    if (M.mode === 'fall' || M.mode === 'pivot' || M.mode === 'slide') return 'HOLD ON';
    const lean = `LEAN ${T.side > 0 ? 'LEFT' : 'RIGHT'}`;
    return T.kind === 'N2' && M.mode === 'pop' ? 'PULL IN NOW' : T.kind === 'N1' && state === 'launch' ? 'PULL IN' : `PULL IN \u00b7 ${lean}`;
  }

  /* ---------- Played on demand ---------- */
  function rehearse(kind, side = 1, size = 0.6, help = kind === 'W1' || kind === 'N1' || kind === 'N2' ? 1 : -0.4) {
    if (state !== 'ready' || !KINDS.includes(kind)) return false;
    startLaunch();
    M.force = { kind, side, size, help, t: 0 };
    return true;
  }
  function forced(dt) {
    const F = M.force,
      T = S.trouble;
    F.t += dt;
    if (T) tick(dt);
    const wing = F.kind[0] === 'W' || F.kind === 'trip';
    if (F.kind === 'N2' && F.t > 0.1) return pop(F.size);
    if (F.kind === 'N4' && F.t > 0.1) return rip(F.size);
    const lA = F.kind[0] === 'N' ? Math.min(17, 4 + 60 * F.t) : F.kind === 'trip' ? 10 * smooth(0, 0.25, F.t) * smooth(0.9, 0.5, F.t) : 0;
    const lB = F.side * (wing ? Math.min(F.kind === 'W1' ? 20 : F.kind === 'trip' ? 9 * smooth(0, 0.25, F.t) : 29, 70 * F.t) : 2);
    S.lA += (lA - S.lA) * Math.min(1, dt * 14);
    S.lB += (lB - S.lB) * Math.min(1, dt * 14);
    if (!T && F.kind === 'trip') begin('trip', F.side, F.size, 'ground');
    if (!T && F.kind[0] === 'W' && F.t > 0.1) begin('W1', F.side, F.size, 'ground');
    if (T && T.kind === 'W2' && F.kind !== 'W2' && F.t > 0.3) M.scrape = 9;
    return F.kind === 'W2' || F.kind === 'W3' || F.kind === 'W4' ? drag(dt, 1.2) : true;
  }

  return {
    KINDS,
    COSTS,
    reset,
    run,
    leave,
    fly,
    owns,
    step,
    touch,
    blame,
    struck: () => M.hit || '',
    tier: () => M.tier,
    hurts: () => M.hurt,
    cue,
    slope,
    busy: () => !!S.trouble && (S.trouble.phase === 'air' || S.trouble.phase === 'ground'),
    stoop: () => M.stoop, // m: how far the pilot is down under a low wing
    rehearse,
    luck,
    fix: f => (fixed = f)
  };
})();
