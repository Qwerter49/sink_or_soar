/* Walking around the set-up area of a Full day (src/ui/setup-walk.js), on a phone's page without a picture: the joystick and the keys, turning,
   what stops you, and that the whole walk ends where it should.
   Run: node tests/setup-walk.cjs
   Uses: page.cjs, three (npm install). */
'use strict';
const { open } = require('./page.cjs');

let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}

async function main() {
  const P = open({ saved: { flights: 3, world: 'lookout', mode: 'free', dayWeather: 'steady', windLevel: 1, glider: 'falcon' } });
  const run = js => P.run(js),
    where = () => run('({ x: setupWalk.at.x, z: setupWalk.at.z, heading: setupWalk.at.heading })'),
    key = (type, code) =>
      run(`window.dispatchEvent({ type: '${type}', code: '${code}', key: '', preventDefault() {}, stopPropagation() {} })`),
    hold = async (code, s) => {
      key('keydown', code);
      await P.wait(s);
      key('keyup', code);
    },
    // The joystick is stubbed 116 px wide at the page's corner: x, y are pushes of -1..1
    thumb = (type, x = 0, y = 0) =>
      run(`(() => {
        const stick = $('walkStick');
        stick.getBoundingClientRect = () => ({ left: 0, top: 0, width: 116, height: 116 });
        const e = { type: '${type}', pointerId: 7, clientX: ${58 + 58 * x}, clientY: ${58 - 58 * y}, preventDefault() {}, stopPropagation() {} };
        (e.type === 'pointerdown' ? stick : window).dispatchEvent(e);
      })()`),
    back = () => run('setupArea.stand()');
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  await P.click('CUSTOM FLIGHT');
  await P.click('Tennessee');
  await P.click('Lookout');
  await P.click('Daily flying');
  await P.click('#btnFly');
  await P.wait(60, "state === 'setup'");
  run('SW.careerUi.close()'); // (the weather report)
  await P.wait(0.5);

  const start = where();
  check('you start at the place the world gives', dist(start, run('E.world.setup.you')) < 0.01, start);
  await hold('KeyW', 1);
  const ahead = where();
  check('W walks toward the lip, and stops at it', ahead.z < start.z + 0.01 && ahead.z >= run(`E.world.setup.walk.edge(${ahead.x})`) - 0.01, ahead); // prettier-ignore
  back();
  await hold('KeyS', 0.5);
  check('S walks back, some 3 m in half a second', Math.abs(dist(start, where()) - 3) < 0.6, dist(start, where()));
  await P.wait(1); // (the waddle has died down)
  const eye = run('camera.position.y - E.groundAt(setupWalk.at.x, setupWalk.at.z)');
  check('your eyes stay 1.7 m over the ground', Math.abs(eye - 1.7) < 0.01, eye);
  key('keydown', 'KeyS');
  await P.wait(0.4);
  const rock = run('({ ...setupWalk.sway })');
  key('keyup', 'KeyS');
  await P.wait(1);
  check('walking is a waddle, and standing still is not', Math.abs(rock.roll) + Math.abs(rock.up) > 0.01 && run('Math.abs(setupWalk.sway.roll) + Math.abs(setupWalk.sway.up)') === 0, rock); // prettier-ignore
  back();
  await hold('ArrowRight', 1.75);
  await P.wait(1);
  check('the right arrow turns you, without moving you', Math.abs(where().heading - start.heading - 3.15) < 0.3 && dist(start, where()) < 0.01, where()); // prettier-ignore

  back();
  thumb('pointerdown', 0, -1);
  await P.wait(1);
  check('the joystick pulled down walks you back', where().z > start.z + 2, where());
  thumb('pointerup');
  const stopped = where();
  await P.wait(0.5);
  check('let go and you stand', dist(stopped, where()) < 0.01);
  back();
  thumb('pointerdown', 0, -0.05);
  await P.wait(1);
  thumb('pointerup');
  check('a resting thumb does not walk', dist(start, where()) < 0.01);

  run('SW.setSimSpeed(10); setupArea.stand()');
  check('a sim speed left from a flight is gone up here', run('simSpeed') === 1);
  const hour = run('SW.day.hour');
  await P.wait(30);
  check(
    'the clock runs in real time at the set-up area: half a minute is half a minute of the day',
    Math.abs((run('SW.day.hour') - hour) * 60 - 0.5) < 0.05,
    (run('SW.day.hour') - hour) * 60
  );

  // Your glider, the lawn, the banks of the ramp, its top and the other side of it are within a walk of where you start
  check(
    'you can walk to your glider, along the office, up both banks of the ramp, over its top and round it',
    run(`(() => {
    setupWalk.reset();
    const at = setupWalk.at, S = 0.5, x0 = at.x, z0 = at.z, seen = new Set(['0,0']), todo = [[0, 0]];
    while (todo.length && seen.size < 30000) {
      const [i, j] = todo.pop();
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const key = (i + a) + ',' + (j + b);
        if (!seen.has(key) && setupWalk.free(x0 + (i + a) * S, z0 + (j + b) * S, { x: x0 + i * S, z: z0 + j * S })) {
          seen.add(key);
          todo.push([i + a, j + b]);
        }
      }
    }
    const G = E.world.setup.glider;
    const d = m => E.world.ramp.zEnd + m;
    return [[G.x, G.z - 4], [G.x, G.z + 4], [-45, d(17)], [-12, d(14)], [12, d(14)], [0, d(12)], [0, d(5)], [30, d(8)], [0, d(21)]].every(([x, z]) => seen.has(Math.round((x - x0) / S) + ',' + Math.round((z - z0) / S)));
  })()`)
  );

  // A drag turns you for good, all the way round after a few of them
  back();
  for (let i = 0; i < 3; i++) {
    run('camLook.id = 3; camLook.yaw = 1.2');
    await P.wait(1.5);
    run('camLook.id = null');
    await P.wait(1.5);
  }
  check('three drags turn you more than all the way round', where().heading - start.heading > 2 * Math.PI, where().heading);

  // Nothing is walked through: from the start, push every way for a long while and see where you end up
  const bad = run(`(() => {
    const W = E.world.setup.walk, at = setupWalk.at, out = [], p = new V3();
    const seen = new Set(), todo = [[at.x, at.z]];
    for (let turn = 0; turn < 16; turn++) {
      setupWalk.reset();
      at.heading = (turn * Math.PI) / 8;
      keys.KeyW = true;
      for (let i = 0; i < 400; i++) {
        setupWalk.update(0.05, { yaw: 1, up: 1, down: 1 });
        p.set(at.x, E.groundAt(at.x, at.z) + 1, at.z);
        if (E.boxClear(p) < 0.3 || E.treeClear(p) < 0.3 || at.z < W.edge(at.x) - 0.01) out.push([turn, at.x, at.z]);
      }
      keys.KeyW = false;
    }
    setupWalk.reset();
    return out.slice(0, 5);
  })()`);
  check('walking any way for 20 s goes through no wall, tree or lip', !bad.length, bad);

  // In front of the fence you stay in front of it
  back();
  run('setupWalk.at.x = -28; setupWalk.at.z = E.world.setup.walk.edge(-28) + 1.5; setupWalk.at.heading = Math.PI');
  await hold('KeyW', 2);
  check('the fence stops you', where().z < run('E.world.setup.walk.edge(-28)') + 4, where());
  // Your own glider stops you
  back();
  run(`(() => { const g = E.world.setup.glider; setupWalk.at.x = g.x; setupWalk.at.z = g.z - 7; setupWalk.at.heading = Math.PI; })()`);
  await hold('KeyW', 3);
  check('your glider stops you', where().z < run('E.world.setup.glider.z - 2.3'), where());

  key('keydown', 'KeyP');
  const paused = where();
  await hold('KeyS', 1);
  check('nobody walks under the pause menu', dist(paused, where()) < 0.01 && run("state === 'paused'"));
  key('keydown', 'KeyP');
  key('keydown', 'Space');
  await P.wait(2);
  run('setupArea.toSetup()');
  await P.wait(2);
  check('back from the ramp you stand at the start again', run("state === 'setup'") && dist(start, where()) < 0.01, where());

  if (P.errors && P.errors.length) check('no errors', false, P.errors);
  console.log(failed ? `\n${failed} FAILED` : '\nall passed');
  process.exit(failed ? 1 : 0);
}
main();
