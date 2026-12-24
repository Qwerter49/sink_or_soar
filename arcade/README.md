# Arcade ("Europe")
The original, simpler game (Birg, Streif and Mystery Park; race, free flight and cross-country; medals, ghost, High/Low graphics), kept beside the Simulator.
Where the Arcade plays the same as the Simulator it loads the Simulator's own file from `../src/` (maths helpers, graphics, grass, steering, flight
state, base styles). `arcade/src/` holds only what is different here. `arcade/index.html` lists every file in load order.
- The switches for those shared files are set in `arcade/index.html`: `window.SW_FEATURES`.
- Its world engine and scoreboard are its own files: the Simulator's no longer hold what only the Arcade uses (cable cars, chalets, ranks).
- Saves are its own: the storage prefix is `groundhorny.arcade.`.
- After changing a shared file, open `arcade/index.html` too.
