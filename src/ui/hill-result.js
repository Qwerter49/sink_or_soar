/* What the results screen says after a flight at the training hills: how it ended, one sentence from Dusty, the instructor (said on his card: ui/talk.js), how far and how long. No points:
   these flights are for learning, and a try costs nothing (docs/TRAINING-HILLS.md).
   To change a sentence: WORDS, by how the flight ended (S.landKind and S.flop from sim/hill-flight.js, crashCause for a crash).
   Uses: sim/flight-state.js (S), sim/collision.js (crashCause), world/engine-world.js, config/units through util (distF, lenF, lenU).
   Used by: ui/menus.js (showResult).
*/
'use strict';
(() => {
  // [title, sentence]
  const WORDS = {
    perfect: ['On your feet', 'Ohhh, butter. On your feet and right on time. Do that, like, forever.'],
    fine: ['On your feet', 'On your feet, nice and clean. Good one.'],
    firm: ['On your feet', 'On your feet, but you thumped it. Hold that push a beat longer and it gets softer.'],
    runout: ['Ran it out', 'You ran that one out, no worries. Push out harder and you stop in one step.'],
    wheels: ['Rolled in', 'Rolled it in, all cool. To land on your feet, push all the way out just before the ground.'],
    late: ['Belly flop', 'Belly flop, dude. That flare came too late or too soft. Push sooner, and all the way.'],
    early: ['Belly flop', 'Whoa, early flare. Chill till the wheels are just above the grass, then push.'],
    loop: ['Ground loop', 'Wingtip kissed the grass. Get those wings level before you’re low, man.'],
    tree: ['Bent downtube', 'That’s a bent downtube. The trees were here first, and they’re not moving.'],
    dive: ['Bent downtube', 'Bent downtube. Happens. Ease the bar out before the ground does it for you.'],
    ended: ['Flight over', 'You bailed in the air on that one. All good, hike it back up.']
  };
  const HARD_FIRM = 2.6; // m/s of sink at touchdown from which a firm landing gets a word
  function word(kind) {
    if (kind === 'crash') return WORDS[S.hitTree ? 'tree' : 'dive'];
    if (state !== 'landed' && !landed) return WORDS.ended;
    if (S.landKind === 'firm' && S.landSink < HARD_FIRM) return WORDS.fine; // (only a hard one is worth advice)
    return WORDS[S.landKind === 'flop' ? S.flop || 'late' : S.landKind] || WORDS.wheels;
  }
  // For showResult: { tag, title, sub, far }. far: from the start of the run, in the player's units
  SW.hillResult = kind => {
    const [title, sub] = word(kind),
      st = E.world.start;
    return {
      tag: `${GL.name.toUpperCase()} · ${SW.hill() === 'big' ? 'BIG' : 'SMALL'} HILL`,
      title,
      sub,
      far: `${Math.round(lenF(Math.hypot(S.pos.x - st.x, S.pos.z - st.z)))} ${lenU()}`
    };
  };
})();
