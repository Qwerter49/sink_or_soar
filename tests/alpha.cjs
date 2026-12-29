/* The Alpha, the training glider (src/config/gliders.js, docs/TRAINING-HILLS.md), and what every pilot at the training hills has:
     fly    its glide, trim and turns; pushed all the way out it mushes with its wings level; nothing makes it stall, bank past its limit or zoom
     land   the hills' own launch and landings (src/sim/hill-flight.js): the run, a flare onto the feet, the wheels, a belly flop, and the Falcon goes farther
     hills  whole flights there: upright from the run to the landing, whatever is pressed; the apron and the wheels come and go with site and glider
     menu   it is offered at the hills only, and a lesson does not change the glider you fly elsewhere
     off    without the training hills there is no Alpha, also not from a saved game
   Run: npm run alpha. Each part runs in its own process. Needs three (npm install).
   What it can't show: how it looks (tests/playtest). */
'use strict';
const { spawn } = require('child_process');
let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}
const within = (what, v, lo, hi) => check(`${what}: ${v.toFixed(2)}`, v >= lo && v <= hi, [lo, hi]);
function game() {
  global.SW_FEATURES = { trainingHills: true };
  const H = require('./harness.cjs')(undefined, 3, true);
  check('the game loads', !H.errors.length, H.errors);
  H.run(`store.set('mode', 'free'); mode = 'free'; store.set('windLevel', '0');
    var bankNow = () => { axes(); return Math.atan2(-_r.y, _u.y) / DEG; }, noseNow = () => { axes(); return Math.asin(clamp(_f.y, -1, 1)) / DEG; };`);
  return H;
}

