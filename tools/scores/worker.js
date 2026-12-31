/* The shared scoreboard: a Cloudflare Worker with a D1 database (schema.sql, binding DB). See README.md beside this file.
     POST /report   the game says it was opened, or that a flight ended (src/services/online.js)
     GET  /top      the best pilots on one board, all time or this week
     GET  /admin    the owner's private list of who has played (password: the secret ADMIN_KEY)
   The game runs in the player's browser, so a score can be made up. This only refuses what can't happen (LIMITS) and floods (GAP, NEW_PER_DAY);
   the owner can hide a pilot on the private page. */
const ORIGINS = ['https://sinkorsoar.com', 'https://www.sinkorsoar.com', 'https://qwerter49.github.io'],
  BOARDS = ['time', 'dist', 'comp', 'aero'],
  SITES = ['lookout', 'hensons'],
  LIMITS = {
    air: 14 * 3600, // s of flight
    minAir: 30, // s: a shorter hop doesn't go on a board
    dist: 300000, // m from launch
    speed: 60, // m/s: no flight gets farther from launch than this times its airtime
    comp: 60000, // points of one competition day
    aero: 5000000, // points of one freestyle flight
    aeroRate: 3000 // and no faster than this a second
  },
  TOP = 20,
  GAP = 10000, // ms: a second flight from the same pilot sooner than this is ignored
  NEW_PER_DAY = 1000, // new pilots a day, so that a script can't fill the database
  ROWS_PER_DAY = 4000, // flights written a day, well inside the free plan's 100,000 row writes
  ROWS_PER_PILOT = 200, // and from one pilot
  KEEP = 365 * 86400000; // ms: flights older than this are removed

// Names everybody sees. A name with one of these in it (also spelled with numbers or spaced out) is shown as "Pilot 1234".
const BANNED_ANYWHERE = [
    'nigger',
    'nigga',
    'faggot',
    'fuck',
    'shit',
    'cunt',
    'whore',
    'bitch',
    'asshole',
    'hitler',
    'kike',
    'wetback',
    'tranny',
    'retard',
    'rapist',
    'pedophile',
    'cocksuck',
    'dickhead',
    'motherf'
  ],
  BANNED_WORDS = [
    'fag',
    'cock',
    'dick',
    'cum',
    'tits',
    'slut',
    'nazi',
    'kkk',
    'rape',
    'spic',
    'chink',
    'coon',
    'pussy',
    'penis',
    'vagina',
    'porn',
    'sex',
    'piss',
    'twat',
    'wank'
  ];
