# The van you live in

Career mode's home, asked for by the owner on 2026-12-31: a starting menu for the day like the tent in the game Cairn, set in a converted Sprinter. Everything a day needs is decided in the van, so that the mountain is only for flying. On DEV only, behind `SW_FEATURES.vanHome` (docs/DEV-ONLY.md).

| Step | State |
| --- | --- |
| 1. The van parked at the set-up area, along the road; the line for the ramp goes the other way | Build 713: `src/render/van.js`, `setup.van`, `setup.rigs` and `setup.line` in `src/world/worlds/lookout-launch.js` |
| 2. Its inside, and everything you do in it | Build 717: `src/ui/van-home.js`, `src/render/van-inside.js`, the pages `bed`, `stove`, `map`, `phone` and `garage` in `src/ui/career-ui.js` |

## What the owner decided

- It is the only place for these choices, and you can go in at any time of day.
- It stands parallel to the road beside the set-up area, with room for the gliders. Outside is the real launch, and you wake up at sunrise.
- The weather report begins with a simple "When to fly"; the hours come after it.
- Nobody else is in it.

## What is where

| In the van | What it opens |
| --- | --- |
| Radio | the weather report |
| Bed | rest an hour, rest until the evening, end the day |
| Stove | eggs (20 energy, $6, 20 minutes) and coffee (10 energy, $2, 10 minutes), each once a day |
| Job board | work |
| Map | Lookout, Henson's Gap or the plane to Switzerland (docs/ALPS-TRIP.md), before the first flight of the day |
| Notebook | tasks and logbook |
| Phone | events, the shop, a payment plan |
| Under the bed | repairs, the workshop, which glider you fly |
| Door | out to the set-up area |

Outside stay the ramp, the tug, setting up your glider, the storage boxes, the posters and gear at the office, and the other pilots.

Claude's choices, for the owner to change: breakfast and coffee and what they give (`FOOD` in `src/modes/career.js`); the clock stands still in the van; SPEED UP THE DAY is gone in career mode, you rest instead; no driving time to Henson's Gap. Daily flying outside career mode keeps its buttons at the set-up area, and so does a career day at a site without a van.

## A van at another site

Give the world's `setup` a `van: { x, z, yaw, half, high }` and call `parkVan(setup.van, lift)` (`src/world/worlds/site-parts.js`) when the world is built; it also puts `y` (its ground) and `body` into it. Lookout and Henson's Gap (Build 719) do this. The view out of its windows is the world itself.

Test: `npm run van-home`. Without the switch, tests see the old buttons (`open({ van: true })` in `tests/page.cjs` turns it on).
