# Launches that go wrong: research and design

Research, design, and what was built. **The physics and the results ("Build A") are built, DEV Build 857: section 0.** The animation ("Build B") follows.
It follows [LAUNCH-PLAN.md](LAUNCH-PLAN.md) (how you stand and run, built in DEV Build 547) and changes what comes
**after** the nose or a wing gets away. Two builds work from it: the physics ("Build A") and the animation ("Build B"), see the end.

The owner, 2027-01-02: the pop nose / lift wing system is "frustratingly basic" and "far too cut and dry". The controls stay. "You should be able to get
away with more if you are a little lucky and you give the right inputs, but there should also be bigger consequences to doing it wrong." The lifted wing
fully animated: "the glider pivoting around the wingtip, falling off launch and turning back into the mountain". Also tripping and diving off launch. And
holding the glider ready should feel different at Lookout and at Point of the Mountain.

Numbers are marked **[S]** from a source below, **[G]** a guess to be settled by flying, **[C]** read from today's code.

## 0. As built (DEV Build 857)

Code: `src/sim/launch-trouble.js` (its header says how it works and who calls it; every number is in a block at its top). Tests:
`tests/launch-trouble.cjs` (each outcome on both sides, saved and not saved, the costs) and `tests/launch.cjs` (natural launches).

**Flown by a careful pilot** (bar held, wings held level) a launch at Lookout goes well 97 to 100 times out of 100 in every wind, as before. Measured over
natural launches: the right input a quarter of a second after it starts to go wrong saves most popped noses and lifted wings in Weak and Medium wind, about
half in High and few in Very strong. The wrong input (pushing out, leaning with the turn) always ends in the trees or on the rock.

What differs from the design below:

- **Calm air has a lower mark for the nose**, 11 deg instead of 15: with no wind only a bar pushed out reaches it.
- **Dragging a tip** is measured against the ground under it, so Lookout's ramp, its lip and the Point's slope each answer for themselves.
- **N4 is rare**: it takes wind from about 0.8 of the strongest and a nose 8 deg past its mark.
- **W1 slips more than it turns.** With the ordinary turn of a banked wing it was round and in the hill within a second.
- **Hurt from 12.3 m/s**, which is about half of the falls. The glider always breaks something (tier 1 at least, by speed above that).
- **No cost on the first flights of a career** (while `career.launchEase` is under 1). `COSTS.school` switches that, `COSTS.on` switches all of it off.
- **Set it down**: after 2 s with a wing over 8 deg in High wind and up, at cliff launches, the pilot stands still for 3 s (not 5), then starts again.
- **At the Point** the feet leave after about 2 m and 1.1 s, with no dive and never more than half a metre under the launch. The nose floats up half as far
  as elsewhere (`floats: 0.5`), so a launch with the hands off flies too. The bar pushed out is a hop, and the pilot stands on the grass again. That costs no attempt outside competitions. Only the Point's two launches are `kind: 'slope'` so far.
- **`rough` and `carries` are not set anywhere.** `carries` is not needed: `kind: 'slope'` does it. `rough` is read, and no site has it.
- **No wire crew.**

Choices made by Claude while the owner was away, none confirmed: the cost table (section 5), that a clean run never trips, no wire crew for now.

## 1. Before this, in short

