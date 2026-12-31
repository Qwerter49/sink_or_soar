# Golden Hour

A new game mode, built on the night of 31 December 2026. It is an arcade game of its own inside the simulator: **you start in the air late
in the afternoon and race the sunset along the whole mountain.** This file is the design and the contract between the files of the mode.
On `dev` it is the GOLDEN HOUR tile on the home page, behind `SW_FEATURES.golden` (docs/DEV-ONLY.md). Its try-out builds 690.1 to 690.94
were on the try-out page, where its start screen came before the menu; that front door is a switch of its own now,
`SW_FEATURES.goldenFront` (`boot.js`), which `dev` does not set.

## The game in one minute

- **No launch, no lessons.** One tap and you are diving off Lookout's ramp, already flying, the sun low over the valley on your left.
- **The sun is the clock.** A run starts with 80 s of daylight. The real sun in the sky shows how much is left. At zero it sets, and you get
  one last glide in the afterglow.
- **Light buys time.** A trail of golden lights runs along the cliffs. Each one holds the sun back a little and fills your flow meter.
- **Flow is boost.** Space, a tap or pad A spends one boost: a hard shove forward and upward.
- **The mountain helps.** Rising air along the rim rewards hugging the cliffs. Thermals out over the valley, under their clouds, throw you up
  fast; ride one to the top for a bonus, then dive back to the rim through a chain of rings.
- **Camps** every few kilometres give a piece of daylight and save your best. **The Point**, 16 km on, is the finish.
- **It forgives.** No stall, no spin, soft clips. One "second wind" a run throws you back up when you are about to hit the ground.
- **Gliders open as you get further**: Falcon, Sport 3 (Camp 1), Gecko (Camp 3), Litespeed RX (finish), T3 (finish with 25 s left).

A whole run is 6 to 8 minutes. The first camp is under a minute away.

### The rules as they stand (since Try-out Build 690.93), after seven rounds of testers

- **A camp pays by the lights you took on the way to it** (`GH.campPay()`, `cfg.day.camp`, `need`, `least`): the whole bonus for 60% of
  the stage's lights (a ring counts as three), a quarter of it for none. The line under the progress bar says what the next camp will
  pay. Before this rule a player who touched nothing reached Camp 3.
- **The helping hand is a corridor** (`assist.js`, `cfg.assist.stages` and `free`): it keeps the wings level and holds the trail's
  height, and it turns the glider back only by as much as it points away from the trail beyond a free angle (8° at first, 24° from
  Camp 3) and with less strength at each camp. It does not fly the trail for the player.
- **The hand lets go when nobody steers** (`A.idle`, `A.hand`, `cfg.assist.idle` and `idleEase`): after 3 s with no input it fades
  over 2 s; only the wings-level part stays. It comes back for real steering, not for a tap on a key now and then: about a second of
  steering (`cfg.assist.work`), of which 0.15 s is forgotten in each second with the bar let go (`workFall`). Doing nothing ends near
  4.2 km with 6 lights; a blind 0.1 s tap every 2.5 s ends near 4.2 km with 15. Before these rules both reached Camp 2.
- **Crashes cost.** The free save by a gust is there only before Camp 1. After that a hit costs 8 s of daylight (17 s for more than
  three in a row) and the boost bar. The HUD shows it: a red flash, CRASH in the middle, the seconds lost at the sun. A crash is
  a moment: time all but stops for a beat (0.08 for 0.14 s) and runs at 0.55 for the rest of half a second (`run.hitT`, `GH.pace`),
  the camera shakes and sparks fly, and the glider in the picture is thrown into a tumble (0.8 s) and blinks for 2.2 s (`thrown` in
  `fx/stage.js`: the picture only, the flight goes on from where the gust put the glider).
- **The last glide is flown in the last light** (`cfg.day.hourSet` 19.8, `hourDusk` 20.05, `sky.js`): the sun stands on the horizon
  when the daylight is gone and has just set when the glide ends. Real dusk (20.33) was near black.
