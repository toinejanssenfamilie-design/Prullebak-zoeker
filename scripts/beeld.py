"""Maakt alle plaatjes uit icons/icon.svg: app-iconen, snelknop-iconen, icons/deel.png (linkvoorbeeld) en icons/start-*.png (startscherm op de iPhone).
Gebruik: python3 scripts/beeld.py   Nodig: playwright, pillow en het lettertype Poppins.
Alles is eigen tekenwerk. Er zit geen kaart van iemand anders in."""
import io, re
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

ICONS = Path(__file__).resolve().parent.parent / 'icons'
MATEN = [(390, 844), (393, 852), (402, 874), (420, 912), (430, 932), (440, 956)]   # iPhones, allemaal 3x
lees = lambda n: (ICONS / n).read_text().strip()
binnen = lambda s: re.sub(r'^<svg[^>]*>|</svg>$', '', s)
merk = re.search(r'<ellipse.*', lees('icon.svg'), re.S).group(0).removesuffix('</svg>')   # alleen de speld
vol = re.sub(r'<clipPath.*?</clipPath>', '', lees('icon.svg'), flags=re.S).replace(' clip-path="url(#h)"', '')   # zonder ronde hoeken: het toestel rondt zelf af
plaat = lambda s: '<!doctype html><meta charset="utf-8"><style>*{margin:0;box-sizing:border-box}html,body{height:100%;overflow:hidden}' + s

START = plaat('body{background:#4033c7;display:grid;place-items:center}svg{width:150px;margin-top:-6vh}</style>') + f'<svg viewBox="96 66 320 402">{merk}</svg>'
icoon = lambda svg: plaat('body{background:#4033c7}svg{display:block;width:100vw;height:100vh}</style>') + svg
tegel = lambda n: plaat('body{background:#fff}svg{display:block;width:100vw;height:100vh}</style>') + lees(n)

# ---------- linkvoorbeeld ----------
blok = lambda x, y, w, h, k: f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="14" fill="{k}"/>'
stad = ''.join(blok(x, y, w, h, '#5a4ee0' if (i, j) in ((3, 1), (1, 3)) else '#4a3ed2') for i, (x, w) in enumerate(((-260, 200), (-36, 150), (138, 190), (352, 150), (526, 210), (760, 260))) for j, (y, h) in enumerate(((-120, 130), (34, 120), (178, 150), (352, 120), (496, 140), (660, 140))))
speld = lambda n, x, y, k: f'<g transform="translate({x} {y}) scale({k}) translate(-24 -46)">{binnen(lees(n))}</g>'
DEEL = plaat('''body{position:relative;background:#3a2eb8;color:#fff;font-family:Poppins}
.kaart,.op{position:absolute;inset:0;width:1200px;height:630px}.kaart{-webkit-mask-image:linear-gradient(90deg,#0000 38%,#000 66%)}
.t{position:absolute;left:72px;top:0;height:630px;display:flex;flex-direction:column;justify-content:center}
.n{font-weight:700;font-size:42px;line-height:1;letter-spacing:-.02em;color:#ff9a68}
h1{margin-top:26px;font-weight:700;font-size:74px;line-height:1.05;letter-spacing:-.035em}
p{margin-top:28px;font-weight:500;font-size:31px;line-height:1.35;color:#d9d5ff}</style>''') + f'''
<svg class="kaart" viewBox="0 0 1200 630"><g transform="translate(560 40) rotate(-12 300 300)"><rect x="-600" y="-400" width="1800" height="1500" fill="#3a2eb8"/>{stad}</g></svg>
<svg class="op" viewBox="0 0 1200 630"><path d="M760 520C830 470 850 420 900 400S1010 330 1050 250" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-dasharray=".1 24"/><g transform="translate(700 58) scale(1.02)">{merk}</g>{speld('wc.svg', 1096, 250, 2.5)}{speld('water.svg', 716, 530, 1.9)}</svg>
<div class="t"><div class="n">Pinloo</div><h1>Vind je fiets,<br>je vrienden<br>en een toilet</h1><p>Op één kaart, in heel Nederland</p></div>'''

def bewaar(foto, naam, kleuren):
    b = Image.open(io.BytesIO(foto)).convert('RGB').quantize(kleuren, dither=Image.Dither.FLOYDSTEINBERG if kleuren > 64 else Image.Dither.NONE)
    b.save(ICONS / naam, optimize=True); print(naam, b.size, round((ICONS / naam).stat().st_size / 1000), 'kB')

with sync_playwright() as pw:
    b = pw.chromium.launch()
    def foto(html, w, h, maat):
        p = b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=maat); p.set_content(html); p.evaluate('document.fonts.ready'); f = p.screenshot(); p.close(); return f
    bewaar(foto(DEEL, 1200, 630, 1), 'deel.png', 256)
    for m in (180, 192, 512): bewaar(foto(icoon(vol), m, m, 1), f'icon-{m}.png', 64)
    bewaar(foto(icoon(vol.replace(merk, f'<g transform="translate(41 41) scale(.84)">{merk}</g>')), 512, 512, 1), 'icon-maskable-512.png', 64)
    for m in (180, 192, 512): bewaar(foto(tegel('tile-wc.svg').replace('rx="14"', ''), m, m, 1), f'snel-{m}.png', 32)
    for n in ('wc', 'water'): bewaar(foto(tegel(f'tile-{n}.svg').replace('rx="14"', ''), 96, 96, 1), f'kort-{n}.png', 32)
    for n, kleur, lijn, vorm in (('plek', '#ff7a3d', '#2b1000', '<path d="M12 21s7-6.200 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>'), ('vrienden', '#4033c7', '#fff', '<circle cx="8.500" cy="8" r="3.500"/><path d="M2 19.500a6.500 6.500 0 0 1 13 0M15.500 4.800a3.500 3.500 0 0 1 0 6.400M17.500 14a6.500 6.500 0 0 1 4.500 5.500"/>')):
        bewaar(foto(plaat(f'body{{background:{kleur};display:grid;place-items:center}}</style>') + f'<svg width="58" viewBox="0 0 24 24" fill="none" stroke="{lijn}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">{vorm}</svg>', 96, 96, 1), f'kort-{n}.png', 32)
    for w, h in MATEN: bewaar(foto(START, w, h, 3), f'start-{w}x{h}.png', 32)
    b.close()
