// The shared scoreboard: the server (tools/scores/worker.js on a stand-in for D1) and the game's side (src/services/online.js, ALL PILOTS).
// Run: node tests/scores.cjs
'use strict';
const fs = require('fs'),
  path = require('path'),
  root = path.join(__dirname, '..');
const emit = process.emitWarning;
process.emitWarning = (w, ...a) => (/SQLite/.test(String(w)) ? null : emit.call(process, w, ...a));
const { DatabaseSync } = require('node:sqlite');

let bad = 0;
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) bad++;
};
function d1() {
  const db = new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(path.join(root, 'tools/scores/schema.sql'), 'utf8'));
  const statement = (sql, args = []) => ({
    bind: (...a) => statement(sql, a),
    first: async () => db.prepare(sql).get(...args) || null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } })
  });
  return { raw: db, prepare: sql => statement(sql) };
}

(async () => {
  const source = fs.readFileSync(path.join(root, 'tools/scores/worker.js'), 'utf8');
  const W = await import('data:text/javascript,' + encodeURIComponent(source));
  const env = { DB: d1(), ADMIN_KEY: 'secret' },
    BASE = 'https://scores.test',
    GAME = 'https://sinkorsoar.com';
  const call = (p, init = {}) => W.default.fetch(new Request(BASE + p, { ...init, headers: { origin: GAME, ...init.headers } }), env);
  const send = body => call('/report', { method: 'POST', body: JSON.stringify(body) });
  const rows = async (board, more = '') => (await (await call(`/top?board=${board}${more}`)).json()).rows;
  const a = 'a'.repeat(32),
    b = 'b'.repeat(32),
    flight = { site: 'lookout', air: 600, dist: 4000 };

  /* ---------- The server ---------- */
  await send({ player: a, copy: 'main', name: 'Ada', build: '1', flight });
  await send({ player: b, copy: 'main', name: 'F u c k', build: '1', flight: { ...flight, air: 900, dist: 500000 } });
  let list = await rows('time', `&player=${a}`);
  check(
    list.length === 2 && list[0].value === 900 && list[1].name === 'Ada' && list[1].you,
    'the longest flight is first, and yours is marked'
  );
  check(/^Pilot \d{4}$/.test(list[0].name), 'a rude name is listed as a number');
  check(!JSON.stringify(list).includes(a), 'no list gives a pilot\u2019s id away');
  check((await rows('dist')).length === 1, 'an impossible distance is left out');
  env.DB.raw.exec('UPDATE players SET last_flight = 0');
  await send({ player: a, copy: 'main', flight: { ...flight, air: 300 } });
  check((await rows('time'))[1].value === 600, 'a shorter flight does not replace your best');
  await send({ player: a, copy: 'main', flight: { ...flight, air: 3000 } });
  check((await rows('time'))[0].value === 900, 'a second flight within seconds is ignored');
  env.DB.raw.exec('UPDATE players SET last_flight = 0');
  await send({ player: a, copy: 'main', flight: { site: 'lookout', air: 700, comp: 12500, aero: 4000, ago: 7 * 86400 } });
  check((await rows('time', '&period=week'))[1].value === 600, 'a flight from last week is not on this week\u2019s list');
  check(
    (await rows('comp'))[0].value === 12500 && (await rows('aero'))[0].value === 4000,
    'competition days and aerobatics have their lists'
  );
  check(!(await rows('time', '&copy=dev')).length, 'the DEV page\u2019s flights are kept apart');
  check(
    (await W.default.fetch(new Request(BASE + '/report', { method: 'POST', body: '{}' }), env)).status === 403,
    'only the game may report'
  );
  check((await send({ player: 'x', copy: 'main' })).status === 400, 'a malformed report is refused');
  check((await call('/admin')).status === 401, 'the private page needs the password');
  const auth = { authorization: 'Basic ' + btoa('jay:secret') };
  const page = await (await call('/admin', { headers: auth })).text();
  check(page.includes('Ada') && page.includes('F u c k') && page.includes('2 players'), 'the private page lists who has played');
  await call('/admin', {
    method: 'POST',
    headers: { ...auth, origin: BASE, 'content-type': 'application/x-www-form-urlencoded' },
    body: `id=${b}&copy=main&hidden=1`
  });
  check(
    (await rows('time')).every(r => r.value !== 900),
    'a hidden pilot is off the lists'
  );

  /* ---------- The game ---------- */
  env.DB = d1();
  global.SW_SCORES_URL = BASE;
  const server = (url, init) => W.default.fetch(new Request(url, { ...init, headers: { origin: GAME, ...init.headers } }), env);
  const P = require('./page.cjs').open({ server, saved: { callsign: 'Tester' } });
  await P.wait(1);
  const count = sql => env.DB.raw.prepare(sql).get().n;
  check(count('SELECT COUNT(*) AS n FROM players') === 1, 'opening the game records the player');
  P.run('ensureWorld(() => {})');
  await P.wait(3);
  const fly = async (mode, kind) => {
    env.DB.raw.exec('UPDATE players SET last_flight = 0');
    P.run(`mode = '${mode}'; ffReset(); elapsed = 640; FF.air = 600; FF.far = 2500; score.banked = 5000; showResult('${kind}')`);
    await P.run('SW.online.top("time", "all")');
    await P.wait(0.2);
  };
  await fly('free', 'crash');
  check(count('SELECT flights AS n FROM players') === 1 && !count('SELECT COUNT(*) AS n FROM bests'), 'a crash is counted but not ranked');
  await fly('free', 'end');
  const best = board => env.DB.raw.prepare("SELECT value FROM bests WHERE board = ? AND week = ''").get(board)?.value;
  check(best('time') === 600 && best('dist') === 2500, 'a landed free flight goes on time and distance');
  await fly('trick', 'end');
  check(best('aero') === 5000, 'a freestyle flight goes on aerobatics');
  P.run('menu.hidden = false; openBoard("menu")');
  await P.click('#boardWho [data-who="all"]');
  await P.wait(0.5);
  const shown = P.run('boardList.textContent');
  check(shown.includes('Tester') && shown.includes('10:40'), 'ALL PILOTS shows the list: ' + shown);
  P.run("$('optShare').checked = false; SW.online.share(false)");
  await fly('free', 'end');
  check(count('SELECT flights AS n FROM players') === 3, 'with sharing off nothing is sent');
  /* ---------- The record of each flight ---------- */
  P.run("$('optShare').checked = true; SW.online.share(true)");
  await P.wait(1);
  env.DB.raw.exec('UPDATE players SET last_flight = 0; DELETE FROM flights');
  P.run("mode = 'free'; SW.flightLog.begin('foot'); ffReset(); elapsed = 640; FF.air = 600; showResult('end')");
  await P.run('SW.online.top("time", "all")');
  await P.wait(0.2);
  const flown = () => env.DB.raw.prepare('SELECT * FROM flights ORDER BY id').all();
  let f = flown()[0];
  check(
    f && f.mode === 'free' && f.site === 'lookout' && f.air === 600 && f.how === 'ended' && f.glider && f.place === 'main',
    'a flight is kept with its mode, site, glider, time and ending: ' + JSON.stringify(f)
  );
  const ended = count('SELECT flights AS n FROM players');
  P.run("SW.flightLog.begin('foot'); ffReset(); FF.air = 45; resetRun()");
  await P.run('SW.online.top("time", "all")');
  await P.wait(0.2);
  f = flown()[1];
  check(
    f && f.how === 'left' && f.air === 45 && count('SELECT flights AS n FROM players') === ended,
    'a flight left early is kept, not counted'
  );
  await send({ player: a, copy: 'main', name: 'Ada', build: '1', flight: { site: 'hensons', air: 300, dist: 900 } });
  check(
    count("SELECT COUNT(*) AS n FROM flights WHERE site = 'hensons' AND air = 300") === 1,
    'a build without the record still gets a row'
  );
  const text = async (path, init) => (await call(path, init)).text();
  check((await text('/admin')).includes('list of all players'), 'the private page says what it is for');
  const signed = await call('/admin', {
    method: 'POST',
    headers: { origin: BASE, 'content-type': 'application/x-www-form-urlencoded' },
    body: 'password=secret'
  });
  const cookie = (signed.headers.get('set-cookie') || '').split(';')[0];
  const all = await text('/admin', { headers: { cookie } });
  check(all.includes('All players') && all.includes('Tester') && all.includes('10 min'), 'its password box signs in and lists the players');
  const one = await text(`/admin?player=${a}&copy=main`, { headers: { cookie } });
  check(one.includes('hensons'), "a player's own flights are listed");

  // Golden Hour and Scenic Route start in the air and keep their own count (src/services/flight-log-modes.js): flown here as a player starts them
  const kept = async () => {
    await P.run('SW.online.top("time", "all")');
    await P.wait(0.2);
    return flown().pop();
  };
  env.DB.raw.exec('UPDATE players SET last_flight = 0; DELETE FROM flights');
  P.run('SW.golden.start()');
  await P.wait(8);
  P.run("SW.golden.finish('sunset')");
  f = await kept();
  check(f && f.mode === 'golden' && f.site && f.air >= 3 && f.how === 'sunset', 'a Golden Hour run is kept: ' + JSON.stringify(f));
  P.run('SW.golden.close()');
  // (not on production: docs/DEV-ONLY.md)
  if (P.run('!!SW.FEAT.scenic')) {
    env.DB.raw.exec('UPDATE players SET last_flight = 0');
    P.run('SW.scenic.boot.play(false)');
    await P.wait(5);
    P.run('SW.scenic.rules.setOff ? SW.scenic.rules.setOff() : 0');
    await P.wait(1);
    P.run('SW.scenic.leg.air = Math.max(SW.scenic.leg.air, 40); SW.scenic.boot.close()');
    f = await kept();
    check(
      f && f.mode === 'scenic' && / leg 1$/.test(f.site) && f.air >= 40 && f.how === 'left',
      'a Scenic Route leg left early is kept: ' + JSON.stringify(f)
    );
  }

  process.exit(bad ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
