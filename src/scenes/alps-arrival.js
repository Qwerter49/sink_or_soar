/* The flight in, the first morning of every trip in career mode. To Switzerland (docs/ALPS-TRIP.md): the camera comes over Grindelwald, passes the
   north face of the Eiger, the Mönch and the Jungfrau with their names, crosses Interlaken between its lakes and comes down behind the ramp on
   the Niederhorn. To Rio (docs/RIO.md): round the Sugarloaf, past the statue of Christ, over Leblon to the ramp at Pedra Bonita. To Moab (docs/MOAB.md): past the snowy La Sal Mountains, over the town and Kane Creek round to the face of the cliff, and it ends there, looking at the launch from outside. To Valle de Bravo (docs/VALLE.md): from the Nevado de Toluca over the lake and the town, past Cerro Gordo and the rock to the launch at El Peñón. To the Dolomites (docs/DOLOMITES.md): from Cortina past the Cinque Torri, the Marmolada and the Sella to Col Rodella. Nobody flies: state is 'show', and the frame loop calls frame() (app/main-loop.js).
     SW.alpsArrival.open(then)   play it on the map that is loaded; then: what comes after it, also when it is skipped
   The camera does some 1,000 m/s, far faster than the ground is otherwise built. So the ground is made ahead of it (prepare): what the picture a few seconds
   on needs is there before the camera is (tests/arrival-ground.cjs).
   To change it: WAYS, by world: the path (when, place, what it looks at), the names, and how long it is. The last stop is behind the ramp, or with `outside` the path's own.
   Uses: world/engine-world.js (E), render/camera.js (camera, easeFov), render/day-light.js, render/gfx.js, app/run-state.js (state, resetRun),
     app/still-menu.js, audio/music.js, sim/day.js. Used by: ui/career-ui.js, app/main-loop.js, input/devices.js. Its looks: styles.css "The flight in". */
