/* The north end of Lookout Mountain as it is: the town of Lookout Mountain, Tennessee, and Point Park at the tip, with cliffs on both sides (14.3 to 16 km
   north-east of launch). docs/POINT-PARK.md says what is measured and what is made up.

   The data (open-data/point-data.js, whose header says how to read it) comes from laser surveys, air photos and OpenStreetMap. SW.lookoutPoint(land) makes of it:
     west            the end of the west brow, one more stretch for the cliffs of lookout-cliff.js
     cliffs(CLIFF)   that west brow and the cliff on the east side as one, with the same functions as CLIFF and the ground of the town between them
     ground(x, z, h) the real ground of the top, every 6 m, laid over the h of the rest of the map
     zone(x, z)      is this the top of the mountain here, between the two cliffs? The woods' sheet, the scattered trees and the map's other houses stay out
     onTrack(x, z)   is this the lane of the incline railway?
     tint(x, z, c)   the colour of its open ground, for the edges of the cliffs
     trees()         its trees, each where the laser survey found one, for world.edgeTrees
     at(a, c)        { x, z } of a place in the data
     build(api)      draws the ground with its streets, the houses and the park (lookout-point-park.js)
   land: { rimZ, browC, base(x, z), color, woods, data }: as in lookout.js.

   Streets, drives, paths, lawns and pools are painted on one picture of the town (paint) that the ground wears. To change the look: PAINT, WALLS, house().
   Made up, for no data has it: the colours of walls, windows, chimneys, whether a roof has gables or hips, and most drives from a street to a house.
   Nothing here draws a random number of the game's, so the rest of the map stays as it is.
   Uses: util/util.js, world/worlds/open-data/point-data.js, world/worlds/lookout-cliff.js, world/worlds/lookout-point-park.js, render/cloud-shade.js.
   Used by: world/worlds/lookout.js. Test: tests/point.cjs. */
