/* Help with the slow parts of a flight: something else than the player picks the sim speed for a while, and may hold the bar too. This file only
   does the taking over and the handing back. What is helped with, and how, is in the modes:
     src/sim/thermal-ride.js   up a thermal
     src/sim/glide-cruise.js   along a glide
     src/sim/ridge-run.js      along a ridge
     src/sim/hands-off.js      nobody steers: only the speed
     src/sim/school-ferry.js   the guided glides to the field in career mode
     src/sim/chute-ride.js     under the parachute of a broken glider: only the speed
   Either can be left out; with none this file does nothing.

   A mode is an object in SW.autopilot.modes, asked in that order. All of its functions but start and frame may be missing:
     start({ dt })          each picture while no mode is on: the most sim speed it wants, to take over now, or 0. dt: s of the game since the last one
     frame(dt, now, cap)    each picture while it is on: the sim speed it wants now (cap or less), 0 when it is done (the speed then eases down to
                            1x with the mode still flying), or 'stop' (over at once). dt: s of real time. now: the speed now
     steer(h)               before each flight step of h s: may set input.roll and input.pitch, which hold what the hands ask for
     settle(dt)             once a picture after its flight steps, while it is on: may set where and how the glider flies. dt: s of real time
     felt(h)                after each flight step, on or not
     rest(h)                before each flight step with no mode on
     over(byPlayer, tap)    it has ended. byPlayer: the player took the controls or the speed, or the glider can't fly on like this. tap: by a tap on the screen,
                            the button or the speed
     text()                 what the button over the sim speeds says. Tapping that button, the lit sim speed or the screen ends it
     leaves_at()            the sim speed to ease to and leave set when the mode is done (1 without this function)
     soft                   [up, down], 1/s: how quickly the speed goes over to what it wants, slowly at both ends (3 divided by it is about the s it takes)
     yields                 true: the modes before it may start while it is on, and take over
     exact                  true: its speed need not be a whole number
     lesson                 true: takes the controls from launch or going prone. The lesson sets its own end and speed
     falling                true: for a glider that broke in the air (sim/breakup.js) and no other. The others leave it alone
     leaves                 true: a speed that the player picks ends it, and stays
     tap()                  a tap ends it slowly: it has to let go from here on. Without this function a tap ends it at once
     holdsBar               true: the bar's finer feel at 10x and 20x (sim/fast-time.js) is not for the hands now

   To tune it: UP and DOWN, how fast the speed changes, or the mode's own soft.
   Uses: util/util.js; in flight sim/flight-state.js (S), app/run-state.js (state), app/main-loop.js (simSpeed, gamePace, SW.setSimSpeed),
     input/input-state.js, sim/wingover.js (WO), sim/launch.js (staysUpright). Used by: app/main-loop.js, sim/fast-time.js, input/devices.js.
   Test: tests/easy-soaring.cjs. */
