#!/usr/bin/env python3
"""Builds the flying site guide PDF.  Needs: pip install markdown pypdf, and Chrome (set CHROME_PATH if it is not on PATH).
   python3 build.py [output.pdf]
How to add a site, a term, a source or a name: README.md. The contents, the index, the sources and the glossary put themselves together.
The book is printed twice: once to learn on which page everything lands, and once with those page numbers in the contents and the index."""
import base64, csv, glob, html, math, os, re, shutil, subprocess, sys, tempfile, unicodedata
import markdown, pypdf

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'flying-site-guide.pdf'))
DATE = '2 January 2027'

# Folder in chapters/, name of the part, title, what it holds. The front part has no title page.
PARTS = [
    ('0-front', '', '', ''),
    ('1-basics', 'Part One', 'Learning to fly', 'The physics of a glider, then rules and checks, launching, turning, stalls, and the approach and landing.'),
    ('2-weather', 'Part Two', 'Weather', 'Thermals, clouds, ridge lift, venturi, valley winds, convergence, foehn, wave and storms.'),
    ('3-soaring', 'Part Three', 'Soaring and going further', 'Staying up on ridges and in thermals, cross-country, landing out, and the limits of advanced flying.'),
    ('4-aerotow', 'Part Four', 'Aerotowing', 'The gear, the tow step by step, what to do when it goes wrong, and the signals.'),
    ('5-gear', 'Part Five', 'Gliders and gear', 'Choosing a glider, models and their figures, harnesses, the parachute, helmet and instruments, setting up and care.'),
    ('6-sites', 'Part Six', 'Site guides', 'Current warnings, then each site: launches, landing fields, places where you must not land, weather, seasons, events and real competition tasks.'),
]

# One entry per appendix: file, title, source page, reference launches for the "near" table and the chart.
APPENDICES = [
    ('tennessee-2024.cup', 'Tennessee and Georgia turnpoints (Tennessee Team Challenge 2024)',
     'https://airtribune.com/ttc-2024/info', [('Lookout', 34.89628, -85.44605), ('Henson Gap', 35.349331, -85.331661)]),
    ('florida-2022.cup', 'Florida turnpoints (Paradise Airsports Nationals 2022)',
     'https://airtribune.com/2022-paradise-airsports-nationals/info', [('Wilotree', 28.5342, -81.8466)]),
    ('valle-2024.cup', 'Valle de Bravo turnpoints (El Peñón Classic Race 2024)',
     'https://airtribune.com/el-penon-classic-race-2024', [('El Peñón', 19.06162, -100.09058)]),
]
LANDING_NAME = re.compile(r'(LZ$|LZ\b|FLD|Field|field|LAND)')
# Points a source names as a landing or goal field although the code does not say so (see the site's chapter).
KNOWN_FIELDS = {'PNO178', 'PEN213', 'LAGO', 'HONGOS', 'SAUCOL', 'CHERYL', 'GROSS'}
def is_field(code):
    return code in KNOWN_FIELDS or bool(LANDING_NAME.search(code))

