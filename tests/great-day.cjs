/* The scene of a great flying day (src/scenes/great-day.js): Dusty sees you, turns to you and says hello, and waits until you close his card; the stunt pilot skims the ramp without touching it and keeps clear of trees and of the other pilots,
   loops once and flies straight out into the valley; the three in the lift hang 50 to 100 ft over the launch,
   two of them crabbing along the ridge; the wind is heard only as he swoops by; the camera moves little until it flies out after him, keeps him in the picture and never touches a tree; the name and the last card come; the
   night leads on, and leaving puts everything back as it was; and a new career opens with it, once.
   Run: node tests/great-day.cjs
   Uses: page.cjs, three (npm install). What it can't show: how it looks (tests/playtest/great-day.cjs takes the pictures). */
'use strict';
let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok ? '' : ` (got ${JSON.stringify(got)})`}`);
}

async function main() {
  const P = require('./page.cjs').open({
    saved: { flights: 3, world: 'hensons', mode: 'comp', glider: 'falcon', windLevel: 3 },
    van: true
  });
  const wind = P.run('wind.level');
  P.run("$('btnGreatDay').click()");
  await P.wait(60, "state === 'show'");
  await P.wait(0.5);
  check('the button on the DEV screen opens it at Lookout', P.run("state === 'show' && E.world.key === 'lookout'"), P.run('state'));
  check(
    'nothing but its own page is on the screen',
    P.run("$('hud').hidden && $('setup').hidden && $('menu').hidden && $('devScreen').hidden && !$('show').hidden")
  );
  check(
    'three pilots fly, the stunt pilot is not there yet, two gliders stand there, and yours is away',
    P.run(
      'SW.rivals.list.filter(r => r.mesh.visible).length === 3 && SW.parked.list.filter(g => g.mesh.visible).length === 2 && !glider.visible'
    )
  );

  // Dusty
  const card = "!$('showTalk').hidden";
  check('Dusty has no card up before he has seen you', !P.run(card));
  await P.wait(4);
  check('then he says hello, and the scene waits for you', P.run(`${card} && SW.greatDay.now === 0`));
  await P.wait(4);
  check('for as long as you like', P.run(`${card} && SW.greatDay.now === 0 && $('showRest').textContent === ''`), P.run('SW.greatDay.now'));
  P.run("$('btnShowLook').click()");
  await P.wait(1);
  check('LOOK UP starts it', P.run(`!(${card}) && SW.greatDay.now > 0.5`), P.run('SW.greatDay.now'));

  // The flights, from the script itself
  const F = P.run(`(() => {
    const F = SW.showFlights, stunt = F.stunt(), at = SW.greatDay.lip, a = F.pose(), b = F.pose(), v = new V3(), up = new V3(), q = new THREE.Quaternion(),
      out = { deck: 9, trees: 99, apart: 99, right: 0, left: 0, jump: 0, over: 0, inLift: [] };
    for (let t = stunt.from; t < 60; t += 1 / 30) {
      stunt.at(t, a);
      v.set(at.x + a.p[0], at.y + a.p[1], at.z + a.p[2]);
      if (t > -0.3 && t < 0.4) out.deck = Math.min(out.deck, v.y - E.groundAt(v.x, v.z));
      else out.trees = Math.min(out.trees, E.treeClear(v), E.boxClear(v));
      for (const p of F.parked) for (let wait = 0; wait < 5; wait++) {
        p.at(t - stunt.from + wait * 17, b); // (they fly on while you read Dusty's card)
        out.apart = Math.min(out.apart, Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]));
      }
      q.set(...a.q).normalize();
      up.set(0, 1, 0).applyQuaternion(q);
      const right = new V3(1, 0, 0).applyQuaternion(q), bank = Math.atan2(-right.y, up.y) * 180 / Math.PI;
      if (t > 3 && t < 8 && up.y < -0.95) out.over++;
      if (t > 9) { out.right = Math.max(out.right, bank); out.left = Math.min(out.left, bank); }
      stunt.at(t + 1 / 30, b);
      out.jump = Math.max(out.jump, q.angleTo(new THREE.Quaternion(...b.q).normalize()) * 30 * 180 / Math.PI);
    }
    for (const p of F.parked) {
      const one = { low: 999, high: 0, mph: 0, bank: 0 };
      for (let t = 0; t < 400; t += 0.25) {
        p.at(t, a);
        p.at(t + 0.1, b);
        const ft = (at.y + a.p[1] - E.groundAt(at.x - 22, at.z + 12)) / 0.3048;
        one.low = Math.min(one.low, ft);
        one.high = Math.max(one.high, ft);
        one.mph = Math.max(one.mph, Math.hypot(b.p[0] - a.p[0], b.p[2] - a.p[2]) / 0.1 / 0.44704);
      }
      out.inLift.push(one);
    }
    return out;
  })()`);
  check(
    'the stunt pilot passes the ramp 2.3 to 2.8 m over it by the hang point (the body is 2.1 m lower)',
    F.deck > 2.3 && F.deck < 2.8,
    F.deck
  );
  check('the rest of the way he is over 5 m from trees, buildings and the rock', F.trees > 5, F.trees);
  check('he stays over 18 m from the others, however long you read', F.apart > 18, F.apart);
  check('he goes over the top in the loop', F.over > 3, F.over);
  check('after the loop he flies straight out, the wings never banked over 50 degrees', F.right < 50 && F.left > -50, [F.right, F.left]);
  check('nothing jerks: he never turns over 200 degrees a second', F.jump < 200, F.jump);
  check(
    'the three in the lift stay 50 to 100 ft over the launch',
    F.inLift.every(o => o.low >= 50 && o.high <= 100),
    F.inLift
  );
  const crabs = F.inLift.filter(o => o.mph > 7 && o.mph < 12).length;
  check(
    'two of them crab along the ridge at 7 to 12 mph, the third is all but parked',
    crabs === 2 && F.inLift.some(o => o.mph < 4),
    F.inLift
  );

  // Your eyes at every moment, on a wide screen and on a phone held upright
  for (const [name, aspect] of [
    ['wide', 16 / 9],
    ['upright', 0.45]
  ]) {
    const W = P.run(`(() => {
      const G = SW.greatDay, out = { bad: 0, near: 99, clear: 99, lost: [], steps: 0, far: 0, spin: 0 }, him = new V3(), way = new V3(), was = new V3(), last = new V3();
      camera.aspect = ${aspect};
      camera.updateProjectionMatrix();
      const from = SW.showFlights.stunt().from;
      for (let s = 0; s < 140; s += 0.1) {
        G.now = s;
        G.frame(s * 1000, 0);
        camera.updateMatrixWorld(true);
        const p = camera.position, t = s + from;
        if (![...p.toArray(), ...camera.quaternion.toArray(), camera.fov].every(Number.isFinite)) out.bad++;
        for (const g of SW.parked.list.slice(0, 2)) out.near = Math.min(out.near, Math.hypot(p.x - g.mesh.position.x, p.z - g.mesh.position.z));
        out.clear = Math.min(out.clear, E.treeClear(p), p.y - E.groundAt(p.x, p.z));
        him.copy(G.fliers[0].mesh.position).project(camera);
        if (t > -5 && (Math.abs(him.x) > 0.9 || Math.abs(him.y) > 0.9 || him.z > 1)) out.lost.push(+t.toFixed(1));
        camera.getWorldDirection(way);
        if (s) {
          if (t < G.CHASE.from) out.steps += p.distanceTo(last);
          out.spin = Math.max(out.spin, way.angleTo(was) * 10 * 180 / Math.PI);
        }
        last.copy(p);
        was.copy(way);
      }
      out.end = [him.x, him.y, camera.fov, G.fliers[0].mesh.position.distanceTo(camera.position)];
      return out;
    })()`);
    check(`${name}: the camera is somewhere at every moment`, !W.bad, W.bad);
    check(`${name}: the stunt pilot never leaves the picture from the dive on`, !W.lost.length, W.lost);
    check(`${name}: you take only a few steps (under 10 m) until the camera flies out after him`, W.steps < 10, W.steps);
    check(`${name}: the view never whips round (under 80 degrees a second)`, W.spin < 80, W.spin);
    check(`${name}: it goes past the gliders and clear of the ground and the trees`, W.near > 2.5 && W.clear > 1.4, W);
    check(`${name}: at the end he hangs under the name, in the middle`, Math.abs(W.end[0]) < 0.1 && W.end[1] < 0.1 && W.end[3] < 30, W.end);
  }
  // What you hear of the wind: his swoop, and nothing before or after it
  const heard = P.run(`(() => {
    const G = SW.greatDay, from = SW.showFlights.stunt().from, out = { before: 0, swoop: 0, after: 0 };
    for (let s = 0; s < 60; s += 0.1) {
      G.now = s;
      G.frame(s * 1000, 0);
      const t = s + from, part = t < -4 ? 'before' : t > 4 ? 'after' : 'swoop';
      out[part] = Math.max(out[part], G.rush());
    }
    return out;
  })()`);
  check('the wind is heard as he swoops by, and not before or after', heard.swoop > 0.8 && !heard.before && !heard.after, heard);

  P.run('SW.greatDay.now = SW.greatDay.WORDS.name - SW.showFlights.stunt().from - 1.5');
  await P.wait(2);
  check('the name of the game comes up', P.run("$('show').classList.contains('named') && $('showCard').hidden"));

  // The dream: you take over after the loop
  const saved = P.run("[store.get('glider'), mode, GL.key]");
  await P.wait(12, "state === 'flying'");
  await P.wait(0.5);
  check(
    'then you fly the Litespeed, with the card of tricks and SKIP, and nothing else of the HUD',
    P.run(
      "state === 'flying' && GL.key === 'rx' && SW.dream.on() && !$('dream').hidden && !$('hud').hidden && $('show').hidden && document.body.classList.contains('dream')"
    ),
    P.run('[state, GL.key]')
  );
  check('high over the ground', P.run('S.agl > 60'), P.run('S.agl'));
  P.run('togglePause(); launchTap(); SW.setSimSpeed(5)');
  check(
    'no pause, no sitting up, no faster time',
    P.run("state === 'flying' && !S.upright && simSpeed === 1"),
    P.run('[state, S.upright, simSpeed]')
  );
  P.run('S.pos.y = E.groundAt(S.pos.x, S.pos.z) + 40');
  const low = P.run('S.pos.y - E.groundAt(S.pos.x, S.pos.z)');
  await P.wait(3);
  check('near the ground the air lifts you', P.run('S.agl') > low + 3, [low, P.run('S.agl')]);
  P.run('score.wos = 1');
  await P.wait(0.3);
  check('a trick is ticked', P.run("$('dreamList').querySelectorAll('.done').length === 1"));
  P.run('score.wos = 2; score.loops = 1');
  await P.wait(8, 'SW.dream.shut() > 0.9');
  check(
    'your eyes close before Dusty comes',
    P.run("state === 'flying' && !$('eyelids').hidden && $('show').hidden"),
    P.run('[state, SW.dream.shut()]')
  );
  await P.wait(8, "state === 'show'");
  await P.wait(2);
  check(
    'with all three done, Dusty pops up and asks whether you are dreaming',
    P.run(
      "state === 'show' && !SW.dream.on() && $('dream').hidden && $('hud').hidden && !$('showCard').hidden && /dreaming/.test($('showWords').textContent)"
    ),
    P.run("[state, $('showWords').textContent]")
  );
  const van =
    '[E.world.setup.van.body.visible, Math.hypot(camera.position.x - E.world.setup.van.x, camera.position.z - E.world.setup.van.z) < 3]';
  check('you wake up in your van, and so does he', P.run(van).join() === 'false,true', P.run(van));
  P.run("$('btnShowAgain').click()");
  await P.wait(0.5);
  check(
    'WATCH IT AGAIN starts with Dusty',
    P.run("$('showCard').hidden && !$('show').classList.contains('named') && SW.greatDay.now === 0")
  );

  P.run('SW.greatDay.close()');
  await P.wait(0.5);
  check('and the van stands there again', P.run('E.world.setup.van.body.visible') === true);
  check('BACK leads to the main menu', P.run("state === 'menu' && $('show').hidden && !$('menu').hidden"));
  check(
    'your glider and flight type are as before the dream',
    JSON.stringify(P.run("[store.get('glider'), mode, GL.key]")) === JSON.stringify(saved) &&
      P.run("!document.body.classList.contains('dream')"),
    [saved, P.run("[store.get('glider'), mode, GL.key]")]
  );
  check(
    'and all is as before: the site, the flight type, the wind, your glider',
    P.run("worldKey === 'hensons' && mode === 'comp' && glider.visible && !SW.day.on") && P.run('wind.level') === wind,
    [P.run('worldKey'), P.run('mode'), P.run('wind.level'), wind]
  );
  check('nobody of the scene is left', P.run('!SW.rivals.list.some(r => r.mesh.visible) && !SW.parked.list.some(g => g.mesh.visible)'));
  check(
    'nor Dusty',
    P.run(
      "!scene.children.some(o => o.visible && o.children.length === 2 && o.children[1].geometry && o.children[1].geometry.type === 'CircleGeometry')"
    )
  );

  // A new career
  P.run("store.set('career', ''); SW.pilot.setName('Sam'); $('btnCareer').click()");
  await P.wait(3);
  check('a new career opens with it', P.run("state === 'show' && $('btnShowBack').textContent === 'SKIP'"), P.run('state'));
  await P.wait(3);
  check('Dusty knows your name', /Sam/.test(P.run("$('showTalk').textContent")), P.run("$('showTalk').textContent"));
  P.run("$('btnShowLook').click(); SW.greatDay.now = SW.greatDay.FLY - SW.showFlights.stunt().from - 1");
  await P.wait(3, "state === 'flying'");
  await P.wait(0.5);
  const money = P.run('JSON.stringify(SW.career.progress())');
  P.run('S.pos.y = E.groundAt(S.pos.x, S.pos.z) - 5'); // (flown into the ground)
  await P.wait(5);
  check('a crash only wakes you', P.run("state === 'show' && !$('showCard').hidden"), P.run('state'));
  check('and nothing of it is saved in the career', P.run('JSON.stringify(SW.career.progress())') === money);
  P.run("$('btnShowSleep').click()");
  await P.wait(3);
  check(
    'after the night Dusty has the first card of the career',
    P.run("SW.careerUi.open() && SW.career.card() === 'welcome' && state === 'menu'"),
    P.run('state')
  );
  check('on black, not over the menu', P.run("!$('show').hidden && $('show').classList.contains('asleep')"));
  for (let i = 0; i < 20 && P.run('SW.careerUi.open()'); i++) {
    P.run("$('ccBtns').lastElementChild.click()");
    await P.wait(1);
  }
  await P.wait(3);
  check(
    'and then the first lesson, at the training hills',
    P.run("worldKey === 'hills' && SW.lessons.on() && $('show').hidden"),
    P.run("[worldKey, state, $('show').hidden]")
  );
  P.run('toMenu(); $("btnCareer").click()');
  await P.wait(3);
  check('it plays once', P.run("state !== 'show'"), P.run('state'));

  // A new career with a rating: SKIP, and straight to the mountain
  P.run("toMenu(); SW.career.restart(); store.set('lessons', '0'); $('btnCareer').click()");
  await P.wait(3);
  P.run("$('btnShowBack').click()");
  await P.wait(1);
  check(
    'SKIP goes on to the card that asks for a rating',
    P.run("state === 'show' && !$('showCard').hidden && $('showTalk').hidden && !$('btnShowRated').hidden && $('btnShowBack').hidden"),
    P.run("[state, $('showCard').hidden, $('btnShowRated').hidden]")
  );
  P.run("$('btnShowRated').click()");
  await P.wait(4);
  check(
    'with a rating, you are at the mountain the next morning, with no briefing first',
    P.run("SW.career.progress().seen.tour === 1 && worldKey === 'lookout'"),
    P.run('[SW.career.card(), worldKey, state]')
  );
  check(
    'and the save is as after all the training: daily flying, day 4, four flights, two on the Falcon, paid',
    P.run(
      "(s => s.step === 4 && s.day === 4 && s.flights === 4 && s.falconFlights === 2 && s.money === 145 && ['straight', 'bar', 'falcon', 'turn360'].every(k => s.done[k]) && SW.lessons.done())(SW.career.progress())"
    ),
    P.run('SW.career.progress()')
  );
  for (let i = 0; i < 20 && P.run('SW.careerUi.open()'); i++) {
    P.run("$('ccBtns').lastElementChild.click()");
    await P.wait(1);
  }
  await P.wait(5);
  check(
    'and then a whole day on the Falcon is next',
    P.run('(f => !!f.daily && f.glider === "falcon")(SW.career.next())'),
    P.run('SW.career.next()')
  );

  // ...or with an H3: which glider, then the mountain on it
  P.run("toMenu(); SW.career.restart(); store.set('lessons', '0'); $('btnCareer').click()");
  await P.wait(3);
  P.run("$('btnShowBack').click()");
  await P.wait(1);
  P.run("$('btnShowH3').click()");
  check(
    'an H3 is asked which glider',
    P.run("!$('btnShowSport').hidden && !$('btnShowGecko').hidden && $('btnShowSleep').hidden && $('btnShowH3').hidden"),
    P.run("$('showCard').textContent")
  );
  P.run("$('btnShowNo').click()");
  check('BACK asks as before', P.run("!$('btnShowH3').hidden && $('btnShowSport').hidden && !$('btnShowSleep').hidden"));
  P.run("$('btnShowH3').click(); $('btnShowGecko').click()");
  await P.wait(4);
  check(
    'and you are at the mountain on your own Gecko',
    P.run("SW.career.progress().fly === 'usedGecko' && SW.career.progress().flights === 25 && worldKey === 'lookout'"),
    P.run('SW.career.progress()')
  );
  console.log(failed ? `${failed} FAILED` : 'All good');
  process.exit(failed ? 1 : 0);
}
main();
