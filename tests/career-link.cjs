// One career on several devices: the server (tools/careers/worker.js on a stand-in for D1) and the game's side (src/services/career-link.js, its page).
// The phone is the game's page here; the computer is played by the test, which talks to the server itself. Run: npm run career-link
'use strict';
const fs = require('fs'),
  path = require('path'),
  root = path.join(__dirname, '..');
const emit = process.emitWarning;
process.emitWarning = (w, ...a) => (/SQLite/.test(String(w)) ? null : emit.call(process, w, ...a));
const { DatabaseSync } = require('node:sqlite');

const realTimeout = setTimeout; // (the page puts in a clock of its own)
let bad = 0;
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) bad++;
};
function d1() {
  const db = new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(path.join(root, 'tools/careers/schema.sql'), 'utf8'));
  const statement = (sql, args = []) => ({
    bind: (...a) => statement(sql, a),
    first: async () => db.prepare(sql).get(...args) || null,
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } })
  });
  return { raw: db, prepare: sql => statement(sql) };
}

(async () => {
  const source = fs.readFileSync(path.join(root, 'tools/careers/worker.js'), 'utf8');
  const W = await import('data:text/javascript,' + encodeURIComponent(source));
  const env = { DB: d1() },
    BASE = 'https://careers.test',
    GAME = 'https://sinkorsoar.com';
  const raw = (job, body, headers = { origin: GAME }) =>
    W.default.fetch(new Request(BASE + job, { method: 'POST', headers, body: JSON.stringify(body) }), env);
  const call = async (job, body) => {
    const r = await raw(job, body);
    return r.ok ? r.json() : r.status;
  };
  const CAREER = 'groundhorny.career',
    save = (day, flights, more) => ({
      [CAREER]: JSON.stringify({ step: 4, lesson: 0, day, flights, money: flights * 10, air: flights * 600, rules: 694, seen: {}, ...more })
    });

  /* ---------- The server ---------- */
  const a = await call('/create', { copy: 'main', kind: 'pc', data: save(9, 9) });
  check(/^[0-9a-f]{64}$/.test(a.token) && a.rev === 1, 'a career is shared');
  check(!JSON.stringify(env.DB.raw.prepare('SELECT * FROM careers').all()).includes(a.token), 'the database does not hold the key to it');
  const c = await call('/code', { token: a.token });
  check(/^[A-HJKMNP-Z]{8}$/.test(c.code), 'a code of 8 letters');
  check((await call('/join', { code: 'ABCDEFGH', copy: 'main' })) === 404, 'a wrong code opens nothing');
  check((await call('/join', { code: c.code, copy: 'dev' })) === 404, 'a code of the game does not work on the DEV page');
  const both = await Promise.all([1, 2].map(() => call('/join', { code: c.code.toLowerCase(), copy: 'main' })));
  check(both.filter(r => r.token === a.token).length === 1, 'a code works once');
  const late = await call('/code', { token: a.token });
  env.DB.raw.exec('UPDATE codes SET until = 1');
  check((await call('/join', { code: late.code, copy: 'main' })) === 404, 'an old code does not work');
  const s1 = await call('/sync', { token: a.token, rev: 1, kind: 'pc', data: save(10, 10) }),
    s2 = await call('/sync', { token: a.token, rev: 1, kind: 'phone', data: save(9, 9) });
  check(
    s1.rev === 2 && s2.rev === 2 && JSON.parse(s2.data[CAREER]).day === 10,
    'a device that missed a save cannot overwrite it, and gets it'
  );
  check((await call('/sync', { token: 'f'.repeat(64), rev: 1 })) === 404, 'an unknown key opens nothing');
  check((await raw('/create', { copy: 'main', data: {} }, {})).status === 403, 'only the game may ask');
  check((await call('/create', { copy: 'main', data: { x: 'y'.repeat(200001) } })) === 400, 'a save that is too big is refused');
  env.FEW = { limit: async () => ({ success: false }) };
  check((await call('/join', { code: 'ABCDEFGH', copy: 'main' })) === 429, 'too many tries are refused');
  delete env.FEW;
  await call('/leave', { token: a.token });
  await call('/leave', { token: a.token });
  check((await call('/sync', { token: a.token, rev: 2 })) === 404, 'once every device has left, the career is deleted');

  /* ---------- The game: a phone with a career of its own ---------- */
  let online = true;
  global.SW_CAREERS_URL = BASE;
  global.AbortController = AbortController;
  const server = (url, init) => {
    if (!online) throw new TypeError('Failed to fetch');
    if (!String(url).startsWith(BASE)) return new Response(null, { status: 404 });
    return W.default.fetch(new Request(url, { method: init.method, body: init.body, headers: { origin: GAME, ...init.headers } }), env);
  };
  const phoneSave = save(5, 4);
  const P = require('./page.cjs').open({
    server,
    saved: { callsign: 'Phone' },
    storage: { ...phoneSave, 'groundhorny.gfx': 'low', 'career.comp.open.v1': '{"days":[],"x":1}' }
  });
  await P.wait(1);
  // (the server's checksums take real time, more on a busy computer)
  const until = async test => {
    for (let i = 0; i < 250 && !test(); i++) {
      await P.wait(0.01);
      await new Promise(done => realTimeout(done, 20));
    }
  };
  const day = () => P.run('SW.career.look().day'),
    st = () => P.run('SW.careerLink.status()'),
    kept = () => P.run('SW.careerLink.backups()').map(b => b.about.day),
    sync = async () => {
      return P.run('SW.careerLink.sync()');
    },
    fly = n => P.run(`{ const s = SW.career.progress(); s.day += ${n}; s.flights += ${n}; store.set('career', JSON.stringify(s)); }`),
    title = () => P.run("$('careerCard').hidden ? '' : $('ccTitle').textContent"),
    shared = token => call('/sync', { token, rev: -1, kind: 'pc' });
  check(P.run('SW.careerLink.kind()') === 'phone', 'the page is a phone');

  // The computer shows a code, the phone types it: the computer's career is further and stays
  const pc = await call('/create', {
    copy: 'main',
    kind: 'pc',
    data: { ...save(20, 25), 'groundhorny.callsign': 'Computer', 'groundhorny.gfx': 'max', evil: '1' }
  });
  let k = await call('/code', { token: pc.token });
  P.run('SW.careerLinkUi.show()');
  await P.click('TYPE A CODE');
  P.run("$('linkCode').value = 'wrong'");
  await P.click('LINK');
  check(P.run("$('linkNote').textContent").includes('8 letters'), 'a short code is not sent');
  P.run(`$('linkCode').value = '${k.code.slice(0, 4).toLowerCase()} ${k.code.slice(4)}'`);
  await P.click('LINK');
  await until(() => title() === 'Link these two?');
  check(title() === 'Link these two?' && day() === 5, 'both careers are shown before anything changes');
  await P.click('LINK');
  await until(() => title() === 'Linked');
  check(day() === 20 && P.run('SW.pilot.name()') === 'Computer', "the phone has the computer's career and name");
  check(kept().join() === '5', "the phone's own career is kept");
  check(P.run("store.get('gfx')") === 'low' && P.run("localStorage.getItem('evil')") === null, 'settings and unknown saves are left alone');
  check(P.run("localStorage.getItem('career.comp.open.v1')") === null, "the old career's competition went with it");
  check(st().linked && st().devices === 2, 'both devices are linked');

  // Flying in turns
  fly(1);
  await sync();
  let s = await shared(pc.token);
  check(JSON.parse(s.data[CAREER]).day === 21, 'a flight on the phone reaches the computer');
  await call('/sync', { token: pc.token, rev: s.rev, kind: 'pc', data: save(23, 28) });
  await sync();
  check(day() === 23 && kept().length === 1, 'and one on the computer the phone, without a needless copy');

  // Offline, then on again by itself
  online = false;
  fly(1);
  await sync();
  check(st().waiting && day() === 24, 'without a connection the phone goes on');
  online = true;
  await P.wait(45);
  await until(() => !st().waiting);
  s = await shared(pc.token);
  check(!st().waiting && JSON.parse(s.data[CAREER]).day === 24, 'and it is saved online once there is one');

  // The save arrived but the answer got lost
  const real = global.fetch;
  global.fetch = async (...x) => (await real(...x), Promise.reject(new TypeError('lost')));
  fly(1);
  await sync();
  global.fetch = real;
  fly(1);
  check((await sync()) === 'saved' && day() === 26, 'a lost answer is no clash');

  // Both flew apart
  s = await shared(pc.token);
  await call('/sync', { token: pc.token, rev: s.rev, kind: 'pc', data: save(40, 41) });
  fly(3);
  check((await sync()) === 'clash' && day() === 29, 'both flew apart: nothing is replaced');
  P.run("$('careerCard').hidden = true");
  P.run('SW.careerLinkUi.before(() => (window.went = true))');
  await until(() => title() === 'Which career goes on?');
  check(title() === 'Which career goes on?' && !global.went, 'CAREER asks which one goes on');
  await P.click('THIS DEVICE');
  await until(() => global.went);
  s = await shared(pc.token);
  check(global.went && JSON.parse(s.data[CAREER]).day === 29 && s.over === s.rev, 'the one picked goes to the computer');
  check(kept().join() === '40,5', 'the other one is kept');
  await P.run('SW.careerLink.restore(0)');
  s = await shared(pc.token);
  check(day() === 40 && kept().join() === '29,5' && JSON.parse(s.data[CAREER]).day === 40, 'and can be put back, on both');

  // The computer flew, the phone has nothing new but a night's rest; and a phone in the air
  s = await shared(pc.token);
  await call('/sync', { token: pc.token, rev: s.rev, kind: 'pc', data: save(41, 42) });
  P.run("{ const s = SW.career.progress(); s.seen.x = 1; store.set('career', JSON.stringify(s)); state = 'flying'; }");
  check((await sync()) === 'later' && day() === 40, 'nothing is changed under a flight');
  P.run("state = 'menu'; $('careerCard').hidden = true");
  check((await sync()) === 'taken' && day() === 41, 'back on the menu the newer save is taken without a question');

  // A newer build
  s = await shared(pc.token);
  await call('/sync', { token: pc.token, rev: s.rev, kind: 'pc', data: save(50, 50, { rules: 99999 }) });
  check((await sync()) === 'old' && day() === 41, 'a save of a newer build waits until this page is reloaded');
  await call('/sync', { token: pc.token, rev: s.rev + 1, kind: 'pc', data: save(51, 51) });
  await sync();

  // Restarting
  P.run('SW.careerLink.restarting(); SW.career.restart(); SW.fullDay.forgetCareer()');
  await sync();
  s = await shared(pc.token);
  check(!s.data[CAREER] && kept()[0] === 51, 'a restart goes to both, and the old career is kept');

  // Unlinking, then a code shown by the phone to a computer that has a career
  fly(1);
  await P.run('SW.careerLink.leave()');
  check(!st().linked && day() === 2, 'unlinked, the phone keeps its career');
  P.run('SW.careerLinkUi.show()');
  await P.click('SHOW A CODE');
  await until(() => /^[A-Z]{4} [A-Z]{4}$/.test(title()));
  const code = title();
  check(/^[A-Z]{4} [A-Z]{4}$/.test(code), 'the phone shows a code: ' + code);
  const j = await call('/join', { code, copy: 'main' });
  await call('/sync', { token: j.token, rev: j.rev, kind: 'pc', data: save(60, 60), over: true });
  await P.wait(5);
  await until(() => title() === 'Linked');
  check(
    day() === 60 && kept()[0] === 2 && title() === 'Linked',
    "the computer's career comes to the phone by itself, and the phone's is kept"
  );
  // Which one linking keeps: the further one, wherever it is
  await P.run('SW.careerLink.leave()');
  const keeps = async (more, kind = 'pc') => {
    const t = await call('/create', { copy: 'main', kind, data: more }),
      { code } = await call('/code', { token: t.token });
    return (await P.run(`SW.careerLink.join('${code}')`)).keep;
  };
  const rated = save(4, 29, { air: 3 * 3600, headStart: { flights: 25, air: 3 * 3600 } });
  check((await keeps(save(90, 40))) === 'mine', "the phone's career stays when it is further than the computer's");
  check((await keeps(save(3, 61))) === 'theirs', 'more flights win over more days');
  check((await keeps(rated)) === 'mine', "a rated pilot's head start does not count");
  check((await keeps(save(60, 60))) === 'theirs', "level, the computer's career wins");
  check(!P.errors || !P.errors.length, 'no errors on the page ' + (P.errors || []).join(' | '));
  process.exit(bad ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
