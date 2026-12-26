/* The light of a Full day (docs/FULL-DAY.md): where the sun stands at the hour that the day's clock shows, and the colour of everything it lights.
   The sun rises behind launch, crosses the valley and sets over Sand Mountain; the sky, the haze, the ground, the trees and the clouds follow it.

   Midday, every flight but the Full day, has nothing to do with this file: the light is the world's own (setAtmosphere in world/engine-world.js).
   When a Full day ends, or another flight starts, restore() puts exactly that back.

   How it works. Every colour below is a share of the world's own midday light, so 1, 1, 1 is today's look, and a world whose colours are changed
   keeps its look through the day too. The curves reach 1 from 11:30 to 4 PM. Each picture, frame() reads the clock and
     1. turns the sun (E.SUN_DIR) and colours its light and the light of the sky,
     2. colours the air: the haze, the clouds' light, how dark their shadows are,
     3. paints the sky's dome again, once a minute of the day (REPAINT): every 2 seconds while you wait, now and then in flight,
     4. moves the sun's disc on the plain sky,
     5. moves the hills' shadows (render/hill-shade.js) and the morning's fog (render/valley-fog.js).
   Ultra and Max have a sky and an air of their own: render/ultra/core.js reads SW.dayLight.now for them, in light().

   Max's far country is a painted picture with the sun in it: render/ultra/country.js paints it anew as the sun moves on.

   To change the colours: the curves in BY_HOUR. To see them: tests/playtest/day-light.cjs draws a flight's view at every hour you give it.
   Uses: util/util.js, sim/day.js, world/engine-world.js, render/hill-shade.js, render/valley-fog.js, render/cloud-puffs.js (it reads E.air),
     THREE (three.js r128, loaded from index.html).
   Used by: app/main-loop.js (frame), ui/hud.js, render/ultra/core.js, sunlight.js, farshade.js. */
