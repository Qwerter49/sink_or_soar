# Asset library: gliders, parts and gear

Every glider, part and piece of gear in the simulator: what it looks like, where its model is made, and what is still missing. The game has no
model or picture files for these. Every one is built by code from three.js shapes, so the "asset" is the source file in the last column.
The Arcade has its own glider and is not listed here. As of DEV Build 600.

The pictures are taken in the game on Ultra graphics; phones draw simpler versions. To take them again:
`xvfb-run -a node tests/playtest/assets.cjs .`

## Gliders

![Falcon, Sport 3, Litespeed RX and Alpha in flight](assets/gliders.jpg)

| Glider                                   | Model                                                                                        | Made in                                                       |
| ---------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Falcon 4 170                             | Yes, with its single surface frame                                                           | `src/render/glider-model.js`, `airframe.js`                   |
| Sport 3 155                              | Yes, with its own outline, curved tips, battens and undersail                                | `src/render/wing-shape.js`, `glider-model.js`                 |
| Gecko 155                                | Yes, the same way as the Sport 3, with its own outline (DEV Build 633, [GECKO.md](GECKO.md)) | `src/render/wing-shape.js`, `glider-model.js`                 |
| Malibu 2 166                             | Yes, the same way as the Falcon (DEV Build 675, [MALIBU.md](MALIBU.md))                      | `src/render/airframe.js`                                      |
| Litespeed RX 4                           | Yes, the same way, without kingpost                                                          | `src/render/wing-shape.js`, `glider-model.js`                 |
| T3 144                                   | Yes, the same way, without kingpost, with its own outline (DEV Build 676, [T3.md](T3.md))    | `src/render/wing-shape.js`, `glider-model.js`                 |
| Alpha 235                                | Yes, with frame and wheels                                                                   | `src/render/glider-model.js`, `airframe.js`, `lesson-gear.js` |
| Folded wings, after a breakup in the air | Yes, made from the glider you fly, with its own sail                                         | `src/render/crash-fx.js` (`foldInAir`)                        |

## Sails

![The four career designs and the six menu color sets, from above](assets/sails.jpg)

| Sail                                                                                                                                            | Design                                                                         | Made in                                   |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ----------------------------------------- |
| School's Falcon, used Falcon, new Falcon, Alpha                                                                                                 | Yes, one each                                                                  | `src/render/sails.js`                     |
| Used and new Sport 3, used and new Litespeed                                                                                                    | None of their own: the menu colors, or what you pick in the workshop (SOS-248) |                                           |
| Menu colors (six sets)                                                                                                                          | Yes                                                                            | `SCHEMES` in `src/render/glider-model.js` |
| Undersails of the Sport 3 and the Litespeed                                                                                                     | Yes, three panels in the sail's own colors                                     | `UNDER` in `src/render/sails.js`          |
| Six topsail designs, five undersail designs, 12 colors for each panel (the workshop)                                                            | Yes                                                                            | `src/render/sail-paint.js`                |
| Moyes Gecko: Technora, Flash, Asymmetric and Dacron, in Moyes' own colors, with the Gecko name or the Moyes bird printed on top (picture below) | Yes (DEV Build 633)                                                            | `src/render/sail-layouts.js`              |
| Moyes Malibu: rim, mainsail (cloth or Technora) and undersurface in Moyes' colors, with the name on top                                         | Yes (DEV Build 675)                                                            | `src/render/sail-layouts.js`              |
| Wills Wing T3: the W, film on top (picture in [T3.md](T3.md))                                                                                   | Yes (DEV Build 676)                                                            | `src/render/sail-layouts.js`              |
| The Moyes bird on the Litespeed's Moyes design                                                                                                  | Yes (DEV Build 633)                                                            | `src/render/sail-layouts.js`              |
| Torn or patched sail                                                                                                                            | Missing (SOS-249)                                                              |                                           |

