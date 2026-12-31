/* Dusty on your first mountain flights: each thing he has to say comes up as a card at the moment it is about, and the flight stands still
   until it is closed. It flies on as it was. From his mountain card on (SW.talkWords.startTour), each card once; none close to the ground
   where the hands are busy, except the last word before the flare, given on final. On the first Falcon flight the approach is the pilot's
   own: it goes at 2x from the red house to final.
     SW.flightTalk.step()     once a picture, after the flight's steps
     SW.flightTalk.holding()  a card holds the flight
   What he says: ui/talk-words.js flight(). Where the instructor flies: sim/school-ferry.js.
   Uses: ui/talk.js, ui/talk-words.js, sim/school-ferry.js, modes/career.js. Used by: app/main-loop.js, ui/scoreboard-ui.js,
     input/devices.js. Test: tests/flight-talk.cjs. */
'use strict';
SW.flightTalk = (() => {
  const FT = 0.3048,
    BASE_U = -110, // m short of the middle of the field on downwind: turn base
    BASE_AGL = 220 * FT, // ...or this low
    FINAL_AGL_ON = 130 * FT,
    LOW = 70 * FT, // below this no more cards of the pilot's own approach
    FAST = 2; // sim speed of the pilot's own approach
  let back = null; // the state to go back to from the card

  const flying = () => state === 'flying';
  const released = () => flying() && SW.ferry.released();
  const seen = id => !!SW.career.look().seen[`tour:${id}`];
  const here = () => SW.ferry.field(S.pos.x, S.pos.z);
  // [card, when it comes up, the sim speed to go on at]
  const LAUNCH = ['launch', () => state === 'ready'];
  const CUES = {
    shown: [
      LAUNCH,
      ['downwind', () => flying() && SW.ferry.leg() >= 2],
      ['base', () => flying() && SW.ferry.leg() >= 3],
      ['final', released]
    ],
    sit: [['sitUp', released]],
    roof: [
      LAUNCH,
      // (once you have flown an approach of your own: what to do with height to spare)
      ['box', () => flying() && !released() && seen('yourFinal') && !boxNow && (SW.ferry.gone() >= 0.5 || S.airT > 30)],
      ['yours', () => released() && S.agl > LOW, FAST],
      ['yourBase', () => released() && seen('yours') && S.agl > LOW && (here().u < BASE_U || S.agl < BASE_AGL)],
      ['yourFinal', () => released() && seen('yourBase') && (S.agl < FINAL_AGL_ON || (here().v < 35 && here().u < -40)), 1]
    ]
  };
  let boxNow = false; // (not on the flight whose approach he has just talked you through)

  // The flights he talks on: school and daily flights at Lookout, while he still takes you to the field
  function on() {
    const C = SW.career;
    if (!C.on() || SW.lessons.on()) return false;
    const f = C.current(),
      s = C.look();
    return !!f && f.site === 'lookout' && !f.event && !f.towed && !!s.seen.tour && s.flights < C.GUIDE_FLIGHTS;
  }
  function step() {
    if (back !== null && state !== 'paused') back = null; // (left for the menu)
    if (state === 'ready') boxNow = false;
    if (back !== null || (state !== 'ready' && state !== 'flying') || SW.careerUi.open() || !on()) return;
    const kind = SW.ferry.kind(),
      cue = CUES[kind].find(([id, when]) => !seen(id) && when());
    if (!cue) return;
    const [id, , speed] = cue;
    SW.career.readCard(`tour:${id}`);
    if (id === 'yourFinal') boxNow = true;
    back = state;
    state = 'paused';
    SW.talk.show(SW.talkWords.flight(id), () => {
      if (back === null) return;
      state = back;
      back = null;
      if (speed) SW.setSimSpeed(speed);
    });
  }
  return { step, holding: () => back !== null && state === 'paused' };
})();
