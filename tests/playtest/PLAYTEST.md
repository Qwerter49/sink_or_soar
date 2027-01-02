# Play-test: see a build before anyone plays it

This runs the real game page in Node with a software 3D picture. A script presses the menu buttons and flies with the keys, as a player does, and saves pictures of what the game draws. Use it on every new build, after `npm test`.

## Set up once

Needs Node 22 and `xvfb-run` (Linux package `xvfb`), because the 3D library wants a display to draw on.

```bash
cd tests/playtest
npm install        # its own packages (three, gl, jsdom, @napi-rs/canvas), apart from the repo's
```

## Every new build

```bash
xvfb-run -a node look.cjs ../.. /tmp/pictures falcon      # the game folder is the repo root
```

It takes under a minute and:

1. lists any script that failed to load,
2. picks a free flight through the menus, launches, goes prone, looks through the helmet cam, then flies the final and lands,
3. saves 14 pictures and prints the texts on the screen at the start and after landing.

Then **open the pictures and look at them**. A run without errors only says that nothing broke in the code. Look for: feet on the ground, hands on the bar, legs in or out of the harness, the strap reaching the pilot, the glider and the ground in the right places.

## Scripts here

- `look.cjs`: the standard flight above.
- `assets.cjs`: the pictures of the asset library (docs/ASSETS.md): every glider, sail, part and piece of gear, as four labelled sheets, on Ultra.
- `feet.cjs`: the pilot's soles against the drawn ground (a ray onto the meshes) standing, on the launch run, in the flare, at touchdown and after, at Lookout or Henson's Gap, with pictures from the side.
- `gfx-rig.js`: runs in a real browser instead, on the open game page: the same set of views on every build, with the time each takes the graphics card and the processor. How to use it is at the top of the file.
- `browser.cjs`: the game in a hidden Chrome or Edge on this computer's graphics card, flown by a script (no packages needed). Two scripts use it:
  - `screenshots.cjs`: the pictures of the README and the menu, on Ultra. The moments are in `scenes.js`.
  - `views.cjs`: the views of `gfx-rig.js` on any graphics level, as pictures and, with `--time`, in milliseconds.
- `clouds.cjs`: the clouds from launch, over the valley, at cloud base and in a cloud, on the PC or the phone graphics, with how much they cost to draw beside the old look (docs/CLOUDS.md).
- `glory.cjs`: the pilot's glory from 7,500 ft over launch and from close over a cloud, in the chase and the helmet cam, on any graphics level (docs/CLOUDS.md).
- `graphics.cjs`: the separate graphics settings, one changed at a time from the pause menu, on the ramp or in the air, on any graphics level (docs/PERFORMANCE.md).
- `vario.cjs`: the instrument on the bar in a climb and on a task, the look at it at each quarter of the trigger, and the VG rope loose and pulled, on any graphics level (docs/VARIO.md).
- `pilot.cjs`: the pilot from the ramp to the ground as sheets of small pictures: waiting, the run, push off, hanging, prone, upright, the flare and standing, from the side, the front, close by for the arms and elbows, the chase cam and the helmet cam (ahead and down), on any glider, wind, site and graphics level (docs/PILOT-POSE.md).
- `arms.cjs`: the prone helmet cam, with the bar at trim, pulled in, pushed out hard and the weight to each side, looking ahead, down, to the sides and at the vario, on any graphics level. With `side` as the last word, the same moments from outside, the eye marked in red and the edges of the view in yellow.
- `bar.cjs`: the base tube by itself from above, the front and the side, the hands on it from outside, at rest and pushing, pulling and rolling, and in the helmet cam, another pilot's bar, the VG rope over it and a snapped bar, on any glider and graphics level (docs/PILOT-POSE.md).
- `follow.cjs`: the chase cam with the player looking up, down, to both sides and behind, on the ramp, in level flight, in a turn, low over the trees, on final and after the landing, with a cross on the middle of every picture. `size=260x520` shows it as a phone held upright does.
- `turn.cjs`: a hard turn in the chase cam, with and without the blur at the edges, on any graphics level and field of view (docs/TURN-VIEW.md).
- `leaves.cjs`: a row of pictures of the trees below the ramp, to make a clip of: in any wind, or with one of the flight's own thermals coming up through them, on Ultra or Max, from the chase cam, the helmet cam or over the slope. It prints the lift beside what the leaves show (docs/PHYSICS.md, section 4).
- `full-day.cjs`: a Full day at Lookout: the set-up area as you see it to every side, your parked glider and the display gliders from outside, the ramp, a flight, and the texts at each stop to the end of the day, on any glider and graphics level (docs/FULL-DAY.md).
- `workshop.cjs`: the workshop: the shop as you walk up to it, the garage after a click on it, each part of a glider close up with other parts on, and the glider outside afterwards, on any glider, level (but Max) and size.
- `boxes.cjs`: the storage boxes at the set-up area: shut, a glider coming out, one set up and all three, from where you stand and from the air, with the button's words and the draw calls at each stop, on any graphics level.
- `great-day.cjs`: the great flying day at the seconds you give it, as you see it or from beside each pilot (`side`), on any graphics level, on a computer, or a phone held sideways (`phone`) or upright (`tall`).
- `day-light.cjs`: the light of a Full day: the same view at every hour you give it, from the set-up area, toward the sun, back at the cliff or over the valley, on any graphics level (docs/FULL-DAY.md).
- `crash-fall.cjs`: a glider that hits a cliff, a tree or a house in the air, until it lies still, as sheets of small pictures (`src/render/crash-fall.js`).
- `comps.cjs`: the competitions: the page's choices, a 14-day competition across the change of site, END, an injury before the change, the 5- and 7-day task lists, and competitions saved by an older build (`old`, run on its own).

