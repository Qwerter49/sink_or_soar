# Flying site guide

A PDF for real pilots about real sites. `python3 build.py` writes `flying-site-guide.pdf` (needs `pip install markdown` and Chrome).

- **Only real-world data.** Nothing from the game's thermals, courses, pilots or invented places.
- One file per site in `chapters/`; competition turnpoint files in `data/` (add the file to `APPENDICES` in `build.py`).
- Every fact carries its source and how far to trust it. What was not found says "not found".
- Adding a site: copy the shape of a chapter (contact and access, launches, landing fields, do not land, weather, events, sources).
