/* One career on several devices: a Cloudflare Worker with a D1 database (schema.sql, binding DB). See README.md beside this file.
   Every request is a POST with JSON. A device that is linked holds a key (token), which opens the one career.
     /create  { copy, kind, data }                        a new shared career: { token, rev }
     /code    { token }                                   a code for the next device: { code, until }
     /join    { code, copy }                              the device that types it: { token, rev, kind, data }. The code is used up
     /sync    { token, rev, kind, data?, over? }          save (data) and hear of newer saves: { rev, devices }, or, when another device saved
                                                          since rev, that save: { rev, devices, over, kind, data }, and nothing is stored
     /leave   { token }                                   unlink a device. After the last one the career is deleted here
   The game's side: src/services/career-link.js. */
const ORIGINS = ['https://sinkorsoar.com', 'https://www.sinkorsoar.com', 'https://qwerter49.github.io'],
  COPIES = ['main', 'dev', 'test'],
  LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ', // (no I, L or O, which look like others)
  CODE_LENGTH = 8,
  CODE_TIME = 15 * 60000, // ms a code can be typed
  MOST = 200000, // characters of one career
  NEW_PER_DAY = 300; // new careers a day, so that a script can't fill the database

const bytes = n => crypto.getRandomValues(new Uint8Array(n)),
  hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join(''),
  idOf = async token => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)))),
  isToken = t => /^[0-9a-f]{64}$/.test(t),
  kindOf = k => (k === 'phone' ? 'phone' : 'pc');
function newCode() {
  let code = '';
  // (bytes past the last whole round of letters are thrown away, so that every letter is as likely)
  while (code.length < CODE_LENGTH) for (const b of bytes(16)) if (b < 230 && code.length < CODE_LENGTH) code += LETTERS[b % 23];
  return code;
}
// The saves as text, or null when they are not { key: text }, or too many
function packed(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  if (Object.entries(data).some(([k, v]) => k.length > 100 || typeof v !== 'string')) return null;
  const text = JSON.stringify(data);
  return text.length <= MOST ? text : null;
}

const JOBS = {
  async '/create'(m, db, now) {
    const data = packed(m.data);
    if (!COPIES.includes(m.copy) || !data) return { status: 400 };
    const { n } = await db
      .prepare('SELECT COUNT(*) AS n FROM careers WHERE created > ?1')
      .bind(now - 86400000)
      .first();
    if (n >= NEW_PER_DAY) return { status: 429 };
    const token = hex(bytes(32));
    await db
      .prepare('INSERT INTO careers (id, copy, rev, kind, data, created, saved) VALUES (?1, ?2, 1, ?3, ?4, ?5, ?5)')
      .bind(await idOf(token), m.copy, kindOf(m.kind), data, now)
      .run();
    return { status: 200, body: { token, rev: 1 } };
  },

  async '/code'(m, db, now) {
    if (!isToken(m.token)) return { status: 400 };
    const row = await db
      .prepare('SELECT rev FROM careers WHERE id = ?1')
      .bind(await idOf(m.token))
      .first();
    if (!row) return { status: 404 };
    const code = newCode(),
      until = now + CODE_TIME;
    // (one code at a time for a career)
    await db.prepare('DELETE FROM codes WHERE until < ?1 OR token = ?2').bind(now, m.token).run();
    await db.prepare('INSERT INTO codes (code, token, until) VALUES (?1, ?2, ?3)').bind(code, m.token, until).run();
    return { status: 200, body: { code, until } };
  },

  async '/join'(m, db, now) {
    const code = String(m.code || '')
      .toUpperCase()
      .replace(/[^A-Z]/g, '');
    if (code.length !== CODE_LENGTH) return { status: 404 };
    const hit = await db.prepare('SELECT token FROM codes WHERE code = ?1 AND until > ?2').bind(code, now).first();
    if (!hit) return { status: 404 };
    const id = await idOf(hit.token),
      row = await db.prepare('SELECT copy, rev, kind, data FROM careers WHERE id = ?1').bind(id).first();
    if (!row || row.copy !== m.copy) return { status: 404 };
    // (two devices at the same moment: only the one that takes the code away gets in)
    const used = await db.prepare('DELETE FROM codes WHERE code = ?1').bind(code).run();
    if (!used.meta.changes) return { status: 404 };
    await db.prepare('UPDATE careers SET devices = devices + 1 WHERE id = ?1').bind(id).run();
    return { status: 200, body: { token: hit.token, rev: row.rev, kind: row.kind, data: JSON.parse(row.data) } };
  },

  async '/sync'(m, db, now) {
    if (!isToken(m.token) || !Number.isInteger(m.rev)) return { status: 400 };
    const id = await idOf(m.token);
    if (m.data !== undefined) {
      const data = packed(m.data);
      if (!data) return { status: 400 };
      // (only on top of the save this device has seen: two devices can't overwrite each other)
      const r = await db
        .prepare(
          'UPDATE careers SET data = ?3, kind = ?4, saved = ?5, over = CASE WHEN ?6 = 1 THEN rev + 1 ELSE over END, rev = rev + 1 WHERE id = ?1 AND rev = ?2'
        )
        .bind(id, m.rev, data, kindOf(m.kind), now, m.over ? 1 : 0)
        .run();
      if (r.meta.changes) {
        const { devices } = await db.prepare('SELECT devices FROM careers WHERE id = ?1').bind(id).first();
        return { status: 200, body: { rev: m.rev + 1, devices } };
      }
    }
    const row = await db.prepare('SELECT rev, over, kind, devices, data FROM careers WHERE id = ?1').bind(id).first();
    if (!row) return { status: 404 };
    if (row.rev === m.rev) return { status: 200, body: { rev: row.rev, devices: row.devices } };
    return { status: 200, body: { ...row, data: JSON.parse(row.data) } };
  },

  async '/leave'(m, db) {
    if (!isToken(m.token)) return { status: 400 };
    const id = await idOf(m.token);
    await db.prepare('UPDATE careers SET devices = devices - 1 WHERE id = ?1').bind(id).run();
    const gone = await db.prepare('DELETE FROM careers WHERE id = ?1 AND devices < 1').bind(id).run();
    if (gone.meta.changes) await db.prepare('DELETE FROM codes WHERE token = ?1').bind(m.token).run();
    return { status: 200, body: {} };
  }
};

export default {
  async fetch(request, env) {
    const origin = request.headers.get('origin'),
      ok = origin && (ORIGINS.includes(origin) || origin === env.TEST_ORIGIN),
      headers = { 'cache-control': 'no-store', ...(ok ? { 'access-control-allow-origin': origin, vary: 'origin' } : {}) },
      none = status => new Response(null, { status, headers }),
      { pathname } = new URL(request.url);
    if (request.method === 'OPTIONS') return none(204);
    if (request.method !== 'POST' || !Object.hasOwn(JOBS, pathname)) return none(404);
    if (!ok) return none(403);
    // Tries from one address: Cloudflare counts them, nothing about the address is written down
    const from = request.headers.get('cf-connecting-ip') || '';
    const limit = pathname === '/join' || pathname === '/create' ? env.FEW : env.MANY;
    if (limit && !(await limit.limit({ key: pathname + from })).success) return none(429);
    let m;
    try {
      const text = await request.text();
      if (text.length > MOST * 2) return none(413);
      m = JSON.parse(text);
    } catch (e) {
      return none(400);
    }
    if (!m || typeof m !== 'object') return none(400);
    const out = await JOBS[pathname](m, env.DB, Date.now());
    return out.body ? Response.json(out.body, { status: out.status, headers }) : none(out.status);
  }
};
