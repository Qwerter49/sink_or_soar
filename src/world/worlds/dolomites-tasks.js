/* The cross-country tasks of the Dolomites map (worlds/dolomites.js, docs/DOLOMITES.md, "The tasks"). No hang gliding competition was found inside this map: the Fassa tour is the
   round that Cross Country Magazine's guide describes, the others are our own courses over places that pilots fly to.
   A turnpoint is a cylinder (modes/xc.js): its middle and radius, any height. All are flown alone (solo): the other pilots of modes/rivals.js line up at a ramp that points north.
   To add one: a row in TASKS under its launch, with a mode key of SW.SPORT or SW.OPEN (modes/comp.js), then `npm run site-cards`.
   Uses: modes/comp.js (SW.OPEN). Used by: worlds/dolomites.js, tests/dolomites-tasks.cjs. */
(function () {
  'use strict';
  // [x, z, radius (m), the name on the cylinder, the name in the menu's line]
  const TURNS = {
    sassolungo: [-1610, -3190, 500, 'SASSOLUNGO', 'the Sassolungo'],
    belvedere: [2600, 1500, 400, 'BELVEDERE', 'Belvedere'],
    boe: [5540, -1420, 500, 'PIZ BOÈ', 'Piz Boè'],
    vajolet: [-9910, 3750, 500, 'VAJOLET TOWERS', 'the Vajolet towers'],
    marmolada: [7320, 6840, 500, 'MARMOLADA', 'the Marmolada'],
    falzarego: [19410, -2571, 600, 'FALZAREGO PASS', 'the Falzarego Pass'],
    torri: [22700, -1460, 500, 'CINQUE TORRI', 'the Cinque Torri'],
    rozes: [22620, -3700, 500, 'TOFANA SOUTH WALL', 'the south wall of the Tofana di Rozes'], // in front of it: the summit is only 75 m under Cortina's cloud base
    civetta: [22860, 12860, 800, 'CIVETTA', 'the Civetta']
  };
  // By launch and mode key: the task's name, a good time (s) and its turnpoints in order. The goal is the launch's own landing field, or the one of GOALS that stands last in the row
  const TASKS = {
    rodella: {
      xc: ['Over to Belvedere', 900, 'belvedere'],
      xs2: ['Round the Sella side', 3000, 'sassolungo', 'boe'],
      xco: ['Across to Cortina', 3600, 'boe', 'falzarego', 'torri', 'cortinaField'],
      xcp: ['The Fassa tour', 6600, 'sassolungo', 'vajolet', 'marmolada', 'boe']
    },
    cortina: {
      xc: ['Tofana and the towers', 1500, 'rozes', 'torri'],
      xco: ['Civetta and back', 5400, 'torri', 'civetta']
    }
  };
  const GOALS = { cortinaField: { name: 'CAMPO DI SOTTO GOAL', word: 'Cortina', of: 'cortina' } };
  // The tasks of launch `key` as modes/xc.js reads them (world.xcTasks). sites: the launches, each with its start, its field (lz) and its name
  function make(key, sites) {
    const S = sites[key],
      out = {};
    for (const [mode, [title, ref, ...all]] of Object.entries(TASKS[key])) {
      const away = GOALS[all[all.length - 1]],
        turns = away ? all.slice(0, -1) : all,
        { x, z } = away ? sites[away.of].lz : S.lz,
        goal = { x, z, r: 200, name: away ? away.name : `${S.lz.name} GOAL` },
        tps = turns.map(k => ({ x: TURNS[k][0], z: TURNS[k][1], r: TURNS[k][2], name: TURNS[k][3] }));
      let km = 0,
        prev = S.start;
      for (const p of [...tps, goal]) {
        km += Math.hypot(p.x - prev.x, p.z - prev.z) / 1000;
        prev = p;
      }
      const words = turns.map(k => TURNS[k][4]).join(', ');
      out[mode] = {
        name: `${S.name}: ${title}`,
        short: title,
        cls: SW.OPEN.includes(mode) ? 'open' : 'sport',
        sub: `${words[0].toUpperCase()}${words.slice(1)}, ${away ? `goal at ${away.word}, ` : ''}${Math.round(km)} km`,
        solo: true,
        ref,
        tps,
        goal
      };
    }
    return out;
  }
  SW.dolomitesTasks = { TURNS, TASKS, make };
})();