## Look at the new feature

Write a short script for what changed. The pieces are in `look.cjs` (launch, land, freeFlight) and `playtest.cjs`:

```js
const { start } = require('./playtest.cjs'),
  { launch, land } = require('./look.cjs');
(async () => {
  const P = start({ root: '../game', out: 'pictures', saved: { windLevel: 1 } });
  P.tick(0.5); // let the game run, in seconds
  await P.click('COMPETITION'); // press a button by its words
  await P.click('START');
  console.log(launch(P)); // 'flying', or what went wrong
  P.hold('ArrowLeft', 2); // hold a key for 2 s
  P.shot('turn'); // the player's own view
  P.shot('from-the-side', { at: [5, 0, 0], look: [0, -1, 0] }); // right, up, ahead of the pilot, in metres
  console.log(P.screenText('#hud')); // the words on the screen
})();
```

- `P.run("skipToFinal()")` runs any code in the game's scope. That one is the DEV screen's jump to the final approach, which saves a long flight.
- `P.tick(60, "S.agl < 14")` runs until something is true, for 60 s at most.
- `gfx: 'full'` in `start()` gives the PC graphics instead of the phone's; with it `level: 'max'`, `'ultra'`, `'high'` or `'low'` picks the graphics level. Ultra and Max take a second or more a picture, and the first one on Max most of a minute.
- `storage: { 'comp.v1': {...} }` in `start()` puts localStorage keys in place before the game loads (saved competitions use raw keys; `saved` adds the game's `groundhorny.` prefix).
- One game per run: the page's scripts share Node's global scope, so a second `start()` in the same run does not give a clean game.
- `S.agl` is measured from 1.9 m under the hang point, not from the feet. The upright pilot's soles are about 2.7 m under it.

## What it can't show

- The menus, buttons and instruments are not in the pictures. `screenText()` reads their words and leaves out what is hidden, but not where they sit or whether they overlap.
- Touch, tilt, vibration, sound, full screen and controllers.
- The phone's still menu and its loading at launch: here the world always loads with the page (`tests/phone-menu.cjs` tests those).
- Speed. Time is simulated, so frame rates need a real device.
- Without `level: 'ultra'` or `'max'`, the PC's logarithmic depth and WebGL 2. Small flicker at long range, and the ripples in the shadow on the ramp and the grass, may look different on a real screen.
- The weather, clouds and other pilots can differ a little between two builds even with the same seed, so compare builds by eye, not pixel by pixel.
