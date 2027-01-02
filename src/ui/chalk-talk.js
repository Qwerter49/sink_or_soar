/* The chalk talk: the first time you come to a flying site in career mode, its guru draws the site on a chalk board, a few lines at a time,
   and says how to fly it. The board is a top view of the site's own ground (ui/chalk-map.js paints it, contour lines on top) with launch up
   the board, a scale and north, and each page adds its marks. A last page draws the landing field close up, into the wind up the board.
   The pages are those of somebody talking (ui/talk.js), with SKIP.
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
     ['text', [x, z], words]           ['name', [x, z], words]  the name of a place, small
   close: the last page, { text, wind, along }: wind = [dx, dz] the air at the field goes toward, where it is not the wind of the launch; along = [dx, dz] the
     way of the final, where it is not straight into the wind.
   On the Jungfrau and Rio maps the peaks, villages and lakes on the board are named by themselves (SW.jungfrau.PLACES, SW.rio.PLACES, SW.moab.PLACES, SW.valle.PLACES, SW.dolomites.PLACES).
   A site without an entry gets a short talk of launch and landing field.
   Uses: ui/chalk-map.js, ui/talk.js, app/shared.js. Used by: ui/career-ui.js, ui/van-home.js. Test: npm run chalk. */
'use strict';
SW.chalk = (() => {
  const W = 300, // the board, in its own units
    WIDE = 232, // its height on a wide screen, and on a phone held upright
    TALL = 360,
    CELLS = 64, // of the grid the ground is read on, across
    LEVELS = 7, // contour lines
    FLAT = 150, // m: ground with less height in it than this has no contour lines
    CLOSE = 380, // m: a close-up of the landing field reaches this far from its middle, up and down the board
    SCALES = [
      [500 * 0.3048, '500 FT'],
      [1000 * 0.3048, '1000 FT'],
      [804.7, '\u00bd MILE'],
      [1609.3, '1 MILE'],
      [3218.7, '2 MILES'],
      [8046.7, '5 MILES']
    ];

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
      ],
      close: {
        text: 'Here it is up close, dude. Final goes up the board, along the field. Check out the trees and the creek before you need to.'
      }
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
          w => ['danger', w.wires[0].map(p => [p.x, p.z])],
          w => ['danger', w.wires[1].map(p => [p.x, p.z]), 'WIRES']
        ]
      ],
      close: {
        text: 'Here’s the field from above. Final goes up the board, along the mown strip. Know where the wires and the trees are first.'
      }
    },
    rio: {
      who: 'bia',
      points: [
        ['Oi, I’m Bia! Run hard down the ramp, toward the sea. The breeze comes up the slope into your face.', ['launch'], ['wind']],
        [
          'Circle straight out in front and climb. Then past Pedra da Gávea, on your right: the breeze goes up its face.',
          ['thermal', [260, 420], 'CLIMB HERE', true],
          [
            'lift',
            [
              [-60, 800],
              [-60, 1050],
              [-130, 1350]
            ],
            ''
          ]
        ],
        ['You land right on the sand, by our club. The sea is no landing field, okay?', ['field'], ['text', [300, 2100], 'ATLANTIC']]
      ],
      close: {
        text: 'Final goes east along the beach, the surf on your right. I’ll have a coconut ready.',
        wind: [-0.87, -0.5],
        along: [0.95, -0.3]
      }
    },
    moab: {
      who: 'cody',
      points: [
        [
          'Hey, I’m Cody. No ramp here. Run hard over the rock and right off the edge. Northwest wind comes straight up it.',
          ['launch'],
          ['wind']
        ],
        [
          'Circle out in front of the cliff and climb. The more height you take, the more country you get.',
          ['thermal', [-560, -170], 'CLIMB HERE', true]
        ],
        [
          'Got height? Go round the end of the mesa to Kane Creek. Low? Straight ahead is a flat bench by the river. The river itself is no field.',
          [
            'path',
            [
              [-560, -170],
              [-60, -500],
              [1262, -3070]
            ]
          ],
          ['field'],
          ['text', [-2480, -260], 'RIVER FIELD']
        ]
      ],
      close: { text: 'This is Kane Creek. Land into the wind, and watch for brush. Don’t chase the edge of the field.' }
    },
    penon: {
      who: 'lupe',
      points: [
        [
          '¡Hola! I’m Lupe, I teach at the school by the lake. Here you just run down the grass. South-west wind, straight in your face.',
          ['launch'],
          ['wind']
        ],
        [
          'The house thermal stands over the bowl, straight out. Don’t turn left low: the spur there is higher than you are.',
          ['thermal', [-161, 408], 'CLIMB HERE', true]
        ],
        [
          'Then follow the sunny edge to the rock, a mile and a half to your right. Everybody here climbs at the rock and the cliffs beside it.',
          [
            'path',
            [
              [-161, 408],
              [-1100, 560],
              [-2050, 520]
            ]
          ],
          ['thermal', [-2710, 164], 'THE ROCK']
        ],
        [
          'You land at the Piano, big and flat, an easy glide. The lake is nine miles north over the woods. Not today!',
          [
            'path',
            [
              [-2050, 520],
              [-1462, 2084]
            ]
          ],
          ['field']
        ]
      ],
      close: { text: 'This is the Piano. Land into the wind, feet on the straw. The tacos are at that corner, by the cars.' }
    },
    rodella: {
      who: 'nives',
      points: [
        [
          'Bon dì! I am Nives. This is Col Rodella. The meadow is steep, so two good steps and you fly. The wind comes up the slope.',
          ['launch'],
          ['wind']
        ],
        [
          'Right in front of you stands our house thermal. We call it the shoe box, because it is small. Circle tight and climb there first.',
          ['thermal', [-430, 232], 'SHOE BOX', true]
        ],
        [
          'Then right, along the west flank, in the afternoon sun. Behind the big walls the air goes down, so stay on the bright side.',
          [
            'path',
            [
              [-430, 232],
              [-1150, 500],
              [-900, 1500]
            ]
          ]
        ],
        [
          'You land at Campitello. In the afternoon the valley wind is strong there, up the valley from the south-west. Land into it.',
          ['field'],
          ['wind', [-700, 1950], [0.77, -0.64]]
        ]
      ],
      close: {
        text: 'This is Campitello, the field by the river. Final goes up the board, into the valley wind.',
        wind: [0.77, -0.64]
      }
    },
    cortina: {
      who: 'nives',
      points: [
        [
          'Duca d’Aosta. An easy slope, and the Tofane right behind you. It looks to the east: be in the air around noon, before the sun goes round.',
          ['launch'],
          ['wind']
        ],
        [
          'Straight out over the meadow stands a thermal. Climb before you go anywhere: between here and the field there are only woods.',
          ['thermal', [25600, -4460], 'CLIMB HERE', true]
        ],
        [
          'Then past the town to Campo di Sotto, two miles out and 3,000 ft down. The wind there comes up the valley, from the south.',
          [
            'path',
            [
              [25600, -4460],
              [27600, -3300],
              [28841, -2771]
            ]
          ],
          ['field'],
          ['wind', [28841, -2771], [-0.17, -0.98]]
        ]
      ],
      close: {
        text: 'This is Campo di Sotto. Final goes up the board, into the south wind.',
        wind: [-0.17, -0.98]
      }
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
      ],
      close: {
        text: 'Lehn from above. Final goes up the board, into the west wind. Look at the houses and trees round it now.',
        wind: [1, 0.09]
      }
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
      ],
      close: {
        text: 'Stechelberg from above. Final goes up the board, into the valley wind. The walls stand close, so plan early.',
        wind: [0, 1]
      }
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
      ],
      close: {
        text: 'Grund from above. Final goes up the board, into the west wind. Look for the houses and the river first.',
        wind: [1, 0]
      }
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
      ],
      close: { text: 'Stechelberg from above. Final goes up the board, into the wind, between the walls of the valley.', wind: [0, 1] }
    },
    paradise: {
      who: 'bev',
      // North up, as far as this round the field, m: the swamp is on it
      box: { x0: -20000, x1: 14000, z0: -8000, z1: 19000 },
      points: [
        [
          'Welcome to flatland, hon. No hill here: the tug takes you off the grass, north, south or east, and lets you go at 2,500 feet.',
          ['field']
        ],
        [
          'All your lift is thermals. Go cloud to cloud. They line up in streets along the wind.',
          ['wind', [9000, 9000], [0, -1]],
          ['thermal', [7000, -2500]],
          ['thermal', [7400, 2500]],
          ['thermal', [7800, 7500], 'CLOUD STREET']
        ],
        [
          'Nothing working? Try Mickey Mouse lake, the one with the ears, just northwest of the field. That’s our house thermal.',
          ['thermal', [-1270, -1240], 'HOUSE THERMAL']
        ],
        ['Down there is the Green Swamp: weak lift and nowhere to land. Go round it.', ['nogo', 'GREEN SWAMP', [-12000, 13500]]],
        ['Always have a field you can reach. Come home with height to spare.', ['ring', 4500, 'STAY IN REACH']]
      ],
      close: {
        text: 'Two runways cross, so there’s a final for any wind: downwind, base, final. Hot shots land by the clubhouse, where we break down.',
        wind: [0, -1]
      }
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

  const unit = (x, z) => {
    const l = Math.hypot(x, z) || 1;
    return [x / l, z / l];
  };
  // The way the air goes at the landing field: what the talk says, else into the face of whoever stands on launch
  function windAt(world, talk) {
    const s = world.start || {};
    return talk.close.wind ? unit(...talk.close.wind) : unit(-(s.dx || 0), -(s.dz || -1));
  }
  // The heading of the final: along the field's own line where it has one (lz.hx, hz), the end that faces the wind; else straight into it
  function final(world, talk) {
    if (talk.close.along) return unit(...talk.close.along);
    const [wx, wz] = windAt(world, talk),
      z = field(world);
    if (typeof z.hx !== 'number') return [-wx, -wz];
    const [x, y] = unit(z.hx, z.hz),
      way = x * wx + y * wz > 0 ? -1 : 1;
    return [way * x, way * y];
  }

  /* How the world lies on the board: launch up (a site with no hill to run off keeps north up), and as much of it as holds every mark.
     A close-up has the landing field in the middle and the way of the final up the board (final, below).
     Returns { at(x, z) -> [u, v] on the board, back(u, v) -> [x, z], scale (units a metre) } */
  function frame(world, talk, marks, close) {
    const s = world.start || { x: 0, z: 0 },
      z0 = field(world),
      flat = !!talk.box && !close,
      [fx, fz] = close ? final(world, talk) : flat ? [0, -1] : [s.dx || 0, s.dz || (s.dx ? 0 : -1)];
    const turn = (x, z) => [-fz * x + fx * z, -(fx * x + fz * z)], // (right, then down the board)
      pts = talk.box
        ? [
            [talk.box.x0, talk.box.z0],
            [talk.box.x1, talk.box.z1]
          ]
        : [[s.x, s.z], [z0.x, z0.z], ...marks.flatMap(m => m.points)];
    const t = (close ? [[z0.x, z0.z]] : pts).map(([x, z]) => turn(x, z)),
      us = t.map(p => p[0]),
      vs = t.map(p => p[1]),
      cu = (Math.min(...us) + Math.max(...us)) / 2,
      cv = (Math.min(...vs) + Math.max(...vs)) / 2,
      scale = close
        ? H / (2 * CLOSE)
        : Math.min(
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
  // Contour lines on the board (marching squares), as one path: of the ground, or of any f(x, z) at the levels given
  function contours(world, F, f = (x, z) => height(world, x, z), at) {
    const nx = CELLS,
      ny = Math.round((CELLS * H) / W),
      cell = W / nx,
      h = [];
    let low = 1e9,
      high = -1e9;
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const y = f(...F.back(i * cell, j * cell));
        h.push(y);
        low = Math.min(low, y);
        high = Math.max(high, y);
      }
    if (!at && !(high - low > FLAT)) return '';
    let d = '';
    for (const level of at || Array.from({ length: LEVELS }, (_, l) => low + ((high - low) * (l + 1)) / (LEVELS + 1))) {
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
    let anchor = side || (u < 60 ? 'start' : u > W - 60 ? 'end' : 'middle');
    // (words beside a mark that would run off the right edge go on its left)
    if (anchor === 'start' && u + text.length * 7.6 > W - 4) {
      anchor = 'end';
      u -= 28;
    }
    const x = Math.min(W - 4, Math.max(4, u)),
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
          const [u, v] = F.at(s.x, s.z),
            // (beside the cross where the site's name stands below it, in the bottom left corner)
            low = v > H - 45 && u < world.name.length * 9 + 30;
          return (
            stroke(`M${f1(u - 6)} ${f1(v - 6)}l12 12M${f1(u + 6)} ${f1(v - 6)}l-12 12`, 'white bold') +
            (low ? words(u + 11, v + 5, 'LAUNCH', 'white', 'start') : words(u, v + 19, 'LAUNCH', 'white'))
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
    if (type === 'name') return { points: [], draw: F => words(...F.at(...a), b, 'name') };
    if (type === 'nogo')
      return {
        points: [],
        draw: F => stroke(hatch(world, F), 'red thin') + words(...F.at(...b), a, 'red big')
      };
    return { points: [a], draw: F => words(...F.at(...a), b, 'yellow') };
  }

  // Which way is north: a needle in the top corner
  function north(F, marks) {
    // (the compass bearing of -z, the way out from launch, is the world's own: north lies that far the other way round)
    const turned = ((E.world.bearing ?? (E.world.wind || {}).compass ?? 0) * Math.PI) / 180,
      a = F.at(0, 0),
      b = F.at(-1000 * Math.sin(turned), -1000 * Math.cos(turned)),
      l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      x = (b[0] - a[0]) / l,
      y = (b[1] - a[1]) / l,
      free = room(F, marks),
      c = [
        [W - 20, 22],
        [20, 22],
        [W - 20, H / 2]
      ].reduce((best, q) => (free(q) > free(best) ? q : best)),
      tip = [c[0] + 9 * x, c[1] + 9 * y],
      tail = [c[0] - 9 * x, c[1] - 9 * y];
    return stroke(line([tail, tip]), 'white') + head(tail, tip, 'white') + words(c[0] + 16 * x, c[1] + 16 * y + 4, 'N', 'white', 'middle');
  }

  // The room round a place on the board: how far the nearest mark is
  const room = (F, marks) => {
    const at = marks.flatMap(m => m.points).map(p => F.at(...p));
    return ([u, v]) => Math.min(999, ...at.map(p => Math.hypot(p[0] - u, p[1] - v)));
  };
  // The top of a ridge (world.brow or rimZ: its z at x): a line with teeth down the front of it
  function rim(world, F) {
    const edge = world.brow || world.rimZ;
    if (!edge) return '';
    const xs = [F.back(0, 0), F.back(W, 0), F.back(0, H), F.back(W, H)].map(p => p[0]),
      step = 6 / F.scale;
    let d = '',
      pen = 'M';
    for (let x = Math.min(...xs), n = 0; x <= Math.max(...xs); x += step, n++) {
      const [u, v] = F.at(x, edge(x));
      if (u < 0 || u > W || v < 0 || v > H) {
        pen = 'M';
        continue;
      }
      d += `${pen}${f1(u)} ${f1(v)}`;
      pen = 'L';
      if (n % 2) {
        const [a, b] = F.at(x, edge(x) - 4 / F.scale);
        d += `L${f1(a)} ${f1(b)}M${f1(u)} ${f1(v)}`;
      }
    }
    return stroke(d, 'rim');
  }
  // The rivers of the Jungfrau map (SW.jungfrauRivers, which phones do not load): for a close-up
  function rivers(world, F) {
    if (world.feature !== 'jungfrau' || !SW.jungfrauRivers) return '';
    let d = '';
    for (const { p } of SW.jungfrauRivers.lines) {
      let pen = 'M';
      for (let i = 0; i < p.length; i += 2) {
        const [u, v] = F.at(p[i], p[i + 1]);
        if (u < -20 || u > W + 20 || v < -20 || v > H + 20) {
          pen = 'M';
          continue;
        }
        d += `${pen}${f1(u)} ${f1(v)}`;
        pen = 'L';
      }
    }
    return d && stroke(d, 'blue bold');
  }

  // How far is what: a bar of a round length, about a fifth of the board, in the corner with the most room
  function scaleBar(F, marks) {
    const [m, text] = SCALES.reduce((best, s) => (Math.abs(s[0] * F.scale - 55) < Math.abs(best[0] * F.scale - 55) ? s : best)),
      l = m * F.scale,
      free = room(F, marks),
      // (bottom right unless a mark is in it; bottom left is the name's)
      [u, v] = [
        [W - 8, H - 8],
        [W - 8, H / 2 + 40],
        [l + 8, H / 2 + 20]
      ].find(([a, b]) => free([a - l / 2, b - 8]) > 32) || [W - 8, H - 8];
    return stroke(`M${f1(u - l)} ${v - 4}v4h${f1(l)}v-4`, 'white') + words(u - l / 2, v - 6, text, 'white', 'middle');
  }

  /* Names of peaks, villages and lakes on the Jungfrau, Rio, Moab, Valle de Bravo and Dolomites maps, the most important first, where they lie clear of the marks, of each other and
     of the board's edge */
  function names(world, F, marks, said) {
    const places = world.made
        ? world.places
        : world.feature === 'jungfrau' && SW.jungfrau
          ? SW.jungfrau.PLACES
          : world.key === 'rio'
            ? SW.rio.PLACES
            : world.key === 'moab'
              ? SW.moab.PLACES
              : world.key === 'penon'
                ? SW.valle.PLACES
                : world.key === 'rodella' || world.key === 'cortina'
                  ? SW.dolomites.PLACES
                  : [],
      taken = marks.flatMap(m => m.points).map(p => F.at(...p)),
      out = [];
    for (const { name, x, z } of [...places].sort((a, b) => a.rank - b.rank)) {
      const [u, v] = F.at(x, z),
        half = name.length * 3 + 4;
      if (out.length >= 4 || said.includes(name.toUpperCase()) || u < half || u > W - half || v < 30 || v > H - 34) continue;
      if (taken.some(([a, b]) => Math.abs(a - u) < half + 32 && Math.abs(b - v) < 26)) continue;
      taken.push([u, v]);
      out.push(words(u, v, name.toUpperCase(), 'name', 'middle'));
    }
    return out.join('');
  }

  /* The close-up of the landing field: its own shape (where the world tells: lzM, 1 on the field's edge), the way of the final into the
     wind, and any power lines. Returns { points, draw(F) } as a mark does */
  function closeUp(world, talk) {
    const z = field(world),
      wires = (world.wires || []).map(w => w.map(p => [p.x, p.z]));
    return {
      points: [[z.x, z.z]],
      draw(F) {
        const [u, v] = F.at(z.x, z.z),
          edge = world.lzM ? contours(world, F, world.lzM, [1]) : '',
          tail = [u, v + Math.min(70, H / 2 - 36)],
          tip = [u, v + 8],
          // the wind arrow, top left, turned as the wind lies on this board
          [wx, wz] = windAt(world, talk),
          to = F.at(z.x + wx * 100, z.z + wz * 100),
          [du, dv] = unit(to[0] - u, to[1] - v),
          from = [30 - 16 * du, 54 - 16 * dv],
          on = [30 + 16 * du, 54 + 16 * dv];
        return (
          (edge ? stroke(edge, 'green bold') : stroke(`M${f1(u - 40)} ${f1(v)}a40 40 0 1 0 80 0a40 40 0 1 0 -80 0`, 'green dashed')) +
          wires.map(w => stroke(line(w.map(p => F.at(...p))), 'red bold')).join('') +
          stroke(line([tail, tip]), 'white bold') +
          head(tail, tip, 'white bold') +
          words(tail[0] + 7, tail[1], 'FINAL', 'white', 'start') +
          stroke(line([from, on]), 'blue bold') +
          head(from, on, 'blue bold') +
          words(30, 84, 'WIND', 'blue', 'middle') +
          (wires.length ? words(8, H - 22, 'RED: POWER LINES', 'red', 'start') : '')
        );
      }
    };
  }

  // The painted ground with its contour lines, and what is always on a board: the title, north and the scale
  function board(world, F, marks, close, title, said) {
    const picture = SW.chalkMap.picture(world, F, W, H, close),
      [bx, by] = SW.chalkMap.BLEED;
    return {
      under:
        (picture
          ? `<image href="${picture}" x="${-bx}" y="${-by}" width="${W + 2 * bx}" height="${H + 2 * by}" preserveAspectRatio="none"/>`
          : '') +
        (close
          ? rivers(world, F)
          : stroke(contours(world, F), 'ground') + (world.lz && !world.swampy ? rim(world, F) : '') + names(world, F, marks, said)),
      over: `<text x="7" y="${H - 7}" class="white big">${escHtml(title)}</text>${north(F, marks)}${scaleBar(F, marks)}`
    };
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
      name = world.name.toUpperCase(),
      wide = board(world, F, all, false, name, JSON.stringify(talk.points)),
      layers = points.map(([, marks]) => marks.map(m => m.draw(F)).join('')),
      sheets = points.map(([text], i) => [text, wide, layers.slice(0, i).join(''), layers[i]]);
    if (talk.close) {
      const near = closeUp(world, talk),
        G = frame(world, talk, [near], true);
      sheets.push([talk.close.text, board(world, G, [near], true, 'LANDING FIELD'), '', near.draw(G)]);
    }
    return sheets.map(([text, b, before, added], i) => ({
      who: talk.who,
      text,
      html:
        `<svg class="chalk ccMap" viewBox="0 0 ${W} ${H}" role="img" aria-label="Chalk drawing of ${escHtml(world.name)}">${b.under}` +
        `${before}<g class="new">${added}</g>${b.over}</svg>`,
      button: i === sheets.length - 1 ? 'LET’S FLY' : 'NEXT',
      ...(i < sheets.length - 1 ? { other: ['SKIP', null, true] } : {})
    }));
  }
  function show(site, then) {
    const list = pages(site);
    if (!list.length) return then && then();
    SW.talk.show(list, then);
  }
  return { has, pages, show };
})();