- Two angles are held standing and on the run: `S.lA` (nose, deg over the launch attitude) and `S.lB` (bank, deg). `src/sim/launch-stance.js`, `launch.js`.
- On the run three lines decide everything (`launchHeld`): nose over 15 = NOSE POPPED, under -12 = NOSED IN (can't be reached with the bar, which stops at -9),
  bank over 15 = WING LIFTED. **[C]**
- Crossing a line ends the launch in that frame: the glider is set to a fixed pose (40 deg up, 30 down, or 35 deg of bank) and `crash()` is called.
  Nothing moves, nothing can be saved, 14.9 deg and 15.1 deg are a clean launch and a crash.
- The crash costs nothing: launch causes are in `SAFE_CRASH` (no injury) and `CRASH.start()` returns 0 for them (no damage). **[C]**
- Under the lines there is already a little grading: a nose over 5 deg leaves slower (`slowed`), the bar let go costs height (`mush`, `flyOn`). **[C]**
- The run on Lookout's ramp takes 0.26 s (Very strong) to 0.97 s (calm) **[C]**, so there is no time on the ramp for a save. A save has to be able to
  happen in the 1 to 3 s after the feet leave.
- One graded failure exists and is the model for the rest: wind from behind on a Full day (`src/sim/tail-launch.js`). The wing leaves slow and stalled
  (`S.missing`), one side drops, it falls until it has its speed, and hitting anything is a blown launch.
- Standing never fails, at any site. Every site has the same standing and the same run; only the training hills differ (`uprightOnly`).
- Point of the Mountain (`made/pointmtn.js`) is a "ramp" of 12 m to the game: it forces 17 m/s and a launch dive like Lookout's. Its air is steady
  since DEV Build 853 (one wind, `world.steadyWind`), but a popped nose or a lifted wing there ends exactly as at Lookout.

## 2. What was found

### What could be watched, and what could not

**No video could be watched.** YouTube refused this thread's reader (its robot check), and the forum with most launch videos (forum.hanggliding.org)
refused every page. What is known of videos comes from written accounts by the pilots and by people who watched them:

| Video | Known from | What is said to be in it |
| --- | --- | --- |
| Bill H., Laguna, 2014-08-17 | The pilot's own report (SDHGPA) | Wing "light and swirly", right wing up and forward as he says "launching"; after one step a hard left turn; out "a few tens of feet, rotated around and crashed into the cliff" about 50 ft below launch |
| Bacil, Woodstock, 2019-01-01 | His own report (CHGPA forum) | Tripped in a gully at the lip; "the right wingtip dragging across rocks", then a path to the right, the tip catches and the glider cartwheels. 2+ s |
| "Lostgriz", youtube oPhFaEXdr0w | Six pilots' comments (CHGPA forum) | Left wing low in a right crosswind, nose popped, off the ramp turning left and diving at the trees; saved with a hard right input |
| Walt Melo, High Rock, 2013-03 | Pilot and both wire men (CHGPA forum) | No video named; cliff launch, left wing lifted by the cliff's air, slow turn into a tree |
| Pagen's 87 launch videos, 2008 | His article (USHPA) | At least 80% of pilots let the nose rise when changing grip; about 15 deg in his photo sequence |
| youtube doe_sNB1wbg, "Dangerous Hang Gliding Tip Drag" (JnBxM5UleEA) | Titles and a few forum words only | Not used for any number |

The owner can settle the motion best: two or three videos they trust, named in the thread, would let Build B match them frame by frame.

### A popped nose

- The wing wants about 15 deg over **the air's path**, not over the horizon: 10 to 15 deg (Lookout's guide), about 15 deg over the slope (Pagen), about
  20 deg (a Sonoma instructor). On a 20 deg slope that is a level nose, on a 45 deg slope 25 deg below the horizon, at a sheer cliff 30 deg down or more. **[S]**
- How it happens: starting too hard ("a jack-rabbit start": the pilot gets ahead of the glider), changing grip during the run (about 15 deg up in Pagen's
  photos), a gust during the run, a trip, a tail-heavy glider. **[S]**
- **Light wind:** the wing is not yet carrying. A high nose is drag: the pilot can't reach flying speed and "mushes" off. The glider settles or
  stalls close to the ground and dives to find its speed. Goldsmith's first ramp launch: nose rose, keel scraped the ramp, he fell 3 m into bushes and broke
  an upright. Where there is room under the launch this is survivable: Pagen calls Henson's ramp forgiving, "plenty of dive-out clearance for the weak
  runners or nose-poppers". **[S]**
- **More wind:** the wing already flies, so the pop lifts the pilot off early and slow. "Popping your nose on launch can cause your glider to stall and
  then dive in an attempt to regain airspeed", "one of the easiest ways to go hang out with the trees" (Lookout). In gusts "a near-stall can be turned
  into a stall by a variation in the air" (Pagen). **[S]**
- **How it ends badly:** "In severe cases it points down into the hill, or one wing stalls first and turns the glider into the hill" (Pagen). **[S]**
- **The save:** pull in at once and keep the wings level; airspeed is the whole cure. In the Lostgriz video a hard input against the turn worked
  "helped by ramp airspeed"; another pilot notes that pushing out made the turn worse. **[S]**
- Not found in a source, from general knowledge: in strong wind at a cliff a badly popped nose lets the wind get under the wing, lift the pilot straight
  up and carry the glider backwards over the launch. **[G]**

### A lifted wing

- **Standing.** A gust or a thermal lifts one side, or the glider shakes. The advice is to set it down and start again; Pagen once picked up three times.
  Standing longer is worse: "holding the glider longer allows slight buffeting to put you out of balance" (Funston). **[S]**
- **Why the cliff does it.** At a cliff the lift stands at the edge. A pilot standing back who steps forward puts one wing into it first: "I was not on the
  edge of the ramp, so when I moved forward I exposed the left wing to the cliff"; on his right wire: "I felt the right wing drop sharply as you yelled
  clear". **[S]**
- **Why a crosswind does it.** The swept wing turns its nose into the wind by itself. The other wing then moves faster and lifts, the glider banks away
  from the wind and turns along the hill or back at it. "The glider is in total control now; the pilot is merely an unhappy rider" (Funston). **[S]**
