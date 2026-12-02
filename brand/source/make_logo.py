import math
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

NAVY='#123E8C'; BLUE='#1E5BC6'; GREEN='#2E7D32'; SUN='#F5C21B'

def text_path(fontfile, text, x, baseline, size, tracking=0):
    """Glyph outlines as one SVG path (so the logo needs no installed font)."""
    f = TTFont(fontfile); gs = f.getGlyphSet(); cmap = f.getBestCmap(); upm = f['head'].unitsPerEm
    s = size / upm; pen = SVGPathPen(gs); cx = x
    for ch in text:
        g = cmap[ord(ch)]
        tp = TransformPen(pen, (s, 0, 0, -s, cx, baseline))
        gs[g].draw(tp)
        cx += gs[g].width * s + tracking
    return pen.getCommands(), cx

def mark(c):
    """The icon: sun with rays over an island and two waves, plus a star.
    Shapes never overlap, so one-color versions print cleanly."""
    sun, island, wave, star = c
    cx, cy = 200, 200
    rays = []
    for i in range(9):
        a = math.radians(180 - i * 22.5)
        r1, r2 = 112, 150
        x1, y1 = cx + r1 * math.cos(a), cy - r1 * math.sin(a)
        x2, y2 = cx + r2 * math.cos(a), cy - r2 * math.sin(a)
        rays.append(f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}"/>')
    return f'''<g fill="none" stroke="{sun}" stroke-width="20" stroke-linecap="round">{''.join(rays)}</g>
  <path fill="{sun}" d="M{cx-92},{cy} A92,92 0 0 1 {cx+92},{cy} Z"/>
  <path fill="{island}" d="M78,252 C120,214 160,206 200,206 C244,206 290,220 330,252 Z"/>
  <path fill="{wave}" d="M20,276 C60,258 100,258 140,276 C180,294 220,294 260,276 C300,258 340,258 380,276 L380,298 C340,280 300,280 260,298 C220,316 180,316 140,298 C100,280 60,280 20,298 Z"/>
  <path fill="{wave}" d="M50,322 C85,306 120,306 155,322 C190,338 225,338 260,322 C295,306 330,306 365,322 L365,342 C330,326 295,326 260,342 C225,358 190,358 155,342 C120,326 85,326 50,342 Z"/>
  <path fill="{star}" d="{star_path(352,44,24)}"/>'''

def star_path(cx, cy, r):
    pts = []
    for i in range(10):
        rr = r if i % 2 == 0 else r * 0.42
        a = math.radians(-90 + i * 36)
        pts.append(f'{cx + rr*math.cos(a):.1f},{cy + rr*math.sin(a):.1f}')
    return 'M' + ' L'.join(pts) + ' Z'

def full(colors, word1, word2, word3):
    w1, _ = text_path('mont-bold.ttf', 'SOLOMON', 500, 140, 118)
    w2, end2 = text_path('mont-bold.ttf', 'RISE & CARE', 500, 262, 118)
    # spread ASSOCIATION to the width of RISE & CARE
    plain, endp = text_path('mont-semibold.ttf', 'ASSOCIATION', 0, 0, 56)
    track = (end2 - 500 - endp) / 10
    w3, _ = text_path('mont-semibold.ttf', 'ASSOCIATION', 502, 340, 56, track)
    width = int(end2 + 20)
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} 370" role="img" aria-label="Solomon Rise &amp; Care Association">
  <title>Solomon Rise &amp; Care Association</title>
  {mark(colors)}
  <rect x="436" y="40" width="7" height="300" rx="3" fill="{word1}"/>
  <path fill="{word1}" d="{w1}"/>
  <path fill="{word2}" d="{w2}"/>
  <path fill="{word3}" d="{w3}"/>
</svg>
'''

def icon(colors, bg=None):
    rect = f'<rect width="400" height="400" rx="72" fill="{bg}"/>' if bg else ''
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" role="img" aria-label="Solomon Rise &amp; Care Association">
  <title>Solomon Rise &amp; Care Association</title>
  {rect}<g transform="translate(0,12)">{mark(colors)}</g>
</svg>
'''

COLOR = (SUN, GREEN, BLUE, NAVY)
variants = {
  'srca-logo-full-color': full(COLOR, NAVY, NAVY, GREEN),
  'srca-logo-full-black': full(('#000',)*4, '#000', '#000', '#000'),
  'srca-logo-full-white': full(('#fff',)*4, '#fff', '#fff', '#fff'),
  'srca-icon-color': icon(COLOR),
  'srca-icon-black': icon(('#000',)*4),
  'srca-icon-white': icon(('#fff',)*4),
  'srca-app-icon': icon(COLOR, '#FFFFFF'),
}
for name, svg in variants.items():
    open(f'brand/{name}.svg', 'w').write(svg)
print('ok')
