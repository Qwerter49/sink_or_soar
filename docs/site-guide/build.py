#!/usr/bin/env python3
"""Builds the flying site guide PDF.  Needs: pip install markdown, and Chrome (set CHROME_PATH if not on PATH).
   python3 build.py [output.pdf]
Chapters are chapters/*.md in name order. Turnpoint appendices come from data/*.cup (SeeYou format)."""
import csv, glob, html, math, os, re, shutil, subprocess, sys, tempfile
import markdown

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'flying-site-guide.pdf'))
DATE = '1 January 2027'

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
KNOWN_FIELDS = {'PNO178', 'PEN213', 'Hongos', 'SaucoLZ', 'CHERYL', 'GROSS'}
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

def main():
    body, contents = [], []
    for i, path in enumerate(sorted(glob.glob(os.path.join(HERE, 'chapters', '*.md')))):
        text = open(path, encoding='utf-8').read()
        title = re.match(r'# (.+)', text).group(1)
        page = markdown.markdown(text, extensions=['tables'])
        page = page.replace('<h1>', f'<h1 id="ch{i}">', 1)
        # Coordinates written as "35.1 N, 85.2 W" become map links.
        page = re.sub(r'(\d+\.\d+) ([NS]), (\d+\.\d+) ([EW])',
                      lambda m: link(float(m[1]) * (-1 if m[2] == 'S' else 1), float(m[3]) * (-1 if m[4] == 'W' else 1)), page)
        body.append(f'<section>{page}</section>')
        contents.append((f'ch{i}', title))
    for n, spec in enumerate(APPENDICES):
        letter = 'ABCDEFGH'[n]
        page, title = appendix(letter, *spec)
        body.append(f'<section>{page}</section>')
        contents.append((f'app{letter}', f'Appendix {letter}: {title}'))
    toc = ''.join(f'<li><a href="#{a}">{html.escape(t)}</a></li>' for a, t in contents)
    style = '''
    @page { size: letter; margin: 18mm 15mm; @bottom-center { content: counter(page); font: 9pt sans-serif; color: #666; } }
    body { font: 10pt/1.4 "DejaVu Sans", "Liberation Sans", sans-serif; color: #111; margin: 0; }
    section { break-before: page; } .cover { padding-top: 45mm; }
    .cover h1 { font-size: 30pt; border: 0; } .cover li { margin: 3px 0; }
    h1 { font-size: 18pt; border-bottom: 2px solid #1f4e79; color: #1f4e79; padding-bottom: 3px; }
    h2 { font-size: 13pt; color: #1f4e79; break-after: avoid; margin-top: 16px; } h3 { break-after: avoid; }
    table { border-collapse: collapse; width: 100%; font-size: 8.6pt; margin: 6px 0 10px; }
    th, td { border: 1px solid #bbb; padding: 3px 5px; text-align: left; vertical-align: top; }
    th { background: #e8eef5; } tr { break-inside: avoid; } thead { display: table-header-group; }
    blockquote { border-left: 5px solid #b91c1c; background: #fdf0ef; margin: 8px 0; padding: 6px 12px; }
    a { color: #1f4e79; text-decoration: none; } .chart { width: 100%; max-height: 165mm; break-inside: avoid; }
    '''
    document = (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Flying Site Guide</title><style>{style}</style></head><body>'
                f'<div class="cover"><h1>Flying Site Guide</h1><p>Real-world information for hang glider pilots learning new sites.<br>'
                f'Edition of {DATE}. Always confirm with the local club before flying.</p><ul>{toc}</ul></div>{"".join(body)}</body></html>')
    chrome = os.environ.get('CHROME_PATH') or shutil.which('google-chrome') or shutil.which('chromium') or shutil.which('chrome')
    with tempfile.TemporaryDirectory() as tmp:
        source = os.path.join(tmp, 'guide.html')
        open(source, 'w', encoding='utf-8').write(document)
        subprocess.run([chrome, '--headless', '--no-sandbox', '--disable-gpu', '--no-pdf-header-footer',
                        f'--print-to-pdf={OUT}', 'file://' + source], check=True, capture_output=True)
    print(OUT)

main()
