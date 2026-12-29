# Sink or Soar level editor (development only)

Shape the ground, cut or plant forest, move or hide buildings, place pieces, draw roads, set tasks, race gates and lift, then test fly the result.
Players never get it: GitHub Pages publishes only the game's own files.

## Open it

From the repo's top folder, start a web server and open the editor on a computer with a mouse:

1. `npx http-server . -p 8000 -c-1`
2. http://localhost:8000/level-editor/

There is nothing to build. The page reads the game's own `index.html` each time it opens and adds the editor to it, so it always runs on the
build that is checked out. After a pull, reload the page.

- Your work is kept in the browser, for each site. Use File to export it, and to open it again somewhere else.
- The editor uses High graphics, never Ultra: Ultra plants its own trees and grass once, when a site loads, so it would not follow your changes.
  A game with your edits in it has Ultra as usual.
- Test flights do not touch the game's saves or best scores in that browser.

## How it stays in step with the game

- **It uses the game's real code.** What the editor needs from the engine is part of the engine: the section "For the level editor" at the end of
  `src/world/engine-world.js`, `redo` in `terrain-tiles.js` and `canopy.js`, `reset` in `ridge-lift.js`, and `addTask` in `src/modes/xc.js`.
  The game itself never calls these, so they change nothing for players.
- **What it needs is one list:** `editor/needs.js`. If a build lacks something on it, the editor says what when it opens.
- **A test runs on every push:** `npm run editor` (under a minute), also a step of the Check workflow. It builds, edits, flies, undoes and saves
  on both sites, and checks that an unedited game is exactly the same with the edit layer in it.

New tasks, gliders and scenery need no change here. For a new site, see point 3 below.

## When a build breaks it

1. `npm run editor` names what fails, and so does the editor's own screen if a name is gone.
2. A renamed or moved part: use the new name in the editor, and in `editor/needs.js`.
3. A new function on a site (`SW.worlds.<key>`) that answers for the ground, the woods or the lift: wrap it under "Every site's functions" in
   `src/world/site-edits.js`, or it will not see the edits.
4. A moved script in `index.html`: `editor/page.mjs` looks for `world-files.js` and `main-loop.js` by name.

## What is here

| Part                       | What it is for                                                                      |
| -------------------------- | ----------------------------------------------------------------------------------- |
| `index.html`               | Opens the editor on the game in this repo                                           |
| `src/world/site-pieces.js` | The pieces you can place, one entry each                                            |
| `src/world/site-edits.js`  | Lays a site's edits over the site. This and the pieces are all an edited game needs |
| `editor/`                  | The editor's screen. Never goes into a game                                         |
| `tests/editor.cjs`         | The test                                                                            |

## Tools

- An edited game to fly or share: `node level-editor/tools/apply-to-game.mjs <output folder> edits.json`. Works on computers and phones.
- The editor as one page to share: `node level-editor/tools/build-editor.mjs <folder>`, then `node level-editor/tools/pack-page.mjs <folder> <page.html>`.
- `node level-editor/tools/check-no-editor.mjs [game]` fails if a game carries any part of the editor. The test runs it too.
