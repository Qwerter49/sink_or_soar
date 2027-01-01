# Sink or Soar

A browser hang-gliding game (three.js r128, plain scripts, no build step). Find code with [docs/SYSTEMS.md](docs/SYSTEMS.md)
before searching the repo.

**Reading this on `main`?** Work starts on `dev`: `git fetch origin dev && git checkout -B <your branch> origin/dev`. Most of
the files linked below are only there until a release brings them over.

## Branches and releases
- All work goes to `dev`, one commit per DEV build. Clones start on `main`: check out `origin/dev`.
- `main` is production. Push to it only on the owner's word. A release is one commit with a semantic version and a CHANGELOG
  entry, never a merge of `dev`. Read [docs/RELEASE-NEXT.md](docs/RELEASE-NEXT.md) and [docs/DEV-ONLY.md](docs/DEV-ONLY.md) first.
- Unfinished features sit behind an `SW_FEATURES` switch (on for `dev`, absent on `main`), listed in docs/DEV-ONLY.md.
- A thread's `claude/` branch is finished once its work is on `dev`. Cloud sessions can't delete branches (GitHub answers 403).
- `.github/workflows/pages.yml` is identical on `main`, `dev` and `dev-no-arcade`. Publishing joins the page's files (`tools/join-files.mjs`);
  the repo stays plain scripts.

## Builds
- Don't pick a build number: write `@@@` in its place everywhere, and leave `src/app/version.js` alone (`main` has a version string there).
- Commit title: `DEV Build @@@: what the player gets (SOS-205)`. What is not in the game: `Docs: ...`, `Tools: ...`.
- `npm run land` puts it on `dev`: it waits for your branch's check, fills in the number and joins what others landed. Never push to `dev` by hand.
  Then `npm run land -- --after`: your job is done when `dev` is green. If your build broke it, repair it or take it out at once (docs/TESTING.md).
- Add each build to "Next release" at the top of `CHANGELOG.md` (repo root) in a player's words, and to
  docs/RELEASE-NEXT.md with what to try if it is meant for the next release.
- Add a step to the DEV test list (`src/testdrive/entries.js`) for a new change.

## Code
- Scripts share one global scope, so load order in `index.html` matters. Stay on three.js r128.
- Follow [docs/CODE-STANDARD.md](docs/CODE-STANDARD.md). Keep layout-only changes apart from restructuring.
- Simulator work must not change the Arcade: check `arcade/index.html` before editing a shared file.
- After changing a site's texts, courses, ground, houses or roads, run `npm run site-cards`.

## Testing
`npm test` while you work, then push to your `claude/` branch: GitHub runs every test there in about 4 minutes, once per build.
Trial flights and pictures: `npm run side-by-side`, never one after another. Details: [docs/TESTING.md](docs/TESTING.md).
Change the golden flights only after a deliberate change of feel.

## Keep context small
- Never read these whole: `src/world/worlds/*-data.js`, `*-detail.js`, `lookout-hidem*.js`, `tests/golden/*.json`, and the
  files over 1,000 lines (`lookout.js`, `career.js`, `rivals.js`). Grep, then read the part you need.
- Read only the top of `CHANGELOG.md`. `docs/DESIGN-NOTES.md` and `docs/RELEASE-HISTORY.md` are archives: grep them.
- One job per thread. Which model and effort to use: [docs/OPTIMIZATION.md](docs/OPTIMIZATION.md).
