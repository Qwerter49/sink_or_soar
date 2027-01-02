/* The other pilots at the set-up area (src/ui/setup-pilots.js): who stands there, that they can be walked round and talked to, what they say, and that
   career mode's are pilots of the day's crew who are on top.
   Run: node tests/setup-pilots.cjs            both parts, each in its own process
        node tests/setup-pilots.cjs daily      one of them
   Uses: page.cjs, three (npm install). What it can't show: how they look. */
'use strict';
const { open } = require('./page.cjs');

let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}

function page() {
  const P = open({
    saved: {
      flights: 3,
      world: 'lookout',
      mode: 'free',
      glider: 'falcon',
      dayWeather: 'steady',
      windLevel: 2,
      dayKind: 'full',
      setupPilots: '3'
    }
  });
  const j = code => JSON.parse(P.run(`JSON.stringify(${code})`));
  const read = async () => {
    await P.wait(1);
    for (let i = 0; i < 30 && P.run('SW.careerUi.open()'); i++) {
      P.run(`$('ccBtns').lastElementChild.click()`);
      await P.wait(1);
    }
  };
  // The two things a pilot says in the bubble over their head: what is on their mind, then the day
  const words = () => P.run(`$('pilotBubble').children[1].textContent`);
  const listen = async name => {
    P.run(`SW.setupPilots.talk('${name}')`);
    const said = [];
    for (let i = 0; i < 2; i++) {
      await P.wait(1);
      said.push(words());
      P.run(`$('pilotBubble').click()`);
    }
    console.log(said.map(s => `       "${s}"`).join('\n'));
    check(
      'something of their own, then the day and their plan',
      said.every(s => s.length > 10 && !/undefined|NaN|null|[{}]/.test(s)),
      said
    );
    check('the bubble closes after the second, and no card came up', P.run(`$('pilotBubble').hidden && !SW.careerUi.open()`));
  };
  return { P, j, read, words, listen, spots: () => j('SW.setupPilots.spots()') };
}