export function nameOk(name) {
  const plain = name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .replace(/[013457@$]/g, c => ({ 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's' })[c]),
    words = plain.split(/[^a-z]+/).filter(Boolean),
    joined = words.join('');
  return !BANNED_ANYWHERE.some(w => joined.includes(w)) && !BANNED_WORDS.some(w => words.includes(w) || joined === w);
}
// The same rule as the game's (src/services/scoreboard.js): letters, digits, spaces and . ' _ -, 16 at most.
export const cleanName = s =>
  Array.from(
    String(s || '')
      .replace(/\s+/g, ' ')
      .replace(/[^\p{L}\p{M}\p{N} .'\u2019_-]/gu, '')
      .trim()
  )
    .slice(0, 16)
    .join('')
    .trim();
// What a pilot without a usable name is listed as: always the same for the same pilot, and it gives the id away to nobody.
function standIn(id) {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return `Pilot ${1000 + ((h >>> 0) % 9000)}`;
}
const shownName = (name, id) => (name && nameOk(name) ? name : standIn(id));
// The Monday of the week `now` is in, UTC, as 2026-12-28.
export function weekOf(now) {
  const d = new Date(now);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
// The boards a flight goes on, with its value on each. Anything impossible is left out.
export function scoresOf(f) {
  const out = [],
    num = v => (Number.isFinite(v) && v > 0 ? v : 0);
  if (!f || !SITES.includes(f.site)) return out;
  const air = num(f.air),
    dist = num(f.dist),
    comp = Math.round(num(f.comp)),
    aero = Math.round(num(f.aero));
  if (air > LIMITS.air || air < LIMITS.minAir) return out;
  out.push(['time', Math.round(air * 10) / 10]);
  if (dist && dist <= LIMITS.dist && dist <= air * LIMITS.speed) out.push(['dist', Math.round(dist)]);
  if (comp && comp <= LIMITS.comp) out.push(['comp', comp]);
  if (aero && aero <= LIMITS.aero && aero <= air * LIMITS.aeroRate) out.push(['aero', aero]);
  return out;
}

async function report(request, env, now) {
  const text = await request.text();
  if (text.length > 2000) return { status: 413 };
  let m;
  try {
    m = JSON.parse(text);
  } catch (e) {
    return { status: 400 };
  }
  if (!m || !/^[0-9a-f]{32}$/.test(m.player) || !['main', 'dev'].includes(m.copy)) return { status: 400 };
  const name = cleanName(m.name),
    build = String(m.build || '').slice(0, 12),
    db = env.DB;
  let p = await db.prepare('SELECT name, last_flight FROM players WHERE id = ?1 AND copy = ?2').bind(m.player, m.copy).first();
  if (!p) {
    const { n } = await db
      .prepare('SELECT COUNT(*) AS n FROM players WHERE first_seen > ?1')
      .bind(now - 86400000)
      .first();
    if (n >= NEW_PER_DAY) return { status: 429 };
    await db
      .prepare('INSERT OR IGNORE INTO players (id, copy, first_seen, last_seen) VALUES (?1, ?2, ?3, ?3)')
      .bind(m.player, m.copy, now)
      .run();
    p = { name: '', last_flight: 0 };
  }
  await db
    .prepare("UPDATE players SET last_seen = ?3, build = ?4, name = CASE WHEN ?5 = '' THEN name ELSE ?5 END WHERE id = ?1 AND copy = ?2")
    .bind(m.player, m.copy, now, build, name)
    .run();
  const answer = { nameOk: !name || nameOk(name), best: [] };
  // (the record of a flight, for the private page. A build without one still gets a row for each flight that ended)
  const log = m.log || (m.flight && { ...m.flight });
  const tooSoon = m.flight && now - p.last_flight < GAP && !(Number(m.flight.ago) > 0);
  if (log && !(tooSoon && !m.log)) await record(db, m, log, build, now).catch(() => {}); // (never in the way of the boards)
  if (!m.flight) return { status: 200, body: answer };
  // (a flight that waited for a connection arrives with others: `ago` says how many seconds ago it ended, a week back at most)
  const ago = agoOf(m.flight),
    at = now - ago * 1000;
  if (now - p.last_flight < GAP && !ago) return { status: 200, body: answer };
  await db
    .prepare('UPDATE players SET flights = flights + 1, last_flight = ?3 WHERE id = ?1 AND copy = ?2')
    .bind(m.player, m.copy, now)
    .run();
  for (const [board, value] of scoresOf(m.flight))
    for (const week of ['', weekOf(at)]) {
      const r = await db
        .prepare(
          'INSERT INTO bests (player, copy, board, week, value, site, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) ' +
            'ON CONFLICT (player, copy, board, week) DO UPDATE SET value = excluded.value, site = excluded.site, at = excluded.at WHERE excluded.value > bests.value'
        )
        .bind(m.player, m.copy, board, week, value, m.flight.site, at)
        .run();
      if (r.meta.changes && !week) answer.best.push(board);
    }
  return { status: 200, body: answer };
}

// How long ago something that waited for a connection happened, in s: a week back at most
const agoOf = x => Math.min(7 * 86400, Math.max(0, Number(x && x.ago) || 0));
async function record(db, m, log, build, now) {
  const at = now - agoOf(log) * 1000,
    day = new Date(now).toISOString().slice(0, 10),
    word = v =>
      String(v || '')
        .replace(/[^\p{L}\p{N} ,._-]/gu, '')
        .slice(0, 24),
    num = (v, most) => (Number.isFinite(v) && v > 0 ? Math.round(Math.min(v, most)) : 0);
  const own = await db
    .prepare('SELECT COUNT(*) AS n FROM flights WHERE player = ?1 AND copy = ?2 AND at > ?3')
    .bind(m.player, m.copy, now - 86400000)
    .first();
  if (own.n >= ROWS_PER_PILOT) return;
  const all = await db
    .prepare('INSERT INTO day_counts (day, n) VALUES (?1, 1) ON CONFLICT (day) DO UPDATE SET n = n + 1 RETURNING n')
    .bind(day)
    .first();
  if (all.n > ROWS_PER_DAY) return;
  await db
    .prepare(
      'INSERT INTO flights (player, copy, place, at, build, mode, site, glider, start, air, dist, high, real, score, how, cause, device) ' +
        'VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)'
    )
    .bind(
      m.player,
      m.copy,
      ['dev', 'try'].includes(log.place) ? log.place : m.copy,
      at,
      build,
      word(log.mode),
      word(log.site),
      word(log.glider),
      word(log.start),
      num(log.air, LIMITS.air),
      num(log.dist, LIMITS.dist),
      num(log.high, 20000),
      num(log.real, 2 * 86400),
      num(log.score, LIMITS.aero),
      word(log.how),
      word(log.cause),
      word(log.device)
    )
    .run();
}

async function top(url, env, now) {
  const board = url.searchParams.get('board'),
    copy = url.searchParams.get('copy') === 'dev' ? 'dev' : 'main',
    week = url.searchParams.get('period') === 'week' ? weekOf(now) : '',
    me = url.searchParams.get('player') || '';
  if (!BOARDS.includes(board)) return { status: 400 };
  const { results } = await env.DB.prepare(
    'SELECT b.player, p.name, b.value, b.site, b.at FROM bests b JOIN players p ON p.id = b.player AND p.copy = b.copy ' +
      'WHERE b.copy = ?1 AND b.board = ?2 AND b.week = ?3 AND p.hidden = 0 ORDER BY b.value DESC, b.at LIMIT ?4'
  )
    .bind(copy, board, week, TOP)
    .all();
  const rows = results.map(r => ({ name: shownName(r.name, r.player), value: r.value, site: r.site, at: r.at, you: r.player === me }));
  return { status: 200, body: { board, rows } };
}

/* ---------- The owner's private page ---------- */
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const COOKIE = 'pilots_key',
  NY = 'America/New_York',
  stamp = new Intl.DateTimeFormat('en-US', { timeZone: NY, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }),
  dayOf = new Intl.DateTimeFormat('en-US', { timeZone: NY, weekday: 'short', month: 'short', day: 'numeric' });
const hex = async words =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(words))), b =>
    b.toString(16).padStart(2, '0')
  ).join('');
