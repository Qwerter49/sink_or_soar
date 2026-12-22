/* The milk run's own map ("rebuilt to be optimised and not made bigger than needed for the route to and from. Also the
   terrain the full length of the route should as closely mimic the real life terrain as possible").
   On the milk run (and only then) the ground within 5 km of both routes is the real 40 m corridor scan (milk-map-data.js, ~0.9 MB, fetched
   the first time a milk run is picked, never for other flights) in place of the region's 150 m ground and Lookout's 100 m grid; Lookout's
   30 m boxes and Henson's own scan stay at the two ends. Outside the corridor the streamed tiles stop at 320 m cells (the far horizon only).
   The world is rebuilt when the milk run is picked or left (menus.js pickMode), since trees, canopy and height caches sit on the ground.
   Lookout's height (regionH / realH100) and land cover ask SW.milkMap.h / .cover first; Henson's uses Lookout's ground outside its box.
   Uses: util/util.js, world/worlds/milk-run.js.
   Used by: world/worlds/lookout.js, world/worlds/milk-run.js, ui/menus.js, app/main-loop.js.
*/
(function () {
  'use strict';
  const MM = (SW.milkMap = { on: false, ready: false, h: () => NaN, cover: () => -1, fine: () => true });
  let D = null,
    Hh = null,
    Lc = null;
  function decode() {
    D = SW.milkMapData;
    const NA = D.na,
      NC = D.nc,
      bin = t => {
        const b = atob(t),
          o = new Uint8Array(b.length);
        for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i);
        return o;
      };
    const rb = bin(D.rows),
      rows = new Uint16Array(rb.buffer, 0, rb.length >> 1),
      hb = bin(D.h),
      lb = bin(D.lc);
    Hh = new Int16Array(NA * NC).fill(-32768);
    Lc = new Uint8Array(NA * NC);
    let p = 0,
      n = 0;
    for (let j = 0; j < NC; j++) {
      const i0 = rows[2 * j],
        cnt = rows[2 * j + 1];
      for (let i = i0; i < i0 + cnt; i++) {
        const k = j * NA + i,
          l = i > 0 && Hh[k - 1] !== -32768 ? Hh[k - 1] : null,
          u = j > 0 && Hh[k - NA] !== -32768 ? Hh[k - NA] : null;
        const ul = l !== null && u !== null && Hh[k - NA - 1] !== -32768 ? Hh[k - NA - 1] : null;
        const pr = ul !== null ? l + u - ul : l !== null ? l : u !== null ? u : 0;
        let d = hb[p++];
        if (d > 127) d -= 256;
        Hh[k] = d === -128 ? hb[p++] | (hb[p++] << 8) : pr + d;
        Lc[k] = (lb[n >> 2] >> ((n & 3) * 2)) & 3;
        n++;
      }
    }
    SW.milkMapData = null;
    delete D.rows;
    delete D.h;
    delete D.lc; // (decoded: let the text go)
  }
  // Ground height in Lookout's real frame (a, c): the corridor's, or NaN outside it.
  function h(a, c) {
    const fx = (a - D.a0) / D.step,
      fz = (c - D.c0) / D.step;
    if (!(fx >= 0 && fz >= 0 && fx < D.na - 1 && fz < D.nc - 1)) return NaN;
    const ix = fx | 0,
      iz = fz | 0,
      k = iz * D.na + ix,
      a0 = Hh[k],
      a1 = Hh[k + 1],
      b0 = Hh[k + D.na],
      b1 = Hh[k + D.na + 1];
    if (a0 === -32768 || a1 === -32768 || b0 === -32768 || b1 === -32768) return NaN;
    const tx = fx - ix,
      tz = fz - iz;
    return 0.5 * ((a0 + (a1 - a0) * tx) * (1 - tz) + (b0 + (b1 - b0) * tx) * tz);
  }
  function cover(ia, ic) {
    // a 40 m cell's land cover, or -1 outside
    if (ia < 0 || ic < 0 || ia >= D.na || ic >= D.nc) return -1;
    const k = ic * D.na + ia;
    return Hh[k] === -32768 ? -1 : Lc[k];
  }
  let lines = null; // (the routes, kept: tiles ask every frame)
  // Is a streamed tile (in Lookout's game frame) worth detail? Within the corridor plus a margin; the lines come from the milk run.
  function fine(x0, z0, s) {
    const cx = x0 + s / 2,
      cz = z0 + s / 2,
      R = D.r + 2500 + s * 0.71;
    if (!lines) lines = SW.milkRun && SW.milkRun.lines ? SW.milkRun.lines() : [];
    for (const l of lines)
      for (let i = 1; i < l.length; i++) {
        const a = l[i - 1],
          b = l[i],
          dx = b.x - a.x,
          dz = b.z - a.z,
          t = Math.max(0, Math.min(1, ((cx - a.x) * dx + (cz - a.z) * dz) / (dx * dx + dz * dz)));
        if (Math.hypot(cx - a.x - t * dx, cz - a.z - t * dz) < R) return true;
      }
    return false;
  }
  // want(on, done): switch the corridor on or off; the first time on, fetch the data (a script next to this one) and decode it first.
  let loading = null;
  MM.want = (on, done) => {
    if (!on) {
      MM.on = false;
      done && done();
      return;
    }
    lines = null;
    if (MM.ready) {
      MM.on = true;
      done && done();
      return;
    }
    if (!loading)
      loading = new Promise((res, rej) => {
        if (SW.milkMapData) return res();
        const s = document.createElement('script');
        s.src = 'src/world/worlds/milk-map-data.js';
        s.onload = () => res();
        s.onerror = rej;
        document.head.appendChild(s);
      }).then(() => {
        decode();
        Object.assign(MM, { ready: true, h, cover, fine, step: D.step, a0: D.a0, c0: D.c0 });
      });
    loading.then(
      () => {
        MM.on = true;
        done && done();
      },
      e => {
        console.warn('milk run map: data did not load', e);
        loading = null;
        done && done();
      }
    );
  };
})();
