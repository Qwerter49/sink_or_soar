# Code standard

Every file in this repo should be easy to read and safe to change by someone who has never seen it. This applies to new code now and to old code as it is brought up to it.

## Layout

- Scripts are laid out by [Prettier](https://prettier.io) 3 with the settings in `.prettierrc.json`; generated data files are listed in `.prettierignore`. To re-format: `npx prettier@3 --write src arcade tests tools` (scripts and stylesheets; the HTML pages are kept as written, since spaces between inline elements show on screen). A layout-only change must parse to the same program as before (compare the syntax trees, ignoring positions and comments).
- One statement to a line. Keep lines under about 140 characters.
- Long functions are split into named steps (small functions or clearly marked blocks), each doing one thing.
- Names say what a thing is (`groundSpeed`, `hangPoint`). Short names are fine only for the long-standing globals listed in each file's header (`S` the flight state, `E` the world engine, `GL` the current glider) and for loop counters and maths.

## Comments

- **Every file opens with a header:** what it is for, what uses it, and what it depends on (other files, globals, load order).
- **Every complex piece explains** what it does, why, and how to modify it: which numbers to change, their units, safe ranges, and what else moves with them.
- **Comments describe the code as it is now.** Who asked for a change and when belongs in CHANGELOG.md and git history. Keep a reason in a comment only when it still explains why the code is the way it is.
- **Generated data files** (`*-data.js`, `*-detail.js`, `lookout-hidem*.js`) are not readable line by line. Their header gives the grid, units, source, licence, how `src/util/unpack.js` unpacks them, and how they are regenerated (or that the generator is not in the repo yet). `tools/pack-map-data.cjs` does the packing.

## Safety

- **The game must play the same after a tidy-up.** Do layout-only changes separately from restructuring.
- **Prove a layout-only change** by comparing the parsed code before and after.
- **After any restructuring or rename,** run `npm run check`, `npm run smoke`, `npm run controls` and `npm run editor`. The scripts share one global scope, so check every use, in both `index.html` files too.
- **Menus and competitions have no automated test yet** (backlog SOS-155), so change them with extra care and say what was checked by hand.
