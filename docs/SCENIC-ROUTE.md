# Cloud Nine

A calm game mode, built on the night of 31 December 2026 as the opposite of Golden Hour: **golf with a hang glider.** Nine short holes
round Lookout's valley. No clock, no crash, nothing to fear. This file is the design and the contract between the files of the mode. It
changes through the night; the newest push of `claude/project-thread-l03en4` is the truth.

## The game in one minute

- **A round is nine holes**, 2 to 3 minutes each, and moves through one summer day: hole 1 in the morning, hole 9 in the evening light.
- **A hole** opens with a slow flyover from the tee to the green. Then you glide. The green is a real field with a windsock for a pin.
- **Clouds mark the thermals.** Flying through one holds you up. A tap inside one rides it up to its cloud, and **that is a stroke**.
- **The landing is a stroke too**: on the cup (8 m from the pin) the landing costs 1, on the green (32 m) 2, on the apron (85 m) 3. Anywhere
  else a breeze carries you back up short of the green (a drop, one stroke more) and you try the landing again.
- **Par** = the climbs a hole is laid out for + 2. Birdie, eagle, hole in one: a golfer's words.
- **A ring on the ground shows where your glide ends**, like a golf game's aim line. Steer to move it sideways, pull in to bring it closer.
  Put the ring on the pin.
- **The glider is your club**: the Falcon comes down steep and lands on a dime, the racing wings carry further and float past the pin.
- **It can't go wrong.** No stall, no spin, no crash: whatever the glider touches, it is set down softly. A hole is picked up at 4 over par.

## Files

All of the mode lives in `src/nine/` (plus the sound file). Classic scripts, each one function `(() => { ... })()`, three.js r128, no modules,
no build step. Everything hangs on **`SW.nine`** (short `N` inside the files).

| File | Owner | What it does |
| --- | --- | --- |
| `core.js` | lead | The balance (`N.cfg`), the bag of gliders, the save, the events (`N.on`, `N.emit`), the phases |
| `courses/*.js` | lead | A course: `SW.nine.addCourse({...})`. `courses/lookout.js` is Lookout Links |
| `air.js` | lead | The mode's own sky: the hour's light, a low cloud base, a cloud over every thermal, the lift under it |
| `flight.js` | lead | Soft hands (no stall), the ride up a thermal on rails, the landing, the set-down instead of a crash, where the glide reaches |
| `rules.js` | lead | The round, hole by hole: flyover, tee off, strokes, landing zones, drops, the card |
| `view.js` | lead | The cameras: the flyover, the ride seen from outside, the look at the pin after a landing |
| `hud.js`, `nine.css` | lead | The screens: title, hole card, HUD, result, scorecard |
| `boot.js` | lead | The tile on the home page; in and out of the mode |
| `fx/*.js` | effects thread | Everything drawn in the 3D world for the mode, under `SW.nineFx` (see below) |
| `src/audio/calm-sound.js` | sound thread | `SW.calmSound`: the mode's music, birdsong and chimes |

Hooks in the game's own files, one line each: `app/main-loop.js` (`SW.nine.touch()` before the game's landing and crash checks,
`SW.nine.frame()` before the picture is drawn), `sim/launch.js` (`SW.nine.tapped()` first in `launchTap`), `audio/music.js` (the recorded
music rests while `SW.calmSound.on`).

Rules for every helper file: new files only (tell the lead which `<script>` tags to add, in order); the header and comment style of
`docs/CODE-STANDARD.md`; Prettier 3 with the repo's `.prettierrc.json`; one name on `SW`, no other globals; nothing fetched from the
internet at run time; any asset file goes under `src/`; never touch the Arcade's shared files (`arcade/index.html` lists them). A file must
load without error when the mode has never been opened, and under the Node test harness (`tests/harness.cjs` runs every script with
stand-ins for the browser).

## What the game gives you

Units: metres, seconds, m/s, radians. `y` is up, heights are above sea level. Lookout's frame: the ramp is at (0, 617, −83) and looks along
**−z** over the valley; **+x** runs along the ridge; the landing field is at about (8, 207, −1545). The breeze is light and blows up the
ridge (toward +z). Cloud base is `SW.nine.air.base()`, about 707 m: the clouds are low, close over the mountain top.

- `SW.engine.scene`, `SW.engine.camera` (three.js r128), `SW.engine.groundAt(x, z)`, `SW.engine.treeClear(vec3)`.
- The glider: global `S` (`S.pos` Vector3, `S.q` Quaternion, `S.vdir` unit Vector3, `S.v` airspeed m/s, `S.agl` m over the ground) and the
  model `glider` (a `THREE.Group`, +x right, +y up, −z forward; half span in the global `SPAN`, about 5 m).
- The wind at a place: `windHere(vec3, out)` writes `out.x`, `out.z` (m/s, where the air goes) and `out.speed`.
- The hour: `SW.nine.hole.hour` (24 h). The game's own sun and light follow it.
- Graphics level: `SW.gfx.level()` is `'max' | 'ultra' | 'high' | 'low'` (`low` is the phone). PC high end comes first. Ultra and Max draw
  in high dynamic range with a glow pass, and any `ShaderMaterial` needs three.js's logdepthbuf chunks there.

### The mode's state

