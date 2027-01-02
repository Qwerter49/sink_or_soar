# The van you live in

Career mode's home, asked for by the owner on 2026-12-31: a starting menu for the day like the tent in the game Cairn, set in a converted Sprinter. Everything a day needs is decided in the van, so that the mountain is only for flying. Live since v1.1.0, behind `SW_FEATURES.vanHome`.

| Step                                                                                           | State                                                                                                                                       |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. The van parked at the set-up area, along the road; the line for the ramp goes the other way | Build 713: `src/render/van.js`, `setup.van`, `setup.rigs` and `setup.line` in `src/world/worlds/lookout-launch.js`                          |
| 2. Its inside, and everything you do in it                                                     | Build 717: `src/ui/van-home.js`, `src/render/van-inside.js`, the pages `bed`, `stove`, `map`, `phone` and `garage` in `src/ui/career-ui.js` |

## What the owner decided

- It is the only place for these choices, and you can go in at any time of day.
- It stands parallel to the road beside the set-up area, with room for the gliders. Outside is the real launch, and you wake up at sunrise.
- The weather report begins with a simple "When to fly"; the hours come after it.
- Every morning your eyes open: shut, a first look, a blink, and open (Build 845, `openEyes()` in `src/ui/van-home.js`, `#eyelids.waking` in `styles.css`). The morning card waits until they are open.
- Nobody else is in it. Only as you wake from the great flying day, before the career begins, Dusty stands there (Build 767, `lodge()` in `src/ui/van-home.js`).

## What is where

| In the van    | What it opens                                                                                             |
| ------------- | --------------------------------------------------------------------------------------------------------- |
| Radio         | the weather report                                                                                        |
| Bed           | rest an hour, rest until the evening, end the day                                                         |
| Stove         | eggs (20 energy, $6, 20 minutes) and coffee (10 energy, $2, 10 minutes), each once a day                  |
| Job board     | work                                                                                                      |
| Map           | Lookout, Henson's Gap or the plane to Switzerland (docs/ALPS-TRIP.md), before the first flight of the day |
| Notebook      | tasks and logbook                                                                                         |
| Phone         | events, the shop, a payment plan                                                                          |
| Under the bed | repairs, the workshop, which glider you fly                                                               |
| Door          | out to the set-up area                                                                                    |

On an upright phone you stand farther back, so that everything from the door to the radio is in view, and you tap the things themselves.

## Who talks to you

The owner, 2026-12-31: far too many cards as you first get in. So one short card at the most as you wake up (`morning()` in `src/ui/talk-words.js`). Every other career card waits at the thing it is about, with a red dot on its tag, and is told when you use it, one at a time: `cards` in SPOTS (`src/ui/van-home.js`). Jordan waits at AEROTOW. How to fly the day's new weather, and who takes the bar, come as you step out. A new card in `CARDS` (`src/modes/career.js`) needs its place in SPOTS, or it stands in the way of the day, and its row in [CAREER-TIMELINE.md](CAREER-TIMELINE.md).

A pilot with a rating skipped the school, so since Build 803 Dusty explains more in here (the owner: "Dusty should explain the basics of the full day system/van to you"): the radio, and the controls card on the first launch. Since Build 809 everybody gets one card each at the notebook and the bed, and his chalk board of Lookout once at the door, when nobody has anything else to say there (`newHere`); as you first wake he explains the red dots and says to have a look around (the owner). All of it goes after five flights (`ratedNew` in `src/modes/career.js`). Test: `npm run rated-start`.

Outside stay the ramp, the tug, setting up your glider, the storage boxes, the posters and gear at the office, and the other pilots.

Claude's choices, for the owner to change: breakfast and coffee and what they give (`FOOD` in `src/modes/career.js`); the clock stands still in the van; SPEED UP THE DAY stays outside the van in career mode too, beside resting in bed (on a controller: hold X, and B goes into the van); no driving time to Henson's Gap. Daily flying outside career mode keeps its buttons at the set-up area, and so does a career day at a site without a van.

## The set-up area on a career day

The owner, 2027-01-01 (Build 789): no box at the top. The time stays in small text, top left; what else is needed sits as a tag on the thing it is about (`src/ui/setup-tags.js`): the wind now and at 2 PM on the windsock, TAP TO GO IN on the van. Under the time only: the day of a comp, a weekend's task, "Tired" when energy is low, and why you may not go to the ramp. Since Build 798 TO THE RAMP and TO THE VAN are tags too (the owner: "a ui button built into this system of showing it where it is"): they are tapped, at the ramp and on the van, and wait at the side of the picture when their thing is out of it. Keys and the controller are as before. The van stands at x -28.35, and you start the day just valley side of it. The career card is not shown where there is a van (its notebook, job board and map have it); without a van it opens from SHOW CARD as before. Pilots talk in a bubble over their head (`src/ui/setup-pilots.js`), not on a card. A tap anywhere on the picture goes on with the talk, and it ends when you walk farther than 5 m off (or 2.5 m farther than where it began).

Since Build 845 the used gliders, the gear and your own gliders have a tag too (`PLACES` in `src/ui/setup-tags.js`). A press takes you there. With none of them in view, one tag at the side, “Gliders & gear”, leads to them; a tag goes once you stand within 7 m.

Since Build 805 the ramp's tag (and the button, where there is no van) stays pressable when you may not launch. It turns red and says why and until when (`launchWords` in `src/ui/career-ui.js`); a press opens the card with your wind limit and REST UNTIL that hour. `SW.career.blocked()` gives the reason, `SW.career.opensAt()` the first hour today that the day's own weather and your limits leave open for 15 minutes. Don't promise 5 PM by itself: the evening is open to everyone, but the wind limit still counts.

Since Build 815 a pilot without limits is told too (the owner at Moab: "You don't know it's too windy to fly until you are on ramp"). `SW.career.warned()` finds air the ramp itself would call don't launch: from behind, strong across, or over 20 mph. The tag turns red the same way, and its card has TO THE RAMP ANYWAY, because it is only a warning.

## A van at another site

Give the world's `setup` a `van: { x, z, yaw, half, high }` and call `parkVan(setup.van, lift)` (`src/world/worlds/site-parts.js`) when the world is built; it also puts `y` (its ground) and `body` into it. Lookout and Henson's Gap (Build 719) do this, and the four Swiss launches (Build 770, `VANS` in `jungfrau-career.js`). The view out of its windows is the world itself.

Test: `npm run van-home`. Without the switch, tests see the old buttons (`open({ van: true })` in `tests/page.cjs` turns it on).
