/* The storage boxes at the set-up area (src/ui/glider-boxes.js): a click on each box takes its glider out and sets it up in front of it, all three at
   once; which one you fly; putting them away; what is kept with the day; walking round them; competitions; and career mode, with one glider, with three
   and with more than there are boxes.
   Run: node tests/glider-boxes.cjs            every part, each in its own process
        node tests/glider-boxes.cjs clicks
   Uses: page.cjs, three (npm install). What it can't show: how it looks (tests/playtest/boxes.cjs takes the pictures). */
'use strict';
const { spawn } = require('child_process');
let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}
const open = (saved = {}) =>
  require('./page.cjs').open({
    saved: { flights: 3, world: 'lookout', mode: 'free', glider: 'falcon', dayWeather: 'steady', windLevel: 1, ...saved }
  });

const act = P => ({
  async day(kind) {
    const way = kind === 'Wingman Weekend' ? ['#btnComp', '#btnWingman'] : ['CUSTOM FLIGHT', 'Tennessee', 'Lookout', kind];
    for (const button of [...way, '#btnFly']) await P.click(button);
    await P.wait(60, "state === 'setup'");
    P.run('SW.careerUi.close()'); // (the weather report)
    await P.wait(0.5);
  },
  // Stand `ahead` m in front of the door of box i, looking at it
  async standAt(i, ahead = 7) {
    P.run(`(() => {
      const b = E.world.setup.boxes[${i}], a = setupWalk.at, far = b.half[1] + ${ahead};
      a.x = b.x - Math.sin(b.yaw) * far;
      a.z = b.z - Math.cos(b.yaw) * far;
      a.heading = Math.PI - b.yaw;
      camLook.yaw = camLook.pit = camLook.yawS = camLook.pitS = 0;
    })()`);
    await P.wait(0.2);
  },
  // Click a place: `to` is code for a V3
  click: to =>
    P.run(`(() => {
      const v = (${to}).project(camera);
      gliderBoxes.tap(((v.x + 1) / 2) * window.innerWidth, ((1 - v.y) / 2) * window.innerHeight);
    })()`),
  async clickBox(i) {
    const b = `E.world.setup.boxes[${i}]`;
    this.click(
      `new V3(${b}.x - Math.sin(${b}.yaw) * ${b}.half[1], E.gridH(${b}.x, ${b}.z) + 2.2, ${b}.z - Math.cos(${b}.yaw) * ${b}.half[1])`
    );
    await P.wait(2.5);
    await this.skip();
  },
  // On DEV a glider comes out in its bag: SKIP SET-UP stands it there (the bags themselves: tests/setup-stages.cjs)
  async skip() {
    P.run(`$('btnStageSkip').click()`);
    await P.wait(0.3);
  },
  key: code => P.run(`window.dispatchEvent({ type: 'keydown', code: '${code}', key: '', preventDefault() {}, stopPropagation() {} })`),
  flown: () => P.run('SW.career.on() ? SW.career.look().fly : GL.key'),
  setUp: () => P.run('SW.fullDay.setUp()').join(),
  // Which copies stand there, by box
  copies: () => P.run('SW.parked.list.map(g => (g.mesh.visible ? g.mesh.userData.glider : "-"))').join(),
  // How far your own glider is from where box i sets one up, and from its place by the ramp, m
  yours: i =>
    P.run(
      `(() => { const s = ${i} < 0 ? E.world.setup.glider : E.world.setup.boxes[${i}].glider; return Math.hypot(S.pos.x - s.x, S.pos.z - s.z); })()`
    ),
  doors: () =>
    P.run('E.world.setup.boxes.map(b => (Math.abs(b.doors[0].rotation.y - b.doors[0].userData.shut) > 1 ? "open" : "shut"))').join(),
  button: () => P.text('#boxAct')
});