```
SW.nine.phase     'off' | 'title' | 'flyover' | 'fly' | 'climb' | 'down' | 'drop' | 'score' | 'card'      SW.nine.active = not 'off'
SW.nine.cfg.land  { cup: 8, green: 32, apron: 85 }  m from the pin
SW.nine.round     { course, i (hole index), strokes: [], pins: [], glider }
SW.nine.hole      {
  n (1..9), par, hour, def (the course's entry: name, line, ...),
  tee   { x, y, z }          where the glider starts, in the air
  green { x, y, z }          the pin; y is the ground there
  len                        m, tee to pin
  climbs, drops              strokes so far = climbs + drops
  inside                     the thermal whose air the glider is in, or null
  thermal                    the thermal being ridden, or null
  canRide                    a tap would start a ride now
  reach { x, y, z, d, far }  where the glide ends on the ground; far: it never came down
  reaches                    the glide gets to the green
  spare                      m of height over what the glide to the pin needs
  dist                       m to the pin
  touch { zone, dist, soft, at: { x, y, z } }    after touchdown. zone: 'cup' | 'green' | 'apron' | 'rough' | 'trees'
  result { strokes, par, rel, name, dist, pickedUp, bestHole, bestPin }   after the hole
  t                          s of real time in this phase
}
SW.nine.air.thermals   [{ x, z, r, climb, y0 (the ground under it), top (m above sea level), k (0..1, grown in) }]
```

### The events (`SW.nine.on(name, fn)`)

| Event | Carries | When |
| --- | --- | --- |
| `phase` | `{ from, to }` | the mode's phase changed |
| `roundStart` | `{ course }` | a round begins |
| `holeStart` | `{ hole, n }` | the flyover of a hole begins: the green, the tee and the thermals are set |
| `teeOff` | `{ hole, n }` | the player has the wing |
| `thermalIn`, `thermalOut` | `{ thermal }` | flew into, out of, the air of a thermal |
| `climbStart` | `{ thermal, strokes }` | a ride begins: that is a stroke |
| `climbEnd` | `{ thermal, topped }` | topped: it went all the way up to its cloud |
| `reach` | `{ on }` | the glide now reaches the green, or no longer does |
| `touch` | `{ zone, dist, soft }` | touched down; `soft` 0..1 |
| `drop` | `{ strokes }` | came down off the green: carried back up |
| `holeEnd` | `{ hole, n, strokes, par, rel, name, dist }` | the hole is over |
| `roundEnd` | `{ total, par, rel, best }` | the card |
| `frame` | `{ dt, gdt, t }` | every picture: real s, game s, s since the page opened |
| `toast` | `{ text }` | a line for the HUD |

Listeners must not throw (one that does is reported once in `SW.nine.errors`).

To try it: `SW.nine.rules.startRound('lookout')` in the console starts a round; `SW.nine.rules.startHole(i)` jumps to a hole.

## For the effects thread (`src/nine/fx/`, `SW.nineFx`)

You own everything under `src/nine/fx/`, including the wiring: a last file, `fx/stage.js`, that listens to the events above, builds your
pieces on `holeStart`, updates them on `frame`, and clears them when the phase goes to `'off'`. The look is the opposite of Golden Hour:
**quiet, natural, a real place on a nice day.** Nothing glows like a video game; a golfer should feel at home. Wanted, most needed first:

1. **The green.** Round the pin, on the real ground: the cup (a small white ring, r 8), the green (mown turf a shade lighter, a clean edge,
   r 32) and the apron (a soft outer ring, r 85). It must follow the ground's height, read from 2 km away at a low angle, and look mown,
   not painted. **The pin**: a pole about 9 m high with a real windsock, orange and white, that swings with `windHere` at the pin. And one
   quiet way to find the green from 3 km: a tall thin shaft of soft light, or a high pennant; your call, as long as it stays calm.
2. **The reach ring** at `hole.reach`: a soft ring on the ground, about 14 m across the hole, where the glide ends. Warm gold while
   `hole.reaches`, pale otherwise; hidden while `hole.reach.far` or the phase is not `fly` or `climb`. It moves every frame, so ease it. A
   faint dotted line from under the glider to it helps at height.
3. **The thermals** (`SW.nine.air.thermals`): make the lift visible without hiding the view. A soft column of slowly rising motes or
   seeds from `y0 + 40` to `top`, radius `r`, that reads from 2 km; a few hawks circling in it. Livelier while `hole.inside === t`, and a
   clear, lovely rising while `hole.thermal === t` (the ride lasts some 10 to 15 s and is the mode's "watch the ball fly" moment).
4. **Touchdown** (`touch`): a soft puff at the feet. On the cup, green or apron: a thin tape on the ground from the landing spot to the
   pin while the phase is `down` and `score`, as a golf broadcast measures a shot.
5. **The result** (`holeEnd`): by `rel`. Par: nothing. Birdie or better: something small and alive (birds lifting off the trees by the
   green, seeds drifting up). A hole in one (`strokes === 1`): the biggest, still gentle.
6. **The drop** (`drop`): a visible breath of wind, leaves in it, that lifts the glider. The lead moves the glider after 1.6 s.
7. **Life in the valley**: chimney smoke, birds, mist wisps on the morning holes (`hole.hour < 10`), fireflies and a few lit windows or
   lanterns near the green on the evening holes (`hole.hour > 18.5`).

Everything must look right from 9 AM to 7:30 PM on Ultra and Max, and stay cheap on `low`. Budget: under 1 ms of script a frame and about
40 draw calls.

## Status

- 05:45 UTC: the files of the lead are written and are being run for the first time. The first two holes exist.
