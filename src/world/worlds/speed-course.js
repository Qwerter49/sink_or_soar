/* The speed races of every map: what they have in common. A race is a start on foot, a line over the ground, flag poles to fly between where the line is low and
   rings of light where it is in the air, a lane without trees, and a finish. The courses themselves, as data: dolomites-races.js, jungfrau-races.js. How a race is
   won, its medals and its ghost: modes/race.js. Why it is as it is: docs/DOLOMITES.md, "The speed races".

     SW.speedCourse.sites(COURSES, map)   gives for each course { key: what its map's world(key, S) takes beside its own sky and winds }
     SW.speedCourse.lines                 for the tests: { saslong: { pts, length, at(s) }, ... }, a point every 5 m
   A course (an entry of COURSES):
     start     where you stand, and the bearing of the run
     line      x, z every 20 m, from the start to just behind the finish
     gates     ['flags', s] between two poles, ['ring', s, height (m), climb of the way through, radius], ['finish', s]; s: m along the line
     lane      [from, to] along the line: where it is low, and the woods are cleared
     medals    bronze, silver, gold: the most seconds for each
   map: { tag: over the name in the menu, height(x, z), open: { clear(x, z) }: the map's own "0 no woods here .. 1", which this file wraps,
     ground: { canopy, treeDensity, land, landable, openField, color }: the map's functions that go by it }.
   Uses: util/util.js; once it runs: world/engine-world.js (E), golden/fx/rings.js (the glow of the rings), app/run-state.js (nextGate, racing).
   Used by: world/worlds/dolomites-races.js, jungfrau-races.js. Test: tests/speed-races.cjs. */
