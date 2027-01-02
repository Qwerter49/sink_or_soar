/* Other pilots at the set-up area (src/ui/setup-area.js): on some days a few of them stand about, beans like Dusty (scenes/dusty.js), each with looks
   of their own. A press on one (ui/glider-boxes.js: click, tap, G, the controller's A) and they talk, in a small bubble over their head (a press on them, the bubble or anywhere on the picture for the next line; walking off ends it): first whatever is on their mind, then the wind, where the
   lift is and when they mean to fly, each in their own way (ui/setup-pilot-words.js). Which line is said is read from the day under way, so it is worth asking.

   Who is there: by the day's weather report, so it is the same however often you leave the day and come back (count, chosen). No random numbers
   are drawn for it. About half the days there is nobody.
     Career mode (daily flying days): pilots of the day's crew (modes/day-rivals.js), and only while they stand on top. Whoever has a glider set up
       there (modes/pilot-gliders.js) works on it and then stands beside it until it is time to take it to the line, some of the others stand about. They are gone while they
       fly, and what they say they will do is what they are about to do.
     A Daily comp, a Wingman Weekend: its pilots, beside their gliders.
     Daily flying outside career mode: nobody else flies, so each has an hour of their own at which they leave.
     A school day: nobody.

     frame(dt)          once a picture: puts them where they stand, moves them
     spots()            who stands there now: [{ name, x, y, z }] (y: the ground), empty when you are not at the set-up area
     title(name)        their name and glider, for the button
     talk(name)         say it; again: the next line
     next()             the next line, or the end of the talk
     talking()          the name of who is speaking, or ''
     blocks(x, z, from) is (x, z) too close to one of them to walk to, from `from`?
   To change: how often anybody is there in COUNT, their looks in PILOTS, what they say in ui/setup-pilot-words.js, where they stand in the world's
   file (`setup.pilots`). The store's 'setupPilots' (1 to 3) puts that many there on any day, for the DEV test list and tests.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: ui/setup-pilot-words.js, scenes/dusty.js, audio/sound-engine.js, modes/career.js, modes/full-day.js, modes/day-rivals.js, modes/pilot-gliders.js, modes/forecast.js, sim/day.js, sim/day-wind.js,
     ui/setup-walk.js, config/gliders.js, world/engine-world.js, app/run-state.js, app/shared.js, THREE (three.js r128, loaded from index.html).
   Used by: ui/setup-area.js, ui/glider-boxes.js, ui/setup-walk.js. */
