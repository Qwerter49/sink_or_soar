/* The shared scoreboard's side in the game: a random id for this device, what is sent to the server (tools/scores/worker.js) and what is asked of it.
     SW.online.on()           is there a shared scoreboard here? Only with SW_FEATURES.online, a server address, and on the game's own web addresses
     SW.online.visit()        the game was opened
     SW.online.flight(f)      a flight ended: f = { site, air (s), dist (m), comp (points), aero (points), log }; no site for one on no board
     SW.online.left(log)      a flight was left before its end (services/flight-log.js makes the records)
     SW.online.top(board, period)   Promise of [{ name, value, site, at, you }] ('time' 'dist' 'comp' 'aero'; 'all' or 'week')
     SW.online.sharing() / share(yes)   the player's own switch: off, and nothing is sent
   A flight that could not be sent waits in the saves and goes with the next one. Nothing here ever holds up or breaks a flight.
   Uses: util/util.js (SW.FEAT), app/shared.js (store), ui/scoreboard-ui.js (SW.pilot), app/version.js (SW_BUILD).
   Used by: ui/scoreboard-ui.js. */
'use strict';
(() => {
  const SCORES_URL = 'https://sinkorsoar-scores.sinkorsoar.workers.dev', // the Worker's address, without a slash at the end (tools/scores/README.md)
    HOSTS = ['sinkorsoar.com', 'www.sinkorsoar.com', 'qwerter49.github.io'],
    WAITING = 20; // flights kept while the server can't be reached
  // (a page or a test can point somewhere else; otherwise a copy run from a PC or a test never writes to the real board)
  const url = () => window.SW_SCORES_URL || (typeof location !== 'undefined' && HOSTS.includes(location.hostname) ? SCORES_URL : '');
  const testing = () => typeof sessionStorage !== 'undefined' && !!sessionStorage.getItem('sw.testdrive'); // (TEST CHANGES: src/testdrive)
  const copy = () => (typeof location !== 'undefined' && location.pathname.includes('/dev/') ? 'dev' : 'main');
  const sharing = () => store.get('share') !== '0';
  const on = () => !!(SW.FEAT.online && url() && typeof fetch === 'function');

  function playerId() {
    let id = store.get('playerId');
    if (!/^[0-9a-f]{32}$/.test(id || '')) {
      id = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
      store.set('playerId', id);
    }
    return id;
  }
  const waiting = () => {
    try {
      return JSON.parse(store.get('outbox')) || [];
    } catch (e) {
      return [];
    }
  };
  async function post(flight, log) {
    const body = { player: playerId(), copy: copy(), name: SW.pilot.name(), build: String(window.SW_BUILD.n) };
    if (flight) body.flight = flight;
    if (log) body.log = log;
    // (plain text, so the browser sends it without asking the server first)
    const r = await fetch(url() + '/report', {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body: JSON.stringify(body),
      keepalive: true
    });
    if (r.status >= 500 || r.status === 429) throw new Error('later'); // (anything else refused would be refused again)
    return r.ok ? r.json() : null;
  }
  let queue = Promise.resolve();
  // The flights that wait, oldest first; one that fails stays with all behind it.
  async function flush() {
    for (let list = waiting(); list.length; list = waiting()) {
      const { at, log, left, ...f } = list[0],
        ago = Math.round((Date.now() - at) / 1000);
      if (ago > 60) f.ago = ago;
      await post(left ? null : f, log && (ago > 60 ? { ...log, ago } : log));
      store.set('outbox', JSON.stringify(waiting().slice(1)));
    }
  }
  const send = job => (queue = queue.then(job).catch(() => {}));
  function keep(item) {
    if (!on() || !sharing() || testing()) return queue;
    store.set('outbox', JSON.stringify([...waiting(), { ...item, at: Date.now() }].slice(-WAITING)));
    return send(flush);
  }

  SW.online = {
    on,
    sharing,
    share(yes) {
      store.set('share', yes ? '1' : '0');
      if (!yes) store.set('outbox', '[]');
      else SW.online.visit();
    },
    visit() {
      if (!on() || !sharing() || testing()) return queue;
      return send(async () => {
        await post(null);
        await flush();
      });
    },
    flight: keep,
    // A flight left before its end: its record only, and it is not counted as a flight that ended
    left: log => keep({ left: true, log }),
    async top(board, period) {
      await queue; // (the flight just flown is on the list)
      const r = await fetch(`${url()}/top?board=${board}&period=${period}&copy=${copy()}&player=${sharing() ? playerId() : ''}`);
      if (!r.ok) throw new Error('scoreboard ' + r.status);
      return (await r.json()).rows;
    }
  };
})();