(function () {
  'use strict';
  const U = SW.util,
    { lerp, clamp, smooth, hash, vnoise } = U;
  const PAINT = {
    grass: ['#567034', '#617b3c', '#4c672f', '#6a7f45'],
    floor: '#3c5222', // under the trees
    slope: '#5b5a3f', // below the rims
    street: '#67686b',
    kerb: '#a8a59c',
    drive: '#a7a298',
    path: '#9b958a',
    trail: '#8d7b5c',
    parking: '#5f6063',
    court: '#3f7a5a',
    pool: '#4cc0d8'
  };
  const WALLS = [0xe9e2d2, 0xf1eee6, 0x9a5a45, 0x8b4a3a, 0xb9ad98, 0x8e887c, 0xc7c9bd, 0xa9b4b8, 0xd9c7a3, 0x7c8a76, 0xe4ddd0, 0xa56a50];
  const LAP = 8, // m: how far the ground of the top reaches in under the edge of the cliffs
    SINK = 7, // m: how far under it the map's coarse ground runs
    CHUNK = 32, // cells to a side of a piece of ground
    TOWN = 340; // m: houses in squares of this size make one mesh

  // A function of x that remembers its last answers (util.js's memo holds numbers only, and these are pairs)
  function kept(fn) {
    const xs = new Float64Array(1024).fill(NaN),
      answers = new Array(1024);
    return x => {
      const i = Math.imul((x * 64) | 0, 0x9e3779b1) >>> 22;
      if (xs[i] !== x) {
        answers[i] = fn(x);
        xs[i] = x;
      }
      return answers[i];
    };
  }

  SW.lookoutPoint = function ({ rimZ, browC, base, color, woods, data: D }) {
    const G = D.ground,
      T = D.trees,
      off = x => rimZ(x) - browC(x), // the game's z of c = 0
      at = (a, c) => ({ x: a, z: c + off(a) }),
      X0 = T.a0 + 24, // where the town's ground begins, and where it ends at the tip
      X1 = G.a0 + (G.na - 4) * G.step;

    // A row of half metres as [a, c] pairs
    const pairs = p => p.reduce((out, v, i) => (i % 2 ? out[out.length - 1].push(v / 2) : out.push([v / 2]), out), []);

    /* ---------- The ground ---------- */
    const inMemorial = (a, c) => Math.hypot(a - SW.lookoutPointPark.MEMORIAL[0], c - SW.lookoutPointPark.MEMORIAL[1]) < 14; // (a roof in the data too)
    function heightAt(a, c) {
      const fx = clamp((a - G.a0) / G.step, 0, G.na - 1.001),
        fz = clamp((c - G.c0) / G.step, 0, G.nc - 1.001),
        i = fx | 0,
        j = fz | 0,
        k = j * G.na + i,
        t = fx - i;
      return 150 + lerp(lerp(G.h[k], G.h[k + 1], t), lerp(G.h[k + G.na], G.h[k + G.na + 1], t), fz - j) / 64;
    }
    function ground(x, z, h) {
      if (x <= G.a0 || x >= G.a0 + (G.na - 1) * G.step) return h;
      const c = z - off(x),
        inside = Math.min(c - G.c0, G.c0 + (G.nc - 1) * G.step - c, G.a0 + (G.na - 1) * G.step - x),
        w = smooth(0, 24, inside) * smooth(G.a0 + 6, G.a0 + 70, x);
      return w > 0 ? lerp(h, heightAt(x, c), w) : h;
    }

    let west = null, // the two cliffs, once cliffs() has made them
      east = null;
    // z from .. to of the top at x, between the strips of the two cliffs; null where there is none
    const span = kept(x => {
      if (x < X0 || x > X1) return null;
      const w = west.ends(x),
        e = east.ends(x);
      if (!w || !e) return null;
      // (before the new stretch the old one reaches far into the town: its ground is as good)
      const a = w[1] - LAP,
        b = e[0] + LAP;
      return b - a > 4 ? [a, b] : null;
    });
    // ...and between the two rims
    const rims = kept(x => {
      if (x < T.a0 || x > X1) return null;
      // (the rim of the brow's highest wall; a step to both sides, for it runs in and out)
      let a = 1e9,
        b = -1e9;
      for (let d = -8; d <= 8; d += 8) {
        const w = west.brow(x + d),
          e = east.brow(x + d);
        if (w > -1e8) a = Math.min(a, w);
        if (e < 1e8) b = Math.max(b, e);
      }
      return a < 1e8 && b > -1e8 && b - a > 6 ? [a, b] : span(x);
    });
    const zone = (x, z) => {
      const r = x > T.a0 && x < X1 ? rims(Math.round(x / 4) * 4) : null;
      return !!r && z > r[0] - 3 && z < r[1] + 3;
    };
    const onTop = (x, z) => {
      const s = x >= X0 && x <= X1 ? span(x) : null;
      return !!s && z > s[0] && z < s[1];
    };
    // ...and the lane of the incline railway through the woods
    const rails = SW.lookoutPointPark.track(D.lines.filter(l => l[1] === 4).map(l => pairs(l.slice(2))));
    const onTrack = (x, z) => x > 15250 && x < 16400 && z > 1800 && nearest([{ pts: rails }], x, z - off(x)).d < 13; // (as wide as the woods' coarse cells need to keep it open)
    function cliffs(CLIFF) {
      west = CLIFF;
      east = SW.lookoutCliff.make({
        world: 'lookout',
        data: { ...D.sides, s0: D.east },
        flip: true,
        paint,
        shift: x => -off(x) - 2000, // (its mid is counted from 16000, not 8000)
        base,
        color,
        woods
      });
      const both = (name, pick) => (x, z, how) => pick(west[name](x, z, how), x > D.east.x0 ? east[name](x, z, how) : undefined);
      const or = (a, b) => a || !!b;
      return {
        ...west,
        top(x, z) {
          if (x < D.east.x0) return west.top(x, z);
          const w = west.share(x, z),
            e = east.share(x, z);
          if (w > 0.02 || e > 0.02) return w > e ? west.top(x, z) : east.top(x, z);
          return onTop(x, z) ? base(x, z) : -1e9;
        },
        low(x, z, h) {
          if (x < D.east.x0) return west.low(x, z, h);
          const y = Math.min(west.low(x, z, h), east.low(x, z, h)),
            s = onTop(x, z);
          return s ? Math.min(y, h - SINK * smooth(X0, X0 + 24, x) * smooth(X1, X1 - 24, x)) : y;
        },
        on: (x, z) => west.on(x, z) || (x > D.east.x0 && (east.on(x, z) || onTop(x, z))),
        over: (x, z, size) => west.over(x, z, size) || east.over(x, z, size),
        bare: both('bare', (a, b = 0) => Math.max(a, b)),
        below: both('below', (a, b = 1e9) => Math.min(a, b)),
        tooSteep: (x, z, r) => or(west.tooSteep(x, z, r), x > D.east.x0 && east.tooSteep(x, z, r)),
        build(api) {
          made = null; // (the last world's is thrown away)
          west.build(api);
          east.build(api);
        }
      };
    }

    /* ---------- Trees ---------- */
    // [x, z, height] of each. The cell says where to 4 m; the rest of the place, like the tree's turn, comes from the cell's own number
    let list = null;
    function treeList() {
      if (list) return list;
      list = [];
      for (let j = 0; j < T.nc; j++)
        for (let i = 0; i < T.na; i++) {
          const h = T.h[j * T.na + i] / 8;
          if (!h) continue;
          const p = at(T.a0 + (i + 0.3 + 0.4 * hash(i, j)) * T.step, T.c0 + (j + 0.3 + 0.4 * hash(j + 7, i)) * T.step);
          list.push([p.x, p.z, h]);
        }
      return list;
    }
    const steep = (x, z) => {
      const y = SW.worlds.lookout.standing;
      return Math.abs(y(x, z + 2) - y(x, z - 2)) > 5; // (over 4 m, or off the edge of what one can stand on)
    };
    // (an oak of size 1 is 16 m high and some 8 m wide)
    const trees = () =>
      treeList()
        .filter(([x, z]) => SW.worlds.lookout.standing(x, z) > -1e8 && !west.tooSteep(x, z, 1) && !east.tooSteep(x, z, 1) && !steep(x, z))
        .filter((t, i) => !SW.PHONE || hash(i, 21) < 0.62) // (a phone gets fewer, a little wider ones)
        .map(([x, z, h], i) => {
          const pine = vnoise(x * 0.011 + 3, z * 0.011) + 0.5 * hash(i, 3) > 0.62;
          return {
            x,
            z,
            size: pine ? clamp(h / 17, 0.35, 1.5) : clamp(0.4 + h / 20, 0.5, 1.5) * (SW.PHONE ? 1.15 : 1),
            tall: h / (pine ? 17 : 16),
            wood: pine ? undefined : 'oak',
            light: pine ? 0.75 : 0.62 + 0.3 * hash(i, 11),
            sure: true
          };
        });

    /* ---------- The picture on the ground ---------- */
    const A0 = X0 - 12,
      A1 = X1 + 12,
      C0 = G.c0,
      C1 = G.c0 + (G.nc - 1) * G.step;
    // ...which the ground on the strips of the cliffs wears too (lookout-cliff.js, paint)
    let made = null;
    const paint = {
      from: 14200,
      uv: (x, z) => [(x - A0) / (A1 - A0), 1 - (z - off(x) - C0) / (C1 - C0)],
      material: ({ THREE, canvasTex }) =>
        (made =
          made ||
          SW.cloudShade.add(
            new THREE.MeshLambertMaterial({
              vertexColors: true,
              side: THREE.DoubleSide,
              map: canvasTex(SW.PHONE ? 1536 : 2048, SW.PHONE ? 1280 : 2048, picture, true),
              polygonOffset: true,
              polygonOffsetFactor: -1,
              polygonOffsetUnits: -1
            })
          ))
    };
    function picture(g, w, h) {
      const kx = w / (A1 - A0),
        ky = h / (C1 - C0),
        px = (a, c) => [(a - A0) * kx, (c - C0) * ky],
        k = (kx + ky) / 2;
      g.fillStyle = PAINT.slope;
      g.fillRect(0, 0, w, h);
      // the top: the gardens end at the rims
      const edge = [];
      for (let x = A0; x <= A1; x += 4) {
        const r = rims(Math.round(x / 4) * 4);
        if (!r) continue;
        edge.unshift(px(x, r[0] - 1 - off(x)));
        edge.push(px(x, r[1] + 1 - off(x)));
      }
      g.save();
      g.beginPath();
      edge.forEach(([u, v], i) => (i ? g.lineTo(u, v) : g.moveTo(u, v)));
      g.closePath();
      g.clip();
      g.fillStyle = PAINT.grass[0];
      g.fillRect(0, 0, w, h);
      // lawns, each garden its own green
      for (let a = A0, i = 0; a < A1; a += 24, i++)
        for (let c = C0, j = 0; c < C1; c += 30, j++) {
          g.globalAlpha = 0.25 + 0.4 * hash(i, j + 50);
          g.fillStyle = PAINT.grass[Math.floor(hash(i + 9, j) * 4)];
          const [x, y] = px(a + 8 * hash(i, j), c + 8 * hash(j, i));
          g.fillRect(x, y, 26 * kx, 32 * ky);
        }
      g.globalAlpha = 1;
      g.restore();
      // leaves and shade under every tree
      g.fillStyle = PAINT.floor;
      g.globalAlpha = 0.5;
      for (const [x, z, high] of treeList()) {
        const [u, v] = px(x, z - off(x));
        g.beginPath();
        g.arc(u, v, (2.5 + high * 0.22) * k, 0, 7);
        g.fill();
      }
      g.globalAlpha = 1;
      const line = (pts, wide, colour, dash) => {
        g.strokeStyle = colour;
        g.lineWidth = wide * k;
        g.lineCap = 'butt';
        g.lineJoin = 'round';
        if (g.setLineDash) g.setLineDash(dash ? dash.map(v => v * k) : []);
        g.beginPath();
        pts.forEach(([a, c], i) => (i ? g.lineTo(...px(a, c)) : g.moveTo(...px(a, c))));
        g.stroke();
      };
      const area = (pts, colour) => {
        g.fillStyle = colour;
        g.beginPath();
        pts.forEach(([a, c], i) => (i ? g.lineTo(...px(a, c)) : g.moveTo(...px(a, c))));
        g.closePath();
        g.fill();
      };
      // the ground under trees: fallen leaves and shade
      g.fillStyle = PAINT.floor;
      for (const [x, z, high] of treeList()) {
        const r = 1.6 + 0.2 * high,
          [u, v] = px(x, z - off(x));
        g.globalAlpha = 0.3;
        g.beginPath();
        g.arc(u, v, r * 1.35 * k, 0, 7);
        g.fill();
        g.globalAlpha = 0.45;
        g.beginPath();
        g.arc(u, v, r * 0.8 * k, 0, 7);
        g.fill();
      }
      g.globalAlpha = 1;
      const ways = D.lines.map(([wide, kind, ...p]) => ({ wide: wide / 2, kind, pts: pairs(p) }));
      // a drive from most houses to the street that is nearest to them
      const streets = ways.filter(q => q.kind === 0);
      let last = -1;
      for (const [a4, c4, , , , , ,] of D.roofs) {
        const a = a4 / 4,
          c = c4 / 4,
          near = nearest(streets, a, c),
          id = Math.round(a / 14) * 1000 + Math.round(c / 14);
        if (id !== last && near && near.d > 7 && near.d < 48 && hash(Math.round(a), Math.round(c)) < 0.72 && a < 15620)
          line([[a, c], [lerp(a, near.a, 0.5) + 3, lerp(c, near.c, 0.5)], [near.a, near.c]], 3, PAINT.drive); // prettier-ignore
        last = id;
      }
      for (const [kind, ...p] of D.areas) area(pairs(p), [PAINT.parking, PAINT.court, PAINT.pool][kind]);
      for (const q of ways) {
        const inPark = q.kind === 2 && q.pts[0][0] > 15620; // (the drive round the park is 12 ft wide)
        if (q.kind === 1) line(q.pts, q.wide, PAINT.drive);
        if (q.kind === 2) line(q.pts, inPark ? 4.6 : 2.4, PAINT.kerb);
        if (q.kind === 2) line(q.pts, inPark ? 3.7 : 1.8, PAINT.path);
        if (q.kind === 3) line(q.pts, 1.4, PAINT.trail);
      }
      for (const q of streets) line(q.pts, q.wide + 1, PAINT.kerb);
      for (const q of streets) line(q.pts, q.wide, PAINT.street);
      for (const q of streets) if (q.wide > 6) line(q.pts, 0.25, '#c9b25a');
      // the round stone floor the memorial stands on, and the dark foot of every house
      const [mu, mv] = px(...SW.lookoutPointPark.MEMORIAL);
      g.fillStyle = '#cfc8ba';
      g.beginPath();
      g.arc(mu, mv, 9.5 * k, 0, 7);
      g.fill();
      g.fillStyle = '#4a4d3c';
      for (const [a, c, wide, deep, turn] of D.roofs) {
        if (inMemorial(a / 4, c / 4)) continue;
        g.save();
        g.translate(...px(a / 4, c / 4));
        g.scale(kx, ky);
        g.rotate((turn * Math.PI) / 180);
        g.globalAlpha = 0.55;
        g.fillRect(-wide / 8 - 1.2, -deep / 8 - 1.2, wide / 4 + 2.4, deep / 4 + 2.4);
        g.restore();
      }
      g.globalAlpha = 1;
    }
    function nearest(ways, a, c) {
      let best = null;
      for (const { pts } of ways)
        for (let i = 1; i < pts.length; i++) {
          const [a0, c0] = pts[i - 1],
            [a1, c1] = pts[i],
            t = clamp(((a - a0) * (a1 - a0) + (c - c0) * (c1 - c0)) / ((a1 - a0) ** 2 + (c1 - c0) ** 2 || 1), 0, 1),
            d = Math.hypot(lerp(a0, a1, t) - a, lerp(c0, c1, t) - c);
          if (!best || d < best.d) best = { d, a: lerp(a0, a1, t), c: lerp(c0, c1, t) };
        }
      return best;
    }
    let tone = null;
    function tint(x, z, out) {
      tone = tone || { grass: U.lin(0x567034), floor: U.lin(0x3c5222) };
      const n = vnoise(x * 0.06, z * 0.06) * 0.5 + 0.5;
      return out.copy(tone.floor).lerp(tone.grass, 0.25 + 0.35 * n);
    }

    /* ---------- Drawing ---------- */
    function build(api) {
      buildGround(api);
      buildHouses(api);
      SW.lookoutPointPark.build(api, {
        at,
        ground: (x, z) => api.gridH(x, z),
        lines: D.lines.filter(l => l[1] === 4).map(l => pairs(l.slice(2)))
      });
    }

    function buildGround(api) {
      const { THREE, add, sunVis, camera } = api,
        shade = SW.worlds.lookout.shadowTint,
        mat = paint.material(api),
        S = G.step,
        nx = Math.floor((X1 - X0) / S),
        lit = new Map();
      // the hills' shadow, asked every 48 m
      function light(a, c) {
        const f = a / 48,
          h = c / 48,
          i = Math.floor(f),
          j = Math.floor(h),
          one = (i, j) => {
            const key = i * 1e4 + j;
            if (!lit.has(key)) lit.set(key, clamp(sunVis(i * 48, heightAt(i * 48, j * 48) + 2, j * 48 + off(i * 48)), 0, 1));
            return lit.get(key);
          };
        return lerp(lerp(one(i, j), one(i + 1, j), f - i), lerp(one(i, j + 1), one(i + 1, j + 1), f - i), h - j);
      }
      function piece(i0, j0) {
        const P = [],
          C = [],
          UV = [],
          I = [],
          ids = new Map();
        const vert = (i, j, down) => {
          const key = (i * 4096 + j) * 2 + (down ? 1 : 0);
          if (ids.has(key)) return ids.get(key);
          const a = X0 + i * S,
            c = C0 + j * S,
            z = c + off(a),
            k = light(a, c);
          ids.set(key, P.length / 3);
          P.push(a, base(a, z) + 0.05 - (down ? 5 : 0), z);
          C.push(lerp(shade[0], 1, k), lerp(shade[1], 1, k), lerp(shade[2], 1, k));
          UV.push(...paint.uv(a, z));
          return ids.get(key);
        };
        const inside = (i, j) => {
          const a = X0 + i * S;
          return onTop(a, C0 + (j + 0.5) * S + off(a));
        };
        for (let i = i0; i < Math.min(i0 + CHUNK, nx); i++)
          for (let j = j0; j < Math.min(j0 + CHUNK, G.nc - 1); j++) {
            if (!inside(i, j) && !inside(i + 1, j)) continue;
            const [p, q, r, s] = [vert(i, j), vert(i + 1, j), vert(i, j + 1), vert(i + 1, j + 1)];
            I.push(p, r, q, q, r, s);
            if (!i) I.push(vert(i, j, true), r, p, vert(i, j, true), vert(i, j + 1, true), r); // (the edge toward launch goes down into the map's ground)
          }
        if (!I.length) return null;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
        geo.setIndex(I);
        U.normals(geo);
        return geo;
      }
      let left = [];
      for (let i = 0; i < nx; i += CHUNK)
        for (let j = 0; j < G.nc - 1; j += CHUNK) {
          const a = X0 + (i + CHUNK / 2) * S,
            c = C0 + (j + CHUNK / 2) * S,
            r = CHUNK * S * 0.75;
          if (![-1, 0, 1].some(k => span(clamp(a + k * CHUNK * S * 0.49, X0, X1)))) continue;
          left.push({ i, j, at: new THREE.Sphere(new THREE.Vector3(a, heightAt(a, c), c + off(a)), r + 30) });
        }
      const make = q => {
        const geo = piece(q.i, q.j);
        if (geo) add(new THREE.Mesh(geo, mat), false, true);
      };
      api.onView(view => {
        if (!left.length) return;
        left.filter(q => view.intersectsSphere(q.at)).forEach(make);
        left = left.filter(q => !view.intersectsSphere(q.at));
      });
      api.onFill(() => {
        if (!left.length) return false;
        left.sort((a, b) => camera.position.distanceTo(b.at.center) - camera.position.distanceTo(a.at.center));
        make(left.pop());
        return true;
      });
    }

    // Walls with a window to every 3.2 m and storey; the plain wall is in the picture's left eighth
    function wallPicture(g, w, h) {
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(0,0,0,0.07)';
      for (let y = 0; y < h; y += h / 16) g.fillRect(0, y, w, 1.5);
      g.fillStyle = '#f6f4ee';
      g.fillRect(w * 0.33, h * 0.2, w * 0.4, h * 0.52);
      g.fillStyle = '#26303a';
      g.fillRect(w * 0.37, h * 0.24, w * 0.32, h * 0.44);
      g.fillStyle = '#8fa3b0';
      g.fillRect(w * 0.37, h * 0.24, w * 0.32, h * 0.12);
      g.fillStyle = '#f6f4ee';
      g.fillRect(w * 0.52, h * 0.24, w * 0.02, h * 0.44);
      g.fillRect(w * 0.37, h * 0.45, w * 0.32, h * 0.02);
    }
    function roofPicture(g, w, h) {
      g.fillStyle = '#f4f4f4';
      g.fillRect(0, 0, w, h);
      for (let y = 0, r = 0; y < h; y += h / 8, r++) {
        for (let x = 0, n = 0; x < w; x += w / 8, n++) {
          const v = Math.round(205 + 50 * hash(n, r + 40));
          g.fillStyle = `rgb(${v},${v},${v})`;
          g.fillRect(x + (r % 2) * (w / 16), y, w / 8, h / 8);
        }
        g.fillStyle = 'rgba(0,0,0,0.28)';
        g.fillRect(0, y, w, h / 40);
      }
    }
    /* One part of a house, as triangles into W (walls) and R (roof), each { P, C, UV }. Its long side is the ridge's. */
    function house(q, W, R, api) {
      const [a4, c4, w4, d4, deg, lo, hi, kind] = q,
        p = at(a4 / 4, c4 / 4),
        turned = d4 > w4,
        long = (turned ? d4 : w4) / 8 + 0.15, // half sizes, m
        wide = (turned ? w4 : d4) / 8 + 0.15,
        t = (deg * Math.PI) / 180 + (turned ? Math.PI / 2 : 0),
        cs = Math.cos(t),
        sn = Math.sin(t),
        spot = (u, v) => [p.x + u * cs - v * sn, p.z + u * sn + v * cs],
        corners = [[-long, -wide], [long, -wide], [long, wide], [-long, wide]], // prettier-ignore
        feet = corners.map(([u, v]) => api.gridH(...spot(u, v))),
        y0 = Math.min(...feet) - 0.6,
        floor = (Math.min(...feet) + Math.max(...feet)) / 2,
        flat = hi - lo < 9 && wide > 6.5,
        rise = flat ? 0 : clamp(((hi - lo) / 10) * 1.3, wide * 0.5, wide * 0.95),
        eaves = floor + clamp(lo / 10 - rise * 0.15, 2.4, 12),
        home = hash(Math.round(a4 / 60), Math.round(c4 / 60)), // (the parts of one house share their walls)
        wall = api.lin(WALLS[Math.floor(home * WALLS.length)]),
        roof = api.lin(parseInt(D.roofColours[kind], 16)).multiplyScalar(0.62),
        hip = !flat && long > wide * 1.25 && hash(a4, c4) < 0.45 ? wide * 0.8 : 0;
      const put = (M, colour, points, uv) => {
        for (const i of points.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) {
          M.P.push(...points[i]);
          M.C.push(colour.r, colour.g, colour.b);
          M.UV.push(...uv[i]);
        }
      };
      const V = (u, v, y) => {
        const [x, z] = spot(u, v);
        return [x, y, z];
      };
      const storeys = Math.max(1, Math.round((eaves - floor) / 3));
      corners.forEach(([u, v], i) => {
        const [u1, v1] = corners[(i + 1) % 4],
          bays = Math.max(1, Math.round(Math.hypot(u1 - u, v1 - v) / 3.4)),
          foot = ((y0 - floor) / (eaves - floor)) * storeys;
        put(W, wall, [V(u1, v1, y0), V(u, v, y0), V(u, v, eaves), V(u1, v1, eaves)], [[bays, foot], [0, foot], [0, storeys], [bays, storeys]]); // prettier-ignore
      });
      const o = 0.5, // the eaves stand out
        L = long + o,
        B = wide + o,
        e = eaves - (rise * o) / wide,
        top = eaves + rise,
        m = v => v / 2.4; // m to the roof picture
      if (flat) {
        put(R, roof.multiplyScalar(1.15), [V(-L, B, eaves + 0.3), V(L, B, eaves + 0.3), V(L, -B, eaves + 0.3), V(-L, -B, eaves + 0.3)], [[0, 0], [m(2 * L), 0], [m(2 * L), m(2 * B)], [0, m(2 * B)]]); // prettier-ignore
      } else {
        const slope = Math.hypot(B, rise);
        for (const s of [-1, 1]) {
          const pts = [V(-L, s * B, e), V(L, s * B, e), V(L - hip, 0, top), V(-L + hip, 0, top)],
            uv = [[0, 0], [m(2 * L), 0], [m(2 * L - hip), m(slope)], [m(hip), m(slope)]]; // prettier-ignore
          if (s < 0) put(R, roof, [pts[1], pts[0], pts[3], pts[2]], [uv[1], uv[0], uv[3], uv[2]]);
          else put(R, roof, pts, uv);
          // the gable, or the hip's end
          const end = [V(s * (hip ? L : long), -B * (hip ? 1 : wide / B), hip ? e : eaves), V(s * (hip ? L : long), B * (hip ? 1 : wide / B), hip ? e : eaves), V(s * ((hip ? L : long) - hip), 0, top)]; // prettier-ignore
          if (s > 0) [end[0], end[1]] = [end[1], end[0]];
          if (hip) put(R, roof, end, [[0, 0], [m(2 * B), 0], [m(B), m(slope)]]); // prettier-ignore
          else put(W, wall, end, [[0.1, 0.1], [0.15, 0.1], [0.12, 0.15]]); // prettier-ignore
        }
        if (long > 4.5 && hash(c4, a4) < 0.5) {
          // a brick chimney
          const u0 = long * 0.55,
            brick = api.lin(0x8a5140);
          const c = [[u0 - 0.45, -0.9], [u0 + 0.45, -0.9], [u0 + 0.45, 0.3], [u0 - 0.45, 0.3]], // prettier-ignore
            plain = [[0.1, 0.1], [0.15, 0.1], [0.15, 0.15], [0.1, 0.15]]; // prettier-ignore
          c.forEach(([u, v], i) => {
            const [u1, v1] = c[(i + 1) % 4];
            put(W, brick, [V(u1, v1, eaves), V(u, v, eaves), V(u, v, top + 1.1), V(u1, v1, top + 1.1)], plain);
          });
          put(W, brick, [V(...c[3], top + 1.1), V(...c[2], top + 1.1), V(...c[1], top + 1.1), V(...c[0], top + 1.1)], plain);
        }
      }
      api.addBox(p.x, p.z, long, wide, y0, eaves + rise * 0.7, -t, 'chalet');
      return p;
    }
    function buildHouses(api) {
      const { THREE, add, canvasTex } = api,
        repeat = t => {
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          return t;
        },
        walls = SW.cloudShade.add(
          new THREE.MeshLambertMaterial({ vertexColors: true, map: repeat(canvasTex(128, 128, wallPicture, true)) })
        ),
        roofs = SW.cloudShade.add(
          new THREE.MeshLambertMaterial({ vertexColors: true, map: repeat(canvasTex(128, 128, roofPicture, true)), side: THREE.DoubleSide })
        ),
        blocks = new Map();
      const empty = () => ({ P: [], C: [], UV: [] });
      for (const q of D.roofs) {
        if (inMemorial(q[0] / 4, q[1] / 4)) continue;
        const key = Math.floor(q[0] / 4 / TOWN) * 1000 + Math.floor(q[1] / 4 / TOWN);
        if (!blocks.has(key)) blocks.set(key, [empty(), empty()]);
        house(q, ...blocks.get(key), api);
      }
      for (const block of blocks.values())
        block.forEach(({ P, C, UV }, i) => {
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
          geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
          geo.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
          geo.computeVertexNormals();
          const m = new THREE.Mesh(geo, i ? roofs : walls);
          m.name = 'point town';
          add(m, true, true);
        });
    }

    return { west: D.west, cliffs, ground, zone, onTrack, tint, trees, paint, at, build };
  };
})();
