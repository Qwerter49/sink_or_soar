# The instrument on the bar, and the VG rope

What the vario on the base tube shows, how to look at it, how the VG rope moves, where the ideas come from and which numbers to change.

## In the game

What hangs from the base tube is picked in HUD SETTINGS (from SETTINGS or the pause menu), or in the workshop, with the side it hangs on:

- **THERMAL NAV** (the default): a flight computer with a map and a thermal assistant.
- **CLASSIC**: the vario the game had before, with climb, average, speed, altitude and the last minute.
- **OFF**: no instrument and no pod on the bar, and the look at it does nothing. The vario gauge on the HUD (HUD SETTINGS) and the vario sound (a tap on that gauge; its loudness is in SOUND) have their own switches.

It hangs on the left unless you pick the right, because the VG rope is always on the right.

It sits in a pod, as on race gliders: a flat teardrop of carbon, clamped to the base tube beside the corner of the control frame, that points ahead with the instrument in its thick end (`PLACE` and `POD` in src/render/vario.js). The place follows a photo from the owner, and its height the owner's own choice in flight. The pilot's head moves over the bar as the bar comes in, so an instrument on the bar itself would soon be under the chin. In the pod it is 43 cm ahead of the hands and 25 cm over the bar, a little under eye level, in the picture without turning your head, from pushed out to about half way pulled in. With the bar farther in, use the look below.

**Finding a better place.** DEV > VARIO shows a panel of buttons over the flight: height, in / out and side (half an inch a tap), and the tilt, turn and lean of the glass (2 degrees a tap; hold a button to keep going). The pod follows, on every graphics level. The place is kept until RESET, on this device only. COPY copies the numbers. To make them the game's: inches x 0.0254 are added to `POD.up`, `POD.ahead` (out) and `POD.in` (side, toward the middle of the bar); the angles are applied in `place`. Then count `MOVED` up, so that what is saved on a device is not added a second time.

**Looking at it.** In the helmet cam, squeeze the trigger on its side (LT left, RT right) and your head turns to it, as far as you squeeze: a light touch is a glance, half way brings the instrument about half way in from the side, all the way fills most of the view with it. Hold the trigger anywhere and the look stays there; let go and you look ahead again. The trigger on the other side does nothing. Only the head turns: the camera stays at the pilot's eyes, and the view narrows until the glass can be read. The glass is turned to those eyes as far as it can lie flat along the pod (`POD.eyes`, src/render/vario.js): 12 to 30 degrees off, with the text upright. On a keyboard hold Q (left) or E (right), on a phone hold a finger on the VARIO gauge of the HUD: these are all or nothing. The triggers used to work the VG; that is on LB and RB now, a quarter for each press.

A controller that tells the game only whether a trigger is down, not how far, can only look all the way. One whose triggers were set up by hand (SETTINGS > CONTROLLER > Set up buttons) and still jump there should be set up once more.

### What the THERMAL NAV shows

| Part | What it is |
| --- | --- |
| Top line | Time of day, what you are doing (THERMAL while you circle, GLIDE otherwise), battery |
| Scale on the left | Climb now (red up, blue down) and the 20 s average (amber notch) |
| Map | The ground of the site. It zooms in to about 900 ft across when you start to circle and out to about 2 miles when you leave. North is up while you circle, your track is up on a glide |
| Bubbles | Where you were: red is lift, blue is sink, bigger is stronger. Up to 170 s of them |
| Arc at the top | Your bank angle |
| Arrow left, arrow right | The wind with its speed, and north |
| Amber ring and CORE | Where the lift is strongest, from your last 42 s of circling, with how far it is and which way |
| Dashed line, circles | The way to the next turnpoint, and the task's cylinders |
| Task line | The next point (or the landing field), how far, and how high you would arrive over the ground there at your trim speed in this wind |
| LIFT, AVG | Climb now and over the last 20 s |
| ALT, ATL, AGL | Height over the sea, over the launch and over the ground |
| Last row, circling | Average climb in this thermal, height gained in it, turns |
| Last row, gliding | Speed over the ground, glide ratio over the ground, and the glide you need to the next point |

Units follow SETTINGS.

**How to use it.** Circle, and look where the big red bubbles lie. Ease your turn toward the amber ring: open it a little while the ring is ahead, tighten it again when it is not. When the bubbles are the same size all the way round, you are centred.

### The VG rope

The Sport 3 and the Litespeed RX have one (the Falcon has no VG). The cord comes down the front of the right upright, round a pulley, and through a cleat near the end of the bar. What you have pulled through lies slantwise over the wide end of the bar and hangs free from its back edge: 1 ft with the VG loose, about 5.4 ft at full VG. It hangs down in still air, streams back in flight, whips about a little, and feels the g of a turn. The black bands say how much is on: one comes out of the cleat at a quarter, two at half, three at three quarters, a long one at full.

## What real ones do

**Flight computers with a thermal assistant.** The design follows what the makers and testers describe, not any product's screen; the instruments in the game carry no maker's name, logo or picture. The owner asked for the look of a Flytec Navigator. No instrument of exactly that name turned up; SeeYou Navigator is the flight software of Naviter, and its thermal assistant is the one described here.

