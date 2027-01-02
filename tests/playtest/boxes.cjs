/* The storage boxes at the set-up area of a Full day (src/ui/glider-boxes.js), looked at: the boxes shut, a glider halfway out, one set up and all
   three, as you see them and from the air, and one put away again. Every press is a real click or tap on the picture. Prints what the button says at
   each stop, and how many draw calls each picture takes.
   Run: xvfb-run -a node boxes.cjs <game folder> <picture folder> [level: phone, low, high, ultra or max] [hour of the day, 13.5 is 1:30 PM] [the numbers
        of the pictures to take, 6,8,9; none: all. Max takes most of a minute for its first one]
   Uses: playtest.cjs. */
'use strict';
const { start } = require('./playtest.cjs');

async function main() {
  const [root, out, level = 'phone', hour = '10', only = ''] = process.argv.slice(2),
    phone = level === 'phone',
    wanted = only.split(',').filter(Boolean);
  const P = start({
    root,
    out,
    width: phone ? 915 : 960, // a phone held sideways, and a computer's window
    height: phone ? 412 : 540,
    gfx: phone ? 'phone' : 'full',
    level: phone ? null : level,
    saved: { flights: 3, world: 'lookout', mode: 'free', dayWeather: 'steady', dayFog: 'none', windLevel: 1, glider: 'falcon' }
  });
  const shot = (name, view) => (!wanted.length || wanted.includes(name.split('-')[0])) && P.shot(name, view);
  if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));
  P.tick(0.5);
  for (const button of ['CUSTOM FLIGHT', 'Tennessee', 'Lookout', 'NEXT', 'Daily flying', 'NEXT', '#btnFly']) await P.click(button);
  P.tick(1);
  P.run(`SW.careerUi.close(); SW.fullDay.setHour(${hour})`); // (the weather report)
  P.tick(0.5);

  // Stand `ahead` m in front of the door of box i and `right` m beside it, looking at the box
  const standAt = (i, ahead, right = 0) => {
    P.run(`(() => {
      const b = E.world.setup.boxes[${i}], a = setupWalk.at, far = b.half[1] + ${ahead};
      a.x = b.x - Math.sin(b.yaw) * far + Math.cos(b.yaw) * ${right};
      a.z = Math.max(E.world.setup.walk.edge(a.x), b.z - Math.cos(b.yaw) * far - Math.sin(b.yaw) * ${right});
      a.heading = Math.atan2(b.x - Math.sin(b.yaw) * b.half[1] - a.x, a.z - b.z + Math.cos(b.yaw) * b.half[1]);
      camLook.yaw = camLook.pit = camLook.yawS = camLook.pitS = 0;
    })()`);
    P.tick(0.2);
  };
  // Click what box i shows of itself, at a height of `up` m
  const clickBox = (i, up = 1.6) =>
    P.run(`(() => {
      const b = E.world.setup.boxes[${i}],
        v = new V3(b.x - Math.sin(b.yaw) * b.half[1], E.gridH(b.x, b.z) + ${up}, b.z - Math.cos(b.yaw) * b.half[1]).project(camera),
        x = ((v.x + 1) / 2) * window.innerWidth, y = ((1 - v.y) / 2) * window.innerHeight;
      gliderBoxes.tap(x, y);
      return [x, y].map(Math.round);
    })()`);
  const say = where =>
    console.log(
      `${where}: button "${P.screenText('#boxAct').replace(/\n/g, ' ')}", flying ${P.run('GL.name')}, set up [${P.run('SW.fullDay.setUp().join(", ")')}], ${P.run('E.renderer.info.render.calls')} draw calls`
    );
  // From the air over the road, looking out over the valley, and from over the valley
  const ground = P.run('E.gridH(-69, E.world.setup.boxes[1].z)'),
    lip = P.run('E.world.setup.walk.back(-69)') - 32.5;
  const air = name => shot(name, { world: true, at: [-69, ground + 11, lip + 36], look: [-69, ground, lip + 8] }),
    fromValley = name => shot(name, { world: true, at: [-69, ground + 11, lip - 24], look: [-69, ground, lip + 6] });

  // from where you arrive, along the edge
  P.run('setupWalk.at.heading = Math.atan2(E.world.setup.boxes[0].x - setupWalk.at.x, setupWalk.at.z - E.world.setup.boxes[0].z)');
  P.tick(0.2);
  shot('0-from-where-you-arrive');
  air('1-boxes-from-the-air');
  standAt(1, 7);
  shot('2-in-front-of-the-blue-box');
  say('Before');
  console.log('clicked at', clickBox(1));
  for (const [name, s] of [
    ['3-doors-open', 0.35],
    ['4-sliding-out', 0.4],
    ['5-unfolding', 0.45]
  ]) {
    P.tick(s);
    shot(name);
  }
  P.tick(1);
  shot('6-set-up');
  say('The blue one is out');
  standAt(0, 7);
  clickBox(0);
  P.tick(2);
  standAt(2, 7);
  clickBox(2);
  P.tick(2);
  say('All three are out');
  shot('7-in-front-of-the-green-one');
  standAt(0, 6, -6);
  shot('8-from-beside-the-office');
  air('9-all-three-from-the-air');
  fromValley('10-from-over-the-valley');
  // along the grass, with the road on one side and the boxes on the other
  shot('11-along-the-road', { world: true, at: [-52, ground + 2.2, lip + 26], look: [-72, ground + 1, lip + 14] });
  // behind the boxes, along the edge
  shot('12-along-the-edge', {
    world: true,
    at: [-54, ground + 1.7, P.run('E.world.setup.walk.edge(-54)') + 0.4],
    look: [-72, ground + 1.5, lip + 7]
  });
}
main();
