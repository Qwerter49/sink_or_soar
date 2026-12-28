/* The light of a Full day, looked at: the same views at every hour you ask for, so that the sun, the sky and the colours can be compared side by side
   (src/render/day-light.js). Prints where the sun stands at each hour.
   Run: xvfb-run -a node day-light.cjs <game folder> <picture folder> [level: phone, low, high, ultra or max] [hours] [views] [weather]
     hours   with commas, 13.5 = 1:30 PM; without them: 7.05,8,9.5,11.5,14,17,18.75,19.8
     views   with commas, from VIEWS below; without them: ahead,sun
     weather the kind of day (src/sim/day-weather.js): steady (without it), usual, back or develops
   Uses: playtest.cjs. */
'use strict';
const { start } = require('./playtest.cjs');

/* from: 'eyes' at the set-up area, or metres right of launch, above it and out over the valley. toward: 'ahead' (what you see there), 'sun' (as high
   as the sun, but never more than 30 degrees up), 'away' from it, or a compass bearing; down: degrees below level. */
const VIEWS = {
  ahead: { from: 'eyes', toward: 'ahead' },
  sun: { from: [0, 60, 250], toward: 'sun' },
  away: { from: [0, 60, 250], toward: 'away', down: 6 },
  cliff: { from: [-60, 30, 420], toward: 120, down: 6 }, // back at the ridge from out in front
  valley: { from: [0, 900, 1800], toward: 300, down: 14 } // high over the valley, Sand Mountain ahead
};

async function main() {
  const [root, out, level = 'phone', hours = '7.05,8,9.5,11.5,14,17,18.75,19.8', views = 'ahead,sun', weather = 'steady'] =
      process.argv.slice(2),
    phone = level === 'phone';
  const P = start({
    root,
    out,
    width: phone ? 915 : 800, // a phone held sideways, and a computer's window
    height: phone ? 412 : 450,
    gfx: phone ? 'phone' : 'full',
    level: phone ? null : level,
    saved: { glider: 'falcon', windLevel: 2, dayKind: 'full', dayWeather: weather, world: 'lookout', mode: 'free' }
  });
  if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));
  P.tick(0.5);
  P.run('beginCountdown()');
  P.tick(1);
  if (weather === 'develops') P.run('Object.assign(SW.day.weather.over, { from: 13.2, full: 14, clears: null })'); // (the same hours every time)
  for (const hour of hours.split(',').map(Number)) {
    P.run(`SW.day.start(${hour})`);
    P.run('SW.dayLight.frame(); SW.hillShade.settle(SW.day.hour, E.SUN_DIR)'); // (the hills' shadows: ready at once, not after a second or two)
    P.tick(0.1);
    const { az, el } = P.run(`SW.day.sunAt(${hour})`),
      time = P.run(`SW.day.text(${hour})`);
    console.log(`${time}: the sun ${el.toFixed(1)} degrees up, at compass ${az.toFixed(0)}`);
    for (const name of views.split(',')) {
      const { from, toward, down = 0 } = VIEWS[name],
        file = `${time.replace(':', '-').replace(' ', '')}-${name}`;
      if (from === 'eyes') {
        P.shot(file);
        continue;
      }
      const launch = P.run('[E.world.start.x, E.groundAt(E.world.start.x, E.world.start.z), E.world.start.z]'),
        at = [launch[0] + from[0], launch[1] + from[1], launch[2] - from[2]],
        bearing = toward === 'sun' ? az : toward === 'away' ? az + 180 : toward,
        turned = ((bearing - 300) * Math.PI) / 180, // clockwise from straight out of launch
        up = ((toward === 'sun' ? Math.min(30, el) : -down) * Math.PI) / 180;
      const look = [at[0] + 1000 * Math.sin(turned), at[1] + 1000 * Math.tan(up), at[2] - 1000 * Math.cos(turned)];
      P.shot(file, { world: true, at, look });
    }
  }
}
main();
