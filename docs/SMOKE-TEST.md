# Pilot smoke test (SOS-4)

Run before each pilot build. About 15 minutes per browser. Mark each row pass (P), fail (F) or not run (-), and paste the filled table into the release note.

Browsers: Chrome (PC), Safari (Mac or iPhone), Firefox (PC), and one phone (Android Chrome or iPhone Safari).
Setup: open the build link fresh (private window), Lookout Mountain, Free flight, Falcon 4, Medium wind, unless a row says otherwise.

| # | Check | Pass when | Chrome | Safari | Firefox | Phone |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Load | Menu shows within 20 s; build number on the menu matches the release; no error banner | | | | |
| 1a | Phone menu | Phone: the menu opens on a still picture; the first LAUNCH shows the download and build steps, then the ramp; MENU brings the picture back and the same site launches again at once | - | - | - | |
| 2 | Graphics pick | PC opens on full graphics, phone on the phone profile; `?gfx=phone` / `?gfx=full` switch it | | | | |
| 3 | Dev tools hidden | No SKIP TO FINAL, AUTO WINGOVERS or other dev buttons without dev mode | | | | |
| 4 | Launch | Tap/Space runs down the ramp; the glider leaves at the lip; feet never sink into the ramp; tap again goes prone | | | | |
| 5 | Blown launch | Holding full push-out on the run pops the nose: NOSE POPPED, then LAUNCH AGAIN works | | | | |
| 6 | Ridge soar | Medium wind: fly along the ridge in front of launch for 60 s without losing height | | | | |
| 7 | Thermal | Find a thermal (vario climbs) and gain 300 ft in it | | | | |
| 8 | Controls | Roll and pitch respond on keys (PC) or on the picked STEERING (phone: try TILT, then TOUCH; the other one does nothing); small inputs give small turns | | | | |
| 9 | Sim speed | 2x, 5x and 10x each toggle on and off; the glider stays flyable | | | | |
| 10 | Pause | II stops the flight; RESUME carries on; RESTART and MENU work | | | | |
| 11 | Land | Upright on final, flare near the ground: a landing grade shows, then the results screen | | | | |
| 12 | Crash | Fly into the trees or ground: crash shows, then LAUNCH AGAIN works | | | | |
| 13 | Results and analysis | Results show score and time; ANALYSIS opens and closes | | | | |
| 14 | Settings | Units, sound and HUD toggles change at once and survive a reload | | | | |
| 14a | Graphics settings | SETTINGS > GRAPHICS SETTINGS and GRAPHICS in the pause menu: a change shows behind the page and survives a reload; BACK TO (the level) puts it back | | | | |
| 15 | Other gliders | Sport 3 and Litespeed RX each launch and fly | | | | |
| 16 | Other modes | Cross-country and Race each start and the first turnpoint or gate shows | | | | |
| 17 | Henson's Gap | Loads and launches | | | | |
| 18 | Frame rate | Feels smooth on Lookout (30 fps or better where a counter is shown) | | | | |
| 19 | Feedback link | The "Send feedback" link opens the pilot feedback form | | | | |

Notes: device model, browser version, anything odd.
