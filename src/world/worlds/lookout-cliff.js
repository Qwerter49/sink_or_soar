/* The cliffs along Lookout Mountain's west brow away from launch, and those of Henson's Gap: the real ground from lidar, and the rock drawn on it.
   Lookout's run from 1 mile (1,650 m) out on both sides of launch: south-west past Cloudland Canyon and north-east to Point Park. The mile round launch is
   made by hand (lookout.js, lookout-launch.js); the mouth of Cloudland Canyon keeps the 8 m ground of open-data/cloudland-detail.js.

   Henson's run from 1,420 m south-west of the ramp to 1,350 m north-east of it, right under the ramp too (hensons.js, CLIFF).

   The data (open-data/lookout-cliff-data.js, hensons-cliff-data.js) is a row of cross-sections, one every 8 m along the ridge, each a line of 24 points from the slope below the
   cliff up to the plateau, close together where it is steep. SW.lookoutCliff.make(land) turns them into a strip of ground some 220 m wide:
     top(x, z)       the real ground (m), or -1e9 off the strip. This is what a pilot stands on or hits (world.surface).
     low(x, z, h)    the ground the terrain grids draw, h off the strip. Their cells are 10 m and more and cannot hold a wall, so under the strip they
                     run lower, where the strip hides them.
     on(x, z)        is (x, z) on the strip?   over(x0, z0, size): does this square touch it?
     bare(x, z, how) 1 on a rock face, where no trees grow, falling to 0 some 30 m below it and 15 m behind its rim (or as `how` says: BARE)
     mainFace(x)     the highest rock face of the brow at x (not of the ledges far below it): [z of the foot, z of the rim, height], undefined: none
     tooSteep(x, z, r)  is this no place for a house of radius r?
     rockK(x)        how much of a rock face the brow has at x, 0 (a wooded slope) .. 1
     build(api)      draws it
   land: {
     world           the site's key
     data            its cross-sections
     shift(x)        the game's z of the data's c = 0 at x; moveX: m that the data lies along x from the game (0 if left out)
     starts          [from, to] m from launch where the strip fades in, if the mile round launch is not part of it
     base(x, z)      the ground without the strip
     color, woods(x, z)   the site's ground colours, and how much forest there is
     ownTop(x, rim)  optional: where the site's own ground takes over on the mountain side, { z, fade }: from z on it is all its own, and the strip
                     fades out over the `fade` m before that. null: nowhere. rim: z of the topmost rim at x. Reused: read at once
     cap(x, z, y)    optional: the height y (m) of the strip there, or less, for what is built over it
     lawn            true: the ground on the strip wears the grass of the near grid, which it then lies on
     paint           optional: a picture for the ground (not the rock) of the stretches from x = from on, { from, material(api), uv(x, z) }, which then
                     wears that in the hills' light and not the site's ground colours
     flip            true: the brow looks the other way, as the east side of Point Park does. In here z then counts the other way round (the game's -z), so
                     that the valley is still on the side of the small z: shift() gives that, and everything given and asked from outside is in the game's z
   }.

   Drawn in chunks of 512 m. Each has a plain version, always there, and close to the camera a fine one with beds, ledges, joints and boulders. Both ask
   carve() how far the rock is cut back, so the fine one grows out of the plain one. Rock is only ever cut back behind the lidar's ground, by some 3 m
   at most, so a crash is always at rock you see.
   To change the look: ROCK (colours), carve() (beds and joints), FINE (how fine and how near), BOULDERS.
   Uses: util/util.js, world/worlds/rock-face.js, render/gfx.js, render/cloud-shade.js, THREE (three.js r128, loaded from index.html); build(): the engine's api
     (world/engine-world.js).
   Used by: world/worlds/lookout.js, world/worlds/hensons.js. Tests: tests/cliff.cjs, tests/hensons.cjs. */
