# Testing

What to run, when, and what GitHub does by itself.

## The short version

1. While you work: `npm test -- roll stalls` runs the tests you name. `npm test` alone picks them from what you changed.
2. When it is done: push to your own branch (`claude/...`). GitHub runs the full set there in about 4 minutes. Don't run the full set
   on your own machine: with four cores it takes seven times as long.
3. `npm run land`: waits until that is green, gives the build its number and puts it on `dev` ("Putting a build on dev", below). Each build is checked
   once on its branch, not again because another build landed meanwhile.
4. A release goes to a branch `release/v1.2.0` first. Push to `main` only when that branch is green.

## Putting a build on dev

Write `@@@` wherever the build's number belongs: the commit title (`DEV Build @@@: what the player gets`), CHANGELOG.md, RELEASE-NEXT.md, the
test list (`builds: 'Builds 808, @@@'`), comments. Leave `src/app/version.js` alone. Commit, push to your `claude/` branch, then:

1. `npm run land` (give the command 10 minutes). It waits for the check of your branch, joins your work with what others put on `dev` meanwhile,
   fills in the number and the time, runs the quick tests on the result (half a minute) and pushes it as one commit. Lines that two builds both added to
   the changelog, the release notes, the systems list or the test list are all kept. Your own folder stays untouched until it is done; afterwards your
   branch holds `dev` as it is now, ready for more work, and needs no push. `-- --dry` pushes nothing.
2. Tell the owner. The DEV page has the build in under a minute.
3. `npm run land -- --after` waits for the check on `dev`. **The thread stays open until this says green.**

What can come up:

- **Your branch is red:** repair, push, land again.
- **Another build changed the same lines of code:** it names the files and pushes nothing. `git merge origin/dev`, settle them, run their tests, push, and
  land again. Only this costs a second check.
- **The check on dev is red after you landed:** `--after` runs the failed tests with your build and without it, and says which it is.
  - *Your build:* repair it right away and land with `-- --fix`. If that takes more than about 10 minutes, take it out first:
    `npm run land -- --undo=820`. That is a build of its own, and players on DEV are back on what worked.
  - *Chance:* it gives the command that runs the failed part once more.
  - *A newer or earlier build:* that thread repairs it. If it is closed, tell the coordinator.
- **dev is red:** nobody else can land until it is repaired, so DEV can't stay broken under new builds.
- **A hand-set number** still works and is changed when it is taken, but `@@@` is safer.

Tools, tests and documents land the same way, without a number, when the title starts with `Tools:`, `Tests:`, `Docs:` or `Pages:`.
None of this is for `main`: a release keeps its full check on a `release/` branch.

## Long trial flights and pictures

Never fly variants one after another in a loop. Give each its own command:

    npm run side-by-side -- "node /tmp/try.cjs 5 20" "node /tmp/try.cjs 7 30" "node /tmp/try.cjs 5 40"

They run at the same time, one for each core, and all stop after 5 minutes (`--limit=300`, in seconds); what each has said by then is shown. For
pictures add `--jobs=2`, as drawing without a graphics card takes several cores. Start with few flights for each variant, and fly more only for
the two or three that are close. Don't run it beside a test run on the same machine.

## Trying things out on the owner's computer

Feel, looks, menus and words take many small tries. Don't push each one:

1. Work in the folder on the owner's computer (`C:\claude\sink_or_soar`), one thread at a time. A cloud thread works on a copy of its own,
   which the owner can't see without a push, so ask for a thread on the computer when many tries are likely.
2. The owner double-clicks `Play local.bat` once. The game opens at http://localhost:8000, and a refresh shows each change. It needs
   Windows only. Elsewhere: `python3 -m http.server 8000`.
3. After each change run `npm run test:quick`, nothing more.
4. When the owner likes it: one build, one push to your own branch for the full check, then `npm run land`.

The local game has its own saves. A phone can't reach it: for that, push to `dev`; the DEV page follows about 40 seconds later and doesn't
wait for the tests.

## Commands