(function () {
  'use strict';
  const U = SW.util,
    { smooth } = U,
    FLAGS = { w: 26, h: 15 }, // m: between the poles, and how high they are
    FINISH = { w: 40, h: 28 },
    LANE = 17; // m to each side of the line with no tree

  /* ---------- 1. Their lines and lanes ---------- */
  // The points every STEP m, each with the way it goes (ux, uz) and how far along it is (s)
  function lineOf(C) {
    const n = C.line.length / 2,
      P = i => [C.line[2 * U.clamp(i, 0, n - 1)], C.line[2 * U.clamp(i, 0, n - 1) + 1]],
      pts = [];
    for (let i = 0; i < n - 1; i++)
      for (let k = 0; k < 4; k++) {
        const [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)],
          t = k / 4,
          at = j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3); // prettier-ignore
        pts.push({ x: at(0), z: at(1) });
      }
    let s = 0;
    pts.forEach((p, i) => {
      if (i) s += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
      p.s = s;
      const a = pts[Math.max(0, i - 1)],
        b = pts[Math.min(pts.length - 1, i + 1)],
        d = Math.hypot(b.x - a.x, b.z - a.z);
      p.ux = (b.x - a.x) / d;
      p.uz = (b.z - a.z) / d;
    });
    return {
      pts,
      length: s,
      at: to => pts[U.clamp(Math.round((to / s) * (pts.length - 1)), 0, pts.length - 1)]
    };
  }
  // off(x, z): m from the middle of the lane, 1e9 when it is far
  function laneOf(C, L) {
    const CELL = 40,
      cells = new Map(),
      key = (i, j) => i * 4096 + j;
    for (const p of L.pts) {
      if (!C.lane.some(([a, b]) => p.s >= a && p.s <= b)) continue;
      const k = key(Math.floor(p.x / CELL), Math.floor(p.z / CELL));
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(p);
    }
    return (x, z) => {
      const i = Math.floor(x / CELL),
        j = Math.floor(z / CELL);
      let d = 1e9;
      for (let a = -1; a < 2; a++)
        for (let b = -1; b < 2; b++) for (const p of cells.get(key(i + a, j + b)) || []) d = Math.min(d, Math.hypot(p.x - x, p.z - z));
      return d;
    };
  }
  /* ---------- 2. What stands there ---------- */
  // The gates as the engine takes them (buildGates, world/engine-world.js); own: it makes the poles solid, this file draws them
  const gatesOf = (C, L) =>
    C.gates.map(([type, s, y, climb, r]) => {
      const { x, z, ux, uz } = L.at(s),
        way = { x: ux, z: uz };
      if (type === 'ring') return { type, x, z, y, r, climb, way, own: true };
      const { w, h } = type === 'finish' ? FINISH : FLAGS;
      return { type: 'flags', x, z, width: w, h, way, own: true, finish: type === 'finish' };
    });

  // A pole's banner, W m wide and H high, a little in waves, hanging on the outside (to +x) of its pole's top
  function banner(THREE, W, H) {
    const g = new THREE.PlaneGeometry(W, H, 6, 10),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / W + 0.5;
      p.setXYZ(i, u * W, p.getY(i) - H / 2, 0.35 * u * Math.sin(u * 4 + p.getY(i) * 0.5));
    }
    return g;
  }
  function draw(api, defs) {
    const { THREE, canvasTex, gridH } = api,
      group = new THREE.Group(),
      paint = hex => new THREE.MeshLambertMaterial({ color: U.lin(hex) }),
      light = (hex, more) => new THREE.MeshBasicMaterial({ color: U.lin(hex), ...more }),
      glow = opacity => light(0xffb02e, { transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }),
      white = paint(0xf4f4f4),
      // blue on the left, red on the right, with white arrows that point up
      cloth = hex =>
        new THREE.MeshBasicMaterial({
          side: THREE.DoubleSide,
          map: canvasTex(
            64,
            256,
            (c, w, h) => {
              c.fillStyle = hex;
              c.fillRect(0, 0, w, h);
              c.fillStyle = '#fff';
              for (const y of [40, 110, 180]) {
                c.beginPath();
                for (const [a, b] of [[6, 34], [32, 0], [58, 34], [58, 50], [32, 16], [6, 50]]) c.lineTo(a, y + b); // prettier-ignore
                c.fill();
              }
            },
            true
          )
        }),
      left = cloth('#1559ff'),
      right = cloth('#f01818'),
      poleGeo = new THREE.CylinderGeometry(0.16, 0.24, 1, 8),
      flagGeo = banner(THREE, 2.6, FLAGS.h * 0.72),
      ballGeo = new THREE.SphereGeometry(0.55, 12, 8),
      tops = [], // of each gate with poles: where its two balls sit
      rings = []; // of each ring: { thin, wide }
    defs.forEach((d, i) => {
      if (d.type === 'ring') {
        const up = d.climb,
          put = m => {
            m.position.set(d.x, d.y, d.z);
            m.lookAt(d.x + d.way.x, d.y + up, d.z + d.way.z);
            group.add(m);
            return m;
          };
        rings[i] = {
          thin: put(new THREE.Mesh(new THREE.TorusGeometry(d.r, d.r * 0.035, 8, 64))),
          wide: put(new THREE.Mesh(new THREE.TorusGeometry(d.r, d.r * 0.11, 8, 48)))
        };
        return;
      }
      tops[i] = [-1, 1].map(side => {
        const x = d.x - (d.way.z * side * d.width) / 2,
          z = d.z + (d.way.x * side * d.width) / 2,
          y = gridH(x, z),
          pole = new THREE.Mesh(poleGeo, white),
          flag = new THREE.Mesh(flagGeo, side < 0 ? left : right),
          ball = new THREE.Mesh(ballGeo, white);
        pole.scale.set(1, d.h + 1, 1);
        pole.position.set(x, y + d.h / 2 - 0.5, z);
        pole.castShadow = true;
        flag.position.set(x, y + d.h - 0.2, z);
        flag.rotation.y = Math.atan2(-d.way.x * side, -d.way.z * side);
        ball.position.set(x, y + d.h + 0.3, z);
        group.add(pole, flag, ball);
        return ball.position;
      });
      if (d.finish) {
        // The banner hangs from pole to pole
        const [a, b] = tops[i],
          H = 3.2,
          sheet = new THREE.Mesh(
            new THREE.PlaneGeometry(d.width, H),
            new THREE.MeshBasicMaterial({
              side: THREE.DoubleSide,
              map: canvasTex(
                1024,
                96,
                (c, w, h) => {
                  c.fillStyle = '#111';
                  c.fillRect(0, 0, w, h);
                  c.fillStyle = '#fff';
                  for (let q = 0; q < 64; q++)
                    for (let j = 0; j < 6; j++) if ((q + j) % 2 && (q < 18 || q > 45)) c.fillRect(q * 16, j * 16, 16, 16);
                  c.font = 'bold 76px sans-serif';
                  c.textAlign = 'center';
                  c.textBaseline = 'middle';
                  c.fillText('FINISH', w / 2, h / 2 + 5);
                },
                true
              )
            })
          );
        sheet.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 - 2.2, (a.z + b.z) / 2);
        sheet.rotation.set(0, Math.atan2(-d.way.x, -d.way.z), Math.atan2(b.y - a.y, d.width));
        group.add(sheet);
      }
    });
    // The gate that is next: gold balls that shine on its poles, or its ring at its brightest
    const gold = light(0xffc24a),
      thin = { wait: light(0xffc857), next: light(0xffe9a8) },
      wide = { wait: glow(0.16), next: glow(0.34) },
      lamps = [-1, 1].map(() => {
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 10), gold),
          halo = new THREE.Mesh(new THREE.SphereGeometry(2.1, 14, 10), glow(0.28));
        lamp.add(halo);
        group.add(lamp);
        return lamp;
      }),
      FX = SW.goldenFx && SW.goldenFx.rings ? SW.goldenFx : null, // (not on a page without Golden Hour)
      hoops = FX && FX.rings({ parent: group }),
      hoopOf = defs.map((d, i) => i).filter(i => rings[i]);
    if (hoops)
      hoops.set(
        hoopOf.map(i => {
          const { x, y, z, way, climb, r } = defs[i];
          return { x, y, z, nx: way.x, ny: climb, nz: way.z, r };
        })
      );
    // Ultra and Max turn light above white into glow, so there the rings and balls are as many times brighter (at 1 they look painted)
    const BRIGHT = 4,
      shiny = [gold, thin.wait, thin.next, wide.wait, wide.next, ...lamps.map(l => l.children[0].material)].map(m => [m, m.color.clone()]);
    let shown = -1,
      bright = 1;
    function shine(to) {
      bright = to;
      for (const [m, color] of shiny) m.color.copy(color).multiplyScalar(to);
    }
    function show() {
      shown = nextGate;
      rings.forEach((R, i) => {
        R.thin.visible = R.wide.visible = i >= shown;
        R.thin.material = i === shown ? thin.next : thin.wait;
        R.wide.material = i === shown ? wide.next : wide.wait;
      });
      if (hoops)
        hoopOf.forEach((i, k) => {
          if (i === shown - 1 && E.gates[i] && E.gates[i].state === 'hit') hoops.flash(k);
          else hoops.state(k, i < shown ? 'gone' : i === shown ? 'next' : 'wait');
        });
      const at = tops[shown];
      lamps.forEach((lamp, k) => {
        lamp.visible = !!at;
        if (at) lamp.position.copy(at[k]);
      });
    }
    api.add(group);
    api.onMode(m => (group.visible = m === 'race'));
    api.onUpdate(dt => {
      if (!group.visible) return;
      if (shown !== nextGate) show();
      const hdr = ['ultra', 'max'].includes(SW.gfx.level());
      if (bright !== (hdr ? BRIGHT : 1)) shine(hdr ? BRIGHT : 1);
      if (!hoops) return;
      FX.u.gain.value = hdr ? FX.tune.hdrGain : 1; // (as golden/fx/stage.js does)
      FX.frame(dt, api.camera, E.renderer);
      hoops.update(dt);
    });
  }

  /* ---------- 3. The sites ---------- */
  const lines = {},
    miles = m => (m / 1609.34).toFixed(1),
    feet = m => (Math.round(m / 0.3048 / 10) * 10).toLocaleString('en-US');
  function sites(COURSES, map) {
    // Only in the world of a race: its functions of the ground are asked with its lane open, and the woods of the map's other sites stay as they are
    const clear = map.open.clear;
    let lane = null,
      start = null;
    map.open.clear = (x, z) =>
      clear(x, z) * (lane ? smooth(LANE, LANE + 9, lane(x, z)) * smooth(75, 130, Math.hypot(x - start.x, z - start.z)) : 1);
    const open =
      (off, from, f) =>
      (...of) => {
        lane = off;
        start = from;
        const r = f(...of);
        lane = null;
        return r;
      };
    const out = {};
    for (const [key, C] of Object.entries(COURSES)) {
      const L = (lines[key] = lineOf(C)),
        off = laneOf(C, L),
        defs = gatesOf(C, L),
        end = L.pts[L.pts.length - 1],
        drop = map.height(C.start.x, C.start.z) - map.height(end.x, end.z),
        finish = { x: end.x, z: end.z, r: 60, name: 'FINISH' };
      out[key] = {
        name: C.name,
        blurb: C.blurb,
        start: { ...C.start },
        lz: finish,
        front: [],
        still: true,
        off, // (m from the middle of the lane)
        keep: (x, z) => off(x, z) > LANE + 6 && Math.hypot(x - C.start.x, z - C.start.z) > 45,
        cars: (x, z) => off(x, z) > LANE + 6,
        build: api => draw(api, defs),
        more: {
          sub: `Speed race · ${miles(L.length)} mi · ${feet(drop)} ft down`,
          tag: map.tag,
          only: ['race'],
          feature: 'speedRaces',
          gliders: ['t3', 'rx'],
          race: {
            name: `${C.name} race`,
            sub: `${defs.length} gates, ${miles(L.length)} miles`,
            help: 'The fastest time wins. Every stretch flown close to the ground or the rock takes seconds off, a missed gate adds 5. R starts again.',
            medals: C.medals
          },
          course: { version: 1 }, // (change it when a course changes: ghosts of the old one are forgotten, and bests start afresh)
          ...Object.fromEntries(Object.entries(map.ground).map(([k, f]) => [k, open(off, C.start, f)])),
          gates: () => defs,
          corridorScale: 0, // (the lane is clear already, and the rings are over the trees)
          lzAt: () => finish,
          lzM: (x, z) => Math.hypot(x - finish.x, z - finish.z) / finish.r
        }
      };
    }
    return out;
  }
  SW.speedCourse = { sites, lines };
})();
