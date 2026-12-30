/* The light of a Full day (docs/FULL-DAY.md): where the sun stands at the hour that the day's clock shows, and the colour of everything it lights.
   The sun rises behind launch, crosses the valley and sets over Sand Mountain; the sky, the haze, the ground, the trees and the clouds follow it.

   A world with a `morning` (the training hills) has this light too, with no Full day: each flight there stands at one hour of its own, between the
   world's two (newMorning). Only the light: the clock does not run, and wind, lift and fog stay what they are without a Full day.
   A world with a `sunrise` (also the training hills) starts every flight at one: its own colours, and its own place for the sun's disc.

   Midday, every other flight, has nothing to do with this file: the light is the world's own (setAtmosphere in world/engine-world.js).
   When a Full day ends, or another flight starts, restore() puts exactly that back.

   How it works. Every colour below is a share of the world's own midday light, so 1, 1, 1 is today's look, and a world whose colours are changed
   keeps its look through the day too. The curves reach 1 from 11:30 to 4 PM. Each picture, frame() reads the clock and
     1. turns the sun (E.SUN_DIR) and colours its light and the light of the sky,
     2. colours the air: the haze, the clouds' light, how dark their shadows are,
     3. colours the sky and moves the sun's disc on it (render/day-sky.js),
     4. moves the hills' shadows (render/hill-shade.js) and the morning's fog (render/valley-fog.js).
   Ultra and Max have a sky and an air of their own: render/ultra/core.js reads SW.dayLight.now for them, in light().

   Max's far country is a painted picture with the sun in it: render/ultra/country.js paints it anew as the sun moves on.

   To change the colours: the curves in BY_HOUR. To see them: tests/playtest/day-light.cjs draws a flight's view at every hour you give it.
   Uses: util/util.js, sim/day.js, world/engine-world.js, render/hill-shade.js, render/valley-fog.js, render/day-sky.js, render/cloud-puffs.js (it reads E.air),
     THREE (three.js r128, loaded from index.html).
   Used by: app/main-loop.js (frame), app/run-state.js (newMorning), ui/hud.js, render/ultra/core.js, country.js, sunlight.js, farshade.js. */
