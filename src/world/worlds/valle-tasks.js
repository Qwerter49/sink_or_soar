/* The cross-country tasks of the Valle de Bravo map (worlds/valle.js, docs/VALLE.md, "The tasks"): three of ours for a start, and seven as they were set at the El Peñón Classic
   Race of February 2024 (the public task sheets on airtribune.com), with the race's own turnpoints.
   A cylinder of 2 to 12 km, which pilots only touch, is one of 1 km here whose edge lies where the shortest way touches the real one (touch). So a task is as long as the real one.
   Left out: the longest, 82 km, which turns outside this map.
   To add one: a row in TASKS with a mode key of SW.SPORT or SW.OPEN (modes/comp.js), then `npm run site-cards`.
   Uses: modes/comp.js (SW.OPEN). Used by: worlds/valle.js, tests/valle-tasks.cjs. */
(function () {
  'use strict';
  const MOST = 1000; // m: the largest cylinder
  // [x, z, radius (m), the name on the cylinder, the name in the menu's line]
  const TURNS = {
    rock: [-2181, 109, 400, 'EL PEÑÓN', 'the rock'],
    launch: [1, 0, 400, 'LAUNCH', 'launch'],
    launchWide: [1, 0, 1000, 'LAUNCH', 'launch'],
    maguey: [-8098, -3073, 400, 'MAGUEY', 'Maguey'],
    magueyWide: [-8098, -3073, 1000, 'MAGUEY', 'Maguey'],
    espinazo: [-6907, 1755, 400, 'ESPINAZO', 'the Espinazo'],
    sacamecate: [1383, -4492, 600, 'SACAMECATE', 'Sacamecate'],
    sanAgustin: [-434, -5957, 1000, 'SAN AGUSTÍN', 'San Agustín'],
    divisadero: [-16671, -7387, 1000, 'DIVISADERO', 'Divisadero'],
    sanPedro: [-10272, 1472, 400, 'SAN PEDRO', 'San Pedro'],
    plain: [-9289, 3878, 400, 'DIE 180', 'the plain'],
    plainWide: [-9289, 3878, 1000, 'DIE 180', 'the plain'],
    piano: [-1462, 2084, 1000, 'EL PIANO', 'the Piano'],
    saucos: [9603, -11238, 1000, 'SAUCOS', 'Saucos'],
    b7: [12212, -6300, 1000, 'B7', 'B7']
  };
  // The large ones of the race: the real middle and radius, and where the shortest way touches it
  const touch = (x, z, r, tx, tz, name, word) => {
    const k = Math.min(r, MOST) / r;
    return [Math.round(tx + (x - tx) * k), Math.round(tz + (z - tz) * k), Math.min(r, MOST), name, word];
  };
  Object.assign(TURNS, {
    pila7: touch(-16401, 4115, 7000, -9656, 2244, 'LA PILA', 'toward La Pila'),
    pila8: touch(-16401, 4115, 8000, -8639, 2180, 'LA PILA', 'toward La Pila'),
    pila3: touch(-16401, 4115, 3000, -13639, 2943, 'LA PILA', 'La Pila'),
    div7: touch(-16671, -7387, 7000, -10353, -4373, 'DIVISADERO', 'toward Divisadero'),
    div7b: touch(-16650, -7385, 7000, -10413, -4207, 'DIVISADERO', 'toward Divisadero'),
    div5: touch(-16650, -7385, 5000, -12256, -4999, 'DIVISADERO', 'toward Divisadero'),
    div2: touch(-16650, -7385, 2000, -14860, -6493, 'DIVISADERO', 'Divisadero'),
    south11: touch(5110, 12604, 11000, -54, 2892, 'SOUTH', 'south of launch'),
    south11b: touch(5110, 12604, 11000, -1278, 3649, 'SOUTH', 'south of the Piano'),
    south12: touch(5110, 12604, 12000, -244, 1865, 'SOUTH', 'south of launch'),
    espinazo2: touch(-6907, 1755, 2000, -5094, 910, 'ESPINAZO', 'the Espinazo'),
    penitas3: touch(2509, -3472, 3000, 2797, -6458, 'PEÑITAS', 'Peñitas'),
    monarcas: touch(13987, -12375, 2000, 12649, -10889, 'MONARCAS', 'Monarcas')
  });
  const GOALS = {
    piano: { x: -1462, z: 2084, r: 400, name: 'PIANO GOAL', word: 'the Piano' },
    lake: { x: -3910, z: -13482, r: 400, name: 'LAKE GOAL', word: 'the lake' }
  };
  // By mode key: name, a good time (s; for a race task the winner's of that day, but for task 1 of the sport class, which nobody finished), goal, was it set at the race, and the turnpoints
  const TASKS = {
    xc: ['Down to the Piano', 700, 'piano', false, 'rock'],
    xs2: ['To the lake', 3000, 'lake', false, 'sacamecate', 'sanAgustin'],
    xs3: ['Round the mesa', 3000, 'piano', false, 'maguey', 'espinazo'],
    xs4: ['Classic task 6, sport', 4165, 'piano', true, 'south12', 'div7b', 'launchWide', 'sanPedro', 'rock'],
    xs5: ['Classic task 1, sport', 5700, 'lake', true, 'pila7', 'rock', 'div7', 'launch'],
    xco: ['Classic task 6', 4115, 'piano', true, 'south11', 'div5', 'launchWide', 'sanPedro', 'plain', 'rock'],
    xcp: ['Classic task 3', 4147, 'lake', true, 'pila8', 'launch', 'espinazo2', 'saucos', 'penitas3'],
    xcs: ['Classic task 2', 6875, 'piano', true, 'div2', 'rock', 'south11b', 'magueyWide', 'pila3'],
    xcr: ['Classic task 4', 6924, 'lake', true, 'plainWide', 'piano', 'maguey', 'monarcas', 'b7', 'sanAgustin'],
    xct: ['Classic task 1', 7044, 'lake', true, 'pila7', 'rock', 'divisadero', 'launchWide', 'espinazo', 'launch']
  };
  const point = k => ({ x: TURNS[k][0], z: TURNS[k][1], r: TURNS[k][2], name: TURNS[k][3] });
  // The tasks as src/modes/xc.js reads them (world.xcTasks), for a launch at `start`
  function make(start) {
    const out = {};
    for (const [mode, [title, ref, to, race, ...turns]] of Object.entries(TASKS)) {
      const { word, ...goal } = GOALS[to],
        tps = turns.map(point);
      let km = 0,
        prev = start;
      for (const p of [...tps, goal]) {
        km += Math.hypot(p.x - prev.x, p.z - prev.z) / 1000;
        prev = p;
      }
      const words = turns.map(k => TURNS[k][4]).join(', ');
      out[mode] = {
        name: `Valle de Bravo: ${title}`,
        short: title,
        cls: SW.OPEN.includes(mode) ? 'open' : 'sport',
        sub: `${words[0].toUpperCase()}${words.slice(1)}, goal at ${word}, ${Math.round(km)} km${race ? ' · El Peñón Classic 2024' : ''}`,
        solo: true, // (the other pilots of modes/rivals.js line up at a ramp that points north)
        ref,
        tps,
        goal
      };
    }
    return out;
  }
  SW.valleTasks = { TURNS, TASKS, GOALS, make };
})();