- **During the run and just after.** Bill H.: one step, a hard turn toward the low wing, out a few tens of feet (about 10 m), round, into the cliff
  15 m below launch and a little to the side of the low wing. He leaned against it, "clearly not enough to get airspeed", "locked in a left turn".
  Walt: the low tip brushed a pine and the glider "continued in a slow turn and alit into a very tall tree". **[S]**
- **The dragged tip.** Bacil: the low tip drags on the ground, the path bends toward it, the tip catches and the glider cartwheels, all in a little over
  2 s. **[S]** The drag at the tip is what turns the glider: it pivots around the tip that touches.
- **What breaks:** "Broken keels, leading edges and down tubes are the usual casualties. Except for his ego, the pilot is rarely seriously injured"
  (Funston, a sand cliff). On rock: a gash with 11 stitches and 5 to 10 s unconscious (Bacil); bruises, scrapes and a rescue by rope (Bill H.). **[S]**
- **The save:** weight toward the high wing *and* speed. Without speed the wing has no roll answer (that is also how the game's flight model works).

### Tripping, and diving off

- Trip: a gully at the lip (Bacil), tired and "foggy" that day. The stumble pops the nose and drops a wing in the same moment, then it is the dragged
  tip above. **[S]**
- Short quick steps ("tap dancing") give slow launches and dives; a lunge leaves the glider behind and the nose up (Pagen). **[S]**
- Nose too low: "the glider may get ahead of you and not lift, and the base tube can hit the ground. At best you lose altitude" (Pagen). **[S]**
- "Diving off": the pilot throws their weight into the harness before the wing carries it, on a slope or over a lip. Nothing carries, so glider and pilot
  drop nose first until there is speed. Over a cliff with room it is a deep dive; on a slope the base tube or the pilot's legs meet the ground. **[G]**:
  described this way by instructors in general, no single source read for the motion.

### Holding the glider ready: a cliff ramp and a smooth slope

| | Lookout Mountain (radial ramp over a cliff) | Point of the Mountain, South Side (groomed slope) |
| --- | --- | --- |
| The air | Thermal cycles up a wooded cliff. "A booming thermal can tear up launch", a 4 mph breeze becomes an 18 mph gust **[S]** | "Consistent south winds create smooth soaring conditions" in the early morning; "a laminar airflow ... like an invisible escalator"; bare ground heats evenly **[S]** |
| Its path | Steep, and it bends at the lip. Behind the lip it is weaker and shifting | Follows the curve of the hill, the same at the feet and at the wingtips |
| Nose | Lower than on a training hill **[S]**; it changes with every cycle | About level over the slope, and it stays where it is put |
| Wings | One wing can be in the cliff's lift and the other not. Help on the wires is advised over 5 mph with gusts, needed over 15 mph **[S]** | Both wings in the same air: the wind itself holds the wing level |
| Weight | On the shoulders until a cycle comes, then suddenly on the straps | In 12 to 16 mph (the site's ideal **[S]**) a Falcon, which stalls at 15 to 16 mph **[S]**, all but flies standing: straps tight, weight off the shoulders |
| The start | Wait for a straight cycle, level for a moment, commit and run off the end | Any moment is as good as the next; two or three steps |
| A mistake | 40 m of cliff, then trees **[C]** | Grass. "A steep hike back up" **[S]** |

## 3. The design: the same controls, more results

### Principles

1. The three lines stay as the point where it **starts to go wrong**, not where it ends. Past a line the launch is "in trouble" and goes on.
2. Trouble has a **size** (how far past the line, how much wind, how much speed) and plays out over 1 to 4 s, on the ramp, over the lip and in the air.
3. The **right input in time** makes it smaller; the wrong one (pushing out, leaning with the turn, freezing) makes it bigger. It is always the input a
   real pilot would give: pull in, lean to the high wing.
4. **Luck** is the air, not a die: the gust of that moment eases or builds, which the trees already show. One number per launch, `luck` (0 to 1, drawn
   with the launch cycle, fixed in tests), moves each limit by up to a fifth. **[G]**
5. What you hit decides what it costs. Launch trouble is no longer free: it uses the ordinary damage tiers and can hurt the pilot (section 5).
6. A clean launch is the same as today, to the number. The golden flights do not change.

### The ladder for the nose

`over` = peak of `S.lA` minus 15, deg. `wk` = `launchWK()`, 0 calm to 1 very strong.

| | When | What happens | Saved by |
| --- | --- | --- | --- |
| **N0 High nose** | 5 to 15 deg (today) | Leaves slow, sinks 1 to 5 m more. Unchanged **[C]** | |
| **N1 Mush** | over 0 to 8, wk under 0.4 | The wing does not carry at the lip. It leaves at 0.8 to 1.0 x stall, stalled, and drops with the nose falling through: the tail-wind fall, with `S.missing` = 0.2 m/s per deg of `over` **[G]** | Bar in before the lip or within 0.5 s after: half the missing speed is forgiven **[G]**. Then a dive of 10 to 20 m and it flies |
| **N2 Pop and drop** | over 0 to 8, wk 0.4 and up | The feet leave early, 2 to 5 m before the lip. Climbs 1 to 2.5 m nose high for 0.6 to 1.0 s, slows to the stall, then the nose falls 35 to 50 deg and one wing goes (the one that was lower; level: the side of the gust) **[G]** | Bar in during the climb: no stall, a flat launch that costs 3 to 6 m. After the drop: bar in and lean to the high wing, it flies out if there are about 15 m under it **[G]** |
| **N3 Turned into the hill** | N1 or N2 not saved and the wing down over 25 deg | The stalled wing leads a turn of 90 to 180 deg in 2 to 3 s, back to the face 10 to 20 m below launch and 10 m to the side (Bill H.: 15 m below **[S]**) | Only early. Past 90 deg there is no room |
| **N4 Ripped up** | over more than 8 and wk 0.8 and up | The wind takes the wing: up 3 to 5 m over the ramp in 1 s, stopped over the ground, back 2 to 4 m, then down on a tip and the keel onto the ramp or the set-up grass behind it **[G]** | Nothing. Bar in only makes it lower and softer |

The bar pushed out in any of these adds to `over`. At the training hills nothing changes: a high nose lifts off too soon and sinks back onto the grass.

### The ladder for a wing

`over` = peak of |`S.lB`| minus 15, deg. The low wing is the side everything turns to. With a crosswind that is the side away from the wind.

| | When | What happens | Saved by |
| --- | --- | --- | --- |
| **W0 Wing up** | 7 to 15 deg (today) | The words, and a run that counts as untidy | Lean |
| **W1 Off line** | over 0 to 10 and the tip clear of the ground | Leaves the ramp banked 15 to 25 deg and already turning, 15 to 30 deg off the heading, slow by 0.1 m/s per deg of `over`. Passes low over the trees beside the ramp **[G]** | Lean to the high wing and bar in a little (speed is what rolls it). Level again in 1.5 to 2.5 s, 5 to 10 m lower than a clean launch **[G]**. Pushing out: becomes W3 |
| **W2 Dragged tip** | the low tip reaches the ground (measured, section 4): a bank of about 20 deg on flat ground **[G]** | The tip scrapes for 0.3 to 0.8 s and the run bends toward it 10 to 30 deg **[S: the order; G: the numbers]** | Lean to the high wing while it only scrapes: the tip comes free, W1. On the ramp, that means within about 0.3 s |
| **W3 Pivot and fall** | W2 not freed, or over more than 10 | The tip catches. The glider swings round it, 90 to 150 deg in 1.2 to 2 s, the nose sweeping downhill and on toward the low wing; the pilot is pulled off their feet; it slides over the lip sideways, falls 5 to 15 m with the low wing leading and the nose coming round to the face, and strikes 10 to 20 m below launch, a little to the low wing's side **[S: Bill H., Bacil; G: the times]** | Nothing after the catch. Over a high cliff with luck over 0.8 the turn completes away from the face and it flies out low, once in about ten **[G]** |
| **W4 Ground loop** | W3 where the ground does not fall away (training hills, the Point's slope, the flat top of any launch) | The hills' ground loop, which exists (`LOOP` in `hill-flight.js`): round 110 deg in 3 m, leaning 16 deg on the tip **[C]**. A bent downtube at most | |

### Tripping and diving off

- **A trip is never pure chance.** A clean run never trips. While a run is untidy (nose or bank past the W0/N0 marks) there is a chance per run of a
  stumble: 4% at full energy, up to 15% when tired in career mode, doubled where the site marks rough ground (`start.rough`) **[G]**. A stumble adds
  6 to 10 deg to the nose and 6 to 10 deg to the lower wing within 0.25 s, and takes 2 m/s off the run. From there the ladders above decide, so a trip
  with the glider well in hand is a fright, and a trip during trouble is a W3.
- **Diving off** is the bar held hard in from before the lip with too little air over the wing (under 1.1 x stall at the lip: a calm day, or wind from
  behind). Today that is only a deeper dive. New: the wing is not carrying when the weight comes on, so it leaves 15 to 25 deg nose down and 1 to 2 m/s
  slower, and needs 20 to 30 m to fly **[G]**. Over Lookout's cliff that is the trees once in a while; on a slope the base tube strikes and the glider
  noses over (the hills' belly flop, or `launch-nose` with a WHACK elsewhere). Easing the bar as the feet leave is the save. In Medium wind and up it
  stays what it is today.
- The owner's earlier rule holds: the bar alone does not nose you in **on the run**. It can now cost you after the lip, in calm air only.

### Standing

Standing still never fails. What changes is how it feels by site (section 4), and one new thing: at a cliff site in High wind and up, a wing left over
8 deg for more than 2 s pulls the pilot a step sideways and the stance resets with a word (SET IT DOWN · START AGAIN), which costs 5 s of the day. **[G]**
It shows why Lookout pilots want wire help, and costs no attempt.

## 4. Sites: Lookout and the Point are not the same launch

Each site's `start` gets a launch kind and its air. Today's behaviour is the default, so no other site changes until it is given one.

| `start` field | Lookout, Henson's | Point of the Mountain | Means |
| --- | --- | --- | --- |
| `kind` | `'ramp'` | `'slope'` | slope: feet leave by airspeed as at the hills (`hillFlight.run` without `uprightOnly`), no forced 17 m/s, no launch dive |
| (no field) | 1 | 0.12 South, 0.2 North **[C]** | how gusty the air is comes from `wind.gustK()` and `launchAir()`, built in DEV Build 853 (docs/PHYSICS.md, "How steady the air on launch is"). Every effect here that a gust causes is multiplied by `SW.day.now.gusts * wind.gustK()`; nothing asks for the site's name |
| `lipLift` | 1 | 0 | the wing nearer the edge gets more lift: a push on `S.lB` that grows over the last 3 m of the run with any bank or crosswind, up to 4 deg/s in High wind **[G]** |
| `steadies` | as today | 1.6 | how strongly wind levels the wing by itself (`SWAY.steady`) **[G]** |
| `carries` | 0 | 1 | in wind near the stall speed the pilot is light on their feet: a popped nose sets them back down (N2 becomes a hop of 1 to 2 m and a second try) |
| `rough` | 0 (wooden ramp) | 0 | trips |
| (no field) | | | whether a tip reaches the ground is measured, not set: the ground height under each tip (`E.groundAt`), with the tip 1.6 m under the hang point when level **[G]**. Lookout's ramp is 9 m wide at the back and 18 m at the lip **[C]** and a Falcon spans 9.3 m, so a low tip finds wood all the way down; past the lip it finds nothing and drops (W3 without W2) |

The Point's one steady wind is built (DEV Build 853). Measured there over 20 launches **[C]**: the South Side has 13.0 to 15.2 mph, swinging 5 deg, and the
wing leans 4 deg by itself in a minute; Lookout in Medium has 3.4 to 14.0 mph, swinging 50 deg, and the wing leans 10. So the standing already differs.
What is left for Build A at the Point is the run (`kind: 'slope'`), `carries`, and what a mistake leads to.

## 5. What it costs

| Ends as | Cause shown | Glider (career) | Pilot |
| --- | --- | --- | --- |
| Saved | SAVED IT, and the height lost | nothing | nothing |
| W4, a hop at a slope site, N4 landing on grass | GROUND LOOP / SET DOWN HARD | a downtube at most | nothing |
| N4 onto the ramp | RIPPED OFF THE RAMP | downtube, and leading edge or keel half the time **[S: what breaks; G: how often]** | no injury |
| N1 to N3, W3 into trees or the face | BLEW THE LAUNCH: into the trees / into the cliff | the ordinary tiers by impact speed (`crash-fx.js`), at least tier 1 | injury as for any tree or ground strike; in a competition that is the 3 days |
| Dive-off that strikes | WHACK | downtube | nothing |

Competitions keep three attempts a day, but an attempt that damages the glider or hurts the pilot ends the day as any crash does. The training hills keep
"jog to a stop and try again". **The owner should confirm this table**: it is the "bigger consequences", and it makes Lookout in High wind a real risk
in career mode.

## 6. The motion, for the animation

Times are game seconds from the moment the line is crossed (t = 0); the game runs 1.25 to 1.75 x real time in flight. Angles in deg. "Low wing" right
in every example; mirror for left. All **[G]** unless marked: they are the starting keys, to be corrected against videos the owner names.

**N1 Mush (calm, ramp).** 0: nose 15 up over the run attitude, still running. 0 to 0.4: keel tail nearly touches the ramp, pilot leaning hard forward,
arms short, the sail not yet tight (luff lines slack, a flutter at the trailing edge). Lip: the glider does not rise; it goes over the lip level with the
pilot's feet still reaching. 0.4 to 1.2: nose falls through to 35 down at 60 deg/s, the pilot swings forward through the frame to the front wires,
5 deg of roll either way. 1.2 to 2.5: sail fills with a snap, dive holds, then the normal pull-out. Unsaved: the same to 1.2, then the low wing keeps
going (N3).

**N2 Pop and drop (wind).** 0 to 0.3: nose goes from 15 to 28 up, the feet leave the ramp 2 to 5 m early, legs still running in the air. 0.3 to 1.0:
climbs 1 to 2.5 m, slowing to walking pace over the ground, the glider rocking 5 deg; pilot hangs straight down, hands high on the uprights. 1.0 to 1.3:
it stops. Right wing drops 20, then the nose 40 down, as one motion. 1.3 to 2.2: falls 4 to 8 m while turning 30 to 60 right. Saved: roll back level over
1 s in the dive and fly out over the trees. Camera: the launch camera, eased back 3 m from 0.3 on so the whole wing and the lip are in view.

**N3 / W3 in the air: back into the hill.** From the drop: bank grows to 45 to 60, nose 20 to 30 down, heading swings 90 right in 1.2 s and 150 to 180
in 2.5 s; the path is a falling hook 10 m out, 10 m to the right, 15 m down **[S]**. The inner tip reaches the trees or the face first; the glider
rotates round it a further 40 to 60 and stops; then the ordinary wreck (`crash-fx.js`). Pilot: thrown to the low side of the frame, legs out. Camera:
as the break-up camera, pulling out and up so the launch and the face are both seen.

**W1 Off line.** 0: bank 15 right on the run. Lip: leaves banked 20, nose 10 right of the heading and 8 down. 0 to 1.5: heading goes 15 to 30 right; the
right tip passes within a few metres of the treetops beside the ramp (leaves stir). Pilot far left in the frame, body straight, then pulled in. 1.5 to
2.5: rolls level, a little overshoot to the left of 5 deg, and on.

**W2 Dragged tip.** 0: bank reaches about 20, right tip on the ground (dust on dirt, a scrape sound on wood, grass bending). 0 to 0.5: the right
leading edge bows back slightly, the nose is dragged 10 to 30 right, the pilot's steps cross over to stay under it, left wing high against the sky.
Freed: the tip skips twice and lifts. Not freed: W3.

**W3 Pivot and fall (the one the owner described).** 0: the right tip digs in and stays where it is; everything else turns round it. 0 to 0.6: the
glider yaws 60 right about the tip at up to 120 deg/s while the left wing rises to 35 to 45 of bank; the pilot takes one more step, is pulled off their
feet and swings out to the left, then hangs from the strap, hands still on the uprights. 0.6 to 1.2: the nose is now pointing along the hill and the
glider is sliding sideways toward the lip, nose dropping to 20 down; the tip lets go as the weight goes over the edge. 1.2 to 2.2: it falls off the
launch low wing first, 5 to 15 m, still turning, total 120 to 150 from the run heading, so the nose comes back at the face below the launch. 2.2 on:
strikes nose and right leading edge together, 10 to 20 m below and a little right of the launch **[S]**; the tail swings up and over 30 to 60 (a half
cartwheel, Bacil **[S]**), then it lies in the trees. Camera: stays at the launch for the first 0.6 s, then follows from above and behind the lip.

**W4 Ground loop.** As the hills' landing ground loop, entered from a run: round the tip 110 in 3 m, leaning 16 on it, ends facing back up the slope
with the nose down, the pilot on their knees behind the bar (`dragged` in `pilot-pose.js`).

**N4 Ripped up.** 0 to 0.4: nose from 23 to 45 up, the glider lifts the pilot straight up 1 m, feet pedalling. 0.4 to 1.0: up to 3 to 5 m and moving
**back** over the ramp at 2 to 3 m/s, nose 50 to 60 up, rocking 15 each way. 1.0 to 1.6: falls off on the right wing, 70 of bank, nose swinging down and
round toward the wind's lee. 1.6 to 2.2: right tip, then the keel, then the control frame meet the ramp; one bounce; the pilot lands on their side
inside the frame. The sail thunders throughout (sound).

**Trip.** 0 to 0.25: the pilot's upper body pitches 30 forward, one knee nearly down, the bar is shoved out and to one side: nose +8, wing +8 to the
side of the knee. 0.25 to 0.6: recovers into the run two steps late, or goes on into W2 / N1.

**Dive off.** 0 (the lip): nose 20 down, the pilot already horizontal with feet off the ground 1 m before the lip; the glider drops with the ramp's
slope rather than flying off it. 0 to 1.5: falls 20 to 30 m at 25 to 35 down; the sail is tight and quiet. On a slope: the base tube strikes at 0.3,
the nose goes in at 0.5 and the keel comes up to 70 (WHACK).

## 7. Holding ready at Lookout and at the Point, in plain words

**At Lookout** you stand on a wooden ramp over a cliff and the air is not the same from one ten seconds to the next. Between cycles the glider sits
heavy on your shoulders and the wing wanders; when a cycle comes up the face the nose wants to rise and one wing, usually the one the gust or the
crosswind reaches first, tries to lift. You hold the bar in to keep the nose down, more the stronger it blows, and lean against the wing. You are
waiting for a few seconds when the wind is straight and the wing is level, and when they come you go, because it will not stay that way. Get it wrong
and there is a cliff and trees under you.

**At the Point** you stand on mown grass on a round hill and the air comes up it like water, the same at both wingtips and the same a minute later. The
wind itself holds the wing level; you rest a little pressure on the bar and the nose stays put. In the site's good wind the glider is already carrying
its own weight and some of yours: the straps are tight while you are still standing. There is nothing to wait for. You lean forward, take two or
three steps and you are flying along the hill. If you do get it wrong you are set back down on the grass and walk up again.

In the game, the standing half of this is there since DEV Build 853 (the numbers are in section 4). Since DEV Build 857: at Lookout the cue line changes every few seconds and you time the run; at the Point it says LEVEL · GO almost all the time,
the wing hardly moves, and the run is a few steps with no dive.

## 8. The two builds

They can run at the same time after Build A's first commit has fixed the hand-over (`S.trouble`, below). Only one of them may touch `index.html`'s load
order, and Build A changes the flight model, so no other thread may at that time.

**The hand-over** is `S.trouble`, described field by field at the top of `src/sim/launch-trouble.js`: null on a clean launch, else
`{ kind, was, side, size, t, tk, phase, tip }`. Build A writes it and owns `S.pos`, `S.q`, `S.v`. Build B only reads it, and draws on top.
`SW.launchTrouble.rehearse(kind, side, size)` plays any outcome from the standing glider, for pictures.

**Build A, physics and results** (built, DEV Build 857)

| File | Change |
| --- | --- |
| `src/sim/launch-trouble.js` (new, loads after `launch-stance.js`) | The ladders, `luck`, the save windows, the trip; `S.trouble`. Its numbers in one block at the top |
| `src/sim/launch.js` | `launchHeld` hands over to it and no longer calls `blowLaunch` on the run, except at the training hills; `BLOWN`; cue words; standing reset |
| `src/sim/tail-launch.js` | `leave` / `fall` become the shared "leaves without flying" for N1, N2 and the dive-off; its own numbers and results stay |
| `src/sim/flight.js` | `runLaunch`: early lift-off (N2, N4), bank and yaw at the lip (W1), slower leaving speed; `updateStall` with a chosen wing; the ground part of W2 to W4 and N4 as simple rigid motion |
| `src/sim/hill-flight.js` | The run for `kind: 'slope'` sites without `uprightOnly`; the ground loop entered from a run |
| `src/sim/launch-stance.js` | Site fields `steadies`, `lipLift`, `carries`; gusts through `wind.gustK()` |
| `src/sim/scoring.js`, `src/ui/menus.js` | Causes, `SAFE_CRASH`, the words on the result card |
| `src/render/crash-fx.js` | `start()` no longer returns 0 for launch causes that end in trees or on rock |
| `src/world/worlds/lookout.js`, `hensons.js`, `made-site.js`, `made/pointmtn.js` | The `start` fields of section 4 |
| `tests/launch.cjs`, `tests/tail-launch.cjs` | Fixed `luck`. Clean launches unchanged; each rung reached and saved with the right input; the wrong input is worse than none; the Point stands steadier than Lookout in the same wind |
| `docs/PHYSICS.md`, this file | The numbers as built |

It must not change: a clean launch at any site, the golden flights, the Arcade, the training hills' lessons, tail-wind results.

**Build B, animation** (Opus or Fable, medium; pictures with `npm run side-by-side`)

| File | Change |
| --- | --- |
| `src/render/launch-fall.js` (new) | For each `kind`: the keys of section 6 laid over Build A's rigid motion (sail slack and snap, leading edge bow, rocking, the half cartwheel), tip dust and scrape, leaves |
| `src/render/pilot-pose.js` | Stumble, pulled off the feet, hanging from the strap, pedalling legs, thrown to the low side, on the knees |
| `src/sim/launch-stance.js` (`drawWing`, `drawPilot`) | The pivot moves from the control bar to `S.trouble.tip` while a tip is on the ground |
| `src/render/camera.js` | The eased-back launch view and the pull-out (as `breakup-cam`) |
| `src/render/crash-fx.js` | The wreck starts from the pose the fall ended in |
| `src/audio/audio.js` | Scrape, sail thunder, snap |
| `tests/playtest/` | One picture strip per outcome, both sites |

**Build B as built (DEV Build 858).** `src/render/launch-fall.js` reads `S.trouble` every picture and changes only what is drawn; its numbers are in
`ROCK`, `SLACK`, `PILOT`, `END` and `CAM` at its top. `tests/launch-fall.cjs` checks that it leaves the physics alone.

| Part | How |
| --- | --- |
| Tip on the ground | The drawn tip is put exactly on `S.trouble.tip`, and the sway about the control bar (`launch-stance.js` `drawWing`) fades out in 0.1 s |
| Stalled wing | Rocks 5 deg (N1, N2) or 15 deg (N4) each way, on one clock for the whole launch, so a change of kind does not restart it |
| The end of N3 and W3 | About its nose to: the heading it had, tail up 28 to 52 deg (with `size`), 22 deg onto the low wing, in 0.55 s. A broken glider: `crash-fx.js` `wreckStart` asks `SW.launchFall.wreck()` for the same pose and starts from the pose the fall was drawn in |
| N4 on the ramp | One bounce of 0.35 m |
| Sail | `slack()` m of flapping at the back edge (`glider-model.js` `moveSail`): N1 for 1.2 s, N2 from the stop, N3, W3 and N4 throughout; a snap sound when it fills |
| Pilot | `pose()` goes to `pilot-pose.js` as `I.trouble`: stumble (trip, and stooped under a dragged tip), pedalling legs (N2, N4 in the air, and once pulled off the feet in the pivot), swung up to 0.42 m to the high side round the tip and when leaving banked, to the low side in the fall, on the knees after W4 |
| Ground and sound | Light dust at the tip every 0.11 s, leaves where W1's tip comes within 5 m of a tree; `scrape`, `thunder`, `sailSnap` in `audio/sound-engine.js` |
| Camera (DEV Build @@@, after the owner found 858 too jittery) | It does not ride on the glider. It looks at a point that follows the glider on a spring starting from rest (`CAM.pans` 4/s), and stands at a place worked out from a second point that follows more slowly (`follows` 2.5/s, `drifts` 0.9/s once it has set off), which it approaches softly in turn (`keeps` 4/s, `moves` 2.2/s). In the chase view it takes over at the first moment of any trouble but a trip; in the helmet cam only for N3, N4, W3 and W4. For those four it sets off after 0.2 s and goes round in 1.8 s to 24 m out in front of the launch on the high wing's side (16 m for N4 and W4), never below the ramp on the way, and comes to 0.65 of that once the glider lies still. It keeps the view after the impact (`holds` 99: no cut to the crash camera). Saved: blends over 1.6 s to where the chase view will be. Measured: the view turned at up to 800 deg/s in 858, now at most about 100; `tests/launch-fall.cjs` holds it under 120 |

Not built: the bow of the leading edge while the tip drags (W2), the eased-back launch view of N2, and grass bending. Pictures of every outcome:
`node tests/playtest/launch-fall.cjs` (the Point with `browser=1 world=pomsouth`). No video could be watched for this build either.

**Open questions for the owner**

1. The cost table in section 5: should a blown launch at Lookout be able to damage the glider and hurt the pilot in career mode and competitions?
2. Should a clean run ever trip? Proposed: never.
3. Which blown-launch videos should the motion match? None could be watched from here.
4. Wire crew at Lookout in High wind (two people on the wires who steady the wing, as the real park asks for over 15 mph): wanted, later?

## Sources

- Dennis Pagen, "Safe hang gliding launches redux", USHPA, 2008: https://www.ushpa.org/page/safe-hang-gliding-launches-redux
- Dennis Pagen, "Taking off a hang glider", USHPA Pilot, spring 2022: https://issuu.com/us_hang_gliding_paragliding/docs/pilot2202_issuu/s/15766643
- Lookout Mountain Flight Park, Mountain Launch Guide and Assisted Windy Cliff Launch: https://flylookout.com/mountain-launch-guide/ , https://flylookout.com/awcl/
- Fellow Feathers, Fort Funston primer (crosswind cliff launches): https://flyfunston.org/funston-primer/
- Bill H., Laguna, 2014-08-17, San Diego HGPA: https://www.sdhgpa.com/minutes-news--articles/bills-weekend-mountain-flying-report-16-17-august-2014
- Bacil, "Accident Report 1/1/19", Woodstock, CHGPA forum: https://forums.chgpa.com/viewtopic.php?p=43517
- Walt Melo, High Rock, March 2013, CHGPA forum: https://forums.chgpa.com/viewtopic.php?p=32102
- "Lostgriz", a very bad launch saved, CHGPA forum: https://forums.chgpa.com/viewtopic.php?p=30544
- Bruce Goldsmith, "Icaristics: Launching a hang glider", Cross Country 66, 1999: https://xcmag.com/?p=56
- Sonoma Wings, "HG: Slope launches", 2007: https://www.tapatalk.com/groups/sonomawingsbb/hg-slope-launches-t1101.html
- Utah State Parks, Flight Park brochure: https://stateparks.utah.gov/wp-content/uploads/sites/13/2018/02/Flight_Parkbrochure.pdf
- "Why paragliding Point of the Mountain ...", ponderworthy.com (a travel piece, used only for the words on the wind): https://ponderworthy.com/why-paragliding-point-of-the-mountain-is-the-weirdest-best-place-to-fly-1p7h
- Could not be read: forum.hanggliding.org (threads "Bad Launch - Good Crash", "Bank angle when launching", "Cross wind launch technique"), YouTube, the BHPA incident list.
