/* The picture on a sail on Ultra and Max, and in the workshop on every graphics level: the scheme's colours, and the sewing.
   Uses: render/wing-shape.js, airframe.js, sails.js (paintUnder), glider-model.js (topOnly), util/util.js, THREE.
   Used by: render/ultra/craft.js, craft-sail.js, src/workshop/. */
(function () {
  'use strict';
  const X = SW.ultra || (SW.parts3d = SW.parts3d || {}); // (a phone's workshop: craft-slots.js)
  /* The sail's picture: the colours of the scheme as the game lays them out, with panels, seams, stitching and reinforcements. w: pixels across; key: the
     glider it is for. The upper half is the top of the wing, the lower half the undersail, if it has one (as drawSail in render/glider-model.js).
     bare: only the colours (Max draws the sewing itself, craft-sail.js). */
  X.sailPicture = function (sc, w, bare, key) {
    const W = SW.wing.of(key),
      wrap = SW.airframe.wraps(key),
      h = w / 4,
      cv = document.createElement('canvas');
    cv.width = w;
    cv.height = W || wrap ? h * 2 : h;
    const g = cv.getContext('2d'),
      k = w / 1024,
      rnd = SW.util.makeRand(5),
      line = (x0, y0, x1, y1, style, wide) => {
        g.strokeStyle = style;
        g.lineWidth = wide * k;
        g.beginPath();
        g.moveTo(x0 * k, y0 * k);
        g.lineTo(x1 * k, y1 * k);
        g.stroke();
      };
    const fill = (c, x, y, a, b) => {
      g.fillStyle = c;
      g.fillRect(x * k, y * k, a * k, b * k);
    };
    if (sc.paint) sc.paint(g, w, h);
    else {
      fill(sc.body, 0, 0, 1024, 256);
      // the back colour sweeps forward toward the tips
      g.fillStyle = sc.te;
      g.beginPath();
      g.moveTo(0, 96 * k);
      g.quadraticCurveTo(300 * k, 176 * k, 512 * k, 206 * k);
      g.quadraticCurveTo(724 * k, 176 * k, w, 96 * k);
      g.lineTo(w, h);
      g.lineTo(0, h);
      g.fill();
      g.strokeStyle = sc.le;
      g.lineWidth = 7 * k;
      g.beginPath();
      g.moveTo(0, 90 * k);
      g.quadraticCurveTo(300 * k, 170 * k, 512 * k, 200 * k);
      g.quadraticCurveTo(724 * k, 170 * k, w, 90 * k);
      g.stroke();
      fill(sc.le, 0, 0, 1024, 46);
      fill(sc.tip, 0, 0, 62, 256);
      fill(sc.tip, 962, 0, 62, 256);
    }
    if (W) {
      g.save();
      g.translate(0, h);
      SW.sails.paintUnder(g, w, h, W, sc);
      g.restore();
      if (sc.mylar) SW.sails.mylar(g, W, sc.mylar);
    }
    if (wrap) {
      g.save();
      g.translate(0, h);
      paintWrap(g, w, h, sc);
      g.restore();
    }
    const t = new THREE.CanvasTexture(cv);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 8;
    t.swShared = true;
    if (!W && !wrap) topOnly(t);
    if (bare) return t;
    const half = W ? W.battens : [...Array(SW.airframe.BAYS - 1).keys()].map(i => (i + 1) / SW.airframe.BAYS), // s of the battens
      battens = [...half.map(s => -s), ...(W ? [] : [0]), ...half].sort((a, b) => a - b).map(u => 512 * (1 + u));
    // panels take the light a little differently
    [0, ...battens].forEach((x, i) => {
      const next = battens[i] || 1024;
      fill(`rgba(${i % 2 ? '255,255,255' : '0,0,0'},${0.015 + 0.02 * rnd()})`, x, 0, next - x, 256);
    });
    // batten pockets: a strip of double cloth with a row of stitches on each side
    for (const x of battens) {
      fill('rgba(0,0,0,.10)', x - 2.2, 6, 4.4, 250);
      line(x - 2.4, 6, x - 2.4, 256, 'rgba(0,0,0,.28)', 0.5);
      line(x + 2.4, 6, x + 2.4, 256, 'rgba(255,255,255,.22)', 0.5);
    }
    line(0, 46, 1024, 46, 'rgba(0,0,0,.35)', 0.8); // the seam behind the front edge
    line(0, 48.5, 1024, 48.5, 'rgba(255,255,255,.25)', 0.5);
    line(0, 251, 1024, 251, 'rgba(0,0,0,.4)', 1.2); // the hem
    line(512, 0, 512, 256, 'rgba(0,0,0,.35)', 1.4);
    fill('rgba(20,22,26,.55)', 505, 0, 14, 20);
    // long soft wrinkles running in from the tips
    for (let i = 0; i < 26; i++) {
      const x = rnd() * 1024,
        y = 60 + rnd() * 190,
        L = 30 + rnd() * 90;
      line(x, y, x + L, y + (x < 512 ? 1 : -1) * L * 0.25, `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},.035)`, 3 + 4 * rnd());
    }
    if (W) line(512, 256, 512, 512, 'rgba(0,0,0,.35)', 1.4);
    return t;
  };
})();
