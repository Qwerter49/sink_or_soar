/* Aerotow from the field (src/sim/aerotow.js): the cart roll, the tow behind the tug and every way off the rope.
   Flies the tows at Lookout with a simple pilot, about 10 s.
   Run: node tests/aerotow.cjs [rootDir]
   Uses: harness.cjs. */
'use strict';
const H = require('./harness.cjs')(process.argv[2]);
let failed = 0;
const check = (name, ok, got = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${got === '' ? '' : ' (' + got + ')'}`);
};

H.run(`window.SW_FEATURES = { aerotow: true }; store.set('mode', 'free'); mode = 'free'; worldKey = 'lookout'; readInput = () => {}; store.set('launchKind', 'field'); applyGlider('sport');
  var A = SW.aerotow.state, T = SW.aerotow.tug, AIR = { ...SW.aerotow.GUST };
  // One tow. pilot(a): sets input.roll and input.pitch each step. wind: its level in the menu. Returns what happened.
  var tow = (pilot, windLevel = 1, most = 260) => {
    store.set('windLevel', String(windLevel)); A.why = ''; beginCountdown();
    const out = { started: A.phase, from: E.world.places.gazebos.map(g => Math.hypot(S.pos.x - g.x, S.pos.z - g.z)), cartAgl: S.pos.y - E.groundAt(S.pos.x, S.pos.z),
      side: 0, high: 0, low: 0, tugLow: 1e9, rollM: 0, popV: 0, waves: 0, climb: [], lean: 0, turnS: 0 };
    const start = S.pos.clone(); let waving = false, t = 0; out.fast = 1;
    launchTap();
    for (; t < most && state === 'flying' && SW.aerotow.on(); t += 1 / 60) {
      pilot(A); flyStep(1 / 60, 0);
      if (A.phase === 'tow') {
        out.fast = Math.max(out.fast, simSpeed);
        if (!out.popV) { out.popV = S.v; out.rollM = S.pos.distanceTo(start); }
        out.side = Math.max(out.side, Math.abs(A.x)); out.high = Math.max(out.high, A.y); out.low = Math.min(out.low, A.y);
        if (T.air && T.pos.y - T.lz > 100) { out.tugLow = Math.min(out.tugLow, T.pos.y - E.groundAt(T.pos.x, T.pos.z)); out.climb.push(T.vy); }
        if (Math.abs(T.turn) > 0.03) {
          out.lean += (-A.x * Math.sign(T.turn)) / 60;
          out.turnS += 1 / 60;
        } // (m to the inside of the tug's turn, while it turns)
        if (A.waveT > 0 && !waving) out.waves++;
        waving = A.waveT > 0;
      }
    }
    return Object.assign(out, { speed: simSpeed, t, state, phase: A.phase, cause: crashCause, over: S.pos.y - T.lz, agl: S.pos.y - E.groundAt(S.pos.x, S.pos.z), v: S.v,
      bank: A.bank, flash: A.why || '', turned: Math.abs(Math.atan2(T.h.x, T.h.z)) });
  };
  var steady = a => { input.roll = clamp(-a.bank * 3 - a.x * 0.08, -1, 1); input.pitch = a.phase === 'roll' ? 0 : clamp(a.y * 0.3, -1, 1); };`);
const tow = (pilot, more = '') => H.run(`tow(${pilot}${more})`);

const OFF = 'if (a.top && a.held > 1) launchTap();'; // (lets go at the tug pilot's signal)
const good = tow(`a => { steady(a); ${OFF} }`);
check(
  'the start is on the cart in the field, by a pavilion',
  good.started === 'wait' && Math.min(...good.from) < 45 && good.cartAgl > 1.8 && good.cartAgl < 3.2,
  good.cartAgl.toFixed(2)
);
check(
  'the glider flies off the cart above its stall speed, within 80 m',
  good.popV > 8 && good.rollM > 8 && good.rollM < 80,
  `${good.popV.toFixed(1)} m/s after ${good.rollM.toFixed(0)} m`
);
check(
  'a steady pilot stays within 6 m of the middle',
  good.side < 6 && good.high < 5 && good.low > -5,
  `${good.side.toFixed(1)} m to a side, ${good.low.toFixed(1)} to ${good.high.toFixed(1)} m`
);
const climb = good.climb;
check(
  'the tug climbs 900 ft a minute without a pause',
  Math.min(...climb) > 4.5 && Math.max(...climb) < 4.65,
  `${Math.min(...climb).toFixed(2)} to ${Math.max(...climb).toFixed(2)} m/s`
);
check('the tug stays well clear of the ground on its circle', good.tugLow > 80, good.tugLow.toFixed(0) + ' m');
check(
  'the signal comes at 2,500 ft over the field, and the pilot lets go',
  good.phase === 'free' && Math.abs(good.over - 762) < 25 && good.flash === 'RELEASED',
  `${good.over.toFixed(0)} m, "${good.flash}"`
);
check(
  'out of the field the tow goes to 2x by itself, and it is 1x again at the release',
  good.fast === 2 && good.speed === 1,
  `${good.fast}x, then ${good.speed}x`
);
check('the glider flies on by itself after that', good.state === 'flying' && good.v > 9, good.v.toFixed(1));

const twenty = H.run(`tow(a => { a.end = { ft: 3500, from: 'field' }; steady(a); ${OFF} }, 1, 330)`);
check(
  'the $20 tow goes to 3,500 ft over the field',
  twenty.phase === 'free' && Math.abs(twenty.over - 1066.8) < 25 && twenty.flash === 'RELEASED',
  `${twenty.over.toFixed(0)} m, "${twenty.flash}"`
);

const stay = H.run(
  `tow(a => { steady(a); if (a.top && !a.sigAt) { a.sigAt = T.pos.y; a.real = 0; SW.setSimSpeed(2); } if (a.top) a.real += 1 / 60; })`
);
check(
  'stayed on after the signal: the tug pilot lets go 10 s of real time later, also at 2x',
  stay.phase === 'free' && /THE TUG PILOT/.test(stay.flash) && Math.abs(H.run('A.real') - 10) < 0.3,
  `${H.run('A.real').toFixed(2)} s, "${stay.flash}"`
);
check(
  'a tap on the picture is swallowed on the rope, not on the cart',
  H.run(`(() => { beginCountdown(); const cart = SW.aerotow.pictureTap(); A.phase = 'tow'; return !cart && SW.aerotow.pictureTap(); })()`)
);

const tap = tow('a => { steady(a); if (a.phase === "tow" && T.pos.y - T.lz > 200) launchTap(); }');
check(
  'Space or A releases',
  tap.phase === 'free' && tap.over > 195 && tap.over < 230 && tap.flash === 'RELEASED',
  `${tap.over.toFixed(0)} m, "${tap.flash}"`
);

const push = tow('a => { input.roll = clamp(-a.bank * 3, -1, 1); input.pitch = -1; }');
check(
  'pushed out on the cart: off too slow, a crash',
  push.state === 'crashed' && push.cause === 'tow-early',
  `${push.state} ${push.cause}`
);

const tip = tow('a => { input.roll = 1; input.pitch = 0; }');
check(
  'a wing held down on the cart: its tip catches the ground',
  tip.state === 'crashed' && tip.cause === 'tow-tip',
  `${tip.state} ${tip.cause}`
);

const lock = tow('a => { steady(a); if (a.phase === "tow" && T.pos.y - T.lz > 60) input.roll = 0.7; }');
check(
  'held to one side: a lockout, and the tug pilot lets go',
  lock.phase === 'free' && /LOCKOUT/.test(lock.flash) && lock.side >= 30 && Math.abs(lock.bank) > 0.6,
  `${lock.side.toFixed(0)} m, "${lock.flash}"`
);

// The work on tow is mostly height. A pilot like a person: 0.3 s late, moves the bar only once off the place, and not at once. part: what they steer with
const person = (roll, pitch) =>
  tow(`(() => { const seen = []; PART = { roll: 0, pitch: 0 }; return a => {
    if (a.phase !== 'tow') { input.roll = clamp(-a.bank * 3, -1, 1); input.pitch = 0; return; }
    seen.push([a.x + 1.2 * a.vx, a.y + 0.6 * a.vy]); const [x, y] = seen[Math.max(0, seen.length - 19)];
    const r = ${roll} && Math.abs(x) > 3 ? clamp(-x * 0.1, -0.7, 0.7) : 0, p = ${pitch} && Math.abs(y) > 1.5 ? clamp(y * 0.16, -0.7, 0.7) : 0;
    input.roll += clamp(r - input.roll, -0.05, 0.05); input.pitch += clamp(p - input.pitch, -0.05, 0.05);
    PART.roll += Math.abs(input.roll); PART.pitch += Math.abs(input.pitch); if (a.top && a.held > 1) launchTap(); }; })()`);
H.run('var PART');
let pitchWork = 0,
  work = 0,
  both = 0,
  noRoll = 0;
for (let i = 0; i < 6; i++) {
  if (person(true, true).flash === 'RELEASED') both++;
  pitchWork += H.run('PART.pitch');
  work += H.run('PART.pitch + PART.roll');
  if (person(false, true).flash === 'RELEASED') noRoll++;
}
check('a person stays on to the top', both === 6, `${both} of 6`);
check(
  'most of the work on the bar is pitch',
  pitchWork / work > 0.65 && pitchWork / work < 0.97,
  `${((100 * pitchWork) / work).toFixed(0)}%`
);
check('without any roll most tows get there too', noRoll >= 5, `${noRoll} of 6`);
const noPitch = [1, 2, 3, 4].map(() => person(true, false).flash);
check('without any pitch they end too high or too low', noPitch.filter(f => /TOO (HIGH|LOW)/.test(f)).length >= 2, noPitch.join(', '));

// Drifting off to a side: rolled out until 14 m off (past the start of the lockout), then nothing, or the weight thrown to the other side as slowly as the
// controller's stick moves the bar at the usual game speed. In straight flight and in the tug's turn (out of the turn: to the right).
const drift = (over, back) =>
  tow(`(() => { let gone = 0; return a => { steady(a); if (a.phase !== 'tow' || T.pos.y - T.lz < ${over}) return;
    T.lz = Math.max(T.lz, T.pos.y - ${over} - 20); // (as high as that, however long it takes)
    if (!gone && a.x < 14) input.roll = 0.5;
    else { gone += 1 / 60; if (gone < 0.4 || !${back}) input.roll = 0; else if (gone < 5) input.roll = a.x > 3 ? -Math.min(1, (gone - 0.4) * 0.87) : input.roll; }
    if (gone > 25) launchTap(); }; })()`);
for (const [over, where] of [
  [30, 'straight ahead'],
  [120, 'in the turn, on its outside']
]) {
  const saved = drift(over, true),
    left = drift(over, false);
  check(
    `14 m off to the side ${where}: a full correction saves the tow`,
    saved.flash === 'RELEASED' && saved.side > 14,
    `${saved.side.toFixed(1)} m at the most, "${saved.flash}"`
  );
  check(`...and with nothing done it is a lockout`, /LOCKOUT/.test(left.flash), `"${left.flash}"`);
}

const high = tow('a => { steady(a); if (a.phase === "tow" && T.pos.y - T.lz > 60) input.pitch = -1; }');
check('pushed out on tow: too high, and the tug pilot lets go', high.phase === 'free' && /TOO HIGH/.test(high.flash), `"${high.flash}"`);

const low = tow('a => { steady(a); if (a.phase === "tow" && T.pos.y - T.lz > 60) input.pitch = 1; }');
check('pulled in on tow: too low, and the tug pilot lets go', low.phase === 'free' && /TOO LOW/.test(low.flash), `"${low.flash}"`);

// The bar works as in free flight: weight to the right banks and moves right, pushed out it climbs
const bar = H.run(`(() => { store.set('windLevel', '1'); beginCountdown(); launchTap();
  for (let t = 0; t < 40 && A.phase !== 'tow'; t += 1 / 60) { input.roll = clamp(-A.bank * 3, -1, 1); input.pitch = 0; flyStep(1 / 60, 0); }
  for (let i = 0; i < 300; i++) { steady(A); flyStep(1 / 60, 0); }
  const y0 = A.y, x0 = A.x;
  for (let i = 0; i < 90; i++) { input.roll = 1; input.pitch = -1; flyStep(1 / 60, 0); }
  axes(); return { bank: Math.atan2(-_r.y, _u.y), dx: A.x - x0, dy: A.y - y0 }; })()`);
check(
  'on tow the bar works as in free flight: right is right, pushed out is up',
  bar.bank > 0.3 && bar.dx > 0.5 && bar.dy > 0.8,
  `bank ${bar.bank.toFixed(2)}, ${bar.dx.toFixed(1)} m right, ${bar.dy.toFixed(1)} m up`
);

// The rope pulls a glider on the inside of the tug's turn round; in a tighter turn, or from the outside, it has to bank too. The tug turns left, so the inside is to the left.
// This pilot gets m metres to the inside before the turn, and only holds the wings level once the tug turns.
const sideOf = m =>
    tow(`a => { const turning = Math.abs(T.turn) > 0.02; input.roll = clamp(-a.bank * 3 - (turning ? 0 : (a.x + ${m}) * 0.08), -1, 1);
    input.pitch = a.phase === 'roll' ? 0 : clamp(a.y * 0.3, -1, 1); }`),
  calm = H.run('SW.aerotow.GUST.roll = SW.aerotow.GUST.lift = 0'), // (still air for these two, so that only the rope moves the glider)
  inner = sideOf(2),
  tight = (H.run('SW.aerotow.TURN.easy = 0'), sideOf(2)); // (a turn so tight that the rope can't do it for you)
const mean = t => t.lean / t.turnS;
check(
  'a little to the inside as the tug starts its turn, wings level: the rope takes you round to 2,500 ft',
  inner.phase === 'free' && /2,500/.test(inner.flash) && Math.abs(mean(inner)) < 2.5,
  `on average ${mean(inner).toFixed(1)} m to the inside, "${inner.flash}"`
);
check(
  '...in a turn too tight for that, wings level leaves you on the outside',
  mean(tight) < mean(inner) - 2,
  `${mean(tight).toFixed(1)} m to the inside`
);

// The inside of the turn holds you: a pilot who rolls hard into the tug's turn and keeps the bar there is swung back, not locked out. To the outside
// the same hand is a lockout.
const hard = way =>
    tow(`a => { const turning = Math.abs(T.turn) > 0.02; input.roll = turning ? -(${way}) * Math.sign(T.turn) : clamp(-a.bank * 3 - a.x * 0.08, -1, 1);
    input.pitch = a.phase === 'roll' ? 0 : clamp(a.y * 0.3, -1, 1); }`),
  rolledIn = (H.run('SW.aerotow.TURN.easy = 6 * DEG'), hard(1)), // (T.turn is more than 0 in a left turn, a roll to the left less)
  rolledOut = hard(-1),
  gusty = (H.run('SW.aerotow.GUST.roll = AIR.roll; SW.aerotow.GUST.lift = AIR.lift'), hard(1));
check(
  'the bar held hard into the turn: the rope holds you, no lockout',
  rolledIn.phase === 'free' && /2,500/.test(rolledIn.flash) && rolledIn.side < 13,
  `${rolledIn.side.toFixed(1)} m to the side at the most, "${rolledIn.flash}"`
);
check('...in rough air too', gusty.phase === 'free' && /2,500/.test(gusty.flash), `${gusty.side.toFixed(1)} m, "${gusty.flash}"`);
check('...held hard out of the turn it is a lockout', /LOCKOUT/.test(rolledOut.flash), `"${rolledOut.flash}"`);

// The tow line as it is drawn, on its way from the pilot's shoulders to the tug: how far over the middle of the base tube it passes, m (the least of a tow)
const line = (key, pitch) =>
  H.run(`(() => { applyGlider('${key}'); let least = 9;
    tow(a => { steady(a); if (a.phase === 'tow') input.pitch = ${pitch}; if (a.phase === 'tow' && a.t > 25) return launchTap();
      glider.position.copy(S.pos); glider.quaternion.copy(S.q); poseOwnPilot(1 / 60, 0);
      updatePilot(0); SW.aerotow.draw(1 / 60);
      const at = scene.children.find(o => o.name === 'tow line').geometry.attributes.position, z = CORNERS.BL.z,
        p = [...Array(at.count).keys()].map(i => rig.worldToLocal(new V3(at.getX(i), at.getY(i), at.getZ(i))));
      for (let i = 0; i < p.length; i += 2) { const k = (z - p[i].z) / (p[i + 1].z - p[i].z);
        if (k >= 0 && k <= 1) least = Math.min(least, (lerp(p[i].y, p[i + 1].y, k) - CORNERS.BL.y) * rig.scale.y); } });
    applyGlider('sport'); return least; })()`);
for (const key of ['falcon', 'malibu', 'sport', 'gecko', 'rx', 't3', 'alpha']) {
  const [level, high] = [line(key, 'input.pitch'), line(key, 'clamp((a.y - 8) * 0.4, -1, 1)')];
  check(
    `${key}: the tow line runs over the base tube, also high over the tug and pushed out`,
    level > 0.15 && level < 1 && high > 0.08 && high < 1,
    `${level.toFixed(2)} m and ${high.toFixed(2)} m over it at the least`
  );
}

// The tug flies at Lookout, and at the sites where every flight starts behind it. A tow picked at Lookout does not follow you anywhere else.
const towed = JSON.parse(
  H.run(`(() => { const was = worldKey, on = { tow: [], field: [], choice: [] }; mode = 'free';
  for (const key of Object.keys(SW.worlds)) { if (SW.worlds[key].towOnly) continue; worldKey = key; if (SW.towChoice()) on.choice.push(key);
    for (const kind of ['tow', 'field']) { store.set('launchKind', kind); if (SW.towOn() || SW.aerotow.picked()) on[kind].push(key); } }
  worldKey = was; return JSON.stringify({ ...on, sites: Object.keys(SW.worlds).length }); })()`)
);
check(
  'a start on tow is offered and remembered at Lookout only',
  towed.sites >= 3 && [towed.tow, towed.field, towed.choice].every(l => l.join() === 'lookout'),
  `${towed.sites} sites: ${JSON.stringify(towed)}`
);

check('the tug waved at lift on the way up', good.waves >= 1, good.waves);
check('no script errors', H.errors.length === 0, H.errors.join(' | '));
console.log(failed ? `${failed} FAILED` : 'aerotow: all passed');
process.exit(failed ? 1 : 0);
