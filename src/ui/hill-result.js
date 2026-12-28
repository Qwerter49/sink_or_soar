/* What the results screen says after a flight at the training hills: how it ended, one sentence from the instructor, how far and how long. No points:
   these flights are for learning, and a try costs nothing (docs/TRAINING-HILLS.md).
   To change a sentence: WORDS, by how the flight ended (S.landKind and S.flop from sim/hill-flight.js, crashCause for a crash).
   Uses: sim/flight-state.js (S), sim/collision.js (crashCause), world/engine-world.js, config/units through util (distF, lenF, lenU).
   Used by: ui/menus.js (showResult).
*/
'use strict';
(() => {
  // [title, sentence]
  const WORDS = {
    perfect: ['On your feet', 'Gentle, and right on time. Do that every time.'],
    firm: ['On your feet', 'Hold the push a moment longer and it gets softer.'],
    runout: ['Ran it out', 'On your feet. Push out harder and you stop in one step.'],
    wheels: ['Rolled in', 'Safe on the wheels. To land on your feet, push all the way out just before the ground.'],
    late: ['Belly flop', 'That flare came too late or too weak. Push sooner, and all the way.'],
    early: ['Belly flop', 'That flare came too early. Wait until the wheels are just above the grass.'],
    loop: ['Ground loop', 'A wingtip caught the grass. Get the wings level before you are low.'],
    tree: ['Bent downtube', "That's a bent downtube. The trees were there first."],
    dive: ['Bent downtube', "That's a bent downtube. Let the bar out before the ground does it for you."],
    ended: ['Flight over', 'You ended this one in the air.']
  };
  function word(kind) {
    if (kind === 'crash') return WORDS[S.hitTree ? 'tree' : 'dive'];
    if (state !== 'landed' && !landed) return WORDS.ended;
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
