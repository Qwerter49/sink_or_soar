/* Dusty on your lessons at the training hills and your first mountain flights: each thing he has to say comes up on a small card at the top of the screen, at the moment it is about.
   You fly on: nothing stops, and there is nothing to tap. A card goes by itself once there was time to read it, or when the next one comes.
   Each card comes once in a career. At the hills (HILL) a lesson has one short card before it, and how to do it is said here. On flight 1 he flies all but the launch and the landing; from flight 2 on the approach is yours.
     SW.flightTalk.step(dt)   once a picture, after the flight's steps. dt: s of real time
     SW.flightTalk.up()       the card that is up, or null
   What he says: ui/talk-words.js flight(). Where the instructor flies: sim/school-ferry.js. The legs: ui/approach-marks.js.
   The card is #flightTip in index.html and styles.css.
   Uses: ui/talk-words.js, ui/approach-marks.js, ui/controls-card.js, sim/school-ferry.js, sim/hill-flight.js, modes/lessons.js, modes/career.js, audio/sound-engine.js. Used by: app/main-loop.js.
   Test: tests/flight-talk.cjs. */
'use strict';
SW.flightTalk = (() => {
  const LOW = 70 * 0.3048, // m: below this none of the cards that are not about the leg you fly
    READ = { least: 5, start: 1.5, word: 0.36 }, // s a card stays: at least, and by its words
    PITCH = 210, // Hz, his voice
    GRASS = 7, // m: the wheels this low, and he tells you to push out...
    FLAT = 9 * DEG; // ...where the ground is no steeper than this
  const box = $('flightTip'),
    legs = SW.approachMarks.LEGS.map(name => {
      const li = document.createElement('li');
      li.textContent = name;
      $('flightTipLegs').append(li);
      return li;
    });
  let up = null, // the card that is up
    left = 0, // s until it goes
    before = false, // ...it came up on the launch, and goes as you run
    boxNow = false; // on this flight he has talked you through your first approach: not the box pattern as well

  const flying = () => state === 'flying',
    seen = id => SW.talkWords.heard(key(id)),
    key = id => `${SW.lessons.on() ? 'hill' : 'tour'}:${id}`,
    his = () => flying() && SW.ferry.on() && SW.ferry.leg() > 0,
    mine = () => flying() && SW.ferry.released(),
    leg = n => SW.approachMarks.leg() === n;
  // [card, when it comes up], by SW.ferry.kind()
  const LAUNCH = ['launch', () => state === 'ready' && SW.career.guided()]; // (not to a pilot with a rating, who flies it all)
  const CUES = {
    shown: [
      LAUNCH,
      ['mine', () => his() && SW.ferry.leg() === 1],
      ['downwind', () => his() && SW.ferry.leg() === 2],
      ['base', () => his() && SW.ferry.leg() === 3],
      ['final', () => his() && SW.ferry.leg() === 4],
      ['land', mine]
    ],
    roof: [
      LAUNCH,
      ['yours', () => mine() && leg(0) && S.agl > LOW],
      ['yourBase', () => mine() && leg(1)],
      ['yourFinal', () => mine() && leg(2)],
      // (once you have flown an approach of your own: what to do with height to spare)
      ['box', () => mine() && leg(0) && seen('yourFinal') && !boxNow && S.agl > LOW]
    ]
  };
  // Nobody takes you to the field: a rating, your own choice, or a day on which you keep the bar
  const ALONE = [['safe', () => flying() && S.airT > 12]];

  // The training hills, by the lesson's number in modes/lessons.js. These flights last about ten seconds: two or three short ones each
  const aloft = s => flying() && S.airT > s,
    toRun = () => state === 'ready' && !SW.controlsCard.open(),
    // (over the flat ground, early enough to be read before PUSH NOW comes)
    nearGrass = () =>
      aloft(3) &&
      S.pos.y - E.groundAt(S.pos.x, S.pos.z) - SW.hillFlight.WHEELS < GRASS &&
      SW.hillFlight.downhill(S.vdir.x, S.vdir.z, 3) < FLAT;
  const HILL = [
    [
      ['hRun', toRun],
      ['hBar', () => aloft(0.5)],
      ['hFlare', nearGrass]
    ],
    [
      ['hLean', toRun],
      ['hDrift', () => aloft(0.5)]
    ],
    [
      ['hSpeed', toRun],
      ['hLeft', () => aloft(SW.lessons.LESSONS[2].wait)],
      ['hLevel', () => aloft(4) && SW.lessons.cue() === 'LEVEL THE WINGS']
    ],
    [['hRight', () => aloft(0.3)]],
    [
      ['hFirst', () => aloft(0.3)],
      ['hThen', () => aloft(1) && SW.lessons.aim().angle === SW.lessons.LESSONS[4].turn]
    ]
  ];

  // The flights he talks on: the lessons; the first school and daily flights at Lookout
  function on() {
    const C = SW.career;
    if (SW.lessons.on()) return true;
    if (!C.on()) return false;
    const f = C.current(),
      s = C.look();
    return !!f && f.site === 'lookout' && !f.event && !f.towed && !!(s.seen.tour || s.seen.rated) && s.flights < C.GUIDE_FLIGHTS;
  }
  function show(id) {
    const { text, leg: n } = SW.talkWords.flight(id);
    up = id;
    before = state === 'ready';
    left = Math.max(READ.least, READ.start + READ.word * text.split(' ').length);
    $('flightTipSaid').textContent = text;
    $('flightTipLegs').hidden = n === undefined;
    legs.forEach((li, i) => (li.className = i === n ? 'now' : ''));
    SW.audio.beep(PITCH, 0.06, 0.05, 'square');
  }
  function step(dt = 0) {
    if (state === 'ready') boxNow = false;
    if (up && state !== 'paused') {
      // (one about the launch stays until you run)
      if (state !== 'ready') left -= dt;
      if (left <= 0 || (before ? state !== 'ready' : !flying())) up = null;
    }
    if ((state === 'ready' || flying()) && !SW.careerUi.open() && on()) {
      const cue = (SW.lessons.on() ? HILL[SW.lessons.current()] : SW.career.guided() ? CUES[SW.ferry.kind()] : ALONE).find(
        ([id, when]) => !seen(id) && when()
      );
      if (cue) {
        const [id] = cue;
        SW.talkWords.once(key(id));
        if (id === 'yourFinal') boxNow = true;
        show(id);
      }
    }
    box.hidden = !up || state === 'paused';
  }
  return { step, up: () => up };
})();
