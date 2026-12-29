/* Balancing the glider before and during the launch run (src/sim/launch-stance.js, docs/LAUNCH-PLAN.md): the wing moves slowly while you stand, holding
   it level takes the bar, and what you hold when the run starts decides the launch. Flies some 500 launches with simple autopilots, one process
   per wind pick, one for the hills and one for the keys, three at a time.
   Run: npm run launch
   What it can't show: how it feels. Uses: harness.cjs. */
'use strict';
const { fork } = require('child_process');
const PART = process.env.PART;

/* ---------- One part (a process of its own) ---------- */
if (PART) {
  global.SW_FEATURES = { launchStance: PART !== 'off', trainingHills: true };
  const H = require('./harness.cjs')();
  const level = +PART || 0,
    glider = process.env.GLIDER || 'falcon';
  H.run(`store.set('mode', 'free'); mode = 'free'; worldKey = 'lookout'; var keysRead = readInput; readInput = () => {}; store.set('windLevel', '${level}');
    applyGlider('${glider}'); var LS = SW.launchStance, slow = 0;
    var step1 = bar => { bar(); flyStep(1 / 60, 0); };
    var none = () => { input.pitch = input.roll = 0; };
    // a pilot who holds the nose and leans against the high wing, a little late
    var steady = () => { input.pitch = Math.min(1, LS.need()); slow += (clamp(-S.lB / 6, -1, 1) - slow) * 0.12; input.roll = slow; };
    var after = () => { input.roll = 0; input.pitch = S.airT < 0.8 ? LS.need() : 0; };
    // Standing for a minute: how far and how fast the wing moves, on which side it is high, how long it is level, how much the bar had to move
    var stand = bar => { resetRun(); state = 'ready'; slow = 0; let n = 0, last = 0, side = 0, was = 0; const o = { bank: 0, rate: 0, nose: 0, sides: 0, level: 0, work: 0 };
      for (let i = 0; i < 3600; i++) { step1(bar); if (i > 240) { n++; o.bank = Math.max(o.bank, Math.abs(S.lB)); o.rate = Math.max(o.rate, Math.abs(S.lB - last) * 60);
        o.nose += S.lA; o.level += LS.cue() ? 0 : 1; o.work += Math.abs(input.roll - was); const s = S.lB > 1 ? 1 : S.lB < -1 ? -1 : 0; if (s && s !== side) { if (side) o.sides++; side = s; } }
        last = S.lB; was = input.roll; } o.nose /= n; o.level /= n; return o; };
    // Launches: the bar before the run, on it, and in the air; patient: waits for a level moment, no gust, and a wind that the ramp calls good. low: m under the launch after 7 s
    var launches = (before, run, air, patient, tries = 20) => { const o = { away: 0, low: 0, nose: 0, how: {} };
      for (let n = 0; n < tries; n++) { resetRun(); state = 'ready'; slow = 0; wind.t = n * 9.1; for (let i = 0; i < 150; i++) step1(before);
        for (let i = 0; patient && i < 3000 && (LS.cue() || LW.dHead > 0.5 || !launchWindGrade()[1]); i++) step1(before);
        startLaunch(); while (state === 'launch') step1(run); const top = S.launchG + 2.7; if (state === 'flying') o.nose += S.lA / tries;
        while (state === 'flying' && S.airT < 7) step1(air);
        if (state === 'flying') { o.away++; o.low += top - S.pos.y; } else o.how[crashCause] = (o.how[crashCause] || 0) + 1; }
      o.low /= o.away || 1; o.away /= tries; return o; };`);
  // The view through a launch with a low wing and the nose afloat: the biggest step it makes in one frame (deg), and across a pause
  H.run(`var viewSteps = () => { const e = new THREE.Euler(), q = new THREE.Quaternion(), at = () => { LS.view(q.copy(S.q)); e.setFromQuaternion(q, 'YXZ'); return [e.x / DEG, e.z / DEG]; };
    const far = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])); resetRun(); state = 'ready'; for (let i = 0; i < 200; i++) step1(none);
    let was = at(), most = 0; const was0 = state; state = 'paused'; const pause = far(at(), was); state = was0; startLaunch();
    while (state === 'launch' || (state === 'flying' && S.airT < 2 && !S.rolling)) { step1(none); const now = at(); most = Math.max(most, far(now, was)); was = now; } return { most, pause, end: state }; };
    // The extra sink after a bar let go, when the pilot then pushes out: its biggest step from one frame to the next, and what is left at 5 s
    var sinks = () => { resetRun(); state = 'ready'; for (let i = 0; i < 200; i++) step1(steady); startLaunch(); while (state === 'launch') step1(none); let was = LS.mush(), step = 0, top = was;
      while (state === 'flying' && S.airT < 6) { step1(() => { none(); if (S.airT > 1.25 && S.airT < 1.75) input.pitch = -0.6; }); const m = LS.mush(); if (S.airT > 1.2) step = Math.max(step, was - m); top = Math.max(top, m); was = m; }
      return { top, step, left: was, end: state }; };`);
  const out = { errors: H.errors.map(String) };
  if (PART === 'off') {
    out.stood = H.run(`resetRun(); state = 'ready'; input.pitch = 0.4; for (let i = 0; i < 300; i++) flyStep(1 / 60, 0); [S.lA, S.lB]`);
    out.start = H.run(`startLaunch(); [S.lA, S.lB, input.pitch]`);
  } else if (PART === 'keys') {
    // The real keys: S held before the run, on it and past take-off, with the bar read as in the game
    out.held = H.run(`readInput = keysRead; resetRun(); state = 'ready'; keys.KeyS = true; for (let i = 0; i < 240; i++) flyStep(1 / 60, 0);
      const o = { stood: S.lA, at: input.pitch }; startLaunch(); o.start = input.pitch; while (state === 'launch') flyStep(1 / 60, 0); o.off = input.pitch; o.nose = S.lA;
      let deep = 0; while (state === 'flying' && S.airT < 1.2) { flyStep(1 / 60, 0); axes(); deep = Math.min(deep, Math.asin(_f.y) / DEG); } o.deep = deep; keys.KeyS = false; o.state = state; o`);
    // Other ways to hold the same key: the two-hand bar, and the simplistic controls with the VG tight
    const settles = (setUp, down, vg = 0) =>
      H.run(`${setUp}; resetRun(); vgS.v = vgS.target = ${vg}; state = 'ready'; ${down.map(k => `keys.${k} = true`).join(';')}; for (let i = 0; i < 400; i++) flyStep(1 / 60, 0);
        ${down.map(k => `keys.${k} = false`).join(';')}; S.lA`);
    out.twoHands = settles('hands.on = true; document.body.classList = { contains: () => true, toggle() {}, add() {}, remove() {} }', [
      'KeyS',
      'ArrowDown'
    ]);
    out.simple = settles(
      "hands.on = false; applyGlider('rx'); ctlMode = 'simple'; store.set('windLevel', '4'); updateVG = () => {}",
      ['KeyS'],
      1
    );
    // A phone on its way up to where it will be held: how far from there the level ends up, deg, at 1x and at 10x; and after a pause
    H.run(`ctlMode = 'real'; store.set('windLevel', '0'); tilt.ok = true; steering.by = () => 'tilt'; var raise = speed => { simSpeed = speed; tilt.pitch = 10; tilt.levelled = false; resetRun(); state = 'ready';
      const frames = n => { for (let i = 0; i < n; i++) { tilt.pitch = Math.min(45, tilt.pitch + 0.7); flyStep(1 / 60, 0); } }; frames(300); const first = tilt.cPitch;
      state = 'paused'; flyStep(1 / 60, 0); state = 'ready'; tilt.pitch = 20; frames(300); simSpeed = 1; return [first, tilt.cPitch, LS.levelling()]; }`);
    out.level = [1, 10].map(x => H.run(`raise(${x})`));
  } else if (PART === 'hills') {
    H.run(`E.loadWorld(worldKey = 'hills'); applyGlider('alpha')`);
    out.stand = H.run('stand(none)');
    // Both gliders off both hills in every wind the hills have, by a pilot who holds the bar in and waits for a level wing, and by one with no hands:
    // the share that flies 6 s, the metres run, the bar it took, the biggest speed at take-off (x stall)
    H.run(`var hillWind = (glider, hill, w) => { store.set('hill', hill); store.set('windLevel', String(w)); applyGlider(glider); const o = {};
      for (const [who, bar] of [['held', steady], ['none', none]]) { const r = (o[who] = { flies: 0, run: 0, bar: 0, fast: 0 }), N = 8; for (let n = 0; n < N; n++) { resetRun(); state = 'ready'; slow = 0; wind.t = n * 17 + 3;
        for (let i = 0; i < 200; i++) step1(bar); for (let i = 0; bar === steady && i < 1500 && (LS.cue() || !launchWindGrade()[1]); i++) step1(bar);
        startLaunch(); while (state === 'launch') { step1(bar); r.bar = Math.max(r.bar, input.pitch); } r.run += S.runD / N; r.fast = Math.max(r.fast, S.v / V_STALL);
        while (state === 'flying' && !S.rolling && S.airT < 6) step1(() => { bar(); if (S.airT > 0.6) none(); }); if (state === 'flying' && !S.rolling) r.flies += 1 / N; } } return o; }`);
    out.wind = {};
    for (const g of ['alpha', 'falcon'])
      for (const hill of ['small', 'big'])
        for (const w of [0, 1, 2])
          out.wind[`${g}, ${hill} hill, ${['calm', 'weak', 'medium'][w]}`] = H.run(`hillWind('${g}', '${hill}', ${w})`);
    // The hard pull for medium wind on a finger, tilt or stick, held on after take-off (s); and the two-hand bar's keys never let go
    H.run(`var on6 = () => state === 'flying' && !S.rolling && S.airT >= 6;
      var pulled = (glider, amount, letGo) => { store.set('windLevel', '2'); applyGlider(glider); let ok = 0; for (let n = 0; n < 4; n++) { resetRun(); state = 'ready'; slow = 0; wind.t = n * 17 + 3;
        const bar = () => { steady(); input.pitch = amount; }; for (let i = 0; i < 200; i++) step1(bar); for (let i = 0; i < 1500 && (Math.abs(S.lB) > 3 || !launchWindGrade()[1]); i++) step1(bar);
        startLaunch(); while (state === 'launch') step1(bar); while (state === 'flying' && !S.rolling && S.airT < 6) step1(() => { none(); if (S.airT < letGo) input.pitch = amount; }); if (on6()) ok++; } return ok / 4; };`);
    out.pulled = {};
    for (const hill of ['small', 'big']) {
      H.run(`store.set('hill', '${hill}')`);
      for (const g of ['alpha', 'falcon'])
        for (const amount of [0.83, 1]) out.pulled[`${g}, ${hill} hill, ${amount} of the bar`] = H.run(`pulled('${g}', ${amount}, 1.3)`);
    }
    out.twoHands =
      H.run(`(() => { const steps = readInput; readInput = keysRead; hands.on = true; document.body.classList = { contains: () => true, toggle() {}, add() {}, remove() {} }; const ok = [];
      for (const w of [0, 1]) { store.set('windLevel', String(w)); resetRun(); state = 'ready'; wind.t = 20; keys.KeyS = keys.ArrowDown = true; for (let i = 0; i < 300; i++) flyStep(1 / 60, 0); for (let i = 0; i < 1500 && Math.abs(S.lB) > 2; i++) flyStep(1 / 60, 0);
        startLaunch(); while (state === 'launch') flyStep(1 / 60, 0); while (state === 'flying' && !S.rolling && S.airT < 6) flyStep(1 / 60, 0); ok.push(on6()); keys.KeyS = keys.ArrowDown = false; }
      hands.on = false; readInput = steps; return ok; })()`);
    // What is drawn while standing: does the pilot stay upright and in place at 10x and while you watch another pilot?
    out.drawn =
      H.run(`(() => { store.set('windLevel', '0'); resetRun(); state = 'ready'; let far = 0, tilt = 0; const at = new THREE.Vector3(), first = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
      const draw = () => { glider.position.copy(S.pos); glider.quaternion.copy(S.q); LS.drawWing(glider); const was = OWN.last.clone(); poseOwnPilot(1 / 60, 0); far = Math.max(far, Math.hypot(OWN.last.x - was.x, OWN.last.z - was.z));
        e.setFromQuaternion(q.copy(glider.quaternion).multiply(body.quaternion), 'YXZ'); tilt = Math.max(tilt, Math.abs(e.z) / DEG); };
      for (let i = 0; i < 60; i++) step1(none); draw(); far = tilt = 0; for (let f = 0; f < 120; f++) { for (let i = 0; i < 10; i++) step1(none); draw(); } let banked = 0; while (Math.abs(S.lB) < 4 && banked++ < 2000) step1(none);
      draw(); state = 'watch'; draw(); draw(); state = 'ready'; draw(); return { far, tilt, bank: Math.abs(S.lB) }; })()`);
    H.run("store.set('windLevel', '4'); resetRun()");
    out.most = H.run('wind.level');
    H.run("store.set('windLevel', '0'); applyGlider('alpha'); resetRun()");
    // away: over the ground for 3 s without touching it with the wheels
    H.run(`var hop = (bar, hold) => { let ok = 0; for (let n = 0; n < 10; n++) { resetRun(); state = 'ready'; slow = 0; wind.t = n * 9.1; for (let i = 0; i < 200; i++) step1(bar);
      startLaunch(); while (state === 'launch') step1(bar); while (state === 'flying' && !S.rolling && S.airT < 3) step1(() => { none(); if (S.airT < hold) input.pitch = Math.min(1, LS.need()); });
      if (state === 'flying' && !S.rolling) ok++; } return ok / 10; };`);
    for (const hill of ['small', 'big']) {
      H.run(`store.set('hill', '${hill}'); resetRun()`);
      // the real key, let go so many s after take-off: does it fly for 3 s?
      out[hill + 'Key'] =
        H.run(`(() => { const steps = readInput, ok = []; readInput = keysRead; for (const letGo of [0, 0.4, 0.8]) { resetRun(); state = 'ready'; keys.KeyS = true;
        for (let i = 0; i < 300; i++) flyStep(1 / 60, 0); startLaunch(); while (state === 'launch') flyStep(1 / 60, 0);
        while (state === 'flying' && !S.rolling && S.airT < 3) { if (S.airT >= letGo) keys.KeyS = false; flyStep(1 / 60, 0); } keys.KeyS = false; ok.push(state === 'flying' && !S.rolling); }
        readInput = steps; return ok; })()`);
      out[hill + 'View'] = H.run('viewSteps()');
      out[hill] = H.run('({ held: hop(steady, 0.8), none: hop(none, 0) })');
    }
  } else {
    out.free = H.run('stand(none)');
    out.held = H.run('stand(steady)');
    out.minutes = Array.from({ length: 8 }, () => H.run('stand(steady).level')); // (one minute depends on the gusts that it happens to get)
    if (level === 0) Object.assign(out, { view: H.run('viewSteps()'), sinks: H.run('sinks()') });
    out.good = H.run('launches(steady, steady, after, true, 40)');
    out.none = H.run('launches(none, none, none)');
    out.letGo = H.run('launches(steady, none, none, true)');
    out.late = H.run('launches(none, steady, after)');
    out.cross = H.run('launches(steady, steady, after)');
    out.keeps = H.run('launches(steady, steady, () => { none(); input.pitch = 0.4; }, true)');
  }
  process.send(out, () => process.exit(0));
  return;
}

