/* The flight in to Switzerland, the first morning of every trip in career mode (docs/ALPS-TRIP.md): the camera comes over Grindelwald, passes the
   north face of the Eiger, the Mönch and the Jungfrau with their names, crosses Interlaken between its lakes and comes down behind the ramp on
   the Niederhorn. Nobody flies: state is 'show', and the frame loop calls frame() (app/main-loop.js).
     SW.alpsArrival.open(then)   play it on the map that is loaded; then: what comes after it, also when it is skipped
   To change it: the way in PATH (place, what it looks at, and when it is there), the words in NAMES.
   Uses: world/engine-world.js (E), render/camera.js (camera, easeFov), render/day-light.js, render/gfx.js, app/run-state.js (state, resetRun),
     app/still-menu.js, audio/music.js, sim/day.js. Used by: ui/career-ui.js, app/main-loop.js, input/devices.js. Its looks: styles.css "The flight in". */
'use strict';
SW.alpsArrival = (() => {
  const HOUR = 10.5,
    END = 28, // s
    FADE = 0.7; // s of black at both ends
  // s, where the camera is and what it looks at, m (x east, y above sea level, z south)
  const PATH = [
    [0, [9500, 3300, -5200], [3427, 3300, 1373]],
    [5, [4600, 3250, -2100], [3427, 3350, 1373]],
    [10, [200, 3500, -300], [2400, 3750, 3700]],
    [14.5, [-3400, 3300, 900], [194, 3500, 5931]],
    [18.5, [-6500, 2900, -5000], [-8300, 900, -11500]],
    [23.5, [-10600, 2500, -10900], [-14400, 1950, -12900]]
  ];
  const NAMES = [
    [1.2, 5.6, 'EIGER', '3,967 m · 13,015 ft'],
    [6.6, 10.2, 'MÖNCH', '4,110 m · 13,484 ft'],
    [11.2, 15, 'JUNGFRAU', '4,158 m · 13,642 ft'],
    [17.6, 22, 'INTERLAKEN', 'Between Lake Thun and Lake Brienz'],
    [23.4, END, 'NIEDERHORN', '1,963 m · 6,440 ft']
  ];
  const page = document.createElement('div');
  page.id = 'arrival';
  page.hidden = true;
  page.innerHTML =
    '<div id="arrivalBars"></div><p id="arrivalName" aria-live="polite"><b></b><span></span></p><button class="btn ghost" id="btnArrivalSkip">SKIP</button><div id="arrivalDark"></div>';
  document.body.append(page);
  const part = id => page.querySelector(`#${id}`),
    eye = new V3(),
    to = new V3();
  let now = 0,
    then = null,
    way = null; // [{ t, eye, to }]

  // The last stop: behind you at the launch, looking the way you will fly
  function stops() {
    const { start } = E.world,
      n = Math.hypot(start.dx, start.dz),
      fx = start.dx / n,
      fz = start.dz / n,
      x = start.x - 38 * fx,
      z = start.z - 38 * fz,
      y = E.groundAt(x, z);
    return [
      ...PATH.map(([t, a, b]) => ({ t, eye: new V3(...a), to: new V3(...b) })),
      { t: END, eye: new V3(x, y + 9, z), to: new V3(start.x + 900 * fx, y + 60, start.z + 900 * fz) }
    ];
  }
  // A curve through the stops: each point's speed is that between its neighbours, and nothing at both ends
  function along(what, t, out) {
    const i = Math.max(0, Math.min(way.length - 2, way.findIndex(s => s.t > t) - 1 + (t >= END ? way.length : 0))),
      [a, b] = [way[i], way[i + 1]],
      span = b.t - a.t,
      u = Math.min(1, (t - a.t) / span),
      slope = j => {
        const p = way[Math.max(0, j - 1)],
          q = way[Math.min(way.length - 1, j + 1)];
        return j === way.length - 1
          ? new V3()
          : q[what]
              .clone()
              .sub(p[what])
              .divideScalar(q.t - p.t);
      };
    const u2 = u * u,
      u3 = u2 * u;
    return out
      .copy(a[what])
      .multiplyScalar(2 * u3 - 3 * u2 + 1)
      .addScaledVector(slope(i), (u3 - 2 * u2 + u) * span)
      .addScaledVector(b[what], 3 * u2 - 2 * u3)
      .addScaledVector(slope(i + 1), (u3 - u2) * span);
  }
  function open(after) {
    then = after;
    resetRun();
    for (const el of [menu, result, pauseMenu, hud, $('setup')]) el.hidden = true;
    atSetup = false;
    document.body.classList.remove('atSetup');
    glider.visible = false;
    page.hidden = false;
    now = 0;
    way = stops();
    state = 'show';
    SW.day.start(HOUR);
    E.setMode('free'); // (no turnpoints in the picture)
    stillMenu.wake();
    part('btnArrivalSkip').focus({ preventScroll: true });
  }
  function close() {
    if (page.hidden) return;
    page.hidden = true;
    glider.visible = true;
    state = 'menu';
    const go = then;
    then = null;
    if (go) go();
  }
  function frame(t, dt) {
    now += dt;
    if (now >= END + 0.3) return close();
    wind.t += dt;
    E.update(dt, dt);
    along('eye', Math.min(now, END), eye);
    along('to', Math.min(now, END), to);
    eye.y = Math.max(eye.y, E.groundAt(eye.x, eye.z) + 8); // (never through a crest)
    camera.up.copy(AY);
    camera.position.copy(eye);
    camera.lookAt(to);
    easeFov(widened(52), dt, true);
    SW.dayLight.frame();
    updateSun();
    SW.music.sync();
    SW.audio.update({ flying: false, v: 0, prox: 25, push: 0, hush: 1, dt });
    const name = NAMES.find(([from, till]) => now >= from && now < till),
      [big, small] = part('arrivalName').children;
    if (name && big.textContent !== name[2]) {
      big.textContent = name[2];
      small.textContent = name[3];
    }
    part('arrivalName').classList.toggle('on', !!name);
    part('arrivalDark').style.opacity = Math.max(0, 1 - now / FADE, (now - END + FADE) / FADE);
    SW.gfx.render();
  }
  part('btnArrivalSkip').addEventListener('click', close);
  // The game's keys mean nothing here
  window.addEventListener(
    'keydown',
    e => {
      if (page.hidden) return;
      e.stopImmediatePropagation();
      if (e.code === 'Escape') close();
    },
    true
  );
  return {
    open,
    close,
    frame,
    on: () => !page.hidden,
    // The controller, once a picture (input/devices.js): any of A, B and Start goes on
    pad(press) {
      if (page.hidden) return false;
      if (press[0] || press[1] || press[9]) close();
      return true;
    },
    // (for tests and pictures)
    get now() {
      return now;
    },
    set now(s) {
      now = s;
    },
    END
  };
})();