'use strict';
SW.setupPilots = (() => {
  const COUNT = [0.5, 0.25, 0.17, 0.08], // how many days have 0, 1, 2, 3 of them
    NEAR = 7, // m: come this close and they turn to you
    BODY = 0.75, // m: how close you can walk up
    WALK = 1.1, // m/s round their glider
    AWAY = 5, // m: walk farther off than this, and they stop talking...
    LEAVE = 2.5, // ...or, where the talk began farther off, this much farther than that
    HEAD = 2, // m: the top of a pilot, for the bubble
    MPH = 0.44704;

  // Looks: shirt, skin, hair color, hair, hat and its color, size. glider: what they fly outside career mode. pitch: of the voice, Hz
  const look = (name, pitch, glider, shirt, skin, hairColor, hair, hat, hatColor, more = {}) => ({
    name,
    pitch,
    glider,
    size: more.size || 1,
    look: {
      colors: { shirt, skin, hair: hairColor, brow: hairColor, beard: hairColor, band: hatColor },
      hair,
      hat,
      beard: !!more.beard,
      glasses: !!more.glasses
    }
  });
  const PILOTS = [
    look('MARA', 350, 'rx', 0x2f7fb8, 0xc88a62, 0x2b1a10, 'long', 'cap', 0xd8d8d4),
    look('JONAS', 150, 'rx', 0x8a3a8c, 0xe4b592, 0xd9b45a, 'short', 'none', 0, { beard: true, size: 1.08 }),
    look('LIA', 300, 'rx', 0xd9702a, 0x8d5c3e, 0x161210, 'long', 'beanie', 0x2f8f6b, { size: 0.93 }),
    look('THEO', 170, 'sport', 0x3c5a7a, 0xa87352, 0x2a1c14, 'short', 'helmet', 0xd33a2c, { glasses: true }),
    look('NINA', 320, 'sport', 0xc9a227, 0xf0c7a4, 0xb5562c, 'long', 'none', 0, { glasses: true, size: 0.96 }),
    look('OSKAR', 130, 'sport', 0x4d5560, 0xd79f76, 0x9a9a94, 'none', 'cap', 0x1e3f6b, { beard: true, size: 1.05 }),
    look('PAULA', 280, 'sport', 0xa8342f, 0xe9bd98, 0x6e4a2a, 'short', 'helmet', 0xf0f0ea),
    look('RAFE', 190, 'sport', 0x23262c, 0x9c6644, 0x14100e, 'short', 'band', 0x33c0d0, { size: 1.02 }),
    look('SUKI', 370, 'falcon', 0x5aa85a, 0xe8b88c, 0x1c1418, 'short', 'helmet', 0xf2c230, { size: 0.9 }),
    look('BEN', 210, 'falcon', 0xe0674a, 0xf2cdb0, 0xc07a3a, 'short', 'beanie', 0x44506a, { glasses: true, size: 0.98 })
  ];
  const BY = Object.fromEntries(PILOTS.map(p => [p.name, p]));
  const proper = name => name[0] + name.slice(1).toLowerCase();

  /* ---------- Who is there ---------- */
  // The day's own number, from its weather report
  function dayNumber() {
    const text = JSON.stringify(SW.fullDay.forecast()) + (SW.career.on() ? SW.career.look().day : '');
    let n = 7;
    for (let i = 0; i < text.length; i++) n = (n * 31 + text.charCodeAt(i)) % 100003;
    return n;
  }
  const luck = (n, i) => SW.util.hash(n, i);
  function count(n) {
    const forced = +store.get('setupPilots');
    if (forced > 0) return Math.min(3, forced);
    let left = luck(n, 1);
    for (let i = 0; i < COUNT.length; i++) if ((left -= COUNT[i]) < 0) return i;
    return 0;
  }
  const chosen = (n, names) =>
    [...names].sort((a, b) => luck(n, 10 + PILOTS.indexOf(BY[a])) - luck(n, 10 + PILOTS.indexOf(BY[b]))).slice(0, count(n));

  // The first hour of the day with something to fly in, for the pilots outside career mode; null: none
  function firstGood() {
    if (SW.fullDay.towDay()) return null;
    const good = SW.forecast.truth().find(h => {
      const from = (h.from * Math.PI) / 180,
        up = h.mph * Math.cos(from),
        launch = up > -2 && Math.abs(h.mph * Math.sin(from)) < 6.7;
      return h.hour >= 10 && h.hour <= 18 && launch && (h.lift >= 2 || up >= 9);
    });
    return good ? good.hour : null;
  }
  let today = null; // { n, names, go: { name: hour they leave, or null } }, outside career mode
  function visitors() {
    const n = dayNumber(),
      forced = store.get('setupPilots');
    if (today && today.n === n && today.forced === forced) return today;
    const names = chosen(n, Object.keys(BY)),
      good = names.length ? firstGood() : null;
    const go = Object.fromEntries(
      names.map(name => [name, good === null ? null : Math.round((good + 0.25 + 1.5 * luck(n, 30 + PILOTS.indexOf(BY[name]))) * 4) / 4])
    );
    return (today = { n, forced, names, go });
  }
  // Who stands on top now: [{ name, glider, ready, flights }]
  function present() {
    const beside = p => p.here && !!SW.pilotGliders.of(p.name);
    if (SW.fullDay.comp() || SW.fullDay.weekend()) return SW.dayRivals.plans().filter(beside);
    if (SW.career.on()) {
      if (!SW.career.company()) return [];
      const plans = SW.dayRivals.plans(),
        mine = chosen(
          dayNumber(),
          plans.map(p => p.name).filter(name => BY[name])
        );
      return plans.filter(p => beside(p) || (mine.includes(p.name) && p.here));
    }
    const { names, go } = visitors();
    return names
      .filter(name => go[name] === null || SW.day.hour < go[name])
      .map(name => ({ name, glider: BY[name].glider, ready: go[name], flights: [] }));
  }

  /* ---------- What they say ----------
     Which of a pilot's lines (ui/setup-pilot-words.js) are true now; the numbers and places go into them. */
  const about = mph => `${spdF(mph * MPH)} ${spdU()}`;
  const air = {};
  function windNow() {
    const { speed, from } = SW.dayWind.atLaunch(air),
      off = Math.abs(from),
      kind = SW.fullDay.towDay()
        ? 'tow'
        : speed < 2 * MPH
          ? 'calm'
          : off > 90
            ? 'back'
            : !SW.dayWind.launchable()
              ? 'blown'
              : off >= 40
                ? 'cross'
                : SW.day.now.gusts > 0.85
                  ? 'punchy'
                  : 'good';
    return { kind, wind: about(speed / MPH), side: from > 0 ? 'right' : 'left' };
  }
  // Where a place is, seen from launch looking out: "about half a mile out to the left"
  function where(x, z) {
    const { start } = E.world,
      out = start.z - z,
      side = x - start.x,
      far = Math.hypot(out, side),
      turn = (Math.atan2(side, out) * 180) / Math.PI,
      hand = turn > 0 ? 'right' : 'left';
    const way =
      Math.abs(turn) < 30
        ? 'straight out front'
        : Math.abs(turn) < 70
          ? `out to the ${hand}`
          : Math.abs(turn) < 120
            ? `along to the ${hand}`
            : `back behind us to the ${hand}`;
    const miles = Math.round(far / 402); // quarter miles
    const long =
      miles < 2 ? 'just off launch,' : miles < 3 ? 'about half a mile' : miles < 4 ? 'most of a mile' : `about ${Math.round(miles / 4)} mi`;
    return `${long} ${way}`;
  }
  function skyNow() {
    const { glass, grey, grown, strength } = SW.day.now,
      { speed, from } = SW.dayWind.atLaunch(air),
      ridge = Math.abs(from) < 45 && speed > 9 * MPH;
    if (grey > 0.6) return { kind: 'grey' };
    if (grown > 0.25) return { kind: 'grown' };
    if (glass > 0.3) return { kind: 'glass' };
    const { start, rivalThermals } = E.world,
      reach = t => t.w - Math.hypot(t.x - start.x, t.z - start.z) / 1500, // (strong and near)
      found =
        strength > 0.1 && rivalThermals
          ? rivalThermals(SW.wind.t)
              .filter(t => !t.ymin && t.w > 1.7 && Math.hypot(t.x - start.x, t.z - start.z) < 4000)
              .sort((a, b) => reach(b) - reach(a))
          : [];
    if (found.length) return { kind: ridge ? 'both' : 'thermal', where: where(found[0].x, found[0].z) };
    return { kind: ridge ? 'ridge' : SW.day.hour < 12 ? 'early' : 'none' };
  }
  function planNow({ ready, flights }) {
    if (SW.fullDay.towDay()) return { kind: 'tow' };
    if (SW.fullDay.weekend()) return { kind: 'week' };
    if (ready === null) return { kind: flights.length ? 'done' : 'watch' };
    if (ready <= SW.day.hour + 0.15) return { kind: 'now' };
    return { kind: flights.length ? 'again' : 'later', time: SW.day.text(Math.round(ready * 4) / 4) };
  }
  const fill = (line, facts) => line.replace(/\{(\w+)\}/g, (_, k) => facts[k]);
  // The wind, the lift and what they do about it, in their own words
  function dayTalk(name, p) {
    const words = SW.setupPilotWords[name],
      say = (what, facts) => fill(words[what][facts.kind], facts),
      wind = windNow();
    // (no launching: where the lift is helps nobody)
    const lift = wind.kind === 'tow' || wind.kind === 'back' || wind.kind === 'blown' ? [] : [say('sky', skyNow())];
    return [say('wind', wind), ...lift, say('plan', planNow(p))].join(' ');
  }
  // What is on their mind: who they are, the glider they set up, the flight they had, and then a story, another one each time
  const told = new Map(); // name -> { hello, rig, flown (flights told about), n (stories) }
  function chat(name, { flights }) {
    const words = SW.setupPilotWords[name],
      own = SW.pilotGliders.of(name),
      t = told.get(name) || { rig: 0, flown: 0, n: Math.floor(luck(dayNumber(), 50 + PILOTS.indexOf(BY[name])) * words.chat.length) };
    const met = told.has(name);
    told.set(name, t);
    if (!met) return words.hello;
    if (flights.length > t.flown) {
      t.flown = flights.length;
      const mins = Math.max(1, Math.round(flights[flights.length - 1].air / 60));
      return fill(words.flown, { mins: `${mins} minute${mins > 1 ? 's' : ''}` });
    }
    if (own && own.step < 9 && t.rig < words.rig.length) return words.rig[t.rig++];
    return words.chat[t.n++ % words.chat.length];
  }

  /* ---------- What they say, in a bubble over their head ---------- */
  const gliderName = key => (GLIDERS[key] ? GLIDERS[key].name : '');
  function title(name) {
    const p = present().find(p => p.name === name),
      wing = p && gliderName(p.glider);
    return wing ? `${proper(name)}, ${wing}` : proper(name);
  }
  let speaking = '',
    lines = [], // the two things they say
    line = 0,
    within = 0; // m: as far as you may be, from where the talk began
  const bubble = document.createElement('button');
  bubble.id = 'pilotBubble';
  bubble.hidden = true;
  bubble.innerHTML = '<b></b><span></span><small></small>';
  $('setup').append(bubble);
  const hush = () => {
    speaking = '';
    bubble.hidden = true;
  };
  // Show line n, with a little of their voice
  function say(n) {
    line = n;
    const [who, words, more] = bubble.children;
    who.innerHTML = `${proper(speaking)} <i>${escHtml(SW.setupPilotWords[speaking].trait)}</i>`;
    words.textContent = lines[line];
    more.textContent = `${pad.on ? 'A' : 'Tap'} ${line + 1 < lines.length ? '\u25b8' : 'to close'} ${line + 1} of ${lines.length}`;
    SW.audio.init(); // (a press got us here)
    const { pitch } = BY[speaking];
    for (let i = 0; i < 4; i++) setTimeout(() => SW.audio.beep(pitch * (0.92 + 0.16 * Math.random()), 0.05, 0.05, 'square'), i * 90);
  }
  const next = () => (speaking && line + 1 < lines.length ? say(line + 1) : hush());
  bubble.addEventListener('click', next);
  // The first press says hello, each one after it the next line
  function talk(name) {
    if (speaking === name) return next();
    const p = present().find(p => p.name === name);
    if (!p) return;
    speaking = name;
    within = Math.max(AWAY, away(standing.find(s => s.name === name)) + LEAVE);
    lines = [chat(name, p), dayTalk(name, p)];
    bubble.hidden = false;
    say(0);
  }
  // The bubble stays over their head as you look about and walk; walking off ends the talk
  const head = new V3(),
    away = s => (s ? Math.hypot(setupWalk.at.x - s.x, setupWalk.at.z - s.z) : 0);
  function follow() {
    const s = standing.find(s => s.name === speaking);
    if (!s || state !== 'setup' || SW.careerUi.open() || SW.vanHome.inside() || away(s) > within) return hush();
    camera.updateMatrixWorld();
    head.set(s.x, s.y + HEAD * BY[speaking].size, s.z).project(camera);
    const w = window.innerWidth,
      h = window.innerHeight,
      behind = head.z > 1,
      x = behind ? w / 2 : ((head.x + 1) / 2) * w,
      y = behind ? 0 : ((1 - head.y) / 2) * h,
      wide = bubble.offsetWidth,
      left = clamp(x - wide / 2, 8, w - wide - 8),
      top = clamp(y - bubble.offsetHeight - 18, 64, h * 0.5);
    bubble.style.transform = `translate(${Math.round(left)}px,${Math.round(top)}px)`;
    bubble.style.setProperty('--tail', `${Math.round(clamp(x - left, 22, wide - 22))}px`);
  }

  /* ---------- On the grass ---------- */
  const beans = new Map(); // name -> { mesh, pose }
  let standing = [], // [{ name, x, y, z }]
    group = null,
    t = 0,
    since = 0; // s until who is there is read again
  const shown = () => SW.day.on && atSetup && E.world && E.world.setup && !!E.world.setup.pilots;
  function bean(name) {
    if (!beans.has(name)) {
      const b = SW.dusty.make(BY[name].look);
      b.mesh.scale.setScalar(BY[name].size);
      group.add(b.mesh);
      beans.set(name, b);
    }
    return beans.get(name);
  }
  function place() {
    const spots = E.world.setup.pilots,
      here = present(),
      taken = standing.filter(s => here.some(p => p.name === s.name));
    // (whoever stands there stays where they are; a newcomer takes a free place)
    standing = here.flatMap(({ name }) => {
      const was = taken.find(s => s.name === name),
        own = SW.pilotGliders.of(name); // (beside their glider)
      if (was && !own === !was.own) return was;
      const at = own ? spots.length + here.findIndex(p => p.name === name) : spots.findIndex((s, i) => !taken.some(o => o.at === i));
      if (at < 0) return [];
      const { x, z } = own || spots[at];
      const s = { name, at, own: !!own, x, z, y: E.groundAt(x, z), step: own ? own.step : 0, way: [] };
      taken.push(s);
      return s;
    });
    for (const [name, b] of beans) b.mesh.visible = standing.some(s => s.name === name);
  }
  // Round their glider to where the next step is done. Returns the way they walk (rad), or null when they stand
  function stroll(s, work, dt) {
    if (work.step !== s.step) {
      if (work.step === s.step + 1) s.way.push(...work.way);
      else [s.x, s.z, s.way] = [work.x, work.z, []]; // (the day was turned on)
      s.step = work.step;
    }
    if (!s.way.length || speaking === s.name) return null;
    const [x, z] = s.way[0],
      dx = x - s.x,
      dz = z - s.z,
      d = Math.hypot(dx, dz),
      by = Math.min(d, WALK * dt);
    if (Math.hypot(setupWalk.at.x - s.x - (dx / (d || 1)) * BODY, setupWalk.at.z - s.z - (dz / (d || 1)) * BODY) < BODY) return null; // (you are in the way)
    if (by === d) s.way.shift();
    if (d) {
      s.x += (dx * by) / d;
      s.z += (dz * by) / d;
    }
    s.y = E.groundAt(s.x, s.z);
    return d > 0.01 ? Math.atan2(dx, dz) : null;
  }
  function frame(dt) {
    if (!shown()) {
      if (group) group.visible = false;
      standing = [];
      since = 0;
      if (speaking) hush();
      return;
    }
    if (!group) {
      group = new THREE.Group();
      E.scene.add(group);
    }
    group.visible = true;
    t += dt;
    since -= dt;
    if (since <= 0) {
      since = 0.5;
      place();
    }
    for (const s of standing) {
      const work = s.own && SW.pilotGliders.of(s.name),
        pace = work ? stroll(s, work, dt) : null,
        b = bean(s.name),
        dx = setupWalk.at.x - s.x,
        dz = setupWalk.at.z - s.z,
        { start } = E.world,
        working = work && work.step < 9,
        // (where they walk; you, when you come close; their glider while they set it up; or out over the valley)
        facing =
          pace !== null
            ? pace
            : Math.hypot(dx, dz) < (working ? NEAR / 2 : NEAR)
              ? Math.atan2(dx, dz)
              : working
                ? Math.atan2(work.at[0] - s.x, work.at[1] - s.z)
                : Math.atan2(start.x - s.x, start.z - 400 - s.z);
      b.mesh.visible = true;
      b.mesh.position.set(s.x, s.y + (pace === null ? 0 : 0.05 * Math.abs(Math.sin(t * 8))), s.z);
      b.pose({ t: t + s.at * 1.7, saw: -1, from: facing, to: facing, talks: speaking === s.name });
    }
    if (speaking) follow();
  }
  const blocks = (x, z, from) =>
    standing.some(s => {
      const d = Math.hypot(x - s.x, z - s.z);
      return d < BODY && d < Math.hypot(from.x - s.x, from.z - s.z); // (away is always free)
    });
  return { frame, spots: () => (state === 'setup' ? standing : []), title, talk, next, talking: () => speaking, blocks, present };
})();
