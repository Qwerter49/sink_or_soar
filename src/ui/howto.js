'use strict';
/* HOW TO FLY: one help screen for phone and PC, opened from the home screen, the pause menu and a crash result.
   The controls block for this device comes first. Sections have ids so a crash can open the matching one (openHowTo('landing')).
   Uses: util/util.js (SW.FEAT). (The STEERING switch it describes is src/input/steering.js.)
   Used by: nothing calls into it; it hooks its own HOW TO FLY buttons (home screen, pause menu, crash result).
*/
(() => {
  const touch = () => !!(window.matchMedia && matchMedia('(pointer:coarse)').matches);
  const PHONE = [
    'STEERING picks TILT or TOUCH, one at a time. It is on the home screen, in SETTINGS and in the pause menu.',
    'TILT: tilt your phone sideways to bank, forward or back to dive or climb. The way you hold it at launch is level, and again each time you press RESUME.',
    'TOUCH: drag up to climb, down to dive, sideways to bank. Touch also steers while no tilt reading reaches the game (some apps block it; a browser does not).',
    'Pull in (hands back) is faster, push out (hands forward) is slower. SETTINGS can flip this.'
  ];
  const PC_TOO = ['On a phone you steer by tilt or by touch: STEERING on the home screen picks.'];
  const PC = [
    'Arrow keys or W A S D steer. Hold a key longer for a bigger input.',
    'Down or S pulls in (faster), up or W pushes out (slower). SETTINGS can flip this.',
    'Drag the mouse to look around. C changes camera, P or Esc pauses. In the helmet cam, hold Q (left) or E (right) to look at the vario on that side.'
  ];
  const PAD = [
    'Left stick flies the bar: left and right bank, up and down push out or pull in like the W and S keys. SETTINGS can flip this.',
    'Right stick looks around. A starts your run, goes prone or upright and flares. While flying, hold A for 2x speed, B for 5x and Y for 10x. X changes camera. Start pauses.',
    'In the helmet cam, squeeze LT to look at a vario on the left of the bar, RT on the right: the further you squeeze, the closer you look. LB and RB let the VG out or pull it on, a quarter per press. D-pad up, down and left toggle 5x, 10x and 2x. SETTINGS > CONTROLLER sets stick sensitivity and TWIN STICK: the sticks are your two hands on the bar, and it takes both. Both left or right shifts your weight to turn; twisting the bar (one stick down, the other up) banks harder, into a hard bank at speed. Both down pulls in, both up pushes out; one stick alone gives half. Pull in, then sweep both round and up in a J to start a wingover that way.'
  ];
  const padOn = () => {
    try {
      return !!(navigator.getGamepads && Array.from(navigator.getGamepads()).some(g => g && g.connected && g.mapping === 'standard'));
    } catch (e) {
      return false;
    }
  };
  const BAR2 = [
    'TWO-HAND BAR is on (dev option). Each hand holds one side of the bar. Keyboard: W / S = left hand, Up / Down = right hand. Phone, with STEERING on TOUCH: slide your left thumb on the left half and your right thumb on the right half, up to push out, down to pull in.',
    'Both hands together push out or pull in. One hand pushed out more than the other banks you toward it. Let go and the bar eases back to trim.'
  ];
  const bar2On = () => document.body.classList.contains('bar2');
  const SECS = [
    [
      'steer',
      'STEERING',
      () =>
        bar2On()
          ? BAR2.concat(padOn() ? PAD.slice(0, 1) : [])
          : padOn()
            ? PAD.concat(PC.slice(0, 1))
            : touch()
              ? PHONE.concat(PC.slice(0, 1))
              : PC.concat(PC_TOO)
    ],
    [
      'launch',
      'LAUNCH',
      () => [
        `${touch() ? 'Tap' : 'Press Space or click'} to start your run. Pull in a little as you go and keep the nose level.`,
        `Once airborne you hang upright. ${touch() ? 'Tap' : 'Space or click'} again to go prone, which glides cleaner.`,
        'A bad launch (nose popped, nosed in, wing lifted) lets you try again.'
      ]
    ],
    [
      'soar',
      'STAYING UP',
      () => [
        'Ridge lift: fly along the slope the wind blows up, close to the hill and facing the wind.',
        'Thermals: rising air under clouds and where birds circle. When the vario beeps, turn tight and stay in it.',
        `The THERMAL NAV on the bar draws bubbles behind you: red is lift, blue is sink, bigger is stronger. Circling, move your turn toward the amber ring. ${touch() ? 'Hold a finger on the VARIO gauge in the helmet cam to look at it. ' : ''}SETTINGS and HUD SETTINGS pick the vario and its side.`,
        'The vario shows climb or sink. Wind and glide boxes show the breeze and how far you go per height lost. HUD SETTINGS shows or hides them.',
        'A strong cloud can suck you in. It is rough and white in there: pull in and fly out of the side before you reach the base.',
        'In Medium wind or more, smooth lift stands on the upwind side of a cloud. Slide out into it just under the base and climb beside the cloud.'
      ]
    ],
    [
      'landing',
      'LANDING',
      () => [
        `Low over the landing area, ${touch() ? 'tap' : 'press Space'} to sit upright. It slows you down.`,
        'Come in fast, more so in wind: the wind drops off near the ground and takes airspeed with it. With speed the glider levels off just above the grass and floats. Bleed it off there, sit upright, then flare.',
        'Push out hard just before touchdown (flare) so you land on your feet. The flare tape on the side shows your height.',
        'Landing too fast, too early or too late (belly, nose first, dropped in) is a crash. Hills, trees and buildings are too.'
      ]
    ],
    [
      'day',
      'DAILY FLYING, THE DAILY COMP AND THE WINGMAN WEEKEND (LOOKOUT)',
      () => [
        'These fly the day from dawn at 6:40 AM to dusk at 8:20 PM, as many flights as you like. Each day has a wind of its own. Daily flying is under CUSTOM FLIGHT, the other two under COMPETITION.',
        `You start at the set-up area. Time runs normally there and on the ramp. ${touch() ? 'Hold SPEED UP THE DAY' : 'Hold F'} for an hour in 2.5 seconds, ${touch() ? 'tap TO THE RAMP' : 'press Space'} to go and launch.`,
        `Between the office and the shop stand three storage boxes, each with a glider in it. ${touch() ? 'Tap' : 'Click'} one and its glider is set up in front of it; all three can stand there at once. You fly the last one you set up or ${touch() ? 'tapped' : 'clicked'}. A press on the box puts it away again.`,
        'In the air the day runs in real time. An hour after a landing you are back on top; a broken tube takes 4 hours. Anything worse, an injury, or hitting a tree ends the day.',
        'At the end you see your total time in the air. DAY ANALYSIS lays all your flights over each other; each has an ANALYSIS of its own too.',
        'The Daily comp is five such days against five other pilots, who fly the same sky by the same rules. The most time in the air and the most height over launch are worth 1,000 points each, every day.',
        'The Wingman Weekend is three days against ten pilots who launch right behind you, 5 seconds apart. Only the best flight of each day counts, up to 100 points. On the Falcon every minute in the air is a point, up to 60; on the Sport 3 a cross-country task is worth 60, another one each day. The landing gives up to 40: 40 on the bullseye, 30, 20 and 10 on the rings around it, 5 for a safe landing elsewhere. The best three after day 3 win a trophy.',
        'END THE DAY closes it early. The day is saved, so you can leave after any flight and go on later.'
      ]
    ],
    [
      'vg',
      'SPEED (VG) AND SPEEDS',
      () => [
        `Variable geometry (VG): ${touch() ? 'drag the rope on screen' : 'press T, Y, U, I or O'} from loose (slow, floaty) to tight (fast, flat). Loose to climb in a thermal, tight to run between them.`,
        '2x, 5x, 10x and 20x buttons speed up the sim while you wait in a climb. Tap again for normal. In career mode time also speeds up by itself: fly straight without any input and it slowly goes faster, up to 5x, until you steer.',
        'In career mode the thermal assistant vario flies for you. Turn one full circle in a thermal and it carries you up. Near cloud base, hands off, it flies its best glide to the next big cloud; steer left or right to pick another. Lower down, pull in slowly all the way to start a best glide. Along a ridge it keeps you in the lift. Steer firmly or tap the screen to take over. It gets better the more you fly with it.'
      ]
    ],
    [
      'extra',
      'EXTRAS',
      () => [
        touch()
          ? 'Slide a finger to look around (a second finger when you steer by touch). Pause with the button at the top.'
          : 'C: camera. P or Esc: pause.',
        'Pause > HUD SETTINGS turns screen parts and pop-up messages on or off.',
        'Your best flights are under MY BESTS. Each flight can be played back in ANALYSIS.'
      ]
    ]
  ];
  const box = document.getElementById('howtoBody');
  function build() {
    box.innerHTML = '';
    for (const [id, title, f] of SECS) {
      if (id === 'day' && !SW.FEAT.fullDay) continue;
      const s = document.createElement('section');
      s.id = 'ht-' + id;
      const h = document.createElement('h3');
      h.textContent = title;
      s.append(h);
      const u = document.createElement('ul');
      for (const t of f()) {
        const li = document.createElement('li');
        li.textContent = t;
        u.append(li);
      }
      s.append(u);
      box.append(s);
    }
  }
  let from = null;
  window.openHowTo = function (sec) {
    from = ['menu', 'pauseMenu', 'result'].find(i => !document.getElementById(i).hidden) || null;
    if (from) document.getElementById(from).hidden = true;
    build();
    document.getElementById('howto').hidden = false;
    const t = document.getElementById('ht-' + sec);
    if (t) t.scrollIntoView();
    else box.scrollTop = box.scrollLeft = 0;
  };
  document.getElementById('btnHowtoBack').addEventListener('click', () => {
    document.getElementById('howto').hidden = true;
    if (from) document.getElementById(from).hidden = false;
  });
  for (const id of ['btnHowHome', 'btnHowPause']) document.getElementById(id).addEventListener('click', () => window.openHowTo());
  document.getElementById('btnHowRes').addEventListener('click', () => window.openHowTo(window.__howCrash || 'landing'));
})();
