/* The monkey bar position, a trick: the pilot lets go of the base tube, holds the down tubes and puts both feet on the bar. Like a grind, it pays for
   as long as it is held, more every second and much more close to the ground, trees or buildings.
     flying     flat rolls only (BAR.bank), at a slow rate, and the bar in or out for BAR.reach seconds at a time: then it is back at trim until the pilot
                has let go of it for BAR.rest seconds (bar(), called by readInput in input/devices.js). Going from in to out starts a new count, so a
                dive can be pushed out of. Pushed out and held, the wing stalls: from trim, and higher up out of a dive. You stay on the bar while it
                drops its nose and flies again. No wingovers, loops or spins from here
     air        standing up in the wind is a lot of drag: it sinks about twice as fast and a dive's speed is soon gone (sink(), sim/flight.js). With the
                weight up high and only the feet on the bar, every bump throws the wing about, and a strong wind does it all the time (rough(), sim/wind.js).
                All of it comes in with S.barK, so without the monkey bar nothing in the flight model differs
     ends       with the button again (back to prone), upright on final, in a spin, or with the sim speed over 1x
     points     so much a second, growing over BAR.grows seconds. In free flight they are kept as they come (FF.monkey), in freestyle they go into the
                combo. Crash out of it and that one's points are gone. After BAR.pays seconds in one go it pays no more. A repeat is worth less, as in award()
     where      free flight and freestyle, not at the training hills, in lessons or in competitions. In career mode on every day of daily flying once
                Joe has told you about it (card `monkey`, modes/career.js)
   Drawn by render/pilot-pose.js (MONKEY); how far the pilot has got into it is S.barK, 0 .. 1 (changePose, render/glider-model.js).
   To change: BAR below.
   Uses: app/shared.js, sim/flight-state.js, app/run-state.js, sim/free-score.js, sim/tricks.js, sim/scoring.js, sim/wingover.js, sim/launch.js (staysUpright),
     modes/freestyle.js, modes/highlights.js, modes/career.js, audio/audio.js, sim/wind.js. Used by: input/devices.js, sim/flight.js, sim/wind.js,
     sim/ground-effect.js, sim/autopilot.js, input/key-bank.js, app/main-loop.js, app/run-state.js, sim/scoring.js, sim/free-score.js, modes/freestyle.js, modes/career-tasks.js, render/glider-model.js. Test: tests/monkey-bar.cjs. */