def degrees(text):
    """SeeYou coordinate, ddmm.mmmN or dddmm.mmmW, to signed degrees."""
    value, side = float(text[:-1]), text[-1]
    d = int(value // 100)
    result = d + (value - 100 * d) / 60
    return -result if side in 'SW' else result

def read_cup(path):
    points = []
    with open(path, encoding='utf-8', errors='replace', newline='') as f:
        for row in csv.reader(f):
            if row and row[0].startswith('-----'):
                break
            if len(row) < 6 or row[0] == 'name':
                continue
            points.append((row[1] or row[0], degrees(row[3]), degrees(row[4]), float(row[5].rstrip('m') or 0), row[0]))
    return sorted(points, key=lambda p: p[0].upper())

def km(a, b, c, d):
    x = math.radians(d - b) * math.cos(math.radians((a + c) / 2))
    y = math.radians(c - a)
    return 6371 * math.hypot(x, y)

def link(lat, lon):
    text = f'{abs(lat):.5f} {"N" if lat >= 0 else "S"}, {abs(lon):.5f} {"E" if lon >= 0 else "W"}'
    return f'<a href="https://www.openstreetmap.org/?mlat={lat:.5f}&amp;mlon={lon:.5f}#map=16/{lat:.5f}/{lon:.5f}">{text}</a>'

def chart(points, refs, radius):
    """A position chart (no basemap): launches, fields with landing-like names, and other turnpoints within radius km."""
    lat0, lon0 = refs[0][1], refs[0][2]
    if len(refs) > 1:
        lat0 = sum(r[1] for r in refs) / len(refs); lon0 = sum(r[2] for r in refs) / len(refs)
    W = H = 640
    def xy(lat, lon):
        x = math.radians(lon - lon0) * math.cos(math.radians(lat0)) * 6371
        y = math.radians(lat - lat0) * 6371
        return W / 2 + x / radius * W / 2, H / 2 - y / radius * H / 2
    parts = [f'<svg viewBox="0 0 {W} {H}" class="chart">', f'<rect width="{W}" height="{H}" fill="#fbfaf6" stroke="#999"/>']
    for r in range(10, int(radius) + 1, 10):
        parts.append(f'<circle cx="{W/2}" cy="{H/2}" r="{r / radius * W / 2}" fill="none" stroke="#ddd"/>')
        parts.append(f'<text x="{W/2 + 3}" y="{H/2 - r / radius * H / 2 + 11}" font-size="10" fill="#999">{r} km</text>')
    taken = []
    for code, lat, lon, _, _ in sorted(points, key=lambda p: not is_field(p[0])):
        x, y = xy(lat, lon)
        if not (5 < x < W - 5 and 5 < y < H - 5):
            continue
        field = is_field(code)
        parts.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{3.5 if field else 1.8}" fill="{"#1a7f37" if field else "#888"}"/>')
        if field and all(abs(x - a) > 46 or abs(y - b) > 10 for a, b in taken):
            taken.append((x, y))
            parts.append(f'<text x="{x+5:.1f}" y="{y+3:.1f}" font-size="9" fill="#14532d">{html.escape(code)}</text>')
    for name, lat, lon in refs:
        x, y = xy(lat, lon)
        parts.append(f'<path d="M{x:.1f} {y-7:.1f} l6 11 h-12 z" fill="#b91c1c"/><text x="{x+8:.1f}" y="{y-5:.1f}" font-size="12" font-weight="bold" fill="#b91c1c">{html.escape(name)}</text>')
    parts.append(f'<text x="8" y="{H-8}" font-size="10" fill="#555">North is up. Green: landing fields by name or source. Grey: other turnpoints. Not a map for navigation.</text></svg>')
    return ''.join(parts)

def appendix(number, file, title, url, refs):
    points = read_cup(os.path.join(HERE, 'data', file))
    near = lambda p: min((km(p[1], p[2], r[1], r[2]), r[0]) for r in refs)
    out = [f'<h1 id="app{number}">Appendix {number}: {html.escape(title)}</h1>',
           f'<p><b>Competition file.</b> {len(points)} points from <a href="{url}">the competition page</a>. Coordinates as published. '
           'A turnpoint is a point to fly to, not a promise that you may land there.</p>',
           chart(points, refs, 45)]
    def table(rows):
        cells = ''.join(f'<tr><td>{html.escape(p[0])}</td><td>{link(p[1], p[2])}</td><td>{p[3]:.0f} m</td>'
                        f'<td>{near(p)[0]:.1f} km from {html.escape(near(p)[1])}</td></tr>' for p in rows)
        return f'<table><thead><tr><th>Code</th><th>Position</th><th>Height</th><th>Distance</th></tr></thead><tbody>{cells}</tbody></table>'
    fields = sorted((p for p in points if is_field(p[0])), key=near)
    if fields:
        out += ['<h2>Landing fields, by name or source</h2>', table(fields)]
    out += ['<h2>All points</h2>', table(points)]
    return '\n'.join(out), title

def read(name):
    return open(os.path.join(HERE, name), encoding='utf-8').read()

def read_sources():
    """sources.tsv: key -> (short name, title, author, address)."""
    rows = [line.split('\t') for line in read('sources.tsv').splitlines() if line.strip() and not line.startswith('#')]
    return {row[0]: row[1:] for row in rows}

SOURCES = read_sources()
cited = set()

def cite(match):
    key = match[1]
    if key not in SOURCES:
        sys.exit(f'Unknown source {{{key}}}: add it to sources.tsv')
    cited.add(key)
    short, title, author, url = SOURCES[key]
    return f'<a class="cite" href="{html.escape(url)}" title="{html.escape(title)}">[{html.escape(short)}]</a>'

def figure(match):
    """![caption](file) alone on a line: a drawing (svg) or a picture (jpg) with its caption."""
    tag = match[0]
    source, caption = re.search(r'src="([^"]+)"', tag)[1], re.search(r'alt="([^"]*)"', tag)[1]
    path = os.path.join(HERE, source)
    if source.endswith('.svg'):
        inside = read(source)
    else:
        inside = f'<img src="data:image/jpeg;base64,{base64.b64encode(open(path, "rb").read()).decode()}">'
    kind = ' class="map"' if 'map-' in source else ''
    return f'<figure{kind}>{inside}<figcaption>{caption}</figcaption></figure>'

def to_html(text):
    page = markdown.markdown(text.replace('{{DATE}}', DATE), extensions=['tables', 'sane_lists'])
    page = re.sub(r'<p>(<img [^>]+>)</p>', figure, page)
    page = re.sub(r'\{([a-z0-9]+(?:-[a-z]+)?)\}', cite, page)
    page = re.sub(r'\((Club|Third party|Measured|Competition file)\b([^()<]{0,60})\)', r'<span class="mark \1">\1\2</span>', page)
    page = re.sub(r'<td>(Club|Third party|Measured)([^<]{0,60})</td>', r'<td><span class="mark \1">\1\2</span></td>', page)
    page = page.replace('mark Third party', 'mark third')
    # Coordinates written as "35.1 N, 85.2 W" become map links.
    return re.sub(r'(\d+\.\d+) ([NS]), (\d+\.\d+) ([EW])',
                  lambda m: link(float(m[1]) * (-1 if m[2] == 'S' else 1), float(m[3]) * (-1 if m[4] == 'W' else 1)), page)

def plain(text):
    """For sorting: without accents, capitals and signs."""
    return re.sub(r'[^a-z0-9 ]', '', unicodedata.normalize('NFD', text).encode('ascii', 'ignore').decode().lower())

def glossary():
    terms = [line.split(': ', 1) for line in read('glossary.md').splitlines() if ': ' in line and not line.startswith('#')]
    return sorted(terms, key=lambda t: plain(t[0]))

def add_terms(entries, lines):
    """"Entry" or "Entry = regular expression"."""
    for line in lines:
        line = line.strip()
        if line and not line.startswith('#'):
            name, _, pattern = line.partition(' = ')
            entries[name] = re.compile(pattern or r'\b' + re.escape(name))

def glossary_pattern(term):
    word = re.escape(term)
    return re.compile(r'\b' + word + r'\b') if re.search(r'[A-Z]{2}|^V[a-z]{1,2}$', term) else re.compile(r'\b' + word + r'(s|es)?\b', re.I)

def ranges(pages):
    out = []
    for p in pages:
        if out and p == out[-1][1] + 1:
            out[-1][1] = p
        else:
            out.append([p, p])
    return ', '.join(str(a) if a == b else f'{a} to {b}' if b > a + 1 else f'{a}, {b}' for a, b in out)

MOST = 9   # an entry that stands on more pages than this names only those where it stands most often

def index_html(entries, texts, quiet):
    """texts: page number -> text of the page. Empty on the first printing, when every entry gets a stand-in."""
    found = {}
    for name, pattern in entries.items():
        counts = {p: len(pattern.findall(t)) for p, t in texts.items()}
        pages = [p for p, n in counts.items() if n]
        if len(pages) > MOST:
            pages = sorted(sorted(pages, key=lambda p: -counts[p])[:MOST])
        if pages:
            found[name] = ranges(pages)
        elif texts and name not in quiet:
            print('index: not on any page:', name)
    out, letter = ['<h1 id="index">Index</h1><p>Numbers are pages. An entry that stands on many pages names the ones that say most about it.</p><div class="index">'], ''
    for name in sorted(found if texts else entries, key=plain):
        if plain(name)[:1] != letter:
            letter = plain(name)[:1]
            out.append(f'<h3>{letter.upper()}</h3>')
        out.append(f'<p>{html.escape(name)} <span>{found.get(name, "000")}</span></p>')
    return ''.join(out) + '</div>'

def cover():
    """Ridge lines and a glider: a drawing, not a place."""
    ridges = ''.join(f'<path d="{d}" fill="{c}"/>' for d, c in (
        ('M0 560C90 520 130 470 210 480C290 490 330 400 420 410C520 420 560 340 650 370C730 395 770 350 816 330V1056H0Z', '#3d6f8f'),
        ('M0 690C110 640 190 590 290 610C390 630 450 520 560 545C660 565 720 500 816 480V1056H0Z', '#2b5673'),
        ('M0 820C130 770 240 720 350 750C470 780 560 660 660 690C730 710 780 670 816 650V1056H0Z', '#1c3f58'),
        ('M0 940C170 880 300 860 430 890C570 920 690 820 816 800V1056H0Z', '#10293c')))
    return (f'<div class="cover"><svg viewBox="0 0 816 1056" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f3550"/>'
            f'<stop offset=".5" stop-color="#6fa3bd"/><stop offset=".62" stop-color="#f3d9a8"/></linearGradient></defs><rect width="816" height="1056" fill="url(#sky)"/>{ridges}'
            '<path transform="translate(560 440) rotate(-14)" d="M0-16L78 20C50 18 24 20 0 12C-24 20-50 18-78 20Z" fill="#fff"/></svg>'
            f'<div class="words"><p class="over">A reference for hang glider pilots</p><h1>The Flying Site Guide</h1><p class="sub">How a hang glider flies, the weather that carries it, and eight places to fly</p></div>'
            f'<p class="edition">Edition of {DATE}<br>Real-world sources only. Always confirm with the local club before you fly.</p></div>')

def font_faces():
    out = []
    for family, name in (('Body', 'source-sans-3'), ('Head', 'source-serif-4')):
        for weight in (400, 600, 700):
            for part, area in (('', 'U+0000-00FF,U+2000-206F,U+2122,U+00B0'), ('-ext', 'U+0100-02BA,U+1E00-1EFF')):
                data = base64.b64encode(open(os.path.join(HERE, 'fonts', f'{name}{part}-{weight}.woff2'), 'rb').read()).decode()
                out.append(f'@font-face{{font-family:{family};font-weight:{weight};src:url(data:font/woff2;base64,{data});unicode-range:{area}}}')
    return ''.join(out)

def write_pdf(document, out):
    chrome = os.environ.get('CHROME_PATH') or next(filter(None, map(shutil.which, ('google-chrome', 'chromium', 'chrome'))), None)
    if not chrome:
        sys.exit('Chrome was not found: set CHROME_PATH')
    with tempfile.TemporaryDirectory() as tmp:
        source = os.path.join(tmp, 'guide.html')
        open(source, 'w', encoding='utf-8').write(document)
        subprocess.run([chrome, '--headless', '--no-sandbox', '--disable-gpu', '--no-pdf-header-footer', '--generate-pdf-document-outline',
                        f'--print-to-pdf={out}', 'file://' + source], check=True, capture_output=True)

def main():
    sections, contents, entries = [], [], {}     # sections: id, running title, html. contents: id, text, level
    number = 0
    for folder, part, title, blurb in PARTS:
        files = sorted(glob.glob(os.path.join(HERE, 'chapters', folder, '*.md')))
        names = [re.match(r'# (.+)', read(f))[1] for f in files]
        if part:
            listed = ''.join(f'<li>{html.escape(n)}</li>' for n in names)
            sections.append((folder, None, f'<div class="part"><p class="over">{part}</p><h1 id="{folder}">{title}</h1><p>{blurb}</p><ol start="{number + 1}">{listed}</ol></div>'))
            contents.append((folder, f'{part}: {title}', 0))
        for path, name in zip(files, names):
            text = read(path)
            for line in re.findall(r'<!-- index: (.+?) -->', text):
                add_terms(entries, line.split(';'))
            text = re.sub(r'<!--.*?-->', '', text, flags=re.S)
            key = 'ch-' + os.path.basename(path)[:-3] + '-' + folder[0]
            page = to_html(text)
            if part:
                number += 1
                label = f'{number}  {name}'
                page = page.replace('<h1>', f'<h1 id="{key}"><span class="number">{number}</span>', 1)
            else:
                label, page = name, page.replace('<h1>', f'<h1 id="{key}">', 1)
            sections.append((key, name, page))
            contents.append((key, label, 1))
    contents.append(('back', 'Reference', 0))
    for n, spec in enumerate(APPENDICES):
        letter = 'ABCDEFGH'[n]
        page, title = appendix(letter, *spec)
        sections.append((f'app{letter}', f'Appendix {letter}', page))
        contents.append((f'app{letter}', f'Appendix {letter}: {title}', 1))
    terms = glossary()
    add_terms(entries, read('index-terms.txt').splitlines())
    for term, _ in terms:
        entries.setdefault(term, glossary_pattern(term))
    sections.append(('glossary', 'Glossary', '<h1 id="glossary">Glossary</h1><dl>' + ''.join(f'<dt>{html.escape(t)}</dt><dd>{html.escape(d)}</dd>' for t, d in terms) + '</dl>'))
    rows = ''.join(f'<tr><td>[{html.escape(s)}]</td><td><a href="{html.escape(u)}">{html.escape(t)}</a></td><td>{html.escape(a)}</td></tr>'
                   for s, t, a, u in sorted((SOURCES[k] for k in cited), key=lambda s: [x.zfill(2) for x in plain(s[0]).split()]))
    sections.append(('sources', 'Sources', '<h1 id="sources">Sources</h1><p>The sources named in square brackets in Parts One to Five. Sources for the sites stand at the end of each site’s chapter. '
                     f'Web pages were read on or shortly before {DATE}; each title is a link.</p><table class="sources"><thead><tr><th>Short name</th><th>Title</th><th>Written or published by</th></tr></thead><tbody>{rows}</tbody></table>'))
    sections.append(('thanks', 'Special thanks', to_html(read('credits.md')).replace('<h1>', '<h1 id="thanks">', 1)))
    contents += [('glossary', 'Glossary', 1), ('sources', 'Sources', 1), ('thanks', 'Special thanks', 1), ('index', 'Index', 1)]
    for key in set(SOURCES) - cited:
        print('source never cited:', key)

    style = font_faces() + read('style.css')
    for n, (key, running, _) in enumerate(sections + [('index', 'Index', '')]):
        if running:
            running = running.replace('"', '')
            style += f'@page p{n} {{ @top-left {{ content: "The Flying Site Guide"; }} @top-right {{ content: "{running}"; }} }}'
        else:
            style += f'@page p{n} {{ margin: 0; @bottom-center {{ content: none; }} }}'

    def document(pages, texts):
        rows = ''.join(f'<p class="l{level}"><a href="#{key}"><span>{html.escape(text)}</span><i></i><b>{pages.get(key, "000")}</b></a></p>' if key != 'back'
                       else f'<p class="l0"><a><span>{text}</span></a></p>' for key, text, level in contents)
        body = ''.join(f'<section style="page:p{n}">{page}</section>' for n, (_, _, page) in enumerate(sections))
        return (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>The Flying Site Guide</title><style>{style}</style></head><body>{cover()}'
                f'<section class="contents"><h1>Contents</h1>{rows}</section>{body}<section style="page:p{len(sections)}">{index_html(entries, texts, {t for t, _ in terms})}</section></body></html>')

    def look(path):
        """On which page each heading stands, and the text of the pages that the index covers."""
        book = pypdf.PdfReader(path)
        where = {name.lstrip('/'): book.get_destination_page_number(d) + 1 for name, d in book.named_destinations.items()}
        pages = {key: where[key] for key, _, _ in contents if key != 'back'}
        first, last = pages[contents[0][0]], pages['appA']
        covers = {where[folder] for folder, part, _, _ in PARTS if part}
        return pages, {n: ' '.join(book.pages[n - 1].extract_text().split()) for n in range(first, last) if n not in covers}, len(book.pages)

    write_pdf(document({}, {}), OUT)
    pages, texts, _ = look(OUT)
    write_pdf(document(pages, texts), OUT)
    again, _, count = look(OUT)
    if again != pages:
        sys.exit('The pages moved between the two printings: the contents would be wrong')
    print(f'{OUT}: {count} pages')

main()