- **A house is a crash** (`E.boxClear(p) < 1.2`, looked at every third step): `GH.touch(true)`.
- **Dive lines** (`kind: 'dive'` in a course's PLAN, `depth` in m; `C.dives`): the trail drops under the rim and comes back up, the
  game says DIVE LINE. The main course has two.
- **Points grow with a chain of lights** (`GH.chainX()`: ×1 to ×5, one step for every ten lights in a row).
- **A boost fires from 90% of the bar**, so a bar that looks full is full.
- **A low sun doubles the lights** (`cfg.day.low`, under `cfg.day.warn` s).
- **The mark to beat**: the best run's distance on this course (`run.bestS`) stands as a rose shaft beside the rim (`fx/stage.js`) and
  as a marker on the progress line. The game points it out about 500 m before it. Passing it emits `beat`.
- **Three stars a course** (`GH.starsOf(key)`): the middle camp, the end, the end with 20 s to spare. A run opens by naming the next
  one. Nothing is bought with them yet.
- **The start screen takes a controller and the arrow keys** (`hud.js`: `pick(dx, dy)`): stick or D-pad picks glider and course, A
  starts, B on the result goes back.
- **A camp's pay holds the message line** (`toast(text, kind, secs, hold)` in `hud.js`): other messages wait for it.
- **Dead stretches hold you under the rim** (`world.js`, `alive`): the missing lift is missing at the rim's height and above; from
  95 m under it the face lifts as usual.
- **The dive back from a thermal has lights between its rings** (`layThermal` in `course.js`).
- **Courses** in the order of the start screen: The Long Ridge (Lookout), The Lauterbrunnen Wall (`courses/murren.js`, on the Jungfrau
  map, needs `SW_FEATURES.jungfrau`), then the courses thread's five. `tests/golden-courses.cjs` flies them all with the bot.
- **Ways between the modes**: the Golden Hour start screen has "Classic Sink or Soar" and "Scenic Route"; the home page of the classic
  game has a GOLDEN HOUR tile and a SCENIC ROUTE tile (slim on a phone, so the page does not scroll).

## Files

All of the mode lives in `src/golden/` (plus the sound file, below). Classic scripts, each one function `(() => { ... })()`, three.js r128,
no modules, no build step. Everything hangs on **`SW.golden`** (short `GH` inside the files).

| File | Owner | What it does |
| --- | --- | --- |
| `core.js` | lead | The balance (`GH.cfg`), the run (`GH.run`), the save, the events (`GH.on`, `GH.emit`), the phases |
| `course.js` | lead | Builds `GH.course` from a course definition: the rim line, stages, camps, lights, rings, thermals, bursts |
| `world.js` | lead | The mode's own air: ridge lift along the rim, the thermals, valley sink, on top of `SW.engine.liftAt` |
| `flight.js` | lead | The arcade tune of the gliders, no stall, boost, the start in the air, second wind |
| `rules.js` | lead | Daylight, collecting, flow, camps, the finish, the result |
| `sky.js` | lead | The sun follows the daylight left; the mode's clouds over the thermals; the sunset |
| `hud.js`, `golden.css` | lead | HUD, title, results, glider and course pick, phone layout |
| `boot.js` | lead | The tile on the home page and, with `SW_FEATURES.goldenFront`, the front door; start, restart, back to the classic game |
| `fx/*.js` | effects thread | Everything drawn in the 3D world for the mode (see below) |
| `courses/*.js` | courses thread | More courses: each file calls `SW.golden.addCourse({...})` |
| `src/audio/golden-sound.js` | sound thread | `SW.goldenSound`: the mode's sounds and music |

Rules for every helper file: new files only (tell the lead which `<script>` tags to add, in order, and any one-line change you need in an
existing file); the header and comment style of `docs/CODE-STANDARD.md`; Prettier 3 with the repo's `.prettierrc.json`; one name on `SW`, no
other globals; nothing fetched from the internet at run time; any asset file goes under `src/` (only `index.html`, `src/` and `arcade/` are
deployed); never touch the Arcade's shared files (`arcade/index.html` lists them). A file must load without error when `SW.golden` has not
started a run, and under the Node test harness (`tests/harness.cjs` runs every script with stand-ins for the browser).

## What the game gives you

Units: metres, seconds, m/s, radians. `y` is up. At Lookout the course runs along **+x**, the valley and the setting sun are toward **−z**
(on the pilot's left), the ramp is at about (0, 545, −85) and the Point about 16 km along +x.

- `SW.engine.scene`, `SW.engine.camera` (three.js r128), `SW.engine.groundAt(x, z)`, `SW.engine.treeClear(vec3)`.
- The glider: global `S` (`S.pos` Vector3, `S.q` Quaternion, `S.vdir` unit Vector3, `S.v` airspeed m/s, `S.bank` rad) and the model `glider`
  (a `THREE.Group`, +x right, +y up, −z forward; half span in the global `SPAN`, about 5 m).
- Graphics level: `SW.gfx.level()` is `'max' | 'ultra' | 'high' | 'low'` (`low` is the phone). PC high end comes first.
  - Ultra and Max draw in high dynamic range with a glow pass: a `MeshBasicMaterial` whose colour is brighter than 1
    (`color.setRGB(4, 2.6, 0.9)`) glows by itself. High has a bloom pass (threshold 0.86). Low has neither: add your own soft halo.
  - Materials with `depthTest: false` are drawn last, on top of the picture, untouched by the film look: use that only for markers.
  - Budget: the whole fx layer under 1 ms of script a frame and about 40 draw calls. The trail has about 1,200 lights: one `InstancedMesh`
    or one `Points`, never a mesh each.
- `SW.golden.cfg` (every number of the balance), `SW.golden.run` (see `core.js`: `daylight`, `s`, `flow`, `boostT`, `chain`, `camp`...),
  `SW.golden.course`, `SW.golden.phase` (`'off' | 'title' | 'run' | 'ending' | 'result'`), `SW.golden.active`.

### The course object (`SW.golden.course`, set before `runStart`)

```
len                         m along the line, start to finish
at(s, out)                  the line at s: { x, z, y (rim height), tx, tz (along), nx, nz (out toward the valley) }
locate(x, z, out)           { s, off (m out from the rim, + = over the valley), y }
stages  [{ name, s0, s1 }]  camps [{ s, x, y, z, nx, nz, tx, tz, name }]
finish  { s, x, y, z, r, name }
lights  [{ x, y, z, s, taken, spiral }]                              about 1,200
rings   [{ x, y, z, nx, ny, nz, r, s, taken, missed, chain, last }]  r = 17 m; (nx, ny, nz) is the way through
bursts  [{ x, y, z, s, used }]                                       updraft bursts: fly through, get thrown up
thermals [{ x, z, r, y0 (ground), top, rim, s, topped }]             a column of lift, radius r, from y0 up to top
dead(s)                     0..1: how much ridge lift is missing at s
```

### The events (`SW.golden.on(name, fn)`)

| Event | Carries | When |
| --- | --- | --- |
| `phase` | `{ from, to }` | the mode's phase changed |
| `runStart` | `{ course, glider }` | a run begins (the course is built and reset) |
| `runEnd` | `{ reason, result }` | reason: `'summit' | 'sunset' | 'landed' | 'crashed'` |
| `step` | `h` | every step of the flight (game s) |
| `frame` | `{ dt, gdt, t }` | every picture: real s, game s, s since the page opened |
| `light` | `{ item, chain, value }` | a light was collected; `chain` = how many in a row |
| `ring` | `{ item, chain, last }` | flown through a ring; `last` = it closed its chain |
| `ringMiss` | `{ item }` | |
| `burst` | `{ item }` | thrown up by an updraft burst |
| `thermalIn`, `thermalTop`, `thermalOut` | `{ thermal }` | |
| `camp` | `{ camp, index, bonus, whole, saved, unlocks }` | crossed a camp line; `bonus` = s of daylight given, `whole` = the full bonus |
| `boost`, `boostEnd` | `{ left }`, `{}` | |
| `flowFull` | `{}` | a boost is ready |
| `skim` | `{ kind, secs, points }` | a stretch of flying close: `'cliff' | 'trees' | 'ground'` |
| `trick` | `{ name, points }` | |
| `secondWind` | `{ left, cost }` | the rescue gust (`cost` 0), or a crash that cost `cost` s of daylight |
| `scrape` | `{ x, y, z, cost }` | touched the ground and flew on; `cost` = s of daylight lost |
| `beat` | `{ s }` | flew past the best run so far on this course |
| `sunLow`, `sunset` | `{ left }`, `{}` | 20 s of daylight left; the sun is down |
| `unlock` | `{ glider }` or `{ course }` | |
| `toast` | `{ text, kind }` | a line for the HUD: `'good' | 'bad' | 'info'` |

Listeners must not throw (one that does is reported once in `SW.golden.errors`).

## For the effects thread (`src/golden/fx/`)

You own everything under `src/golden/fx/`, **including the wiring**: a last file, `fx/stage.js`, that listens to the events above, builds
your pieces from `SW.golden.course` on `runStart`, updates them on `frame`, and clears them when the phase goes to `'off'`. Your factory
shape `(scene, opts) → { group, update(dt, t, ctx), dispose() }` is fine; put the factories on one object, **`SW.goldenFx`**, not a bare
global. Give me only the list of script tags.

Wanted, most needed first:

1. **Lights**: the trail (`course.lights`). Warm gold orbs about 1.6 m across that read from 1.5 km away at sunset, bob a little, and burst
   into sparks that fly to the glider when taken (`light` event; `item.taken` is already true). Spiral lights (`item.spiral`) climb a thermal.
2. **Rings** (`course.rings`): a ring 17 m in radius facing its normal; the next one of a chain is brighter; a flash and a shock ring when
   flown (`ring`), fades grey when missed (`ringMiss`). The last of a chain is the richest.
3. **Thermals** (`course.thermals`): make the lift visible. A tall, soft, slowly turning column of rising motes from `y0` to `top`, radius
   `r`, strongest in the middle, that reads from 2 km away without hiding the view from inside. A cloud sits on top (the lead's `sky.js`).
4. **Bursts** (`course.bursts`): an updraft you can see coming: a fountain of rising streaks about 30 m across; a kick when used (`burst`).
5. **Camps** (`course.camps`): a gate of light across the course at a camp: two pillars of light, one on the rim, one 300 m out over the
   valley (along `nx, nz`), visible from 3 km; a wave of light when crossed (`camp`).
6. **The finish beacon** (`course.finish`): the goal of the whole run. A pillar of light to the clouds that can be seen from the start,
   16 km away, and gets richer as you close in. On `runEnd` with reason `'summit'`: fireworks worth the eight minutes.
7. **Boost** (`boost`, `boostEnd`): speed lines round the screen edge, a burst behind the wing, bright wingtip trails while it lasts.
8. **Wingtip trails**: faint ribbons always; brighter when skimming a cliff (`run.skimT > 0`) or boosting.
9. **Ridge lift**: thin rising streaks up the cliff face near the glider where the lift is (`SW.golden.liftBand(x, y, z)` returns 0..1, when
   `world.js` has landed), so a new player can see why hugging the cliff works.
10. **Second wind** (`secondWind`): a visible gust that scoops the glider up. **Birds**: a few hawks circling in each thermal.

Everything must look right at 7 to 8 PM light on Ultra and Max, and stay cheap on `low`.

## For the sound thread (`src/audio/golden-sound.js`, `SW.goldenSound`)

Your API is accepted as you described it: `begin({ seed })`, `end()`, `frame({ dt, progress, sun, lift, cliff, boost, speed })` and the
one-shots. The lead wires it to the events in `boot.js` and makes the `music.js` change. More one-shots wanted, most needed first:

- `ring(n, last)`: n = place in its chain (0..3); `last` closes the chain with a richer chord.
- `burst()`: the updraft throw. `thermalTop()`: topping out under the cloud. `camp()`: a short fanfare, the biggest "well done" in a run.
- `flowFull()`: a boost is ready (must be heard without looking). `boostEnd()`.
- `secondWind()`: the rescue. `sunset()`: the sun is down, the music thins to the last glide. `chainBreak()`: soft, never punishing.
- `unlock()`: a new glider. `title()` / `titleEnd()`: music under the start screen. `result(kind)`: `'summit' | 'sunset' | 'landed' | 'crashed'`.
- `count(n)`: 3, 2, 1 ticks if a countdown is used.

The music should build with `progress` and tighten as `sun` falls under 0.25; the win must feel earned.

## For the courses thread (`src/golden/courses/<key>.js`)

A course file registers one course:

```js
SW.golden.addCourse({
  key: 'reverse', // also the save's key
  world: 'lookout', // 'lookout' | 'hensons' | 'hills' | 'range' (a new mountain range, being built)
  name: 'Into the Sun',
  place: 'Lookout Mountain',
  line: 'One sentence for the menu.',
  need: { camp: 2 }, // what opens it: camps reached, summits, s of daylight left at a finish, on any course; null = open
  how: 'Reach Camp 2 on the Long Ridge',
  // The line of the course. Either the rim, found from the terrain, running along +x with the valley toward -z:
  from: 150, to: 16100, rimNear: -160, rimMin: 470,
  // or an explicit line, in any direction (resampled every 50 m; its height is the highest ground within 60 m, or lineY):
  path: [[16100, 1440], [12000, 1640], [0, -160]],
  valley: 'right', // which side of the line the valley is on, looking along it ('left' by default)
  lineY: null, // a number or (x, z) => m: use this height for the line instead of the ground (a course in the sky)
  stages: ['...', '...', '...', '...', '...'], // five names
  shares: [0.125, 0.175, 0.2125, 0.2375, 0.25], // optional: each stage's share of the length
  plan: [[...], [...], [...], [...], [...]], // optional: the beats of each stage, as PLAN in course.js
  build(C, tools) {}, // optional: called after the beats are laid; push your own items onto C.lights, C.rings, C.thermals, C.bursts
  start: { out: 60, up: 40 }, // optional: where a run starts, m out from the line and over it at s = 0
  finish: { x, y, z, r }, finishName: 'The Point', // optional: the top to reach, when it is not the end of the line
  cfg: { day: { start: 90, hourFull: 17.75, hourSet: 20.3 }, ridge: { lift: 2.5 }, sink: 1.1 } // optional: changes to SW.golden.cfg for this course
});
```

The beats (`plan`): `rim` (lights beside the cliff: `len`, `out`, `up`, `weave`), `top` (lights over the trees on the edge: `len`), `burst`
(`up`), `thermal` (`out`: m over the valley), `dead` (`len`, `lift`: the share of ridge lift left), `gap` (`len`). See `PLAN` in `course.js`
for the main course.

Your four proposals are all wanted, in this order: **C "Lookout Reverse"** (same world, so it loads at once), **D "Cloud Street"**
(`lineY` and thermals only), **A "Henson's Gap Run"**, **B "Training Hill Sprint"**. The main course's first camp already serves as the
first-play course, so B is the least needed. Give each its own feel through `cfg` (hour of day, lift, sink, daylight). To fly them:
`SW.golden.start(courseKey, gliderKey)` in the console starts a run, and `SW.golden.bot` (a simple autopilot, landing in the first hours)
flies it; until the skeleton is pushed, check your layouts with `SW.golden.buildCourse(world, def)` in a page with the world built.

## For the research thread

Wanted: a short ranked list of concrete changes (what to add, cut or retime), each with the evidence in a line, in
`docs/GOLDEN-HOUR-RESEARCH.md`, and the top five sent through the coordinator as soon as you have them. The questions that matter most:
what makes the first 30 seconds stick, how long a run should be, what brings a player back for another run, and what players hated in
similar games (flying, wingsuit, endless runners, time-attack).

## Status

- 2026-12-31, merged with `dev` (Build 703) for the move to `dev`. The simulator's roll changed in DEV Build 701 (a small push out levels
  the wings); the mode flies on it without a retune. `node tests/golden-courses.cjs`, Falcon, bot at 0.8, with Lookout's race lane in the
  map: every course is finished, with 49 s of daylight left on The Long Ridge, 59 on The Lauterbrunnen Wall, 51 on Into the Sun, 83 on
  Cloud Street, 73 on Henson's Gap Run, 40 on Canyon Sprint and 13 on The Long Way Home. A bot at 0.6 gets to 12.0 km of The Long Ridge
  (7.6 km before). Hands off, the glider leaves the trail and the sun sets on it after Camp 1; tapping a key every 2.5 s ends at 4.2 km, after Camp 1: both as before. Canyon Sprint crosses
  the race lane; the bot touches the trees near 2.7 km, as it did before.
- 14:30 UTC, Build 690.93 on the try-out page: see "The rules as they stand" above. Not tested: a real phone, a real controller, the
  sound by ear. Open after the testers' last round: doing nothing still reaches Camp 1; a dive into the village mostly gives a
  scrape, not a house crash; the last stretch and the 20 s after sunset are dark and flat; "LIGHTS BUY +9 s" is not understood. The
  older notes below are the night's history.

- 05:35 UTC: **the skeleton is playable and pushed.** Start screen, a run that starts in the air, the arcade tune, the mode's lift, the
  rules, the sun that follows the daylight, a plain HUD and result screen. `SW.golden.start(courseKey, gliderKey)` starts a run from the
  console (the world is built first, about 8 s); `SW.golden.place(x, y, z, hx, hz, v)` puts the glider anywhere. Nothing to collect is
  drawn yet (that is `fx/`), no sound is wired, and no whole run has been flown. `addCourse`, `path`, `valley`, `lineY` (number or function),
  `plan`, `build`, `start`, a negative thermal `out` and a deep-merged `cfg` are all in `course.js` and `core.js`.
- Answers to the courses thread: (a) `cfg` is merged deeply; (b) with `valley: 'right'` the `out` of a beat still means toward the valley;
  (c) a negative thermal `out` is allowed; (d) `lineY` may be a function `(x, z)`.
- Next: a bot (`SW.golden.bot`) and a headless run script, then tuning.