const PARTS = {
  async clicks() {
    const P = open(),
      A = act(P);
    await A.day('Daily flying');
    check(
      'you arrive with your glider by the ramp and all boxes shut',
      A.yours(-1) < 0.01 && A.doors() === 'shut,shut,shut' && A.copies() === '-,-,-'
    );
    check(
      'the Falcon, the Sport 3 and the Litespeed are in the boxes',
      P.run('gliderBoxes.holds().map(h => h.key)').join() === 'falcon,sport,rx'
    );
    await A.clickBox(1);
    check('a box behind the office is out of sight, and a click there does nothing', A.setUp() === '');

    await A.standAt(1);
    check('the button says what is in the box in front of you', /SET UP.*Sport 3.*blue box/s.test(A.button()), A.button());
    await A.clickBox(1);
    check('a click on it sets the Sport 3 up in front of it', A.setUp() === 'sport' && A.yours(1) < 0.01 && A.doors() === 'shut,open,shut', [A.setUp(), A.yours(1), A.doors()]); // prettier-ignore
    check('...and that is the one you fly', A.flown() === 'sport' && P.run('GL.key') === 'sport');
    await A.standAt(0);
    await A.clickBox(0);
    await A.standAt(2);
    await A.clickBox(2);
    check('all three stand there at once', A.setUp() === 'sport,falcon,rx' && A.copies() === 'falcon,sport,-' && A.yours(2) < 0.01, [
      A.setUp(),
      A.copies()
    ]);
    const apart = P.run(`(() => {
      const wing = i => { const g = E.world.setup.boxes[i].glider, half = GLIDERS[gliderBoxes.holds()[i].key].spanM / 2; return [g.x - half, g.x + half]; };
      return [wing(0)[0] - wing(1)[1], wing(1)[0] - wing(2)[1]];
    })()`);
    check(
      '...without touching: over 30 cm between the wing tips',
      apart.every(m => m > 0.3),
      apart
    );
    const clear = P.run(`E.world.setup.boxes.map((b, i) => Math.min(...[-1, 0, 1].map(k => {
      const p = new V3(b.glider.x + (k * GLIDERS[gliderBoxes.holds()[i].key].spanM) / 2, E.gridH(b.glider.x, b.glider.z) + 1.5, b.glider.z);
      return Math.min(E.boxClear(p), E.treeClear(p));
    })))`);
    check(
      '...and clear of the office, the shop and the trees',
      clear.every(m => m > 0.5),
      clear
    );
    // z grows from the edge of the cliff toward the road. The road's near side is 8.5 m before the farthest you can walk
    const lies = P.run(`E.world.setup.boxes.map(b => {
      return [b.z - b.half[1] - E.world.setup.walk.edge(b.x), b.glider.z - (b.z + b.half[1]), E.world.setup.walk.back(b.x) - 8.5 - (b.glider.z + 2.5)];
    })`);
    check(
      'the boxes stand almost on the cliff, their gliders on the road side of them, well off the road',
      lies.every(([toEdge, inFront, toRoad]) => toEdge > 0.8 && toEdge < 2 && inFront > 2 && toRoad > 3),
      lies
    );
    const sizes = P.run('SW.parked.list.map(g => g.mesh.getObjectByName("rig").scale.x * 10.6)');
    check(
      'each has its own size',
      Math.abs(sizes[0] - P.run('GLIDERS.falcon.spanM')) < 0.01 && Math.abs(sizes[1] - P.run('GLIDERS.sport.spanM')) < 0.01,
      sizes
    );

    // Click a glider that stands there: you fly it. Its sail is over your head from in front, at 2 to 4 m
    await A.standAt(0, 9);
    A.click('SW.parked.list[0].mesh.position.clone()');
    await P.wait(0.5);
    check(
      'a click on the Falcon there, and you fly the Falcon',
      A.flown() === 'falcon' && A.copies() === '-,sport,rx' && A.yours(0) < 0.01,
      [A.flown(), A.copies()]
    );
    check('...without moving you', P.run('Math.abs(setupWalk.at.x - E.world.setup.boxes[0].x)') < 1);

    P.run(`(() => { const g = E.world.setup.boxes[0].glider, a = setupWalk.at; a.x = g.x; a.z = g.z + 6; a.heading = 0; })()`); // (in front of it)
    await P.wait(0.3);
    check('...and the button says that it is the one you fly', /BREAK DOWN.*the one you fly/s.test(A.button()), A.button());
    P.run(`(() => { const b = E.world.setup.boxes[0], a = setupWalk.at; a.x = b.x; a.z = b.z - b.half[1] - 1.5; a.heading = Math.PI; })()`); // (behind the box, at the edge)
    await P.wait(0.2);
    const behind = 'new V3(E.world.setup.boxes[0].x, E.gridH(-59, -75) + 1.4, E.world.setup.boxes[0].z - 3)';
    A.click(behind);
    await P.wait(0.5);
    await A.skip(); // (a set-up one is broken down first: SKIP is over it at once)
    A.click(behind);
    await P.wait(2.5);
    check('a click on an empty box puts its glider away', A.setUp() === 'sport,rx' && A.doors() === 'shut,open,open', [
      A.setUp(),
      A.doors()
    ]);
    check('...the one you fly then waits by the ramp', A.flown() === 'falcon' && A.yours(-1) < 0.01 && A.copies() === '-,sport,rx', [
      A.yours(-1),
      A.copies()
    ]);

    // The other ways to press
    await A.standAt(0);
    await P.wait(0.2);
    A.key('KeyG');
    await P.wait(2.5);
    await A.skip();
    check('G does what the button says', A.yours(0) < 0.01 && A.setUp() === 'sport,rx,falcon', A.setUp());
    await A.standAt(0, 9);
    const press = () => P.run('setupArea.pad([true], () => false)');
    press(); // (break down)
    await P.wait(0.5);
    await A.skip();
    P.run('setupArea.pad([], () => false)');
    press(); // (put away)
    await P.wait(2.5);
    check("...and so does the controller's A, instead of going to the ramp", A.setUp() === 'sport,rx' && P.run("state === 'setup'"), A.setUp());

    // What is kept with the day
    const before = A.setUp();
    await A.key('Space');
    await P.wait(2);
    check(
      'on the ramp the others go on standing there',
      P.run("state === 'ready'") && A.copies().includes('sport') && P.run('$("boxAct").hidden'),
      A.copies()
    );
    P.run('setupArea.toSetup()');
    await P.wait(2);
    check('back from the ramp everything stands as it was', A.setUp() === before, [before, A.setUp()]);
    P.run('toMenu()');
    await P.wait(1);
    P.run('gliderBoxes.frame(0)'); // (the still menu draws no frames)
    check('away from the day nothing stands there', A.copies() === '-,-,-' && A.doors() === 'shut,shut,shut', A.copies());
    await P.click('#btnFlyLast');
    await P.wait(5, "state === 'setup'");
    check('the same day again: they still stand there', A.setUp() === before && A.copies().includes('sport'), [A.setUp(), A.copies()]);
    P.run('SW.careerUi.close(); SW.fullDay.end(); toMenu()');
    await P.click('#btnFlyLast');
    await P.wait(5, "state === 'setup'");
    await P.wait(0.5);
    check(
      'the next morning they are back in the boxes',
      A.setUp() === '' && A.copies() === '-,-,-' && A.doors() === 'shut,shut,shut',
      A.setUp()
    );
    check('no errors', !P.errors.length, P.errors);
  },

  // You never end up inside a glider, and they stop you
  async walking() {
    const P = open(),
      A = act(P);
    await A.day('Daily flying');
    for (const ahead of [0.8, 2, 3, 4, 5]) {
      await A.standAt(1, ahead);
      P.run('SW.fullDay.keepSetUp([])');
      P.run('gliderBoxes.arrive(); setupArea.refit()');
      const from = P.run('({ x: setupWalk.at.x, z: setupWalk.at.z })');
      await A.clickBox(1);
      const to = P.run('({ x: setupWalk.at.x, z: setupWalk.at.z, free: setupWalk.free(setupWalk.at.x, setupWalk.at.z, setupWalk.at) })');
      check(`set up where you stand, ${ahead} m from the door: you step out of its way`, to.free, [from, to]);
    }
    P.run(`(() => { const g = E.world.setup.boxes[1].glider, a = setupWalk.at; a.x = g.x; a.z = g.z + 6; a.heading = 0; })()`);
    P.run('keys.KeyW = true');
    await P.wait(3);
    P.run('keys.KeyW = false');
    check(
      'it stops you like any glider', // (from the road you come to the end of its keel)
      P.run('setupWalk.at.z - E.world.setup.boxes[1].glider.z') > 1,
      P.run('setupWalk.at.z - E.world.setup.boxes[1].glider.z')
    );
    const reach = P.run(`(() => {
      SW.fullDay.keepSetUp(['falcon', 'sport', 'rx']);
      gliderBoxes.arrive();
      setupArea.park();
      setupWalk.reset();
      const at = setupWalk.at, S = 0.4, x0 = at.x, z0 = at.z, seen = new Set(['0,0']), todo = [[0, 0]];
      while (todo.length && seen.size < 60000) {
        const [i, j] = todo.pop();
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const key = (i + a) + ',' + (j + b);
          if (!seen.has(key) && setupWalk.free(x0 + (i + a) * S, z0 + (j + b) * S, { x: x0 + i * S, z: z0 + j * S })) {
            seen.add(key);
            todo.push([i + a, j + b]);
          }
        }
      }
      return E.world.setup.boxes.map(({ x, glider: g, z, half }) => [[x, g.z + 5], [x + 2.1, z], [x, z - half[1] - 0.6]].map(([px, pz]) =>
        seen.has(Math.round((px - x0) / S) + ',' + Math.round((pz - z0) / S))));
    })()`);
    check('with all three out you can still walk in front of them, between the boxes and behind them', reach.flat().every(Boolean), reach);
    check('no errors', !P.errors.length, P.errors);
  },

  // The Wingman Weekend is flown on the glider of its first flight
  async weekend() {
    const P = open(),
      A = act(P);
    await A.day('Wingman Weekend');
    await A.standAt(1);
    await A.clickBox(1);
    check('before its first flight you can still change to the Sport 3', A.flown() === 'sport');
    P.run(
      `SW.fullDay.recordFlight({ pts: 1, air: 60, how: 'LANDED', safe: true, tier: 0, won: { pts: 1, fly: 1, land: 0, what: '', where: '' } })`
    );
    await A.standAt(0);
    await A.clickBox(0);
    check('after it the Falcon can be set up, but you go on flying the Sport 3', A.setUp() === 'sport,falcon' && A.flown() === 'sport', [
      A.setUp(),
      A.flown()
    ]);
    P.run(`(() => { const g = E.world.setup.boxes[0].glider, a = setupWalk.at; a.x = g.x; a.z = g.z + 6; a.heading = 0; })()`); // (in front of it)
    await P.wait(0.3);
    check('...and it says so', /not flown in this competition/.test(A.button()), A.button());
    check('no errors', !P.errors.length, P.errors);
  },

  async career() {
    const P = open(),
      A = act(P),
      save = () => JSON.parse(P.run(`store.get('career')`)),
      holds = () => P.run('gliderBoxes.holds().map(h => h && h.id)').join(),
      read = async () => {
        await P.wait(1);
        for (let i = 0; i < 30 && P.run('SW.careerUi.open()'); i++) {
          P.run(`$('ccBtns').lastElementChild.click()`);
          await P.wait(1);
        }
        await P.wait(1);
      },
      jump = async key => {
        P.run(`SW.careerUi.page('dev')`);
        P.run(`document.querySelector('[data-act="jump:${key}"]').click()`);
        await read();
      };
    await P.click('#btnCareer');
    await read();
    await jump('six'); // (daily flying)
    check('past the school you have the free used Falcon, and the school’s beside it', holds() === 'usedFalcon,school,', holds());
    // The rest is of a pilot who sold it and flies the school's again
    P.run(
      `{ const s = SW.career.progress(); delete s.wings.usedFalcon; s.fly = 'school'; s.boxes = []; store.set('career', JSON.stringify(s)); SW.careerUi.refit(); gliderBoxes.arrive(); }`
    );
    await P.wait(1);
    check('without it the school’s Falcon is in the first box, and two empty ones', holds() === 'school,,', holds());
    await A.standAt(1);
    await A.clickBox(1);
    check('an empty box stays shut', A.setUp() === '' && A.doors() === 'shut,shut,shut' && /EMPTY/.test(A.button()), A.button());
    await A.standAt(0);
    await A.clickBox(0);
    check('the school’s comes out', A.setUp() === 'school' && A.yours(0) < 0.01, A.setUp());

    P.run(`SW.career.dev.add('money', 9000); SW.career.dev.add('flights', 75); SW.career.dev.add('airtime', 15)`);
    const at = P.run('setupWalk.at.x');
    P.run(`SW.careerUi.page('shop')`);
    // (a new glider opens the workshop: leave it, and come back to the shop)
    const buyNew = id => {
      P.run(`document.querySelector('[data-act="buy:${id}"]').click(); SW.workshop.close(); SW.careerUi.page('shop')`);
    };
    for (const id of ['falcon', 'sport']) buyNew(id);
    check('two bought: a box each, and the school’s in the third', holds() === 'falcon,sport,school', holds());
    check(
      'the shop says which box',
      /In the blue box/.test(P.text('#ccBody')) && /YOUR GLIDERS: 2 OF 3/.test(P.text('#ccBody')),
      P.text('#ccBody')
    );
    check('buying leaves you where you stand', Math.abs(P.run('setupWalk.at.x') - at) < 6, [at, P.run('setupWalk.at.x')]);
    buyNew('rx');
    check('the third takes the last box', holds() === 'falcon,sport,rx', holds());
    check('a fourth is not for sale', !P.run(`SW.career.buy('usedRx')`) && /boxes are full/.test(P.text('#ccBody')));
    P.run('SW.careerUi.close()');
    await read(); // (Dusty may have the ridge to tell you about)
    for (const i of [0, 1, 2]) {
      await A.standAt(i);
      await A.clickBox(i);
    }
    check('your three gliders stand there at once', A.copies() === 'falcon,sport,-' && A.yours(2) < 0.01 && save().fly === 'rx', [
      A.copies(),
      save().fly
    ]);
    check('...the new Falcon with the monarch on it', P.run('SW.parked.list[0].mesh.userData.scheme.name') === 'Monarch');
    P.run(`SW.careerUi.page('shop')`);
    const sell = () => P.run(`document.querySelector('[data-act="sell:sport"]').click()`);
    sell();
    sell();
    P.run('SW.careerUi.close()');
    await P.wait(1);
    check(
      'sold: it is gone from its place, and the others keep their boxes',
      holds() === 'falcon,school,rx' && A.copies() === 'falcon,-,-',
      [holds(), A.copies()]
    );

    // A save from before there was a limit
    P.run(
      `{ const s = SW.career.progress(); for (const k of ['usedFalcon', 'usedSport', 'sport', 'usedRx']) s.wings[k] = { h: 60, broken: 0 }; delete s.boxes; store.set('career', JSON.stringify(s)); }`
    );
    P.run(`SW.careerUi.page('shop')`);
    check(
      'an older save with six loses none',
      Object.keys(save().wings).length === 7 && /Kept in the shop/.test(P.text('#ccBody')),
      save().wings
    );
    P.run(`document.querySelector('[data-act="fly:usedSport"]').click()`);
    P.run('SW.careerUi.close()');
    check(
      '...and the one picked in the shop gets a box',
      holds().includes('usedSport') && save().fly === 'usedSport' && Object.keys(save().wings).length === 7,
      holds()
    );

    // Broken: it can stand there, and you hear why you can't fly it
    const f = P.run(
      `(() => { const s = SW.career.progress(), k = s.boxes[0]; s.wings[k].broken = 1; store.set('career', JSON.stringify(s)); return k; })()`
    );
    P.run('SW.fullDay.keepSetUp([]); gliderBoxes.arrive(); setupArea.refit()');
    await A.standAt(0);
    await A.clickBox(0);
    check('a broken one can be set up, and the line there says to fix it', save().fly === f && /Broken/.test(P.text('#careerNow')), [
      f,
      save().fly,
      P.text('#careerNow')
    ]);
    check('no errors', !P.errors.length, P.errors);
  }
};

const [part] = process.argv.slice(2);
if (part)
  PARTS[part]().then(
    () => process.exit(failed ? 1 : 0),
    e => (console.log(e), process.exit(1))
  );
else {
  let left = 0,
    bad = 0;
  for (const name of Object.keys(PARTS)) {
    left++;
    let out = '';
    const run = spawn(process.execPath, [__filename, name]);
    for (const stream of [run.stdout, run.stderr]) stream.on('data', d => (out += d));
    run.on('close', code => {
      console.log(`\n--- ${name}\n${out.trim()}`);
      if (code) bad++;
      if (!--left) {
        console.log(bad ? `\n${bad} part(s) FAILED` : '\nall passed');
        process.exit(bad ? 1 : 0);
      }
    });
  }
}