// Signed in: the cookie the page's own password box leaves, or a password sent with the request.
async function allowed(request, env) {
  if (!env.ADMIN_KEY) return false;
  const sent = request.headers.get('authorization') || '';
  if (sent.startsWith('Basic ')) {
    try {
      return atob(sent.slice(6)).split(':').slice(1).join(':') === env.ADMIN_KEY;
    } catch (e) {
      return false;
    }
  }
  const got = (request.headers.get('cookie') || '').match(new RegExp(`(?:^|; )${COOKIE}=([0-9a-f]{64})`));
  return !!got && got[1] === (await hex(env.ADMIN_KEY));
}
const html = (body, status = 200, more = {}) =>
  new Response(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sink or Soar pilots</title>' +
      '<style>body{font:15px system-ui,sans-serif;margin:16px}table{border-collapse:collapse;white-space:nowrap}td,th{border:1px solid #ccc;padding:4px 8px;text-align:left}' +
      'form{margin:0}div{overflow:auto}input,button{font:inherit;padding:4px 8px}h2{margin-top:24px}</style>' +
      body,
    {
      status,
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'DENY', ...more }
    }
  );
const clock = s => {
  const h = Math.floor(s / 3600),
    m = Math.floor(s / 60) % 60;
  return h ? `${h} h ${m} min` : m ? `${m} min ${s % 60} s` : `${s % 60} s`;
};
const table = (heads, rows) =>
  rows.length ? `<div><table><tr>${heads.map(h => `<th>${h}`).join('')}</tr>${rows.join('')}</table></div>` : '<p>Nothing yet.</p>';
const row = cells => `<tr>${cells.map(c => `<td>${c}`).join('')}</tr>`;
const who = (p, q) => `<a href="/admin?player=${esc(p.player)}&copy=${esc(p.copy)}${q}">${esc(p.name || '(no name)')}</a>`;
const flightRow = (f, q) =>
  row([
    stamp.format(f.at),
    who(f, q),
    esc(f.mode || '-'),
    esc(f.site || '-'),
    esc(f.glider || '-') + (f.start && f.start !== 'foot' ? ` (${esc(f.start)})` : ''),
    f.air ? clock(f.air) : '-',
    f.dist ? `${(f.dist / 1609.34).toFixed(1)} mi` : '-',
    f.high ? `${Math.round(f.high * 3.281)} ft` : '-',
    esc(f.how || '-') + (f.cause ? ` (${esc(f.cause)})` : ''),
    f.score || '-',
    esc(f.device || '-'),
    `${f.place === 'main' ? 'game' : f.place === 'dev' ? 'DEV' : 'try-out'} ${esc(f.build)}`
  ]);
