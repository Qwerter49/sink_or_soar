/* Career mode's payment plans (modes/career.js PLAN): the terms, buying on one, the payment as each day ends, what is late coming out of the next pay,
   no sale until it is paid off, and the buttons in the SHOP and on a poster.
   Run: node tests/pay-plans.cjs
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
    day = () => P.run('SW.career.dayOver()'),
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
  const bare = money =>
    edit(`s.money = ${money}; s.flights = 80; s.air = 80 * 3600; s.kit = {}; s.plan = null; s.night = false; s.flew = 0; for (const k of Object.keys(s.wings)) if (k !== 'school') delete s.wings[k]; s.fly = 'school'; s.boxes = []`); // prettier-ignore

  check('up to $500 is paid over a week', j('SW.career.planTerms(300)').days === 7 && j('SW.career.planTerms(500)').days === 7);
  check('dearer things over four', j('SW.career.planTerms(4000)').days === 28, j('SW.career.planTerms(4000)'));
  const terms = j('SW.career.planTerms(4000)');
  check('half now, and the days cover the rest', terms.now === 2000 && terms.each === 72, terms);

  bare(149);
  check('no plan without the first half', !P.run(`SW.career.buy('falcon', true)`) && !save().plan);
  bare(200);
  check('a new Falcon on a plan', P.run(`SW.career.buy('falcon', true)`) && save().money === 50 && save().fly === 'falcon', save().money); // prettier-ignore
  check('$150 left at $22 a day', save().plan.left === 150 && save().plan.each === 22 && save().plan.k === 'falcon', save().plan);
  check('it can’t be sold', P.run(`SW.career.sellPrice('falcon')`) === 0 && !P.run(`SW.career.sell('falcon')`) && !!save().wings.falcon); // prettier-ignore
  edit('s.money = 1000');
  check('one plan at a time', !P.run(`SW.career.buy('pod', true)`) && !j('SW.career.shop()').some(i => i.plan));
  check(
    'nor on a poster',
    j('SW.career.ads()').every(a => !a.plan)
  );
  day();
  check('a day ends: one payment', save().money === 978 && save().plan.left === 128, save());

  edit('s.money = 5');
  day();
  check('short: what there is is taken, the rest is late', save().money === 0 && save().plan.late === 17 && save().plan.left === 123, save().plan); // prettier-ignore
  edit('s.energy = 200');
  const pay = P.run('SW.career.work(1)');
  check('the late part comes out of the next pay', save().money === pay - Math.min(pay, 17) && save().plan.late === 17 - Math.min(pay, 17), [pay, save().money, save().plan]); // prettier-ignore
  edit('s.money = 10; s.plan.late = 40; s.plan.left = 100');
  const paid = P.run('SW.career.work(1)');
  check('only out of pay, not what you had', save().money === 10 && save().plan.late === 40 - paid, save());

  edit('s.money = 1000; s.plan.late = 0; s.plan.left = 100');
  for (let i = 0; i < 5; i++) day();
  check('paid off after its days', !save().plan && save().money === 900, [save().money, save().plan]);
  check('and then it sells', P.run(`SW.career.sellPrice('falcon')`) === 150);

  bare(2500);
  check('a Litespeed on four weeks', P.run(`SW.career.buy('rx', true)`) && save().plan.each === 72, save().plan);
  check('not without the money to pay it all off', !P.run('SW.career.payOff()'));
  edit('s.money = 3000');
  check('PAY OFF clears it', P.run('SW.career.payOff()') && save().money === 1000 && !save().plan, save());

  bare(1000);
  edit(`s.wings.usedFalcon = { h: 60, broken: 0 }; s.fly = 'usedFalcon'`);
  check('a part on a plan keeps its glider from being sold', P.run(`SW.career.buy('speed', true)`) && P.run(`SW.career.sellPrice('usedFalcon')`) === 0); // prettier-ignore

  bare(1000);
  const ad = j('SW.career.ads()').find(a => a.k === 'usedFalcon');
  check('a poster’s glider on a plan', P.run(`SW.career.buyAd('${ad.id}', true)`) && save().plan.left === ad.price - Math.ceil(ad.price / 2) && save().plan.k === 'usedFalcon', save().plan); // prettier-ignore

  bare(400);
  P.run(`SW.careerUi.page('shop')`);
  check('the SHOP says what a day costs', /Or \$150 now and \$22 a day for 7 days/.test(P.text('#ccBody')), P.text('#ccBody'));
  P.run(`document.querySelector('#ccBody [data-act="plan:falcon"]').click()`);
  check('its button buys on the plan', save().plan && save().plan.left === 150, save().plan);
  P.run('SW.workshop.close && SW.workshop.close()');
  P.run(`SW.careerUi.page('shop')`);
  check('and the SHOP shows what is owed', /PAYMENT PLAN[\s\S]*\$150 still to pay/.test(P.text('#ccBody')), P.text('#ccBody'));
  check('no errors', !P.errors.length, P.errors);
  process.exit(failed ? 1 : 0);
}
main();
