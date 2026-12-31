# Less text on screen: findings and plan

Looked at on `dev` Build 619 (2026-12-30) in headless Chromium with phone graphics, at 1440x900, 844x390 and 390x844. No game code is
changed yet: career, shop and workshop work is still landing on `dev`, and these findings are to be checked against it first.

**Not looked at:** results of a full day, competition or lesson, ANALYSIS, trophies, the DEV screen, controller setup, the
turnpoint HUD, pop-up messages in flight, Ultra graphics, a real phone or computer.

## Broken or overlapping

| #   | Where                                                                      | What happens                                                                                                  | Planned change                                         |
| --- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| 1   | WORKSHOP on the main menu, when the last site flown was the Training Hills | "The garage did not open ... Cannot read properties of undefined (reading 'name')". Lookout and Henson's open | Fix the workshop's site lookup                         |
| 2   | GRAPHICS SETTINGS, phone upright                                           | RESOLUTION and BRIGHTNESS run into their buttons                                                              | Wider label column, or label above the row             |
| 3   | Pause menu on a computer                                                   | "The browser refused tilt, so touch steers" on a machine with no touch screen (seen in the test browser only) | Hide the tilt note where the STEERING switch is hidden |
| 4   | Weather report, phone                                                      | Page 2 holds only the footnote under the table                                                                | Shorten the footnote so the report is one page         |
| 5   | Pick your task, phone sideways                                             | The TASK label sits under its buttons                                                                         | Label at the top of the group                          |

Home, set-up area, ramp and in-flight HUD showed no text drawn over other text or controls.

## Too much text

Words are all words on the screen, hidden notebook pages included.

| Screen                                                            | Words     | Pages on a phone      | Planned change                                                                                                                                                                                                     |
| ----------------------------------------------------------------- | --------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| HOW TO FLY                                                        | 995       | 7 sideways, 6 upright | One topic per tab (STEERING, LAUNCH, STAYING UP, LANDING, FULL DAY), at most 4 short lines each, more behind a MORE button. Drop the phone steering line on computers. Cut the full-day essay: the game teaches it |
| Career card "Your first full day"                                 | 430       | 3                     | Replace with Dusty, 4 short pages: take-over at 150 ft, the set-up area, launch hours, work. Energy, shop, repairs, landing out and parachute come up where they first matter                                      |
| Competition page                                                  | 418       | 4                     | Keep the choices. HOW IT WORKS (about 250 words) goes behind a button, told by Willie                                                                                                                              |
| Shop                                                              | 360       | 4                     | Efficiency breakdown behind a tap; one line per item                                                                                                                                                               |
| Tasks                                                             | 290       | 2 to 3                | Name and reward in the list; the description opens on a tap                                                                                                                                                        |
| Welcome, "Any time of the day", "You are a hill instructor" cards | 90 to 110 | 1                     | Make them talking cards: Dusty, Dusty and Willie                                                                                                                                                                   |

Talking-card pages stay under about 200 letters, as in `src/ui/talk-words.js`.

## Said twice

- `src/ui/career-cards.js` still holds the text of the h1, h2, mountain, aero, weekend, xc and comps cards. The people in `talk-words.js`
  tell those, and only the button word is used. Remove the unused text so nobody edits the wrong one.
- "Mountain flights: N. Next goal: ..." repeats on the set-up card and on every notebook page. Keep it on the set-up card, TASKS and LOGBOOK.
- Energy costs are spelled out on the full-day card, the rest page and the work page. Keep the numbers on the rest and work pages.
- Free-flight results show airtime in the points table and again in the boxes, and the score as the title and again as BEST.
- The set-up clock line and the weather report that opens on top of it say the same wind. Leave both: the line is what stays.

Settings switches repeated in SETTINGS, the pause menu and the home screen belong to the settings and systems cleanup, not to this.

## Built

Build 630: broken items 1 to 5, the unused card text, the repeated goal line and results boxes, HOW TO FLY (one topic at a time), the
competition page's HOW IT WORKS (told by Willie) and the shop.

Build 645: the full-day, welcome, "any time of day" and instructor cards are told by Dusty, and the task list shows descriptions behind
WHAT? in OPEN TASKS (from the 21st flight on); before that the one or two tasks show theirs.

## Order of work

1. Broken items 1 to 5.
2. Unused card text and the repeats.
3. Full-day card and the other three to talking cards.
4. HOW TO FLY, competition page, shop, tasks.
