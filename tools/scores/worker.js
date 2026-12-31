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
  NEW_PER_DAY = 1000; // new pilots a day, so that a script can't fill the database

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
  if (!m.flight) return { status: 200, body: answer };
  // (a flight that waited for a connection arrives with others: `ago` says how many seconds ago it ended, a week back at most)
  const ago = Math.min(7 * 86400, Math.max(0, Number(m.flight.ago) || 0)),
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
function allowed(request, env) {
  const sent = request.headers.get('authorization') || '';
  if (!env.ADMIN_KEY || !sent.startsWith('Basic ')) return false;
  let pass = '';
  try {
    pass = atob(sent.slice(6)).split(':').slice(1).join(':');
  } catch (e) {
    return false;
  }
  return pass === env.ADMIN_KEY;
}
async function admin(request, url, env) {
  if (!allowed(request, env))
    return new Response('Password needed', {
      status: 401,
      headers: { 'www-authenticate': 'Basic realm="Sink or Soar pilots", charset="UTF-8"' }
    });
  if (request.method === 'POST') {
    if (request.headers.get('origin') !== url.origin) return new Response('Not allowed', { status: 403 });
    const form = await request.formData();
    await env.DB.prepare('UPDATE players SET hidden = ?3 WHERE id = ?1 AND copy = ?2')
      .bind(String(form.get('id')), String(form.get('copy')), form.get('hidden') === '1' ? 1 : 0)
      .run();
    return new Response(null, { status: 303, headers: { location: '/admin' } });
  }
  const { results } = await env.DB.prepare('SELECT * FROM players ORDER BY copy DESC, last_seen DESC LIMIT 2000').all();
  const when = t => new Date(t).toISOString().slice(0, 16).replace('T', ' ');
  const rows = results
    .map(
      p =>
        `<tr><td>${p.copy === 'dev' ? 'DEV' : 'game'}</td><td>${esc(p.name || '(no name)')}${p.name && !nameOk(p.name) ? ' <em>(filtered)</em>' : ''}</td>` +
        `<td>${esc(shownName(p.name, p.id))}</td><td>${p.flights}</td><td>${when(p.first_seen)}</td><td>${when(p.last_seen)}</td><td>${esc(p.build)}</td>` +
        `<td><form method="post" action="/admin"><input type="hidden" name="id" value="${esc(p.id)}"><input type="hidden" name="copy" value="${esc(p.copy)}">` +
        `<input type="hidden" name="hidden" value="${p.hidden ? 0 : 1}"><button>${p.hidden ? 'Show again' : 'Hide'}</button></form></td></tr>`
    )
    .join('');
  const n = copy => results.filter(p => p.copy === copy).length;
  return new Response(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Sink or Soar pilots</title>' +
      '<style>body{font:15px system-ui,sans-serif;margin:16px}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:4px 8px;text-align:left}form{margin:0}div{overflow:auto}</style>' +
      `<h1>Who has played</h1><p>${n('main')} on the game, ${n('dev')} on the DEV page. Times are UTC.</p>` +
      `<div><table><tr><th>Where<th>Name typed<th>Listed as<th>Flights<th>First seen<th>Last seen<th>Build<th>Scoreboard</tr>${rows}</table></div>`,
    { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'DENY' } }
  );
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url),
      now = Date.now();
    if (url.pathname === '/admin') return admin(request, url, env);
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