const PARTS = {
  fly() {
    const H = game();
    // Calm air without lift, high over Lookout, the pilot upright (p, r: the bar, numbers or functions of the time)
    H.run(`E.liftAt = () => 0; E.world.uprightOnly = true; // (as at the hills: nobody goes prone)
      var up = k => { applyGlider(k); resetRun(); startAirborne('l2000'); if (SW.tow.on) SW.tow.release(); S.upright = true; S.upK = 1; S.rollBoostK = 0; S.agl = 600; };
      var fly = (s, p, r, each) => { for (let t = 0; t < s; t += 1 / 60) { input.pitch = typeof p === 'function' ? p(t) : p; input.roll = typeof r === 'function' ? r(t) : r;
        wind.t += 1 / 60; E.update(1 / 60, 0); step(1 / 60); S.agl = S.pos.y - 1.9 - E.groundAt(S.pos.x, S.pos.z); if (each && each(t)) return t; } return s; };
      var glide = p => { up('alpha'); fly(20, p, 0); let n = 0, out = 0, down = 0, v = 0; fly(5, p, 0, () => { n++; out += Math.hypot(S.vel.x, S.vel.z); down -= S.vel.y; v += S.v; });
        return { mph: v / n / MPHs, fpm: down / n / FPMs, ld: out / down, bank: bankNow(), nose: noseNow(), stalled: S.stalled }; };`);
    const trim = H.run('glide(0)'),
      best = Math.max(...[0.1, 0.2, 0.3].map(p => H.run(`glide(${p})`).ld)),
      mush = H.run('glide(-1)');
    within('hands off, mph', trim.mph, 16.6, 17.4);
    within('hands off it sinks, fpm', trim.fpm, 280, 320);
    within('the best glide, upright', best, 5.1, 5.6);
    within('pushed all the way out, mph', mush.mph, 12, 14.5);
    within('...it sinks, fpm', mush.fpm, 400, 700);
    check('...with its wings level and no stall', Math.abs(mush.bank) < 3 && !mush.stalled && mush.nose > -26, mush);
    const turn = key =>
      H.run(`(() => { up('${key}'); fly(8, 0, 0); const to = fly(8, 0, 1, () => Math.abs(bankNow()) > 25);
        let I = 0, last, sum = 0; const at = () => Math.atan2(S.vdir.x, -S.vdir.z), hold = () => { const e = 25 - bankNow(); I = clamp(I + e * 0.0008, -1, 1); return clamp(e / 20 + I, -1, 1); };
        up('${key}'); fly(12, 0, hold); last = at(); fly(5, 0, hold, () => { let d = at() - last; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; sum += d; last = at(); }); return { to, rate: Math.abs(sum) / 5 / DEG }; })()`);
    const a = turn('alpha'),
      f = turn('falcon');
    within('seconds to 25 degrees of bank', a.to, 1, 2);
    within('...times the Falcon’s', a.to / f.to, 2, 6);
    within('round a turn at 25 degrees, of the Falcon’s rate', a.rate / f.rate, 0.85, 1.05);

    H.run(`var worst = f => { up('alpha'); fly(6, 0, 0); const w = { bank: 0, up: -99, down: 99, wild: 0 };
      f(() => { w.bank = Math.max(w.bank, Math.abs(bankNow())); w.up = Math.max(w.up, noseNow()); w.down = Math.min(w.down, noseNow()); if (S.stalled || S.spin || WO.on) w.wild++; }); return w; };
      var random = s => { let p = 0, r = 0, next = 0; const some = () => clamp(Math.random() * 3 - 1.5, -1, 1);
        return each => fly(s, t => { if (t >= next) { next = t + 0.3 + 1.5 * Math.random(); p = some(); r = some(); } return p; }, () => r, each); };`);
    for (const [what, how] of [
      ['a held push-out and full roll', 'e => fly(15, -1, 1, e)'],
      ['a dive, then turning and pushing out', 'e => { fly(6, 1, 0, e); fly(12, -1, 1, e); }'],
      ['roll slams', 'e => { fly(5, 1, 0, e); for (const r of [1, -1, 1, -1]) fly(3, r * 0.5, r, e); }'],
      ['anything at random, 200 s', 'e => { S.pos.y += 2500; random(200)(e); }'],
      [
        'the same lying down',
        'e => { S.pos.y += 2500; E.world.uprightOnly = S.upright = false; random(100)(e); E.world.uprightOnly = true; }'
      ],
      ['simplistic controls', "e => { ctlMode = 'simple'; fly(4, 1, 0, e); fly(10, -1, 1, e); ctlMode = 'real'; }"],
      ['twice the speed', 'e => { simSpeed = 2; fly(6, 1, 0, e); fly(12, -1, 1, e); simSpeed = 1; }']
    ]) {
      const w = H.run(`worst(${how})`);
      check(`${what}: no stall, spin or wingover, bank and nose within limits`, !w.wild && w.bank < 38 && w.up < 11 && w.down > -32, w);
    }
    // Thrown up steeply at walking speed: no limit holds at once, but it comes back by itself
    const thrown =
      H.run(`(() => { up('alpha'); S.v = 6; S.q.setFromEuler(new THREE.Euler(1.05, 0, -1.05, 'YXZ')); S.vdir.set(0, 0, -1).applyQuaternion(S.q);
      let wild = 0; fly(12, 0, 0, () => { if (S.stalled || S.spin) wild++; }); return { wild, bank: Math.abs(bankNow()), nose: Math.abs(noseNow()) }; })()`);
    check('thrown up at 60 degrees it comes back by itself', !thrown.wild && thrown.bank < 10 && thrown.nose < 25, thrown);
  },

  hills() {
    const H = game();
    H.run(`E.loadWorld('hills'); worldKey = 'hills'; E.liftAt = () => 0;
      var flight = (key, bar) => { applyGlider(key); resetRun(); state = 'ready'; input.pitch = input.roll = 0; startLaunch();
        const out = { prone: 0, asked: 0, dressed: SW.apron.on, wheels: SW.wheels.mine[1].g.visible };
        for (let n = 0; n < 3600 && (state === 'launch' || state === 'flying'); n++) {
          input.pitch = state === 'launch' ? clamp(0.12 + S.lA / 12, -1, 1) : bar(); input.roll = state === 'launch' ? clamp(-S.lB / 10, -1, 1) : 0;
          wind.t += 1 / 60; E.update(1 / 60, 0); updateWind(); if (state === 'launch') stepLaunch(1 / 60); else { measureProx(); step(1 / 60); if (state === 'flying') { launchTap(); goProne(); updateLaunchUI(); } }
          if (state === 'flying') { if (!S.upright) out.prone++; if (/PRONE/.test($('countS').textContent)) out.asked++; if (S.airT > 2 && S.agl < 0.05) break; } }
        return Object.assign(out, { state, airT: S.airT, agl: S.agl }); };`);
    for (const key of ['alpha', 'falcon']) {
      let r;
      try {
        r = H.run(`flight('${key}', () => 0)`);
      } catch (e) {
        r = { error: e.message };
      }
      check(`${key}: flies, and stays upright whatever is pressed`, r.airT > 3 && r.prone === 0 && r.asked === 0, r);
      check(`${key}: the pilot wears the apron`, r.dressed === true, r);
      check(`${key}: big wheels`, r.wheels === true, r);
    }
    // The wheels: round in real metres, clear of the uprights and of the flight instrument
    const w =
      H.run(`(() => { applyGlider('alpha'); resetRun(); glider.position.set(0, 0, 0); glider.quaternion.set(0, 0, 0, 1); glider.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(SW.wheels.mine[1].turns.children[0]), s = box.getSize(new V3()), R = rig.scale, W = SW.wheels.WHEELS.big;
      const top = FRAME.A.clone().multiply(R), low = FRAME.BR.clone().multiply(R), y = low.y + W.r, k = (y - low.y) / (top.y - low.y);
      return { size: s.toArray(), low: box.min.y - low.y, gap: low.x + (top.x - low.x) * k - box.max.x, pod: box.min.x - W.vario * low.x, king: FRAME.king.visible, open: SW.airframe.single(),
        straight: Math.abs(SW.baseTube.point(0, new V3()).z - FRAME.BR.z), turn: FRAME.gripTurn }; })()`);
    check(
      'a wheel is 3 inches wide and 12 inches high',
      [0.076, 0.305, 0.305].every((v, i) => Math.abs(w.size[i] - v) < 0.004),
      w.size
    );
    check('its outside clears the upright', w.gap > 0.014, w.gap);
    check('the flight instrument is clamped inside it', w.pod > 0.03, w.pod);
    check('a kingpost, an open frame and a straight base tube', w.king && w.open && w.straight < 1e-6 && w.turn === 0, w);
    const snapped =
      H.run(`(() => { const were = rig.children.length; state = 'flying'; S.airT = 20; crashCause = 'ground'; S.vel.set(0, -14, -14); S.v = 20; S.pos.y = E.gridH(S.pos.x, S.pos.z) + 2; crash();
      let wheels = 0; rig.traverse(o => { if (o.name === 'wheel' && !FRAME.base.children.includes(o)) wheels++; }); const gone = !FRAME.base.visible; resetRun();
      return { tier: S.crashTier, gone, wheels, back: FRAME.base.visible && SW.wheels.mine[0].g.visible, tidy: rig.children.length === were }; })()`);
    check(
      'a snapped base tube keeps a wheel on each half, and the next flight has them back',
      (!snapped.gone || snapped.wheels === 2) && snapped.back && snapped.tidy,
      snapped
    );
    // Back at Lookout: the pod again
    const back = H.run(`(() => { E.loadWorld('lookout'); worldKey = 'lookout'; applyGlider('falcon'); resetRun();
      return { on: SW.apron.on, pod: LEGS.pod.every(o => o.visible), legs: LEGS.mat.color.getHex() === arms[0].arm.material.color.getHex(), wheels: SW.wheels.mine[1].g.visible, stays: staysUpright() }; })()`);
    check('at Lookout the pilot has the pod harness again', !back.on && back.pod && back.legs && !back.wheels && !back.stays, back);
  },

  land() {
    const H = game();
    H.run(`E.loadWorld('hills'); worldKey = 'hills'; E.liftAt = () => 0;
      var high = () => S.pos.y - E.groundAt(S.pos.x, S.pos.z) - SW.hillFlight.WHEELS;
      var fly = (hill, key, bar) => { store.set('hill', hill); applyGlider(key); resetRun(); state = 'ready'; input.pitch = input.roll = 0;
        const x = S.pos.x, z = S.pos.z, far = () => Math.hypot(S.pos.x - x, S.pos.z - z) / 0.3048, o = { most: 0 }; startLaunch();
        for (let n = 0; n < 3600 && (state === 'launch' || state === 'flying'); n++) { const dt = 1 / 60; input.pitch = state === 'launch' ? 0.1 : bar(); wind.t += dt; E.update(dt, 0); updateLaunchWind(dt);
          if (state === 'launch') { stepLaunch(dt); if (state === 'flying') o.run = S.runD / 0.3048; }
          else if (S.rolling) { if (!o.touch) { o.touch = far(); o.air = S.airT; } SW.hillFlight.step(dt); o.flat = S.dragK; }
          else { step(dt); SW.hillFlight.low(dt); if (measureProx() < 0 && !SW.hillFlight.touch()) { if (canLand()) land(); else crash(); } } }
        return Object.assign(o, { touch: o.touch || far(), end: far(), air: o.air || S.airT, state, kind: S.landKind, injured: S.injured }); };
      var flare = (h, p) => () => (S.airT > 2 && high() < h ? p : 0);`);
    const go = (hill, key, bar) => H.run(`fly('${hill}', '${key}', ${bar})`);
    const small = go('small', 'alpha', '() => 0'),
      big = go('big', 'alpha', '() => 0'),
      falcon = go('big', 'falcon', '() => 0');
    // The same in weak wind, which comes and goes: no drop back onto the slope after take-off
    for (const [hill, key] of [
      ['small', 'alpha'],
      ['big', 'alpha'],
      ['small', 'falcon'],
      ['big', 'falcon']
    ]) {
      H.run("store.set('windLevel', '1'); wind.t = 40");
      const windy = go(hill, key, '() => 0');
      check(`${hill} hill, ${key}, weak wind: it flies on`, windy.air > 7, windy);
    }
    H.run("store.set('windLevel', '0')");
    within('small hill: the run, ft', small.run, 26, 30);
    within('...the flight, s', small.air, 7.5, 11);
    within('big hill: the run, ft', big.run, 21, 25);
    within('...the flight, s', big.air, 11, 16);
    within('...the Falcon goes farther, times', falcon.touch / big.touch, 1.03, 1.5);
    check(
      'without a flare it rolls 3 to 5 ft on its wheels',
      [small, big, falcon].every(f => f.state === 'landed' && f.kind === 'wheels' && f.end - f.touch > 2.5 && f.end - f.touch < 5.2),
      [small, big, falcon]
    );
    check('...and the ground has pushed the pilot flat', big.flat > 0.9, big);
    const slope = go('small', 'alpha', '() => (S.airT > 2 && S.airT < 3 ? -1 : 0)');
    check('pushed out over the slope it does not flare, it flies on', slope.air > 6 && slope.kind === 'wheels', slope);
    for (const key of ['alpha', 'falcon']) {
      const good = go('big', key, 'flare(1.3, -1)'),
        weak = go('big', key, 'flare(0.3, -1)'),
        half = go('big', key, 'flare(1.3, -0.6)'),
        early = go('big', key, 'flare(3, -1)'),
        pulled = go('big', key, '() => 1');
      check(`${key}: a flare on time lands on the feet`, good.state === 'landed' && ['perfect', 'firm'].includes(good.kind), good);
      check(
        `${key}: too late is a belly flop, and so is too early`,
        [weak, early].every(f => f.state === 'landed' && f.kind === 'flop'),
        [weak, early]
      );
      check(`${key}: a half push is no flare`, half.kind === 'wheels', half);
      check(
        `${key}: flown into the slope with the bar pulled in: no crash, nobody hurt`,
        pulled.state === 'landed' && !pulled.injured,
        pulled
      );
    }
  },

  // Mistakes at the hills: a ground loop, one bent downtube, a new try, and nobody hurt; and what the results screen says
  async rules() {
    const { open } = require('./page.cjs');
    const P = open({ saved: { world: 'hills', mode: 'free', flights: 3, windLevel: 0, hill: 'big' } });
    await P.click('#btnFlyLast');
    check('standing on the big hill', await P.wait(20, "state === 'ready'"), P.errors);
    const bar = (pitch, roll) =>
      P.run(`readInput = () => { const up = S.pos.y - E.groundAt(S.pos.x, S.pos.z); input.pitch = state === 'launch' ? SW.launchStance.need() : ${pitch};
        input.roll = state === 'launch' ? clamp(-S.lB / 10, -1, 1) : ${roll}; }`);
    const end = async () => {
      P.run('startLaunch()');
      if (await P.wait(25, 'S.rolling')) P.run('var came = Math.atan2(-S.vdir.x, -S.vdir.z)');
      await P.wait(25, "!document.getElementById('result').hidden");
      return P.run(`({ state, kind: S.landKind, cause: crashCause, tier: S.crashTier, injured: !!S.injured, title: $('resTitle').textContent, sub: $('resSub').textContent,
        far: $('resGates').textContent, points: !$('resParts').hidden || !$('resBest').parentElement.hidden })`);
    };
    const again = async what => {
      // Dusty says how it went on a card over the results (src/ui/talk.js): Space presses through it
      for (let i = 0; i < 6 && P.run('SW.careerUi.open()'); i++) {
        P.run(`dispatchEvent({ type: 'keydown', code: 'Space', key: ' ', repeat: false, preventDefault() {}, stopPropagation() {} })`);
        await P.wait(0.1);
      }
      P.run(
        `for (const type of ['keydown', 'keyup']) dispatchEvent({ type, code: 'Space', key: ' ', repeat: false, preventDefault() {}, stopPropagation() {} })`
      );
      check(
        `${what}: Space, and you stand on the hill again`,
        await P.wait(3, "state === 'ready' && document.getElementById('result').hidden"),
        P.run('state')
      );
    };
    bar('0', '0');
    const rolled = await end();
    check(
      'rolled in: the result has a sentence, the distance and no points',
      rolled.title === 'Rolled in' && /^3\d\d ft$/.test(rolled.far) && !rolled.points,
      rolled
    );
    await again('after a roll');
    // (the Alpha hardly banks far enough for its tips to reach the grass)
    P.run("applyGlider('falcon'); beginCountdown()");
    await P.wait(3, "state === 'ready'");
    for (const side of [1, -1]) {
      bar('0', `(up < 6 && S.airT > 3 ? ${side} : 0)`);
      const loop = await end();
      check(
        `a wingtip in the grass (${side > 0 ? 'right' : 'left'}): a ground loop, no crash`,
        loop.state === 'landed' && loop.kind === 'loop' && loop.title === 'Ground loop',
        loop
      );
      const nose = P.run('Math.sin(Math.atan2(-S.vdir.x, -S.vdir.z) - came)');
      check('...and it has swung round toward that tip', nose * side < -0.8, nose);
      await again('after a ground loop');
    }
    bar('0', '0');
    P.run('startLaunch()');
    await P.wait(5, "state === 'flying' && S.airT > 1");
    P.run('measureProx = (was => () => { was(); crashCause = "tree"; measureProx = was; return -1; })(measureProx)');
    const tree = await (async () => (
      await P.wait(25, "!document.getElementById('result').hidden"),
      P.run(
        `({ state, tier: S.crashTier, broke: CRASH.damage, hurt: youInjured(), title: $('resTitle').textContent, said: $('ccBody').textContent })`
      )
    ))();
    check(
      'a tree: one bent downtube, nobody hurt',
      tree.state === 'crashed' && tree.tier === 1 && /downtube/.test(tree.broke) && !tree.hurt && /trees/.test(tree.said),
      tree
    );
    await again('after a tree');
    P.run('startLaunch(); S.lB = 20; blowLaunch("launch-wing")');
    check('a wing lifted on the run: no crash, no result', P.run('state') === 'crashed' && !P.shows('#result'));
    check('...and you stand at the start again', (await P.wait(3, "state === 'ready'")) && !P.shows('#result'), P.run('state'));
    check('no errors', !P.errors.length, P.errors);
  },

  async menu() {
    const { open } = require('./page.cjs');
    const P = open({ saved: { world: 'lookout', mode: 'free', flights: 3, windLevel: 1, glider: 'rx' } });
    const list = () => P.run(`[...document.querySelectorAll('#gliders [data-glider]')].map(b => b.dataset.glider).join()`),
      now = () => P.run('GL.key'),
      saved = () => P.run("store.get('glider')");
    check('at Lookout: the three gliders, without the Alpha', list() === 'falcon,sport,rx' && now() === 'rx', [list(), now()]);
    P.run("switchWorld('hills')");
    check(
      'at the hills: the Alpha is picked, the Falcon offered',
      list().split(',').sort().join() === 'alpha,falcon' && now() === 'alpha',
      [list(), now()]
    );
    P.run("applyGlider('falcon'); switchWorld('lookout')");
    check('back at Lookout: your own glider', now() === 'rx' && saved() === 'rx', [now(), saved()]);
    P.run("switchWorld('hills')");
    check('at the hills again: what you flew there', now() === 'falcon', now());
    P.run("applyGlider('alpha'); switchWorld('hensons')");
    check('Henson’s Gap: your own glider', now() === 'rx' && saved() === 'rx', [now(), saved()]);
    P.run("switchWorld('hills'); switchWorld('lookout'); pickMode('xs2')");
    check('a sport class task never has the Alpha', now() === 'sport' && !list().includes('alpha'), [now(), list()]);
    check('no errors', !P.errors.length, P.errors);
  },
  // The page opens at the hills
  async saved() {
    const { open } = require('./page.cjs');
    const P = open({ saved: { world: 'hills', mode: 'free', flights: 3, windLevel: 1, glider: 'rx', gliderHills: 'alpha' } });
    check('opened at the hills with an Alpha saved there', P.run('GL.key') === 'alpha', P.run('GL.key'));
    P.run("switchWorld('lookout')");
    check('...and the Litespeed at Lookout', P.run('GL.key') === 'rx' && P.run("store.get('glider')") === 'rx', P.run('GL.key'));
    check('no errors', !P.errors.length, P.errors);
  },
  off() {
    global.SW_FEATURES = { trainingHills: false };
    const H = require('./harness.cjs')();
    check('the game loads', !H.errors.length, H.errors);
    check('without the training hills there is no Alpha', H.run('GLIDERS.alpha === undefined'));
    check('...and picking it gives the Sport 3', H.run(`applyGlider('alpha'); GL.key`) === 'sport', H.run('GL.key'));
  }
};

const part = process.argv[2];
if (part)
  Promise.resolve(PARTS[part]()).then(() => {
    console.log(failed ? `${part}: ${failed} FAILED` : `${part}: OK`);
    process.exit(failed ? 1 : 0);
  });
else
  for (const p of Object.keys(PARTS))
    spawn(process.execPath, [__filename, p], { stdio: 'inherit' }).on('exit', code => {
      if (code) process.exitCode = 1;
    });