SW.monkey = (() => {
  'use strict';
  const BAR = {
    bank: 24 * DEG, // the most bank it can ask for
    pitch: { in: 0.85, out: 1 }, // how much of the bar's travel is left, in and out...
    quick: 2, // ...and this many times sooner than the hands ask for it: there is only a second
    reach: { in: 3, out: 6 }, // s it can be held in, for a dive, and out, for the stall (it takes a moment to get back)...
    rest: 0.8, // s at the middle before it can be moved again
    sink: 1.2, // m/s: what its drag costs at trim. It grows with the cube of the speed
    bumps: 6.4, // how many times rougher the air feels
    windy: 2.24, // the roughness that the wind alone gives, at its strongest (as turb.I)...
    wind: [3, 20], // m/s: ...from this much wind to this much
    wildest: 2.9, // the most roughness of it all
    enter: 50 * DEG, // steeper than this the feet don't find the bar
    rate: { free: 3, trick: 40 }, // points a second to begin with, in free flight and in freestyle
    grows: 5, // s: after so long it is twice that, then three times...
    most: 5, // ...and never more than this many times
    near: 3, // right beside something it is worth up to this many times more on top
    pays: 60 // s in one go
  };
  let on = false,
    held = 0, // s the bar has been away from the middle...
    side = 0, // ...in (1) or out (-1)
    idle = 0, // s it has been back there
    spent = false, // the arms have given out
    time = 0, // s in place, this time
    points = 0, // of this time
    count = 0, // how many times it scored on this flight...
    longest = 0; // ...and the longest of them, s
  const btn = $('btnMonkey'),
    tape = $('monkeyTape');

  // Is it a trick you have, on this kind of flight?
  const offered = () =>
    !staysUpright() &&
    (SW.career.on()
      ? SW.career.daily() && SW.career.monkey()
      : (mode === 'free' || mode === 'trick') && !SW.dream.on() && !SW.lessons.on() && !SW.wingman.on() && !(SW.day.on && SW.fullDay.comp()));
  const flying = () => state === 'flying' && !S.upright && !S.rolling && S.airT > 8 && !(S.ldT > 0) && !SW.ferry.on() && !SW.igc.on();
  const upset = () => S.spin || WO.on || S.loopOn || S.rollOn;
  function start() {
    if (SW.autopilot.on() && !SW.autopilot.tapped()) return;
    axes();
    if (upset() || S.stalled || S.pose < 0.9 || Math.abs(Math.atan2(-_r.y, _u.y)) > BAR.enter) return showFlash('LEVEL OUT FIRST', 'bad');
    if (simSpeed !== 1) SW.setSimSpeed(1);
    on = true;
    spent = false;
    held = side = idle = time = points = 0;
    beep(780, 0.08, 0.1);
    vibrate(20);
  }
  function end() {
    if (!on) return;
    on = false;
    if (time >= 1) {
      count++;
      longest = Math.max(longest, time);
      const pts = Math.round(points),
        name = `MONKEY BAR ${time.toFixed(1)} s`;
      hlMark('monkey', 'MONKEY BAR', freestyle() ? pts : 1000, { dur: time });
      showFlash(xcMode() ? name : `${name}  +${fmtN(pts)}`, 'trick');
      beep(990, 0.1, 0.15);
    }
  }
  function toggle() {
    if (!offered() || !flying()) return;
    if (on) end();
    else start();
  }
  // What is left of the bar: [roll, pitch], each -1 .. 1, of what the hands ask for. dt: s of real time
  function bar(r, p, dt) {
    if (!on || state !== 'flying') return [r, p];
    if (Math.abs(p) > 0.06) {
      if (Math.sign(p) !== side) {
        side = Math.sign(p);
        held = 0;
        spent = false;
      }
      held += dt;
      idle = 0;
      if (held > (side > 0 ? BAR.reach.in : BAR.reach.out)) spent = true;
    } else if ((idle += dt) > BAR.rest) {
      held = side = 0;
      spent = false;
    }
    return [
      (r * BAR.bank) / Math.max(GL.bankMax, BAR.bank),
      spent ? 0 : clamp(p * BAR.quick, -1, 1) * (p < 0 ? BAR.pitch.out : BAR.pitch.in)
    ];
  }
  // m/s of sink that the pilot's drag adds at speed v
  const sink = v => (S.barK ? S.barK * BAR.sink * (v / GL.vTrim) ** 3 : 0);
  // How rough the air is up there, from how rough it is (I)
  const rough = I =>
    S.barK ? lerp(I, Math.max(I, Math.min(BAR.wildest, I * BAR.bumps + BAR.windy * U.smooth(...BAR.wind, wind.speed))), S.barK) : I;
  // Points a second after t seconds, prox m from the nearest thing
  function rate(t, prox) {
    if (t > BAR.pays) return 0;
    const c = clamp(1 - Math.max(0, prox) / ZONE, 0, 1);
    return (
      BAR.rate[freestyle() ? 'trick' : 'free'] *
      Math.min(BAR.most, 1 + t / BAR.grows) *
      (1 + BAR.near * c * c) *
      Math.max(0.2, 0.8 ** count)
    );
  }
  // Each step of the flight, h s
  function step(h) {
    if (!on) return;
    if (!flying() || upset() || simSpeed !== 1) return end();
    if (S.barK < 1) return; // (still climbing into it)
    const more = rate(time, S.prox) * (freestyle() ? score.mult : 1) * h;
    time += h;
    points += more;
    if (freestyle()) {
      score.combo += more;
      score.outT = 0;
    } else FF.monkey += more;
    SW.careerTasks.held(time);
  }
  // A crash: what this one was worth is gone (in freestyle the whole combo is)
  function fell() {
    if (on && !freestyle()) FF.monkey -= points;
    on = false;
  }
  function reset() {
    on = false;
    S.barK = 0;
    count = longest = 0;
  }
  // Once a picture
  function draw() {
    const show = offered() && flying();
    if (btn.hidden === show) btn.hidden = !show;
    if (show) btn.setAttribute('aria-pressed', on);
    tape.hidden = !(on && time > 0);
    if (tape.hidden) return;
    tape.firstElementChild.textContent = `MONKEY BAR ${time.toFixed(1)} s`;
    tape.lastElementChild.textContent = time > BAR.pays ? 'NO MORE POINTS' : xcMode() ? '' : `+${fmtN(points)}`;
    tape.classList.toggle('hot', S.prox < HOT);
  }
  // At once under a finger, also while another one steers. (A click without a pointer: Enter on the button)
  btn.addEventListener('pointerdown', e => {
    e.preventDefault();
    e.stopPropagation();
    toggle();
  });
  btn.addEventListener('click', e => {
    if (!e.detail) toggle();
  });
  return {
    BAR,
    on: () => on,
    offered,
    toggle,
    end,
    bar,
    sink,
    rough,
    rate,
    step,
    fell,
    reset,
    draw,
    time: () => time,
    sum: () => ({ count, longest })
  };
})();