| Command | Runs |
| --- | --- |
| `npm test` | the quick set, and the tests of the files that differ from `origin/dev` |
| `npm test -- roll stalls` | these tests. The name is the file's name in `tests/` |
| `npm test -- career -- energy` | one test, with what it takes after its name |
| `npm run test:quick` | syntax, `smoke` (the page loads, every glider launches), `controls` (the golden flights): under half a minute |
| `npm run test:all` | everything that runs in Node |
| `npm run test:browser` | the five that need a real browser (Playwright): `move`, `pad-menus`, `scenic`, `calm-sound`, `golden-sound` |
| `npm run test:map` | works out again which test covers which file |

`-- --list` only shows what would run, `-- --since=<commit>` compares with another commit than `origin/dev`.

Each test is one line of output; only a failing one shows its checks. The full output is in the folder named on the last line. To look into
one failure, run that test by itself (`node tests/<name>.cjs`), not the set.

## Which tests a change needs

`npm test` looks at each changed file:

1. a rule in `tests/sets.json`, where one fits (documents need none, of `src/render/ultra/` only the count of pictures per shader runs without a graphics card, `tests/max-textures.cjs`);
2. otherwise `tests/map.json`: the tests in which code of that file ran, beyond what runs when a page just loads;
3. a script in neither, such as new code or map data, can change anything: everything.

Shared code (the flight model, the main loop, the wind) is in nearly every test, so a change there picks nearly all of them. When the
choice is long, `npm test` says so and runs only the quick set: push to your branch and let GitHub do it.

The choice is a help while you work, never the gate. A script can change a test that the map doesn't know of, so GitHub always runs everything.

## Adding a test

Put `tests/<name>.cjs` there, exiting with 1 when something fails. It runs on GitHub by itself; there is no list to add it to.
Load the game with `tests/harness.cjs` (no page) or `tests/page.cjs` (menus and buttons). Keep chance out of it: both seed
`Math.random` and hold the date, because some of the weather is drawn from the clock. A launch still has to wait for a good wind.

`tests/sets.json` holds the exceptions: `browser`, `quick`, `slow` (left out, each with the reason), `rules`, and `seconds`, the processor
time of each on GitHub (the "s of work" in its log). The seconds only share the work out evenly: correct them when one share takes much
longer than the others.

Run `npm run test:map` about once a month or after large changes: half an hour with four cores. For a new test alone: `npm run test:map -- <name>`.

## What GitHub does

- **Check** (`.github/workflows/check.yml`): the full set on eight machines at once, and the browser tests on a ninth, for pushes to `main`, `dev`,
  `release/**` and `claude/**` and for pull requests. One failure does not hide the others. A push of documents only is not checked. A newer
  push to the same branch stops the older check, except on `main` and `release/**`. It costs nothing: the repository is public.
- **Pages** (`.github/workflows/pages.yml`): puts `main`, `dev` and `dev-no-arcade` on the web, in about half a minute, whether or not the check passed.
  It joins the page's files on the way (`tools/join-files.mjs`); the test `joined` runs the game that way.

A red check on `dev` is fixed before the next build goes there: `npm run land` refuses until then.

## Left out of the full set

- `florida-tasks`: takes 5 minutes, and the 40 km task (`xs3`) ends in the trees on the Falcon. Florida is off until its map is reworked.
- `easy-soaring/ride-falcon` and `ride-rx`: on the Falcon two thermal rides, one picked at 10x and one at 20x, end before the top.

`npm test -- <name>` runs them, and `npm run test:all -- --slow` adds them to the rest.

## What no test here sees

Real phones, controllers and graphics cards, how the game feels, and how it looks: [tests/playtest/PLAYTEST.md](../tests/playtest/PLAYTEST.md) makes
pictures of a build, and [SMOKE-TEST.md](SMOKE-TEST.md) is the list for a person.

## Numbers behind this (2027-01-01)

| | Before | Now |
| --- | --- | --- |
| Full check on GitHub | 21 minutes in the middle, 29 at worst, one test after another | 3 min 20 s (from 3 to 7 min on a slow day for GitHub's machines), nine machines at once |
| Test files in it | 68 of 94 | all but the two under "Left out" |
| After a first failure | nothing behind it ran | the rest runs |
| Output of a green run | 172,000 characters | about one line for each test |

In the last 67 runs before the change, 20 failed. None was chance: four causes, each of them red for several builds (8, 5 and 6 on `dev`, and
v1.1.0 on `main`, where two switches were missing). The median time between two pushes to `dev` was 4 minutes, so a 21 minute check
always answered several builds too late.
