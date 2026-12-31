/* Scenic Route: the calm mode's switchboard. Scenic Route is a slow day out in the sky: a trip of a few legs, each from one place to a landing
   field. You circle under a cloud for as long as you like, look around, and pick where to glide next: another cloud, or the field. The glider
   follows that line by itself when you let go. No clock, no crash, nothing to beat; a journal page fills with the places and the sights
   (docs/SCENIC-ROUTE.md is the design and the guide to its files). This file holds what every other file of the mode shares and nothing
   that draws or flies:
     SW.scenic.cfg        every number of the mode's balance, in one place
     SW.scenic.route      the route being flown (its legs and sights)
     SW.scenic.trip       the day out under way (the leg, the journal notes so far)
     SW.scenic.leg        the leg being flown (the field, the target, where the glide reaches)
     SW.scenic.save       what is kept between visits (sights found, the trip under way), under the saved key `scenic`
     SW.scenic.on / emit  the mode's events: the rules announce what happened, and the picture, the sound and the screens answer
   Classic script; everything is inside one function, and only SW.scenic is added to the page.
   Uses: util/util.js (SW), app/shared.js (store). Used by: every file in src/scenic/, app/main-loop.js and sim/launch.js (the three hooks).
   Load order: first of the src/scenic/ files, after app/main-loop.js.

   The phases (SW.scenic.phase):
     'off'      the simulator is in charge; nothing of the mode runs
     'title'    the mode's first screen
     'flyover'  the camera shows the leg from its start to its field; nobody flies
     'plan'     looking around: the glider waits (on the ramp, or circling at the top of a cloud) while you pick where to go next
     'fly'      gliding: toward the target by itself, or wherever your hands take it
     'climb'    circling up under a cloud; at the top it becomes 'plan'
     'down'     touched down: the wing settles, the eye goes to the spot
     'lift'     came down away from the field: a breeze carries you back up to the last cloud
     'arrive'   the leg's note for the journal
     'journal'  the day's page, after the last leg
   SW.scenic.active is true in every phase but 'off'.

   The events (name: what it carries). Listeners must not throw; one that does is reported once and the rest still run.
     phase       { from, to }
     dayStart    { route }
     legStart    { leg, n }                   the flyover of leg n (1..) begins
     setOff      { leg, n }                   the flyover is over; the first look around begins
     aim         { target }                   while planning: the target being looked at (null: none)
     go          { target }                   the player has picked it; the glide begins
     thermalIn   { thermal }   thermalOut { thermal }    flew into, out of, the air of a thermal
     climbStart  { thermal }                  the glider begins to circle up
     top         { thermal }                  it is as high as this cloud takes it; the look around begins
     climbEnd    { thermal }                  it has left the circle
     sight       { sight, n, fresh }          flew by a sight; n: how many this trip; fresh: never seen before
     reach       { on }                       the glide now reaches the field (on true), or no longer does
     touch       { onField, dist, soft }      touched down; dist: m to the field's spot
     lift        {}                           came down away from the field: the breeze carries you back up
     arrive      { leg, n, dist, spot, clouds, sights }   landed on the field; spot: on the spot
     dayEnd      { notes }
     frame       { dt, gdt, t }               once a picture: dt real s, gdt game s, t s since the page opened
     toast       { text }                     a line for the screen to show for a moment
*/
'use strict';
(() => {
  const FT = 0.3048;
  /* ---------- The balance: every number of the mode ----------
     Distances are metres, speeds m/s, times seconds of real time unless marked (game s). */
  const cfg = {
    sky: {
      base: 500, // m above the first landing field: cloud base. Low, so that a climb takes seconds and every cloud is close above you
      wind: 1, // the game's wind level for a trip: 1 is a light breeze, enough for the windsock to point
      hours: [9.25, 19.2] // the hour of the day on the first and on the last leg, when a leg names none
    },
    thermal: {
      r: 150, // m: how wide a thermal is, when a leg gives it no size
      climb: 5.5, // m/s: how fast the air rises in a thermal that the glider circles in
      pass: 1.2, // m/s: what it gives a glider that only flies through: about the glider's own sink, so it keeps its height there
      core: 0.55, // the share of the radius with all of it; it fades from there to the edge
      under: 60, // m under cloud base: where a thermal ends
      floor: 45 // m over the ground: under this a thermal carries nobody
    },
    ride: {
      pace: 4, // the sim speed a climb goes up to: the climb of a minute and more passes in some 15 s
      bank: 24 * (Math.PI / 180), // rad: how steep the circle is
      ring: 55, // m: its radius
      least: 25, // m of climb that must be left under the top for a tap to start a climb
      low: 50, // m over the ground: under this no climb starts
      over: 2.2, // s: how long the circle takes to move over the thermal's middle
      take: 0.7 // the share of a thermal's radius at which the cloud that was picked takes the glider
    },
    hands: {
      roll: 0.55, // the share of the bar's roll that the hands may use: banks up to some 40 degrees, no steep spirals
      push: 0.3, // the furthest push out: slower, and never a stall
      pull: 0.18, // how much further than at rest the bar comes in at the most: a little faster, never a dive
      brake: 2.6, // m/s more sink with the bar pulled all the way in, as a drogue chute gives: the way down to a field
      idle: 1.3, // s without a hand on the bar before the glider follows the line again
      felt: 0.06 // the least bar that counts as a hand on it
    },
    follow: {
      gain: 0.9, // bar per rad off the line
      pace: 2, // the sim speed of the long middle of a glide that flies itself (a hand on the bar: the game's own speed)
      keep: 8, // m of height kept in hand over what the glide to the field needs, close to it
      near: 300, // m from the field: further out than this, more is kept in hand
      far: 0.06, // m more kept in hand for each m further out than that: it stays high, and comes down late
      full: 30, // m in hand over that at which the bar is pulled in all the way
      clear: 45, // m over the ground on the way that are not given away (trees, and some air over them)
      high: 38, // m over the field: lower than this and past the spot, it does not turn back
      // Too high for the last slope, it circles down first: whole circles, so that it comes out of each one facing the windsock again.
      steep: 0.42, // m down for each m forward: the most the last slope can take off (less in a fast, flat glider: flight.js steepest)...
      over: 15, // ...and m more than that over the field before it circles
      // The last stretch to the windsock is flown down a steady slope. The air itself carries the glider on to it: an unseen hand.
      final: 350, // m from the spot: where the slope begins
      slope: 0.22, // m down for each m forward
      end: 1, // m over the field where the slope ends...
      short: 18, // ...this many m before the spot: the flare takes it from there
      hold: 0.6, // m/s of air for each m off the slope
      down: 4.5, // m/s: the most the air sinks for it
      up: 1.5 // m/s: the most it rises for it
    },
    land: {
      spot: 8, // m from the middle of the field's spot: on the spot
      field: 60, // m from the spot: on the field, and the leg is flown
      upright: 30, // m over the ground: the pilot goes upright by himself on the way in to the field...
      low: 9, // ...and anywhere else only this low: a hill under a glide is no landing
      flare: 3, // m over the ground: the wing flares by itself
      settle: 0.8, // m/s: how fast it comes down through the flare; the air under the wing holds it to that...
      slow: 0.6, // ...times this at the least and...
      fast: 1.85, // ...times this at the most when the glider flies itself in: what brings it down at the spot (flight.js settleFor)...
      last: 0.3, // ...aiming to be this many m up...
      early: 3, // ...this many m before the spot, so that the last of it is gentle and ends on the spot
      cushion: 4, // ...by this many m/s of rising air for each m/s too fast, each s...
      most: 5, // ...and no more than this, m/s
      slope: 0.35 // the steepest ground that counts as a field
    },
    plan: {
      spare: 0.08, // the share of the height a glide needs that is kept back when the screen says "reaches"
      cloud: 80, // m over the ground under a cloud that the glide must still have there
      field: 30, // m over the field that it must still have there
      clear: 45, // m over the ground that the straight line must keep all the way (trees, and some air over them)
      turn: 1.4 // 1/s: how fast the eye turns to the target looked at
    },
    sight: {
      r: 280, // m: flown by this close...
      high: 210, // ...and no higher than this over it, a sight is seen: from high up it is a speck, so a sight is flown down to
      pass: 115, // m over the ground: how low the glide to a cloud over a sight comes in, for a close look
      early: 40, // m before the ring where its cloud takes the glider: there a glide sent to a sight's cloud has the sight, however high
      look: 6.5, // s: how long the close look lasts (scenic/view.js)
      least: 2 // s of it that are shown whatever else happens
    },
    lift: { secs: 2.2 }, // s the screen takes to carry you back up
    down: { secs: 2.6, off: 3.6 }, // s after a touchdown before the note, and (off the field) before the breeze: the wing settles, the line is read
    flyover: { secs: 11, hold: 2.5, skip: 1.2 }, // s the camera takes from the start to the field; s it stays there; s before a tap may end it
    /* What each glider flies in this mode with no hand on the bar: rest: where the bar rests (0 the glider's own trim, above it pulled in),
       ld: m forward for each m down there in still air, v: its speed, m/s. ld and v were measured in the simulator at that rest; the rests
       are picked so that the gliders make a ladder, from the gentle Falcon that needs every cloud to the T3 that crosses the valley.
       A glider not listed flies at its trim, with numbers from its polar. */
    gliders: {
      falcon: { rest: 0.1, ld: 6.4, v: 9.6 },
      malibu: { rest: 0.25, ld: 7.6, v: 11 },
      sport: { rest: 0.1, ld: 8.4, v: 16 },
      gecko: { rest: 0, ld: 8.5, v: 15.7 },
      rx: { rest: 0, ld: 11, v: 16.1 },
      t3: { rest: -0.15, ld: 11.6, v: 14.5 }
    }
  };

  /* ---------- The gliders to pick from ----------
     key: the glider in config/gliders.js. stats: 1..5, for the bars on the screen only. */
  const gliders = [
    { key: 'falcon', name: 'Falcon 4', line: 'Slow and gentle. Sets down anywhere.', stats: { reach: 1, ease: 5 } },
    { key: 'malibu', name: 'Malibu 2', line: 'Just as gentle, with a little more reach.', stats: { reach: 2, ease: 5 } },
    { key: 'sport', name: 'Sport 3', line: 'Carries further and still lands easily.', stats: { reach: 3, ease: 4 } },
    { key: 'gecko', name: 'Gecko 155', line: 'A long, flat glide. Likes room to come down.', stats: { reach: 4, ease: 3 } },
    { key: 'rx', name: 'Litespeed RX', line: 'Crosses the valley in one glide.', stats: { reach: 5, ease: 2 } },
    { key: 't3', name: 'T3 144', line: 'The flattest glide there is.', stats: { reach: 5, ease: 2 } }
  ];

  /* ---------- What is kept between visits ---------- */
  const KEY = 'scenic';
  const freshSave = () => ({
    v: 1,
    trips: 0, // days out finished
    glider: 'falcon',
    route: 'lookout',
    sights: {}, // by route key: { sight key: true } for every sight ever seen
    closest: {}, // by route key: the closest touchdown to the spot on each leg, m
    under: null, // the trip under way, to go on with: { route, i, notes: [] }
    seen: {} // hints shown once
  });
  function loadSave() {
    try {
      const got = JSON.parse(store.get(KEY) || 'null');
      if (got && got.v === 1) return Object.assign(freshSave(), got);
    } catch (e) {
      /* a broken save: start again */
    }
    return freshSave();
  }

  const routes = [];
  const hooks = {};
  const told = new Set();
  const N = (SW.scenic = {
    active: false,
    phase: 'off',
    cfg,
    gliders,
    routes,
    route: null, // the route in use (src/scenic/routes/*.js)
    trip: null, // { route, i, notes: [], glider, sights: n }
    leg: null, // see rules.js startLeg()
    save: null,
    errors: [],
    FT,
    // A route registers itself (src/scenic/routes/*.js). The fields are described in docs/SCENIC-ROUTE.md.
    addRoute(def) {
      const at = routes.findIndex(c => c.key === def.key);
      if (at >= 0) routes[at] = def;
      else routes.push(def);
      if (!N.route || N.route.key === def.key) N.route = def;
    },
    routeOf: key => routes.find(c => c.key === key) || routes[0],
    glider: key => gliders.find(g => g.key === key) || gliders[0],
    // Which of a route's sights have ever been seen: { key: true }
    seenOf: key => N.save.sights[key] || (N.save.sights[key] = {}),
    // Listen for an event.
    on(name, fn) {
      (hooks[name] || (hooks[name] = [])).push(fn);
    },
    // Tell every listener. A listener that throws is reported once and does not stop the others or the game.
    emit(name, data) {
      const list = hooks[name];
      if (!list) return;
      for (let i = 0; i < list.length; i++) {
        try {
          list[i](data);
        } catch (e) {
          N.fail(name, e);
        }
      }
    },
    fail(where, e) {
      const what = where + ': ' + ((e && e.message) || e);
      if (told.has(what)) return;
      told.add(what);
      N.errors.push(what);
      console.error('[scenic] ' + what, e);
    },
    setPhase(to) {
      const from = N.phase;
      if (from === to) return;
      N.phase = to;
      N.active = to !== 'off';
      document.body.classList.toggle('scenic', N.active);
      document.body.dataset.scenicPhase = to;
      N.emit('phase', { from, to });
    },
    toast(text) {
      N.emit('toast', { text });
    },
    // The mode's sounds (audio/calm-sound.js), by the first name that the sound module knows: a call it lacks is left out.
    sound(names, ...args) {
      const C = SW.calmSound;
      if (!C) return;
      for (const name of [].concat(names)) if (typeof C[name] === 'function') return void C[name](...args);
    },
    keep() {
      store.set(KEY, JSON.stringify(N.save));
    }
  });
  N.save = loadSave();
})();
