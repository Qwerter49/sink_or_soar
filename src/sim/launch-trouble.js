/* A launch that goes wrong (docs/LAUNCH-OUTCOMES.md): what happens after the nose or a wing has got away, a trip, or a dive off the launch.
   THE HAND-OVER to the animation (render/): S.trouble, null on a clean launch and from the next time the pilot stands on the launch.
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
     phase  'ground' feet or tip on the ground | 'air' | 'saved' it flies again (kept for a second or two, then S.trouble stays as it is)
            | 'down' it has hit something: state is 'crashed' from then on, and crash-fx.js has the glider if it broke
     tip    { x, y, z } world, m: the wingtip while it touches the ground, else null
   This file owns S.pos, S.q and S.v all the way. The animation only reads S.trouble and draws on top of them.
   SW.launchTrouble.rehearse(kind, side, size) from the 'ready' state plays any of them through, whatever the wind and the input.
   Uses: sim/flight-state.js. Used by: app/run-state.js. */
'use strict';
SW.launchTrouble = (() => {
  const KINDS = ['N1', 'N2', 'N3', 'N4', 'W1', 'W2', 'W3', 'W4', 'trip', 'dive'];
  function reset() {
    S.trouble = null;
  }
  function begin(kind, side, size, phase) {
    const T = S.trouble;
    if (!T) S.trouble = { kind, was: kind, side, size, t: 0, tk: 0, phase, tip: null };
    else Object.assign(T, { kind, side, size, phase }, kind !== T.kind && { tk: 0 });
    return S.trouble;
  }
  return { KINDS, reset, begin };
})();
