// The flight display writes only what changed: every write makes the browser work out the page's layout again, 60 times a second.
// Usage: npm install, then: node tests/hud-writes.cjs
'use strict';
const P = require('./page.cjs').open({ saved: { world: 'lookout' } });
const IDS = 'score timeL spd agl alt gateC comboLab comboPts vVal wLab wVal gsVal ldNow ldReq ldTo'.split(' ');
let bad = 0;
function check(what, ok, got) {
  if (!ok) bad++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${what}: ${got}`);
}
(async () => {
  P.run(`var built = false; worldKey = 'lookout'; ensureWorld(() => (built = true)); 0`);
  for (let i = 0; i < 60 && !P.run('built'); i++) await P.wait(1);
  for (const mode of ['free', 't1', 'trick']) {
    P.run(`mode = '${mode}'; freshRun(); startAirborne('l2000'); SW.tow.on = false; state = 'flying'; updateHUD(1 / 60); 0`);
    const count = { all: 0, same: 0, twice: 0 };
    let inFrame = new Set();
    for (const id of IDS) {
      const node = P.run(`$('${id}')`),
        proto = Object.getPrototypeOf(node),
        { get, set } = Object.getOwnPropertyDescriptor(proto, 'textContent');
      Object.defineProperty(node, 'textContent', {
        configurable: true,
        get,
        set(words) {
          count.all++;
          if (get.call(this) === String(words)) count.same++;
          if (inFrame.has(id)) count.twice++;
          inFrame.add(id);
          set.call(this, words);
        }
      });
    }
    for (let i = 0; i < 300; i++) {
      inFrame = new Set();
      P.run('elapsed += 1 / 60; wind.t += 1 / 60; step(1 / 60); updateHUD(1 / 60); 0');
    }
    for (const id of IDS) delete P.run(`$('${id}')`).textContent;
    check(`${mode}: writes that change nothing, in 300 frames`, count.same === 0, count.same);
    check(`${mode}: texts written twice in one frame`, count.twice === 0, count.twice);
    check(`${mode}: texts written at all`, count.all > 30, count.all);
    const [shown, speed] = P.run(`[$('spd').textContent, String(spdF(S.v))]`);
    check(`${mode}: the speed on the screen is the glider's`, shown === speed, `${shown}, ${speed}`);
  }
  console.log(bad ? `${bad} failed` : 'all passed');
  process.exit(bad ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