- It starts by itself when you circle: the map zooms in and the track is coloured by climb, redder for faster. Bubbles show the air of your earlier turns drifting downwind while you circle; bigger bubbles are stronger lift. In ridge lift, flown in figures of eight, the bubbles stay on the track. The map zooms out when you leave.
- An older version drew a trail from red (better than you ask for) over yellow to blue (sink), with an arrow toward the best lift of the last turn, longer when there was more to gain by moving.
- The boxes pilots choose from: altitude, height over ground, vario, average vario, height gained, last thermal, wind, glide now and glide needed, distance to the target, arrival height, and the same for the whole task.
- Hang glider pilots carry them in a pod or a clamp on the base tube or an upright. No source says which side is usual.

**VG ropes.** Wills Wing's T2 manual: the VG works from the right side of the control bar, the rope runs down the front of the downtube to a cleat with V-cut jaws, and the pilot pulls it straight across the base tube. The rope is marked in quarters, as above. The manual does not give the length of the loose end: 0.3 m and 1.35 m more are our estimate.

### Sources

- Naviter, Thermal assistant: https://kb.naviter.com/en/kb/thermal-assistant/ and https://kb.naviter.com/en/kb/thermal-assistant-3/; the older one: https://legacy-kb.naviter.com/en/kb/thermal-assistant-2/
- Naviter, boxes and indicators: https://kb.naviter.com/en/kb/available-navboxes-buttons-and-indicators/; arrival height and glide needed: https://kb.naviter.com/en/kb/navigate-home/
- Naviter, SeeYou Navigator: https://naviter.com/seeyou-navigator/
- Cross Country magazine, a review of a hang glider pod: https://xcmag.com/magazine-articles/paraglider-reviews/naviter-blade-review; base tube mounts: https://xcmag.com/news/hang-glider-base-tube-instrument-mounts/
- Wills Wing T2 owner's manual (VG rope and cleat): https://hffa.hu/wp-content/uploads/2015/04/t2.pdf

## How it works

- `src/sim/flight-computer.js` (`SW.computer`) listens to the flight: a sample a second, the averages, when you circle, the thermal you are in, where its core is, the task. It changes nothing in the flying.
- `src/render/vario-screen.js` (`SW.varioScreen`) draws the two faces on a canvas, which is the instrument's glass on every graphics level. The ground on the map is drawn a few rows a frame, so it never holds up a frame. The picture is drawn again 12 times a second while you look at it, 6 in the helmet cam (3 on phones, at half the size), and not at all while the glass is a speck, as from the chase cam (`HZ` and `SPECK` in vario.js).
- `src/render/vario.js` (`SW.vario`) has the two instruments' shapes, the side, the settings, and the look at them. On Max the case is built in `src/render/ultra/craft-frame.js`.
- `src/render/vg-rope.js` (`SW.vgRope`) is a chain of 18 points with the weight and the drag of a thin rope.

**The look** goes evenly over the trigger's travel: each tenth of it (between `slack` and `full`) brings the glass about a tenth of the way to the middle of the view and makes it bigger by the same factor. Until Build 495 two S-curves lay on top of each other, so nearly all of the look happened between a quarter and a half of the travel. The head follows the trigger about 0.15 s behind, without overshooting. `tests/vario.cjs` checks every tenth, for both instruments on both sides.

**The core** is the place that explains best how the climb changed round the last turns: a least-squares fit of the climb against where each bubble is now, laid over a thermal of ordinary width. Fewer than 14 samples, or a climb that is the same all round, give no ring.

**Drift.** Real thermals drift with the wind, so real bubbles do too. The game's thermals lean and drift with only a part of it (0.3 to 0.5, `src/world/worlds/site-air.js`), so the bubbles take on 0.25 of the wind, the share that led test pilots best to the lift. With the whole wind the ring was no better than ignoring it.

**Is it any good?** `npm run vario` flies the same 15 thermals twice at each site. In a steady turn the pilot averages -0.4 m/s at Lookout and 0.0 at Henson's Gap (the lift drifts away from the circle); going by the ring, 0.7 and 0.9.

## Numbers to change

| What | Where |
| --- | --- |
| How long the bubbles last, how soon it takes you to be circling | `KEEP_S`, `TURN_IN`, `TURN_OUT` in `flight-computer.js` |
| Drift, and how the core is found | `CORE` in `flight-computer.js` |
| Size of the bubbles, the map's width, the colours | `BUBBLE`, `VIEW`, `INK` in `vario-screen.js` |
| Size and place of the instruments | `KINDS`, `PLACE` in `vario.js` |
| How close you look, and how the look follows the trigger | `LOOK` in `vario.js` |
| Length, weight and gusts of the rope | `ROPE` in `vg-rope.js` |
| How much of it lies on the bar | `LIP` in `vg-rope.js` |

After a change: `npm run vario`, and the pictures of `tests/playtest/vario.cjs` (tests/playtest/PLAYTEST.md).

## Not checked yet

Frame rates on a real computer and phone, and the triggers of a real controller (the tests squeeze made-up ones). In Node the rope costs about 0.2 ms a frame and the map's ground under 1 ms while it is being drawn.