(() => {
  'use strict';
  const UP = 1.5, // 1/s of real time: 1x to 20x takes about 2 s
    DOWN = 4; // 20x to 1x: about 0.75 s
  const modes = [],
    hands = { roll: 0, pitch: 0 }; // the bar as the player has it
  let mode = null,
    cap = 1, // the most speed it may use
    now = 1, // the speed it has, before rounding
    rush = 0, // 1/s: how fast the logarithm of the speed changes (soft)
    given = 1, // the sim speed it set last
    fresh = 0, // what the player picked since the last picture
    ending = false;
  const chip = document.createElement('button');
  chip.id = 'autoChip';
  chip.hidden = true;
  $('speedBar').append(chip);

  // Simply flying, past the launch: nothing else is asked of the pilot.
  const free = m =>
    state === 'flying' &&
    !SW.race.here() && // (a race is flown by hand, at one speed)
    !SW.dream.on() &&
    SW.breakup.on() === !!m.falling &&
    (m.falling || m.lesson || (S.airT > 8 && !(S.ldT > 0) && !S.upright)) &&
    !S.stalled &&
    !S.spin &&
    !S.rolling &&
    !WO.on &&
    !SW.monkey.on() &&
    !staysUpright();
  function setSpeed(k, lit = cap) {
    given = Math.max(1, Math.round(k));
    if (simSpeed !== given || litSpeed !== lit) SW.setSimSpeed(given, lit);
    fresh = 0;
  }
  function stop(byPlayer, tap) {
    const was = mode;
    mode = null;
    ending = false;
    chip.hidden = true;
    if (simSpeed === given) SW.setSimSpeed(byPlayer || !was.leaves_at ? 1 : was.leaves_at()); // (else the player or a crash ahead has set another)
    fresh = 0;
    if (was.over) was.over(byPlayer, !!tap);
  }
  chip.addEventListener('pointerdown', e => {
    e.stopPropagation();
    e.preventDefault();
    tapped();
  });

  // A tap on the screen (input/devices.js) or on the button: true if there was a mode to end
  function tapped() {
    if (!mode) return false;
    if (mode.lesson) return true;
    if (mode.tap && !ending) {
      mode.tap();
      ending = true;
    } else stop(true, true);
    return true;
  }
  // Before the controls are read: they go on from where the hands had the bar, not from where the mode has it.
  function before() {
    if (mode) Object.assign(input, hands);
  }
  // A mode that goes before the one that is on starts, at the speed there is.
  function takeOver(dt) {
    for (const m of modes) {
      if (m === mode) return false;
      const most = m.start({ dt: dt * gamePace * now });
      if (!most) continue;
      if (mode.over) mode.over(false);
      mode = m;
      cap = most;
      ending = false;
      now = Math.min(now, cap);
      setSpeed(now);
      return true;
    }
    return false;
  }
  // After it, once a picture. dt: s of real time.
  function after(dt) {
    if (state === 'paused') return;
    if (mode) {
      Object.assign(hands, { roll: input.roll, pitch: input.pitch });
      if (!free(mode)) return stop(true);
      if (simSpeed !== given) {
        if (simSpeed === 1 || !fresh || mode.leaves) return stop(true, simSpeed === 1 && !!fresh); // (not picked by the player: a crash ahead, sim/fast-time.js)
        cap = simSpeed;
      }
      if (mode.yields && takeOver(dt)) return;
      const k = ending ? 0 : mode.frame(dt, now, cap);
      if (k === 'stop') return stop(true);
      ending = !k;
      const end = ending && mode.leaves_at ? mode.leaves_at() : 1,
        to = clamp(k || end, 1, cap);
      if (mode.soft) {
        const w = mode.soft[to > now ? 0 : 1];
        rush += w * (w * Math.log(to / now) - 2 * rush) * dt; // (critically damped)
        now = clamp(now * Math.exp(rush * dt), 1, cap);
      } else now = to > now ? Math.min(to, now * Math.exp(UP * dt)) : Math.max(to, now * Math.exp(-DOWN * dt));
      if (ending && now < end + 0.15) return stop(false);
      setSpeed(now, mode.lesson ? to : cap);
      chip.textContent = mode.text ? mode.text() : '';
    } else {
      for (const m of modes) {
        if (!free(m)) continue;
        const most = m.start({ dt: dt * gamePace * simSpeed });
        if (!most) continue;
        mode = m;
        cap = most;
        now = m.lesson ? 1 : simSpeed;
        rush = 0;
        ending = false;
        Object.assign(hands, { roll: input.roll, pitch: input.pitch });
        setSpeed(now, m.lesson ? 1 : cap);
        chip.hidden = !!m.lesson;
        chip.textContent = m.text ? m.text() : '';
        break;
      }
    }
    fresh = 0;
  }
  SW.autopilot = {
    modes,
    hands,
    before,
    after,
    picked: k => (fresh = k), // the sim speed was set (app/main-loop.js)
    steer(h) {
      if (mode && mode.steer) {
        Object.assign(input, hands);
        mode.steer(h);
      } else if (!mode) for (const m of modes) if (m.rest) m.rest(h);
    },
    tapped,
    felt(h) {
      for (const m of modes) if (m.felt) m.felt(h);
    },
    settle: dt => state === 'flying' && mode && mode.settle && mode.settle(dt),
    steady: () => !!mode && !!mode.settle, // it sets the glider's place and attitude itself, smoothly
    pace: () => (mode && mode.exact ? now : simSpeed), // the sim speed, not rounded on a ride: whole steps would be felt at 1x to 5x
    on: () => !!mode,
    is: m => mode === m,
    exact: () => !!mode && !!mode.exact,
    holdsBar: () => !!mode && !!mode.holdsBar,
    stop: () => mode && stop(true)
  };
})();