const FLIGHT_HEADS = [
  'When',
  'Pilot',
  'Mode',
  'Site',
  'Glider',
  'In the air',
  'Farthest',
  'Height gained',
  'How it ended',
  'Score',
  'On',
  'Where'
];
// The word a pilot flies most, of { word: count }.
const top1 = counts => Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || '-';

async function admin(request, url, env, now) {
  if (request.method === 'POST') {
    if (request.headers.get('origin') !== url.origin) return new Response('Not allowed', { status: 403 });
    const form = await request.formData();
    if (form.get('password') !== null) {
      if (!env.ADMIN_KEY || form.get('password') !== env.ADMIN_KEY) return signIn('That is not the password.');
      return new Response(null, {
        status: 303,
        headers: {
          location: '/admin',
          'set-cookie': `${COOKIE}=${await hex(env.ADMIN_KEY)}; Path=/admin; Max-Age=31536000; HttpOnly; Secure; SameSite=Strict`
        }
      });
    }
    if (!(await allowed(request, env))) return signIn();
    const id = String(form.get('id'));
    if (form.get('mine') !== null)
      await env.DB.prepare(
        form.get('mine') === '1' ? 'INSERT OR IGNORE INTO mine (player) VALUES (?1)' : 'DELETE FROM mine WHERE player = ?1'
      )
        .bind(id)
        .run();
    else
      await env.DB.prepare('UPDATE players SET hidden = ?3 WHERE id = ?1 AND copy = ?2')
        .bind(id, String(form.get('copy')), form.get('hidden') === '1' ? 1 : 0)
        .run();
    return new Response(null, { status: 303, headers: { location: '/admin' + url.search } });
  }
  if (!(await allowed(request, env))) return signIn();
  const db = env.DB,
    all = url.searchParams.get('all') === '1', // also DEV, the try-out page and the owner's own devices
    q = all ? '&all=1' : '';
  await db
    .prepare('DELETE FROM flights WHERE at < ?1')
    .bind(now - KEEP)
    .run();
  const players = (
      await db
        .prepare(
          'SELECT p.id AS player, p.copy, p.name, p.flights, p.first_seen, p.last_seen, p.build, p.hidden, m.player IS NOT NULL AS mine ' +
            'FROM players p LEFT JOIN mine m ON m.player = p.id ORDER BY p.last_seen DESC LIMIT 2000'
        )
        .all()
    ).results,
    shown = f => all || (f.place === 'main' && !f.mine),
    select =
      'SELECT f.*, p.name, m.player IS NOT NULL AS mine FROM flights f JOIN players p ON p.id = f.player AND p.copy = f.copy ' +
      'LEFT JOIN mine m ON m.player = f.player ';
  const id = url.searchParams.get('player');
  if (id) {
    const copy = url.searchParams.get('copy') === 'dev' ? 'dev' : 'main',
      p = players.find(x => x.player === id && x.copy === copy),
      { results } = await db
        .prepare(select + 'WHERE f.player = ?1 AND f.copy = ?2 ORDER BY f.at DESC LIMIT 500')
        .bind(id, copy)
        .all();
    if (!p) return html('<p>No such pilot. <a href="/admin">All players</a></p>', 404);
    const button = (words, fields) =>
      `<form method="post" action="/admin?player=${esc(id)}&copy=${copy}${q}">` +
      Object.entries({ id, copy, ...fields })
        .map(([k, v]) => `<input type="hidden" name="${k}" value="${esc(v)}">`)
        .join('') +
      `<button>${words}</button></form>`;
    return html(
      `<p><a href="/admin?${q.slice(1)}">&larr; All players</a></p><h1>${esc(p.name || '(no name)')}</h1>` +
        `<p>${p.flights} flights ended. First seen ${stamp.format(p.first_seen)}, last seen ${stamp.format(p.last_seen)}, build ${esc(p.build)}.</p>` +
        button(p.mine ? 'This is not my device' : 'This is my own device', { mine: p.mine ? 0 : 1 }) +
        button(p.hidden ? 'Show on the scoreboard again' : 'Hide from the scoreboard', { hidden: p.hidden ? 0 : 1 }) +
        `<h2>Flights</h2>` +
        table(
          FLIGHT_HEADS,
          results.map(f => flightRow(f, q))
        )
    );
  }
  const flights = (
      await db
        .prepare(select + 'WHERE f.at > ?1 ORDER BY f.at DESC LIMIT 20000')
        .bind(now - 90 * 86400000)
        .all()
    ).results.filter(shown),
    of = new Map(),
    days = new Map();
  for (const f of flights) {
    const key = f.player + f.copy,
      t = of.get(key) || { air: 0, mode: {}, glider: {} };
    t.air += f.air;
    if (f.mode) t.mode[f.mode] = (t.mode[f.mode] || 0) + 1;
    if (f.glider) t.glider[f.glider] = (t.glider[f.glider] || 0) + 1;
    of.set(key, t);
    if (f.at < now - 30 * 86400000) continue;
    const day = dayOf.format(f.at),
      d = days.get(day) || { flights: 0, air: 0, pilots: new Set() };
    d.flights++;
    d.air += f.air;
    d.pilots.add(f.player);
    days.set(day, d);
  }
  const list = players.filter(p => all || (p.copy === 'main' && !p.mine));
  return html(
    '<h1>Sink or Soar: who has played</h1>' +
      `<p>${list.length} players. Times are New York time. Press a name for that pilot's flights.<br>` +
      (all
        ? 'Showing everything, DEV and your own devices too. <a href="/admin">Show real players only</a>'
        : 'DEV, the try-out page and your own devices are left out. <a href="/admin?all=1">Show them too</a>') +
      '</p><h2>All players</h2>' +
      table(
        ['Pilot', 'Flights', 'Time in the air', 'Favorite mode', 'Favorite glider', 'Last seen', 'First seen', 'Where', 'Scoreboard'],
        list.map(p => {
          const t = of.get(p.player + p.copy) || { air: 0, mode: {}, glider: {} };
          return row([
            who(p, q) + (p.mine ? ' <em>(you)</em>' : '') + (p.name && !nameOk(p.name) ? ' <em>(filtered)</em>' : ''),
            p.flights,
            t.air ? clock(t.air) : '-',
            esc(top1(t.mode)),
            esc(top1(t.glider)),
            stamp.format(p.last_seen),
            stamp.format(p.first_seen),
            p.copy === 'dev' ? 'DEV' : 'game',
            p.hidden ? 'hidden' : 'listed'
          ]);
        })
      ) +
      '<h2>Newest flights</h2>' +
      table(
        FLIGHT_HEADS,
        flights.slice(0, 100).map(f => flightRow(f, q))
      ) +
      '<h2>Each day</h2>' +
      table(
        ['Day', 'Flights', 'Pilots', 'Time in the air'],
        [...days].map(([day, d]) => row([day, d.flights, d.pilots.size, clock(d.air)]))
      )
  );
}
// The page's own password box, so that it says what it wants (the browser's sign-in box asks for a user name too).
function signIn(wrong = '') {
  return html(
    '<h1>Sink or Soar: list of all players</h1><p>This is the owner\u2019s page. Type the password to see everyone who has played. ' +
      'No user name is needed.</p><form method="post" action="/admin"><input type="password" name="password" autofocus aria-label="Password"> ' +
      `<button>Show the players</button></form><p>${wrong}</p>`,
    401
  );
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url),
      now = Date.now();
    if (url.pathname === '/admin') return admin(request, url, env, now);
    const origin = request.headers.get('origin'),
      ok = origin && (ORIGINS.includes(origin) || origin === env.TEST_ORIGIN),
      headers = { 'cache-control': 'no-store', ...(ok ? { 'access-control-allow-origin': origin, vary: 'origin' } : {}) };
    let out = { status: 404 };
    if (request.method === 'OPTIONS') out = { status: 204 };
    else if (url.pathname === '/report' && request.method === 'POST') out = ok ? await report(request, env, now) : { status: 403 };
    else if (url.pathname === '/top' && request.method === 'GET') out = await top(url, env, now);
    return out.body ? Response.json(out.body, { status: out.status, headers }) : new Response(null, { status: out.status, headers });
  }
};
