# Scenic Route: the calm mode

A slow day out in the sky. The opposite of Golden Hour: no clock, no crash, nothing to beat. It has the feel that people like in golf
games (relaxing music, a calm way of playing, no rapid button presses, planning things out, enjoying the view) and nothing of golf itself:
no holes, strokes, par or scorecards, in rules, words or looks. Jay asked for exactly that on 2026-12-31.

Branch `claude/project-thread-l03en4`. On `dev` it is the SCENIC ROUTE tile on the home page, behind `SW_FEATURES.scenic` (docs/DEV-ONLY.md;
`src/scenic/boot.js`: without the switch there is no tile and no way in). Everything is in `src/scenic/`, `SW.scenic` in code (`N` below). Sound: `SW.calmSound`
(`src/audio/calm-sound.js`). Things drawn in the world: `SW.scenicFx` (`src/scenic/fx/`).

## The game in one minute

- A **trip** is one day out on a **route** (Lookout Valley), flown in **legs**. Each leg ends on a landing **field**: a chalk spot to
  land on, with a windsock to one side.
- Every leg starts with the glider circling level at the top of a cloud. That is the **look around**: the camera stands behind the circle,
  and a mark over every other cloud of the leg and over the field says how far it is and whether the glider in hand reaches it. There is
  no hurry. Left and right look from place to place; one tap or Space sets off to the place looked at. Marks show only for places in
  the picture; a chip at each edge counts the ones to that side.
- The **clouds differ**, and that is the choice of a leg. A small low cloud stands over each sight: the glide to it comes in low over the
  sight, and from its low top the field is often one more cloud away. A tall cloud carries far: from its top the field is in reach. The
  panel says for the place looked at what is seen there, how high it lifts, and what is in reach from its top. No pick is a dead end,
  with any glider, and none costs anything but a little of the afternoon.
- The glider **follows the line** to that place by itself. A hand on the bar has the glider at once, to fly anywhere; let go and it goes
  back to the line. Under the cloud that was picked it starts to circle up by itself. In any other cloud a tap does that.
- At the top (or at a tap: "high enough") it is the look around again, from there. While the glider flies itself on a long glide, time
  passes twice as fast (`cfg.follow.pace`); a hand on the bar, a close look and the way in to a place run at the game's own speed.
- Picked the field: the glider stays high over the hills, comes down late, and flies the last 350 m down a steady slope to the spot
  (steeper where trees stand under the way in), where it goes upright, flares and sets down slowly. Too high for that, it circles down
  over the field first. A hand on the bar may land it anywhere on the field instead.
- Touching down anywhere else, in the trees too, costs nothing: a breeze carries the glider back up to the cloud it came from.
- The legs run through one day, from the morning to the evening. **Sights** (a barn, a pond, a balloon, a camp, a chapel, a tower) are
  found only from close and low (`cfg.sight`), which is what the small clouds over them are for. When the glider that flies itself comes
  to one, the camera leaves it for a **close look** at the sight, a low look from the air (6.5 s; a hand on the bar ends it), and the sight goes in the
  **journal**. The journal page at the end of the day lists the fields and the sights. Sights found stay found, and show as a row of
  stamps on the first screen and in the journal; the ones still out there are empty rings. The leg's line at the top counts them.
- The journal keeps **pictures** of the day beside each leg's note: the mode takes one by itself at each close look and after each
  landing, and the player takes their own with the camera button at the top (F on a keyboard) whenever the view is worth it. A tap on a
  print holds it up large. The pictures last as long as the day; nothing of them is saved.
- The glider picked on a leg's card changes what is in reach: the gentle Falcon needs more clouds, the T3 crosses the valley in one glide.
  Beside the card lies a sketch map of the leg to plan by: the clouds, the field, a question mark where a sight is still to be found, and a
  dashed line round everything that one glide reaches in the glider in hand.

## The day at Lookout

Six legs round the valley and home again, about 13.5 km, 15 to 25 minutes hands off. Fields and sights stand on open, level ground.

