/* What sets one Full day at Lookout apart from the next: when the wind turns away from the launch, and whether the clouds over-develop
   (docs/FULL-DAY.md, "No two days alike"). The curves in src/sim/day.js are the ordinary day; this file bends them, by a plan that is drawn when the
   day begins and kept with it (src/modes/full-day.js), so that a day stays the same however often you leave it and come back.

   A plan is { kind, spells: [{ at, till, aim }], over: { from, full, clears } or null, air }, hours on the clock:
     air      only on the weather days of a new career (modes/career-weather.js): { strength, gusts, edges, field }, any of them, x all day
     spells   the wind swings round to `aim` (deg from the launch heading, + = from the right) between `at` and `till`: a cross wind, which is hard
              to launch in, or one from behind, which nobody launches in. There are more of them as the day goes on (SHARE), and fewer again in the
              evening. Between them the wind is the day's own.
     over     over-development: the cumulus outgrow the sky from `from` on, and at `full` they shut out the sun. Without sun there are no
              thermals, and the wind goes slack, so the ridge does not carry either. At `clears` the sky begins to open; null: never. There is no
              glass-off that evening, open sky or not.
   The kinds, one a day (KINDS): 'usual', 'back' (the wind blows over the back from late morning to the evening) and 'develops'.
   Where the game has the aerotow from the field (draw's `tow`), some days are 'north' or 'south' too (TOW): the wind blows along the landing field from
   dawn to dusk, at every height, which is across the launch or over its back. Nobody launches the mountain then; the tug flies (src/sim/aerotow.js).
   'steady' has nothing of all this: a school day, the tests, and a day saved before there were plans.

   What shape() writes into the numbers of an hour, on top of changing the ones that are there:
     veer    0..1, how far the wind has swung from the day's own direction to `aim`
     aim     deg, where it swings to
     all     1 when the wind has swung at every height (a north or south day), 0 when at launch only
     grown   0..1, how far the clouds are on the way to over-developing
     grey    0..1, how much of the sun they shut out

   To change: how often in KINDS and SHARE, how long in SPELL, how far off in AIM, the clouds in OVER.
   Uses: util/util.js.
   Used by: sim/day.js (shape), sim/wind.js (all), modes/full-day.js (draw), dev/dev-screen.js, ui/setup-area.js. Tests: tests/day-weather.cjs. */