const PARTS = {
  async daily() {
    const { P, j, read, words, listen, spots } = page();
    for (const button of ['CUSTOM FLIGHT', 'Tennessee', 'Lookout', 'Daily flying']) await P.click(button);
    await P.click('#btnFly');
    await P.wait(60, "state === 'setup'");
    await read();
    P.run(`SW.day.start(9)`);
    await P.wait(2);
    check('three of them stand on the grass', spots().length === 3, spots());
    const free = spots().map(s => j(`[0, 1.2].map(by => setupWalk.free(${s.x} + by, ${s.z}, { x: ${s.x} + 3, z: ${s.z} }))`));
    check(
      'you cannot walk through one, but right up to them',
      free.every(([on, beside]) => !on && beside),
      free
    );
    await listen(spots()[0].name);
    // A tap on the picture goes on with the talk, and walking off ends it
    const { name, x, z } = spots()[0],
      hidden = () => P.run(`$('pilotBubble').hidden`),
      stand = far => P.run(`Object.assign(setupWalk.at, { x: ${x + far}, z: ${z} })`);
    stand(2);
    P.run(`SW.setupPilots.talk('${name}')`);
    const first = words();
    P.run(`gliderBoxes.tap(5, 5)`); // (the sky, in a corner)
    check('a tap off the bubble goes on', !hidden() && words() !== first, [first, words()]);
    P.run(`gliderBoxes.tap(5, 5)`);
    check('...and after the last line closes it', hidden());
    P.run(`SW.setupPilots.talk('${name}')`);
    stand(4);
    await P.wait(1);
    check('two steps away they are still talking', !hidden());
    stand(6);
    await P.wait(1);
    check('walking off closes it', hidden());
    P.run(`SW.day.start(19.5)`);
    await P.wait(2);
    check(
      'by the evening those who meant to fly have left',
      spots().length === 0 || j('SW.setupPilots.present()').every(p => p.ready === null),
      spots()
    );

    // Everybody has words for every kind of day, and what is said is true of the day
    const lacks = j(`(() => {
      const KINDS = { wind: 'tow back blown calm cross punchy good', sky: 'grey grown glass both thermal ridge early none', plan: 'tow week done watch now later again' },
        W = SW.setupPilotWords, all = Object.keys(W), out = [], said = {};
      for (const n of all) {
        const w = W[n];
        for (const k in KINDS) for (const kind of KINDS[k].split(' ')) if (!w[k][kind]) out.push(n + ' ' + k + ' ' + kind);
        if (!w.hello || !w.flown.includes('{mins}') || w.chat.length < 5 || w.rig.length < 2) out.push(n);
        for (const l of [w.hello, ...w.chat, ...w.rig, ...Object.values(w.sky)]) (said[l] = (said[l] || 0) + 1) > 1 && out.push('twice: ' + l);
        for (const k of ['back', 'blown', 'cross', 'punchy', 'good']) if (!w.wind[k].includes('{wind}')) out.push(n + ' no wind in ' + k);
        for (const k of ['both', 'thermal']) if (!w.sky[k].includes('{where}')) out.push(n + ' no place in ' + k);
        for (const k of ['later', 'again']) if (!w.plan[k].includes('{time}')) out.push(n + ' no time in ' + k);
      }
      return all.length === 10 ? out : ['not ten'];
    })()`);
    check('all ten have words of their own for every kind of wind, lift and plan', !lacks.length, lacks);
    P.run(`SW.day.start(9)`);
    await P.wait(2);
    const page2 = async (air, sky) => {
      P.run(`SW.dayWind.atLaunch = o => Object.assign(o || {}, ${JSON.stringify(air)}); Object.assign(SW.day.now, ${JSON.stringify(sky)})`);
      const { name } = spots()[0];
      P.run(`SW.setupPilots.talk('${name}')`);
      P.run(`SW.setupPilots.talk('${name}')`); // (a second press: the day)
      await P.wait(1);
      const text = words();
      P.run(`$('pilotBubble').click()`);
      return { text, words: j(`SW.setupPilotWords['${name}']`) };
    };
    const has = ({ text }, line) => line.split(/\{\w+\}/).every(bit => text.includes(bit.trim()));
    let said = await page2({ speed: 5, from: 0 }, { grey: 0.9, gusts: 0.2 });
    check('under a shut sky: a good wind and no lift', has(said, said.words.wind.good) && has(said, said.words.sky.grey), said.text);
    said = await page2({ speed: 5, from: 170 }, { grey: 0, glass: 0, grown: 0 });
    check(
      'wind from behind: they say so, and send nobody to a climb',
      has(said, said.words.wind.back) && !Object.values(said.words.sky).some(l => has(said, l)),
      said.text
    );
    check('no errors', !P.errors.length, P.errors);
  },
  async career() {
    const { P, j, read, listen, spots } = page();
    await P.click('#btnCareer');
    await read();
    P.run(`SW.careerUi.page('dev')`);
    P.run(`document.querySelector('[data-act="jump:free"]').click()`);
    await read();
    await P.wait(60, "state === 'setup'");
    await read();
    P.run(`SW.day.start(9)`);
    await P.wait(2);
    const plans = j('SW.dayRivals.plans()'),
      there = spots().map(s => s.name);
    check('they are pilots of the day who are on top', there.length > 0 && there.every(n => plans.some(p => p.name === n && p.here)), {
      there,
      plans
    });
    if (there.length) await listen(there[0]);
    P.run(`SW.day.start(14.5)`);
    await P.wait(5);
    const later = j('SW.dayRivals.plans()');
    check(
      'one who is flying is not on the grass',
      spots().every(s => later.some(p => p.name === s.name && p.here)),
      { there: spots(), later }
    );
    check('no errors', !P.errors.length, P.errors);
  }
};

(async () => {
  const part = process.argv[2];
  if (part) {
    await PARTS[part]();
    process.exit(failed ? 1 : 0);
  }
  const { spawnSync } = require('child_process');
  let bad = 0;
  for (const name of Object.keys(PARTS)) bad |= spawnSync(process.execPath, [__filename, name], { stdio: 'inherit' }).status;
  process.exit(bad ? 1 : 0);
})();
