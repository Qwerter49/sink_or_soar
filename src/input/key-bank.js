/* A bank that stays when the key is let go. A key is on or off, so with the keys alone a steady circle takes tap after tap. Here the turn keys work as
   they always have while they are down, and letting go in a turn keeps the bank the wing has then, bumps and all:
     - let go with less than KEEP.from of bank: the wings level by themselves, as before, so a short tap still corrects a glide
     - a tap toward the turn banks a little more, a tap against it a little less
     - the key against the turn, held: rolls out as it always has. Let go near level, and the wings level
     - the bar pushed out with no turn key down: the wings level (LEVEL_PUSH, sim/flight.js). A tap out only slows the circle
     - the key toward the turn, held: rolls on as it always has, wingovers and all
   Nothing is kept upright, on final, in a stall or a wingover, or while a finger, the phone or a controller steers. At 10x and 20x
   sim/fast-time.js has the circle, and back from there the bank is kept again. After a thermal ride the
   wings level.

   To tune it: KEEP below. Uses: util/util.js; in flight sim/flight-state.js (S, _r, _u), sim/flight.js (finalK), input/input-state.js (input), config/gliders.js (GL),
     sim/fast-time.js, sim/autopilot.js, app/tryouts.js. Used by: input/devices.js (readInput). Test: tests/easy-soaring.cjs. */
(() => {
  'use strict';
  const KEEP = {
    from: 10 * DEG, // the least bank that is kept
    most: 45 * DEG, // and the most: a steeper turn eases back to this
    step: 3 * DEG, // a tap: this much at once...
    rate: 25 * DEG, // ...and this much more each second the key is down
    held: 0.7, // s: a key toward the turn that is down longer than this is no tap: it rolls on
    out: 0.25, // s: the same for the key against the turn
    push: 0.25 // the bar pushed out further than this lets the bank go
  };
  let kept = 0, // rad of bank, + right; 0: none
    was = 0, // the key at the last picture
    down = 0, // s it has been down
    told = -1e9;
  const may = () =>
    state === 'flying' &&
    !S.upright &&
    S.airT > 8 &&
    !S.stalled &&
    !S.spin &&
    !S.rolling &&
    !WO.on &&
    !staysUpright() &&
    !SW.monkey.on() &&
    finalK() <= 0;
  /* What the roll of the bar is worth, -1 .. 1. key: -1, 0, 1. r: what it is without this. others: something else than the keys steers.
     dt: s of real time. */
  function roll(key, r, dt, others) {
    const before = was;
    was = key;
    down = key && key === before ? down + dt : 0;
    if (!SW.tryouts.on('keyBank') || others || !may()) {
      kept = 0;
      return r;
    }
    const bank = Math.atan2(-_r.y, _u.y);
    if (SW.autopilot.holdsBar()) {
      kept = 0; // (when the ride is over the wings level)
      return r;
    }
    if (SW.fastTime.on()) {
      if (kept) kept = Math.abs(bank) < KEEP.from ? 0 : clamp(bank, -KEEP.most, KEEP.most);
      return r;
    }
    if (!key) {
      if (before && !kept && Math.abs(bank) >= KEEP.from && Math.abs(bank) < 90 * DEG) {
        kept = clamp(bank, -KEEP.most, KEEP.most);
        if (S.airT < told || S.airT > told + 300) showFlash('BANK HELD · TAP AGAINST IT TO ROLL OUT'); // (once a flight or so)
        told = S.airT;
      }
      if (input.pitch < -KEEP.push) kept = 0;
    } else if (kept) {
      const toward = key * kept > 0;
      if (down > (toward ? KEEP.held : KEEP.out)) kept = 0;
      else {
        kept += key * ((down ? 0 : KEEP.step) + KEEP.rate * dt);
        kept = clamp(kept, -KEEP.most, KEEP.most);
        if (!toward && Math.abs(kept) < KEEP.from) kept = 0;
      }
    }
    if (!kept) return r;
    const full = GL.bankMax; // what the whole bar asks for (rollRate, sim/flight.js)
    return clamp((kept + (kept - bank) * 2) / full, -1, 1);
  }
  SW.keyBank = { KEEP, roll, kept: () => kept };
  SW.tryouts.add(
    'keyBank',
    'Keys hold the bank',
    'let go of a turn key and the glider stays in that turn. Tap against it, or hold, to roll out'
  );
})();
