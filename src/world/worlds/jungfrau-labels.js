/* Names on the Jungfrau map (worlds/jungfrau.js): the peaks, passes, villages and waterfalls of its PLACES as words in the air over
   each, so that a pilot knows the Eiger from the Mönch and Wengen from Mürren in scenery this big, and the way to the landing field
   on the HUD's marker.

   How it works: each place is a sprite of its name (a peak or a pass with its height, in the units of the settings) that keeps its
   size on the screen however far off it is. SHOW says from how far a kind of place is named: the famous peaks from anywhere on the
   map, a hamlet only from near, so that the view stays clean. A name fades out when the pilot comes close to its place (NEAR), and
   a mountain in front hides the names behind it.
   Off in the menu, in photos and recordings (SW.labels: modes/clips.js) and with the setting "Place names and landing pointer"
   (index.html: optNames in the settings, optNames2 in the pause menu), which this file keeps (store 'mapNames', on unless switched
   off) and shows only on a map that has places.
   SW.mapNames.lz(): the landing field of such a map, for ui/hud.js, which points its marker at it in a free flight; null with the
   setting off.

   To change it: SHOW (from how far, how large, which colour), PX (the size on the screen), NEAR.
   Uses: world/engine-world.js (a world build's api: add, canvasTex, onUpdate, camera; SW.worldHooks), ui/settings.js (lenU),
         app/shared.js ($, store), app/run-state.js (state), util/util.js.
   Used by: worlds/jungfrau.js (make), ui/hud.js (SW.mapNames.lz).
*/
(function () {
  'use strict';
  const { smooth, clamp } = SW.util;
  const PX = 46, // px: the height of a name's sprite on a screen 900 px high (its letters are half of that); other screens in proportion, within FIT
    FIT = [0.72, 1.35],
    NEAR = [450, 1100], // m: a name is gone when the pilot is this near to its place, and full from here on
    OVER = 45, // m: a name's foot is this far over its place
    W = 512, // px: a name's canvas
    H = 96;
  // By kind, then rank 1 and rank 2. full: shown in full to this far off, m; gone: from here on not at all; k: its size (1 = PX); ink: its colour
  const SHOW = {
    peak: [
      { full: 24000, gone: 32000, k: 1, ink: '#ffffff' },
      { full: 6500, gone: 9000, k: 0.8, ink: '#ffffff' }
    ],
    pass: [
      { full: 9000, gone: 12000, k: 0.82, ink: '#ffffff' },
      { full: 5000, gone: 7000, k: 0.75, ink: '#ffffff' }
    ],
    village: [
      { full: 7000, gone: 9500, k: 0.82, ink: '#ffe7a8' },
      { full: 3000, gone: 4300, k: 0.72, ink: '#ffe7a8' }
    ],
    falls: [
      { full: 3500, gone: 4800, k: 0.72, ink: '#bfe6ff' },
      { full: 3000, gone: 4200, k: 0.7, ink: '#bfe6ff' }
    ]
  };
  const FONT = '"Barlow Condensed", "Arial Narrow", sans-serif';

  // The setting: one switch for the names and the pointer, in the settings and in the pause menu. Wired at the first build: this file
  // can load before the page's own scripts, and a page without them (a test, a tool) has no setting and shows the names.
  const KEY = 'mapNames';
  let on = true,
    boxes = null;
  function wire() {
    if (boxes || typeof $ !== 'function' || typeof store === 'undefined') return;
    boxes = ['optNames', 'optNames2'].map(id => $(id)).filter(Boolean);
    on = store.get(KEY) !== '0';
    const sync = () => boxes.forEach(b => (b.checked = on));
    for (const b of boxes)
      b.addEventListener('change', e => {
        on = e.target.checked;
        store.set(KEY, on ? '1' : '0');
        sync();
      });
    sync();
    // (the setting shows only on a map with places. Added here and not when this file loads: the hooks of a page are the same
    // whether the file came with the page or later, until such a map is built: tests/phone-menu.cjs)
    SW.worldHooks = SW.worldHooks || [];
    SW.worldHooks.push((api, world) => boxes.forEach(b => b.parentElement && (b.parentElement.hidden = !world.places)));
  }
  const feet = () => typeof lenU === 'function' && lenU() === 'ft';

  // A place's words on canvas c: its name, a peak's or a pass's height after it, and a small mark under them that points at the place.
  function draw(c, p, ink) {
    c.clearRect(0, 0, W, H);
    const high =
        p.kind === 'peak' || p.kind === 'pass'
          ? `${Math.round(feet() ? p.y * 3.28084 : p.y).toLocaleString('en-US')} ${feet() ? 'ft' : 'm'}`
          : '',
      width = (text, font) => ((c.font = font), c.measureText ? c.measureText(text).width : 0);
    let size = 50,
      wn = 0,
      wh = 0;
    do {
      size -= 2;
      wn = width(p.name, `600 ${size}px ${FONT}`);
      wh = high ? width(high, `500 ${Math.round(size * 0.68)}px ${FONT}`) + size * 0.3 : 0;
    } while (size > 22 && wn + wh > W - 20); // (a long name shrinks to fit)
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.lineJoin = 'round';
    c.strokeStyle = 'rgba(8, 18, 32, 0.85)';
    c.fillStyle = ink;
    const words = (text, font, x) => {
      c.font = font;
      c.lineWidth = 7;
      c.strokeText(text, x, 38);
      c.fillText(text, x, 38);
    };
    const x0 = (W - wn - wh) / 2;
    words(p.name, `600 ${size}px ${FONT}`, x0);
    if (high) words(high, `500 ${Math.round(size * 0.68)}px ${FONT}`, x0 + wn + size * 0.3);
    c.beginPath();
    c.moveTo(W / 2 - 9, H - 26);
    c.lineTo(W / 2 + 9, H - 26);
    c.lineTo(W / 2, H - 8);
    c.closePath();
    c.lineWidth = 4;
    c.stroke();
    c.fill();
  }

  let mine = []; // the materials of the last build's names (SW.labels keeps them for modes/clips.js)
  /* The names of a build. opts.places: [{ name, kind, x, z, y, rank }]; opts.height(x, z): the ground, m. */
  function make(api, opts) {
    const { THREE } = api,
      grp = new THREE.Group(),
      cp = new THREE.Vector3();
    SW.labels = (SW.labels || []).filter(m => !mine.includes(m));
    mine = [];
    wire();
    let unit = feet();
    const names = opts.places.map(p => {
      const s = SHOW[p.kind][p.rank - 1],
        tex = api.canvasTex(W, H, c => draw(c, p, s.ink), true),
        mat = new THREE.SpriteMaterial({ map: tex, fog: false, depthWrite: false, transparent: true, sizeAttenuation: false }),
        sp = new THREE.Sprite(mat);
      sp.center.set(0.5, 0); // (it stands on its mark)
      sp.position.set(p.x, Math.max(opts.height(p.x, p.z), p.kind === 'falls' ? p.y : 0) + OVER, p.z);
      sp.renderOrder = 4;
      sp.visible = false;
      grp.add(sp);
      mine.push(mat);
      SW.labels.push(mat);
      return { p, s, sp, tex };
    });
    api.add(grp);
    const each = () => {
      if (unit !== feet()) {
        // the heights in the other units
        unit = feet();
        for (const n of names) {
          draw(n.tex.image.getContext('2d'), n.p, n.s.ink);
          n.tex.needsUpdate = true;
        }
      }
      const shown = on && typeof state === 'string' && state !== 'menu',
        tall = typeof innerHeight === 'number' && innerHeight > 0 ? innerHeight : 900,
        // a sprite that keeps its size on the screen is as tall as its scale times the half height of the view at 1 m
        px = ((2 * Math.tan((api.camera.fov * Math.PI) / 360)) / tall) * PX * clamp(tall / 900, FIT[0], FIT[1]);
      api.camera.getWorldPosition(cp);
      for (const n of names) {
        const d = cp.distanceTo(n.sp.position),
          a = shown ? smooth(n.s.gone, n.s.full, d) * smooth(NEAR[0], NEAR[1], d) : 0;
        n.sp.visible = a > 0.02;
        if (!n.sp.visible) continue;
        n.sp.material.opacity = a;
        n.sp.scale.set((px * n.s.k * W) / H, px * n.s.k, 1);
      }
    };
    each.whilePaused = true; // (the setting is in the pause menu too)
    api.onUpdate(each);
  }
  SW.jungfrauLabels = { make };
  SW.mapNames = {
    lz() {
      const w = SW.engine && SW.engine.world;
      return on && w && w.places && w.lz ? { x: w.lz.x, z: w.lz.z } : null;
    }
  };
})();
