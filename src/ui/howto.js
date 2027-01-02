'use strict';
/* HOW TO FLY: one help screen for phone and PC, opened from the home screen, the pause menu and a crash result.
   The controls block for this device comes first. It shows one topic at a time, so a crash can open the matching one (openHowTo('landing')).
   Uses: util/util.js (SW.FEAT). (The STEERING switch it describes is src/input/steering.js.)
   Used by: nothing calls into it; it hooks its own HOW TO FLY buttons (home screen, pause menu, crash result).
*/
(() => {
  const touch = () => !!(window.matchMedia && matchMedia('(pointer:coarse)').matches);
  const PHONE = [
    'STEERING picks TILT or TOUCH: on the home screen, in SETTINGS and in the pause menu. The first start asks.',
    'TILT: lean the phone to bank, tip it to dive or climb. How you hold it at launch or RESUME is level.',
    'TOUCH: drag up to climb, down to dive, sideways to bank.',
    'Pull in is faster, push out is slower. SETTINGS can flip this.'
  ];
  const PC = [
    'Arrow keys or W A S D steer. Hold longer for more.',
    'Down or S pulls in (faster), up or W pushes out (slower). SETTINGS can flip this.',
    'Drag the mouse to look around. C: camera. P or Esc: pause.',
    'M: monkey bar, in free flight and freestyle. M again: back to prone.',
    'Helmet cam: hold Q or E to look at the vario.'
  ];
  const PAD = [
    'Left stick flies the bar, right stick looks around. X: camera. Start: pause.',
    'A runs, goes prone or upright, and flares. In flight hold A for 2x, B for 5x, Y for 10x. Tap Y for the monkey bar.',
    'LB / RB: VG out or on. LT / RT in the helmet cam: look at the vario. D-pad up / down: time faster or slower, a step at a time.',
    'Menus: stick or D-pad picks, A presses, B goes back, LT / RT or D-pad left / right turns the page.',
    'TWIN STICK (SETTINGS): each stick is one hand on the bar. Both sideways turns, both down pulls in, both up pushes out.'
  ];
  const padOn = () => {
    try {
      return !!(navigator.getGamepads && Array.from(navigator.getGamepads()).some(g => g && g.connected && g.mapping === 'standard'));
    } catch (e) {
      return false;
    }
  };
  // The words for the way you play: a controller, touch, or the keys
  const say = (onPad, onTouch, onKeys) => (padOn() ? onPad : touch() ? onTouch : onKeys);
  const BAR2 = [
    'TWO-HAND BAR (dev option): each hand holds one side. Keys: W / S left hand, Up / Down right hand.',
    'On a phone with TOUCH: left thumb on the left half, right thumb on the right half.',
    'Both hands push out or pull in. One hand further out banks toward it.'
  ];
  const bar2On = () => document.body.classList.contains('bar2');
  const SECS = [
    ['steer', 'STEERING', () => (bar2On() ? BAR2.concat(padOn() ? PAD.slice(0, 1) : []) : padOn() ? PAD : touch() ? PHONE : PC)],
    [
      'launch',
      'LAUNCH',
      () => [
        `${say('Press A', 'Tap', 'Press Space or click')} to run. Pull in a little and keep the nose level.`,
        `In the air, ${say('press A', 'tap', 'Space or click')} again to go prone and glide cleaner.`,
        'A bad launch lets you try again.'
      ]
    ],
    [
      'soar',
      'STAYING UP',
      () => [
        'Ridge lift: fly along a slope that faces the wind, close to the hill.',
        'Thermals: under clouds and where birds circle. When the vario beeps, turn tight and stay in it.',
        'THERMAL NAV: red bubbles are lift, blue are sink. Circle toward the amber ring.',
        'A strong cloud can suck you in: pull in and fly out before you reach its base.'
      ]
    ],
    [
      'landing',
      'LANDING',
      () => [
        `Low over the field, ${say('press A', 'tap', 'press Space')} to sit upright.`,
        'Come in fast, faster in wind. Level off just over the grass and let the speed bleed off.',
        'Push out hard just before touchdown (flare). The tape on the side shows your height.',
        'Too fast, too early or too late is a crash.'
      ]
    ],
    [
      'day',
      'FULL DAYS',
      () => [
        'Daily flying is under CUSTOM FLIGHT; the Daily comp and the Wingman Weekend are under COMPETITION.',
        `You start at the set-up area. ${say('Hold X', 'Hold SPEED UP THE DAY', 'Hold F')} to wait, ${say('press Y', 'tap TO THE RAMP', 'press Space')} to go.`,
        `${say('Face', 'Tap', 'Click')} a storage box ${say('and press A ', '', '')}to set up its glider. You fly the last one you ${say('set up', 'tapped', 'clicked')}.`,
        'After a landing you are back on top in an hour, or 4 with a broken tube. An injury or a tree ends the day.',
        'Daily comp: 5 days. Most airtime and most height over launch are worth 1,000 each, every day.',
        'Wingman Weekend: 3 days, best flight of each counts, up to 100: 60 for flying, 40 for a bullseye.'
      ]
    ],
    [
      'vg',
      'SPEED',
      () => [
        `VG: ${touch() ? 'drag the rope on screen' : 'T, Y, U, I, O'}. Loose to climb, tight to run.`,
        '2x to 20x buttons speed up time. Tap again for normal. In career, flying hands off speeds it up too.',
        'Career: with the thermal assistant vario, turn one full circle in a thermal and it climbs for you. Steer to take over.'
      ]
    ],
    [
      'extra',
      'EXTRAS',
      () => [
        touch() ? 'Slide a finger to look around (a second finger with TOUCH steering).' : 'C: camera. P or Esc: pause.',
        'MONKEY BAR (free flight, freestyle): feet on the bar, hands on the down tubes. The longer and lower, the more points. In career, Joe teaches it.',
        'HUD SETTINGS, in the pause menu, turns screen parts on or off.',
        'MY BESTS keeps your best flights. ANALYSIS plays a flight back.'
      ]
    ]
  ];
  const box = document.getElementById('howtoBody');
  // One topic on the page at a time, picked by the buttons over it
  function build(open) {
    box.innerHTML = '';
    const [id, title, f] = SECS.find(sec => sec[0] === open) || SECS[0];
    const tabs = document.createElement('div');
    tabs.className = 'row howTabs';
    for (const [other, name] of SECS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'opt opt-t';
      b.textContent = name;
      b.setAttribute('aria-pressed', String(other === id));
      b.addEventListener('click', () => {
        build(other);
        box.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
      });
      tabs.append(b);
    }
    const s = document.createElement('section');
    s.id = 'ht-' + id;
    const u = document.createElement('ul');
    for (const t of f()) {
      const li = document.createElement('li');
      li.textContent = t;
      u.append(li);
    }
    s.setAttribute('aria-label', title);
    s.append(u);
    box.append(tabs, s);
  }
  let from = null;
  window.openHowTo = function (sec) {
    from = ['menu', 'pauseMenu', 'result'].find(i => !document.getElementById(i).hidden) || null;
    if (from) document.getElementById(from).hidden = true;
    build(sec);
    document.getElementById('howto').hidden = false;
    box.scrollTop = box.scrollLeft = 0;
  };
  document.getElementById('btnHowtoBack').addEventListener('click', () => {
    document.getElementById('howto').hidden = true;
    if (from) document.getElementById(from).hidden = false;
  });
  for (const id of ['btnHowHome', 'btnHowPause']) document.getElementById(id).addEventListener('click', () => window.openHowTo());
  document.getElementById('btnHowRes').addEventListener('click', () => window.openHowTo(window.__howCrash || 'landing'));
})();
