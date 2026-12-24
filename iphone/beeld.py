"""Maakt het app-icoon en het startscherm uit icons/icon.svg. Gebruik: python3 iphone/beeld.py   Nodig: rsvg-convert, pillow."""
import io, re, subprocess
from pathlib import Path
from PIL import Image
HIER = Path(__file__).resolve().parent; A = HIER / 'ios/App/App/Assets.xcassets'; bron = (HIER.parent / 'icons/icon.svg').read_text().strip()
def teken(svg, b): return Image.open(io.BytesIO(subprocess.run(['rsvg-convert', '-w', str(b)], input=svg.encode(), capture_output=True, check=True).stdout)).convert('RGBA')
GROEN = (11, 79, 60, 255)
merk = re.sub(r'^<g clip-path.*?</g></g>', '', re.sub(r'^<svg[^>]*><clipPath.*?</clipPath>', '', bron), flags=re.S).removesuffix('</svg>')
# Apple rondt de hoeken zelf af, dus het icoon is een vol vierkant zonder doorzichtig stuk.
teken(re.sub(r'(<clipPath.*?)rx="[^"]*"', r'\1', bron, count=1, flags=re.S), 1024).convert('RGB').save(A / 'AppIcon.appiconset/AppIcon-512@2x.png')
s = Image.new('RGBA', (2732, 2732), GROEN); m = teken(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="84 40 344 440">{merk}</svg>', 540); s.alpha_composite(m, ((2732 - m.width) // 2, (2732 - m.height) // 2 - 100)); s = s.convert('RGB')
for f in (A / 'Splash.imageset').glob('*.png'): s.save(f)
