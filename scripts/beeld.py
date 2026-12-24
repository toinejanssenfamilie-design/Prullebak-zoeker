"""Maakt icons/deel.png (linkvoorbeeld) en icons/start-*.png (startscherm op de iPhone).
Gebruik: python3 scripts/beeld.py   Nodig: playwright, pillow en het lettertype Poppins.
Alles is eigen tekenwerk. Er zit geen kaart van iemand anders in."""
import io, re
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

ICONS = Path(__file__).resolve().parent.parent / 'icons'
MATEN = [(390, 844), (393, 852), (402, 874), (420, 912), (430, 932), (440, 956)]   # iPhones, allemaal 3x
merk = re.sub(r'^<g clip-path.*?</g></g>', '', re.sub(r'^<svg[^>]*><clipPath.*?</clipPath>', '', (ICONS / 'icon.svg').read_text().strip()), flags=re.S).removesuffix('</svg>')
plaat = lambda s: '<!doctype html><meta charset="utf-8"><style>*{margin:0;box-sizing:border-box}html,body{height:100%;overflow:hidden}' + s

START = plaat('body{background:#0b4f3c;display:grid;place-items:center}svg{width:168px;margin-top:-6vh}</style>') + f'<svg viewBox="84 40 344 440">{merk}</svg>'

# ---------- linkvoorbeeld ----------
blok = lambda x, y, w, h, k='#125c47': f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="14" fill="{k}"/>'
stad = ''.join(blok(x, y, w, h, '#1d7a55' if (i, j) in ((3, 1), (1, 3)) else '#125c47') for i, (x, w) in enumerate(((-260, 200), (-36, 150), (138, 190), (352, 150), (526, 210), (760, 260))) for j, (y, h) in enumerate(((-120, 130), (34, 120), (178, 150), (352, 120), (496, 140), (660, 140))))
def speld(x, y, k, kleur, vorm):
    return f'''<g transform="translate({x} {y}) scale({k})"><ellipse cy="3" rx="17" ry="5" fill="#03211a" opacity=".55"/><path d="M-17-56h34a13 13 0 0 1 13 13v24a13 13 0 0 1-13 13H8L0 2-8-6h-9a13 13 0 0 1-13-13v-24a13 13 0 0 1 13-13z" fill="{kleur}" stroke="#fff" stroke-width="5" stroke-linejoin="round" paint-order="stroke" filter="url(#z)"/><g fill="#fff" {vorm}</g></g>'''
BAK = 'transform="translate(-14 -45.500) scale(1.170)"><path fill-rule="evenodd" d="M9 0h6v2h5a1.500 1.500 0 0 1 1.500 1.500V5.500h-19V3.500A1.500 1.500 0 0 1 4 2h5zM3.700 7h16.600l-1.600 12.500h-4.700V24h-4v-4.500H5.300zM6.700 9.300l.5 6.500h2.100V9.300zM10.900 9.300v6.500h2.200V9.300zM14.700 9.300v6.500h2.100l.5-6.500z"/>'
WC = 'transform="translate(-13.500 -45) scale(1.200)"><path d="M4 0h6.500v10.500H4zM4 12h17c0 4.300-2.700 7-6 8v4H7v-4.500C5 18 4 15.500 4 12z"/>'
DEEL = plaat('''body{position:relative;background:#0b4f3c;color:#fff;font-family:Poppins}
.kaart,.op{position:absolute;inset:0;width:1200px;height:630px}
.kaart{-webkit-mask-image:linear-gradient(90deg,#0000 34%,#000 62%)}
.licht{position:absolute;inset:0;background:radial-gradient(520px 420px at 850px 300px,#2fae7d40,#0000),linear-gradient(#0000 70%,#04251c66)}
.t{position:absolute;left:72px;top:0;height:630px;display:flex;flex-direction:column;justify-content:center}
.n{font-weight:700;font-size:40px;line-height:1;letter-spacing:-.02em;color:#ffd23f}
h1{margin-top:26px;font-weight:700;font-size:80px;line-height:1.02;letter-spacing:-.035em}
p{margin-top:28px;font-weight:500;font-size:32px;line-height:1.3;color:#cfe5da}</style>''') + f'''
<svg class="kaart" viewBox="0 0 1200 630"><g transform="translate(560 40) rotate(-12 300 300)"><rect x="-600" y="-400" width="1800" height="1500" fill="#0b4f3c"/><g stroke="#0b4f3c">{stad}</g></g></svg>
<div class="licht"></div>
<svg class="op" viewBox="0 0 1200 630"><defs><filter id="z" x="-40%" y="-40%" width="180%" height="190%"><feDropShadow dy="4" stdDeviation="4" flood-color="#021a14" flood-opacity=".45"/></filter><filter id="g" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dy="16" stdDeviation="16" flood-color="#021a14" flood-opacity=".5"/></filter><filter id="v" x="-50%" y="-150%" width="200%" height="400%"><feGaussianBlur stdDeviation="7"/></filter></defs>
<ellipse cx="872" cy="548" rx="92" ry="17" fill="#021a14" opacity=".6" filter="url(#v)"/>
<g transform="translate(602 28) scale(1.055)" filter="url(#g)">{re.sub('<ellipse[^>]*/>', '', merk)}</g>
{speld(1104, 236, 1.6, '#0a7a50', BAK)}{speld(664, 470, 1.35, '#4b3fa8', WC)}</svg>
<div class="t"><div class="n">Binloo</div><h1>Prullenbak<br>of toilet<br>dichtbij</h1><p>In heel Nederland</p></div>'''

def bewaar(foto, naam, kleuren):
    b = Image.open(io.BytesIO(foto)).convert('RGB').quantize(kleuren, dither=Image.Dither.FLOYDSTEINBERG if kleuren > 64 else Image.Dither.NONE)
    b.save(ICONS / naam, optimize=True); print(naam, b.size, round((ICONS / naam).stat().st_size / 1000), 'kB')

with sync_playwright() as pw:
    b = pw.chromium.launch()
    def foto(html, w, h, maat):
        p = b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=maat); p.set_content(html); p.evaluate('document.fonts.ready'); f = p.screenshot(); p.close(); return f
    bewaar(foto(DEEL, 1200, 630, 1), 'deel.png', 256)
    for w, h in MATEN: bewaar(foto(START, w, h, 3), f'start-{w}x{h}.png', 32)
    b.close()
