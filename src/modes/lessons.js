/* The training hills' lessons (docs/TUTORIAL-PLAN.md): what each one sets, when it is passed, and how far you are. Lessons 1 and 2 on the
   small hill; 3 to 9 on the big one: straight, 45 and 90 degrees to each side, an S turn and a speed run.
   A lesson sets the hill, the wind, the glider (the Alpha) and the hour. It is flown until it is passed: a try costs nothing.
   To add or change a lesson: LESSONS. To change what passes: passes() and fault(), with the numbers in HOLD.
   In the air one short cue at a time says what to do (cue()). The help fades: all of it in lessons 1 and 2, the turns only in 3 to 7, none in 8 and
   9. After FAILS failed tries of a lesson all of it comes back (until the page is closed).
   The direction of a flight is that of its path over the ground, against the way the launch faces: degrees, minus to the left.
   A turn is judged by its barrel, from wherever you are: are you flying at it? (Its 45 or 90 degrees hold only from the turn point over the foot of the
   hill, and hardly anybody turns just there.)
   This file is the rules and the save. src/ui/menus.js starts a lesson (SW.lessons.start), lists them on the hills' page and shows the result.

   For whoever sends a pilot here (a career, say):
     SW.lessons.start(n)    fly lesson n (0 is the first). Without n: the first one not passed
     SW.lessons.passed(n)   has lesson n been passed?
     SW.lessons.done()      has the whole course been passed?
     SW.lessons.onPass      set to fn(n, done): called when a flight passes lesson n

   Saved on this device, in the game's store: lessons = how many have been passed, in order from the first.
   Uses: app/shared.js (store); in the air and once a flight is over: sim/flight-state.js (S, axes), app/run-state.js (state, landed),
     world/engine-world.js, input/input-state.js, sim/hill-flight.js (WHEELS, downhill).
   Used by: app/run-state.js, render/day-light.js, sim/launch.js, sim/hill-flight.js (track), ui/hud.js, ui/menus.js, ui/scoreboard-ui.js. */
