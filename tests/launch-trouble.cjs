/* Launches that go wrong (src/sim/launch-trouble.js, docs/LAUNCH-OUTCOMES.md): every outcome plays through without a jump and ends as it should, the right input saves what
   the wrong one loses, a tidy run never trips, what it costs, and how the launch at Point of the Mountain differs from Lookout's.
   Run: node tests/launch-trouble.cjs     two processes, one for each site, about 20 s. What it can't show: how it looks and feels.
   Uses: harness.cjs. */
'use strict';
const { fork } = require('child_process');
const SITE = process.env.SITE;

if (!SITE) {
  Promise.all(
    ['lookout', 'pomsouth'].map(s => new Promise(done => fork(__filename, [], { env: { ...process.env, SITE: s } }).on('exit', done)))
  ).then(codes => process.exit(codes.some(c => c) ? 1 : 0));
} else {
  global.SW_FEATURES = { pointmtn: true };
  const H = require('./harness.cjs')(undefined, 1, true);
  let bad = H.errors.length;
  H.errors.forEach(e => console.error('LOAD ERROR', e));
  const check = (what, ok, got) => {
    if (!ok) bad++;
    console.log(`${ok ? 'ok   ' : 'FAIL '}${SITE}: ${what}${ok ? '' : ` (got ${JSON.stringify(got)})`}`);
  };
  const get = code => JSON.parse(H.run(`JSON.stringify(${code})`));
  H.run(`performance.now = () => 0; readInput = () => {}; store.set('mode', 'free'); mode = 'free'; applyGlider('falcon'); worldKey = '${SITE}'; E.loadWorld('${SITE}');
    var LT = SW.launchTrouble, LS = SW.launchStance, slow = 0;
    var steady = () => { input.pitch = Math.min(1, LS.need()); slow += (clamp(-S.lB / 6, -1, 1) - slow) * 0.12; input.roll = slow; };
    var still = () => { input.pitch = input.roll = 0; };
    var out = () => { input.pitch = -0.6; input.roll = 0; };
    var level = () => { axes(); input.roll = clamp(-1.6 * Math.atan2(-_r.y, _u.y), -1, 1); input.pitch = S.airT < 0.8 ? LS.need() : 0; };
    var ready = (w, clock = 5, bar = steady) => { store.set('windLevel', String(w)); resetRun(); state = 'ready'; slow = 0; wind.t = clock; for (let i = 0; i < 150; i++) { bar(); flyStep(1 / 60, 0); } };
    // Flies what has been started for \`most\` s in the air: the kinds and phases it went through, the biggest step in one frame, how deep the tip was under the ground
    var watch = (bar, most = 8) => { const o = { kinds: [], phases: [], turn: 0, far: 0, tip: 0, low: 0, run: 0 }, q = S.q.clone(), p = S.pos.clone();
      for (let i = 0; i < 1200 && (state === 'launch' || (state === 'flying' && S.airT < most)); i++) { bar(); flyStep(1 / 60, 0); const T = S.trouble;
        o.turn = Math.max(o.turn, q.angleTo(S.q) / DEG); o.far = Math.max(o.far, p.distanceTo(S.pos)); q.copy(S.q); p.copy(S.pos); if (state === 'launch') o.run = S.runD;
        if (T) { if (o.kinds[o.kinds.length - 1] !== T.kind) o.kinds.push(T.kind); if (o.phases[o.phases.length - 1] !== T.phase) o.phases.push(T.phase);
          if (T.tip) { const d = new THREE.Vector3(T.side * SPAN, -0.16, 0.4).applyQuaternion(S.q).add(S.pos); o.tip = Math.max(o.tip, Math.abs(d.y - T.tip.y)); } }
        o.low = Math.max(o.low, S.launchG + 2.7 - S.pos.y); }
      return Object.assign(o, { end: state, cause: crashCause, tier: S.crashTier, hurt: youInjured() }); };
    var play = (kind, side, size, help, w = 2) => { ready(w); LT.rehearse(kind, side, size, help); return watch(still); };`);

  if (SITE === 'lookout') {
    const ENDS = { N1: 'flying', N2: 'flying', N3: 'crashed', N4: 'crashed', W1: 'flying', W2: '', W3: 'crashed', W4: 'crashed', trip: 'flying', dive: '' };
    for (const kind in ENDS)
      for (const side of [1, -1]) {
        const o = get(`play('${kind}', ${side}, 0.6)`);
        check(`${kind}, ${side > 0 ? 'right' : 'left'}: it happens, and ends ${ENDS[kind] || 'somehow'}`, o.kinds.includes(kind) && (!ENDS[kind] || o.end === ENDS[kind]), o); // prettier-ignore
        check('...without a jump, the tip on the ground where it says so', o.turn < 9 && o.far < 0.6 && o.tip < 0.45, o);
        check('...and its last phase fits', o.phases[o.phases.length - 1] === (o.end === 'crashed' ? 'down' : 'saved'), o);
      }
    check('standing on the launch again there is no trouble', get(`(ready(2), S.trouble)`) === null);

    for (const kind of ['W1', 'N2']) {
      const [good, none, wrong] = [1, 0, -1].map(h => get(`play('${kind}', 1, 0.7, ${h})`));
      check(`${kind}: the right input in time saves it, the wrong one does not`, good.end === 'flying' && wrong.end === 'crashed', [good, wrong]); // prettier-ignore
      check('...and doing nothing is no better than the right input', none.end === 'crashed' || none.low >= good.low - 0.5, [good, none]);
    }
    // The same launch with good luck and with bad luck
    const upTo = luck =>
      get(
        `[0.3, 0.4, 0.5, 0.6, 0.7, 0.8].filter(k => { ready(2); LT.fix({ luck: ${luck}, trips: 1 }); startLaunch(); while (state === 'launch') { input.pitch = LS.need(); S.lB = 20 * smoothAt(S.runD); flyStep(1 / 60, 0); } if (S.trouble) S.trouble.size = k; return watch(() => { still(); input.pitch = 0.15; }).end === 'flying'; }).length`
      );
    H.run('var smoothAt = d => Math.min(1, d / 1.5)');
    const [lucky, unlucky] = [upTo(1), upTo(0)];
    check(`with luck you get away with more: ${lucky} against ${unlucky} of 6`, lucky >= unlucky, [lucky, unlucky]);

    // Trips: never on a tidy run, sometimes on an untidy one
    const trip = lean =>
      get(`(() => { let n = 0; for (let i = 0; i < 8; i++) { ready(1, i * 9); LT.fix({ luck: 0.5, trips: 0 }); startLaunch(); S.lB = ${lean};
        while (state === 'launch') { input.pitch = LS.need(); S.lB = ${lean}; flyStep(1 / 60, 0); if (S.trouble && S.trouble.was === 'trip') { n++; break; } } } LT.fix(null); return n; })()`);
    check('a tidy run never trips', trip(2) === 0);
    check('...an untidy one does when its luck is out', trip(10) === 8);

    // What it costs
    H.run(`LT.fix({ luck: 0.5, trips: 1 })`);
    const w3 = get(`play('W3', 1, 0.8)`);
    check('falling off the launch breaks something', w3.tier >= 1 && w3.cause === 'launch-wing', w3);
    H.run('LT.COSTS.on = false');
    const free = get(`play('W3', 1, 0.8)`);
    check('...and nothing with the costs switched off', free.tier === 0 && !free.hurt, free);
    H.run('LT.COSTS.on = true; var wasEase = SW.career.launchEase; SW.career.launchEase = () => 0.25');
    const school = get(`play('W3', 1, 0.8)`);
    check('...nor on the first flights of a career', school.tier === 0 && !school.hurt, school);
    H.run('SW.career.launchEase = wasEase');
    const loop = get(`play('W4', 1, 0.6)`);
    check('a ground loop on the ramp hurts nobody and breaks nothing big', loop.tier <= 1 && !loop.hurt, loop);
    const tries = get(`(() => { const was = mode; mode = SW.SPORT[0]; play('W4', 1, 0.6); const n = launchTries; play('W3', 1, 0.8); mode = was; return [n, launchTries]; })()`); // prettier-ignore
    check('in a competition a ground loop costs an attempt', tries[0] === 1, tries);

    // Standing in High wind with a wing that stays up: it is set down, and no attempt is lost
    const down = get(`(() => { ready(3); let said = 0; for (let i = 0; i < 2400; i++) { input.pitch = LS.need(); input.roll = 1; flyStep(1 / 60, 0); if (LS.cue() === 'PICKING IT UP AGAIN') said++; } return { said, state, tries: launchTries }; })()`); // prettier-ignore
    check('in High wind a wing left up is set down after a while', down.said > 100 && down.state === 'ready' && !down.tries, down);
  } else {
    const good = get(`(ready(2), startLaunch(), watch(() => (state === 'launch' ? steady() : level())))`);
    check(`a few steps and off: ${good.run.toFixed(1)} m of run, never more than ${good.low.toFixed(1)} m under the launch`, good.end === 'flying' && !good.kinds.length && good.run < 4 && good.low < 2, good); // prettier-ignore
    const none = get(`(ready(2, 5, still), startLaunch(), watch(still))`);
    check('with the hands off it flies too', none.end === 'flying' && none.low < 2, none);
    const hands = get(`(ready(2, 5, out), startLaunch(), watch(out))`);
    check('the bar pushed out: a hop, and set down on the grass unhurt', hands.end === 'crashed' && hands.tier === 0 && !hands.hurt && hands.low < 5, hands); // prettier-ignore
    const saved = get(`(ready(2, 5, out), startLaunch(), watch(() => (state === 'flying' && S.trouble && S.trouble.phase === 'air' ? ((input.pitch = 0.55), (input.roll = 0)) : state === 'launch' ? out() : level())))`); // prettier-ignore
    check('...and pulled in at once it flies', saved.end === 'flying', saved);
    for (const kind of ['W4', 'W3', 'N4']) {
      const o = get(`play('${kind}', 1, 0.6)`);
      check(`${kind} plays here too, without a jump`, o.end === 'crashed' && o.turn < 9 && o.far < 0.6, o);
    }
    const lean = get(`(() => { ready(2, 5, still); let most = 0; for (let i = 0; i < 3600; i++) { still(); flyStep(1 / 60, 0); most = Math.max(most, Math.abs(S.lB)); } return most; })()`); // prettier-ignore
    check(`standing for a minute with the hands still, the wing leans ${lean.toFixed(1)} deg at the most`, lean < 6, lean);
  }
  process.exit(bad ? 1 : 0);
}
