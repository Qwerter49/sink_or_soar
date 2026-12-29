/* How well the thermal assistant circles: four levels. In career mode it comes with the thermal assistant vario, at level 1, and gets better with the hours
   you fly with that vario (EVERY); without the vario the glider flies nothing by itself. In custom flights, where the DEV screen can switch it on, it is at its best.

   The levels only move the middle of the ring that sim/thermal-ride.js flies: at a low level the pilot believes the core to be somewhere else (miss), tries
   again after a while, and may lose the thermal. The climb is what the air gives there, so a worse circle climbs slower without another rule.

   To tune it: LEVELS, EVERY. Uses: util/util.js; modes/career.js once the game runs. Used by: sim/thermal-ride.js, app/tryouts.js, modes/career.js,
   ui/career-ui.js. Test: node tests/easy-soaring.cjs levels, tests/career.cjs gear. */
(() => {
  'use strict';
  const { clamp } = SW.util;
  const EVERY = 5; // hours with the vario to the next level
  /* off: from .. to how far the circle's middle is from the core, in radii of the thermal (the lift is
     whole out to about 0.6 and half of that at 0.8); look: circles between two tries; lose: the chance that a try
     goes out of the thermal */
  const LEVELS = [
    { off: [0.4, 0.86], look: 1.2, lose: 0.06, does: 'It often circles beside the core, and may fall out of the thermal.' },
    { off: [0.3, 0.75], look: 1.2, lose: 0.02, does: 'It gets closer to the core, and falls out less often.' },
    { off: [0.1, 0.6], look: 1.5, lose: 0, does: 'It stays in the thermal, and mostly in its good lift.' },
    { off: [0, 0], look: Infinity, lose: 0, does: 'It always circles the core of the best lift.' }
  ];
  const OUT = 1.5; // radii: where a try that loses the thermal goes
  const MOST = LEVELS.length;

  const ofHours = h => clamp(1 + Math.floor(h / EVERY + 1e-9), 1, MOST);
  // The level picked on the DEV screen, 0 for none
  const fixed = () => clamp(parseInt(store.get('thermalLevel') || '0', 10) || 0, 0, MOST);
  // 0: there is no assistant (career mode, without its vario)
  const level = () => fixed() || (SW.career.on() ? SW.career.thermalLevel() : MOST);

  // This ride's try: the middle that the pilot believes in, (x, z) in radii from the core
  const miss = { x: 0, z: 0, lost: false };
  let at = MOST, // the level of this ride
    angle = 0,
    left = 0; // rad of turn to the next try
  function guess(may) {
    const { off, look, lose } = LEVELS[at - 1];
    left = look * 2 * Math.PI;
    if (!off[1]) {
      miss.x = miss.z = 0;
      return;
    }
    miss.lost = may && Math.random() < lose;
    if (!miss.lost) angle += (Math.random() - 0.5) * 1.6 * Math.PI; // (a lost one goes on the way it was off already)
    const far = miss.lost ? OUT : off[0] + (off[1] - off[0]) * Math.random();
    miss.x = Math.cos(angle) * far;
    miss.z = Math.sin(angle) * far;
  }
  function begin() {
    at = level() || 1;
    if (at < MOST) angle = 2 * Math.PI * Math.random();
    miss.lost = false;
    guess(false);
  }
  // rad: how far the glider has gone round since the last picture. Returns whether it goes for another try now
  function turned(rad) {
    left -= rad;
    if (left > 0 || miss.lost) return false;
    guess(true);
    return true;
  }
  SW.thermalSkill = { LEVELS, EVERY, MOST, ofHours, level, fixed, fix: n => store.set('thermalLevel', String(n)), miss, begin, turned };
})();