| Leg | From the cloud by | To | Hour | Way | Sight near the line |
| --- | --- | --- | --- | --- | --- |
| 1 Down from the mountain | the cliff | the landing field | 9:15 AM | 1.1 km, one glide | |
| 2 Along the valley | the landing field | the east meadow | 10:45 AM | 2.3 km, one cloud for the Falcon | the red barn |
| 3 Over to the creek fields | the east meadow | the creek fields | 12:30 PM | 2.3 km, the woods or the pond | the pond |
| 4 Up to the far pasture | the creek fields | the far pasture | 3:00 PM | 1.6 km, one glide | the balloon (a detour east) |
| 5 The long way west | the far pasture | the town meadow | 5:45 PM | 3.2 km, the wind behind | the camp (a detour) |
| 6 Home before dark | the town meadow | the landing field | 7:25 PM | 2.1 km, one glide over the hill | the chapel, the old tower (detours) |

A sight is seen from within 330 m. Each has a cloud of its own close by, since only clouds and the field can be picked.

## Files

| File | What it holds |
| --- | --- |
| `src/scenic/core.js` | `SW.scenic`: every number (`cfg`), the gliders to pick from, the save, the events, the phases |
| `src/scenic/routes/lookout.js` | the route at Lookout: its legs (clouds, field, hour) and its sights |
| `src/scenic/air.js` | the mode's own sky: the hour's light, a low cloud base, one cumulus over every thermal, the lift under it |
| `src/scenic/flight.js` | the calm flight: soft hands, the line, the circle under a cloud, the landing, where the glide reaches |
| `src/scenic/rules.js` | the trip, the legs, the look around, the landing, the journal notes; the three hooks |
| `src/scenic/view.js` | the cameras (flyover, look around, climb, touchdown, journal) and plain stand-in shapes |
| `src/scenic/hud.js`, `scenic.css` | every screen, in the simulator's own journal look |
| `src/scenic/album.js` | the day's pictures: taken by itself at each sight and landing, and by the player with the camera button or F; shown in the journal, kept only in memory |
| `src/scenic/boot.js` | the tile on the home page, the way in and out |
| `src/scenic/fx/*.js` | the field, the line, lift hints, sights, touchdown puff, leaves, dusk, mist (`stage.js` wires them to the events) |
| `src/audio/calm-sound.js` | music, place sounds and effects, all made in code |

## Hooks in the simulator

Four lines, each a no-op unless the mode is on:

- `src/app/main-loop.js`: `SW.scenic.touch()` before the game's own landing and crash; `SW.scenic.frame(dt, gdt, t)` once a picture.
- `src/sim/launch.js`: `SW.scenic.tapped()` first in `launchTap()` (the controller's A).
- `src/audio/music.js`: the recorded music rests while `SW.calmSound.on`.

`album.js` wraps `SW.clips.frame` while a day is on (the call right after each picture is drawn) to copy a picture when one is wanted.
`flight.js` also puts two modes in front of `SW.autopilot.modes` (the circle and the glide) and wraps `SW.autopilot.tapped`, so that a
tap is the mode's own while it is on. `air.js` wraps `SW.engine.liftAt` and sets `SW.day.now` while a trip runs, and puts both back.
`rules.js` borrows a free flight at the route's site and puts back the mode, site, wind, glider and day the menu had picked.
A day that is on has a clock in this game (`ui/setup-area.js` moves it every picture and `modes/full-day.js` writes it into the player's
Full day). The mode's day stands still: `air.js` gives `SW.day.now` numbers that cannot be written over, and makes `SW.fullDay.launch` and
`keepHour` do nothing while a trip runs. Stepped tests do not run that clock, so `tests/scenic.cjs` calls it by hand.

## State and events

`N.active`, `N.phase`: `off`, `title`, `flyover`, `plan`, `fly`, `climb`, `down`, `lift`, `arrive`, `journal`.

`N.leg`: `field {name, x, y, z}`, `thermal` (the cloud being circled under), `target` (what was picked: a thermal or the field), `aim`
(the place looked at while planning: one of `targets`), `targets` (each `{t, kind, name, x, y, z, d, over, ok}`), `reach {x, y, z}` and
`reaches`, `dist`, `clouds`, `sights`, `note`. `N.air.thermals`: each `{kind: 'cloud', x, z, r, top, ground, name}`.
`N.route.sights`: each `{key, kind, name, x, y, z, r}`. `N.trip`: `{route, i, notes, glider}`.

Events (`N.on(name, fn)`): `phase {from, to}`, `dayStart`, `legStart {leg, n}`, `setOff`, `aim {target}`, `go {target}`, `thermalIn`,
`thermalOut`, `climbStart {thermal}`, `top {thermal}`, `climbEnd`, `sight {sight, n, fresh}`, `reach {on}`,
`touch {onField, dist, soft}`, `lift`, `arrive {leg, n, dist, spot, clouds, sights}`, `dayEnd {notes}`, `frame {dt, gdt, t}`, `toast`.
`legStart` fires after `N.leg`, `N.air.thermals` and `N.route.sights` are filled.

## Trying it

The SCENIC ROUTE tile on the home page, or in the console: `SW.scenic.boot.open()`, then `SW.scenic.boot.play(false)`.
`SW.scenic.rules.startLeg(i)` jumps to a leg. Every number of the balance is in `SW.scenic.cfg`.

## Tests

- `node tests/scenic.cjs` (about 3 minutes, needs Playwright with Chromium, not in the GitHub check): the real page on low graphics, stepped by
  hand. The tile, the keys and buttons, hands on and off, a touchdown off the field, the camera button and the journal's pictures and
  stamps, the low glide to a cloud over a sight and the close look, the whole day hands off to the journal (two legs by way of the
  sights, the last by the chapel's cloud, which is come to too high and must still give its close look), the game's clock against the mode's day, the saves, and what leaving puts back.
- `node tests/scenic-fx.cjs`: the things drawn in the world. `node tests/calm-sound.cjs`: the sound's levels.
- No menu scrolls (Jay's rule for phones). Measured by hand, not in a test: after a whole day by way of the sights (six fields, five
  sights, eleven pictures) the journal's content is as tall as its card at 1280x720, 1280x640, 1280x600, 1024x560, 1100x520, 960x500,
  932x430, 844x390, 812x375, 740x360, 667x375, 640x360 and 568x320. The compact layout in scenic.css starts at 540 px of height, a
  tighter one at 340 px. Held upright the game asks for the phone to be turned, and there the journal would scroll.

## Decisions (Claude's, Jay asleep)

- The glider flies itself along the line and the player may take it at any time, so the mode is as hands-off or as hands-on as the player
  likes. Planning is where the choices are.
- Nothing is counted against the player. The journal only keeps what was found, and how close to the spot each landing was.
- After the first round of simulated players (calm 8 of 10, but "the choice has no trade-off", "sights are specks", "a minute of the same
  forest"): the clouds were made to differ, sights are found only from close with the camera going to them, the long middle of a glide
  runs at twice the speed, and the way that needs no thought (the field, or the cloud that reaches it) is the one looked at first. The
  trade is about what one would like to see, never a punishment or a clock.
- The close look is from 10 to 17 m up, not from the ground: the ground is drawn in rings of detail round the glider, which is some
  hundred m away then, and from down on the ground by the sight the rings' seams showed on Ultra as dark flat patches and a striped strip.
- A landing's card shows the leg's pictures as they will lie in the journal (the second round of testers could not find theirs), and
  YOUR JOURNAL on it opens the journal as it stands so far. With a
  day under way, GO ON FROM LEG n is the first screen's main button. The mode's layer is put away while the game's pause menu is open.
- A field's windsock stands beyond the spot and to the right of the way in from the leg's first cloud, on a 14 m pole: ahead of the
  pilot all the way down.
- The glider is set down level: the game's landing animation (sim/landing.js) holds the nose some 13 degrees up over that, and its
  clock is kept up with the mode's own (rules.js, phase `down`), because it goes by the pictures drawn.
- The windsock at the Lookout landing field is the site's own and stands 56 m north of the target, so the first leg's cliff cloud was
  put where the way in passes clear of it.
- A glide that was sent to the cloud over a sight finds the sight when it gets to that cloud, however high it still is (`cfg.sight.early`).
  The way from the town cloud to the chapel's cloud on the last leg is too short to come down on: the Falcon is still 258 m over the
  ground there, over the 210 m under which a sight is seen, so until this rule the chapel was promised on the plan and never found
  hands off. Found by a test flight of leg 6 by way of the chapel; the earlier flights had all taken the tower's cloud.
- The long middle of a glide has company (after the third round of simulated players: the glides still felt long and empty): a hawk
  comes up beside the glider and holds a place 16 m ahead of the wingtip and 11 m below it, a second one joins later, and both fall away
  380 m before the place flown to. Below, because the camera behind the glider then looks down on the bird's back; level with the eye
  a flat bird is a thin line. A line of text names the first one once a day. Nothing to press. `src/scenic/fx/birds.js` (COMPANY),
  `fx/stage.js` (tune.company). Phones and low graphics get one hawk.
- Every leg starts in a circle under a cloud, so the look around is always the same calm moment.
- Cloud base is low (500 m over the valley) so that every climb is short and every cloud is close.
- What "reaches" means is measured, not worked out: every glider's hands-off glide was flown in the simulator (`cfg.gliders`), and the
  screen keeps 8% of the height back and 45 m of air over the ground on the way.
- The landing is the mode's own. On the last slope and through the flare the air itself carries the glider (an unseen hand, `cfg.follow`
  and `cfg.land`), so that a hands-off landing ends by the spot and never hard. The hand leads each glider by what the slope asks of it
  at its speed over the ground, and the flare comes down at the rate that ends at the spot, so the fast gliders and a wind from behind
  land where the gentle Falcon does: all 36 legs end 0.2 to 9 m from the spot, 34 of them within 4 m. A test pilot flew every leg with every glider.
- A touchdown is a stand-up landing when the flare has slowed the wing, else a few strides of run-out. Never a crash.
- Taking a picture is the one thing to do with a hand during a glide besides steering, and it has no use but the keepsake: the journal
  shows at most three pictures a leg, the player's own first (the newest two), then the landing and the sights.

## Not checked

No real graphics card, phone or controller here: frame rates, touch feel and the look on Max need Jay. The sound was measured, not heard.
On Jay's card the lead flew leg 1 to the landing on Ultra (at 0e1cfef). Not seen on a real card: the later legs, the close looks, the
faster time on long glides. The faster time is the autopilot's sim speed (`glide.start()` in flight.js returns the most it may ask
for; it returned 1 until 863d3cd, so nothing sped up): it was measured by stepping the game's own `flyStep`, which the frame loop
calls (the glide to the barn's cloud: 67 s of real time instead of 117 s). With the frame loop itself, which draws about one picture a
second here, leg 1 showed the speed ramp from 1.00 up to 2.00 on the glide and back to 1.00 about 500 m before the field.

The pond: the map's pond at Lookout is paint on the ground, and Ultra draws that ground as mud within the detail rings round the
glider, so from close the dock stands on a bank of mud by blue paint. The effects' own water (`water: false` taken off the sight) was
tried there and looks like a pale plastic disc on Ultra, so it stayed off. A good pond needs real water in the map.

## What the simulated players said

Six personas played by Claude (the playtest thread), no sound. Round 1 (1f0d667): relaxing 8 of 10, choosing 3 to 5, play again 3 to 5;
everyone stopped after 2 or 3 legs. After the trade-offs and close looks (d123d76; golf fan, pilot, non-gamer): choosing 7, 7, 5,
relaxing 9, 9, 8, play again 6, 6, 6; the close look at the red barn was the best moment for all three. Still open from them: the
the pond is plain from close (the barn got boards, a cupola, hay bales and a tractor in 0126fba), the pretty way costs little, heights in feet mean nothing to a non-gamer, and the
whole journal is only shown at the end of the day.
