/* Ice that grows in from the edges of the screen while you get cold (src/sim/cold.js). The picture is painted once, the first time it is needed; how
   much of it shows goes by SW.cold.level. The middle always stays clear.
   To change: from which level it shows in FROM, how far in it comes in REACH.
   Uses: util/util.js, sim/cold.js, #ice in index.html.
   Used by: app/main-loop.js. */
(function () {
  'use strict';
  const { smooth, lerp } = SW.util;
  const FROM = 0.12, // the level of cold at which the first of it shows
    REACH = [90, 36], // % of the way from the middle to the corners where it ends: at first, and frozen
    W = 960,
    H = 540;
  const el = document.getElementById('ice');
  let painted = false,
    shown = 0;

  // Fern-like crystals that grow in from the edges, over a pale haze
  function paint() {
    painted = true;
    const canvas = document.createElement('canvas'),
      g = canvas.getContext && canvas.getContext('2d');
    if (!g) return;
    canvas.width = W;
    canvas.height = H;
    const haze = g.createRadialGradient(0, 0, 0.25, 0, 0, 1);
    haze.addColorStop(0, 'rgba(214,234,248,0)');
    haze.addColorStop(0.55, 'rgba(214,234,248,0.35)');
    haze.addColorStop(1, 'rgba(236,246,253,0.92)');
    g.save();
    g.translate(W / 2, H / 2);
    g.scale(W / 1.5, H / 1.5);
    g.fillStyle = haze;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
    let seed = 11; // (always the same picture, and no draw of the game's own random numbers)
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    g.lineCap = 'round';
    const branch = (x, y, a, long, depth) => {
      const steps = 9;
      for (let i = 0; i < steps; i++) {
        const nx = x + (Math.cos(a) * long) / steps,
          ny = y + (Math.sin(a) * long) / steps;
        g.globalAlpha = (0.25 + 0.5 * random()) * (1 - (0.6 * i) / steps);
        g.lineWidth = (0.9 * depth + 0.5) * (1 - (0.7 * i) / steps);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(nx, ny);
        g.stroke();
        x = nx;
        y = ny;
        a += (random() - 0.5) * 0.3;
        if (depth)
          for (const side of [-1, 1])
            if (random() < 0.7)
              branch(x, y, a + side * (0.6 + 0.35 * random()), long * (0.12 + 0.26 * random()) * (1 - i / (steps + 1)), depth - 1);
      }
    };
    g.strokeStyle = '#ffffff';
    const round = 2 * (W + H),
      n = 110;
    for (let i = 0; i < n; i++) {
      let d = ((i + random() * 0.8) / n) * round;
      const long = 40 + 190 * random() ** 2,
        lean = (random() - 0.5) * 1.5;
      if (d < W) branch(d, 0, Math.PI / 2 + lean, long, 2);
      else if ((d -= W) < H) branch(W, d, Math.PI + lean, long, 2);
      else if ((d -= H) < W) branch(d, H, -Math.PI / 2 + lean, long, 2);
      else branch(0, d - W, lean, long, 2);
    }
    el.style.backgroundImage = `url(${canvas.toDataURL()})`;
  }

  SW.ice = {
    // Once a picture
    draw() {
      const ice = smooth(FROM, 1, SW.cold.level);
      if (Math.abs(ice - shown) < 0.004 && (ice > 0 || !shown)) return;
      shown = ice;
      el.hidden = !ice;
      if (!ice) return;
      if (!painted) paint();
      const inner = lerp(...REACH, ice),
        mask = `radial-gradient(ellipse farthest-corner at center, transparent ${inner.toFixed(1)}%, #000 ${(inner + 34).toFixed(1)}%)`;
      el.style.opacity = lerp(0.6, 1, ice).toFixed(2);
      el.style.webkitMaskImage = el.style.maskImage = mask;
    }
  };
})();