(function () {
  'use strict';
  const { lerp, clamp, smooth, vnoise, memo } = SW.util;
  const ROWS = 24, // points of a section, and m from one to the next (both as in the data: tools/cliff/make.py)
    STEP = 8,
    END = 60, // m: it fades out over this much at its other ends
    SIDE = 25, // m: and over this much along its two sides
    DIP = 45, // m: how far down the slope the terrain grids take their height from, at most (low)
    STEEP = [0.75, 1.3], // rise per metre: from here on it is rock
    BARE = { high: [4, 8], foot: [34, 6], rim: [16, 1] }; // m: how high a face counts, and how far from its foot and rim the bare ground ends and begins
  const BROW = 40; // m: a face that far before the topmost one still belongs to the brow (bare() with brow: true looks at no other)

  SW.lookoutCliff = {
    make(land) {
      if (land.flip && !land.inner) return flipped(land);
      const { world, data: D, shift: shiftAt, moveX = 0, starts, base, color, woods, ownTop, cap, lawn, flip, paint } = land;
      const segs = [0, 1, 2, 3]
        .map(i => D['s' + i])
        .filter(Boolean)
        .map(s => {
          let lo = 1e9,
            hi = -1e9;
          for (const q of s.q) {
            lo = Math.min(lo, q);
            hi = Math.max(hi, q);
          }
          const x0 = s.x0 + moveX;
          return { ...s, x0, x1: x0 + (s.n - 1) * STEP, lo, hi };
        });
      const shift = memo(shiftAt); // game z of the real c = 0 at x
      /* The cross-section at x, in S: z and height of its points (from the mountain side: z falls toward the valley, so point 0 has the least z), and w, how much
         of the strip is there. Reused: read it at once. */
      const empty = () => ({ x: NaN, w: 0, end: 1e9, fade: SIDE, z: new Float64Array(ROWS), h: new Float64Array(ROWS) });
      const S = empty(),
        FACE = empty(); // (findFaces has one of its own, for a section asks it where the rim is)
      const segAt = x => segs.find(s => x >= s.x0 && x < s.x1);
      function section(x) {
        if (x === S.x) return S;
        cut(x, S);
        S.end = 1e9;
        if (ownTop && S.w > 0) {
          const i = Math.floor(x / STEP),
            own = ownTop(x, lerp(rimOf(i), rimOf(i + 1), x / STEP - i));
          if (own) {
            S.end = own.z;
            S.fade = own.fade;
          }
        }
        return S;
      }
      function cut(x, S) {
        S.x = x;
        const s = segAt(x);
        if (!s) {
          S.w = 0;
          return S;
        }
        const f = (x - s.x0) / STEP,
          i = Math.min(f | 0, s.n - 2),
          t = f - i,
          mid = (lerp(s.mid[i], s.mid[i + 1], t) - 8000) / 4 + D.q0 + shift(x);
        for (let j = 0, a = i * ROWS, b = a + ROWS; j < ROWS; j++, a++, b++) {
          S.z[j] = mid + lerp(s.q[a], s.q[b], t);
          S.h[j] = 150 + lerp(s.h[a], s.h[b], t) / 32;
        }
        const ax = Math.abs(x),
          joins = X => segs.some(q => q !== s && (q.x0 === X || q.x1 === X)); // (one stretch goes on where the other ends)
        S.w =
          (starts ? smooth(starts[0], starts[1], ax) : 1) *
          ((s.x0 < 0 || s.x0 > 2000) && !joins(s.x0) ? smooth(s.x0, s.x0 + END, x) : 1) *
          ((s.x1 > 0 || s.x1 < -2000) && !joins(s.x1) ? smooth(s.x1, s.x1 - END, x) : 1);
        return S;
      }
      // The section's height at z (clamped to its ends)
      function heightIn(s, z) {
        const Z = s.z;
        if (z <= Z[0]) return s.h[0];
        if (z >= Z[ROWS - 1]) return s.h[ROWS - 1];
        let lo = 0,
          hi = ROWS - 1;
        while (hi - lo > 1) {
          const m = (lo + hi) >> 1;
          if (Z[m] <= z) lo = m;
          else hi = m;
        }
        return lerp(s.h[lo], s.h[hi], (z - Z[lo]) / (Z[hi] - Z[lo] || 1));
      }
      // (end, fade: the strip gives way to the site's own ground there: ownTop)
      const weight = (s, z) =>
        s.w <= 0
          ? 0
          : s.w * smooth(s.z[0], s.z[0] + SIDE, z) * smooth(s.z[ROWS - 1], s.z[ROWS - 1] - SIDE, z) * smooth(s.end, s.end - s.fade, z);
      const real = (s, z, h, w) => lerp(h, heightIn(s, z), w);
      /* Is (x, z) well off the strip? Asked first, for nearly all of the map is, and a section takes a while to work out. (s.lo .. s.hi: how far the
         sections of a stretch reach from their middles, m) */
      function off(x, z) {
        const s = segAt(x);
        if (!s) return true;
        const f = (x - s.x0) / STEP,
          i = Math.min(f | 0, s.n - 2),
          from = z - shift(x) - D.q0 + 2000;
        return from < Math.min(s.mid[i], s.mid[i + 1]) / 4 + s.lo || from > Math.max(s.mid[i], s.mid[i + 1]) / 4 + s.hi;
      }
      function top(x, z) {
        if (off(x, z)) return -1e9;
        const s = section(x),
          w = weight(s, z);
        if (w <= 0.02) return -1e9;
        const y = real(s, z, base(x, z), w);
        return cap ? cap(x, z, y) : y;
      }
      function low(x, z, h) {
        if (off(x, z)) return h;
        const s = section(x),
          w = weight(s, z);
        if (w <= 0) return h;
        const inside = Math.min(z - s.z[0], s.z[ROWS - 1] - z, s.end - z),
          k = s.w * smooth(4, 30, inside),
          down = Math.min(DIP * s.w, Math.max(0, inside - 4)),
          y = Math.min(real(s, z, h, w), lerp(h, heightIn(s, z - down), w)) - 2 * k;
        return cap ? cap(x, z, y) : y;
      }
      const on = (x, z) => !off(x, z) && weight(section(x), z) > 0.02;
      function over(x0, z0, size) {
        if (!segs.some(s => x0 < s.x1 && x0 + size > s.x0)) return false;
        for (let k = 0; k <= 8; k++) {
          const s = section(x0 + (size * k) / 8);
          if (s.w > 0 && z0 < s.z[ROWS - 1] && z0 + size > s.z[0]) return true;
        }
        return false;
      }

      /* ---------- Where the rock is ---------- */
      // The rock faces of the section nearest to x, from the valley up: [z of the foot, z of the rim, height] of every steep run over 4 m high
      const found = new Map();
      function findFaces(i) {
        const s = cut(i * STEP, FACE),
          out = [];
        if (s.w < 0.5) return out;
        for (let j = 0; j < ROWS - 1; j++) {
          if ((s.h[j + 1] - s.h[j]) / (s.z[j + 1] - s.z[j] || 1) < 0.9) continue;
          const last = out[out.length - 1];
          if (last && s.z[j] - last[1] < 5) {
            last[1] = s.z[j + 1];
            last[3] = s.h[j + 1];
          } else out.push([s.z[j], s.z[j + 1], s.h[j], s.h[j + 1]]);
        }
        return out.map(([foot, rim, y0, y1]) => [foot, rim, y1 - y0]).filter(f => f[2] > 4);
      }
      const faces = i => {
        if (!found.has(i)) found.set(i, findFaces(i));
        return found.get(i);
      };
      const rimOf = i => faces(i).reduce((z, [, rim]) => Math.max(z, rim), -1e9); // z of the topmost rim
      const facesAt = x => faces(Math.round(x / STEP));
      // The faces of the brow: the topmost one over 7 m high, and what is close to it. Farther down the slope are ledges that the woods stand over
      const brows = new Map();
      function browFaces(x) {
        const i = Math.round(x / STEP);
        if (!brows.has(i)) {
          const all = faces(i),
            top = all.reduce((z, [, rim, high]) => (high > 7 ? Math.max(z, rim) : z), -1e9);
          brows.set(i, top > -1e9 ? all.filter(f => f[1] > top - BROW) : []);
        }
        return brows.get(i);
      }
      function bare(x, z, { high: [h0, h1], foot: [f0, f1], rim: [r0, r1], brow } = BARE) {
        let k = 0;
        for (const [foot, rim, high] of brow ? browFaces(x) : facesAt(x))
          k = Math.max(k, smooth(h0, h1, high) * smooth(foot - f0, foot - f1, z) * smooth(rim + r0, rim + r1, z));
        return k;
      }
      const mainFace = x => browFaces(x).reduce((a, f) => (a && a[2] >= f[2] ? a : f), undefined);
      // m from the foot of the nearest face above z, or 1e9 (trees stand lower there, so that the rock shows over them)
      const below = (x, z) => facesAt(x).reduce((d, [foot, , high]) => (high > 8 && z < foot ? Math.min(d, foot - z) : d), 1e9);
      const highest = i => faces(i).reduce((a, f) => a + f[2], 0);
      const rockK = memo(x => {
        const i = Math.round(x / STEP);
        let a = 0;
        for (let k = -5; k <= 5; k++) a += highest(i + k) / 11; // (over some 90 m of brow)
        return smooth(4, 13, a);
      });

      function tooSteep(x, z, r) {
        if ((starts && Math.abs(x) < starts[0]) || !on(x, z)) return false;
        const Y = [];
        for (const [u, v] of [
          [0, 0],
          [r, 0],
          [-r, 0],
          [0, r],
          [0, -r]
        ]) {
          if (bare(x + u, z + v) > 0) return true;
          Y.push(on(x + u, z + v) ? top(x + u, z + v) : base(x + u, z + v));
        }
        return Math.max(...Y) - Math.min(...Y) > 0.45 * r;
      }

      return {
        top,
        low,
        on,
        share: (x, z) => (off(x, z) ? 0 : weight(section(x), z)), // how much of the ground at (x, z) is the strip's, 0 .. 1
        ends: x => (section(x).w > 0 ? [S.z[0], S.z[ROWS - 1]] : null), // z where it begins and ends at x
        rim: x => rimOf(Math.round(x / STEP)), // z of its topmost rim there, or -1e9
        brow: x => (mainFace(x) || [0, rimOf(Math.round(x / STEP))])[1], // ...and of its highest wall, or of that rim where there is none
        over,
        bare,
        below,
        mainFace,
        tooSteep,
        rockK,
        build: api => build(api, { world, segs, section, facesAt, bare, base, color, weight, woods, cap, lawn, flip, paint })
      };
    }
  };
  // A brow that looks the other way (flip): one made in turned round z, with the game's z on the outside
  function flipped(land) {
    const turn = f => f && ((x, z, ...more) => f(x, -z, ...more)),
      C = SW.lookoutCliff.make({
        ...land,
        inner: true,
        base: turn(land.base),
        woods: turn(land.woods),
        color: (x, y, z, ny, out) => land.color(x, y, -z, ny, out)
      }),
      out = { ...C, over: (x0, z0, size) => C.over(x0, -z0 - size, size), rim: x => -C.rim(x), brow: x => -C.brow(x) };
    for (const name of ['top', 'low', 'on', 'share', 'bare', 'below', 'tooSteep']) out[name] = turn(C[name]);
    out.ends = x => {
      const e = C.ends(x);
      return e && [-e[1], -e[0]];
    };
    delete out.mainFace; // (its z are turned round, and nobody asks)
    return out;
  }

  /* ---------- What it looks like ---------- */
  // Lookout's sandstone: tan and grey beds, rust where iron seeps out, pale where it broke lately, dark streaks where water runs
  const ROCK = { tan: 0x9c8a69, grey: 0x7d7a71, pale: 0xb9ab8b, rust: 0x8a5f3c, moss: 0x5c6140, dark: 0x3f3d38 };
  const FINE = SW.PHONE ? { along: 2, down: 2, near: 420 } : { along: 4, down: 3, near: 900 }, // along, down: parts that each 8 m and each point spacing are cut into; near: m
    SHARP = 0.4, // 0 rounded rock .. 1 flat facets
    CHUNK = 64, // sections
    BUDGET = 2, // ms of a frame for making fine chunks
    BOULDERS = { every: 5, to: 30 }; // m of ridge for each, and how far down from the foot
  const nz = (a, b) => vnoise(a, b) * 0.5 + 0.5;
  // Which bed of rock a height is in: beds of 4 to 8.5 m that wander along the ridge
  const bed = { k: 0, part: 0, thick: 0 };
  function bedAt(x, y) {
    bed.thick = 4 + 4.5 * nz(x * 0.0035 + 9, 1.1);
    const f = (y + 2.6 * vnoise(x * 0.009 + 4, 2.3) + 0.8 * vnoise(x * 0.05, 6.1)) / bed.thick;
    bed.k = Math.floor(f);
    bed.part = f - bed.k; // 0 at the bed's foot .. 1 at its top
    return bed;
  }
  /* How far the rock at (x, y) is set back into the mountain (m), on a face that rises `slope` m a metre and stands `high` m.
     Each bed stands upright: its lower part is set back and its upper part comes forward, so the slope between becomes a ledge. Then blocks, joints and bays. */
  function carve(x, y, slope, high) {
    const { k, part, thick } = bedAt(x, y),
      rock = smooth(STEEP[0], STEEP[1], slope);
    if (rock <= 0) return 0;
    const thin = smooth(0.45, 0.65, nz(k * 4.3 + 2, x * 0.006)), // 0 a massive bed .. 1 a pack of thin ones
      upright = clamp(((0.58 - part) * thick * lerp(0.75, 0.3, thin)) / slope, -1.8, 2.2),
      wide = lerp(9, 3.5, thin) * (0.7 + 0.6 * nz(k * 3.1 + 0.5, 0.4)), // m between the joints of this bed
      f = (x + 17.3 * k + 1.5 * vnoise(x * 0.05, y * 0.05)) / wide,
      n = Math.floor(f),
      block = nz(n * 1.37 + k * 5.3 + 0.5, k * 0.91 + 0.5),
      side = Math.min(f - n, n + 1 - f) * wide; // m from the nearest joint
    let d = 1 + upright + 2.2 * block * block + 1.3 * smooth(1.3, 0, side);
    d += 0.5 * thin * nz(x * 0.3, y * 1.4); // broken edges
    d += 2.2 * smooth(0.6, 0.85, nz(x * 0.075 + 1, y * 0.012)); // chimneys
    d += 2.8 * smooth(0.45, 0.8, nz(x * 0.016 + 3, 0.7 + y * 0.006)); // bays between buttresses
    return clamp(d, 0, 5.5) * rock * smooth(3, 12, high);
  }

  const finish = steps => {
    let r;
    do r = steps.next();
    while (!r.done);
    return r.value;
  };

  function build(api, { world, segs, section, facesAt, bare, base, color, weight, woods, cap, lawn, flip, paint }) {
    const Z_OUT = flip ? -1 : 1; // what is drawn is in the game's z again
    const { THREE, lin, add, gridH, camera, sunVis } = api,
      { shadowTint: tint, canopyFarK } = SW.worlds[world],
      c = new THREE.Color(),
      g = new THREE.Color(),
      stone = new THREE.Color(),
      white = new THREE.Color(),
      isPainted = s => !!paint && s.x0 >= paint.from,
      tones = Object.fromEntries(Object.entries(ROCK).map(([k, v]) => [k, lin(v)]));
    // The colour of rock at (x, y), its foot `tv` = 1 and its rim 0, set back d m
    function rockColor(x, y, tv, d, out) {
      const { k, part } = bedAt(x, y),
        band = nz(k * 3.7 + 1, 5.5 + Math.floor(x / 9) * 0.21);
      out.copy(band < 0.36 ? tones.tan : band < 0.68 ? tones.grey : tones.pale);
      out.lerp(tones.rust, 0.5 * smooth(0.5, 0.85, nz(x * 0.022 + k * 1.7, 9)));
      out.lerp(tones.pale, 0.45 * smooth(0.66, 0.82, nz(x * 0.045 + 4, y * 0.06)));
      out.multiplyScalar((1.08 + 0.36 * nz(x * 0.4, y * 0.8)) * (1.2 - 0.2 * smooth(0.2, 0, part)) * (1 - 0.05 * Math.min(d, 5.5))); // grain; the shade under each bed; recesses
      out.lerp(tones.dark, 0.5 * smooth(0.58, 0.82, nz(x * 0.42 + 2, y * 0.012 + 1)) * smooth(1, 0.35, tv)); // water streaks from the rim
      out.lerp(tones.moss, 0.42 * smooth(0.55, 0.85, nz(x * 0.3, 3.1 + y * 0.03)) + 0.3 * smooth(0.7, 1, tv));
      return out;
    }

    /* sharp: the triangles come apart and each leans toward its own flat face, as broken rock does. UV: where on the picture of the rock a point is. */
    function* meshOf({ P, C, UV }, I, mat, sharp) {
      const put = (geo, P, C, UV) => {
        geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
      };
      let geo = new THREE.BufferGeometry();
      put(geo, P, C, UV);
      geo.setIndex(I);
      SW.util.normals(geo);
      if (sharp) {
        yield;
        const N = geo.attributes.normal.array,
          apart = (from, size) => {
            const to = new Float32Array(I.length * size);
            for (let i = 0; i < I.length; i++) for (let q = 0; q < size; q++) to[i * size + q] = from[I[i] * size + q];
            return to;
          };
        geo = new THREE.BufferGeometry();
        put(geo, apart(P, 3), apart(C, 3), apart(UV, 2));
        yield;
        geo.computeVertexNormals();
        const flat = geo.attributes.normal,
          round = apart(N, 3);
        for (let i = 0; i < round.length; i++) flat.array[i] = flat.array[i] * SHARP + round[i] * (1 - SHARP);
        geo.normalizeNormals();
      }
      const m = new THREE.Mesh(geo, mat);
      m.receiveShadow = true;
      return m;
    }
    /* The colour of the open ground, as the terrain round it has it (world/terrain-tiles.js): in the hill's own shadow where the sun does not reach it, and
       dark where it is forest seen from afar. The shadow is worked out for three places on every 4th section. */
    const shadows = new Map();
    function shadowAt(i, k) {
      const key = i * 3 + k;
      if (!shadows.has(key)) {
        const s = section(i * 4 * STEP),
          j = [1, ROWS >> 1, ROWS - 2][k];
        shadows.set(key, s.w > 0 ? clamp(sunVis(s.x, s.h[j], s.z[j] * Z_OUT), 0, 1) : 1);
      }
      return shadows.get(key);
    }
    // (light: also gets how the hills' light alone colours the ground there)
    function groundColor(x, y, z, slope, along, out, light) {
      color(x, y, z, 1 / Math.hypot(1, slope), out);
      const f = x / STEP / 4,
        i = Math.floor(f),
        k = along < 0.5 ? 0 : 1,
        t = along * 2 - k,
        lit = lerp(lerp(shadowAt(i, k), shadowAt(i, k + 1), t), lerp(shadowAt(i + 1, k), shadowAt(i + 1, k + 1), t), f - i),
        far = lerp(lerp(1, 0.58, bare(x, z)), canopyFarK, smooth(0.3, 0.62, woods(x, z)));
      if (light) light.setRGB(lerp(tint[0], 1, lit), lerp(tint[1], 1, lit), lerp(tint[2], 1, lit));
      out.r *= far * lerp(tint[0], 1, lit);
      out.g *= far * lerp(tint[1], 1, lit);
      out.b *= far * lerp(tint[2], 1, lit);
    }

    /* One chunk: sections i0 .. i0 + n of stretch s, every 8 / along m, each point spacing cut into `down`. Two meshes on the same points: the rock and
       the ground between and around it. In steps, a yield after every few columns, so that the fine version of one can be spread over some frames. */
    function* geometry(s, i0, n, along, down) {
      const cols = n * along + 1,
        rows = (ROWS - 1) * down + 1,
        P = new Float32Array(cols * rows * 3),
        C = new Float32Array(cols * rows * 3),
        L = isPainted(s) ? new Float32Array(cols * rows * 3) : null,
        UV = new Float32Array(cols * rows * 2),
        steep = new Uint8Array(cols * rows),
        rock = [],
        soil = [];
      for (let u = 0, v = 0; u < cols; u++) {
        if (u % 4 === 3) yield;
        const x = Math.min(s.x0 + (i0 + u / along) * STEP, s.x1 - 0.01),
          sec = section(x), // (reused by what is asked below, so its parts are taken out of it here)
          { w: there, end, fade } = sec,
          Z = sec.z.slice(),
          H = sec.h.slice(),
          high = facesAt(x).reduce((a, f) => Math.max(a, f[2]), 0),
          foot = H.reduce((a, h, j) => (j && (h - H[j - 1]) / (Z[j] - Z[j - 1] || 1) > STEEP[1] && a === null ? H[j - 1] : a), null);
        for (let r = 0; r < rows; r++, v++) {
          const j = Math.min((r / down) | 0, ROWS - 2),
            t = r / down - j,
            slope = (H[j + 1] - H[j]) / (Z[j + 1] - Z[j] || 1),
            // (the slope either side of a point of the section, evened out over the spacing)
            other =
              t < 0.5
                ? j
                  ? (H[j] - H[j - 1]) / (Z[j] - Z[j - 1] || 1)
                  : slope
                : j < ROWS - 2
                  ? (H[j + 2] - H[j + 1]) / (Z[j + 2] - Z[j + 1] || 1)
                  : slope,
            sl = lerp(slope, (slope + other) / 2, Math.abs(t - 0.5) * 2),
            z0 = lerp(Z[j], Z[j + 1], t),
            w = weight({ w: there, end, fade, z: Z }, z0),
            hr = lerp(H[j], H[j + 1], t);
          let y = w >= 1 ? hr : lerp(base(x, z0), hr, w);
          const d = w > 0.5 ? carve(x, y, Math.max(sl, 0.01), high) : 0,
            z = z0 + d;
          if (cap) y = cap(x, z0, y);
          if (w < 0.03) y -= 4; // the strip's edge goes down into the ground
          UV[v * 2] = (x + lengths(s, x)) / face.SIZE;
          UV[v * 2 + 1] = y / face.SIZE;
          P[v * 3] = x;
          P[v * 3 + 1] = y;
          P[v * 3 + 2] = z * Z_OUT;
          const isRock = smooth(STEEP[0], STEEP[1], sl) * (w > 0.5 ? 1 : 0);
          steep[v] = isRock > 0.35 ? 1 : 0;
          groundColor(x, y, z0, Math.min(sl, 0.6), r / (rows - 1), g, L && white);
          if (L) white.toArray(L, v * 3);
          if (isRock > 0) {
            const tv = foot === null ? 0.5 : clamp(1 - (y - foot) / Math.max(high, 6), 0, 1);
            c.copy(g).lerp(rockColor(x, y, tv, d, stone), smooth(0.1, 0.6, isRock));
          } else c.copy(g);
          C[v * 3] = c.r;
          C[v * 3 + 1] = c.g;
          C[v * 3 + 2] = c.b;
        }
      }
      for (let u = 0; u < cols - 1; u++)
        for (let r = 0; r < rows - 1; r++) {
          const a = u * rows + r,
            b = a + rows;
          for (const [i, j, k] of [
            [a, a + 1, b],
            [b, a + 1, b + 1]
          ])
            (steep[i] + steep[j] + steep[k] >= 2 ? rock : soil).push(i, ...(flip ? [k, j] : [j, k]));
        }
      return { P, C, L, UV, rock, soil };
    }

    // How much longer the brow is than x says, at x: it swings in and out, and the picture of the rock must not stretch there
    function lengths(s, x) {
      if (!s.more) {
        s.more = new Float32Array(s.n);
        for (let i = 1; i < s.n; i++) s.more[i] = s.more[i - 1] + Math.hypot(STEP, (s.mid[i] - s.mid[i - 1]) / 4) - STEP;
      }
      const f = clamp((x - s.x0) / STEP, 0, s.n - 1.001),
        i = f | 0;
      return lerp(s.more[i], s.more[i + 1], f - i);
    }

    // Boulders below the foot of the faces, as [x, z, radius] from the chunk's own numbers
    function boulders(s, i0, n) {
      const rr = SW.util.makeRand(911 + i0 + Math.round(s.x0)),
        out = [];
      for (let x = s.x0 + i0 * STEP; x < s.x0 + (i0 + n) * STEP; x += BOULDERS.every * (0.4 + 1.2 * rr())) {
        const f = facesAt(x),
          one = f[Math.floor(rr() * f.length)],
          far = Math.pow(rr(), 1.7) * BOULDERS.to,
          size = 0.7 + 4 * Math.pow(rr(), 3.2);
        if (one && one[2] > 9) out.push([x, one[0] - 1 - far, size]);
      }
      return out;
    }
    const DOTS = new THREE.IcosahedronGeometry(1, 1).attributes.position.array;
    function boulderGeometry(list) {
      const P = [],
        C = [],
        UV = [];
      list.forEach(([x, zIn, size], n) => {
        const z = zIn * Z_OUT;
        const y = gridH(x, z) + size * 0.15,
          turn = n * 2.4,
          cs = Math.cos(turn),
          sn = Math.sin(turn),
          flat = 0.55 + 0.35 * nz(n * 3.3, 1);
        rockColor(x, y + n, 0.6, 1, c).multiplyScalar(0.9 + 0.3 * nz(n, 7));
        for (let i = 0; i < DOTS.length; i += 3) {
          const [a, b, e] = [DOTS[i], DOTS[i + 1], DOTS[i + 2]],
            // blocky: the round shape pushed out toward a box, with dents that the same corner always gets
            k =
              (0.8 / Math.max(Math.abs(a), Math.abs(b), Math.abs(e)) + 0.55) *
              0.62 *
              (0.86 + 0.28 * nz(a * 2.1 + n * 5, b * 2.3 + e * 1.7));
          P.push(x + (a * cs - e * sn) * k * size * 1.15, y + b * k * size * flat, z + (a * sn + e * cs) * k * size);
          C.push(c.r, c.g, c.b);
          UV.push((x + a * 3 * size) / face.SIZE, (y + (b + e) * 2 * size) / face.SIZE);
        }
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
      geo.computeVertexNormals();
      return geo;
    }

    const side = THREE.DoubleSide,
      face = SW.rockFace(),
      plain = SW.cloudShade.add(new THREE.MeshLambertMaterial({ vertexColors: true, map: face.map, side })),
      earth = SW.cloudShade.add(new THREE.MeshLambertMaterial({ vertexColors: true, side, map: lawn ? api.grassTex() : null })),
      rough = SW.cloudShade.add(
        new THREE.MeshPhongMaterial({
          vertexColors: true,
          map: face.map,
          bumpMap: face.bump,
          bumpScale: 0.35,
          side,
          shininess: 4,
          specular: 0x0a0a0a
        })
      );
    // (the near grid's own picture of grass repeats every 16 m: buildTerrain in world/engine-world.js)
    const painted = g => ({ ...g, C: g.L, UV: g.UV.map((_, i) => paint.uv(g.P[(i >> 1) * 3], g.P[(i >> 1) * 3 + 2])[i % 2]) });
    const onGrass = g => (g.L ? painted(g) : lawn ? { ...g, UV: g.UV.map((_, i) => g.P[(i >> 1) * 3 + (i % 2) * 2] / 16) } : g);
    const turf = SW.gfx ? SW.gfx.terrainMaterial('near') : null;
    if (turf) turf.side = side;
    /* The strip in chunks. A computer makes all of them with the world. A phone makes the ones in front of the camera before they are drawn, and the rest
       a few ms a frame, the nearest first. */
    const chunks = [];
    function make(q) {
      const g = finish(geometry(q.s, q.i0, q.n, 1, 1));
      q.meshes = [finish(meshOf(g, g.rock, plain)), finish(meshOf(onGrass(g), g.soil, isPainted(q.s) ? paint.material(api) : earth))];
      q.meshes[0].userData.crag = true; // (for src/render/ultra/country-built.js)
      add(q.meshes[0], true, true);
      add(q.meshes[1], false, true);
      if (SW.gfx) {
        SW.gfx.applyOwn(q.meshes[0], rough);
        if (!isPainted(q.s)) SW.gfx.applyOwn(q.meshes[1], turf);
      }
      q.meshes[0].geometry.computeBoundingSphere();
      q.at = q.meshes[0].geometry.boundingSphere;
    }
    // A sphere round a chunk that isn't made yet, from every 4th of its sections (the brow swings, so with room to spare)
    function guess({ s, i0, n }) {
      const box = new THREE.Box3(),
        p = new THREE.Vector3();
      for (let i = i0; i <= i0 + n; i += 4) {
        const sec = section(Math.min(s.x0 + i * STEP, s.x1 - 0.01));
        for (const j of [0, ROWS - 1]) box.expandByPoint(p.set(sec.x, sec.h[j], sec.z[j] * Z_OUT));
      }
      const at = box.getBoundingSphere(new THREE.Sphere());
      at.radius += 30;
      return at;
    }
    for (const s of segs)
      for (let i0 = 0; i0 < s.n - 1; i0 += CHUNK) {
        const q = { s, i0, n: Math.min(CHUNK, s.n - 1 - i0), meshes: null, at: null, fine: null };
        if (SW.PHONE) q.at = guess(q);
        else make(q);
        chunks.push(q);
      }
    let unmade = chunks.filter(q => !q.meshes);
    api.onView(view => {
      if (!unmade.length) return;
      unmade.filter(q => view.intersectsSphere(q.at)).forEach(make);
      unmade = unmade.filter(q => !q.meshes);
    });
    api.onFill(() => {
      if (!unmade.length) return false;
      const p = camera.position;
      unmade.sort((a, b) => p.distanceTo(b.at.center) - p.distanceTo(a.at.center));
      make(unmade.pop());
      return true;
    });
    // The fine version of the chunks near the camera: one is made at a time, over some frames (BUDGET), and thrown away once it is far off
    const group = new THREE.Group();
    add(group);
    function* refine(q) {
      const g = yield* geometry(q.s, q.i0, q.n, FINE.along, FINE.down),
        rock = yield* meshOf(g, g.rock, q.meshes[0].material, true);
      yield;
      const soil = yield* meshOf(onGrass(g), g.soil, q.meshes[1].material);
      yield;
      const stones = new THREE.Mesh(boulderGeometry(boulders(q.s, q.i0, q.n)), q.meshes[0].material);
      stones.receiveShadow = true;
      q.fine = [rock, soil, stones];
      group.add(...q.fine);
    }
    let making = null; // the refine() under way
    function coarsen(q) {
      group.remove(...q.fine);
      q.fine.forEach(m => m.geometry.dispose());
      q.fine = null;
    }
    function update() {
      let next = null,
        nearest = FINE.near;
      const p = camera.position;
      for (const q of chunks) {
        if (!q.meshes) continue;
        const d = p.distanceTo(q.at.center) - q.at.radius;
        if (q.fine && d > FINE.near * 1.3) coarsen(q);
        if (!q.fine && d < nearest) {
          nearest = d;
          next = q;
        }
        q.meshes.forEach((m, i) => {
          m.visible = !q.fine;
          if (!q.fine) return;
          q.fine[i].material = m.material; // (the graphics level may have changed)
          q.fine[i].castShadow = m.castShadow;
        });
        if (q.fine) q.fine[2].material = q.meshes[0].material;
      }
      if (!making && next) making = refine(next);
      for (const until = performance.now() + BUDGET; making && performance.now() < until;) if (making.next().done) making = null;
    }
    update.whilePaused = true;
    api.onUpdate(update);
  }
})();
