# Flying site guide

A PDF for real pilots about real sites, weather, flying and aerotowing. `python3 build.py` writes `flying-site-guide.pdf` in ten seconds (needs `pip install markdown pypdf` and Chrome: set `CHROME_PATH` if it is not found). Last edition: 2 January 2027, 110 pages.

**Only real-world data.** Nothing from the game's thermals, courses, pilots or invented places. Every fact carries its source and how far to trust it. What was not found says "not found". Check closures and rules at their source again before each edition, and change `DATE` in `build.py`.

**The order:** learning to fly (physics first, landing last), weather, soaring and advanced flying, aerotowing, gliders and gear, then the site guides. Parts are the folders in `chapters/`, named in `PARTS` in `build.py`.

| To do this | Do that |
| --- | --- |
| **Add a site** | A file in `chapters/6-sites/`, in the shape of the others: contact and access, launches, landing fields, do not land, weather, events and tasks, sources. Second line: `<!-- index: Name; Other name = pattern -->` with the places for the index. Contents, numbers and pages follow by themselves. Add a line to the table in `chapters/6-sites/00-choose.md` and, if something is closed, to the warnings there |
| **Give it a relief map** | Add it to `MAPS` in `maps.py`, run `python3 maps.py <name>` (half a minute, needs the packages named there), then `![caption](pictures/map-<name>.jpg)` |
| **Add a competition's turnpoints** | The `.cup` file in `data/`, a line in `APPENDICES` in `build.py`; fields without a telling name in `KNOWN_FIELDS` |
| **Add a glider, a harness or gear** | A row in the tables of `chapters/5-gear/`, with the maker's own page as a source. Never the game's numbers |
| **Cite a source** in Parts One to Five | A line in `sources.tsv`, then `{key}` after the sentence. Only cited ones are printed |
| **Mark trust** in a site's chapter | `(Club)`, `(Third party)`, `(Measured)` become coloured marks |
| **Explain a word** | A line in `glossary.md`. It is sorted and indexed by itself |
| **Add to the index** | A line in `index-terms.txt`. The build names entries that it finds on no page |
| **Thank someone** | `credits.md`. Names as their own public pages give them. No private landowners |
| **Change a drawing** | `diagrams.py`, then `python3 diagrams.py` |
| **Change the look** | `style.css`; fonts in `fonts/` (SIL Open Font License) |

The book is printed twice, so that the contents and the index have the right page numbers; the build stops if they don't agree. Look at every page before you hand it on: `pdftoppm -r 60 -png flying-site-guide.pdf page`.
