# Sink or Soar level editor (development only)
- `src/world/` goes into the game: `site-pieces.js` (the list of pieces, one entry each) and `site-edits.js` (applies a site's edits).
- `editor/` never goes into a game build. `tools/check-no-editor.mjs <game>` fails if it does.
- Build the page: `node tools/build-editor.mjs <game> <out>` then `node tools/pack-page.mjs <out> <index.html>`.
- Put the layer and saved edits into a copy of the game: `node tools/apply-to-game.mjs <game> <out> [edits.json]`.
- Tests: `tests/editor.cjs <fly|task|edit|save|sites|reload>` and `tests/plain.cjs` (see the top of each file).

## Which build it works with
- It builds on the game up to commit `74eeeed` (DEV Build 469, December 22, 2026), and has not been brought up to the newer builds yet.
- Later commits re-formatted the engine files, so `tools/apply-openings.mjs` stops with "cannot find the spot". Its anchors need updating first.
- Then see "For the level editor" in `docs/SIZE-REPORT-484.md`: map grids are now `cells`, and `mount`, `withMount` and `SW.game` are gone.
- To get a game folder it builds on: `git worktree add ../game-469 74eeeed`, then use `../game-469` as `<game>`.
