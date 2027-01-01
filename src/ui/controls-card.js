/* The controls card: a short, plain popup that says what to do with your fingers, the phone, the keys or the controller. It opens by itself
   the first time you stand on a launch at the training hills (in career mode with a rating: on the mountain) with a way of steering you haven't been told about, and from CONTROLS in the pause
   menu at any time. Dusty keeps his own words (ui/talk-words.js); this says what "pull in" and "push out" mean on your device.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js (store), input/input-state.js (pad, tilt), input/steering.js, ui/settings.js (invertPitch), sim/launch-stance.js.
   Used by: ui/scoreboard-ui.js (the countdown and the pause key), ui/setup-area.js, sim/launch.js (Space). Page: #ctrlCard, #btnCtrlPause.

   To change it: the words are in WAYS. What has been told is saved as 'ctrlSeen' (the ways, and whether pull in / push out is inverted).
   Automated browsers don't get the popup, so that tests can launch; a test sets SW.controlsCard.force to have it. */
'use strict';
SW.controlsCard = (() => {
  const handheld = () => navigator.maxTouchPoints > 0 && !!(window.matchMedia && matchMedia('(pointer:coarse)').matches);
  // The way you steer now
  function way() {
    if (pad.on) return pad.twin ? 'twin' : 'pad';
    if (!handheld()) return 'keys';
    return steering.wantsTilt() && !steering.tiltFailed() ? 'tilt' : 'touch';
  }
  /* title; icon (the middle of the picture); up, down, left, right: what you do; run: how you start; flare: how you do the up or down move
     that pushes out (given true when the two are inverted); look: looking around, and anything else worth one line. */
  const WAYS = {
    touch: {
      title: 'Touch: slide your thumb',
      icon: '<circle cx="40" cy="40" r="9"/><path d="M40 24V6M34 12l6-6 6 6M40 56v18M34 68l6 6 6-6M24 40H6M12 34l-6 6 6 6M56 40h18M68 34l6 6-6 6"/>',
      up: 'Slide up',
      down: 'Slide down',
      left: 'Slide left',
      right: 'Slide right',
      run: 'Tap to run.',
      flare: inv => `slide all the way ${inv ? 'down' : 'up'}`,
      look: 'A second finger looks around.'
    },
    tilt: {
      title: 'Tilt: move your phone',
      icon: '<rect x="14" y="24" width="52" height="32" rx="5"/><path d="M40 16V4M35 9l5-5 5 5M40 64v12M35 71l5 5 5-5M8 30Q2 40 8 50M72 30Q78 40 72 50"/>',
      up: 'Tip top toward you',
      down: 'Tip top away',
      left: 'Lean left',
      right: 'Lean right',
      run: 'Tap to run.',
      flare: inv => `tip the top well ${inv ? 'away from' : 'toward'} you`,
      look: 'How you hold it at the start is level.'
    },
    keys: {
      title: 'Keyboard: arrows or WASD',
      icon: '<rect x="29" y="12" width="22" height="22" rx="4"/><rect x="4" y="40" width="22" height="22" rx="4"/><rect x="29" y="40" width="22" height="22" rx="4"/><rect x="54" y="40" width="22" height="22" rx="4"/><path d="M40 29V18M36 22l4-4 4 4M40 45v11M36 52l4 4 4-4M21 51H10M14 47l-4 4 4 4M59 51h11M66 47l4 4-4 4"/>',
      up: '↑ or W',
      down: '↓ or S',
      left: '← or A',
      right: '→ or D',
      run: 'Space or click to run.',
      flare: inv => `hold ${inv ? '↓ or S' : '↑ or W'}`,
      look: 'Hold longer to move more. Drag the mouse to look.'
    },
    pad: {
      title: 'Controller: left stick',
      icon: '<circle cx="40" cy="40" r="22"/><circle cx="40" cy="40" r="10"/><path d="M35 11l5-5 5 5M35 69l5 5 5-5M11 35l-5 5 5 5M69 35l5 5-5 5"/>',
      up: 'Stick up',
      down: 'Stick down',
      left: 'Stick left',
      right: 'Stick right',
      run: 'A to run.',
      flare: inv => `push the stick all the way ${inv ? 'down' : 'up'}`,
      look: 'The right stick looks around.'
    },
    twin: {
      title: 'Controller: a stick in each hand',
      icon: '<circle cx="21" cy="40" r="15"/><circle cx="59" cy="40" r="15"/><circle cx="21" cy="40" r="6"/><circle cx="59" cy="40" r="6"/>',
      up: 'Both up',
      down: 'Both down',
      left: 'Both left',
      right: 'Both right',
      run: 'A to run.',
      flare: inv => `push both sticks all the way ${inv ? 'down' : 'up'}`,
      look: ''
    }
  };
  const box = $('ctrlCard');
  const open = () => !box.hidden;
  const id = () => way() + (invertPitch ? '-inv' : '');
  const seen = () => (store.get('ctrlSeen') || '').split(',').filter(Boolean);
  let from = null; // the pause menu, if it was opened from there

  function build() {
    const w = WAYS[way()],
      slow = 'slower (push out)',
      fast = 'faster (pull in)',
      move = (side, what, does) => `<div class="ctrl-${side}"><b>${what}</b><span>${does}</span></div>`;
    $('ctrlTitle').textContent = w.title;
    $('ctrlBody').innerHTML =
      `<div class="ctrlPad">${move('up', w.up, invertPitch ? fast : slow)}${move('left', w.left, 'turn left')}` +
      `<svg viewBox="0 0 80 80" aria-hidden="true">${w.icon}</svg>` +
      `${move('right', w.right, 'turn right')}${move('down', w.down, invertPitch ? slow : fast)}</div>` +
      `<p><b>Start:</b> ${w.run}</p><p><b>Land:</b> just above the grass, ${w.flare(invertPitch)}. That is the flare.</p>` +
      (w.look ? `<p class="fine">${w.look}</p>` : '');
  }
  function show(back = null) {
    build();
    from = back;
    if (from) from.hidden = true;
    box.hidden = false;
    store.set('ctrlSeen', [...new Set([...seen(), id()])].join(','));
    $('btnCtrlOk').focus({ preventScroll: true });
  }
  function close() {
    if (!open()) return;
    box.hidden = true;
    if (from) from.hidden = false;
    else if (state === 'ready') {
      // however the phone is held now that the card is gone is level
      tilt.levelled = false;
      SW.launchStance.levelAgain();
    }
    from = null;
  }
  // Standing on a launch: at the training hills, or on the mountain with a rating that skipped them, tell a way of steering that hasn't been told
  function due() {
    if (navigator.webdriver && !SW.controlsCard.force) return;
    if (
      (worldKey === 'hills' || (SW.career.on() && SW.career.ratedNew())) &&
      state === 'ready' &&
      !SW.careerUi.open() &&
      !seen().includes(id())
    )
      show();
  }
  $('btnCtrlOk').addEventListener('click', close);
  $('btnCtrlPause').addEventListener('click', () => show($('pauseMenu')));
  return { show, close, open, due, way, force: false };
})();