/* ---------- The checks ---------- */
let bad = 0;
const check = (what, ok, got) => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
};
const part = (PART, GLIDER = '') =>
  new Promise((done, fail) => {
    let got = null;
    const p = fork(__filename, [], { env: { ...process.env, PART, GLIDER } });
    p.on('message', m => (got = m));
    p.on('exit', () => (got ? done(got) : fail(new Error(`part ${PART} ${GLIDER} ended without a result`))));
  });
async function all(jobs, atOnce) {
  const out = {};
  await Promise.all(
    Array.from({ length: atOnce }, async () => {
      while (jobs.length) {
        const [name, ...args] = jobs.shift();
        out[name] = await part(...args);
      }
    })
  );
  return out;
}
const pct = x => `${Math.round(100 * x)}%`;
(async () => {
  const R = await all(
    [['w0', '0'], ['w1', '1'], ['w2', '2'], ['w3', '3'], ['w4', '4'], ['sport', '2', 'sport'], ['rx', '2', 'rx'], ['hills', 'hills'], ['keys', 'keys'], ['off', 'off']], // prettier-ignore
    3
  );
  for (const k in R) check(`${k}: loads without errors`, !R[k].errors.length, R[k].errors);
  const NAMES = {
    w0: 'calm',
    w1: 'weak',
    w2: 'medium',
    w3: 'high',
    w4: 'very strong',
    sport: 'medium, Sport 3',
    rx: 'medium, Litespeed RX'
  };
  for (const k in NAMES) {
    const { free, held, minutes, good, none, letGo, late, cross, keeps } = R[k],
      level = minutes.reduce((a, b) => a + b) / minutes.length,
      say = NAMES[k];
    console.log(`${say}: launches that fly away: held ${pct(good.away)}, no hands ${pct(none.away)}, let go on the run ${pct(letGo.away)}, bar in only from the run on ${pct(late.away)}, held but without waiting for a good wind ${pct(cross.away)}`); // prettier-ignore
    check(
      `${say}: standing, the wing moves slowly and not far`,
      [free, held].every(s => s.bank <= 10 && s.rate <= 6.01),
      [free, held]
    );
    check(`${say}: with no hands the nose is high, held it is level`, free.nose > 5 && Math.abs(held.nose) < 1.5, [free.nose, held.nose]);
    check(`${say}: a steady pilot has it level most of the time`, level > (k === 'w4' ? 0.6 : 0.85), [level, minutes]);
    check(`${say}: held well, at least 95% of the launches work`, good.away >= 0.95, good);
    check(`${say}: with no hands they are worse`, none.away < good.away || none.low > good.low + 2, [none, good]);
    check(`${say}: so they are with the bar let go on the run`, letGo.away < good.away || letGo.low > good.low + 2, [letGo, good]);
    check(`${say}: pressure from before the run holds the nose lower than pressure from the run on`, good.nose < late.nose, [good.nose, late.nose]); // prettier-ignore
    check(`${say}: held but without waiting for a good wind, most still work`, cross.away >= 0.75, cross);
    check(`${say}: a bar held on after take-off flies away too`, keeps.away >= 0.9, keeps);
  }
  const { w0, w1, w2, w3, w4 } = R;
  check('calm: the high wing changes sides, at least every 6 s', w0.free.sides >= 9, w0.free.sides);
  check('it takes more small corrections in calm air than in medium wind', w0.held.work > w2.held.work, [w0.held.work, w2.held.work]);
  check('no hands: a poor launch in calm air, no crash', w0.none.away === 1);
  check(
    `...and riskier the stronger the wind: ${[w0, w1, w2, w3, w4].map(w => pct(w.none.away)).join(', ')}`,
    w1.none.away > w2.none.away && w3.none.away < 0.2 && w4.none.away < 0.2
  );
  for (const [say, { held, none }] of Object.entries(R.hills.wind)) {
    check(
      `${say}: held well, every launch flies (run ${held.run.toFixed(1)} m, bar ${held.bar.toFixed(2)})`,
      held.flies > 0.99 && held.fast < 1.7,
      held
    );
    if (!say.includes('medium')) continue;
    const calm = R.hills.wind[say.replace('medium', 'calm')].held;
    check(
      '...it takes a hard pull and a longer run down the slope than in calm air',
      held.bar > 0.55 && calm.bar < 0.5 && held.run > 1.4 * calm.run,
      [held, calm]
    );
    check('...and with no hands it sinks back', none.flies < 0.2, none);
  }
  for (const [say, share] of Object.entries(R.hills.pulled))
    check(`${say} held until 1.3 s after take-off in medium wind: it flies on`, share === 1, share);
  check('the two-hand bar, both keys held on: it flies on, in calm air and weak wind', R.hills.twoHands.every(Boolean), R.hills.twoHands);
  const D = R.hills.drawn;
  check(
    'the wing sways and the pilot stands still and upright, at 10x and while watching',
    D.bank > 3.9 && D.far < 0.001 && D.tilt < 0.5,
    D
  );
  check('the hills have no more than medium wind, also with a stronger pick', R.hills.most === 2, R.hills.most);
  check('the hills: the wing moves less than at Lookout', R.hills.stand.bank < w0.free.bank, R.hills.stand);
  for (const hill of ['small', 'big']) {
    check(`the ${hill} hill: bar held in before, on and just after the run: in the air for 3 s`, R.hills[hill].held === 1, R.hills[hill]);
    check(
      `...and with the S key, let go at take-off, 0.4 s or 0.8 s after it`,
      R.hills[hill + 'Key'].every(Boolean),
      R.hills[hill + 'Key']
    );
    check('...the view does not jump at take-off', R.hills[hill + 'View'].most < 1.5, R.hills[hill + 'View']);
  }
  check('the ramp: the view does not jump at take-off, nor for a pause', w0.view.most < 1.5 && w0.view.pause < 0.01, w0.view);
  check('the sink after a bar let go fades, also when you push out', w0.sinks.top > 0.5 && w0.sinks.step < 0.05 && w0.sinks.left < 0.01, w0.sinks); // prettier-ignore
  const K = R.keys.held;
  check('S held: the nose comes level and stays there', Math.abs(K.stood) < 2 && Math.abs(K.nose) < 5, K);
  check('...the start of the run and take-off do not take the bar away', K.start === K.at && K.off > 0.15, K);
  check('...and it does not turn into a steep dive', K.state === 'flying' && K.deep > -25, K);
  check('two hands on the bar: both keys held bring the nose level too', Math.abs(R.keys.twoHands) < 2, R.keys.twoHands);
  check('...and so does S with the simplistic controls and a tight VG, in very strong wind', Math.abs(R.keys.simple) < 2, R.keys.simple);
  check('a phone still being raised: level is where it is held in the end, at 1x and 10x, and after a pause', R.keys.level.every(([a, b, open]) => Math.abs(a - 45) < 1 && Math.abs(b - 45) < 1 && !open), R.keys.level); // prettier-ignore
  check(
    'switched off: standing moves nothing, and the run starts at zero',
    [...R.off.stood, ...R.off.start].every(v => v === 0),
    R.off
  );
  process.exit(bad ? 1 : 0);
})();
