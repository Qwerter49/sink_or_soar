/* The garage of the workshop: every wall, bench and lamp, built from boxes and round tubes. Metres; the floor is y = 0, the glider stands at the middle, and
   you look toward -z, at the back wall with the bench. The big door is in the left wall and open: the daylight comes from there.

   The light on all of it was worked out ahead of time, one brightness for each corner point, and is read from room-light.bin, so a phone only has to paint
   it. tools/make-workshop-light.cjs makes that file with this same code. AFTER ANY CHANGE HERE (or in room-pictures.js, whose random numbers it shares) run
     node tools/make-workshop-light.cjs
   or the file no longer fits and the garage is lit evenly (stage.js says so on the console).

     SW.workshop.room.build()   { shapes: { stuff -> { geometry, tone } }, solids, lamps }; tone: the colour of each point, before the light
     STUFF                      what things are made of
     SIZE, DOOR                 the garage's own measures
   To change: build(): each group of lines is one corner of the garage. box() and can() say what they take.
   Uses: src/workshop/room-pictures.js, THREE. Used by: src/workshop/stage.js, tools/make-workshop-light.cjs. */
SW.workshop.room = (() => {
  'use strict';
  const SIZE = { side: 9.4, back: -7.6, front: 9.6, eaves: 4.7, ridge: 7 }, // m: the side walls' x, the back and front walls' z, the heights
    DOOR = { from: 1.4, to: 7.4, high: 3.75 }; // z, z, m: in the left wall
  /* color, picture (room-pictures.js), metres that the picture covers across and up. `glow` shines by itself. */
  const STUFF = {
    floor: ['#ffffff', 'concrete', 5, 5],
    boards: ['#b9a88f', 'boards', 1.6, 1.6],
    dark: ['#7c6750', 'boards', 1.6, 1.6],
    ply: ['#ffffff', 'ply', 1.22, 2.44],
    tin: ['#b9b4a8', 'tin', 0.6, 0.6],
    peg: ['#ffffff', 'peg', 0.5, 0.5],
    rug: ['#ffffff', 'rug'],
    tiedye: ['#ffffff', 'tiedye'],
    posters: ['#ffffff', 'posters'],
    stickers: ['#ffffff', 'stickers'],
    sign: ['#ffffff', 'sign'],
    oldSail: ['#ffffff', 'oldSail'],
    paint: ['#ffffff', null], // plain, each thing in its own colour
    glow: ['#ffffff', null]
  };
  const PICTURE_TONE = 0.42; // how light a thing with a picture is, for the light that it throws on
  // '#rrggbb' as [r, g, b], 0..1, in the light's own scale
  const toneOf = c => [1, 3, 5].map(i => (parseInt(c.slice(i, i + 2), 16) / 255) ** 2.2);

  function build() {
    const { dice } = SW.workshop.pictures,
      V3 = THREE.Vector3,
      M4 = THREE.Matrix4,
      parts = {}, // stuff -> { pos, nor, uv, tone, idx }
      solids = []; // what stops light: { m, half, tone, glow } (tools/make-workshop-light.cjs)
    dice.start();
    const rnd = dice.roll,
      { pick } = dice;
    const into = stuff => (parts[stuff] = parts[stuff] || { pos: [], nor: [], uv: [], tone: [], idx: [] });
    const turned = (x, y, z, rx, ry, rz) => new M4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z);

    /* A box: the place of its middle, its size, and o: { rx, ry, rz (rad), color, step (m between its points: the closer, the finer the light on it), whole (its
       picture once over each face), turn (its picture turned a quarter), skip (faces to leave out: '+x', '-y' ..), glow, air (it stops no light) }. */
    function box(stuff, x, y, z, w, h, d, o = {}) {
      const P = into(stuff),
        m = turned(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0),
        size = [w, h, d],
        step = o.step || 0.45,
        tone = toneOf(o.color || '#ffffff'),
        [, , wide, high] = STUFF[stuff],
        v = new V3(),
        n = new V3(),
        shift = [rnd(), rnd()];
      // each face: the axis across it, the one up it, the one out of it, and which way out
      for (const [a, b, c, out] of [
        [0, 1, 2, 1],
        [0, 1, 2, -1],
        [2, 1, 0, 1],
        [2, 1, 0, -1],
        [0, 2, 1, 1],
        [0, 2, 1, -1]
      ]) {
        if (o.skip && o.skip.includes((out > 0 ? '+' : '-') + 'xyz'[c])) continue;
        const nu = Math.max(1, Math.min(90, Math.round(size[a] / step))),
          nv = Math.max(1, Math.min(90, Math.round(size[b] / step))),
          base = P.pos.length / 3,
          flip = (a === 0) === out > 0 ? 1 : -1;
        for (let j = 0; j <= nv; j++)
          for (let i = 0; i <= nu; i++) {
            const p = [0, 0, 0],
              q = [0, 0, 0];
            p[a] = (i / nu - 0.5) * size[a];
            p[b] = (j / nv - 0.5) * size[b];
            p[c] = (out * size[c]) / 2;
            q[c] = out;
            v.set(...p).applyMatrix4(m);
            n.set(...q).transformDirection(m);
            P.pos.push(v.x, v.y, v.z);
            P.nor.push(n.x, n.y, n.z);
            if (!wide || o.whole) P.uv.push(flip > 0 ? i / nu : 1 - i / nu, j / nv);
            else if (o.turn) P.uv.push(p[b] / wide + shift[1], p[a] / high + shift[0]);
            else P.uv.push((p[a] * flip) / wide + shift[0], p[b] / high + shift[1]);
            P.tone.push(...tone);
            if (i === nu || j === nv) continue;
            const k = base + j * (nu + 1) + i,
              e = k + nu + 1;
            if ((a === 2 || c === 1) === out > 0) P.idx.push(k, e, k + 1, k + 1, e, e + 1);
            else P.idx.push(k, k + 1, e, k + 1, e + 1, e);
          }
      }
      if (o.air) return;
      const share = stuff === 'paint' ? 1 : PICTURE_TONE;
      solids.push({ m, half: size.map(s => s / 2), tone: toneOf(STUFF[stuff][0]).map((t, i) => t * tone[i] * share), glow: o.glow || 0 });
    }
    /* A tube, a can or a lampshade: its middle, radius, length and axis ('x', 'y' or 'z'), and o: as for a box, end (its radius at the far end), sides. */
    function can(stuff, x, y, z, r, long, axis, o = {}) {
      const P = into(stuff),
        sides = o.sides || 16,
        tone = toneOf(o.color || '#ffffff'),
        end = o.end === undefined ? r : o.end,
        m = turned(x, y, z, axis === 'z' ? Math.PI / 2 : 0, 0, axis === 'x' ? Math.PI / 2 : 0).multiply(
          turned(0, 0, 0, o.rx || 0, 0, o.rz || 0)
        ),
        rows = Math.max(1, Math.round(long / (o.step || 0.6))),
        v = new V3(),
        n = new V3();
      // cap: 1 or -1 for the flat ends, 0 for the side
      const ring = (at, radius, cap) => {
        for (let i = 0; i <= sides; i++) {
          const a = (i / sides) * Math.PI * 2;
          v.set(Math.cos(a) * radius, at, Math.sin(a) * radius).applyMatrix4(m);
          n.set(cap ? 0 : Math.cos(a), cap, cap ? 0 : Math.sin(a)).transformDirection(m);
          P.pos.push(v.x, v.y, v.z);
          P.nor.push(n.x, n.y, n.z);
          P.uv.push((i / sides) * 2, at);
          P.tone.push(...tone);
        }
      };
      let base = P.pos.length / 3;
      for (let j = 0; j <= rows; j++) ring((j / rows - 0.5) * long, r + ((end - r) * j) / rows, 0);
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < sides; i++) {
          const k = base + j * (sides + 1) + i,
            e = k + sides + 1;
          P.idx.push(k, e, k + 1, k + 1, e, e + 1);
        }
      for (const cap of [1, -1]) {
        base = P.pos.length / 3;
        ring((cap * long) / 2, cap > 0 ? end : r, cap);
        ring((cap * long) / 2, 0.0001, cap);
        for (let i = 0; i < sides; i++) {
          const k = base + i,
            e = k + sides + 1;
          if (cap > 0) P.idx.push(k, e, k + 1);
          else P.idx.push(k, k + 1, e);
        }
      }
      const thick = Math.max(r, end) * 0.84; // (for the light a can is a box)
      if (!o.air) solids.push({ m, half: [thick, long / 2, thick], tone, glow: o.glow || 0 });
    }

    const { side, back, front, eaves, ridge } = SIZE,
      middle = (front + back) / 2,
      deep = front - back;

    /* ---------- The walls, the floor and the roof ---------- */
    box('floor', 0, -0.1, middle, side * 2, 0.2, deep, { step: 0.2, skip: ['-y', '+x', '-x', '+z', '-z'] });
    box('ply', 0, eaves / 2, back - 0.05, side * 2, eaves, 0.1, { step: 0.28 });
    box('boards', 0, eaves / 2, front + 0.05, side * 2, eaves, 0.1, { step: 0.6 });
    box('boards', side + 0.05, eaves / 2, middle, 0.1, eaves, deep, { step: 0.35 });
    // the left wall, round the door
    const wallPiece = (z0, z1, y0, y1) => box('boards', -side - 0.05, (y0 + y1) / 2, (z0 + z1) / 2, 0.1, y1 - y0, z1 - z0, { step: 0.35 });
    wallPiece(back, DOOR.from, 0, eaves);
    wallPiece(DOOR.to, front, 0, eaves);
    wallPiece(DOOR.from, DOOR.to, DOOR.high, eaves);
    // the gables, in steps under the roof
    const GABLE = 10;
    for (const z of [back - 0.05, front + 0.05])
      for (let i = 0; i < GABLE; i++)
        box(
          'boards',
          0,
          eaves + ((i + 0.5) / GABLE) * (ridge - eaves),
          z,
          side * 2 * (1 - i / GABLE),
          (ridge - eaves) / GABLE + 0.01,
          0.1,
          { step: 0.7 }
        );
    const slope = Math.atan2(ridge - eaves, side),
      long = Math.hypot(side, ridge - eaves) + 0.1;
    for (const s of [-1, 1]) {
      box('dark', (s * side) / 2, (eaves + ridge) / 2 + 0.06, middle, long, 0.08, deep, { rz: -s * slope, step: 0.55, turn: true });
      for (let i = 0; i <= 8; i++)
        box('dark', (s * side) / 2, (eaves + ridge) / 2 - 0.05, back + 0.2 + (i / 8) * (deep - 0.4), long, 0.16, 0.07, {
          rz: -s * slope,
          step: 1.2,
          turn: true
        }); // rafters
      for (let i = 0; i <= 10; i++) {
        const z = back + 0.15 + (i / 10) * (deep - 0.3);
        if (s > 0 || z < DOOR.from || z > DOOR.to) box('dark', s * (side - 0.05), eaves / 2, z, 0.1, eaves, 0.09, { step: 0.8 }); // studs
      }
    }
    // the ties across, with a post up to the ridge
    for (const z of [-5.2, -1.4, 2.6, 6.4]) {
      box('dark', 0, eaves + 0.05, z, side * 2, 0.2, 0.12, { step: 0.6, turn: true });
      box('dark', 0, (eaves + ridge) / 2, z, 0.12, ridge - eaves - 0.1, 0.1, { step: 0.7 });
    }

    /* ---------- The door: its frame, the curtain rolled up over it, and the apron outside ---------- */
    const doorAt = (DOOR.from + DOOR.to) / 2,
      doorWide = DOOR.to - DOOR.from;
    for (const z of [DOOR.from, DOOR.to]) box('dark', -side + 0.04, DOOR.high / 2, z, 0.14, DOOR.high, 0.16, { step: 0.5 });
    can('tin', -side + 0.32, DOOR.high + 0.2, doorAt, 0.27, doorWide + 0.3, 'z', { step: 0.5, sides: 20 });
    box('tin', -side + 0.06, DOOR.high - 0.12, doorAt, 0.04, 0.5, doorWide, { step: 0.5, turn: true });
    box('floor', -side - 2.6, -0.12, doorAt, 5.1, 0.2, doorWide + 3, { step: 0.6, skip: ['-y'] });

    /* ---------- The bench along the back, on the left ---------- */
    const benchZ = back + 0.45,
      from = -8.6,
      to = -0.2,
      benchAt = (from + to) / 2,
      benchWide = to - from;
    box('ply', benchAt, 0.93, benchZ, benchWide, 0.07, 0.86, { step: 0.22, turn: true });
    box('dark', benchAt, 0.3, benchZ - 0.02, benchWide - 0.2, 0.05, 0.7, { step: 0.4, turn: true });
    for (let i = 0; i <= 5; i++)
      for (const dz of [-0.32, 0.32])
        box('dark', from + 0.1 + (i / 5) * (benchWide - 0.2), 0.45, benchZ + dz, 0.09, 0.9, 0.09, { step: 0.5 });
    const DRAWERS = ['#7a2f22', '#6b2a20', '#7a2f22', '#642619'];
    DRAWERS.forEach((color, i) => {
      box('paint', -1.3, 0.79 - i * 0.2, benchZ + 0.03, 1.5, 0.185, 0.78, { color, step: 0.4 });
      box('paint', -1.3, 0.8 - i * 0.2, benchZ + 0.44, 0.5, 0.025, 0.03, { color: '#b9b3a4', step: 0.5 });
    });
    // the pegboard: tools (a handle and a head), rolls of tape, coils of cable
    box('peg', -5.75, 1.95, back + 0.04, 4.9, 1.5, 0.04, { step: 0.25 });
    for (let i = 0; i < 17; i++) {
      const x = -7.9 + i * 0.27,
        y = 2.28 + 0.05 * Math.sin(i * 2),
        tall = 0.2 + 0.16 * rnd();
      box('paint', x, y, back + 0.09, 0.045, tall, 0.03, { color: pick(['#a12d20', '#c4822d', '#2d4a6b', '#26241f', '#6b7a3a']), step: 1 });
      box('paint', x, y + tall / 2, back + 0.09, 0.05 + 0.1 * rnd(), 0.06, 0.035, { color: '#8b8d8f', step: 1 });
    }
    for (let i = 0; i < 9; i++)
      can('paint', -7.9 + i * 0.26, 1.72, back + 0.1, 0.07 + (i % 4) * 0.012, 0.03, 'z', {
        color: ['#d9cfae', '#1d1c1a', '#c4622d', '#7a7d80'][i % 4],
        sides: 14
      });
    for (const [x, r, color] of [
      [-5, 0.15, '#7d8083'],
      [-4.6, 0.13, '#a3a5a6'],
      [-4.2, 0.15, '#c9a227']
    ])
      can('paint', x, 1.72, back + 0.1, r, 0.05, 'z', { color, sides: 20 });
    // the shelf over it, full of cans and boxes, and the shop's sign over that
    box('dark', -4.4, 2.86, back + 0.2, 7.6, 0.05, 0.36, { step: 0.35, turn: true });
    for (let x = -8; x < -0.9;) {
      if (rnd() < 0.6) {
        const r = 0.08 + rnd() * 0.05,
          h = 0.17 + rnd() * 0.12;
        can('paint', x, 2.885 + h / 2, back + 0.2, r, h, 'y', {
          color: pick(['#a12d20', '#c4822d', '#2d4a6b', '#d9cfae', '#54603a', '#7d8083', '#33565c']),
          sides: 14
        });
        x += r * 2 + 0.05;
      } else {
        const w = 0.25 + rnd() * 0.3,
          h = 0.2 + rnd() * 0.2;
        box('paint', x + w / 2 - 0.08, 2.885 + h / 2, back + 0.2, w, h, 0.3, {
          color: pick(['#a5835a', '#96744c', '#6e5f40', '#3f5566']),
          step: 0.4
        });
        x += w + 0.06;
      }
    }
    box('sign', -4.4, 3.98, back + 0.04, 5, 0.94, 0.05, { whole: true, step: 0.35 });
    // on the bench: the radio, the vise, a mug, spray cans, a drawing, spare tubes
    box('paint', -7.7, 1.11, benchZ - 0.05, 0.62, 0.3, 0.2, { color: '#2b2a28', step: 0.4 });
    for (const x of [-7.88, -7.52]) can('paint', x, 1.1, benchZ + 0.06, 0.1, 0.02, 'z', { color: '#8b8d8f', sides: 18 });
    box('paint', -5.9, 1.05, benchZ + 0.2, 0.2, 0.18, 0.34, { color: '#3d5a63', step: 0.3 });
    box('paint', -5.9, 1.14, benchZ + 0.42, 0.24, 0.09, 0.07, { color: '#3d5a63', step: 0.3 });
    can('paint', -5.9, 1.05, benchZ + 0.52, 0.016, 0.3, 'x', { color: '#a3a5a6', sides: 8 });
    can('paint', -4.6, 1.02, benchZ, 0.05, 0.11, 'y', { color: '#d9cfae' });
    for (let i = 0; i < 5; i++)
      can('paint', -3.9 + i * 0.13, 1.05, benchZ - 0.15 + 0.06 * (i % 2), 0.035, 0.19, 'y', {
        color: pick(['#a12d20', '#d9d5cb', '#1d1c1a', '#2d6f86']),
        sides: 10
      });
    box('paint', -2.9, 0.985, benchZ + 0.05, 0.5, 0.04, 0.36, { color: '#e2d8bd', ry: 0.2, step: 0.4 });
    ['#b7bbbe', '#26272a', '#b7bbbe'].forEach((color, i) =>
      can('paint', -6.9 + i * 0.03, 0.99 + i * 0.045, benchZ + 0.12, 0.0225, 1.1, 'x', { color, sides: 10 })
    );
    box('posters', -1.72, 2.05, back + 0.03, 2.6, 1.0, 0.012, { whole: true, step: 0.35 });

    /* ---------- The back wall on the right: shelves, harnesses on their hooks, and an old sail over them ---------- */
    const shelves = { x: 2.1, wide: 2.7, z: back + 0.32 };
    for (const dx of [-1, 1])
      for (const dz of [-0.24, 0.24])
        box('paint', shelves.x + (dx * shelves.wide) / 2, 1, shelves.z + dz, 0.05, 2, 0.05, { color: '#59606a', step: 0.5 });
    for (const y of [0.25, 0.85, 1.45, 1.98]) box('ply', shelves.x, y, shelves.z, shelves.wide, 0.035, 0.56, { step: 0.3, turn: true });
    // helmets on top: a round shell with a dark opening
    ['#e8e2d2', '#c4402c', '#2f6f86', '#dcb443', '#26241f'].forEach((color, i) => {
      const x = shelves.x - 1.1 + i * 0.55;
      for (const [y, r, end] of [
        [2.04, 0.13, 0.145],
        [2.12, 0.145, 0.12],
        [2.19, 0.12, 0.06]
      ])
        can('paint', x, y, shelves.z, r, 0.08, 'y', { color, end, sides: 18 });
      box('paint', x, 2.08, shelves.z + 0.125, 0.17, 0.08, 0.05, { color: '#17181a', step: 1 });
    });
    for (const [y, tall] of [
      [0.27, 0.42],
      [0.87, 0.4],
      [1.47, 0.32]
    ])
      for (let x = shelves.x - 1.2; x < shelves.x + 1;) {
        const w = 0.28 + rnd() * 0.3;
        if (rnd() < 0.55)
          box('paint', x + w / 2, y + tall * 0.45, shelves.z, w, tall * 0.9, 0.44, {
            color: pick(['#a5835a', '#96744c', '#3f5566', '#7a2f22', '#6e5f40', '#54603a']),
            step: 0.3
          });
        else
          for (let k = 0; k < 3; k++)
            // folded sails
            box('paint', x + w / 2, y + 0.05 + k * 0.1, shelves.z, w, 0.09, 0.42, {
              color: pick(['#c4402c', '#e8e2d2', '#2f6f86', '#dcb443', '#5a3a6e', '#4f7a3a']),
              step: 0.3
            });
        x += w + 0.05;
      }
    box('dark', 5.3, 1.98, back + 0.12, 3, 0.12, 0.1, { step: 0.5, turn: true });
    [
      ['#2f5d8a', '#e8e2d2'],
      ['#26241f', '#c4402c'],
      ['#4f7a3a', '#dcb443'],
      ['#7a2f22', '#26241f'],
      ['#33565c', '#d9822b']
    ].forEach(([color, stripe], i) => {
      const x = 4.1 + i * 0.6,
        z = back + 0.28;
      can('paint', x, 1.9, z, 0.012, 0.16, 'y', { color: '#1d1c1a', sides: 6, air: true });
      can('paint', x, 1.62, z, 0.15, 0.4, 'y', { color, end: 0.08, sides: 14, step: 0.2 });
      can('paint', x, 1.36, z, 0.155, 0.12, 'y', { color: stripe, sides: 14 });
      can('paint', x, 0.86, z, 0.09, 0.88, 'y', { color, end: 0.15, sides: 14, step: 0.25 });
    });
    box('oldSail', 4.1, 3.3, back + 0.03, 6.2, 2.32, 0.012, { whole: true, step: 0.35, air: true, skip: ['+x', '-x', '+y', '-y', '-z'] });
    // the fan on its drum, in the corner
    can('paint', 8.3, 0.44, back + 0.55, 0.29, 0.88, 'y', { color: '#2d5d6b', sides: 22, step: 0.3 });
    for (const y of [0.3, 0.6]) can('paint', 8.3, y, back + 0.55, 0.3, 0.03, 'y', { color: '#254c58', sides: 22 });
    box('paint', 8.3, 1.16, back + 0.5, 0.52, 0.52, 0.16, { color: '#c9c3b2', step: 0.3, ry: -0.2 });
    can('paint', 8.28, 1.16, back + 0.6, 0.2, 0.03, 'z', { color: '#4a4d50', sides: 22 });

    /* ---------- The left wall behind the door: gliders in their bags, and a window over them ---------- */
    [
      ['#4a3b63', 0.95],
      ['#2f6f77', 1.5],
      ['#a8552c', 2.05],
      ['#54603a', 2.6]
    ].forEach(([color, y], i) => {
      const z = -4.1 + (i % 2) * 0.35,
        x = -side + 0.42;
      can('paint', x, y, z, 0.17, 5.5, 'z', { color, sides: 16, step: 0.4, end: 0.12 });
      for (const k of [-1.9, -0.6, 0.8, 2]) can('paint', x, y, z + k, 0.172 - 0.004 * k, 0.05, 'z', { color: '#1d1c1a', sides: 16 });
      for (const k of [-1.5, 1.6]) box('dark', -side + 0.3, y - 0.2, -3.95 + k, 0.62, 0.07, 0.08, { step: 0.6 });
    });
    const window = (x, y, z) => {
      box('glow', x + (x < 0 ? 0.02 : -0.02), y, z, 0.03, 1.1, 1.7, { glow: 'window', step: 0.8 });
      for (const [dy, dz, h, d] of [
        [0, -0.88, 1.3, 0.1],
        [0, 0.88, 1.3, 0.1],
        [-0.6, 0, 0.1, 1.86],
        [0.6, 0, 0.1, 1.86],
        [0, 0, 1.1, 0.05],
        [0, 0, 0.05, 1.7]
      ])
        box('dark', x + (x < 0 ? 0.06 : -0.06), y + dy, z + dz, 0.07, h, d, { step: 0.7 });
    };
    window(-side, 3.72, -4.1);
    window(side, 3.2, -4.6);

    /* ---------- The sail loft on the right: a sewing table and rolls of cloth ---------- */
    box('ply', 7.9, 0.78, -3.3, 1.5, 0.06, 3, { step: 0.25 });
    for (const x of [7.25, 8.55]) for (const z of [-4.7, -1.9]) box('dark', x, 0.38, z, 0.08, 0.76, 0.08, { step: 0.5 });
    const MACHINE = { color: '#2e4a3e', step: 0.3 };
    box('paint', 7.9, 0.85, -3.6, 0.2, 0.08, 0.46, MACHINE);
    box('paint', 7.9, 1.0, -3.42, 0.11, 0.24, 0.1, MACHINE);
    box('paint', 7.9, 1.14, -3.6, 0.12, 0.1, 0.46, MACHINE);
    can('paint', 7.9, 1.13, -3.33, 0.07, 0.03, 'z', { color: '#b9b3a4' });
    box('paint', 7.85, 0.825, -2.3, 1.1, 0.025, 0.9, { color: '#c6402c', ry: 0.15, step: 0.3 }); // the cloth on it
    ['#a12d20', '#e8e2d2', '#1f5f96', '#d98a2b', '#1d1c1a', '#4f7a3a', '#5a3a6e', '#e8e2d2', '#2f8a96'].forEach((color, i) =>
      can('paint', side - 0.25 - 0.02 * (i % 3), 0.9 + 0.05 * (i % 2), -6.4 + i * 0.235, 0.095, 1.75, 'y', {
        color,
        sides: 14,
        rz: 0.06,
        step: 0.4
      })
    );

    /* ---------- The lounge on the right: rug, couch, crate, lamp, fridge ---------- */
    const couch = { x: side - 0.65, z: 3.1 };
    box('tiedye', side - 0.03, 2.75, couch.z, 0.02, 2.2, 2.6, { whole: true, step: 0.35 });
    box('paint', couch.x + 0.1, 0.3, couch.z, 0.95, 0.3, 2.3, { color: '#6b4a34', step: 0.3 });
    box('paint', couch.x + 0.42, 0.66, couch.z, 0.26, 0.62, 2.3, { color: '#75523a', rz: -0.12, step: 0.3 });
    for (const dz of [-1.12, 1.12]) box('paint', couch.x + 0.05, 0.5, couch.z + dz, 0.9, 0.44, 0.22, { color: '#6b4a34', step: 0.3 });
    for (const dz of [-0.51, 0.51]) box('paint', couch.x - 0.02, 0.51, couch.z + dz, 0.72, 0.17, 0.98, { color: '#8a6446', step: 0.25 });
    box('rug', couch.x + 0.3, 0.86, couch.z + 0.45, 0.42, 0.03, 0.9, { whole: true, rz: -1.2, step: 0.3 }); // the blanket
    box('paint', couch.x + 0.06, 0.68, couch.z - 0.7, 0.16, 0.36, 0.38, { color: '#c4822d', rz: -0.35, step: 0.3 });
    box('rug', couch.x - 1.75, 0.012, couch.z, 1.7, 0.02, 2.5, { whole: true, step: 0.25 });
    box('dark', couch.x - 1.35, 0.23, couch.z + 0.1, 0.6, 0.42, 0.9, { step: 0.3 });
    can('paint', couch.x - 1.3, 0.5, couch.z + 0.3, 0.033, 0.12, 'y', { color: '#c9a227', sides: 12 });
    can('paint', couch.x - 1.45, 0.5, couch.z - 0.05, 0.033, 0.12, 'y', { color: '#a12d20', sides: 12 });
    can('paint', couch.x + 0.15, 0.75, couch.z + 1.65, 0.014, 1.5, 'y', { color: '#2b2a28', sides: 8 });
    can('paint', couch.x + 0.15, 0.02, couch.z + 1.65, 0.15, 0.03, 'y', { color: '#2b2a28' });
    can('glow', couch.x + 0.15, 1.6, couch.z + 1.65, 0.2, 0.28, 'y', { end: 0.12, color: '#ffc983', glow: 'lamp', sides: 20, air: true });
    box('stickers', side - 0.42, 0.95, 0.3, 0.72, 1.9, 0.76, { whole: true, step: 0.35 });
    box('paint', side - 0.8, 1.35, 0.03, 0.04, 0.5, 0.04, { color: '#c9c6bc', step: 1 });
    // a board on the wall over the fridge, and a ladder farther on
    box('paint', side - 0.04, 2.7, 0.3, 0.03, 0.22, 0.85, { color: '#2f6f77', step: 0.5 });
    for (const z of [0.02, 0.58]) can('paint', side - 0.09, 2.6, z, 0.028, 0.05, 'x', { color: '#e2d8bd', sides: 12 });
    for (const dz of [-0.2, 0.2]) box('paint', side - 0.75, 1.75, 6.9 + dz, 0.05, 3.7, 0.07, { color: '#b08a4a', rz: -0.26, step: 0.6 });
    for (let i = 0; i < 10; i++)
      box('paint', side - 1.15 + i * 0.093, 0.35 + i * 0.35, 6.9, 0.04, 0.035, 0.4, { color: '#b08a4a', step: 1 });
    // plants, because somebody waters them
    for (const [x, y, z, k] of [
      [-0.05, 0.965, back + 0.35, 1],
      [8.7, 0, 5.6, 1.35]
    ]) {
      can('paint', x, y + 0.11 * k, z, 0.09 * k, 0.22 * k, 'y', { color: '#a8552c', end: 0.13 * k, sides: 14 });
      for (let i = 0; i < 13; i++)
        box(
          'paint',
          x + Math.cos(i * 2.4) * 0.13 * k,
          y + (0.34 + 0.1 * rnd()) * k,
          z + Math.sin(i * 2.4) * 0.13 * k,
          0.07 * k,
          0.36 * k,
          0.012,
          {
            color: pick(['#4c6b35', '#3f5c2f', '#6b8240']),
            ry: -i * 2.4 + 1.57,
            rx: 0.5,
            step: 1,
            air: true
          }
        );
    }

    /* ---------- Overhead: shop lights, two strings of bulbs, prayer flags ---------- */
    const lamps = { tubes: [], bulbs: [] };
    for (const z of [-1.1, 2.9])
      for (const x of [-3, 3]) {
        box('paint', x, 4.42, z, 2.5, 0.07, 0.3, { color: '#8b8d86', step: 0.6 });
        for (const dz of [-0.07, 0.07])
          can('glow', x, 4.36, z + dz, 0.02, 2.36, 'x', { color: '#fff4dc', glow: 'tube', sides: 8, air: true });
        for (const dx of [-1, 1]) can('paint', x + dx, 4.56, z, 0.006, 0.3, 'y', { color: '#2b2a28', sides: 5, air: true });
        lamps.tubes.push([x, 4.28, z]);
      }
    // Goes along a line that hangs from a to b, `sag` m lower in the middle, in n steps
    const hang = (a, b, sag, n, at) => {
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        at(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t, i);
      }
    };
    const cord = (a, b, sag, n) => {
      let last = null;
      hang(a, b, sag, n, (x, y, z) => {
        if (last) {
          const d = new V3(x - last[0], y - last[1], z - last[2]),
            size = d.length();
          box('paint', (x + last[0]) / 2, (y + last[1]) / 2, (z + last[2]) / 2, 0.008, 0.008, size, {
            color: '#26241f',
            ry: Math.atan2(d.x, d.z),
            rx: -Math.asin(d.y / size),
            step: 2,
            air: true
          });
        }
        last = [x, y, z];
      });
    };
    for (const [a, b] of [
      [
        [-9.2, 4.45, -5],
        [9.2, 4.5, -5.1]
      ],
      [
        [-9.2, 4.5, 6.3],
        [9.2, 4.45, -1.2]
      ]
    ]) {
      cord(a, b, 0.4, 26);
      hang(a, b, 0.4, 26, (x, y, z, i) => {
        if (i % 2) return;
        can('glow', x, y - 0.06, z, 0.032, 0.07, 'y', { color: '#ffc36e', glow: 'bulb', sides: 10, air: true });
        if (i % 4 === 0) lamps.bulbs.push([x, y - 0.08, z]);
      });
    }
    const FLAGS = ['#2f5d8a', '#e2dcca', '#a12d20', '#4f7a3a', '#d3a12c'];
    for (const [a, b, n] of [
      [[-9.2, 4.55, 0.8], [-9, 4.5, -7.4], 22],
      [[9.2, 3.7, 5.6], [8.9, 4.4, -2.2], 24]
    ]) {
      cord(a, b, 0.5, n);
      const ry = Math.atan2(b[0] - a[0], b[2] - a[2]) + Math.PI / 2;
      hang(a, b, 0.5, n, (x, y, z, i) => {
        if (i && i < n)
          box('paint', x, y - 0.12, z, 0.21, 0.24, 0.004, { color: FLAGS[i % 5], ry, rx: (rnd() - 0.5) * 0.3, step: 0.25, air: true });
      });
    }
    // what the glider stands on
    box('rug', 0, 0.012, 0.75, 3.7, 0.02, 2.5, { whole: true, step: 0.2, ry: -0.42 });

    const shapes = {};
    for (const [stuff, P] of Object.entries(parts)) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(P.pos, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(P.nor, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(P.uv, 2));
      geometry.setIndex(P.idx);
      shapes[stuff] = { geometry, tone: P.tone };
    }
    return { shapes, solids, lamps };
  }
  /* The points that room-light.bin has a value for, in its order: all but those of what glows. 3 bytes each (red, green, blue): (byte / 255)^2 * BRIGHTEST. */
  const BRIGHTEST = 16,
    lit = shapes => Object.keys(shapes).filter(stuff => stuff !== 'glow');
  return { build, lit, BRIGHTEST, STUFF, SIZE, DOOR, toneOf };
})();
