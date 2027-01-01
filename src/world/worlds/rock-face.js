/* The face of a sandstone cliff as a picture that repeats every SIZE metres, sideways and up: beds of uneven thickness, broken by joints into blocks that
   stand out or sit back, with cracks, crumbled edges and the shade under each bed. Light comes from above, for these walls mostly see the sky.
   SW.rockFace(): { map, bump, SIZE }: map is about 0.8 bright on average, to be multiplied with the colour of the place; bump is the relief alone.
   Drawn once, when a world first asks for it (a good half second on a phone), and kept. SW.rockFace.ahead() has it worked out by a worker beforehand.
   To change the look: BEDS (m), relief() and light().
   Uses: util/util.js, util/away.js, THREE (three.js r128, loaded from index.html), world/engine-world.js (E.sharpen). Used by: world/worlds/lookout-cliff.js,
   world/world-files.js. */
(function () {
  'use strict';
  const SIZE = 36, // m
    PIXELS = SW.PHONE ? 512 : 1024, // (a power of two)
    BEDS = [0.6, 6], // m: the thinnest and the thickest bed
    ASKED = { SIZE, PIXELS, BEDS, bumpToo: !SW.PHONE };

  // The pictures' dots, four bytes each: { map, bump }. Uses nothing but its arguments, for a worker gets its text (util/away.js).
  function dots({ clamp, lerp, smooth, makeRand }, { SIZE, PIXELS, BEDS, bumpToo }) {
    // Smooth noise 0..1 that repeats: `n` cells across the picture
    function noise(n, seed) {
      const r = makeRand(seed),
        v = Float32Array.from({ length: n * n }, () => r());
      return (x, y) => {
        const fx = x * n,
          fy = y * n,
          i = Math.floor(fx),
          j = Math.floor(fy),
          s = fx - i,
          t = fy - j,
          a = ((i % n) + n) % n,
          b = (a + 1) % n,
          c = (((j % n) + n) % n) * n,
          d = ((((j + 1) % n) + n) % n) * n,
          u = s * s * (3 - 2 * s);
        return lerp(lerp(v[c + a], v[c + b], u), lerp(v[d + a], v[d + b], u), t * t * (3 - 2 * t));
      };
    }

    function relief() {
      const rr = makeRand(5150),
        beds = [];
      for (let at = 0; at < SIZE - BEDS[0];) {
        const thick = Math.min(lerp(BEDS[0], BEDS[1], rr() ** 1.35), SIZE - at),
          blocks = [];
        for (let x = 0; x < SIZE - 0.8;) {
          const wide = Math.min((0.7 + 1.9 * rr()) * (0.8 + thick), SIZE - x);
          blocks.push({ x, wide, out: rr(), crack: rr() ** 1.5 });
          x += wide;
        }
        beds.push({ at, thick, blocks, out: rr(), soft: rr() < 0.25, seam: 0.1 + 0.9 * rr() ** 1.3, lean: (rr() - 0.5) * 0.3 });
        at += thick;
      }
      const clefts = Array.from({ length: 6 }, (_, i) => ({ x: ((i + 0.8 * rr()) * SIZE) / 6, deep: 0.5 + 0.7 * rr() }));
      const wave = noise(6, 1),
        wave2 = noise(23, 2),
        big = noise(9, 3),
        mid = noise(37, 4),
        small = noise(120, 5),
        grain = noise(400, 6),
        H = new Float32Array(PIXELS * PIXELS);
      for (let j = 0; j < PIXELS; j++) {
        const v = j / PIXELS,
          // the clefts that run up through many beds: where each is on this row, and how deep
          rows = clefts.map(c => ({
            at: c.x + 1.6 * (wave(v, c.x) - 0.5) + 0.5 * (wave2(v, c.x) - 0.5),
            deep: c.deep * smooth(0.35, 0.62, wave(c.x, v))
          }));
        for (let i = 0; i < PIXELS; i++) {
          const u = i / PIXELS,
            y = (((v * SIZE + 0.9 * (wave(u, v) - 0.5) + 0.35 * (wave2(u, v) - 0.5)) % SIZE) + SIZE) % SIZE,
            bed = beds.find(b => y < b.at + b.thick) || beds[beds.length - 1],
            up = y - bed.at, // m over the bed's foot
            x = (((u * SIZE + bed.lean * up + 0.5 * (wave2(v, u) - 0.5)) % SIZE) + SIZE) % SIZE,
            block = bed.blocks.find(b => x < b.x + b.wide) || bed.blocks[bed.blocks.length - 1],
            side = Math.min(x - block.x, block.x + block.wide - x),
            end = Math.min(up, bed.thick - up),
            rough = 0.55 * big(u, v) + 0.28 * mid(u, v) + 0.12 * small(u, v) + 0.05 * grain(u, v);
          let h = 0.55 * bed.out + 0.5 * block.out + 0.75 * rough - (bed.soft ? 0.35 : 0);
          // joints, and the worn edges along them; in places a joint closes up
          h -= block.crack * smooth(0.3, 0.55, big(v + 0.3, u)) * (0.55 * smooth(0.16, 0.02, side) + 0.25 * smooth(0.6, 0.1, side));
          h -= bed.seam * (0.25 + 0.75 * smooth(0.3, 0.6, wave(v, u))) * (0.45 * smooth(0.12, 0.02, end) + 0.3 * smooth(0.6, 0, up)); // the seams between beds, washed out under each
          for (const c of rows) {
            const off = Math.abs(((u * SIZE - c.at + 1.5 * SIZE) % SIZE) - SIZE / 2);
            if (off < 1.3) h -= c.deep * (0.7 * smooth(0.35, 0.05, off) + 0.3 * smooth(1.3, 0.2, off));
          }
          H[j * PIXELS + i] = h;
        }
      }
      return H;
    }

    // How bright a place is: more where the rock faces up, less in a hollow (lower than what is above it)
    function light(H, i, j) {
      const at = (a, b) => H[(b & (PIXELS - 1)) * PIXELS + (a & (PIXELS - 1))],
        h = at(i, j),
        step = PIXELS / 512,
        faceUp = h - at(i, j + 2 * step), // (j runs up the wall: rock that stands out farther below than above looks at the sky)
        faceSide = at(i - 2 * step, j) - h,
        over = Math.max(0, at(i, j + 5 * step) - h) + Math.max(0, at(i, j + 12 * step) - h);
      return clamp(0.74 + 0.55 * faceUp + 0.28 * faceSide - 0.3 * over + 0.16 * (h - 0.7), 0.16, 1);
    }

    const H = relief(),
      map = new Uint8ClampedArray(PIXELS * PIXELS * 4),
      bump = bumpToo ? new Uint8ClampedArray(PIXELS * PIXELS * 4) : null;
    // (a canvas is drawn from its top down, and three.js turns it over: row 0 of H is the foot of the wall)
    const row = j => PIXELS - 1 - j;
    for (let j = 0; j < PIXELS; j++)
      for (let i = 0; i < PIXELS; i++) {
        const k = (j * PIXELS + i) * 4,
          l = light(H, i, row(j)),
          warm = clamp(H[row(j) * PIXELS + i] - 0.6, -0.5, 0.5) * 0.12;
        map[k] = 255 * clamp(l * (1 + warm), 0, 1);
        map[k + 1] = 255 * l;
        map[k + 2] = 255 * clamp(l * (1 - warm), 0, 1);
        map[k + 3] = 255;
        if (!bump) continue;
        bump[k] = bump[k + 1] = bump[k + 2] = 255 * clamp(H[row(j) * PIXELS + i] / 1.9 + 0.2, 0, 1);
        bump[k + 3] = 255;
      }
    return { map, bump };
  }

  function picture(dots) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = PIXELS;
    const g = cv.getContext('2d'),
      img = g.createImageData(PIXELS, PIXELS);
    if (img && img.data) {
      img.data.set(dots);
      g.putImageData(img, 0, 0);
    }
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    SW.engine.sharpen(t);
    t.swShared = true;
    return t;
  }

  let made = null;
  const keep = ({ map, bump }) => (made = { map: picture(map), bump: bump && picture(bump), SIZE });
  SW.rockFace = () => made || keep(dots(SW.util, ASKED));
  SW.rockFace.ahead = async () => {
    if (made) return;
    const worked = await SW.away.run(dots, ASKED);
    if (!made) keep(worked);
  };
})();
