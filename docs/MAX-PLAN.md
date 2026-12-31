# Max graphics: what is left to do

Max is the level above Ultra (LEVEL in GRAPHICS SETTINGS), first playable in DEV Build 491 and in production since 494r, where it is picked by hand. This is the list of known work, the most useful first. Times are on a GTX 980 Ti at 1920 x 1080; 60 frames a second leave 16.7 ms.

## Still open since it went to production

1. **The first start takes about a minute** on the computer above, once in each browser and again after a change to the shaders; later starts take about 10 s. The loading screen says so now. Shorten it: fewer shaders than the 140 there are, or several made at the same time.
2. **A second pair of eyes on the code.** Each part was read by its own second builder. Nobody has reviewed the joined whole (about 10,000 new lines in `src/render/ultra/`).
3. **Watch real flights.** Look for shimmer in the treetops and trees that change form while you fly. The owner did on 2026-12-31 and found the ground blurring at launch, and ghosts in the clouds and round the pod while going prone. The causes were in how `src/render/ultra/lens.js` and `clouds-max.js` add up the frames; both are changed on DEV. Judge such things in motion: a still picture sharpens within half a second and hides them.
4. **Not looked at yet on the joined version:** a good flared landing on the feet, a medium crash, every glider in every colour, and the step down from Max to Ultra on a slow computer.
5. **Graphics memory.** Added up from sizes it is about 700 MB more than High needs. Measure it, and try a card with 2 GB.

## What still looks like a game

1. **Woods between 500 and 1,000 m:** built in Builds 741 and 742. The sheet of treetops has no flat pieces on steep hills any more, and treetops along a hill's top line; single trees stand out to about 1,000 m low over the woods and 540 m high over them (`follow` in `src/render/ultra/forest.js`). Still open: the single trees are a little yellower than the sheet behind them.
2. **Trees from under 10 m:** leaves sit on cards you can make out, limbs are short and thick, pines are weaker than the hardwoods.
3. **Inside a cloud** it is an even grey. Cloud suck now takes you in there, so it deserves shapes and light that change.
4. **Cloud towers** sometimes stand up like a thumb, and small crumbs float beside a cloud.
5. **Buildings, cars and boulders** are plain shapes with good surfaces.
6. **The cliff by launch** has a smooth outline: ledges and joints are painted on, not cut in. (From a mile out on both sides they are cut in since DEV Build 738: [CLIFFS.md](CLIFFS.md).)
7. **Houses in the woods** have a clearing from afar that closes as you come within about 500 m.
8. **Hedges, bushes and ponds** in the fields are flat below about 150 m.
9. **The slope at the Henson's Gap launch** has blurry dark patches and a fine weave in the grass.

## Around it

1. Screenshots in the README on Max: `node tests/playtest/screenshots.cjs <folder> --level max`.
2. Decide whether strong computers should start on Max. Now everyone starts on Ultra, and Max is picked by hand.
