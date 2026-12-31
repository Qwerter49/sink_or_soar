/* The chalk talk: the first time you come to a flying site in career mode, its guru draws the site on a chalk board, a few lines at a time,
   and says how to fly it. The board is a top view drawn from the site's own ground (contour lines) with launch up the board, and each page
   adds its marks. The pages are those of somebody talking (ui/talk.js), with SKIP.
     SW.chalk.pages(site)   the pages of the talk at `site` (a world key), or [] where there is none. Call it once the site's world is built
     SW.chalk.has(site)     is there a talk for it?
     SW.chalk.show(site, then)   say it now, then `then`
   Which talk is due: modes/career.js talkDue.
   To add a site: an entry in TALKS with who tells it and its points. A point is what they say and its marks, in the world's metres:
     ['launch'] ['field'] ['wind'] (into your face on launch) ['wind', [x, z], [dx, dz]] (at a place, blowing toward dx, dz)
     ['lift', [[x, z], ...], words, above]   a band where the air goes up        ['thermal', [x, z], words, beside]
     ['ring', metres, words]          a circle round the landing field
     ['path', [[x, z], ...], words]   a way to fly                        ['danger', [[x, z], ...], words]   a line to keep clear of
     ['nogo', words, [x, z]]          hatches the ground you can't land on, with the words at the place
     ['text', [x, z], words]
   A site without an entry gets a short talk of launch and landing field.
   Uses: ui/talk.js, app/shared.js. Used by: ui/career-ui.js, ui/van-home.js. Test: npm run chalk. */
