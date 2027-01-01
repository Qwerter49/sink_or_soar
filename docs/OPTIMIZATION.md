# Models, effort and tokens

Written 2027-01-01 from this project's own threads. The sample is small and the jobs were not alike, so read the model advice as
judgment with some evidence behind it, not as a measured comparison.
This page is about what Claude costs. The game's own speed is in [PERFORMANCE.md](PERFORMANCE.md).

## Which model, which effort

| Work | Use | Basis |
| --- | --- | --- |
| Features with a clear brief: career rules, menus, cards, text, docs, tests | Sonnet, medium | The owner's rule. Three threads (payment plans, Dusty's briefing, free Falcon) landed for about $2 to $5 each |
| Work across many files or real-world data: a new map or career chapter, lidar terrain, the Tour, releases | Opus, medium | The owner's rule for hard work. Swiss career about $22, cliffs $13, the Tour $13, release $10 |
| Flight physics, architecture, hard debugging | Opus; raise effort only if medium does not converge | The owner's rule. No thread here compares effort levels |
| A whole new game mode or a large new system (aerotow) | Opus first; Fable only when the owner asks for it | Fable built them well but cost most: aerotow $24 (medium), great day $34 (high) |
| Coordinating | Opus, low | Works so far; its context grows all day |
| Small one-line fixes | Haiku or Sonnet, low | Judgment. Haiku made only Builds 603 to 617; its sunrise (615, 617) was redone by Sonnet in 620. Don't give it work judged by eye |

Costs are the session records' estimates, not bills. Every sampled thread but one ran at medium.

No model here was safe from slips, so the checks matter more than the model: Sonnet's Build 733 flew the landing pattern the
wrong way round (found in 761), and the Opus release thread left two switches out of v1.1.0 (fixed in v1.1.1).

## Where the tokens go

A thread rereads its whole context on every step. The sampled threads wrote 20,000 to 340,000 tokens each but reread
3 to 50 million, and ended holding 94,000 to 334,000. So the cost is **how much a thread holds, times how many steps it takes**.

- **One job per thread.** Start a new thread for the next ask, even a related one.
- **Start from the map.** CLAUDE.md, then docs/SYSTEMS.md, then the file's header comment.
- **Read parts.** Grep first. The big ones: `lookout.js` 2,700 lines, `career.js` 2,200, `rivals.js` 1,900, DESIGN-NOTES.md 125 KB,
  FULL-DAY.md 52 KB, README.md 42 KB.
- **Keep command output short.** Pipe long runs through `tail` or print failures only.
- **Pictures cost.** Look at a few at scale 1; use scale 2 only for pictures the owner will see.
- **Fewer steps.** Put independent commands in one step.
- **Project memory** is an index plus small topic notes (under 4 KB each). The index is loaded by every thread: one line per
  note, no history. Finished queues and night logs get deleted, not kept.
- **docs/RELEASE-NEXT.md** holds only what is still ahead; what has shipped goes to docs/RELEASE-HISTORY.md at each release.
