/* A browser that has no room left for saves (src/services/save-room.js): a career is saved all the same by throwing out drawings of flights, and
   nothing else; when that isn't enough the player is told once and the flight still counts while the page is open.
   Run: npm run save-room. Uses: page.cjs. */
'use strict';
const P = require('./page.cjs').open({ phone: true, saved: { flights: 3, world: 'hills', mode: 'free' } });
let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}
P.run(`
  store.set('best.lookout.free.v2', 1234);
  store.set('track.small', 's'.repeat(2000));
  store.set('track.big', 'b'.repeat(40000));
  store.set('career', JSON.stringify({ ...SW.career.progress(), money: 1, flights: 5 }));
`);
const has = k => P.run(`!!localStorage.getItem('groundhorny.${k}')`),
  // (a career that grew by n characters)
  grow = (n, money) =>
    P.run(`store.set('career', JSON.stringify({ ...SW.career.progress(), money: ${money}, flights: 6, pad: 'x'.repeat(${n}) }))`),
  money = () => P.run(`JSON.parse(localStorage.getItem('groundhorny.career')).money`);

P.room.most = P.room.used() + 100;
grow(5000, 2);
check('full: the career is saved', money() === 2, money());
check('the biggest drawing went for it, and only that', !has('track.big') && has('track.small') && has('best.lookout.free.v2'));
check('no word about it', !P.run("!!document.getElementById('noRoom')"));

P.room.most = P.room.used() + 10;
P.run("store.set('track.new', 'n'.repeat(500))");
check('a drawing pushes nothing out', !has('track.new') && has('track.small'));

P.run("store.set('track.small', '')");
P.room.most = P.room.used() + 10;
grow(9000, 3);
check('no room at all: the save before stays', money() === 2 && has('best.lookout.free.v2'), money());
check('the game goes on with the new one', P.run('SW.career.progress().money') === 3, P.run('SW.career.progress().money'));
check('the player is told', P.run("!!document.getElementById('noRoom')"));
P.room.most = Infinity;
P.run('store.set("career", store.get("career"))');
check('room again: saved', money() === 3, money());
check('no errors on the way', !P.errors.length, P.errors);
process.exit(failed ? 1 : 0);
