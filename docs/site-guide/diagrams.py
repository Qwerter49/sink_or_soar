"""Draws diagrams/*.svg.  Run in docs/site-guide: python3 diagrams.py"""
W=640
DEFS='<defs><marker id="%s-a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#1f5f8b"/></marker><marker id="%s-r" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#b3261e"/></marker><marker id="%s-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#1c7a3d"/></marker></defs>'
SKY,LAND='#eaf2f8','#c9cfa8'
class D:
    def __init__(s,n,h,sky=SKY): s.n,s.h,s.b=n,h,[f'<rect width="{W}" height="{h}" rx="6" fill="{sky}"/>']
    def raw(s,x): s.b.append(x)
    def land(s,d,f=LAND): s.raw(f'<path d="{d}" fill="{f}" stroke="#7c7f58" stroke-width="1.2"/>')
    def arr(s,d,k='a',w=2.2,dash=''):
        c={'a':'#1f5f8b','r':'#b3261e','g':'#1c7a3d'}[k]
        s.raw(f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{w}"{f" stroke-dasharray=%s{dash}%s"%(chr(34),chr(34)) if dash else ""} marker-end="url(#{s.n}-{k})"/>')
    def line(s,d,c='#555',w=1.2,dash='4 4'): s.raw(f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{w}" stroke-dasharray="{dash}"/>')
    def t(s,x,y,txt,c='#1d2a33',size=13,a='start',b=0): s.raw(f'<text paint-order="stroke" stroke="#fff" stroke-opacity=".75" stroke-width="{0 if c in ("#fff","#dfe9f0") else 3.5}" x="{x}" y="{y}" font-size="{size}" fill="{c}" text-anchor="{a}"{" font-weight=%s600%s"%(chr(34),chr(34)) if b else ""}>{txt}</text>')
    def cloud(s,x,y,k=1,c='#ffffff'): s.raw(f'<path transform="translate({x} {y}) scale({k})" d="M-42 0C-60 0-62-20-44-22C-44-42-18-48-8-36C4-52 32-46 32-28C52-30 58 0 40 0Z" fill="{c}" stroke="#9fb1bd" stroke-width="1.2"/>')
    def wing(s,x,y,r=0,k=1,c='#b3261e'): s.raw(f'<path transform="translate({x} {y}) rotate({r}) scale({k})" d="M0-8L26 8L18 9L0 3L-18 9L-26 8Z" fill="{c}"/>')
    def side(s,x,y,r=0,k=1,c='#b3261e'): s.raw(f'<g transform="translate({x} {y}) rotate({r}) scale({k})"><path d="M-16 0L16-5L14-2L-14 2Z" fill="{c}"/><path d="M1-2L4 9M-9 11L8 8" stroke="#333" stroke-width="2"/></g>')
    def save(s):
        open(f'diagrams/{s.n}.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {s.h}" class="diagram">'+DEFS.replace('%s',s.n)+''.join(s.b)+'</svg>\n')
R,G,B='#b3261e','#1c7a3d','#1f5f8b'

d=D('forces',290); d.line('M320 15V275','#9fb1bd')
d.line('M40 87L300 182','#888'); d.t(300,202,'Flight path',a='end',size=12)
d.arr('M165 130V240','a',3.4); d.arr('M165 130L200 33','g',3.4); d.arr('M165 130L125 115','r',3.4); d.side(165,130,20,1.7,'#456')
d.t(174,236,'Weight',B,b=1); d.t(208,42,'Lift',G,b=1); d.t(112,100,'Drag',R,a='end',b=1)
def foil(x,y,r): d.raw(f'<path transform="translate({x} {y}) rotate({r})" d="M65 0C60-14 20-16-65 0C-20 1 40 6 65 0Z" fill="#456"/>')
foil(480,80,-8); d.arr('M625 72C560 50 510 44 470 50C430 58 400 76 360 88'); d.arr('M625 94C560 90 480 102 360 108')
d.t(480,28,'Small angle: the air follows the wing',G,a='middle',b=1); d.t(625,120,'Air',B,a='end',b=1)
foil(480,205,-28); d.arr('M625 168C580 150 550 146 500 148C450 150 410 158 360 166'); d.arr('M625 215C570 215 480 250 360 256')
for x,y in((455,190),(415,205)): d.raw(f'<path d="M{x} {y}a13 11 0 1 1 16 15" fill="none" stroke="{R}" stroke-width="2.2" marker-end="url(#forces-r)"/>')
d.t(480,278,'Too large an angle: the air lets go. Stall',R,a='middle',b=1); d.save()

d=D('glider-parts',250,'#f3f6ec')
d.raw('<path d="M165 50L15 128Q14 140 26 140Q100 122 165 126Q230 122 304 140Q316 140 315 128Z" fill="#b9d3e6" stroke="#1f5f8b" stroke-width="2.6"/>')
for x,y,z in((50,111,135),(80,95,131),(110,80,128),(138,66,127),(192,66,127),(220,80,128),(250,95,131),(280,111,135)): d.line(f'M{x} {y}V{z}','#1f5f8b',1,'0')
d.line('M165 50V150','#333',3,'0'); d.line('M85 92L165 98L245 92','#333',2.4,'5 3')
d.t(165,40,'Nose',a='middle',size=12); d.t(78,70,'Leading edge',a='end',size=12); d.t(165,166,'Keel',a='middle',size=12); d.t(20,162,'Wing tip',size=12); d.t(262,84,'Crossbar (inside)',size=12); d.t(262,164,'Batten',a='middle',size=12); d.line('M262 152L250 125','#555',1,'0')
d.t(165,232,'From above',a='middle',b=1)
d.line('M352 104L480 92L608 104',B,5,'0'); d.line('M480 92V48','#333',3,'0'); d.line('M480 50L385 101M480 50L575 101','#666',1,'0')
d.line('M480 92L442 180H518Z','#333',3,'0'); d.line('M442 180L385 102M518 180L575 102','#666',1,'0')
d.t(490,52,'Kingpost',size=12); d.t(512,140,'Upright',size=12); d.t(480,197,'Base tube (the bar)',a='middle',size=12); d.t(405,150,'Side wire',a='end',size=12); d.t(540,68,'Top wire',size=12); d.t(480,232,'From the front',a='middle',b=1); d.save()

d=D('soaring-day',270); d.land('M0 235H640V270H0Z')
d.line('M0 60H640',B,1.6,'8 5'); d.t(630,52,'Warm layer (inversion): thermals stop here',B,a='end')
d.cloud(215,98,1.1); d.cloud(360,98,.8); d.line('M150 99H425','#555'); d.t(432,103,'Cloud base')
for x,t in((60,212),(140,160),(215,104),(360,104)): d.arr(f'M{x} 232C{x-8} {(232+t)/2+15} {x+8} {(232+t)/2-15} {x} {t}','g',3)
d.arr('M285 120V215','a',2); d.t(292,175,'Sink',B)
d.t(60,254,'Morning',a='middle'); d.t(140,254,'Late morning',a='middle'); d.t(287,254,'Early afternoon',a='middle'); d.t(530,254,'Evening',a='middle')
d.raw('<path d="M455 228C475 200 590 200 612 228Z" fill="#1c7a3d" opacity=".25"/>'); d.arr('M500 222V190','g',2); d.arr('M535 220V186','g',2); d.arr('M570 222V190','g',2); d.t(535,176,'Broad, gentle lift',G,a='middle'); d.save()

d=D('ridge-lift',290); d.land('M0 265H90C190 262 245 190 300 110C312 96 328 92 345 94C420 102 470 190 520 240C560 262 600 265 640 265V290H0Z')
d.raw('<path d="M190 215C215 130 240 45 300 20C345 35 340 65 322 86C300 92 260 170 205 222Z" fill="#1c7a3d" opacity=".22"/>')
for y,e in((205,'C150 200 215 150 262 105'),(150,'C140 148 220 100 285 52'),(95,'C150 92 240 55 310 28')): d.arr(f'M20 {y}{e}')
d.arr('M325 60C400 62 470 120 560 190'); d.raw('<path d="M420 150a24 20 0 1 1 30 32" fill="none" stroke="#b3261e" stroke-width="2.4" marker-end="url(#ridge-lift-r)"/><path d="M490 205a20 16 0 1 1 24 27" fill="none" stroke="#b3261e" stroke-width="2.4" marker-end="url(#ridge-lift-r)"/>')
d.side(262,82,-4,1.1); d.t(20,80,'Wind',B,b=1); d.t(150,60,'Best lift: out in front',G,b=1); d.t(150,77,'of the crest',G,b=1); d.t(500,140,'Lee side: sink and rotor',R,b=1,a='middle'); d.t(345,128,'Crest',size=12); d.save()

d=D('venturi',250,'#dfe5c8'); d.raw('<path d="M240 0C260 50 290 75 330 82C370 75 400 50 420 0Z" fill="#b9ad8a"/><path d="M240 250C260 200 290 175 330 168C370 175 400 200 420 250Z" fill="#b9ad8a"/>')
for a,b in((30,100),(75,113),(125,125),(175,137),(220,150)): d.arr(f'M20 {a}C150 {a} 230 {b} 300 {b}',w=2.2)
for b,c in((105,40),(118,85),(125,125),(132,165),(145,210)): d.arr(f'M335 {b}C400 {b} 470 {c} 600 {c}',w=3.4)
d.t(330,40,'High ground',a='middle'); d.t(330,222,'High ground',a='middle'); d.t(60,62,'Light wind',B,b=1); d.t(465,70,'Strong here: in the gap',R,b=1); d.t(465,190,'and at its exit',R,b=1); d.save()

d=D('valley-winds',230); d.raw('<rect x="320" width="320" height="230" fill="#26394a"/>')
for o,c in((0,LAND),(320,'#5d6650')): d.land(f'M{o} 230V70C{o+50} 80 {o+90} 185 {o+160} 188C{o+230} 185 {o+270} 80 {o+320} 70V230Z',c)
d.raw('<circle cx="160" cy="34" r="16" fill="#f2b632"/><path d="M490 20a15 15 0 1 0 12 24a13 13 0 0 1-12-24z" fill="#f3eecb"/>')
d.arr('M130 176C90 165 60 120 30 62'); d.arr('M190 176C230 165 260 120 290 62'); d.arr('M350 72C380 90 410 150 448 172'); d.arr('M610 72C580 90 550 150 512 172')
d.t(160,212,'Day: air flows up the slopes and up the valley',a='middle',size=12); d.t(480,212,'Night: cold air drains down',a='middle',size=12,c='#fff'); d.t(160,92,'Lift at the crests',G,a='middle',b=1); d.t(480,120,'Cold pool, fog',c='#dfe9f0',a='middle'); d.save()

d=D('convergence',230); d.raw('<rect y="196" width="90" height="34" fill="#9fc0d6"/><rect x="550" y="196" width="90" height="34" fill="#9fc0d6"/>'); d.land('M90 196H550V230H90Z')
d.arr('M20 176H285',w=3); d.arr('M620 176H355',w=3)
for x in(300,320,340): d.arr(f'M{x} 186V100','g',3)
d.cloud(320,88,1.2); d.t(95,160,'Sea breeze',B,b=1); d.t(545,160,'Sea breeze, or the day’s wind',B,a='end',b=1); d.t(400,62,'Line of cloud over the meeting line',G,b=1); d.t(320,217,'Land',a='middle'); d.save()

d=D('wave',270); d.land('M0 245H120C180 240 200 160 245 150C290 165 300 240 360 245H640V270H0Z')
d.arr('M10 130C120 130 180 70 245 75C300 82 320 150 370 140C430 125 440 75 490 82C540 92 560 140 630 128'); d.arr('M10 90C120 90 180 35 245 38C300 42 320 105 370 98C430 88 440 40 490 45C540 52 560 100 630 90')
for x,y in((245,58),(490,64)): d.raw(f'<path d="M{x-42} {y+5}C{x-20} {y-12} {x+20} {y-12} {x+42} {y+5}C{x+15} {y} {x-15} {y} {x-42} {y+5}Z" fill="#fff" stroke="#9fb1bd"/>')
for x in(400,): d.raw(f'<path d="M{x+80} 195a22 18 0 1 1 28 26" fill="none" stroke="{R}" stroke-width="2.4" marker-end="url(#wave-r)"/>')
d.t(520,192,'Rotor under the crest',R,b=1); d.t(520,208,'of the wave',R,b=1); d.t(490,26,'Lens cloud: it stands still',a='middle'); d.t(10,118,'Wind',B,b=1); d.t(395,158,'Lift on the upwind',G,b=1,a='middle'); d.t(395,174,'side of each wave',G,b=1,a='middle'); d.save()

d=D('landing-pattern',300,'#dfe5c8'); d.raw('<rect x="150" y="40" width="340" height="80" rx="4" fill="#b9cf96" stroke="#7c9a55"/><circle cx="130" cy="80" r="3"/>'); d.raw(''.join(f'<circle cx="{x}" cy="{y}" r="10" fill="#6f8f57"/>' for x,y in((560,60),(580,90),(560,112),(600,70),(585,40))))
d.arr('M200 215H520',w=2.6); d.arr('M530 205C548 190 548 120 535 92',w=2.6); d.arr('M525 80H330',w=2.6); d.wing(300,215,90,.9); d.arr('M20 80H110','a',4); d.t(20,65,'Wind',B,b=1)
d.raw(f'<path d="M180 215a28 28 0 1 1-2-4" fill="none" stroke="{B}" stroke-width="2" stroke-dasharray="5 4"/>')
d.t(150,270,'Lose height here,',a='middle'); d.t(150,286,'watching the field',a='middle'); d.t(370,246,'1  Downwind: parallel to the field, watch drift and sink',a='middle'); d.t(556,160,'2  Base'); d.t(420,70,'3  Final: into the wind, fast',a='middle',b=1); d.t(320,108,'Landing field',G,a='middle'); d.t(580,135,'Trees',a='middle'); d.save()

d=D('ridge-rules',250,'#dfe5c8'); d.raw('<rect width="640" height="62" fill="#b9ad8a"/>'); d.t(320,36,'The ridge (rising ground)',a='middle',b=1)
d.wing(170,112,90); d.arr('M200 112C240 112 262 145 300 158','r'); d.wing(470,112,-90,1,B); d.arr('M440 112H350')
d.t(170,86,'Ridge on your left: you give way',R,a='middle',b=1); d.t(480,86,'Ridge on your right: you hold your line',G,a='middle',b=1)
d.raw('')
d.arr('M560 200C600 200 610 165 585 150','g'); d.t(545,205,'Turn away from the ridge, never toward it',G,a='end',b=1); d.t(20,232,'Seen from above. The wind blows up the page, onto the ridge.',size=12); d.save()
d=D('thermal-centering',260,'#f3f6ec'); d.raw('<circle cx="390" cy="130" r="95" fill="#1c7a3d" opacity=".14"/><circle cx="390" cy="130" r="52" fill="#1c7a3d" opacity=".25"/>')
d.raw(f'<circle cx="270" cy="130" r="62" fill="none" stroke="{B}" stroke-width="2.4"/><circle cx="330" cy="130" r="62" fill="none" stroke="{B}" stroke-width="2.4" stroke-dasharray="7 5"/><circle cx="390" cy="130" r="62" fill="none" stroke="{R}" stroke-width="3"/>')
d.t(20,90,'1  First circle: strong on',B,b=1); d.t(20,107,'one side, weak on the other',B); d.t(505,70,'3  Centred: even',R,b=1); d.t(505,87,'climb all the way round',R); d.t(330,222,'2  Move each circle toward the strong side',B,a='middle',b=1); d.t(390,134,'Core',G,a='middle',b=1); d.save()

d=D('tow-position',240); d.land('M0 215H640V240H0Z'); d.raw(f'<path d="M500 118H560L575 104V120L560 130H515Z" fill="#456" transform="matrix(-1 0 0 1 1075 0)"/><path d="M505 116H565" stroke="#456" stroke-width="4"/><path d="M500 126C400 133 300 150 190 168V195C300 190 420 160 500 134Z" fill="#8aa0ad" opacity=".3"/>')
d.side(170,104,0,1.5); d.line('M188 104C300 125 420 128 497 122','#333',1.6,'0'); d.line('M60 128H620','#888'); d.arr('M95 128V106','g'); d.arr('M95 106V128','g')
d.t(60,92,'10 to 15 ft above and behind the tail',G,b=1); d.t(345,180,'Tug’s wake: stay out of it',a='middle',size=12); d.t(345,108,'Rope, about 250 ft',a='middle',size=12); d.t(540,92,'Tug',a='middle',b=1); d.save()

d=D('tow-turn',300,'#f3f6ec'); d.raw('<path d="M130 275C130 160 210 70 420 62" fill="none" stroke="#999" stroke-width="1.5" stroke-dasharray="6 5"/>')
d.raw(f'<g transform="translate(430 62) rotate(82)"><path d="M-44 0H44" stroke="#456" stroke-width="7"/><path d="M0-14V34M-12 34H12" stroke="#456" stroke-width="5"/></g>')
d.wing(178,148,33,1.3); d.raw(f'<path d="M185 138L424 20" stroke="{G}" stroke-width="1.6" stroke-dasharray="5 4"/><circle cx="424" cy="19" r="5" fill="{G}"/>'); d.line('M186 139L398 66','#333',1.4,'0')
d.wing(262,186,45,1,'#c98a86'); d.wing(112,92,30,1,'#c98a86')
d.t(440,20,'Aim your nose plate just beside',G,b=1); d.t(440,36,'the tug’s raised, outer wing tip',G,b=1); d.t(290,190,'Too far inside: slow and low',R,b=1); d.t(20,62,'Too far outside: whipped up',R,b=1); d.t(440,110,'Tug, turning right',a='start'); d.t(20,290,'Seen from above.',size=12); d.save()