(function () {
  'use strict';
  const { lerp, smooth, linear } = SW.util;

  const KINDS = { develops: 0.2, back: 0.15 }, // how many days are like this; the rest are usual ones
    /* How much of the time the wind is off by the hour, 0..1, on an average day. What comes out is less, as it needs time to swing and to rest
       between two spells: about 0.1 at 10:30, 0.2 at noon, 0.35 at 2 PM and 0.45 at 4 (tests/day-weather.cjs prints it)... */
    SHARE = linear([[9.5, 0], [10, 0.12], [12, 0.32], [14, 0.6], [16, 0.76], [17.5, 0.55], [18.5, 0.18], [19.5, 0.1]]), // prettier-ignore
    RESTLESS = [0.5, 1.5], // ...and how much less or more often it turns on a single day
    BEHIND = linear([[10, 0.25], [13, 0.4], [16, 0.55]]), // prettier-ignore
    // (BEHIND: the share of the spells that come from behind; the others are cross)
    SPELL = {
      long: [0.5, 1.1], // h, from the first turn to the last
      turn: 0.2, // h that the wind takes to swing round, and back
      apart: 0.3 // h at least between two spells
    },
    AIM = { cross: [55, 85], behind: [125, 170] }, // deg off the launch heading, to either side
    BACK = { at: [11, 12.25], till: [17, 18.75] }, // a day that blows over the back
    /* North and south days. share: how many of the days, both together, where there is a tug; they are taken from the usual days only. aim: where the
       wind comes from, deg from the launch heading: Lookout's field runs 76 deg to the right of it (tests/day-weather.cjs checks that against the map). */
    TOW = { share: 0.2, aim: { north: 76, south: -104 }, at: 5, till: 23 },
    OVER = {
      peak: [12.75, 14.75], // when the clouds begin to outgrow the sky, as a rule...
      other: [11.75, 16], // ...and on the few days when it is not at the peak
      rare: 0.12, // how few
      takes: [0.6, 1], // h until the sun is gone
      clears: { chance: 0.4, at: [16.75, 18], takes: 1 }, // some days open up again for the evening
      cloud: 2, // the clouds then: size, x a midday flight's (they run into each other)...
      tall: 1.1, // ...and height for their width. (Ultra draws clouds up to 760 m high: TALL in render/ultra/clouds.js)
      pull: 0.15, // how much stronger the thermals are while the clouds grow
      wind: 0.35 // the share of the wind that is left under them
    };
  const PICKS = ['chance', 'steady', 'usual', 'back', 'develops', 'north', 'south']; // DEV > WEATHER

  const between = ([least, most], random) => least + (most - least) * random(),
    short = v => Math.round(v * 1000) / 1000,
    side = random => (random() < 0.5 ? -1 : 1);
  const steady = () => ({ kind: 'steady', spells: [], over: null });

  // The spells of an ordinary day between two hours. The chance that one begins grows until it has come (a draw of `due`).
  function drawSpells(from, to, random) {
    const spells = [],
      restless = between(RESTLESS, random),
      mean = (SPELL.long[0] + SPELL.long[1]) / 2,
      STEP = 0.02; // h
    const draw = () => -Math.log(1 - random());
    let due = draw();
    for (let h = from; h < to - SPELL.long[0]; h += STEP) {
      const share = Math.min(0.85, SHARE(h) * restless);
      due -= (STEP * share) / ((1 - share) * mean);
      if (due > 0) continue;
      const behind = random() < BEHIND(h),
        till = Math.min(to, h + between(SPELL.long, random));
      spells.push({ at: short(h), till: short(till), aim: Math.round(side(random) * between(behind ? AIM.behind : AIM.cross, random)) });
      h = till + SPELL.apart;
      due = draw();
    }
    return spells;
  }

  // A plan for a new day. pick: 'chance', or the kind it has to be. tow: there is a tug here, so chance may make it a north or a south day.
  function draw(pick = 'chance', random = Math.random, tow = false) {
    if (pick === 'steady') return steady();
    const luck = random(),
      windDay = tow && luck >= 1 - TOW.share ? (luck >= 1 - TOW.share / 2 ? 'north' : 'south') : '',
      kind =
        pick !== 'chance' ? pick : luck < KINDS.develops ? 'develops' : luck < KINDS.develops + KINDS.back ? 'back' : windDay || 'usual',
      [first, last] = [9.5, 20];
    if (kind === 'north' || kind === 'south')
      return { kind, spells: [{ at: TOW.at, till: TOW.till, aim: TOW.aim[kind], all: true }], over: null };
    if (kind === 'back') {
      const at = short(between(BACK.at, random)),
        till = short(between(BACK.till, random)),
        all = { at, till, aim: Math.round(side(random) * between(AIM.behind, random)) };
      return {
        kind,
        spells: [...drawSpells(first, at - SPELL.apart, random), all, ...drawSpells(till + SPELL.apart, last, random)],
        over: null
      };
    }
    const spells = drawSpells(first, last, random);
    if (kind !== 'develops') return { kind, spells, over: null };
    const from = between(random() < OVER.rare ? OVER.other : OVER.peak, random),
      { chance, at } = OVER.clears;
    return {
      kind,
      spells,
      over: {
        from: short(from),
        full: short(from + between(OVER.takes, random)),
        clears: random() < chance ? short(between(at, random)) : null
      }
    };
  }

  // Bends the numbers of an hour (out: SW.day.now, or another set like it) by the day's plan.
  function shape(plan, hour, out) {
    out.veer = out.aim = out.all = out.grown = out.grey = 0;
    if (!plan) return out;
    for (const { at, till, aim, all } of plan.spells) {
      if (hour <= at || hour >= till) continue;
      out.veer = smooth(at, at + SPELL.turn, hour) * smooth(till, till - SPELL.turn, hour);
      out.aim = aim;
      out.all = all ? 1 : 0;
    }
    for (const k in plan.air) out[k] *= plan.air[k];
    const { over } = plan;
    if (over) out.glass = 0;
    if (!over || hour <= over.from) return out;
    const left = over.clears === null ? 1 : smooth(over.clears + OVER.clears.takes, over.clears, hour),
      middle = (over.from + over.full) / 2,
      grown = (out.grown = smooth(over.from, over.full, hour) * left),
      grey = (out.grey = smooth(middle, over.full, hour) * left),
      sun = 1 - grey;
    out.cloud = lerp(out.cloud, OVER.cloud, grown);
    out.tall = lerp(out.tall, OVER.tall, grown);
    out.cover = lerp(out.cover, 1, grown);
    out.strength *= (1 + OVER.pull * grown) * sun;
    out.edges *= sun;
    out.gusts *= sun;
    out.field *= sun;
    out.wind *= lerp(1, OVER.wind, grey);
    return out;
  }

  // What a day has gone through by an hour, for its results: 'back', 'develops', 'north', 'south' or '' (nothing out of the ordinary)
  function happened(plan, hour) {
    if (!plan) return '';
    if (towDay(plan)) return plan.kind;
    if (plan.kind === 'develops') return hour > plan.over.full ? 'develops' : '';
    return plan.kind === 'back' && hour > 14 ? 'back' : '';
  }

  // Is it a north or a south day?
  const towDay = plan => !!plan && (plan.kind === 'north' || plan.kind === 'south');

  SW.dayWeather = { draw, steady, shape, happened, towDay, KINDS, PICKS, SPELL, OVER, TOW };
})();
