/* Career mode's sales at the set-up area (src/ui/setup-shop.js, modes/career.js ads and goods): the eight used gliders on the office wall, how they
   change, buying one and keeping its sail, one of each kind, the gear under the porch, and that the SHOP card sells what is left.
   Run: node tests/sales.cjs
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
    ads = () => j('SW.career.ads()'),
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
  edit(`s.money = 5000; s.day = 1; s.flights = 80; s.air = 80 * 3600; for (const k of Object.keys(s.wings)) if (k !== 'school') delete s.wings[k]; s.fly = 'school'; s.boxes = []`); // prettier-ignore

  const first = ads(),
    kinds = list => new Set(list.map(a => a.k)).size;
  check(
    'eight used gliders are up, at least one of each kind',
    first.length === 8 && kinds(first) === 6,
    first.map(a => a.k)
  );
  check(
    'every one has hours, a price and a sail',
    first.every(a => a.h >= 20 && a.h <= 80 && a.price > 0 && a.paint && a.paint.under)
  );
  check('the same again the next time you look', JSON.stringify(ads()) === JSON.stringify(first));
  edit('s.day = 3');
  check(
    '...and for three days',
    ads()
      .map(a => a.id)
      .join() === first.map(a => a.id).join()
  );
  edit('s.day = 4');
  const next = ads();
  check('on the fourth day they are all new', next.length === 8 && next.every(a => !first.some(b => b.id === a.id)));
  // (whatever parts an advert has, buying it and selling it again must lose money)
  let worst = Infinity;
  for (let day = 7; day < 100; day += 3) {
    edit(`s.day = ${day}`);
    for (const a of ads()) {
      const whole = P.run(
        `SW.career.PRICE.speed * ${+!!a.speed} + SW.career.PRICE.down * ${+!!a.down} + SW.career.PRICE.king * ${+!!a.king}`
      );
      worst = Math.min(
        worst,
        a.price - 0.5 * (P.run(`SW.career.WINGS['${a.k}'].price`) + whole * P.run(`SW.career.WINGS['${a.k}'].parts`))
      );
    }
  }
  check('none sells back for what it cost', worst > 0, worst);

  edit('s.day = 99'); // (the last of this wall's three days)
  const falcon = ads().find(a => a.k === 'usedFalcon'),
    money = save().money;
  check('you can buy a used Falcon', P.run(`SW.career.buyAd('${falcon.id}')`) && save().money === money - falcon.price, falcon);
  check(
    'it has the hours and the parts of the poster',
    save().wings.usedFalcon.h === falcon.h &&
      save().fly === 'usedFalcon' &&
      ['speed', 'down', 'king'].every(k => !falcon[k] === !save().wings.usedFalcon[k]),
    save().wings.usedFalcon
  );
  check('its sail is the poster’s, and can’t be painted', P.run(`SW.career.sailSet('usedFalcon')`) && P.run(`SW.gliderSetup.of('falcon', 'usedFalcon').edge`) === falcon.paint.edge); // prettier-ignore
  const at = ads().findIndex(a => a.id === falcon.id);
  check('its poster stays where it was, marked bought', ads().length === 8 && ads()[at].sold === save().day && !ads()[at].can && !P.run(`SW.career.buyAd('${falcon.id}')`), ads()[at]); // prettier-ignore
  const bought = save().day,
    wall = () => ads().map(a => a.id),
    before = wall();
  edit(`s.day = ${bought + 2}`); // (the wall has turned over in between)
  const later = wall();
  check('...also when the others are new', later[at] === falcon.id && later.filter((id, i) => id !== before[i]).length === 7, later);
  edit(`s.day = ${bought + 3}`);
  check('three days after you bought it there is a new one', wall()[at] !== falcon.id && wall().length === 8, wall());
  edit(`s.day = ${bought}`);
  const second = ads().find(a => a.k === 'usedFalcon');
  check('one of each kind: no second Falcon, used or new', !second.can && /Sell it first/.test(second.why) && !P.run(`SW.career.buy('falcon')`), second.why); // prettier-ignore
  P.run(`SW.career.buy('sail')`);
  check('a new sail is yours to paint', !P.run(`SW.career.sailSet('usedFalcon')`));
  edit(`s.wings.usedSport = { h: 60, broken: 0 }`);
  check('a used glider of an older save keeps its sail', P.run(`SW.career.sailSet('usedSport')`));

  const goods = () => j('SW.career.goods()'),
    good = id => goods().find(g => g.id === id);
  edit(`s.kit = {}; s.money = 1000`);
  check('everything but gliders is under the porch', goods().map(g => g.id).join() === 'pod,tenax,libero,helmet,chute,vario,nav,gloves,pants,jacket,speed,down,king,spare-tube,spare-frame'); // prettier-ignore
  check('the Tenax and a parachute wait for a harness', !good('tenax').can && !good('chute').can && good('pod').can);
  check('buying from there works', P.run(`SW.career.buy('pod')`) && good('pod').own && good('tenax').can && save().money === 950);
  P.run(`SW.careerUi.page('shop')`);
  const shop = P.text('#ccBody');
  check('the SHOP card has new gliders, and no used ones and no gear', /New Sport 3|New Malibu/.test(shop) && !/Used (Malibu|Gecko)/.test(shop) && !/Warm jacket|Thermal assistant vario|Speed base tube:/.test(shop), shop); // prettier-ignore
  P.run('SW.careerUi.close()');

  check('every piece for sale has its model', P.run(`Object.keys(SW.shopGear.pieces()).sort().join()`) === goods().map(g => g.id).sort().join()); // prettier-ignore

  // Presses at the set-up area: stand before the wall, press the button, buy with the card's own button
  await P.wait(1);
  P.run(`(() => { const s = E.world.setup.sales, a = setupWalk.at; a.x = -47.9; a.z = s.wall.z + 4.5; a.heading = 0; camLook.yaw = camLook.pit = camLook.yawS = camLook.pitS = 0; })()`); // prettier-ignore
  await P.wait(1);
  check('the button offers the poster in front of you', /LOOK.*Used/s.test(P.text('#boxAct')), P.text('#boxAct'));
  P.run('gliderBoxes.press()');
  await P.wait(0.5);
  check(
    'it comes off the wall and shows both sides',
    /FOR SALE[\s\S]*CONDITION[\s\S]*PIN IT BACK/.test(P.text('#saleCard')),
    P.text('#saleCard')
  );
  P.run(`document.querySelector('#saleCard [data-sale="close"]').click()`);
  check('and goes back', P.run(`$('saleCard').hidden`));
  P.run(`SW.setupShop.offer('good', 'tenax').go()`);
  check('a press on a piece opens its card', /Tenax 4[\s\S]*BUY/.test(P.text('#saleCard')), P.text('#saleCard'));
  check('the tags know how much there is', j('SW.setupShop.count()').goods === goods().filter(g => !g.own).length);
  check('no errors', !P.errors.length, P.errors);
  process.exit(failed ? 1 : 0);
}
main();