'use strict';
SW.alpsArrival = (() => {
  const HOUR = 10.5,
    FADE = 0.7, // s of black at both ends
    // The ground made ahead: how far ahead (s), in what steps (s) and with what share of the time. Before the first picture: the first FIRST s of the way,
    // in FIRST_MS ms at most
    LEAD = 6,
    STEP = 0.25,
    WORK = SW.PHONE ? 0.42 : 0.5,
    FIRST = 2,
    FIRST_MS = 1200;
  // s, where the camera is and what it looks at, m (x east, y above sea level, z south)
  const ALPS = [
    [0, [9500, 3300, -5200], [3427, 3300, 1373]],
    [5, [4600, 3250, -2100], [3427, 3350, 1373]],
    [10, [200, 3500, -300], [2400, 3750, 3700]],
    [14.5, [-3400, 3300, 900], [194, 3500, 5931]],
    [18.5, [-6500, 2900, -5000], [-8300, 900, -11500]],
    [23.5, [-10600, 2500, -10900], [-14400, 1950, -12900]]
  ];
  const ALPS_NAMES = [
    [1.2, 5.6, 'EIGER', '3,967 m · 13,015 ft'],
    [6.6, 10.2, 'MÖNCH', '4,110 m · 13,484 ft'],
    [11.2, 15, 'JUNGFRAU', '4,158 m · 13,642 ft'],
    [17.6, 22, 'INTERLAKEN', 'Between Lake Thun and Lake Brienz'],
    [23.4, 28, 'NIEDERHORN', '1,963 m · 6,440 ft']
  ];
  // (the statue is looked at by five stops in a row: between two that look elsewhere the picture would swing past it)
  const RIO = [
    [0, [14100, 620, -2100], [12580, 260, -4260]],
    [3, [13600, 560, -1700], [12580, 250, -4100]],
    [6.5, [12700, 440, -1000], [10300, 60, -2300]],
    [10, [8900, 790, -3050], [7036, 735, -3989]],
    [12, [8050, 785, -3480], [7036, 735, -3989]],
    [14, [7420, 765, -3800], [7036, 733, -3989]],
    [16, [7190, 755, -3900], [7036, 733, -3989]],
    [17, [7120, 758, -3720], [7036, 733, -3989]],
    [20.5, [6300, 760, -1500], [4600, 250, 100]],
    [25, [2600, 720, 700], [-500, 600, 900]]
  ];
  const RIO_NAMES = [
    [1, 4.4, 'SUGARLOAF', '392 m · 1,286 ft'],
    [5.4, 8.8, 'COPACABANA', 'Two and a half miles of beach'],
    [11, 16.6, 'CORCOVADO', 'Christ the Redeemer, 2,300 ft over the bay'],
    [18.6, 22, 'IPANEMA', 'and Leblon, under the Two Brothers'],
    [24.9, 29.5, 'PEDRA BONITA', '1,710 ft, and the beach of São Conrado']
  ];
  const MOAB = [
    [0, [26500, 3350, -3200], [34800, 3350, 3000]],
    [5, [21800, 3100, -6900], [32500, 3250, 1500]],
    [10, [14500, 2350, -14200], [6800, 1300, -11800]],
    [15, [7600, 1950, -9800], [3300, 1400, -6000]],
    [20, [2600, 1850, -4700], [0, 1700, 0]],
    [24, [-290, 1850, -980], [-150, 1640, 150]],
    [28, [-505, 1690, -370], [-190, 1640, 195]]
  ];
  const MOAB_NAMES = [
    [1, 5.4, 'LA SAL MOUNTAINS', 'Mount Peale, 3,877 m · 12,721 ft'],
    [9.2, 13, 'MOAB', 'The town between the red walls'],
    [15.6, 20, 'KANE CREEK', 'One of your two landing fields'],
    [23.6, 28, 'ANTICHRIST', 'Anticline Overlook, 1,800 ft over the Colorado River']
  ];
  const VALLE = [
    [0, [24500, 4500, -9500], [34080, 4300, -4480]],
    [5, [19000, 3950, -13500], [31000, 4000, -5200]],
    [13, [5500, 3100, -16500], [-6500, 1800, -15000]],
    [18.5, [-1200, 2550, -15600], [-5400, 1780, -14100]],
    [24.5, [-2600, 2950, -10200], [-5726, 2450, -6668]],
    [30.5, [-1500, 2720, -2100], [-2434, 2330, 90]],
    [34, [-250, 2540, -850], [-1900, 2200, 700]]
  ];
  const VALLE_NAMES = [
    [1, 5.4, 'NEVADO DE TOLUCA', '4,680 m · 15,354 ft'],
    [12.5, 19, 'VALLE DE BRAVO', 'The town on the lake, 5,840 ft up'],
    [21.5, 26, 'CERRO GORDO', 'The round volcano in the pine woods'],
    [28.5, 33, 'EL PEÑÓN', 'The Devil’s Rock'],
    [34.5, 38.5, 'THE LAUNCH', '7,690 ft, and the Piano 1,870 ft below']
  ];
  const DOLOMITES = [
    [0, [30500, 2900, -1200], [22620, 2900, -4600]],
    [5, [25900, 2850, -1300], [22620, 2950, -4000]],
    [9, [22900, 2750, 700], [21000, 2400, -1500]],
    [17.5, [12600, 3350, 2600], [7320, 3150, 6840]],
    [23, [7700, 3500, 3300], [5000, 2950, -400]],
    [27.5, [3000, 2950, 1700], [2400, 2800, -2200]],
    [32, [600, 2720, 800], [-1400, 2850, -2500]]
  ];
  const DOLOMITES_NAMES = [
    [1, 5.4, 'TOFANA DI ROZES', '3,225 m · 10,581 ft, over Cortina d’Ampezzo'],
    [7, 10.4, 'CINQUE TORRI', 'The Five Towers'],
    [15, 20.5, 'MARMOLADA', '3,343 m · 10,968 ft, the Queen of the Dolomites'],
    [25, 29, 'THE SELLA', 'The big walls over the pass'],
    [30.5, 34, 'SASSOLUNGO', '3,181 m · 10,436 ft'],
    [34.8, 38.5, 'COL RODELLA', '7,830 ft, and Campitello 3,200 ft below']
  ];
  /* (noon: in the site's own light, as in free flight. The cliff at Antichrist looks north-west: it has no sun in the morning, and render/hill-shade.js, which takes a place
     for dark from its first shade on, leaves it dark in the afternoon too) */
  const WAYS = {
      rio: { path: RIO, names: RIO_NAMES, end: 29.5 },
      moab: { path: MOAB, names: MOAB_NAMES, end: 28, outside: true, noon: true },
      penon: { path: VALLE, names: VALLE_NAMES, end: 38.5 },
      rodella: { path: DOLOMITES, names: DOLOMITES_NAMES, end: 38.5 }
    },
    HOME = { path: ALPS, names: ALPS_NAMES, end: 28 }; // (every Swiss launch)
  const page = document.createElement('div');
  page.id = 'arrival';
  page.hidden = true;
  page.innerHTML =
    '<div id="arrivalBars"></div><p id="arrivalName" aria-live="polite"><b></b><span></span></p><button class="btn ghost" id="btnArrivalSkip">SKIP</button><div id="arrivalDark"></div>';
  document.body.append(page);
  const part = id => page.querySelector(`#${id}`),
    eye = new V3(),
    to = new V3();
  let scout = null, // the camera as it will be
    ready = 0, // s: up to here the ground is made
    credit = 0; // ms
  let now = 0,
    then = null,
    way = null, // [{ t, eye, to }]
    { names: NAMES, end: END } = HOME;

  // The last stop: behind you at the launch, looking the way you will fly (unless the way has one of its own: outside)
  function stops({ path, outside }) {
    const given = path.map(([t, a, b]) => ({ t, eye: new V3(...a), to: new V3(...b) }));
    if (outside) return given;
    const { start } = E.world,
      n = Math.hypot(start.dx, start.dz),
      fx = start.dx / n,
      fz = start.dz / n,
      x = start.x - 38 * fx,
      z = start.z - 38 * fz,
      y = E.groundAt(x, z);
    return [...given, { t: END, eye: new V3(x, y + 9, z), to: new V3(start.x + 900 * fx, y + 60, start.z + 900 * fz) }];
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
  // Puts cam where the camera is at t s
  function place(cam, t) {
    along('eye', Math.min(t, END), eye);
    along('to', Math.min(t, END), to);
    eye.y = Math.max(eye.y, E.groundAt(eye.x, eye.z) + 8); // (never through a crest)
    cam.up.copy(AY);
    cam.position.copy(eye);
    cam.lookAt(to);
  }
  // Makes the ground of the pictures up to `till` s, for ms at most
  function prepare(till, ms) {
    credit = Math.min(credit + ms, ms); // (a piece can take longer: the next pictures then pay it back)
    ready = Math.max(ready, now);
    scout = scout || camera.clone();
    scout.copy(camera);
    scout.fov = 56; // (a little more than will be seen)
    scout.updateProjectionMatrix();
    while (credit > 0) {
      const t0 = performance.now();
      place(scout, ready);
      if (E.readyFor(scout)) {
        if (ready >= Math.min(till, END)) break;
        ready += STEP;
      }
      credit -= performance.now() - t0;
    }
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
    const trip = WAYS[E.world.key] || HOME;
    NAMES = trip.names;
    END = trip.end;
    way = stops(trip);
    state = 'show';
    if (!trip.noon) SW.day.start(HOUR);
    E.setMode('free'); // (no turnpoints in the picture)
    ready = credit = 0;
    place(camera, 0);
    prepare(FIRST, FIRST_MS);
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
    prepare(now + LEAD, 1000 * Math.min(dt, 0.033) * WORK);
    place(camera, now);
    easeFov(52, dt, true); // (a composed scene: the player's FIELD OF VIEW is not added)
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
    if (!SW.gfx.prepare()) SW.gfx.render(); // (else Max is not ready yet: the frame loop waits for it)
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
    get END() {
      return END;
    }
  };
})();
