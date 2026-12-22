/* Ground Horny: ghost racer. Records a race at 4 samples per second (time, position, rotation)
   plus the time at each gate, packs it as base64 Float32 so it fits in local storage and on the
   scoreboard, and plays a see-through glider back alongside you.
   Uses: util/util.js.
   Used by: sim/scoring.js, ui/menus.js, ui/scoreboard-ui.js.
*/
(function () {
  'use strict';
  const G = (SW.ghost = { active: null });
  const HZ = 4,
    STRIDE = 8;
  let rec = [],
    recGates = [],
    lastT = -1;

  function toB64(buf) {
    const bytes = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function fromB64(str) {
    const s = atob(str),
      bytes = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
    return new Float32Array(bytes.buffer);
  }

  G.start = () => {
    rec = [];
    recGates = [];
    lastT = -1;
  };
  G.record = (t, S) => {
    if (t - lastT < 1 / HZ) return;
    lastT = t;
    rec.push(t, S.pos.x, S.pos.y, S.pos.z, S.q.x, S.q.y, S.q.z, S.q.w);
  };
  G.gate = t => recGates.push(Math.round(t * 100) / 100);
  G.pack = () => ({ d: toB64(new Float32Array(rec).buffer), g: recGates.slice() });
  // Accepts a packed ghost from storage or the scoreboard; returns null if it is malformed.
  G.unpack = o => {
    try {
      if (!o || typeof o.d !== 'string') return null;
      const d = fromB64(o.d);
      if (d.length < STRIDE * 2 || d.length % STRIDE) return null;
      return { d, g: Array.isArray(o.g) ? o.g.filter(x => typeof x === 'number') : [] };
    } catch (e) {
      return null;
    }
  };
  G.use = (ghost, name) => {
    G.active = ghost ? { ...ghost, name: name || 'Your best' } : null;
  };

  // Writes the ghost's pose at time t into pos/quat. Returns false once the ghost has finished.
  G.pose = (t, pos, quat, tmpQ) => {
    const a = G.active;
    if (!a) return false;
    const d = a.d,
      n = d.length / STRIDE;
    if (t >= d[(n - 1) * STRIDE]) return false;
    let lo = 0,
      hi = n - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (d[m * STRIDE] > t) hi = m;
      else lo = m;
    }
    const i = lo * STRIDE,
      j = hi * STRIDE,
      f = Math.min(1, Math.max(0, (t - d[i]) / (d[j] - d[i] || 1)));
    pos.set(d[i + 1] + (d[j + 1] - d[i + 1]) * f, d[i + 2] + (d[j + 2] - d[i + 2]) * f, d[i + 3] + (d[j + 3] - d[i + 3]) * f);
    quat.set(d[i + 4], d[i + 5], d[i + 6], d[i + 7]);
    tmpQ.set(d[j + 4], d[j + 5], d[j + 6], d[j + 7]);
    quat.slerp(tmpQ, f);
    return true;
  };
  G.gateTime = i => (G.active && G.active.g[i] != null ? G.active.g[i] : null);
})();
