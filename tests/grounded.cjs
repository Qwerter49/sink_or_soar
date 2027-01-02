/* Career mode: what keeps you on the ground, on one card with one button for all you need (modes/career.js needs and getNeeds, ui/career-ui.js billPage).
   Run: node tests/grounded.cjs
   Uses: page.cjs, three (npm install). What it can't show: how it looks. */
'use strict';
let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}

async function main() {
  const P = require('./page.cjs').open({
      saved: { flights: 3, world: 'lookout', mode: 'free', glider: 'falcon', dayWeather: 'steady', windLevel: 1 }
    }),
    j = code => JSON.parse(P.run(`JSON.stringify(${code})`)),
    save = () => JSON.parse(P.run(`store.get('career')`)),
    edit = code => P.run(`{ const s = SW.career.progress(); ${code}; store.set('career', JSON.stringify(s)); }`),
    read = async () => {
      await P.wait(1);
      for (let i = 0; i < 30 && P.run('SW.careerUi.open()'); i++) {
        P.run(`$('ccBtns').lastElementChild.click()`);
        await P.wait(1);
      }
    };
  await P.click('#btnCareer');
  await read();
  P.run(`SW.careerUi.page('dev')`);
  P.run(`document.querySelector('[data-act="jump:free"]').click()`);
  await read();
  await P.wait(60, "state === 'setup'");
  await read();
  // A pilot past the limits with a used Falcon, at `hour` in a light wind up the slope, as `code` says
  const set = (code, hour = 9) => {
      P.run('SW.careerUi.close()');
      edit(`s.money = 500; s.day = 30; s.flights = 80; s.air = 80 * 3600; s.energy = 100; s.plan = null; s.night = false; s.grounded = false; s.kit = {};
        s.wings = { school: { h: 0, broken: 0 }, usedFalcon: { h: 30, broken: 0 } }; s.fly = 'usedFalcon'; s.boxes = ['usedFalcon']; ${code}`);
      P.run(`SW.day.weather = null; wind.dayCross = wind.dayOff = 0; SW.day.start(${hour}); SW.day.blow *= (5 * 0.44704) / SW.dayWind.atLaunch({}).speed; SW.day.start(${hour})`); // prettier-ignore
    },
    ids = () => j('SW.career.needs().items.map(i => i.id)').join(),
    press = () => P.run(`SW.careerUi.close(); SW.vanHome.inside() && SW.vanHome.leave(); SW.careerUi.page('hours')`),
    buttons = () => P.text('#ccBtns'),
    last = () => P.run(`$('ccBtns').lastElementChild.click()`),
    stop = () => P.run('SW.career.stop()');

  set('');
  check('nothing in the way: you may launch', stop() === '', stop());

  set('s.grounded = true');
  press();
  check('grounded: the card says why', /above the ridge without a parachute/.test(P.text('#ccBody')), P.text('#ccBody'));
  check('...and what you need, with one price', ids() === 'pod,chute' && /BUY IT ALL . \$150/.test(buttons()), [ids(), buttons()]);
  last();
  check(
    'one press buys it all',
    save().money === 350 && !!save().kit.pod && !!save().kit.chute && !save().grounded && stop() === '',
    save()
  );
  check('...and the ramp is the next button', /TO THE RAMP/.test(buttons()), buttons());

  set('s.grounded = true; s.wings.usedFalcon.broken = 1; s.wings.usedFalcon.torn = 1', 13);
  check('everything at once: repairs, parachute, midday gear', ids() === 'fix,patch,pod,helmet,chute', ids());
  press();
  check(
    '...the card gives both reasons',
    /is damaged/.test(P.text('#ccBody')) && /so you are grounded/.test(P.text('#ccBody')),
    P.text('#ccBody')
  );
  const total = j('SW.career.needs().total');
  check('all of it is paid, and you may launch', P.run('SW.career.getNeeds()') && save().money === 500 - total && stop() === '', [save().money, total, stop()]); // prettier-ignore

  set('s.kit = { pod: 1, chute: 1 }', 13);
  press();
  check('midday: only what is missing, or waiting', ids() === 'helmet' && /REST UNTIL 5/.test(buttons()), [ids(), buttons()]);
  set('delete s.wings.usedFalcon; s.fly = "school"; s.boxes = []; s.kit = { pod: 1, helmet: 1, chute: 1 }; s.money = 1000', 13);
  check('no glider of your own at midday: the cheapest Falcon', /^ad:/.test(ids()) && P.run('SW.career.getNeeds()') && save().fly === 'usedFalcon' && stop() === '', [ids(), stop()]); // prettier-ignore

  set('s.grounded = true; s.money = 80');
  press();
  check('short: half now, on a payment plan', /\$70 short/.test(P.text('#ccGoal')) && /GET IT ALL . \$75 NOW/.test(buttons()), [P.text('#ccBody'), buttons()]); // prettier-ignore
  check('...not for nothing', !P.run('SW.career.getNeeds()') && save().money === 80);
  last();
  check('...and the rest is owed', save().money === 5 && save().plan.left === 75 && !save().grounded && stop() === '', save());

  set('s.grounded = true; s.money = 20');
  press();
  check('too short for that: the hours of work it takes', j('SW.career.needs().plan') === null && /hours of work/.test(P.text('#ccGoal')) && /WORK/.test(buttons()), [P.text('#ccBody'), buttons()]); // prettier-ignore
  check('...and nothing is bought', !P.run('SW.career.getNeeds(true)') && save().money === 20 && save().grounded);

  set('s.wings.usedFalcon.broken = 2; s.money = 100');
  press();
  check('repairs are never on a plan', j('SW.career.needs().plan') === null);
  check('the school’s Falcon is offered for free', /FLY THE SCHOOL/.test(buttons()), buttons());

  set('s.wings.usedFalcon.broken = 3; s.wings.sport = { h: 5, broken: 0 }; s.boxes.push("sport"); s.money = 0');
  press();
  check('a totaled glider: your other one, for nothing', ids() === 'take' && /TAKE YOUR SPORT 3/.test(buttons()), [ids(), buttons()]);
  last();
  check('...and off you go', save().fly === 'sport' && stop() === '', [save().fly, stop()]);

  set('s.grounded = true; s.energy = 2');
  press();
  check('tired as well: both are said', /Too tired/.test(P.text('#ccBody')) && ids() === 'pod,chute', P.text('#ccBody'));
  check('no errors', !(P.errors || []).length, P.errors);
  console.log(failed ? `${failed} failed` : 'all passed');
  process.exit(failed ? 1 : 0);
}
main().catch(e => {
  console.error(e);
  process.exit(1);
});