(function () {
  'use strict';
  const E = SW.engine,
    { clamp, lerp, smooth, linear, lin } = SW.util,
    RAD = Math.PI / 180;

  /* ---------- Numbers to tune ----------
     Lists of [hour, red, green, blue] or [hour, value], with straight lines between them; 13.5 = 1:30 PM. Red, green and blue are amounts of
     light, not screen colours: 0.5 looks about three quarters as bright as 1. */
  const BY_HOUR = {
    // Sunlight. Low sun shines through more air, which takes the blue out of it first, then the green. None before sunrise and after sunset
    sun: [[6.93, 0, 0, 0], [7, 0.2, 0.06, 0.02], [7.25, 0.42, 0.18, 0.07], [7.75, 0.7, 0.42, 0.2], [8.5, 0.88, 0.68, 0.44], [9.5, 0.96, 0.86, 0.7], [10.5, 0.99, 0.95, 0.88], [11.5, 1, 1, 1], [16, 1, 1, 1], [17, 1, 0.93, 0.8], [18, 1, 0.8, 0.54], [18.75, 0.95, 0.62, 0.32], [19.25, 0.78, 0.42, 0.16], [19.67, 0.5, 0.2, 0.06], [20, 0.24, 0.07, 0.02], [20.07, 0, 0, 0]], // prettier-ignore
    // Light of the open sky, which fills the shade, and the colour of the sky itself
    sky: [[6.67, 0.19, 0.21, 0.33], [7, 0.36, 0.36, 0.46], [7.5, 0.5, 0.48, 0.54], [8, 0.62, 0.61, 0.65], [9, 0.82, 0.81, 0.83], [10, 0.94, 0.94, 0.95], [11.5, 1, 1, 1], [16, 1, 1, 1], [17, 0.97, 0.96, 0.96], [18, 0.87, 0.83, 0.86], [19, 0.66, 0.61, 0.67], [19.5, 0.5, 0.47, 0.56], [20, 0.32, 0.32, 0.44], [20.33, 0.15, 0.17, 0.29]], // prettier-ignore
    // The warm light that lies along the horizon while the sun is low: its colour, and how much of it there is right under the sun, 0..1
    warm: [[6.67, 0.78, 0.25, 0.12], [7, 0.95, 0.42, 0.18], [7.5, 0.95, 0.52, 0.24], [8, 0.92, 0.6, 0.32], [9, 0.92, 0.78, 0.56], [10, 0.9, 0.87, 0.82], [16.5, 0.95, 0.85, 0.65], [18, 0.95, 0.66, 0.3], [19, 1, 0.58, 0.2], [19.67, 1, 0.45, 0.11], [20, 1, 0.33, 0.07], [20.33, 0.72, 0.18, 0.05]], // prettier-ignore
    band: [[6.67, 0.9], [7, 0.95], [8, 0.8], [9, 0.6], [10, 0.45], [11, 0.15], [11.5, 0], [16, 0], [17, 0.2], [18, 0.5], [19, 0.8], [19.5, 0.95], [20.33, 0.95]], // prettier-ignore
    // Twilight: the rose light high over the low sun and in the belt opposite it, and how much of it there is, 0..1
    rose: [[6.67, 0.42, 0.16, 0.3], [7, 0.8, 0.32, 0.4], [7.5, 0.85, 0.5, 0.52], [19, 0.9, 0.45, 0.42], [19.67, 0.82, 0.3, 0.36], [20, 0.66, 0.2, 0.34], [20.33, 0.32, 0.11, 0.26]], // prettier-ignore
    blush: [[6.67, 0.6], [7, 0.72], [7.4, 0.4], [8, 0], [18.5, 0], [19.25, 0.2], [19.75, 0.42], [20.1, 0.62], [20.33, 0.6]], // prettier-ignore
    // The thin ice cloud so high up that the sun still shines on it from below when it has set
    ice: [[17, 1, 0.97, 0.92], [18.5, 1, 0.82, 0.6], [19.25, 1, 0.68, 0.4], [19.75, 1, 0.5, 0.26], [20.05, 1, 0.34, 0.24], [20.33, 0.6, 0.15, 0.2]], // prettier-ignore
    // How thick the haze is, x midday's
    haze: [[7, 2], [8, 2.1], [9, 1.9], [10, 1.5], [11, 1.1], [11.5, 1], [18, 1], [20, 1.3]], // prettier-ignore
    // Your eyes open up in dim light: how bright the ground looks, x midday's
    eye: [[6.67, 3.1], [7, 2.5], [7.5, 2.05], [8, 1.75], [9, 1.3], [10.5, 1], [17, 1], [18, 1.2], [19, 1.65], [19.5, 2], [20, 2.5], [20.33, 3.2]] // prettier-ignore
  };
  const HAZE = { warm: 0.62, most: 0.75 }; // the warm band in the haze over the land: how bright, and how much of it at most
  /* Grass and woods stand up into a low sun and catch far more of it than a flat plate would. The game's ground is a flat plate, so its lamp is
     made stronger instead: up to x (1 + gain) at `full` degrees up or lower, not at all above `none`. That also sets the lit land apart from the hills' shadows. */
  const CATCH = { gain: 0.65, full: 12, none: 45 };
  const ROSE_FILL = { share: 0.65, bright: 0.65 }; // the twilight's rose in the light on the land: its share at the full, and how bright it is
  /* Clouds that have grown together over the whole sky (`grey` in sim/day-weather.js, 0..1): what is left of the sun's light and of the sky's
     (red, green, blue), how much more haze there is, and how much your eyes open up. */
  const OVERCAST = { sun: 0.14, sky: [0.86, 0.8, 0.72], haze: 1.5, eye: 1.15 };
  const LOWEST = 0.5 * RAD; // the light never comes from lower than this, or shadows would have no end. (The disc does go down behind the hills)
  /* Under a low sun one dot of the shadow picture covers a long stretch of ground, and flat ground would throw stripes of shadow on itself. So there
     the shadows give way more: E.SHADOW_BIAS x this times how far the sun leans over, at most x `most`. */
  const BIAS = { lean: 1.7, most: 6 };
  const SHADOW_FADE = [0.1, 0.5]; // sine of the sun's height (6 and 30 degrees): the clouds' shadows are gone, and are all there

  const colour = rows => [1, 2, 3].map(i => linear(rows.map(row => [row[0], row[i]]))),
    curve = {
      sun: colour(BY_HOUR.sun),
      sky: colour(BY_HOUR.sky),
      warm: colour(BY_HOUR.warm),
      rose: colour(BY_HOUR.rose),
      ice: colour(BY_HOUR.ice),
      band: linear(BY_HOUR.band),
      blush: linear(BY_HOUR.blush),
      haze: linear(BY_HOUR.haze),
      eye: linear(BY_HOUR.eye)
    };
  const paint = (out, [r, g, b], hour) => out.setRGB(r(hour), g(hour), b(hour));

  /* The light now, for whoever colours something with it (all shares of midday's; `now` below is this while it is in use):
       sun, sky, warm, rose, ice: THREE.Color; band, blush, haze, eye
       fill    THREE.Color: what the sky lights the land with: its own light, and the rose of twilight (ROSE_FILL)
       flat    sunlight on level ground: less, the lower the sun
       catch   the lamp's extra strength for ground that stands up into the sun (CATCH), 1 or more
       ground  THREE.Color: all light on level ground, for things that are drawn without light of their own (grass)
       shade   THREE.Color: the same where a hill hides the sun */
  const light = {
    hour: 0,
    sun: new THREE.Color(),
    sky: new THREE.Color(),
    fill: new THREE.Color(),
    warm: new THREE.Color(),
    rose: new THREE.Color(),
    ice: new THREE.Color(),
    band: 0,
    blush: 0,
    haze: 1,
    eye: 1,
    flat: 1,
    catch: 1,
    ground: new THREE.Color(),
    shade: new THREE.Color()
  };

  /* ---------- The sun ---------- */
  /* Toward the sun at an hour, in the game's own axes: -z is straight out from launch (the world's compass bearing there), x to the right of it. A
     world that lies otherwise says the compass bearing of -z itself (bearing).
     lowest: how low it may stand (rad). */
  function sunDirection(hour, out, lowest = LOWEST, disc = false) {
    const real = SW.day.sunAt(hour),
      dawn = E.world.sunrise, // (a sunrise world lifts the light clear of its trees, and puts the disc where the picked hill's pilot looks)
      [az, el] = !dawn ? [real.az, real.el] : disc ? dawn.disc[SW.hill()] : [real.az, real.el + dawn.lift],
      up = Math.max(lowest, el * RAD),
      turned = (az - (E.world.bearing ?? E.world.wind.compass)) * RAD; // clockwise from straight out
    return out.set(Math.cos(up) * Math.sin(turned), Math.sin(up), -Math.cos(up) * Math.cos(turned));
  }
  const rosy = new THREE.Color();
  function workOut(hour) {
    const w = E.world,
      L = light;
    L.hour = hour;
    paint(L.sun, curve.sun, hour);
    paint(L.sky, curve.sky, hour);
    paint(L.warm, curve.warm, hour);
    paint(L.rose, curve.rose, hour);
    paint(L.ice, curve.ice, hour);
    L.band = curve.band(hour);
    L.blush = curve.blush(hour);
    L.haze = curve.haze(hour);
    L.eye = curve.eye(hour);
    if (w.sunrise)
      for (const [k, v] of Object.entries(w.sunrise.light))
        // (a sunrise world has its own colours, in place of the hour's)
        if (Array.isArray(v)) L[k].setRGB(...v);
        else L[k] = v;
    const { grey } = SW.day.now;
    if (grey) {
      L.sun.multiplyScalar(lerp(1, OVERCAST.sun, grey));
      ['r', 'g', 'b'].forEach((c, i) => (L.sky[c] *= lerp(1, OVERCAST.sky[i], grey)));
      L.band *= 1 - grey;
      L.haze *= lerp(1, OVERCAST.haze, grey);
      L.eye *= lerp(1, OVERCAST.eye, grey);
    }
    L.fill.copy(L.sky).lerp(rosy.copy(L.rose).multiplyScalar(ROSE_FILL.bright), ROSE_FILL.share * L.blush);
    L.flat = clamp(E.SUN_DIR.y / E.PAINT_SUN.y, 0, 1);
    L.catch = 1 + CATCH.gain * smooth(CATCH.none, CATCH.full, Math.asin(E.SUN_DIR.y) / RAD);
    // level ground gets the sun's light at a slant and the sky's from all round
    const sunShare = (w.sunInt * E.PAINT_SUN.y) / (w.sunInt * E.PAINT_SUN.y + w.hemi[2]);
    for (const c of ['r', 'g', 'b']) L.ground[c] = lerp(L.fill[c], L.sun[c] * L.flat * L.catch, sunShare);
    L.shade.copy(L.fill).multiplyScalar((1 - sunShare) * SW.hillShade.SKY);
  }

  /* ---------- The lamps, the air and the clouds ---------- */
  const seen = new THREE.Vector3(),
    warmHaze = new THREE.Color(),
    dull = new THREE.Color(),
    WHITE = new THREE.Color(1, 1, 1);
  // The share of the warm band at a place on the sky. toward: 0 opposite the sun .. 1 under it; up: the sine of the height over the horizon.
  const bandAt = (toward, up) => light.band * lerp(SW.daySky.BAND.away, 1, toward ** 3) * Math.exp(-up / SW.daySky.BAND.high);
  function lamps() {
    const w = E.world,
      L = light;
    E.sun.color.copy(lin(w.sunColor)).multiply(L.sun).multiplyScalar(L.catch);
    E.hemi.color.copy(lin(w.hemi[0])).multiply(L.fill);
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
    air.shadows = smooth(...SHADOW_FADE, E.SUN_DIR.y) * (1 - SW.day.now.grey);
    air.low = (L.ground.r + L.ground.g + L.ground.b) / 3;
    // Clouds stand high in the sun, so they keep a good part of its light when the ground has little of it left; their shady side has the sky's
    air.cloudLit.copy(L.sun).lerp(L.sky, 0.35);
    air.cloudShade.copy(L.sky).lerp(L.warm, 0.25 * L.band);
    const { grey } = SW.day.now;
    if (grey) for (const c of [air.cloudLit, air.cloudShade]) c.lerp(dull.setRGB(0.86, 0.95, 1.06).multiplyScalar(c.g), grey); // (over-developed clouds are gray)
    E.scene.background.copy(air.haze);
    if (!SW.cloudDetail) E.scene.fog.color.copy(air.haze); // (cloud-detail.js sets the scene's haze from E.air every frame)
  }

  const discAt = new THREE.Vector3(), // toward the sun's disc
    hue = new THREE.Color(); // of the light round the sun: white at midday, deep orange when it sets

  /* ---------- Each frame, and back to midday ---------- */
  // The hour that the light is at: a Full day's clock, or a morning world's own hour. null: midday's light, nothing for this file to do
  const hourNow = () => (!E.world || !E.world.skyGrad ? null : SW.day.on ? SW.day.hour : E.world.morning ? X.morning : null);
  let litFor = ''; // the world and graphics level that the lamps were last set for: with the hour standing still, a change of these must set them again
  function frame() {
    const hour = hourNow();
    if (hour === null) return restore();
    const ultra = !!(SW.ultra && SW.ultra.on),
      lit = `${E.world.key} ${SW.gfx.quality} ${SW.day.now.grey.toFixed(3)}`,
      moved = X.now === null || hour !== light.hour || lit !== litFor;
    X.now = light;
    litFor = lit;
    if (moved) {
      const S = sunDirection(hour, E.SUN_DIR);
      E.sun.shadow.bias = E.SHADOW_BIAS * clamp((BIAS.lean * Math.hypot(S.x, S.z)) / S.y, 1, BIAS.most);
      sunDirection(hour, discAt, -Math.PI / 2, true);
      workOut(hour);
      if (!ultra) lamps();
      // the hue of the light round the sun: its brightest colour full on, and some way to white. Under the horizon it keeps the last one it had
      paint(hue, curve.sun, clamp(hour, SW.day.SUNRISE, SW.day.SUNSET));
      hue.multiplyScalar(1 / Math.max(hue.r, hue.g, hue.b));
      hue.lerp(WHITE, 0.25 + 0.5 * light.flat);
    }
    SW.hillShade.frame(light.hour, E.SUN_DIR);
    SW.valleyFog.frame(light.hour, E.SUN_DIR, light);
    SW.daySky.frame(light, hue, discAt, !ultra);
    if (ultra) SW.ultra.light();
    airNow();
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
    SW.hillShade.off();
    SW.valleyFog.off();
    SW.daySky.off();
    if (tufts) tufts.color.setRGB(1, 1, 1);
    if (!E.world) return;
    E.setAtmosphere(E.world);
    if (SW.ultra) SW.ultra.light();
  }
  const X = (SW.dayLight = {
    now: null, // `light` while a Full day is on or in a morning world, else null
    morning: 9, // the hour of this flight in a morning world
    // A new flight in a world with a morning: any hour between its two, or a lesson's own
    newMorning() {
      if (E.world.sunrise)
        X.morning = lerp(...E.world.sunrise.hours, Math.random()); // (a sunrise every time: the lesson's hour does not change the light)
      else if (E.world.morning) X.morning = SW.lessons.hour() ?? lerp(...E.world.morning, Math.random()) - SW.career.lessonEarlier();
    },
    frame,
    sunDirection,
    disc: discAt, // toward the sun's disc now: unlike E.SUN_DIR it can be below the horizon (render/ultra/core.js draws its own there)
    BY_HOUR
  });
})();