(function () {
  'use strict';
  const E = SW.engine,
    { clamp, lerp, smooth, linear, lin } = SW.util,
    RAD = Math.PI / 180;

  /* ---------- Numbers to tune ----------
     Lists of [hour, red, green, blue] or [hour, value], with straight lines between them; 13.5 = 1:30 PM. Red, green and blue are amounts of
     light, not screen colours: 0.5 looks about three quarters as bright as 1. */
  const BY_HOUR = {
    // Sunlight. Low sun shines through more air, which takes the blue out of it first, then the green
    sun: [[7, 0.2, 0.06, 0.02], [7.25, 0.42, 0.18, 0.07], [7.75, 0.7, 0.42, 0.2], [8.5, 0.88, 0.68, 0.44], [9.5, 0.96, 0.86, 0.7], [10.5, 0.99, 0.95, 0.88], [11.5, 1, 1, 1], [16, 1, 1, 1], [17, 1, 0.93, 0.8], [18, 1, 0.8, 0.54], [18.75, 0.95, 0.62, 0.32], [19.25, 0.78, 0.42, 0.16], [19.67, 0.5, 0.2, 0.06], [20, 0.24, 0.07, 0.02]], // prettier-ignore
    // Light of the open sky, which fills the shade, and the colour of the sky itself
    sky: [[7, 0.4, 0.38, 0.45], [7.5, 0.5, 0.48, 0.54], [8, 0.62, 0.61, 0.65], [9, 0.82, 0.81, 0.83], [10, 0.94, 0.94, 0.95], [11.5, 1, 1, 1], [16, 1, 1, 1], [17, 0.97, 0.96, 0.96], [18, 0.87, 0.83, 0.86], [19, 0.66, 0.59, 0.66], [19.5, 0.52, 0.46, 0.55], [20, 0.38, 0.34, 0.45]], // prettier-ignore
    // The warm light that lies along the horizon while the sun is low: its colour, and how much of it there is right under the sun, 0..1
    warm: [[7, 0.86, 0.34, 0.24], [8, 0.9, 0.55, 0.28], [9, 0.92, 0.78, 0.56], [10, 0.9, 0.87, 0.82], [16.5, 0.95, 0.85, 0.65], [18, 0.95, 0.66, 0.3], [19, 0.95, 0.46, 0.15], [20, 0.88, 0.24, 0.09]], // prettier-ignore
    band: [[7, 0.85], [8, 0.8], [9, 0.6], [10, 0.45], [11, 0.15], [11.5, 0], [16, 0], [17, 0.2], [18, 0.5], [19, 0.8], [19.5, 0.95], [20, 0.95]], // prettier-ignore
    // How thick the haze is, x midday's
    haze: [[7, 2], [8, 2.1], [9, 1.9], [10, 1.5], [11, 1.1], [11.5, 1], [18, 1], [20, 1.3]], // prettier-ignore
    // Your eyes open up in dim light: how bright the ground looks, x midday's
    eye: [[7, 2.4], [7.5, 2.05], [8, 1.75], [9, 1.3], [10.5, 1], [17, 1], [18, 1.2], [19, 1.65], [19.5, 2], [20, 2.4]] // prettier-ignore
  };
  const BAND = {
    away: 0.3, // share of the warm band opposite the sun
    high: 0.2 // how far up it reaches (sine of the angle: 0.2 is 11 degrees)
  };
  const HAZE = { warm: 0.62, most: 0.75 }; // the warm band in the haze over the land: how bright, and how much of it at most
  /* Grass and woods stand up into a low sun and catch far more of it than a flat plate would. The game's ground is a flat plate, so its lamp is
     made stronger instead: up to x (1 + gain) at `full` degrees up or lower, not at all above `none`. That also sets the lit land apart from the hills' shadows. */
  const CATCH = { gain: 0.65, full: 12, none: 45 };
  const LOWEST = 0.5 * RAD; // the light never comes from lower than this, or shadows would have no end. (The disc does go down behind the hills)
  /* Under a low sun one dot of the shadow picture covers a long stretch of ground, and flat ground would throw stripes of shadow on itself. So there
     the shadows give way more: E.SHADOW_BIAS x this times how far the sun leans over, at most x `most`. */
  const BIAS = { lean: 1.7, most: 6 };
  const REPAINT = 1 / 60; // hours of the day between two paintings of the sky
  const SHADOW_FADE = [0.1, 0.5]; // sine of the sun's height (6 and 30 degrees): the clouds' shadows are gone, and are all there
  const DISC = {
    far: 39000, // m from the camera: behind the farthest hills, so that they hide it, and just before the end of what is drawn (40 km)
    across: 24, // degrees: the whole picture, glow and all
    sun: 2, // degrees: the disc in it. The real one is 0.5: too few pixels on a phone to be seen as a sun
    glow: 0.6 // how strong the glow is next to the disc, 0..1
  };

  const colour = rows => [1, 2, 3].map(i => linear(rows.map(row => [row[0], row[i]]))),
    curve = {
      sun: colour(BY_HOUR.sun),
      sky: colour(BY_HOUR.sky),
      warm: colour(BY_HOUR.warm),
      band: linear(BY_HOUR.band),
      haze: linear(BY_HOUR.haze),
      eye: linear(BY_HOUR.eye)
    };
  const paint = (out, [r, g, b], hour) => out.setRGB(r(hour), g(hour), b(hour));

  /* The light now, for whoever colours something with it (all shares of midday's; `now` below is this while a Full day is on):
       sun, sky, warm: THREE.Color; band, haze, eye
       flat    sunlight on level ground: less, the lower the sun
       catch   the lamp's extra strength for ground that stands up into the sun (CATCH), 1 or more
       ground  THREE.Color: all light on level ground, for things that are drawn without light of their own (grass)
       shade   THREE.Color: the same where a hill hides the sun */
  const light = {
    hour: 0,
    sun: new THREE.Color(),
    sky: new THREE.Color(),
    warm: new THREE.Color(),
    band: 0,
    haze: 1,
    eye: 1,
    flat: 1,
    catch: 1,
    ground: new THREE.Color(),
    shade: new THREE.Color()
  };

  /* ---------- The sun ---------- */
  /* Toward the sun at an hour, in the game's own axes: -z is straight out from launch (the world's compass bearing there), x to the right of it.
     lowest: how low it may stand (rad). */
  function sunDirection(hour, out, lowest = LOWEST) {
    const { az, el } = SW.day.sunAt(hour),
      up = Math.max(lowest, el * RAD),
      turned = (az - E.world.wind.compass) * RAD; // clockwise from straight out
    return out.set(Math.cos(up) * Math.sin(turned), Math.sin(up), -Math.cos(up) * Math.cos(turned));
  }
  function workOut(hour) {
    const w = E.world,
      L = light;
    L.hour = hour;
    paint(L.sun, curve.sun, hour);
    paint(L.sky, curve.sky, hour);
    paint(L.warm, curve.warm, hour);
    L.band = curve.band(hour);
    L.haze = curve.haze(hour);
    L.eye = curve.eye(hour);
    L.flat = clamp(E.SUN_DIR.y / E.PAINT_SUN.y, 0, 1);
    L.catch = 1 + CATCH.gain * smooth(CATCH.none, CATCH.full, Math.asin(E.SUN_DIR.y) / RAD);
    // level ground gets the sun's light at a slant and the sky's from all round
    const sunShare = (w.sunInt * E.PAINT_SUN.y) / (w.sunInt * E.PAINT_SUN.y + w.hemi[2]);
    for (const c of ['r', 'g', 'b']) L.ground[c] = lerp(L.sky[c], L.sun[c] * L.flat * L.catch, sunShare);
    L.shade.copy(L.sky).multiplyScalar((1 - sunShare) * SW.hillShade.SKY);
  }

  /* ---------- The lamps, the air and the clouds ---------- */
  const seen = new THREE.Vector3(),
    warmHaze = new THREE.Color(),
    WHITE = new THREE.Color(1, 1, 1);
  // The share of the warm band at a place on the sky. toward: 0 opposite the sun .. 1 under it; up: the sine of the height over the horizon.
  const bandAt = (toward, up) => light.band * lerp(BAND.away, 1, toward * toward) * Math.exp(-up / BAND.high);
  function lamps() {
    const w = E.world,
      L = light;
    E.sun.color.copy(lin(w.sunColor)).multiply(L.sun).multiplyScalar(L.catch);
    E.hemi.color.copy(lin(w.hemi[0])).multiply(L.sky);
    E.hemi.groundColor.copy(lin(w.hemi[1])).multiply(L.ground); // (what the ground sends back up)
    E.renderer.toneMappingExposure = w.exposure * L.eye;
  }
  function airNow() {
    const w = E.world,
      L = light,
      air = E.air;
    /* The far hills fade into the colour of the air, warm toward the sun and grey-blue away from it. The haze has one colour for the whole
       picture, so it is the one in the middle of the view, and changes as you look round. */
    E.camera.getWorldDirection(seen);
    const flat = Math.hypot(seen.x, seen.z) * Math.hypot(E.SUN_DIR.x, E.SUN_DIR.z) || 1,
      toward = (1 + (seen.x * E.SUN_DIR.x + seen.z * E.SUN_DIR.z) / flat) / 2;
    air.haze
      .copy(lin(w.haze))
      .multiply(L.sky)
      .lerp(warmHaze.copy(L.warm).convertLinearToSRGB().multiplyScalar(HAZE.warm), HAZE.most * bandAt(toward, 0));
    air.fog = w.fog * L.haze;
    air.shadows = smooth(...SHADOW_FADE, E.SUN_DIR.y);
    air.low = (L.ground.r + L.ground.g + L.ground.b) / 3;
    // Clouds stand high in the sun, so they keep a good part of its light when the ground has little of it left; their shady side has the sky's
    air.cloudLit.copy(L.sun).lerp(L.sky, 0.35);
    air.cloudShade.copy(L.sky).lerp(L.warm, 0.25 * L.band);
    E.scene.background.copy(air.haze);
    if (!SW.cloudDetail) E.scene.fog.color.copy(air.haze); // (cloud-detail.js sets the scene's haze from E.air every frame)
  }

  /* ---------- The plain sky (phones, Low and High) ---------- */
  let paintedAt = -1; // the hour the dome shows
  const dome = { top: new THREE.Color(), mid: new THREE.Color(), hor: new THREE.Color(), sun: new THREE.Color() };
  function paintDome() {
    paintedAt = light.hour;
    for (const part of ['top', 'mid', 'hor']) dome[part].copy(lin(E.world.skyGrad[part])).multiply(light.sky);
    dome.sun.copy(lin(0xfff6e0)).multiply(hue);
    E.paintSky(dome, { color: light.warm, share: bandAt });
  }
  /* The sun itself: a bright disc and a soft glow round it, on two squares that always face you. Made when the first Full day begins, so that no
     other flight pays for them. Hills hide them, clouds are drawn over them. */
  const discAt = new THREE.Vector3(); // toward the disc
  const hue = new THREE.Color(); // of the light round the sun: white at midday, deep orange when it sets
  let disc = null,
    glow = null;
  function square(name, across, order, draw) {
    const px = 128,
      s = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: E.canvasTex(px, px, g => draw(g, px / 2)),
          transparent: true,
          depthWrite: false,
          fog: false,
          toneMapped: false
        })
      );
    s.scale.setScalar(2 * DISC.far * Math.tan((across / 2) * RAD));
    s.renderOrder = order; // after the dome (-1), before the clouds (-0.5) and all else that is see-through
    s.name = name;
    E.scene.add(s);
    return s;
  }
  function makeSun() {
    // steps: [share of the way out, opacity]
    const round = (g, half, steps) => {
      const fade = g.createRadialGradient(half, half, 0, half, half, half);
      for (const [at, k] of steps) fade.addColorStop(at, `rgba(255,255,255,${k.toFixed(4)})`);
      g.fillStyle = fade;
      g.fillRect(0, 0, 2 * half, 2 * half);
    };
    glow = square(
      'the glow of the sun',
      DISC.across,
      -0.9,
      (g, half) =>
      round(g, half, Array.from({ length: 11 }, (_, i) => [i / 10, DISC.glow * (1 - i / 10) ** 3])) // prettier-ignore
    );
    disc = square('the sun', DISC.sun * 1.25, -0.8, (g, half) => round(g, half, [[0, 1], [0.7, 1], [0.95, 0], [1, 0]])); // prettier-ignore
  }

  /* ---------- Each frame, and back to midday ---------- */
  function frame() {
    if (!SW.day.on || !E.world || !E.world.skyGrad) {
      restore();
      if (E.world) SW.valleyFog.atMidday(); // (what is left of it on a competition day)
      return;
    }
    const ultra = !!(SW.ultra && SW.ultra.on),
      moved = X.now === null || SW.day.hour !== light.hour;
    X.now = light;
    if (moved) {
      const S = sunDirection(SW.day.hour, E.SUN_DIR);
      E.sun.shadow.bias = E.SHADOW_BIAS * clamp((BIAS.lean * Math.hypot(S.x, S.z)) / S.y, 1, BIAS.most);
      sunDirection(SW.day.hour, discAt, -Math.PI / 2);
      workOut(SW.day.hour);
      if (!ultra) lamps();
      // the hue of the light round the sun: its brightest colour full on, and some way to white
      const most = Math.max(light.sun.r, light.sun.g, light.sun.b);
      hue.copy(light.sun).multiplyScalar(1 / most);
      hue.lerp(WHITE, 0.25 + 0.5 * light.flat);
    }
    SW.hillShade.frame(light.hour, E.SUN_DIR);
    SW.valleyFog.frame(light.hour, E.SUN_DIR, light);
    if (ultra) SW.ultra.light();
    airNow();
    if (!disc) makeSun();
    disc.visible = glow.visible = !ultra;
    if (ultra)
      paintedAt = -1; // (its own sky is showing; the dome is painted when it is needed again)
    else if (paintedAt < 0 || Math.abs(light.hour - paintedAt) >= REPAINT) paintDome();
    glow.material.color.copy(hue);
    disc.material.color.copy(hue).lerp(WHITE, 0.55 + 0.4 * light.sun.g); // (far brighter than a screen can show: pale even when its light is orange)
    disc.position.copy(E.camera.position).addScaledVector(discAt, DISC.far);
    glow.position.copy(disc.position);
    lightGrass();
  }
  /* The tufts of grass on High (src/world/grass.js) are not lit: they are as bright as the ground they stand on, in the sun or in a hill's shadow.
     Their file is shared with the Arcade, which has no day, so they are found and coloured from here. */
  let tufts = null, // their material, once found
    lookedIn = null; // the world it was looked for in
  function lightGrass() {
    if (SW.gfx.quality !== 'high') return;
    if (!tufts && lookedIn !== E.world)
      E.scene.traverse(o => {
        if (o.isInstancedMesh && o.material.isMeshBasicMaterial && o.material.alphaTest === 0.5) tufts = o.material;
      });
    lookedIn = E.world;
    if (!tufts) return;
    const { x, z } = E.camera.position;
    tufts.color.copy(light.shade).lerp(light.ground, SW.hillShade.at(x, E.groundAt(x, z), z));
  }
  function restore() {
    if (!X.now) return;
    X.now = null;
    paintedAt = -1;
    SW.hillShade.off();
    SW.valleyFog.off();
    if (disc) disc.visible = glow.visible = false;
    if (tufts) tufts.color.setRGB(1, 1, 1);
    if (!E.world) return;
    E.setAtmosphere(E.world);
    if (SW.ultra) SW.ultra.light();
  }
  const X = (SW.dayLight = {
    now: null, // `light` while a Full day is on, else null
    frame,
    sunDirection,
    disc: discAt, // toward the sun's disc now: unlike E.SUN_DIR it can be below the horizon (render/ultra/core.js draws its own there)
    BY_HOUR
  });
})();
