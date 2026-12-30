/* The separate graphics settings: what a player can pick one by one, what each graphics level has, and what this player picked by hand.
   The page that shows them is src/ui/graphics-settings.js (SETTINGS > GRAPHICS SETTINGS, and GRAPHICS in the pause menu; the levels are on it too).

   Two kinds:
     of the level    resolution, shadows, tree distance and the effects. The graphics level (Max, Ultra, High, Low, the phone graphics) fills them
                     in. One picked by hand stays as it is, the others go on following the level. Picking a level puts them all back to that level
                     (reset). While one is picked by hand the game does not step the level down by itself (autoQuality, ui/menus.js).
     of the player   frame rate, brightness and field of view. They are the same on every level, and no level changes them.

   How they reach the picture: whoever draws something asks SW.gfxOptions.get('shadows') and the like. Most ask every frame. The resolution, the
   shadow picture's size and the page's own parts (apply, below) are set by SW.gfx.setQuality (render/gfx.js), which set() and reset() call.
   Only anti-aliasing below Ultra needs a new start of the page, because the browser fixes it when it makes the 3D picture (needsReload).

   To add a setting: an entry in OPTIONS, and get('its name') where it counts. The page draws itself from OPTIONS.
   Saved under groundhorny.gfxOwn as { name: value }, only what was picked by hand.
   Uses: util/util.js (SW.PHONE), render/gfx.js (level, setQuality). It loads before world/engine-world.js, which reads the anti-aliasing.
   Used by: ui/graphics-settings.js, ui/menus.js, app/main-loop.js, render/gfx.js, camera.js, ground-shadow.js, modes/spectate.js,
     world/engine-world.js, canopy.js, and render/ultra/ (post.js, lens.js, clouds.js, forest.js, farshade.js). The Arcade does not load it.
*/
(function () {
  'use strict';
  const KEY = 'groundhorny.gfxOwn',
    TREE_REACH = { near: 0.5, normal: 1, far: 1.6 }, // times the distance to which trees are drawn, and drawn in detail
    onPhone = window.SW_AUTO_PROFILE === 'phone'; // (the device, whatever graphics it runs)
  const isUltra = level => level === 'ultra' || level === 'max';

  /* Each setting:
       name      its words on the page
       player    true: of the player (above), else of the level
       choices   [value, words, true if too much for a phone]; or from, to, step: a number moved with - and +; or neither: on and off
       level     f(level) -> what this level has: 'max', 'ultra', 'high' or 'low' (the phone graphics are 'low')
       at        f(level) -> is there anything to set on this level (left out: always) */
  const OPTIONS = {
    /* Pixels drawn, against those the screen has. auto: what the level draws (render/gfx.js autoRatio), and Ultra and Max go lower by
       themselves when the graphics card is late (render/ultra/post.js). A number holds it there. */
    resolution: {
      name: 'RESOLUTION',
      choices: [
        ['auto', 'Auto'],
        [0.5, '50%'],
        [0.75, '75%'],
        [1, '100%'],
        [1.5, '150%', true]
      ],
      level: () => 'auto'
    },
    // The size of the shadow picture (render/gfx.js SHADOW_PX). off: nothing throws a shadow but the soft one under the glider.
    shadows: {
      name: 'SHADOWS',
      choices: [
        ['off', 'Off'],
        ['low', 'Low'],
        ['medium', 'Medium'],
        ['high', 'High', true]
      ],
      level: l => (isUltra(l) ? 'high' : l === 'high' ? 'medium' : 'low')
    },
    trees: {
      name: 'TREE DISTANCE',
      choices: [
        ['near', 'Near'],
        ['normal', 'Normal'],
        ['far', 'Far']
      ],
      level: () => 'normal'
    },
    fps: {
      name: 'FRAME RATE',
      player: true,
      choices: [
        [0, 'No limit'],
        [30, '30'],
        [60, '60'],
        [120, '120']
      ],
      level: () => 0
    },
    brightness: { name: 'BRIGHTNESS', player: true, from: 60, to: 140, step: 10, level: () => 100 }, // %
    fov: { name: 'FIELD OF VIEW', player: true, from: -20, to: 20, step: 5, level: () => 0 }, // degrees more than the game's own
    ao: { name: 'Ambient occlusion', at: isUltra, level: () => true },
    glow: { name: 'Glow', at: l => isUltra(l) || (l === 'high' && !!window.SW_GFX_FX), level: () => true },
    beams: { name: 'Sunbeams', at: isUltra, level: () => true },
    aa: { name: 'Anti-aliasing', at: l => l !== 'max', level: () => true }, // (Max builds every picture up from the ones before: no off there)
    film: { name: 'Dark corners', level: () => true } // and the film grain on Ultra and Max
  };
  const level = () => (SW.gfx && SW.gfx.level ? SW.gfx.level() : 'low');
  // What this device can pick for a setting: its values, in the page's order.
  function choices(key) {
    const o = OPTIONS[key];
    if (o.choices) return o.choices.filter(c => !(c[2] && onPhone));
    if (o.step) return Array.from({ length: (o.to - o.from) / o.step + 1 }, (_, i) => [o.from + i * o.step]);
    return [[true], [false]];
  }
  const allowed = (key, value) => choices(key).some(c => c[0] === value);

  /* ---------- What was picked by hand ---------- */
  let own = {}; // { name: value }
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) || {};
    for (const key in OPTIONS) if (key in saved && allowed(key, saved[key])) own[key] = saved[key];
  } catch (e) {
    /* nothing saved, or storage blocked */
  }
  function changed() {
    try {
      localStorage.setItem(KEY, JSON.stringify(own));
    } catch (e) {
      /* storage blocked: the picks last until the page closes */
    }
    if (SW.gfx) SW.gfx.setQuality(SW.gfx.picked);
  }
  const offered = key => !OPTIONS[key].at || OPTIONS[key].at(level());
  const ofLevel = key => OPTIONS[key].level(level());
  const X = (SW.gfxOptions = {
    OPTIONS,
    choices,
    offered, // is there anything to set on the level in use
    ofLevel, // what the level in use has for it
    get: key => (key in own && offered(key) ? own[key] : ofLevel(key)),
    // The level's own value is no pick of yours: choosing it lets the setting follow the level again.
    set(key, value) {
      if (!allowed(key, value)) return;
      if (value === ofLevel(key)) delete own[key];
      else own[key] = value;
      changed();
    },
    // The level's settings that were picked by hand, by name.
    byHand: () => Object.keys(OPTIONS).filter(key => key in own && !OPTIONS[key].player && offered(key)),
    // All of the level's settings back to the level. The player's own three stay.
    reset() {
      for (const key in own) if (!OPTIONS[key].player) delete own[key];
      changed();
    },
    treeReach: () => TREE_REACH[X.get('trees')],
    // For the browser's own anti-aliasing, asked before there is a level (world/engine-world.js startRenderer).
    canvasAA: () => own.aa !== false,
    // True where the pick waits for a new start of the page: the 3D picture was made the other way, and this level leaves the edges to it.
    needsReload() {
      const made = SW.engine && SW.engine.canvasAA;
      return made !== undefined && level() !== 'max' && level() !== 'ultra' && made !== X.canvasAA();
    },
    /* What the page itself does for them. Called at the end of SW.gfx.setQuality.
       Brightness: Ultra and Max expose the film for longer, so bright clouds stay clouds (render/ultra/post.js asks light()). The other levels
       have no such step, and there the browser brightens the finished picture. */
    apply() {
      const canvas = document.getElementById('c'),
        corners = document.getElementById('vignette'),
        light = X.get('brightness') / 100;
      canvas.style.filter = light === 1 || (SW.ultra && SW.ultra.on) ? '' : `brightness(${light})`;
      corners.hidden = !X.get('film');
    },
    light: () => Math.pow(X.get('brightness') / 100, 2.2) // times the exposure: 2.2 turns brightness on the screen into light
  });
})();