![The Gecko's four sails, the bird in place of the name, and the Litespeed with the bird, from above and below](assets/gecko-sails.jpg)

## Parts

![Base tubes, instrument, kingpost, down tubes and single surface frame](assets/parts.jpg)

| Part                                                               | Model                               | Made in                                              |
| ------------------------------------------------------------------ | ----------------------------------- | ---------------------------------------------------- |
| Base tubes: straight, speed bar, aero speed bar, each raw or black | Yes, on any glider                  | `src/render/base-tube.js`                            |
| Speed base tube (shop part)                                        | Yes: without it the bar is straight | `src/config/glider-setup.js` (`BARE`)                |
| Down tubes, king post: round or streamlined, raw or black          | Yes                                 | `src/render/glider-model.js`, `ultra/craft-frame.js` |
| Yarn and prayer flags on the kingpost                              | Yes                                 | `src/render/telltale.js`                             |
| Wires, single surface crossbar and battens                         | Yes                                 | `src/render/glider-model.js`, `airframe.js`          |
| VG rope and cleat                                                  | Yes                                 | `src/render/vg-rope.js`                              |
| Wheels: slim, big                                                  | Yes                                 | `src/render/lesson-gear.js`                          |
| Spare tube, spare control frame                                    | Missing (SOS-250)                   |                                                      |

## The workshop

![Topsail and undersail designs, bars, wheels, tubes and telltales](assets/workshop.jpg)

What each glider can wear is one list: `PARTS` in `src/config/glider-setup.js`. The garage, its light and the pictures on the cards are made in `src/workshop/`.

## Gear

![Pod harness, apron harness, both helmets and gloves](assets/gear.jpg)

| Gear                                                  | Model                                                                           | Made in                                                                        |
| ----------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Pod harness                                           | Yes                                                                             | `src/render/glider-model.js`, `ultra/craft-pilot.js`                           |
| Woody Valley Tenax 4 racing harness                   | Yes                                                                             | `src/config/glider-setup.js`, `render/glider-model.js`, `ultra/craft-pilot.js` |
| Woody Valley Libero harness, seven side stripe colors | Yes                                                                             | `src/config/glider-setup.js`, `render/glider-model.js`, `ultra/craft-pilot.js` |
| Apron harness, jeans, sneakers                        | Yes                                                                             | `src/render/lesson-gear.js`, `ultra/craft-apron.js`                            |
| Full face helmet                                      | Yes, but it comes with the pod, bought or not (SOS-245)                         | `src/render/glider-model.js`, `ultra/craft-pilot.js`                           |
| Open helmet                                           | Yes (comes with the apron)                                                      | `src/render/lesson-gear.js`                                                    |
| Thermal assistant vario                               | Yes                                                                             | `src/render/vario.js`, `vario-screen.js`                                       |
| Simple vario                                          | Missing: it is the same instrument (SOS-246)                                    |                                                                                |
| Parachute                                             | Yes, open in the air after a breakup; not drawn packed on the harness (SOS-242) | `src/render/parachute.js`                                                      |
| Gloves                                                | Yes, but worn whether owned or not (SOS-243)                                    | `src/render/hands.js`, `ultra/craft-pilot.js`                                  |
| Warm jacket, warm pants                               | Missing (SOS-243)                                                               |                                                                                |

![A folded wing falling, and the same glider under the parachute](assets/breakup.jpg)

## Pictures in the shop

The career SHOP (`src/modes/career.js`, `src/ui/career-ui.js`) shows words only: no item has a picture (SOS-251). What is sold at the office is shown in the world (`src/ui/setup-shop.js`, Build 702): used gliders as posters with a photo of the glider set up, and gear, parts and spares under the porch, modelled in `src/render/shop-gear.js` (Build @@@), not the models above: `PIECES` says what each is made of and where it lies, `PAINT` what is painted on it, in one picture that all share. The card of a piece shows a photo of it. Pictures: `tests/playtest/gear.cjs`.
