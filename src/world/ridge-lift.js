/* Ridge lift from the terrain itself ("any ridge getting the right amount of sun and wind hitting into its side should
   produce some amount of ridge lift, more dramatic the larger the ridge ... not just Lookout ... especially the milk runs"; then "rotor on the
   leeside of ridges as well as in the wind shadow on flat plateaus on top of ridges").
   One system for every slope in a world (Lookout, Henson's and the milk run between them), replacing the hand-drawn brow bands:
   - The ground is read lazily on a 100 m grid in 3.2 km tiles (only near where something asks for lift), cached per world build. Each cell
     keeps its slope vector, its crest height (highest ground within 600 m), its relief (crest over the lowest ground within 2 km) and how
     hard the sun bakes it (slope toward the sun x land cover).
   - Lift = wind blowing up the slope (into the face) x slope (squared below STEEP, so gentle slopes make much less) x a size curve (relief: a 60 m knoll makes a weak low bubble, a 400 m face like
     Lookout the full band) x the sun factor. The face's lift is spread along the wind: it reaches out in front of the face (further in
     stronger wind and in front of bigger ridges) and carries a little way back over the top.
   - The band tops out above the crest by a share of the relief that grows with the wind.
   - Sun: sunny faces work a bit better, shaded ones a bit worse, and a sun-baked face gives a little upslope lift even in light wind.
   - Lee: where the wind blows down the slope the air sinks and churns (rotor), and behind a windward brow the flat top sits in its wind
     shadow: rough air low over the plateau, the bigger the face and the stronger the wind the further back.
   make(opts) per world, in that world's frame (call it inside build so a rebuild starts a fresh cache):
     opts.height(x, z)  ground height (the world's composite height, so it covers the joined map and the milk run's corridor)
     opts.xCompass      compass bearing of the frame's +x axis (z is +90); for the sun
     opts.sun()         { az, elev } in degrees (compass), or null
     opts.cover(x, z)   forest cover 0..1 (open ground heats better), optional
     opts.share(x, z)   this world's share of the air at (x, z) on the joined map (the engine blends the two sites), optional
     opts.faceK(x, z)   extra multiplier on a face's lift (Lookout: wooded stretches of brow with no rock make less), optional
   Returns { lift(P), turb(P), info(P) }. lift adds to SW.liftDbg.ridge for the dev viewer and audits.
   Uses: util/util.js, world/engine-world.js, sim/wind.js, dev/dev-tools.js.
   Used by: world/worlds/lookout.js, world/worlds/hensons.js, sim/wind.js.
*/
(function () {
  'use strict';
  const { clamp, lerp, smooth } = SW.util;
  const CELL = 100,
    TN = 32,
    TS = CELL * TN,
    RB = 20,
    RT = 6; // RB: cells to look for the valley floor (2 km); RT: for the crest (600 m)
  // The tune (calibrated 2026-12-18 to the old Lookout brow: High ~1.5 m/s from 70 m behind the cliff to 40 m out, ~1 m/s 100 m out, gone by
  // ~300 m out, top between 80 and 150 m over the rim; Medium ~2/3, Weak ~1/3).
  // Every number here can be changed live from the browser console as SW.ridgeTune.<NAME> (dev screen experiments).
  const T = (SW.ridgeTune = {
    // Strength
    K: 1.9, // lift, m/s, per (m/s of wind into the face x slope). Raise for stronger ridge lift everywhere.
    MAX: 3.0, // m/s: the most ridge lift anywhere
    WREF: 6.0, // m/s: the wind called "full" (High); wf = wind / WREF
    REF_RELIEF: 400, // m: a Lookout-sized ridge; smaller ridges give proportionally less (sizeK)
    // Where the lift band sits
    REACH0: 50, // m: how far out in front of the face the lift spreads, plus...
    REACH_W: 90, // ...this much more in a full wind...
    REACH_R: 0.22, // ...plus this fraction of the ridge's relief
    BACK0: 45, // m: how far back over the top the lift carries, plus...
    BACK_R: 0.12, // ...this fraction of the relief
    TOP0: 0.12, // band ceiling over the crest = relief x (TOP0 + TOP_W x wf)
    TOP_W: 0.65,
    FRONT: 0.6, // share of a face's lift spread out in front (the rest carries back over the top)
    // Slope
    FMAX: 0.4, // rise per metre (~22 deg): a steeper face adds no more lift (the flow breaks away)
    STEEP: 0.35, // rise per metre (~19 deg): below this the lift falls off as slope^2 (gentle slopes work much less)
    // Sun
    SUN_K: 0.5, // how much the sun on a face bends its lift (0 = none, 1 = fully)
    ANA: 2.0, // m/s per unit slope: upslope (anabatic) lift on a fully sun-baked face, in any wind
    // Lee and rotor. Behind the crest the air curls over into sink and a churning rotor, roughest at its edge and much worse as the wind
    // picks up; at the foot of a steep face the flow breaks away into a bubble of dead, rough air, so the lift band starts up the face.
    LEE: 0.55, // lee sink per unit of lift on the windward side
    ROTOR: 2.6, // turbulence in the lee rotor, x the wind's own turbulence
    SHADOW: 2.4, // turbulence in the wind shadow over a plateau, x the wind's own turbulence
    BASE: 0.5, // sink in the bubble at the foot of a steep face (x K x wind)
    BASE_CUT: 0.7, // share of the face's lift the foot bubble kills
    BASE_T: 3.0, // turbulence in the foot bubble
    LEE_FAR: 1.0, // how far back the lee rotor reaches (x relief, grows with wind)
    LEE_SINK: 0.3, // sink in the far lee rotor, m/s per m/s of wind
    JOLT: 1.0 // rotor hits (sudden drops, bank and pitch kicks: src/sim/wind.js); 0 turns them off
  });
  const sizeK = rel => smooth(15, 110, rel) * Math.min(1.25, Math.sqrt(Math.max(0, rel) / T.REF_RELIEF));
  // offsets along the wind (m, + = downwind of the point) and their share; scaled each call by reach (front) and back
  const SF = [0, 0.25, 0.55, 0.95, 1.5, 2.3],
    SB = [0.35, 0.8, 1.4, 2.2];

  function make(opts) {
    const Hc = new Map(),
      Dc = new Map(); // height tiles, derived tiles
    const key = (i, j) => i * 100003 + j;
    function hTile(ti, tj) {
      const k = key(ti, tj);
      let t = Hc.get(k);
      if (t) return t;
      t = new Float32Array(TN * TN);
      const x0 = ti * TS,
        z0 = tj * TS;
      for (let b = 0; b < TN; b++) for (let a = 0; a < TN; a++) t[b * TN + a] = opts.height(x0 + a * CELL, z0 + b * CELL);
      Hc.set(k, t);
      return t;
    }
    const hCell = (i, j) => {
      const ti = Math.floor(i / TN),
        tj = Math.floor(j / TN);
      return hTile(ti, tj)[(j - tj * TN) * TN + (i - ti * TN)];
    };
    const sunV = { x: 0, y: 1, z: 0 };
    function sunVec() {
      const s = opts.sun && opts.sun();
      if (!s) {
        sunV.x = 0;
        sunV.y = 1;
        sunV.z = 0;
        return sunV;
      }
      const a = ((s.az - (opts.xCompass || 0)) * Math.PI) / 180,
        e = (Math.max(5, s.elev) * Math.PI) / 180;
      sunV.x = Math.cos(a) * Math.cos(e);
      sunV.z = Math.sin(a) * Math.cos(e);
      sunV.y = Math.sin(e);
      return sunV;
    }
    // derived tile: per cell gx, gz (slope, rise per metre), top (crest), rel (relief), sun (heat factor around 1)
    function dTile(ti, tj) {
      const k = key(ti, tj);
      let d = Dc.get(k);
      if (d) return d;
      const M = RB,
        W = TN + 2 * M,
        i0 = ti * TN - M,
        j0 = tj * TN - M,
        h = new Float32Array(W * W);
      for (let b = 0; b < W; b++) for (let a = 0; a < W; a++) h[b * W + a] = hCell(i0 + a, j0 + b);
      const filt = (src, r, isMin) => {
        // separable min/max over a square of radius r (van Herk / Gil-Werman: a few steps per cell whatever r)
        const n = W,
          w = 2 * r + 1,
          L = n + 2 * r,
          pad = isMin ? 1e9 : -1e9,
          g = new Float32Array(L),
          hh = new Float32Array(L),
          line = new Float32Array(L);
        const tmp = new Float32Array(W * W),
          out = new Float32Array(W * W);
        const run = (get, put) => {
          for (let i = 0; i < L; i++) line[i] = i < r || i >= n + r ? pad : get(i - r);
          for (let i = 0; i < L; i++) g[i] = i % w === 0 ? line[i] : isMin ? Math.min(g[i - 1], line[i]) : Math.max(g[i - 1], line[i]);
          for (let i = L - 1; i >= 0; i--)
            hh[i] = i === L - 1 || (i + 1) % w === 0 ? line[i] : isMin ? Math.min(hh[i + 1], line[i]) : Math.max(hh[i + 1], line[i]);
          for (let i = 0; i < n; i++) {
            const a = hh[i],
              b = g[i + 2 * r];
            put(i, isMin ? Math.min(a, b) : Math.max(a, b));
          }
        };
        for (let b = 0; b < W; b++)
          run(
            i => src[b * W + i],
            (i, v) => {
              tmp[b * W + i] = v;
            }
          );
        for (let a = 0; a < W; a++)
          run(
            i => tmp[i * W + a],
            (i, v) => {
              out[i * W + a] = v;
            }
          );
        return out;
      };
      const lo = filt(h, RB, true),
        hi = filt(h, RT, false),
        sv = sunVec();
      d = {
        h: new Float32Array(TN * TN),
        gx: new Float32Array(TN * TN),
        gz: new Float32Array(TN * TN),
        top: new Float32Array(TN * TN),
        rel: new Float32Array(TN * TN),
        sun: new Float32Array(TN * TN)
      };
      for (let b = 0; b < TN; b++)
        for (let a = 0; a < TN; a++) {
          const A = a + M,
            B = b + M,
            o = b * TN + a,
            at = (p, q) => h[q * W + p];
          const gx = (at(A + 1, B) - at(A - 1, B)) / (2 * CELL),
            gz = (at(A, B + 1) - at(A, B - 1)) / (2 * CELL);
          d.h[o] = at(A, B);
          d.gx[o] = gx;
          d.gz[o] = gz;
          d.top[o] = hi[B * W + A];
          d.rel[o] = hi[B * W + A] - lo[B * W + A];
          const n = 1 / Math.sqrt(1 + gx * gx + gz * gz),
            cosI = Math.max(0, (-gx * sv.x + sv.y - gz * sv.z) * n);
          const x = (i0 + A) * CELL,
            z = (j0 + B) * CELL,
            cov = opts.cover ? clamp(opts.cover(x, z), 0, 1) : 0.6;
          d.sun[o] = (cosI / Math.max(0.2, sv.y)) * lerp(1.12, 0.95, cov); // 1 = flat ground in that sun; >1 faces the sun, <1 shaded
        }
      Dc.set(k, d);
      return d;
    }
    // bilinear sample of the derived field at (x, z) into s
    const s = { h: 0, gx: 0, gz: 0, top: 0, rel: 0, sun: 1 };
    function sample(x, z) {
      const fx = x / CELL,
        fz = z / CELL,
        i = Math.floor(fx),
        j = Math.floor(fz),
        u = fx - i,
        v = fz - j;
      s.h = s.gx = s.gz = s.top = s.rel = s.sun = 0;
      for (let q = 0; q < 4; q++) {
        const ii = i + (q & 1),
          jj = j + (q >> 1),
          w = (q & 1 ? u : 1 - u) * (q >> 1 ? v : 1 - v);
        if (w <= 0) continue;
        const ti = Math.floor(ii / TN),
          tj = Math.floor(jj / TN),
          d = dTile(ti, tj),
          o = (jj - tj * TN) * TN + (ii - ti * TN);
        s.h += w * d.h[o];
        s.gx += w * d.gx[o];
        s.gz += w * d.gz[o];
        s.top += w * d.top[o];
        s.rel += w * d.rel[o];
        s.sun += w * d.sun[o];
      }
      return s;
    }
    const wv = { x: 0, z: 0, speed: 0 },
      wm = { x: 0, z: 0, speed: 0 };
    const cc = { top: 0, rel: 0, gx: 0, gz: 0 };
    const r = { lift: 0, sink: 0, ceil: 0, wf: 0, rel: 0, shadow: 0, lee: 0, ana: 0, base: 0, rot: 0 };
    let cX = NaN,
      cY = 0,
      cZ = 0,
      cT = 0; // the last point asked about: lift and turbulence ask for the same point each frame, so the second is free
    // The whole air picture at P (lift, lee sink, rotor) in one pass over the samples along the wind.
    function info(P) {
      const W = SW.wind;
      if (P.x === cX && P.y === cY && P.z === cZ && W && W.t === cT) return r;
      cX = P.x;
      cY = P.y;
      cZ = P.z;
      cT = W ? W.t : 0;
      r.lift = r.sink = r.shadow = r.lee = r.ana = r.base = r.rot = 0;
      r.ceil = -1e9;
      r.wf = 0;
      r.rel = 0;
      if (!W || !W.at) return r;
      const c0 = sample(P.x, P.z),
        c = cc;
      c.top = c0.top;
      c.rel = c0.rel;
      c.gx = c0.gx;
      c.gz = c0.gz;
      const yRef = Math.max(c.top, P.y - 150); // (copy: sample() reuses its object)
      const g = W.at(yRef, wv),
        m = W.mean(yRef, wm),
        sp = m.speed + 0.35 * (g.speed - m.speed); // the steady wind plus a third of the gusts
      const anaOn = opts.sun ? 1 : 0;
      if (sp < 0.05 && !anaOn) return r;
      const dx = sp > 0.05 ? g.x / Math.max(0.01, g.speed) : 0,
        dz = sp > 0.05 ? g.z / Math.max(0.01, g.speed) : 0,
        wf = clamp(sp / T.WREF, 0, 1.4);
      r.wf = wf;
      // spread lengths depend on the relief around: use the bigger of here and the crest
      const rel0 = c.rel,
        reach = T.REACH0 + T.REACH_W * wf + T.REACH_R * rel0,
        back = T.BACK0 + T.BACK_R * rel0;
      const fade = (25 + 55 * wf) * clamp(rel0 / T.REF_RELIEF, 0.3, 1.2);
      const { up, upCeil, upW, down, ana, base } = scanAlongWind(P, dx, dz, wf, reach, back, fade, anaOn);
      let shadow = 0;
      const fh = dx * c.gx + dz * c.gz; // (on the windward face itself there is no shadow: only once over the top)
      shadow = plateauShadow(P, dx, dz, sp, fh, rel0); // plateau wind shadow
      const lee2 = farLeeRotor(P, dx, dz, sp, wf); // the lee rotor further back
      r.rel = rel0;
      if (upW > 0) {
        r.ceil = upCeil;
        r.lift = Math.min(T.MAX, T.K * sp * up);
      }
      if (base > 0) {
        r.base = Math.min(1, base * 4);
        r.lift *= 1 - T.BASE_CUT * r.base;
        r.sink += T.BASE * T.K * sp * base;
      }
      if (anaOn) {
        const ceilA = c.top + 0.25 * rel0;
        r.ana = T.ANA * ana * (1 - 0.5 * Math.min(1, wf)) * smooth(ceilA, ceilA - 60, P.y);
        r.lift += r.ana;
      }
      if (down > 0) {
        const ceilL = c.top + 0.4 * rel0;
        r.sink = T.LEE * T.K * sp * down * smooth(ceilL, ceilL - 80, P.y);
        r.lee = Math.min(1, down * 4) * smooth(ceilL, ceilL - 80, P.y);
      }
      // shadow is felt low over the top: within ~0.4 x relief of the ground
      if (shadow > 0) {
        const agl = P.y - opts.height(P.x, P.z);
        shadow *= smooth(0.12, 0.02, fh) * smooth(0.45 * Math.max(120, rel0), 0.1 * Math.max(120, rel0), agl);
      }
      r.shadow = shadow;
      if (lee2 > 0) {
        r.lee = Math.max(r.lee, lee2);
        r.sink += T.LEE_SINK * sp * lee2;
      }
      // how hard the rotor hits: grows faster than the wind (light winds barely, strong winds hard)
      r.rot = Math.min(1.3, Math.pow(wf, 1.5) * (r.lee + 1.1 * r.base + 0.4 * r.shadow));
      return r;
    }
    /* Walk the ground along the wind through P: ahead of P (offsets > 0, the faces the wind blows P toward) and behind it (offsets < 0).
       Each sample adds, weighted (wF ahead, wB behind, T.FRONT splits the two): up (lift from faces the wind blows into), upCeil (how
       high that lift reaches), down (lee faces falling away from the wind), ana (upslope flow on sun-heated faces) and base (the dead
       air at the foot of a steep face). dx, dz: the wind's direction; wf: wind as a fraction of High; reach / back: how far to look, m. */
    function scanAlongWind(P, dx, dz, wf, reach, back, fade, anaOn) {
      const acc = { up: 0, upCeil: -1e9, upW: 0, down: 0, downW: 0, ana: 0, base: 0 };
      const one = (off, w) => {
        const q = sample(P.x + dx * off, P.z + dz * off),
          fr = dx * q.gx + dz * q.gz;
        // a steep face ahead (past ~22 deg) and you down in its lower third: the reversed bubble at its foot
        if (off >= 0 && fr > 0.4) {
          const lo = q.top - q.rel;
          acc.base += w * smooth(0.4, 0.7, fr) * sizeK(q.rel) * smooth(lo + 0.35 * q.rel, lo + 0.1 * q.rel, P.y);
        }
        const f0 = Math.min(T.FMAX, fr),
          f = f0 > 0 && f0 < T.STEEP ? (f0 * f0) / T.STEEP : f0,
          k = sizeK(q.rel),
          fk = opts.faceK ? opts.faceK(P.x + dx * off, P.z + dz * off) : 1;
        const sunF = lerp(1, clamp(q.sun, 0.4, 1.6), T.SUN_K);
        if (f > 0) {
          const below = clamp((q.top - q.h) / Math.max(30, q.rel), 0, 1),
            ceil = q.h + q.rel * (T.TOP0 + T.TOP_W * wf) * (1 - below) * (1 - below); // (a lower slope's air tops out well under the crest)
          const v = w * f * k * sunF * fk * smooth(ceil, ceil - fade, P.y);
          acc.up += v;
          acc.upCeil = Math.max(acc.upCeil, ceil);
          acc.upW += v;
        } else if (f < -0.1) {
          const v = w * (-f - 0.1) * k;
          acc.down += v;
          acc.downW += w;
        } // (a gentle fall-away, like a plateau sloping back, is no lee face)
        // upslope flow on sun-baked faces, whatever the wind (light winds most)
        if (anaOn && q.sun > 1.05) {
          const sl = Math.hypot(q.gx, q.gz);
          acc.ana += w * (q.sun - 1.05) * sl * k * fk;
        }
      };
      // front: the face is downwind of the point (offsets > 0); back: it is upwind (offsets < 0)
      const wF = [0.28, 0.22, 0.17, 0.13, 0.11, 0.09],
        wB = [0.45, 0.3, 0.17, 0.08];
      for (let n = 0; n < SF.length; n++) one(SF[n] * reach, wF[n] * T.FRONT);
      for (let n = 0; n < SB.length; n++) {
        one(-SB[n] * back, wB[n] * (1 - T.FRONT));
      }
      return acc;
    }
    /* Plateau wind shadow, 0..1: a steep windward brow upwind (out to ~1.5 x its relief) with the ground at P about as high as its top. */
    function plateauShadow(P, dx, dz, sp, fh, rel0) {
      let shadow = 0;
      // plateau wind shadow: a steep windward brow upwind (out to ~1.5x relief) and the ground here about as high as its top
      if (sp > 0.05 && fh < 0.12) {
        for (const u of [0.35, 0.8, 1.5]) {
          const off = -(80 + u * Math.max(150, rel0)),
            q = sample(P.x + dx * off, P.z + dz * off),
            f = dx * q.gx + dz * q.gz;
          if (f > 0.15)
            shadow = Math.max(
              shadow,
              smooth(0.15, 0.5, f) *
                sizeK(q.rel) *
                smooth(q.top - 0.5 * q.rel, q.top - 0.15 * q.rel, opts.height(P.x, P.z)) *
                (1 - 0.25 * u)
            );
        }
      }
      return shadow;
    }
    /* The lee rotor further back, 0..1: a crest upwind whose back side falls away, with P below about its top. It reaches further in more wind. */
    function farLeeRotor(P, dx, dz, sp, wf) {
      let lee2 = 0;
      // the lee rotor further back: a crest upwind with its back side falling away, and you below about its top (it reaches further in more wind)
      if (sp > 0.05)
        for (const u of [0.6, 1.4, 2.4]) {
          const off = -u * T.LEE_FAR * (250 + 350 * wf),
            q = sample(P.x + dx * off, P.z + dz * off),
            f = dx * q.gx + dz * q.gz;
          if (f < -0.15)
            lee2 = Math.max(
              lee2,
              smooth(0.15, 0.45, -f) *
                sizeK(q.rel) *
                smooth(q.top + 0.1 * q.rel, q.top - 0.25 * q.rel, P.y) *
                smooth(q.rel * (1.5 + 2.5 * wf), q.rel * 0.5, -off)
            );
        }
      return lee2;
    }
    function lift(P) {
      const k = opts.share ? opts.share(P.x, P.z) : 1;
      if (k <= 0.001) return 0; // (where the joined map's other site owns the air the engine drops this anyway)
      const q = info(P),
        L = q.lift - q.sink;
      if (SW.liftDbg) SW.liftDbg.ridge += L * k;
      return L;
    }
    // extra turbulence (added to 1 as a multiplier of the wind's turbulence): the lee rotor and the wind shadow over a plateau
    // (also leaves SW.ridgeLift.rot, the rotor-hit strength there, for the pilot's turbulence in src/sim/wind.js)
    function turb(P) {
      const q = info(P);
      SW.ridgeLift.rot = q.rot * T.JOLT;
      return q.wf * (T.ROTOR * q.lee + T.SHADOW * q.shadow + T.BASE_T * q.base);
    }
    return { lift, turb, info, sample, tiles: () => Dc.size };
  }
  SW.ridgeLift = { make, inst: {}, rot: 0 };
})();