(function () {
  'use strict';
  /* wind: the wind level (0 calm, 1 weak), straight up the slope. hour: on the clock, 8.25 = 8:15. task: what you read before the run.
     feet: only a landing on your feet passes. turn: the barrel to land facing (its angle in world/worlds/hills-ground.js), minus to the left; 0: straight the whole
     way; null: any way. via: the barrel to fly at first. wait: s after take-off before the cue says to turn (the Falcon would cut the
     corner of the woods). speed: the bar pulled in for some of the flight */
  const big = (name, hour, turn, task, more) => ({ name, hill: 'big', wind: 0, hour, turn, task, ...more });
  const LESSONS = [
    {
      name: 'First flight',
      hill: 'small',
      wind: 0,
      hour: 8,
      feet: true,
      task: 'Run with wings level. Just above the grass, push right out and land on your feet.'
    },
    {
      name: 'A little wind',
      hill: 'small',
      wind: 1,
      hour: 8.25,
      feet: true,
      task: 'A light wind up the slope: it lifts you off sooner. Land on your feet again.'
    },
    big('From the big hill', 8.5, 0, 'Fly straight at the middle barrel, the one with the windsock behind it, and land before it.'),
    big('45 left', 8.75, -45, 'Turn to the barrel 45 degrees left, level your wings, and land facing it.'),
    big('45 right', 9, 45, 'Turn to the barrel 45 degrees right, level your wings, and land facing it.'),
    big(
      '90 left',
      9 + 10 / 60,
      -90,
      'Fly out for two seconds, past the trees on your left. Then turn to the far left barrel, level your wings and land facing it.',
      { wait: 2 }
    ),
    big('90 right', 9 + 20 / 60, 90, 'Turn early to the far right barrel, 90 degrees. Level your wings and land facing it.'),
    big('S turn', 9 + 35 / 60, 45, '45 left, hold it a moment, then 45 right. Land facing that barrel.', { via: -45 }),
    big('Speed run', 9 + 50 / 60, null, 'Pull the bar in a little for 3 seconds or more, and let it out to land.', {
      speed: true
    })
  ];
  const TOTAL = LESSONS.length;
  const ON_FEET = ['perfect', 'firm', 'runout'],
    DOWN = [...ON_FEET, 'wheels', 'flop']; // on the big hill any of these will do
  /* straight: how far off the launch direction the whole flight may get, after the first `settle` s. end: the last s of the flight, over which a turn
     is judged: off, how far off its barrel (half way to the next one is about 22); bank, how far from level the wings. All angles in degrees.
     by: m from the barrel; nearer than that the direction to it says nothing */
  const HOLD = { straight: 15, settle: 0.5, end: 2, off: 22, bank: 20, by: 5 };
  /* the S turn's first leg: at most `off` short of its barrel, and turned at least `least`, for `time` s. The speed run: the bar at least `bar` in for
     `time` s, in one go or in pieces, and no belly flop. Seconds, not a share of the flight: a harder pull floats longer over the field, with the bar
     out. `bar` is a slight pull, on purpose: this low, a lot of it for long flies into the hill, and a tapped arrow key gives no more than a quarter.
     `much`: from here the cue says to ease out */
  const VIA = { off: 12, least: 15, time: 1 },
    FAST = { bar: 0.1, time: 3, much: 0.5 };
  /* The cues. low: m the wheels over the ground, from where it says push. slope: not over ground steeper than this, rad (a push only slows you there).
     bank: degrees from level that are worth a word. steer: degrees off straight. turn: degrees off the barrel. near: this close to the turn's direction, level out */
  const CUE = { low: 1.8, slope: 9 * DEG, bank: 8, steer: 6, turn: 10, near: 25 };
  const FAILS = 3;

  let flying = null, // the number of the lesson that is set up, null: a flight that is no lesson
    first = 0, // the lesson that is called number 1 (the Falcon's course in career mode begins at the big hill)
    after = null, // the lesson that the next try flies, once this one is passed
    path = []; // the flight under way, while it is in the air: [s after take-off, direction, bank, bar (more than 0: pulled in), x, z]
  const fails = {}; // failed tries, per lesson, since the page was opened

  const passedCount = () => Math.min(LESSONS.length, Math.max(0, parseInt(store.get('lessons') || '0', 10) || 0));
  const number = () => flying + 1 - first; // as the pilot reads it
  const lesson = () => (flying === null ? null : LESSONS[flying]);
  const passes = kind => kind !== 'crash' && (state === 'landed' || landed) && (lesson().feet ? ON_FEET : DOWN).includes(S.landKind);

  const side = angle => (angle < 0 ? 'left' : 'right'),
    mean = list => list.reduce((sum, v) => sum + v, 0) / list.length;
  // Where the pilot flies now: the direction over the ground and the bank, degrees
  function heading() {
    const st = E.world.start,
      v = S.vel;
    axes();
    return [Math.atan2(st.dx * v.z - st.dz * v.x, st.dx * v.x + st.dz * v.z) / DEG, Math.atan2(-_r.y, _u.y) / DEG];
  }
  const round = a => a - 360 * Math.round(a / 360); // -180 .. 180
  // From (x, z) to the barrel of that angle: { way: the direction, far: m }
  function toBarrel(angle, x = S.pos.x, z = S.pos.z) {
    const st = E.world.start,
      b = SW.hillsGround.barrels(GL.key).find(q => q.angle === angle),
      dx = b.x - x,
      dz = b.z - z;
    return { way: Math.atan2(st.dx * dz - st.dz * dx, st.dx * dx + st.dz * dz) / DEG, far: Math.hypot(dx, dz) };
  }
  // Has the first leg of an S turn been flown: far enough toward its barrel, for long enough in one piece?
  function went(via) {
    let from = null;
    for (const [t, way, , , x, z] of path) {
      const to = toBarrel(via, x, z).way * Math.sign(via);
      if (way * Math.sign(via) < Math.max(VIA.least, to - VIA.off)) from = null;
      else if (from === null) from = t;
      else if (t - from >= VIA.time) return true;
    }
    return false;
  }
  // How long the bar has been in, s
  const barIn = () => path.reduce((sum, p, i) => (i && p[3] >= FAST.bar ? sum + p[0] - path[i - 1][0] : sum), 0);

  // What was wrong with the flying of a big hill lesson, in a sentence; '' when it was as asked
  function fault({ turn, via, speed }) {
    if (!path.length) return 'Blink and you missed it. That one was too short to count, man.';
    if (speed) {
      if (S.landKind === 'flop') return 'Whoa, too much bar and you hit hard. A little is plenty.';
      return barIn() < FAST.time
        ? `You had the bar in ${barIn().toFixed(1)} seconds, and we want ${FAST.time}. Ease it in soon after take-off.`
        : '';
    }
    if (via && !went(via)) return `Go ${side(via)} first, friend. Point at that barrel, hang there a second, then come back.`;
    if (!turn) {
      const most = path.filter(p => p[0] > HOLD.settle).reduce((m, p) => (Math.abs(p[1]) > Math.abs(m) ? p[1] : m), 0);
      return Math.abs(most) > HOLD.straight
        ? `You wandered ${Math.round(Math.abs(most))} degrees to the ${side(most)}. Fix it early and gently, no big moves.`
        : '';
    }
    const last = path.filter(p => p[0] >= path[path.length - 1][0] - HOLD.end),
      flew = mean(last.map(p => p[1])),
      misses = last
        .map(([, way, , , x, z]) => ({ way, to: toBarrel(turn, x, z) }))
        .filter(p => p.to.far > HOLD.by)
        .map(p => round(p.way - p.to.way) * Math.sign(turn)),
      over = misses.length ? mean(misses) : 0; // more than 0: too far round; right at the barrel: 0
    if (Math.abs(over) > HOLD.off) {
      if (flew * turn < 0 && Math.abs(flew) > HOLD.straight)
        return `Ha, that was a turn to the ${side(flew)}. This one goes ${side(turn)}.`;
      return over > 0
        ? `You sailed ${Math.round(over)} degrees past the barrel. Level your wings sooner.`
        : `You came up ${Math.round(-over)} degrees short of the barrel. Start the turn sooner.`;
    }
    return mean(last.map(p => Math.abs(p[2]))) > HOLD.bank ? 'Still banked at the end there. Level your wings before you get low.' : '';
  }

  // The cue for the turn under way; '' when the pilot is doing it
  function steer({ turn, via, wait }, way, bank) {
    if (S.airT < (wait || 0)) return '';
    const want = via && !went(via) ? via : turn;
    if (!want) {
      if (Math.abs(way) > CUE.steer) return way > 0 ? 'STEER LEFT' : 'STEER RIGHT';
      return Math.abs(bank) > CUE.bank ? 'LEVEL THE WINGS' : '';
    }
    const left = round(toBarrel(want).way - way); // degrees still to turn, more than 0: to the right
    if (Math.abs(left) <= CUE.near && Math.abs(bank) > CUE.bank) return 'LEVEL THE WINGS';
    return Math.abs(left) > CUE.turn ? `TURN ${side(left).toUpperCase()}` : '';
  }
  // The one thing to do now, in the air; '' when there is nothing to say
  function cue() {
    const l = lesson();
    if (!l || state !== 'flying' || S.rolling) return '';
    const full = l.feet || (fails[flying] || 0) >= FAILS;
    if (!full && (l.via || l.speed)) return ''; // (the last two are flown without help)
    const [way, bank] = heading(),
      low = S.airT > 2 && S.pos.y - E.groundAt(S.pos.x, S.pos.z) - SW.hillFlight.WHEELS < CUE.low;
    const push = low && SW.hillFlight.downhill(S.vdir.x, S.vdir.z, 3) < CUE.slope; // (near the ground, past the hill)
    if (l.speed) {
      if (push) return 'LET IT OUT';
      if (input.pitch > FAST.much) return 'EASE OUT';
      return !low && input.pitch < FAST.bar && barIn() < FAST.time ? 'PULL IN A LITTLE' : '';
    }
    if (full && push) return 'PUSH NOW';
    if (l.feet) return Math.abs(bank) > CUE.bank ? 'LEVEL THE WINGS' : '';
    return steer(l, way, bank);
  }

  // The barrel to fly at now, for the marker over it (ui/hud.js): { x, z }, or null
  function aim() {
    const l = lesson();
    if (!l || l.hill !== 'big') return null;
    const angle = l.via && !went(l.via) ? l.via : l.turn || 0;
    return SW.hillsGround.barrels(GL.key).find(b => b.angle === angle);
  }

  SW.lessons = {
    LESSONS,
    aim,
    cue,
    onPass: null,
    on: () => flying !== null,
    current: () => flying,
    number,
    passed: n => n < passedCount(),
    done: () => passedCount() >= TOTAL,
    // The first lesson not passed yet; all passed: the last one
    next: () => Math.min(passedCount(), LESSONS.length - 1),
    // A lesson can be flown when the one before it is passed
    open: n => n >= 0 && n < LESSONS.length && n <= passedCount(),
    // What the lesson that is set up asks of the flight; null outside a lesson
    hill: () => (lesson() ? lesson().hill : null),
    wind: () => (lesson() ? lesson().wind : null),
    hour: () => (lesson() ? lesson().hour - SW.career.lessonEarlier() : null), // (career mode begins at 7)
    task: () => (lesson() ? `LESSON ${number()}: ${lesson().task}` : ''),
    // Set lesson n up (SW.lessons.start in menus.js flies it), or none. from: career mode says which lesson is number 1, and that n may be flown
    set(n, from) {
      first = from || 0;
      flying = from !== undefined || SW.lessons.open(n) ? n : null;
      after = null;
      path.length = 0;
    },
    leave() {
      flying = after = null;
    },
    // The next try begins: after a pass it is the next lesson
    again() {
      if (after !== null) flying = after;
      after = null;
      path.length = 0;
    },
    // Each step in the air (sim/hill-flight.js low): where the flight is going, and how far it is banked
    track() {
      if (lesson() && !lesson().feet) path.push([S.airT, ...heading(), input.pitch, S.pos.x, S.pos.z]);
    },
    // The flight of a lesson is over. kind: showResult's. Returns { tag, title, button, note } for the results screen; null outside a lesson
    judge(kind) {
      if (!lesson()) return null;
      const n = flying,
        tag = `LESSON ${number()} · ${lesson().name.toUpperCase()}`;
      const down = passes(kind),
        sentence = down && !lesson().feet ? fault(lesson()) : ''; // (a bad landing has the instructor's own sentence)
      if (!down || sentence) {
        fails[n] = (fails[n] || 0) + 1;
        return { tag, title: 'Try again', button: 'TRY AGAIN', sentence, note: '' };
      }
      store.set('lessons', String(Math.max(passedCount(), n + 1)));
      const more = n + 1 < LESSONS.length;
      if (more) after = n + 1;
      if (SW.lessons.onPass) SW.lessons.onPass(n, SW.lessons.done());
      return {
        tag,
        title: 'Passed',
        button: more ? 'NEXT LESSON' : 'FLY IT AGAIN',
        note: more ? '' : 'That is the whole course.'
      };
    }
  };
})();
