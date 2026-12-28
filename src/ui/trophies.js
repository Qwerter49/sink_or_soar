/* The trophies of the Wingman Weekend (src/modes/wingman.js), drawn as SVG so that they are sharp at any size and need no 3D:
     1st  gold: a cup with a glider's wings for handles, the landing target on its front and a glider over it
     2nd  silver: two gliders, wingman behind leader, climbing round a thermal
     3rd  bronze: a glider leaving the ramp on Lookout's cliff, in front of the evening sun
   Each is drawn in a box of 200 x 260. metal() gives the shades of one: dark, middle, light, shine; the shapes below only use those.
   SW.trophies.podium(rows) is the end of a weekend, shelf(counts) what MY BESTS shows. Their sizes are in styles.css ("Trophies").
   Uses: nothing (names come from src/modes/rivals.js, plain letters).
   Used by: ui/setup-area.js, ui/scoreboard-ui.js. */
(function () {
  'use strict';
  const METALS = [
      ['#7a4a00', '#d99a1c', '#ffd65a', '#fff6cf'],
      ['#47505c', '#97a3b1', '#d5dde6', '#ffffff'],
      ['#4d2410', '#a4592b', '#dc9159', '#ffe0c2']
    ],
    NAMES = ['gold trophy', 'silver trophy', 'bronze trophy'],
    PLACES = ['1ST', '2ND', '3RD'];
  let made = 0; // every drawing has gradients of its own: two with the same id on a page get in each other's way

  const path = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}></path>`,
    ellipse = (x, y, rx, ry, fill, more = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${more}></ellipse>`;
  // The shades of one drawing: side (round bodies, lit from the left), down (from the top) and flat colours.
  function metal(i) {
    const [dark, mid, light, shine] = METALS[i],
      id = `trophy${++made}`,
      stop = (at, color) => `<stop offset="${at}" stop-color="${color}"></stop>`;
    const defs =
      `<defs><linearGradient id="${id}s" x1="0" y1="0" x2="1" y2="0">` +
      stop(0, dark) +
      stop(0.16, mid) +
      stop(0.34, shine) +
      stop(0.5, light) +
      stop(0.78, mid) +
      stop(1, dark) + // prettier-ignore
      `</linearGradient><linearGradient id="${id}d" x1="0" y1="0" x2="0" y2="1">` +
      stop(0, shine) +
      stop(0.35, light) +
      stop(1, mid) + // prettier-ignore
      `</linearGradient><linearGradient id="${id}w" x1="0" y1="0" x2="1" y2="0">` +
      stop(0, '#24140c') +
      stop(0.35, '#6d4630') +
      stop(1, '#1d100a') + // prettier-ignore
      '</linearGradient></defs>';
    return { defs, side: `url(#${id}s)`, down: `url(#${id}d)`, wood: `url(#${id}w)`, dark, mid, light, shine };
  }
  // A hang glider seen from the front and a little above, its hang point at 0, 0, about 100 wide: sail, battens, control frame and pilot.
  const glider = (m, x, y, scale, turn, sail = m.down) =>
    `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale})">` +
    path('M-9 14 L0 -5 L9 14', 'none', `stroke="${m.dark}" stroke-width="2.4" stroke-linejoin="round"`) +
    path('M-10 14 L10 14', 'none', `stroke="${m.mid}" stroke-width="2.6" stroke-linecap="round"`) +
    path('M-17 9 C-9 4 6 4 14 7 C17 8 17 12 13 12 C4 14 -8 13 -17 11 Z', m.dark) +
    ellipse(16, 8, 4, 4, m.mid) +
    path('M0 -16 L52 -3 C36 -3 18 -3 0 2 C-18 -3 -36 -3 -52 -3 Z', sail, `stroke="${m.dark}" stroke-width="1.2" stroke-linejoin="round"`) +
    path(
      'M0 -16 L0 2 M17 -11.6 L15 -2.4 M34 -7.4 L31 -3 M-17 -11.6 L-15 -2.4 M-34 -7.4 L-31 -3',
      'none',
      `stroke="${m.dark}" stroke-width="0.9" opacity="0.7"`
    ) +
    '</g>';
  // The plate with the place on it.
  const plate = (m, y, i) =>
    `<rect x="70" y="${y}" width="60" height="20" rx="2" fill="${m.down}" stroke="${m.dark}" stroke-width="1"></rect>` +
    `<text x="100" y="${y + 15}" text-anchor="middle" font-size="15" font-weight="800" letter-spacing="1.5" fill="${m.dark}">${PLACES[i]}</text>`;

  const DRAW = [
    // Gold: the cup
    m => {
      const wing = side =>
        `<g transform="translate(100 0) scale(${side} 1)">` +
        path(
          'M38 92 C62 92 86 74 95 40 C76 54 58 60 40 62 L41 72 C54 71 66 67 76 61 C68 74 54 82 39 82 Z',
          m.side,
          `stroke="${m.dark}" stroke-width="1.4" stroke-linejoin="round"`
        ) +
        path('M42 96 C40 122 32 138 20 148', 'none', `stroke="${m.mid}" stroke-width="5" stroke-linecap="round"`) +
        '</g>';
      return (
        wing(1) +
        wing(-1) + // prettier-ignore
        path(
          'M56 74 C56 124 74 156 94 162 L94 176 C94 184 84 190 74 194 L126 194 C116 190 106 184 106 176 L106 162 C126 156 144 124 144 74 Z',
          m.side,
          `stroke="${m.dark}" stroke-width="1.4"`
        ) +
        ellipse(100, 170, 11, 4.5, m.down, `stroke="${m.dark}" stroke-width="1"`) +
        ellipse(100, 74, 44, 9, m.down, `stroke="${m.dark}" stroke-width="1.4"`) +
        ellipse(100, 75.5, 37, 6, m.dark) +
        [19, 13, 7.5].map((r, i) => ellipse(100, 116, r, r, i === 1 ? m.shine : m.mid, `stroke="${m.dark}" stroke-width="1"`)).join('') +
        ellipse(100, 116, 3, 3, '#d3222a') +
        path('M58 200 L142 200 L150 246 L50 246 Z', m.wood) +
        `<rect x="66" y="193" width="68" height="8" rx="2" fill="${m.side}"></rect><rect x="44" y="244" width="112" height="9" rx="2" fill="${m.side}"></rect>` +
        plate(m, 213, 0) +
        path('M100 72 L100 52', 'none', `stroke="${m.mid}" stroke-width="3"`) +
        glider(m, 100, 37, 1.02, -7)
      );
    },
    // Silver: two gliders round a thermal
    m => {
      const turn = (y, w, h) =>
        path(
          `M${100 - w} ${y} C${100 - w} ${y + h} ${100 + w} ${y + h} ${100 + w} ${y} C${100 + w} ${y + h + 9} ${100 - w} ${y + h + 9} ${100 - w} ${y} Z`,
          m.side,
          `stroke="${m.dark}" stroke-width="1" transform="rotate(-13 100 ${y + h})"`
        );
      return (
        path('M95 212 C99 160 91 120 97 62 L103 62 C109 120 101 160 105 212 Z', m.side, `stroke="${m.dark}" stroke-width="1.2"`) +
        turn(184, 21, 11) +
        turn(158, 26, 13) +
        turn(128, 32, 15) +
        turn(94, 39, 17) + // prettier-ignore
        glider(m, 146, 132, 0.8, 17) +
        glider(m, 84, 46, 1.2, -13) +
        ellipse(100, 214, 40, 8, m.down, `stroke="${m.dark}" stroke-width="1.2"`) +
        path('M60 214 L60 222 C60 233 140 233 140 222 L140 214 C140 225 60 225 60 214 Z', m.side) +
        path('M48 226 L48 243 C48 257 152 257 152 243 L152 226 C152 239 48 239 48 226 Z', m.wood) +
        path('M48 226 C48 213 152 213 152 226 C152 239 48 239 48 226 Z', '#6d4630') +
        ellipse(100, 214, 40, 8, m.down, `stroke="${m.dark}" stroke-width="1.2"`) +
        path('M95 214 L96 196 L104 196 L105 214 Z', m.side) +
        plate(m, 232, 1)
      );
    },
    // Bronze: off the ramp at sunset
    m => {
      const rays = Array.from({ length: 13 }, (_, i) => {
        const a = Math.PI * (1 + i / 12),
          at = (r, b) => `${(104 + r * Math.cos(b)).toFixed(1)} ${(134 + r * Math.sin(b)).toFixed(1)}`;
        return `M${at(56, a - 0.045)} L${at(i % 2 ? 72 : 82, a)} L${at(56, a + 0.045)} Z`;
      }).join(' ');
      return (
        path(rays, m.mid) +
        ellipse(104, 134, 55, 55, m.side, `stroke="${m.dark}" stroke-width="1.6"`) +
        ellipse(104, 134, 47, 47, 'none', `stroke="${m.dark}" stroke-width="1" opacity="0.55"`) +
        path('M58 172 C80 158 96 170 116 160 C134 152 150 160 164 170 L164 206 L58 206 Z', m.mid, `stroke="${m.dark}" stroke-width="1"`) +
        path(
          'M30 206 L30 128 L62 121 L88 130 L83 146 L89 160 L82 176 L90 190 L88 206 Z',
          m.down,
          `stroke="${m.dark}" stroke-width="1.6" stroke-linejoin="round"`
        ) +
        path('M62 121 L92 131 L92 136 L58 126 Z', m.dark) +
        path(
          'M42 206 L46 150 M58 206 L62 158 M72 206 L70 170 M46 150 L40 138 M62 158 L68 142',
          'none',
          `stroke="${m.dark}" stroke-width="1.3" opacity="0.6" stroke-linecap="round"`
        ) +
        glider(m, 124, 100, 1.15, 9, m.shine) +
        `<rect x="26" y="204" width="148" height="9" rx="2" fill="${m.side}" stroke="${m.dark}" stroke-width="1"></rect>` +
        path('M34 213 L166 213 L172 252 L28 252 Z', m.wood) +
        plate(m, 222, 2)
      );
    }
  ];
  // Trophy i: 0 gold, 1 silver, 2 bronze.
  function svg(i) {
    const m = metal(i);
    return `<svg viewBox="0 0 200 260" role="img" aria-label="${NAMES[i]}">${m.defs}${DRAW[i](m)}</svg>`;
  }
  /* The best three with their trophies, the winner in the middle. rows: [{ name, you, pts }], best first. */
  const podium = rows =>
    [1, 0, 2]
      .filter(i => rows[i])
      .map(
        i =>
          `<figure class="place${i + 1}${rows[i].you ? ' you' : ''}">${svg(i)}<figcaption><b>${rows[i].name}</b> ${rows[i].pts}</figcaption></figure>`
      )
      .join('');
  // Those you have won, with how many times. counts: [gold, silver, bronze].
  const shelf = counts => counts.map((n, i) => (n ? `<span class="won">${svg(i)}<b>${n > 1 ? `\u00d7${n}` : ''}</b></span>` : '')).join('');

  SW.trophies = { NAMES, svg, podium, shelf };
})();
