/* The pictures in the workshop's garage: wood, concrete, a rug, posters, a sign. Each is drawn on a canvas when the garage is built, so nothing is
   downloaded for them.
     SW.workshop.pictures.PICTURES   name -> a function that returns the canvas
     SW.workshop.pictures.dice       the numbers behind every stain and scratch: the same ones each time
   To change: PICTURES. Which thing in the room shows which picture: STUFF in room.js.
   Uses: nothing. Used by: src/workshop/room.js, stage.js, tools/make-workshop-light.cjs. */
SW.workshop.pictures = (() => {
  'use strict';
  // The same row of random numbers from every start(), 0..1
  let seed = 7;
  const dice = {
    start: () => (seed = 7),
    roll: () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646,
    pick: list => list[Math.floor(dice.roll() * list.length)]
  };
  const { roll: rnd, pick } = dice;
  function canvas(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    return c;
  }
  // n small flecks of these tones, a: the strongest of them
  const speck = (g, w, h, n, size, tones, a) => {
    for (let i = 0; i < n; i++) {
      g.globalAlpha = a * rnd();
      g.fillStyle = pick(tones);
      const s = size * (0.3 + rnd());
      g.fillRect(rnd() * w, rnd() * h, s, s);
    }
    g.globalAlpha = 1;
  };
  // a soft stain, color: '#rrggbb'
  const blot = (g, x, y, r, color, a) => {
    const f = g.createRadialGradient(x, y, 0, x, y, r);
    f.addColorStop(0, color);
    f.addColorStop(0.3, color);
    f.addColorStop(1, `${color}00`); // (the same colour: fading to a clear black would leave a dark ring)
    g.globalAlpha = a;
    g.fillStyle = f;
    g.fillRect(x - r, y - r, r * 2, r * 2);
    g.globalAlpha = 1;
  };
  // the grain of wood, down the sheet
  const grain = (g, x, y, w, h, tone, n) => {
    for (let i = 0; i < n; i++) {
      g.globalAlpha = 0.05 + 0.13 * rnd();
      g.strokeStyle = tone;
      g.lineWidth = 0.5 + rnd() * 1.6;
      const gx = x + rnd() * w,
        sway = (rnd() - 0.5) * 10;
      g.beginPath();
      g.moveTo(gx, y);
      g.bezierCurveTo(gx + sway, y + h * 0.3, gx - sway, y + h * 0.7, gx + sway * 0.4, y + h);
      g.stroke();
    }
    g.globalAlpha = 1;
  };
  // Words around x, no wider than `most`
  const HAND = 'Caveat, cursive';
  function words(g, text, x, y, size, color, most, font = '"Bowlby One", Impact, sans-serif') {
    g.fillStyle = color;
    g.font = `${size}px ${font}`;
    g.font = `${size * Math.min(1, most / g.measureText(text).width)}px ${font}`;
    g.textAlign = 'center';
    g.fillText(text, x, y);
  }
  const PICTURES = {
    // boards, 8 across 1.6 m
    boards: () =>
      canvas(512, 512, (g, w, h) => {
        for (let i = 0; i < 8; i++) {
          const t = 150 + rnd() * 60;
          g.fillStyle = `rgb(${t + 2},${t - 10},${t - 28})`;
          g.fillRect(i * 64, 0, 64, h);
          grain(g, i * 64, 0, 64, h, '#4a2f18', 26);
          for (let k = 0; k < 2; k++) blot(g, i * 64 + 12 + rnd() * 40, rnd() * h, 7, '#3a2412', 0.55);
          g.fillStyle = 'rgba(20,12,6,.75)';
          g.fillRect(i * 64, 0, 2.5, h);
        }
        speck(g, w, h, 500, 3, ['#2b1b0e', '#e9d3ad'], 0.2);
      }),
    // sheets of plywood, 1.2 x 2.4 m
    ply: () =>
      canvas(512, 1024, (g, w, h) => {
        g.fillStyle = '#b39b78';
        g.fillRect(0, 0, w, h);
        grain(g, 0, 0, w, h, '#6b5030', 230);
        for (let i = 0; i < 9; i++) blot(g, rnd() * w, rnd() * h, 40 + rnd() * 90, pick(['#6d5636', '#5c5040', '#c9b48e']), 0.2);
        g.fillStyle = 'rgba(40,24,10,.8)';
        g.fillRect(0, 0, 3, h);
        g.fillRect(0, 0, w, 3);
        g.fillStyle = 'rgba(30,20,12,.8)';
        for (let y = 40; y < h; y += 128) for (const x of [14, w / 2, w - 12]) g.fillRect(x, y, 4, 4);
        speck(g, w, h, 500, 4, ['#5a3a1a', '#e8caa0'], 0.25);
      }),
    // the floor, 5 m across
    concrete: () =>
      canvas(1024, 1024, (g, w, h) => {
        g.fillStyle = '#a19b90';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 150; i++) blot(g, rnd() * w, rnd() * h, 30 + rnd() * 130, pick(['#807a70', '#b8b2a6', '#8f897e']), 0.16);
        speck(g, w, h, 9000, 2.4, ['#6d685f', '#cfc9bd'], 0.5);
        for (let i = 0; i < 9; i++) blot(g, 80 + rnd() * 860, 80 + rnd() * 860, 30 + rnd() * 70, '#4a443a', 0.2);
        for (const [c, n] of [
          ['#8d2f28', 3],
          ['#2d5d6b', 3],
          ['#d9cfae', 4]
        ])
          for (let i = 0; i < n; i++) blot(g, rnd() * w, rnd() * h, 2 + rnd() * 3, c, 0.6);
        g.strokeStyle = 'rgba(40,36,30,.5)';
        g.lineWidth = 1.3;
        for (let i = 0; i < 4; i++) {
          let x = rnd() * w,
            y = rnd() * h;
          g.beginPath();
          g.moveTo(x, y);
          for (let k = 0; k < 14; k++) g.lineTo((x += (rnd() - 0.35) * 40), (y += (rnd() - 0.4) * 40));
          g.stroke();
        }
        g.fillStyle = 'rgba(45,40,34,.75)';
        g.fillRect(0, 0, w, 4);
        g.fillRect(0, 0, 4, h);
      }),
    tin: () =>
      canvas(256, 64, (g, w, h) => {
        for (let x = 0; x < w; x++) {
          const t = 120 + 60 * Math.sin((x / 32) * Math.PI * 2);
          g.fillStyle = `rgb(${t},${t - 2},${t - 8})`;
          g.fillRect(x, 0, 1, h);
        }
        speck(g, w, h, 120, 5, ['#7a4526', '#5b3a24'], 0.35);
      }),
    peg: () =>
      canvas(256, 256, (g, w, h) => {
        g.fillStyle = '#d8c7a2';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#54452c';
        for (let y = 16; y < h; y += 32)
          for (let x = 16; x < w; x += 32) {
            g.beginPath();
            g.arc(x, y, 3.6, 0, 7);
            g.fill();
          }
        speck(g, w, h, 200, 4, ['#9a855c', '#efe2c4'], 0.4);
      }),
    // a wool rug
    rug: () =>
      canvas(768, 512, (g, w, h) => {
        const bands = [
          ['#4b1f22', 0],
          ['#c9a66b', 14],
          ['#1f3b46', 22],
          ['#a33b2a', 58],
          ['#c9a66b', 66],
          ['#5b2226', 72]
        ];
        for (const [c, d] of bands) {
          g.fillStyle = c;
          g.fillRect(d, d, w - 2 * d, h - 2 * d);
        }
        const dia = (x, y, rx, ry, c) => {
          g.fillStyle = c;
          g.beginPath();
          g.moveTo(x, y - ry);
          g.lineTo(x + rx, y);
          g.lineTo(x, y + ry);
          g.lineTo(x - rx, y);
          g.fill();
        };
        for (let x = 34; x < w - 20; x += 36) for (const y of [40, h - 40]) dia(x, y, 12, 12, '#d8b57a');
        for (let y = 76; y < h - 60; y += 36) for (const x of [40, w - 40]) dia(x, y, 12, 12, '#d8b57a');
        for (let i = 0; i < 3; i++) {
          const x = w / 2 + (i - 1) * 190;
          [
            [96, 150, '#c9a66b'],
            [84, 134, '#1f3b46'],
            [62, 100, '#a33b2a'],
            [42, 68, '#d8b57a'],
            [28, 46, '#33565c'],
            [12, 20, '#e2cb9b']
          ].forEach(([a, b, c]) => dia(x, h / 2, a, b, c));
        }
        for (let i = 0; i < 70; i++) dia(90 + rnd() * (w - 180), 90 + rnd() * (h - 180), 5, 5, pick(['#d8b57a', '#33565c', '#7c2f2a']));
        for (let y = 0; y < h; y += 3) {
          g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,240,210'},${0.05 + 0.06 * rnd()})`;
          g.fillRect(0, y, w, 2);
        }
        speck(g, w, h, 2500, 4, ['#1a0f0c', '#e8d6b0'], 0.22);
      }),
    // a tie-dyed sheet on the wall
    tiedye: () =>
      canvas(512, 512, (g, w, h) => {
        const c = ['#7a2b3a', '#c4622d', '#d9a441', '#4f7a5b', '#2f6f86', '#4a3b73'];
        for (let r = 380; r > 0; r -= 3)
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2 + r * 0.021 + Math.sin(r * 0.5) * 0.09;
            g.fillStyle = c[k];
            g.globalAlpha = 0.75;
            g.beginPath();
            g.moveTo(w / 2, h / 2);
            g.arc(w / 2, h / 2, r, a, a + 1.12);
            g.fill();
          }
        g.globalAlpha = 1;
        for (let i = 0; i < 260; i++) {
          const a = rnd() * 7,
            r = rnd() * 370;
          blot(g, w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 6 + rnd() * 16, '#f2e3c2', 0.28);
        }
      }),
    // four posters side by side
    posters: () =>
      canvas(1024, 384, (g, w, h) => {
        const sheet = (i, paper, draw) => {
          g.save();
          g.translate(i * 256, 0);
          g.beginPath();
          g.rect(0, 0, 256, h);
          g.clip();
          g.fillStyle = paper;
          g.fillRect(0, 0, 256, h);
          draw();
          g.restore();
        };
        const wing = (x, y, s, c) => {
          g.fillStyle = c;
          g.beginPath();
          g.moveTo(x, y - 0.3 * s);
          g.lineTo(x + s, y + 0.18 * s);
          g.lineTo(x + 0.92 * s, y + 0.27 * s);
          g.lineTo(x, y + 0.12 * s);
          g.lineTo(x - 0.92 * s, y + 0.27 * s);
          g.lineTo(x - s, y + 0.18 * s);
          g.fill();
        };
        sheet(0, '#e0c088', () => {
          g.fillStyle = '#b4502c';
          g.beginPath();
          g.arc(128, 170, 86, 0, 7);
          g.fill();
          g.fillStyle = '#2d4a4f';
          g.beginPath();
          g.moveTo(0, 300);
          g.lineTo(70, 215);
          g.lineTo(150, 250);
          g.lineTo(256, 190);
          g.lineTo(256, 384);
          g.lineTo(0, 384);
          g.fill();
          wing(128, 150, 92, '#f1e2bd');
          words(g, 'SPRING FLY-IN', 128, 52, 36, '#5a2418', 226);
          words(g, 'chili + bonfire', 128, 350, 30, '#f1e2bd', 226, HAND);
        });
        sheet(1, '#e9e2cf', () => {
          words(g, 'HANG', 128, 140, 92, '#1c1a17', 226);
          words(g, 'CHECK?', 128, 210, 76, '#a12d20', 226);
          words(g, 'every flight. every time.', 128, 300, 26, '#1c1a17', 226, HAND);
        });
        sheet(2, '#3f5a63', () => {
          g.strokeStyle = '#d9cfae';
          g.lineWidth = 2;
          for (let k = 0; k < 11; k++) {
            g.beginPath();
            for (let x = 0; x <= 256; x += 8)
              g.lineTo(x, 80 + k * 22 + 26 * Math.sin(x / 40 + k * 0.5) * Math.exp(-(((x - 130) / 80) ** 2)));
            g.stroke();
          }
          words(g, 'RIDGE LIFT', 128, 52, 38, '#efe4c2', 226);
        });
        sheet(3, '#d8cdb2', () => {
          g.fillStyle = '#54603a';
          g.fillRect(16, 60, 224, 240);
          for (let i = 0; i < 24; i++) blot(g, 30 + rnd() * 200, 74 + rnd() * 210, 24, '#3d4a28', 0.5);
          g.strokeStyle = '#d8b57a';
          g.lineWidth = 4;
          g.beginPath();
          g.moveTo(60, 60);
          g.bezierCurveTo(110, 140, 40, 200, 120, 300);
          g.stroke();
          words(g, 'SITE MAP', 128, 44, 32, '#2b281f', 226);
          words(g, 'X marks the LZ', 128, 344, 28, '#93381c', 226, HAND);
        });
        speck(g, w, h, 900, 4, ['#2b1b0e', '#fff4d8'], 0.18);
      }),
    // the shop's sign over the back wall
    sign: () =>
      canvas(1024, 192, (g, w, h) => {
        g.fillStyle = '#23333a';
        g.fillRect(0, 0, w, h);
        grain(g, 0, 0, w, h, '#0f1a1e', 60);
        g.strokeStyle = '#d9b36a';
        g.lineWidth = 7;
        g.strokeRect(12, 12, w - 24, h - 24);
        words(g, 'SINK OR SOAR', w / 2, 112, 86, '#efe4c2', 900);
        words(g, 'gliders fixed, tuned and painted', w / 2, 158, 34, '#d9b36a', 900, HAND);
        speck(g, w, h, 700, 5, ['#0f1a1e', '#8a7f6b'], 0.3);
      }),
    // the upper sail of somebody's first glider, now on the wall
    oldSail: () =>
      canvas(1024, 384, (g, w, h) => {
        g.clearRect(0, 0, w, h);
        const at = (s, c) => [w / 2 + (s * w) / 2, h * (0.04 + 0.52 * Math.abs(s) + c * (0.62 - 0.22 * Math.abs(s)))];
        const patch = (s0, s1, c0, c1, color) => {
          g.fillStyle = color;
          g.beginPath();
          for (const p of [at(s0, c0), at(s1, c0), at(s1, c1), at(s0, c1)]) g.lineTo(...p);
          g.fill();
        };
        const RAINBOW = ['#c4402c', '#d9822b', '#dcb443', '#5f8a4a', '#2f6f86', '#4f3f78'];
        for (const side of [-1, 1])
          RAINBOW.forEach((color, i) => {
            patch((side * i) / 6, (side * (i + 1)) / 6, 0, 1, color);
            patch((side * i) / 6, (side * (i + 1)) / 6, 0, 0.12, '#e9dcc0');
          });
        speck(g, w, h, 900, 4, ['#2b1b0e', '#fff4d8'], 0.16);
      }),
    // what you see through the open door: the valley from the edge of the mountain
    outside: () =>
      canvas(1024, 416, (g, w, h) => {
        const sky = g.createLinearGradient(0, 0, 0, h * 0.5);
        sky.addColorStop(0, '#6f9fcb');
        sky.addColorStop(1, '#d5e2e8');
        g.fillStyle = sky;
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 26; i++) blot(g, rnd() * w, 30 + rnd() * 110, 18 + rnd() * 44, '#f4f6f5', 0.5);
        // ridges, one behind the other, then the fields and the grass at the brink
        ['#a9c0cf', '#8fabb8', '#76958f', '#5f8266'].forEach((color, i) => {
          g.fillStyle = color;
          g.beginPath();
          g.moveTo(0, h);
          for (let x = 0; x <= w; x += 8)
            g.lineTo(x, h * (0.47 + i * 0.045) + 11 * Math.sin(x / (150 - i * 18) + i * 2) + 5 * Math.sin(x / 37 + i));
          g.lineTo(w, h);
          g.fill();
        });
        for (let i = 0; i < 60; i++) {
          g.globalAlpha = 0.5;
          g.fillStyle = pick(['#9aa964', '#6f8a4a', '#b7b06c', '#4f6f42']);
          g.fillRect(rnd() * w, h * (0.68 + 0.16 * rnd()), 30 + rnd() * 90, 3 + rnd() * 8);
        }
        g.globalAlpha = 1;
        g.fillStyle = '#5d7f38';
        g.fillRect(0, h * 0.86, w, h * 0.14);
      }),
    // stickers all over a fridge
    stickers: () =>
      canvas(256, 512, (g, w, h) => {
        g.fillStyle = '#7f9a92';
        g.fillRect(0, 0, w, h);
        speck(g, w, h, 400, 5, ['#5c4630', '#a9c0b8'], 0.35);
        g.fillStyle = 'rgba(20,24,24,.7)';
        g.fillRect(0, 168, w, 5);
        const c = ['#d9cfae', '#a12d20', '#1c1a17', '#c4822d', '#3d4a6b', '#e9e2cf', '#54603a'];
        for (let i = 0; i < 26; i++) {
          g.save();
          g.translate(24 + rnd() * 208, 24 + rnd() * 300);
          g.rotate((rnd() - 0.5) * 1.1);
          g.fillStyle = pick(c);
          const s = 16 + rnd() * 24;
          if (rnd() < 0.4) {
            g.beginPath();
            g.arc(0, 0, s * 0.7, 0, 7);
            g.fill();
          } else g.fillRect(-s, -s * 0.5, s * 2, s);
          g.fillStyle = pick(c);
          g.fillRect(-s * 0.6, -s * 0.12, s * 1.2, s * 0.22);
          g.restore();
        }
      })
  };
  return { PICTURES, dice, canvas, words, HAND };
})();