'use strict';
SW.chalk = (() => {
  const W = 300, // the board, in its own units
    WIDE = 232, // its height on a wide screen, and on a phone held upright
    TALL = 360,
    CELLS = 64, // of the grid the ground is read on, across
    LEVELS = 7, // contour lines
    FLAT = 150; // m: ground with less height in it than this has no contour lines

  const along = (world, from, to, off, n = 24) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const x = from + ((to - from) * i) / n;
      return [x, (world.brow || world.rimZ)(x) + off];
    });

  // The talks. The words are true for how the site flies here: its world file and docs/ say why
  const TALKS = {
    lookout: {
      who: 'dusty',
      points: [
        ['Okay, dude, the whole mountain on one board. The ramp looks north-west. You want the wind in your face.', ['launch'], ['wind']],
        [
          'Wind hits the cliff and goes up. Fly along the edge, a little out in front of it. That band is your elevator.',
          w => ['lift', along(w, -2200, 2200, -70), 'RIDGE LIFT']
        ],
        [
          'Never drift back over the top. Behind the edge the air sinks and tumbles you around.',
          w => ['danger', along(w, -900, 900, 420), 'SINK AND ROTOR']
        ],
        ['The field is down in the valley. Get over it with height to spare, then downwind, base, final, into the wind.', ['field']]
      ]
    },
    hensons: {
      who: 'greg',
      points: [
        [
          'Welcome to Henson’s. The ramp faces north-west. West round to north is good, 20 mph is the limit, and noon to four gets rowdy.',
          ['launch'],
          ['wind']
        ],
        ['The ridge is short. Stay near launch and well out in front.', w => ['lift', along(w, -1300, 900, -70), 'RIDGE', true]],
        [
          'No lift? Fly out over the foothills. They set off thermals all day, and the field is an easy glide behind them.',
          ['thermal', [-242, -1255]],
          ['thermal', [458, -1525]],
          ['thermal', [-702, -1435]],
          ['text', [-150, -1850], 'FOOTHILLS']
        ],
        [
          'Land on a mown strip in the field. There are power lines past its short end and along Henson Gap Road.',
          ['field'],
          w => ['danger', w.wires[0].map(p => [p.x, p.z]), 'WIRES', true],
          w => ['danger', w.wires[1].map(p => [p.x, p.z])]
        ]
      ]
    },
    niederhorn: {
      who: 'lena',
      points: [
        [
          'Grüezi, Lena here. Breathe first. You run off this wooden ramp to the west, and the cliff falls away under your feet.',
          ['launch'],
          ['wind']
        ],
        [
          'The air climbs the cliff straight out in front. Circle there until you are well over the top.',
          ['thermal', [-14809, -13192], 'CLIFF', true]
        ],
        [
          'Then turn left, round the corner and along the sunny side over Beatenberg. Behind a crest, downwind, the air sinks.',
          [
            'path',
            [
              [-14809, -13192],
              [-14700, -11900],
              [-12700, -11700],
              [-10546, -10010]
            ]
          ],
          ['thermal', [-12762, -11921], 'BEATENBERG', true]
        ],
        [
          'Land at Lehn, by the lake, 4,500 feet down. The wind there comes from the west. Never come in low over the water.',
          ['field'],
          ['wind', [-10300, -7700], [1, 0.09]],
          ['text', [-13300, -7800], 'LAKE THUN'],
          ['text', [-7700, -10700], 'INTERLAKEN']
        ]
      ]
    },
    murren: {
      who: 'lena',
      points: [
        ['Mürren, my home. You run down this meadow, and then the wall of the valley drops away under you.', ['launch'], ['wind']],
        [
          'The sun is on the rock, so the air climbs the wall. Circle there and climb in steps. Snow gives you nothing.',
          ['thermal', [-5117, 3798], 'THE WALL']
        ],
        [
          'Behind a crest, downwind, the air sinks and is rough. Things are bigger here than they look, so keep your height.',
          ['text', [-5000, 3000], 'KEEP HEIGHT']
        ],
        [
          'Land at Stechelberg by the cable car. The valley wind blows up the floor from the north, so land into it.',
          ['field'],
          ['wind', [-4442, 3802], [0, 1]]
        ]
      ]
    },
    mannlichen: {
      who: 'lena',
      points: [
        ['Männlichen. You run down the meadow toward Grindelwald, with the north face of the Eiger on your right.', ['launch'], ['wind']],
        [
          'Just out in front, over the shoulder of the meadow, there is a thermal. Climb there before you go.',
          ['thermal', [-1041, -2499], 'THERMAL', true]
        ],
        [
          'Grund is four miles out and 4,100 feet down. Into the wind that is a long glide, so take the lift on the way.',
          [
            'path',
            [
              [-1041, -2499],
              [2000, -2900],
              [5310, -3290]
            ]
          ]
        ],
        ['At Grund the valley wind comes from the west. Land into it.', ['field'], ['wind', [5310, -3290], [1, 0]]]
      ]
    },
    schilthorn: {
      who: 'lena',
      points: [
        ['The Schilthorn. Short and stony: a few steps and the scree falls away. Run like you mean it.', ['launch'], ['wind']],
        [
          'You glide down past the Birg and over Mürren, then over the big wall. Climb on sunny rock, never over snow.',
          [
            'path',
            [
              [-9588, 3715],
              [-7906, 3113],
              [-5400, 3600]
            ]
          ],
          ['thermal', [-7906, 3113], 'BIRG']
        ],
        [
          'The field is 6,900 feet below, at Stechelberg. There is time, but not to get lost behind a ridge.',
          [
            'path',
            [
              [-5400, 3600],
              [-4442, 3802]
            ]
          ],
          ['field']
        ],
        ['Down there the valley wind comes from the north. Land into it.', ['wind', [-4442, 3802], [0, 1]]]
      ]
    },
    paradise: {
      who: 'bev',
      // North up, as far as this round the field, m: the swamp is on it
      box: { x0: -20000, x1: 14000, z0: -8000, z1: 19000 },
      points: [
        ['Welcome to flatland, hon. No hill here: the tug takes you off the grass and lets you go at 2,500 feet.', ['field']],
        [
          'All your lift is thermals. Go cloud to cloud. They line up in streets along the south wind.',
          ['wind', [9000, 9000], [0, -1]],
          ['thermal', [7000, -2500]],
          ['thermal', [7400, 2500]],
          ['thermal', [7800, 7500], 'CLOUD STREET']
        ],
        ['Down there is the Green Swamp: weak lift and nowhere to land. Go round it.', ['nogo', 'GREEN SWAMP', [-12000, 13500]]],
        ['Always have a field you can reach. Come home with height to spare, and land into the wind.', ['ring', 4500, 'STAY IN REACH']]
      ]
    }
  };
  const PLAIN = {
    who: 'dusty',
    points: [
      ['New hill, dude. Here is where you run off it. Keep the wind in your face.', ['launch'], ['wind']],
      ['And here is where you land. Look at it from the air before you need it.', ['field']]
    ]
  };

  // Lookout's board is only there to ask for, so it has its own switch; the others come with their sites' switches
  const has = site => site in TALKS && (site !== 'lookout' || !!(window.SW_FEATURES || {}).chalkTalk);
  let H = WIDE; // of the board being drawn

  /* ---------- The board ---------- */
  const height = (world, x, z) => (world.height ? world.height(x, z) : E.groundAt(x, z));
  const field = world => world.lz || { x: 0, z: 0 };

  /* How the world lies on the board: launch up (a site with no hill to run off keeps north up), and as much of it as holds every mark.
     Returns { at(x, z) -> [u, v] on the board, back(u, v) -> [x, z], scale (units a metre) } */
  function frame(world, talk, marks) {
    const s = world.start || { x: 0, z: 0 },
      flat = !!talk.box,
      fx = flat ? 0 : s.dx || 0,
      fz = flat ? -1 : s.dz || (s.dx ? 0 : -1),
      turn = (x, z) => [-fz * x + fx * z, -(fx * x + fz * z)]; // (right, then down the board)
    const pts = talk.box
      ? [
          [talk.box.x0, talk.box.z0],
          [talk.box.x1, talk.box.z1]
        ]
      : [[s.x, s.z], [field(world).x, field(world).z], ...marks.flatMap(m => m.points)];
    const t = pts.map(([x, z]) => turn(x, z)),
      us = t.map(p => p[0]),
      vs = t.map(p => p[1]),
      cu = (Math.min(...us) + Math.max(...us)) / 2,
      cv = (Math.min(...vs) + Math.max(...vs)) / 2,
      scale = Math.min(
        (W - 50) / Math.max(400, Math.max(...us) - Math.min(...us)),
        (H - 40) / Math.max(400, Math.max(...vs) - Math.min(...vs))
      );
    return {
      scale,
      at(x, z) {
        const [u, v] = turn(x, z);
        return [W / 2 + (u - cu) * scale, H / 2 + (v - cv) * scale];
      },
      back(u, v) {
        const r = (u - W / 2) / scale + cu,
          d = (v - H / 2) / scale + cv;
        return [-fz * r - fx * d, fx * r - fz * d];
      }
    };
  }
  const f1 = n => n.toFixed(1);
  // Contour lines of the ground on the board (marching squares), as one path
  function contours(world, F) {
    const nx = CELLS,
      ny = Math.round((CELLS * H) / W),
      cell = W / nx,
      h = [];
    let low = 1e9,
      high = -1e9;
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const y = height(world, ...F.back(i * cell, j * cell));
        h.push(y);
        low = Math.min(low, y);
        high = Math.max(high, y);
      }
    if (!(high - low > FLAT)) return '';
    let d = '';
    for (let l = 1; l <= LEVELS; l++) {
      const level = low + ((high - low) * l) / (LEVELS + 1);
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const k = j * (nx + 1) + i,
            c = [
              [i, j, h[k]],
              [i + 1, j, h[k + 1]],
              [i + 1, j + 1, h[k + nx + 2]],
              [i, j + 1, h[k + nx + 1]]
            ],
            cut = [];
          for (let e = 0; e < 4; e++) {
            const a = c[e],
              b = c[(e + 1) % 4];
            if (a[2] > level !== b[2] > level) {
              const q = (level - a[2]) / (b[2] - a[2]);
              cut.push([(a[0] + (b[0] - a[0]) * q) * cell, (a[1] + (b[1] - a[1]) * q) * cell]);
            }
          }
          for (let e = 0; e + 1 < cut.length; e += 2) d += `M${f1(cut[e][0])} ${f1(cut[e][1])}L${f1(cut[e + 1][0])} ${f1(cut[e + 1][1])}`;
        }
    }
    return d;
  }
  // Hatching over the swamp, or where there is none to tell of, over the ground where you can't land
  function hatch(world, F) {
    let d = '';
    const STEP = 6,
      NEAR = [-900, 0, 900];
    // (a swamp: only where most of the ground 1.8 km across is, so that the many small ones don't fill the board)
    const no = (x, z) =>
      world.swampy ? NEAR.reduce((n, dx) => n + NEAR.filter(dz => world.swampy(x + dx, z + dz)).length, 0) > 4 : !world.openField(x, z);
    for (let v = STEP / 2; v < H; v += STEP)
      for (let u = STEP / 2; u < W; u += STEP) if (no(...F.back(u, v))) d += `M${f1(u - 2.5)} ${f1(v + 2.5)}l5 -5`;
    return d;
  }

  const words = (u, v, text, kind, side) => {
    const anchor = side || (u < 60 ? 'start' : u > W - 60 ? 'end' : 'middle'),
      x = Math.min(W - 4, Math.max(4, u)),
      y = Math.min(H - 5, Math.max(11, v));
    return `<text x="${f1(x)}" y="${f1(y)}" text-anchor="${anchor}" class="${kind}">${text}</text>`;
  };
  const stroke = (d, kind, more = '') => `<path d="${d}" class="${kind}"${more}/>`;
  const line = pts => pts.map((p, i) => `${i ? 'L' : 'M'}${f1(p[0])} ${f1(p[1])}`).join('');
  // An arrow's head at b, coming from a
  function head(a, b, kind) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      x = (b[0] - a[0]) / l,
      y = (b[1] - a[1]) / l;
    return stroke(line([[b[0] - 7 * x - 4.5 * y, b[1] - 7 * y + 4.5 * x], b, [b[0] - 7 * x + 4.5 * y, b[1] - 7 * y - 4.5 * x]]), kind);
  }
  // One mark: { points (world, for the frame), draw(F, world) -> svg }
  function mark(m, world) {
    if (typeof m === 'function') m = m(world);
    const [type, a, b, beside] = m,
      s = world.start || { x: 0, z: 0 };
    if (type === 'launch')
      return {
        points: [[s.x, s.z]],
        draw(F) {
          const [u, v] = F.at(s.x, s.z);
          return (
            stroke(`M${f1(u - 6)} ${f1(v - 6)}l12 12M${f1(u + 6)} ${f1(v - 6)}l-12 12`, 'white bold') + words(u, v + 19, 'LAUNCH', 'white')
          );
        }
      };
    if (type === 'field') {
      const z = field(world);
      return {
        points: [[z.x, z.z]],
        draw(F) {
          const [u, v] = F.at(z.x, z.z);
          return stroke(`M${f1(u - 9)} ${f1(v)}a9 9 0 1 0 18 0a9 9 0 1 0 -18 0`, 'green bold') + words(u, v - 14, 'LAND HERE', 'green');
        }
      };
    }
    if (type === 'wind')
      return {
        points: a ? [a] : [],
        draw(F) {
          // Blowing toward `to` (on launch: into your face, so down the board), its head 20 units short of the place
          let tip, tail;
          if (a) {
            const p = F.at(a[0], a[1]),
              q = F.at(a[0] + b[0] * 100, a[1] + b[1] * 100),
              l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1,
              x = (q[0] - p[0]) / l,
              y = (q[1] - p[1]) / l;
            tip = [p[0] - 13 * x, p[1] - 13 * y];
            tail = [p[0] - 38 * x, p[1] - 38 * y];
          } else {
            // (beside the launch mark, so that what lies just out in front does not cover it)
            const [u, v] = F.at(s.x, s.z);
            tip = [u - 24, v - 2];
            tail = [u - 24, v - 30];
          }
          return (
            stroke(line([tail, tip]), 'blue bold') + head(tail, tip, 'blue bold') + words(tail[0], tail[1] + (a ? 13 : -4), 'WIND', 'blue')
          );
        }
      };
    if (type === 'lift')
      return {
        points: a,
        draw(F) {
          const pts = a.map(p => F.at(...p)),
            mid = pts[Math.floor(pts.length * 0.18)],
            ups = pts
              .filter((_, i) => i % 3 === 1)
              .map(([u, v]) => `M${f1(u - 3.5)} ${f1(v + 1)}l3.5 -5l3.5 5`)
              .join('');
          return (
            stroke(line(pts), 'yellow band') + stroke(ups, 'yellow') + (b ? words(mid[0], mid[1] + (beside ? -11 : 19), b, 'yellow') : '')
          );
        }
      };
    if (type === 'thermal')
      return {
        points: [a],
        draw(F) {
          const [u, v] = F.at(...a);
          let d = '';
          for (let i = 0; i <= 40; i++) {
            const t = (i / 40) * Math.PI * 4.5,
              r = 2 + (9 * i) / 40;
            d += `${i ? 'L' : 'M'}${f1(u + r * Math.cos(t))} ${f1(v + r * Math.sin(t))}`;
          }
          return stroke(d, 'yellow') + (b ? (beside ? words(u + 14, v + 4, b, 'yellow', 'start') : words(u, v - 15, b, 'yellow')) : '');
        }
      };
    if (type === 'path' || type === 'danger')
      return {
        points: a,
        draw(F) {
          const pts = a.map(p => F.at(...p)),
            kind = type === 'path' ? 'white dashed' : 'red bold',
            mid = pts[Math.floor(pts.length / 2)];
          return (
            stroke(line(pts), kind) +
            (type === 'path' ? head(pts[pts.length - 2], pts[pts.length - 1], 'white') : '') +
            (b ? words(mid[0], mid[1] + (beside ? -8 : 14), b, type === 'path' ? 'white' : 'red') : '')
          );
        }
      };
    if (type === 'ring') {
      const z = field(world);
      return {
        points: [[z.x, z.z]],
        draw(F) {
          const [u, v] = F.at(z.x, z.z),
            r = a * F.scale;
          return (
            stroke(
              `M${f1(u - r)} ${f1(v)}a${f1(r)} ${f1(r)} 0 1 0 ${f1(2 * r)} 0a${f1(r)} ${f1(r)} 0 1 0 ${f1(-2 * r)} 0`,
              'green dashed'
            ) + words(u, v - r - 5, b, 'green')
          );
        }
      };
    }
    if (type === 'nogo')
      return {
        points: [],
        draw: F => stroke(hatch(world, F), 'red thin') + words(...F.at(...b), a, 'red big')
      };
    return { points: [a], draw: F => words(...F.at(...a), b, 'yellow') };
  }

  // Which way is north: a needle in the top corner
  function north(F, marks) {
    const a = F.at(0, 0),
      b = F.at(0, -1000),
      l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      x = (b[0] - a[0]) / l,
      y = (b[1] - a[1]) / l,
      at = marks.flatMap(m => m.points).map(p => F.at(...p)),
      room = ([u, v]) => Math.min(...at.map(p => Math.hypot(p[0] - u, p[1] - v))),
      c = [
        [W - 20, 22],
        [20, 22],
        [W - 20, H - 24]
      ].reduce((best, q) => (room(q) > room(best) ? q : best)),
      tip = [c[0] + 9 * x, c[1] + 9 * y],
      tail = [c[0] - 9 * x, c[1] - 9 * y];
    return stroke(line([tail, tip]), 'white') + head(tail, tip, 'white') + words(c[0] + 16 * x, c[1] + 16 * y + 4, 'N', 'white', 'middle');
  }

  // The talk's pages, each with the board as it is by then: what is new on it is drawn as you watch
  function pages(site) {
    const world = E.world,
      talk = TALKS[site] || PLAIN;
    if (!world || world.key !== site) return [];
    H = window.innerHeight > window.innerWidth ? TALL : WIDE;
    const points = talk.points.map(([text, ...marks]) => [text, marks.map(m => mark(m, world))]),
      all = points.flatMap(p => p[1]),
      F = frame(world, talk, all),
      ground = stroke(contours(world, F), 'ground'),
      layers = points.map(([, marks]) => marks.map(m => m.draw(F)).join(''));
    return points.map(([text], i) => ({
      who: talk.who,
      text,
      html:
        `<svg class="chalk ccMap" viewBox="0 0 ${W} ${H}" role="img" aria-label="Chalk drawing of ${escHtml(world.name)}">${ground}` +
        `${layers.slice(0, i).join('')}<g class="new">${layers[i]}</g>` +
        `<text x="7" y="${H - 7}" class="white big">${escHtml(world.name.toUpperCase())}</text>${north(F, all)}</svg>`,
      button: i === points.length - 1 ? 'LET’S FLY' : 'NEXT',
      ...(i < points.length - 1 ? { other: ['SKIP', null, true] } : {})
    }));
  }
  function show(site, then) {
    const list = pages(site);
    if (!list.length) return then && then();
    SW.talk.show(list, then);
  }
  return { has, pages, show };
})();
