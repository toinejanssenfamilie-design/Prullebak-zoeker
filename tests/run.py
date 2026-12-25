#!/usr/bin/env python3
"""Proeven voor de Binloo. Draai na elke samenvoeging:

    python3 tests/run.py                 alles (doel: onder 3 minuten op 2 kernen)
    python3 tests/run.py zoek guide      alleen proeven met dit in de naam
    python3 tests/run.py --lijst         namen tonen
    python3 tests/run.py --site MAP      een andere kopie van de site
    python3 tests/zelftest.py            stopt expres fouten in een kopie en kijkt of de proeven ze vinden

Uitkomst: OK, FOUT, BEKEND (fout die al in de app zat; telt niet mee) of OPGELOST (haal dan `bekend=` weg).
Einde 0 = goed, 1 = fout. Foto's van fouten: tests/uitvoer/. Langzame computer: PB_WACHT=30000.
De site wordt eerst gebouwd zoals .github/workflows dat doet; daarna draait alles zonder internet.

Bij samenvoegen aanpassen: knopteksten in N (hieronder), diensten in DIENSTEN (hulp.py), en leg een klein
voorbeeld van een nieuw databestand in tests/data/. Nieuwe pagina's onder Meer worden vanzelf bezocht.
"""
import argparse, json, math, re, struct, sys, tempfile, time, traceback, zlib
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
from hulp import *
from playwright.sync_api import sync_playwright

# Alle teksten waar de proeven op klikken of naar kijken. Verandert een knop? Pas het hier aan.
N = dict(
    dichtst=r'^Dichtstbijzijnde', start=r'^Loop hierheen', volgende=r'^Volgende', delen=r'^Delen', fout=r'^Melden', bewaar=r'^Bewaren', bewaard=r'^Niet meer bewaren', sluit=r'^Sluiten', terug=r'^Terug',
    weg=r'^Weggegooid', stop=r'^Stop', mijn_plek=r'^Ga naar mijn locatie', wis=r'^Zoeken wissen', gebruik_plek=r'^Gebruik mijn locatie', opnieuw=r'^Probeer opnieuw', instellingen=r'^Instellingen')
SOORT = dict(straat='Prullenbakken', glas='Glas', papier='Papier', plastic='Plastic en blik', container='Restafval', hond='Hondenpoep', alles='Alles')
# Teksten die je moet kunnen lezen (regex, hoofdletters maken niet uit).
Z = dict(geen_ja='Geen toestemming', niet_gevonden='niet te vinden', te_lang='te lang', geen_gps='kan je locatie niet bepalen', bezig='locatie zoeken', buiten='buiten Nederland', buiten_lijst='buiten Nederland', in_beeld=r'bak(ken)? in beeld|Geen bakken', laden='laden', laden_fout='laden lukt nu niet',
    zoek_niets='Niets gevonden|niet gevonden|Zoeken lukt nu niet', hier='Je bent er', volg='Volg de pijl', zonder_kompas='Loop een stukje', eerste='eerste', geen_bewaard='Tik bij een bak op het hartje')

# Schermfouten die al in de app zaten. Ze tellen niet mee. Opgelost? Haal de regel weg.
BEKEND_SCHERM = [
]
IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
SCHERMEN = {'klein': dict(w=320, h=568), 'laag_donker': dict(w=390, h=660, donker=True), 'gewoon': dict(w=390, h=760), 'liggend': dict(w=760, h=360), 'iphone_rand': dict(w=390, h=844, rand=(47, 34), ua=IPHONE)}

PROEVEN = []
import os; FOTO = Path(os.environ['PB_FOTO']) if os.environ.get('PB_FOTO') else None   # map voor eigen foto's
def proef(f=None, *, bekend=None, naam=None):
    def zet(f): PROEVEN.append((naam or f.__name__, f, bekend)); return f
    return zet(f) if f else zet

def knop(p, naam, binnen=None): return (binnen or p).get_by_role('button', name=re.compile(N.get(naam, naam))).filter(visible=True).first
def kaartje(p): return p.get_by_role('region', name='Gekozen bak')
def gids(p): return p.get_by_role('region', name='Route naar de bak')
def tab(p, naam): p.get_by_role('navigation', name='Menu').get_by_role('button', name=re.compile('^' + naam)).click()
KAARTSOORT = dict(straat='Prullenbak', glas='Glasbak', papier='Papierbak', plastic='Plastic.*', container='Restafval.*', hond='Hondenpoep', alles='Alle bakken')
def soort(p, naam, binnen=None):
    k = p.locator('#chips button')
    if not binnen and k.is_visible() and not p.locator('#view').is_visible(): k.click()
    (binnen or p).get_by_role('group', name='Kies een soort bak').filter(visible=True).first.get_by_role('button', name=re.compile(f'^({SOORT[naam]}|{KAARTSOORT[naam]})$')).click()
THEMA = dict(donker='Donker', licht='Licht', auto='Automatisch')
def keuze(p, naam, waarde): p.locator('#view').get_by_label(naam, exact=True).select_option(label=waarde)
def schakelaar(p, naam): return p.locator('#view').get_by_role('switch', name=re.compile('^' + naam))
def instelling(p, naam):
    tab(p, 'Meer'); knop(p, 'instellingen', p.locator('#view')).click(); keuze(p, 'Thema', THEMA[naam])
def zoekvak(p): return p.get_by_role('searchbox', name=re.compile('Zoek een straat')).first
def uitslag(p): return p.locator('#results').get_by_role('button').filter(visible=True)
def gekozen(p): return p.evaluate('PBApp.chosen?.id ?? null')
def wacht_plek(t, p): t.wacht(p, 'PBApp.me', 'locatie komt niet binnen')
def wacht_bak(t, p, id=None, tekst='geen bak gekozen', ms=None): return t.wacht(p, "id => id ? PBApp.chosen?.id === id : !!PBApp.chosen", f'{tekst} (verwacht {id}, is {gekozen(p)})' if id else tekst, id, ms)
def pijl(p):
    """Hoek van de pijl op het scherm, in graden."""
    return p.evaluate("""() => { const g = document.querySelector('#guide'); for (const e of g.querySelectorAll('svg, svg *, div, span')) { const m = /^matrix\\(([-\\d.e]+), ([-\\d.e]+)/.exec(getComputedStyle(e).transform); if (m) return (Math.atan2(+m[2], +m[1]) * 180 / Math.PI + 360) % 360; } return 0; }""")
def wacht_pijl(t, p, moet, tekst):
    for _ in range(40):
        is_ = pijl(p)
        if abs((is_ - moet + 180) % 360 - 180) < 3: return True
        p.wait_for_timeout(50)
    return t.zeg(False, f'{tekst}: pijl staat op {is_:.0f} graden, moet {moet:.0f}')
def meters(s): m = re.search(r'([\d.,]+)\s*(km|m)\b', s); return m and float(m[1].replace(',', '.')) * (1000 if m[2] == 'km' else 1)


# ---------- zonder browser ----------
@proef
def bouw_en_bestanden(t):
    s, repo = t.site, t.repo
    alles = {str(f.relative_to(s)) for f in s.rglob('*') if f.is_file()}
    t.zeg(not [f for f in alles if re.search(r'(^|/)(tests?|__pycache__|node_modules|\.git)(/|$)|\.py$|\.md$', f)], 'proeven of werkbestanden komen online')
    html = (s / 'index.html').read_text(); los = lambda h: {x.split('?')[0].split('#')[0] for x in re.findall(r'(?:src|href)="(?!https?:|data:|#|mailto:)([^"]+)"', h)} - {'./', ''}
    for h in s.glob('*.html'):
        for x in los(h.read_text()): t.zeg((s / x).is_file(), f'{h.name} noemt {x}, maar dat komt niet online')
    for f in alles:
        if f.endswith('.css'):
            for x in re.findall(r'url\(["\']?(?!data:|#|https?:)([^"\')]+)', (s / f).read_text()):
                if not (f.startswith('vendor/leaflet') and x.startswith('images/')): t.zeg(((s / f).parent / x.split('?')[0].split('#')[0]).resolve().is_file(), f'{f} noemt {x}, maar dat bestaat niet')
    for f in list(repo.glob('js/x-*.js')) + list(repo.glob('css/x-*.css')):
        r = str(f.relative_to(repo)); t.zeg(f'"{r}' in html or any(r in (s / a).read_text() for a in alles if a.endswith(('.js', '.html'))), f'{r} wordt nergens geladen')
    # sw.js: laat Node de lijst uitrekenen als dat er is; anders lezen we de gewone namen
    sw = (s / 'sw.js').read_text(); m = re.search(r'const FILES\s*=\s*(\[.*?\]);\s*\n', sw, re.S)
    if (repo / 'scripts/bouw.mjs').is_file(): pass   # bouw.mjs maakt en controleert de lijst zelf
    elif t.zeg(m, 'FILES niet gevonden in sw.js'):
        import shutil as sh, subprocess
        if sh.which('node'): bestanden = json.loads(subprocess.run(['node', '-e', f'console.log(JSON.stringify({m[1]}))'], capture_output=True, text=True, timeout=20, check=True).stdout)
        else: bestanden = [a or b for a, b in re.findall(r"'([^'$]+\.\w+)'|\"([^\"$]+\.\w+)\"", m[1])]
        for x in bestanden: t.zeg(x == './' or (s / x).is_file(), f'sw.js bewaart {x}, maar dat bestaat niet: dan werkt niets zonder internet')
        for x in sorted(los(html)): t.zeg(x in bestanden or x == 'manifest.webmanifest' or 'icon-' in x, f'{x} staat niet in FILES van sw.js')
        t.zeg(len(bestanden) == len(set(bestanden)), 'dubbele naam in FILES van sw.js: dan mislukt het bewaren')
    csp = re.search(r'Content-Security-Policy" content="([^"]+)"', html)
    if t.zeg(csp, 'index.html heeft geen CSP meer'):
        r = {d.split()[0]: d.split()[1:] for d in csp[1].split(';') if d.strip()}
        t.gelijk(r.get('default-src'), ["'none'"], 'CSP default-src')
        for x in ("'unsafe-inline'", "'unsafe-eval'", '*', 'https:', 'data:'): t.zeg(x not in r.get('script-src', []), f'CSP script-src staat {x} toe')
        for k, v in r.items():
            for x in v:
                t.zeg(x not in ('*', 'https:', 'http:'), f'CSP {k} staat alles toe')
                if x.startswith(('http', '*.')) : t.zeg(re.sub(r'^\w+://', '', x).split('/')[0].split(':')[0] in DIENSTEN, f'CSP noemt een dienst die niet in tests/hulp.py staat: {x}')
    for f in alles:
        if f.startswith('js/'):
            for r in re.finditer(r'\b(eval\(|document\.write|new Function|insertAdjacentHTML|(?:inner|outer)HTML\s*\+?=(?!=)\s*(?![\'"][^\'"$+]*[\'"]\s*[;,)}]))', (s / f).read_text()): t.zeg(False, f'{f}: onveilig zetten van code: {r[0]}')
    mf = json.loads((s / 'manifest.webmanifest').read_text())
    for i in mf['icons'] + mf.get('screenshots', []):
        f = s / i['src']
        if t.zeg(f.is_file(), f'plaatje ontbreekt: {i["src"]}'): t.gelijk('%dx%d' % struct.unpack('>II', f.read_bytes()[16:24]), i['sizes'], f'maat van {i["src"]}')
    for w, h, src in re.findall(r'device-width:(\d+)px\) and \(device-height:(\d+)px\)[^>]*href="([^"]+)"', html): t.gelijk(struct.unpack('>II', (s / src).read_bytes()[16:24]), (int(w) * 3, int(h) * 3), f'maat van {src}')
    og = lambda n: re.search(rf'property="og:{n}" content="([^"]+)"', html)[1]
    t.gelijk(og('title'), re.search('<title>(.*?)</title>', html)[1], 'titel van het linkvoorbeeld'); t.gelijk(og('description'), re.search('name="description" content="([^"]+)"', html)[1], 'beschrijving van het linkvoorbeeld'); t.gelijk(mf['description'], og('description'), 'beschrijving in het manifest')
    t.zeg((s / 'icons' / og('image').split('/icons/')[1].split('?')[0]).is_file(), 'plaatje voor het linkvoorbeeld ontbreekt')


# ---------- elk scherm keuren, op elke maat ----------
def rondgang(t, scherm):
    p = t.open(**scherm); wacht_plek(t, p); t.keur(p, 'start')
    knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p); t.keur(p, 'kaartje')
    knop(p, 'fout', kaartje(p)).click(); t.keur(p, 'klopt niet'); knop(p, 'terug', kaartje(p)).click()
    # het langste kaartje: twee soorten, alleen voor bewoners, met een zoekplek
    p.evaluate("PBApp.choose({ lat: 52.3821, lon: 4.6375, types: ['glas', 'papier', 'plastic'], id: 'node/99999999999', restricted: true, dog: false })"); t.keur(p, 'lang kaartje')
    p.evaluate("PBApp.choose(PBApp.bins.find(b => b.id === 'node/1'))")
    knop(p, 'start', kaartje(p)).click(); gids(p).wait_for(); t.keur(p, 'wijzer')
    p.context.set_geolocation({'latitude': BAKKEN[0][0], 'longitude': BAKKEN[0][1], 'accuracy': 5}); t.wacht(p, "document.querySelector('#guide').innerText.includes('Je bent er')", 'aankomst niet gemeld'); t.keur(p, 'aangekomen')
    knop(p, 'weg', gids(p)).click(); p.wait_for_timeout(30); t.keur(p, 'na weggooien'); t.sluit_melding(p)
    tab(p, 'Dichtbij'); p.locator('#view').wait_for(); t.keur(p, 'dichtbij')
    tab(p, 'Afvalhulp'); p.locator('#view').get_by_role('button', name=re.compile('Glazen pot')).click(); t.keur(p, 'afvalhulp')
    p.locator('#view').get_by_role('searchbox').first.fill('xqxq'); t.keur(p, 'afvalhulp leeg')
    tab(p, 'Meer'); t.keur(p, 'meer'); p.evaluate("document.querySelector('#view').scrollTop = 1e6"); t.keur(p, 'meer onderaan')
    tab(p, 'Kaart'); zoekvak(p).fill('klever'); uitslag(p).first.wait_for(); t.keur(p, 'zoekresultaten')
    uitslag(p).first.click(); wacht_bak(t, p); t.keur(p, 'bak bij straat')
for _n, _s in SCHERMEN.items(): PROEVEN.append((f'rondgang_{_n}', lambda t, s=_s: rondgang(t, s), None))


# ---------- alle pagina's onder Meer, vanzelf ----------
STAND = "(() => { const v = document.querySelector('#view'); return [PBApp.tab, v?.checkVisibility() ? v.querySelector('h1,h2')?.innerText || '' : '']; })()"
def paginas(t, scherm, diep):
    p = t.open(**scherm); wacht_plek(t, p); gezien = set(); t.bezocht = []
    def rijen(): return p.evaluate("[...document.querySelectorAll('#view li button, #view button.item, #view li a[href]')].filter(e => e.checkVisibility() && !e.hasAttribute('aria-expanded') && !e.hasAttribute('aria-pressed')).map(e => (e.querySelector('b') || e).innerText.trim())")
    def ga(pad):
        tab(p, 'Kaart'); tab(p, 'Meer')
        for n in pad: klik(n)
    def klik(n):
        b = p.locator('#view').locator('li button, button.item, li a[href]').filter(visible=True).filter(has_text=n).first
        if b.evaluate("e => e.tagName === 'A'"):
            u = b.evaluate('e => e.href')
            if u.startswith(t.server.url):
                q = p.context.new_page(); q.pb = {**p.pb, 'naam': p.pb['naam']}; q.goto(u); t.keur(q, 'pagina ' + n); q.close(); t.bezocht.append(n)
            else: t.zeg(re.match(r'https:|mailto:|tel:|sms:', u) or u.startswith('blob:'), f'vreemde link bij {n}: {u}')
            return
        b.click(); p.wait_for_timeout(60)
        for _ in range(4):   # een venster (zoals de uitleg): keuren en sluiten
            v = p.locator('dialog[open]').filter(visible=True)
            if not v.count(): break
            p.keyboard.press('Escape'); p.wait_for_timeout(450)
    def bezoek(pad):
        ga(pad); hier = p.evaluate(STAND)[1]; r = rijen()
        t.zeg(len(r) == len(set(r)) or pad, 'dubbele regel onder Meer: ' + ', '.join({x for x in r if r.count(x) > 1}))
        for n in list(dict.fromkeys(r))[:40 if not pad else 6]:
            if len(t.bezocht) >= 60: return
            ga(pad); klik(n); titel = p.evaluate(STAND)
            if titel[0] != 'meer' or titel[1] in (hier, '', 'Meer') or (titel[1]) in gezien: continue
            gezien.add(titel[1]); t.bezocht.append(titel[1]); waar = 'Meer > ' + ' > '.join([*pad, n])
            try: p.wait_for_load_state('networkidle', timeout=1500)
            except Exception: pass
            t.keur(p, waar); p.evaluate("document.querySelector('#view').scrollTop = 1e6"); t.keur(p, waar + ' onderaan')
            terug = knop(p, 'terug', p.locator('#view'))
            if t.zeg(terug.count(), f'{waar}: geen knop Terug'):
                p.evaluate("document.querySelector('#view').scrollTop = 0"); terug.click(); t.zeg(p.evaluate(STAND)[1] != titel[1], f'{waar}: Terug doet niets')
            if len(pad) < diep: bezoek([*pad, n])
    bezoek([]); t.zeg(t.bezocht, 'geen enkele pagina gevonden onder Meer (privacy hoort er te zijn)')
    t.info = f'{len(t.bezocht)} pagina\'s: ' + ', '.join(t.bezocht)
@proef
def paginas_meer_klein(t): paginas(t, SCHERMEN['klein'], 0)
@proef
def paginas_meer_donker(t): paginas(t, SCHERMEN['laag_donker'], 1)
@proef
def paginas_meer_liggend(t): paginas(t, SCHERMEN['liggend'], 0)


# ---------- zoeken, kiezen, bewaren ----------
@proef
def dichtstbijzijnde_per_soort(t):
    p = t.open(); wacht_plek(t, p); t.zeg(p.evaluate('PBApp.bins.length') > 100, 'geen bakken geladen'); t.gelijk(p.evaluate("PBLijst.total('alles')"), len([b for b in BAKKEN if not b[4] and not b[5]]), 'telling')
    for naam, s in [(x, x) for x in ('glas', 'papier', 'plastic', 'container', 'hond', 'alles', 'straat')]:
        soort(p, naam); t.gelijk(p.evaluate('PBApp.filter'), s, 'gekozen soort')
        b = dichtst(THUIS, s)[0]; knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p, b[3], f'verkeerde dichtstbijzijnde bij {naam}')
        d, m = afstand(THUIS, b), meters(kaartje(p).inner_text()); t.zeg(m and abs(m - d) <= 6, f'{naam}: kaartje zegt {m} m, moet {d:.0f} m')
        t.gelijk(p.evaluate('location.hash'), '#bak=' + b[3], 'adres in de balk'); knop(p, 'sluit', kaartje(p)).click(); t.gelijk(gekozen(p), None, 'na sluiten'); t.gelijk(p.evaluate('location.hash'), '', 'adres na sluiten')

@proef
def volgende_en_dichtbij_lijst(t):
    p = t.open(); wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); moet = [b[3] for b in dichtst(THUIS, n=4)]; wacht_bak(t, p, moet[0])
    for i in moet[1:]: knop(p, 'volgende', kaartje(p)).click(); wacht_bak(t, p, i, 'Volgende gaat naar de verkeerde bak')
    tab(p, 'Dichtbij'); v = p.locator('#view'); r = v.locator('ul').first.locator('li').all_inner_texts(); m = [meters(x) for x in r]
    t.zeg(len(r) >= 10 and None not in m and m == sorted(m), f'lijst Dichtbij niet op afstand: {m}'); t.zeg(m and m[0] and abs(m[0] - afstand(THUIS, dichtst(THUIS)[0])) < 6, 'eerste in lijst Dichtbij klopt niet')
    soort(p, 'glas', v); t.zeg('Glasbak' in v.locator('ul').first.locator('li').first.inner_text(), 'soort kiezen in Dichtbij werkt niet')
    v.locator('ul').first.locator('li').first.get_by_role('button').first.click(); wacht_bak(t, p, dichtst(THUIS, 'glas')[0][3]); t.gelijk(p.evaluate('PBApp.tab'), 'kaart', 'na tik in lijst')

@proef
def bewaren_thema_teller_blijven(t):
    p = t.open(); wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p)
    knop(p, 'bewaar', kaartje(p)).click(); t.zeg(knop(p, 'bewaard', kaartje(p)).count(), 'hartje blijft niet aan')
    knop(p, 'start', kaartje(p)).click(); knop(p, 'weg', gids(p)).click(); t.lees(p, Z['eerste']); t.sluit_melding(p)
    instelling(p, 'donker'); t.gelijk(p.evaluate('document.documentElement.dataset.theme'), 'dark', 'donker kiezen')
    donker = "(() => { const m = getComputedStyle(document.body).backgroundColor.match(/[\\d.]+/g).map(Number); return m[0] + m[1] + m[2] < 300; })()"
    p.goto(t.server.url); p.evaluate('PBApp.ready'); t.zeg(p.evaluate(donker), 'donker is weg na opnieuw openen')
    tab(p, 'Dichtbij'); t.zeg(p.locator('#view').get_by_text(Z['geen_bewaard']).count() == 0, 'bewaarde bak is weg na opnieuw openen')
    t.gelijk(p.evaluate('PBApp.log.length'), 1, 'teller na opnieuw openen')
    instelling(p, 'licht'); t.zeg(not p.evaluate(donker), 'licht kiezen werkt niet'); keuze(p, 'Thema', 'Automatisch'); t.zeg(not p.evaluate('document.documentElement.dataset.theme'), 'automatisch kiezen werkt niet')

@proef
def delen_en_links_naar_buiten(t):
    p = t.open(); wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p); k = kaartje(p)
    knop(p, 'delen', k).click(); t.wacht(p, '__t.share.length', 'delen opent niets'); t.gelijk(p.evaluate('__t.share[0]?.url'), t.server.url + f'#bak=node/1@{BAKKEN[0][0]:.4f},{BAKKEN[0][1]:.4f}', 'gedeelde link')
    u = k.get_by_role('link').evaluate_all('l => l.map(e => e.href)'); lat, lon = BAKKEN[0][:2]; t.zeg(any('google.com/maps' in x and f'{lat},{lon}' in x for x in u), f'geen route naar Google Maps: {u}')
    knop(p, 'fout', k).click(); u = k.get_by_role('link').evaluate_all('l => l.map(e => e.href)'); t.zeg(any('openstreetmap.org/note/new#map=19/52.38' in x for x in u), f'geen link naar OpenStreetMap: {u}')
    p = t.open(ua=IPHONE, geen_delen=True); wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p)
    u = kaartje(p).get_by_role('link').evaluate_all('l => l.map(e => e.href)'); t.zeg(any(x.startswith('https://maps.apple.com/') for x in u), f'iPhone krijgt geen Apple Kaarten: {u}')
    knop(p, 'delen', kaartje(p)).click(); t.wacht(p, "__t.copy.some(x => x.includes('#bak=node/1'))", 'zonder deelmenu wordt de link niet gekopieerd')

@proef
def afvalhulp(t):
    p = t.open(); wacht_plek(t, p); tab(p, 'Afvalhulp'); v = p.locator('#view'); q = v.get_by_role('searchbox').first
    q.fill('batterij'); v.get_by_role('button', name=re.compile('^Batterij Bat')).click(); t.zeg('prullenbak: kans op brand' in v.inner_text(), 'uitleg batterij ontbreekt'); t.zeg(not v.get_by_role('button', name=re.compile('^Zoek (prullen|glas|plastic)')).count(), 'batterij mag geen prullenbak aanraden')
    q.fill('WIJN'); v.get_by_role('button', name=re.compile('Wijnfles')).click(); v.get_by_role('button', name='Zoek glasbak').click(); wacht_bak(t, p, dichtst(THUIS, 'glas')[0][3], 'Afvalhulp zoekt verkeerde bak')


@proef
def afvalhulp_soorten(t):
    """Elk ding heeft een echte bestemming, goede zoekresultaten en een knop naar de goede plek. Het zoekwoord blijft staan."""
    p = t.open(); wacht_plek(t, p); t.gelijk(p.evaluate("AFVAL.filter(a => !PB.TYPES[a[1]] && !AFVALDOEL[a[1]]).map(a => a[0])"), [], 'ding zonder bestemming'); t.gelijk(p.evaluate("AFVALVAAK.filter(n => !AFVAL.some(a => a[0] === n))"), [], 'vaak gezocht ding bestaat niet')
    for q, moet in (('as', 'As van'), ('oud papier', 'Papier'), ('batreij', 'Batterij'), ('kapotte lamp', 'Ledlamp'), ('tv', 'Laptop')): e = p.evaluate('q => AFVALZOEK(q)[0]?.[0] ?? ""', q); t.zeg(e.startswith(moet), f'zoeken op "{q}" geeft eerst "{e}"')
    t.zeg(p.evaluate("AFVALZOEK('lege fles').length > 5 && AFVALZOEK('as').length < 10 && !AFVALZOEK('xqxq').length"), 'zoeken vindt te veel of te weinig')
    tab(p, 'Afvalhulp'); v = p.locator('#view'); q = v.get_by_role('searchbox').first; r = v.get_by_role('button', name=re.compile('^Brood Gft')); t.keur(p, 'afvalhulp begin')
    knop(p, '^Alles van A tot Z', v).click(); t.gelijk(v.locator('button.item').count(), p.evaluate('AFVAL.length'), 'alles van A tot Z'); t.lees(p, 'Gft-bak thuis'); r.click(); t.keur(p, 'alles van a tot z'); knop(p, 'terug', v).click()
    q.fill('luier'); t.lees(p, 'Zoek restafvalbak'); tab(p, 'Meer'); tab(p, 'Afvalhulp'); t.gelijk(v.get_by_role('searchbox').first.input_value(), 'luier', 'zoekwoord onthouden'); t.gelijk(v.locator('button.item').count(), 1, 'uitslag na terugkomen')
    knop(p, '^Wis je zoekwoord', v).click(); t.lees(p, 'Vaak gezocht'); q.fill('sok'); t.lees(p, 'Textielbak'); knop(p, '^Zoek textielbak', v).click(); t.lees(p, 'Andere plekken'); t.gelijk(v.locator('.plek-keuze [aria-pressed=true]').inner_text(), 'Textiel', 'knop naar textielbak'); knop(p, 'terug', v).click(); t.gelijk(v.get_by_role('searchbox').first.input_value(), 'sok', 'zoekwoord na terug')

@proef
def dichtbij_leeft(t):
    """De lijst telt mee als je loopt, zonder te springen, en is eerlijk als laden niet lukt."""
    p = t.open(); wacht_plek(t, p); tab(p, 'Dichtbij'); v = p.locator('#view'); rij = v.locator('ul.lijst').first.locator('li'); rij.first.wait_for(); t.zeg(re.search('min, (noord|oost|zuid|west)', rij.first.inner_text()), 'richting ontbreekt in Dichtbij')
    p.evaluate("document.querySelector('#view').scrollTop = 120"); oud = rij.first.inner_text(); p.context.set_geolocation({'latitude': THUIS[0] + .0004, 'longitude': THUIS[1], 'accuracy': 6})
    t.wacht(p, "x => document.querySelector('#view ul.lijst li').innerText !== x", 'afstand verandert niet als je loopt', oud); t.gelijk(p.evaluate("document.querySelector('#view').scrollTop"), 120, 'lijst springt als je loopt')
    m = [meters(x) for x in rij.all_inner_texts()]; t.zeg(m == sorted(m), f'lijst niet op afstand na lopen: {m}')
    t.mag += [r'Failed to load resource']; p = t.open(data=404); t.wacht(p, "PBApp.me", 'geen plek'); tab(p, 'Dichtbij'); t.lees(p, 'Controleer je internet'); p.nep['data'] = LIJST; knop(p, 'opnieuw', p.locator('#view')).click(); p.locator('#view .item .m').first.wait_for()


# ---------- zoeken op straat ----------
@proef
def zoeken_straat(t):
    p = t.open(); wacht_plek(t, p); zoekvak(p).fill('klever'); uitslag(p).first.wait_for(); r = uitslag(p).all_inner_texts()
    t.zeg(any('Kleverparkweg' in x for x in r), f'straat niet gevonden: {r}'); t.zeg(any('<img src=x' in x for x in r), 'vreemde tekst wordt niet als tekst getoond'); t.zeg(not any('Antwerpen' in x for x in r), 'plek buiten het gebied staat ertussen')
    uitslag(p).filter(has_text='Kleverparkweg').first.click(); s = (52.3950, 4.6300); wacht_bak(t, p, dichtst(s)[0][3], 'verkeerde bak bij straat'); t.zeg('Kleverparkweg' in kaartje(p).inner_text(), 'kaartje noemt de straat niet'); t.zeg(not uitslag(p).count(), 'lijst blijft open')
    knop(p, 'mijn_plek').click(); t.wacht(p, "PBApp.from === PBApp.me", 'Ga naar mijn locatie vergeet de straat niet'); t.gelijk(zoekvak(p).input_value(), '', 'zoekvak na mijn plek')
    zoekvak(p).fill('kleverpark'); zoekvak(p).press('Enter'); t.wacht(p, "PBApp.from !== PBApp.me", 'Enter kiest geen straat')
    knop(p, 'wis').click(); t.gelijk(zoekvak(p).input_value(), '', 'wissen'); t.gelijk(gekozen(p), None, 'bak na wissen')
    zoekvak(p).fill('glasbak'); zoekvak(p).press('Enter'); wacht_bak(t, p, dichtst(THUIS, 'glas')[0][3], 'zoeken op glasbak'); knop(p, 'sluit', kaartje(p)).click()
    zoekvak(p).fill('kl'); p.wait_for_timeout(450); t.zeg(not uitslag(p).count(), 'zoekt al bij 2 letters')

@proef
def zoeken_fouten(t):
    t.mag += [r'Failed to load resource.*pdok']
    p = t.open(pdok=500); wacht_plek(t, p)
    for i, (x, naam) in enumerate(((500, 'storing'), ('weg', 'geen internet'), ('{kapot', 'kapot antwoord'), ('{"iets":1}', 'ander antwoord'), ([], 'niets gevonden'), ([{'type': 'weg', 'weergavenaam': 'Zonder plek'}], 'straat zonder plek'))):
        p.nep['pdok'] = x; zoekvak(p).fill(f'straat {i}'); t.lees(p, Z['zoek_niets'], f'zoeken: geen uitleg bij {naam}'); zoekvak(p).fill(''); t.wacht(p, "!document.querySelector('#results')?.checkVisibility()", f'zoeken: melding blijft staan na {naam}')
    p.nep['pdok'] = [STRAAT]; zoekvak(p).fill('klever'); uitslag(p).first.wait_for(); t.gelijk(uitslag(p).count(), 1, 'zoeken na een storing')

@proef
def zoeken_antwoorden_door_elkaar(t):
    p = t.open(pdok='vast'); wacht_plek(t, p); d = lambda n: {'response': {'docs': [{**STRAAT, 'weergavenaam': n + ', Haarlem'}]}}
    def wacht_vast(n):
        for _ in range(100):
            if len(t.vast) >= n: return True
            p.wait_for_timeout(30)
        return t.zeg(False, f'zoekvraag {n} is niet verstuurd')
    def geef(r, naam):
        try: r.fulfill(json=d(naam), headers=CORS)
        except Exception: pass     # de app mag een oude vraag ook afbreken
    zoekvak(p).fill('oude'); wacht_vast(1); zoekvak(p).fill('nieuwe'); wacht_vast(2); a, b = t.vast[:2]
    geef(b, 'Nieuwestraat'); uitslag(p).first.wait_for(); geef(a, 'Oudestraat'); p.wait_for_timeout(200); t.zeg('Nieuwestraat' in ' '.join(uitslag(p).all_inner_texts()), f'oud antwoord vervangt het nieuwe: {uitslag(p).all_inner_texts()}')
    zoekvak(p).fill('later'); wacht_vast(3); knop(p, 'wis').click(); geef(t.vast[2], 'Laterstraat'); p.wait_for_timeout(200); t.zeg(not uitslag(p).count(), 'laat antwoord opent de lijst na wissen')


# ---------- locatie ----------
@proef
def locatie_geweigerd(t):
    p = t.open(geo=None); knop(p, 'dichtst', kaartje(p)).click(); t.lees(p, Z['geen_ja']); t.keur(p, 'geen locatie'); p.wait_for_timeout(100); t.zeg(knop(p, 'opnieuw', kaartje(p)).count(), 'geen knop om het opnieuw te proberen'); knop(p, 'opnieuw', kaartje(p)).click(); t.wacht(p, "/We weten niet/.test(document.querySelector('#card').innerText)", 'uitleg weg na opnieuw proberen'); knop(p, 'sluit', kaartje(p)).click(); t.zeg(knop(p, 'dichtst', kaartje(p)).count(), 'hoofdknop komt niet terug na weigeren')
    tab(p, 'Dichtbij'); t.keur(p, 'dichtbij zonder plek'); knop(p, 'gebruik_plek').click(); t.lees(p, Z['geen_ja'])
    tab(p, 'Kaart'); zoekvak(p).fill('klever'); uitslag(p).first.click(); wacht_bak(t, p); knop(p, 'start', kaartje(p)).click(); t.lees(p, Z['geen_ja']); t.zeg(not gids(p).count(), 'wijzer opent zonder locatie')

@proef
def locatie_fouten_en_traag(t):
    p = t.open(eigen_geo=True); k = kaartje(p)
    for code, tekst in ((2, Z['niet_gevonden']), (3, Z['te_lang']), (1, Z['geen_ja'])):
        knop(p, 'dichtst', k).click(); t.wacht(p, '__geo.vragen > 0', 'vraagt niet om locatie'); t.lees(p, Z['bezig']); p.evaluate('c => __geo.fout(c)', code); t.lees(p, tekst); knop(p, 'sluit', k).click(); t.zeg(knop(p, 'dichtst', k).count(), f'hoofdknop komt niet terug na fout {code}')
    k.get_by_role('button').first.dblclick(); p.wait_for_timeout(100); t.zeg(p.evaluate('__geo.vragen') <= 1, 'dubbel tikken vraagt twee keer om locatie')
    t.keur(p, 'locatie zoeken'); p.evaluate('([a, b]) => __geo.geef(a, b)', THUIS); wacht_bak(t, p, 'node/1', 'traag antwoord geeft geen bak')
    p = t.open(eigen_geo='geen'); knop(p, 'dichtst', kaartje(p)).click(); t.lees(p, Z['geen_gps'])

@proef
def locatie_onnauwkeurig_en_buiten(t):
    p = t.open(nauwkeurig=900); wacht_plek(t, p); t.gelijk(p.evaluate('PBApp.me.acc'), 900, 'nauwkeurigheid'); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p, 'node/1'); t.keur(p, 'onnauwkeurig'); knop(p, 'start', kaartje(p)).click(); gids(p).wait_for(); t.zeg('Je bent er' not in gids(p).inner_text(), 'zegt Hier! bij een onnauwkeurige plek')
    p = t.open(geo=(50.60, 3.12)); wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); t.lees(p, Z['buiten']); t.gelijk(gekozen(p), None, 'bak buiten het gebied'); tab(p, 'Dichtbij'); t.lees(p, Z['buiten_lijst']); t.keur(p, 'dichtbij buiten gebied')

@proef
def lopen_en_aankomen(t):
    p = t.open(eigen_geo=True); knop(p, 'dichtst', kaartje(p)).click(); t.wacht(p, '__geo.vragen > 0', 'vraagt niet om locatie'); p.evaluate('([a, b]) => __geo.geef(a, b)', THUIS); wacht_bak(t, p); knop(p, 'start', kaartje(p)).click(); gids(p).wait_for(); g = gids(p)
    b = BAKKEN[0]; punt = lambda f: (THUIS[0] + (b[0] - THUIS[0]) * f, THUIS[1] + (b[1] - THUIS[1]) * f); vorig = 1e9
    for f in (0, .3, .6):
        q = punt(f); p.evaluate('([a, b]) => __geo.geef(a, b)', q); d = afstand(q, b)
        t.wacht(p, "d => { const m = /([\\d.,]+)\\s*m\\b/.exec(document.querySelector('#guide').innerText); return m && Math.abs(parseFloat(m[1]) - d) <= 4; }", f'afstand loopt niet mee (moet {d:.0f} m)', d, 3000)
    wacht_pijl(t, p, richting(punt(.6), b), 'zonder kompas'); t.lees(p, Z['zonder_kompas'])
    p.evaluate('([a, b]) => __geo.geef(a, b, { speed: 1.4, heading: 90 })', punt(.6)); wacht_pijl(t, p, (richting(punt(.6), b) - 90) % 360, 'lopen naar het oosten')
    p.evaluate('([a, b]) => __geo.geef(a, b)', punt(1)); t.lees(p, Z['hier']); t.zeg(p.evaluate('__t.tril') == 1, 'trilt niet precies een keer bij aankomst'); p.evaluate('([a, b]) => __geo.geef(a, b)', punt(0)); t.wacht(p, "!document.querySelector('#guide').innerText.includes('Je bent er')", 'blijft Je bent er zeggen als je wegloopt')
    p.evaluate("Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange'))"); t.gelijk(p.evaluate('__geo.volgers'), 0, 'meet door als de app weg is')
    p.evaluate("Object.defineProperty(document, 'hidden', { configurable: true, value: false }); document.dispatchEvent(new Event('visibilitychange'))"); t.gelijk(p.evaluate('__geo.volgers'), 1, 'meet niet (of dubbel) na terugkomen')
    knop(p, 'stop', g).click(); t.zeg(not gids(p).count(), 'wijzer sluit niet'); t.zeg(p.get_by_role('navigation', name='Menu').is_visible(), 'menu komt niet terug'); wacht_bak(t, p, 'node/1')

@proef
def kompas(t):
    r = richting(THUIS, BAKKEN[0]); stuur = "([n, x]) => dispatchEvent(Object.assign(new Event(n), x))"
    p = t.open(); wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p); knop(p, 'start', kaartje(p)).click(); gids(p).wait_for()
    for alpha in (270, 10, 350): p.evaluate(stuur, ['deviceorientationabsolute', {'absolute': True, 'alpha': alpha}]); wacht_pijl(t, p, (r - (360 - alpha)) % 360, f'Android-kompas {360 - alpha}')
    t.lees(p, Z['volg']); t.keur(p, 'wijzer met kompas')
    p.evaluate(stuur, ['deviceorientationabsolute', {'absolute': True, 'alpha': None}]); t.zeg('NaN' not in gids(p).inner_text(), 'kompas zonder waarde')
    for antwoord in ('granted', 'denied'):
        p = t.open(ua=IPHONE, init=f"delete window.ondeviceorientationabsolute; window.__kv = 0; DeviceOrientationEvent.requestPermission = async () => {{ window.__kv += navigator.userActivation.isActive ? 1 : 100; return '{antwoord}'; }};"); wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p)
        knop(p, 'start', kaartje(p)).click(); gids(p).wait_for(); t.gelijk(p.evaluate('__kv'), 1, 'iPhone: kompas vragen, direct na een tik')
        p.evaluate(stuur, ['deviceorientation', {'webkitCompassHeading': 90, 'alpha': 5}]); wacht_pijl(t, p, (r - 90) % 360 if antwoord == 'granted' else r, f'iPhone-kompas {antwoord}'); t.lees(p, Z['volg'] if antwoord == 'granted' else Z['zonder_kompas'])


# ---------- bakken ontbreken of zijn kapot ----------
@proef
def bakken_ontbreken(t):
    t.mag += [r'Failed to load resource']
    for d, naam in ((404, 'overzicht ontbreekt'), ('{kapot', 'overzicht kapot'), ('{"iets":1}', 'ander antwoord'), ({'date': 'x', 'bins': []}, 'leeg')):
        p = t.open(data=d); t.lees(p, Z['laden_fout'], naam); wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); p.wait_for_timeout(120); t.gelijk(gekozen(p), None, f'{naam}: bak zonder gegevens')
    p.nep['data'] = LIJST; knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p, 'node/1', 'probeert het later niet opnieuw')
    p = t.open(geo=None); p.nep['vak'] = 503; p.evaluate('PBApp.map.setView([52.44, 4.52], 15)'); p.wait_for_timeout(200); p.nep['vak'] = None; p.evaluate('PBApp.map.setView([52.441, 4.521], 15)'); t.wacht(p, 'PBLijst.bins.some(b => b.lat > 52.4 && b.lon < 4.56)', 'een mislukt vakje komt niet alsnog')
    p = t.open(data=404); t.keur(p, 'geen bakken')
    for x in ('Dichtbij', 'Afvalhulp', 'Meer'): tab(p, x); t.keur(p, 'geen bakken, ' + x)

@proef
def bakken_traag(t):
    p = t.open(data='vast', klaar=False); t.wacht(p, '!!window.PBApp', 'app start niet'); t.welkom(p); t.lees(p, Z['laden']); t.keur(p, 'bakken laden')
    for x in ('Dichtbij', 'Meer', 'Kaart'): tab(p, x)
    wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); tab(p, 'Dichtbij'); tab(p, 'Kaart'); t.vast[0].fulfill(json=knip(LIJST)[0]); wacht_bak(t, p, 'node/1', 'tik tijdens laden gaat verloren')

@proef
def bakken_vreemde_regel(t):
    p = t.open(data={**LIJST, 'bins': [*BAKKEN[:9], [52.3820, 4.6370, 'straat', 'node/55'], [52.3821, 4.6371, 'straat', 'node/56', None, None]]}); t.gelijk(p.evaluate('PBApp.bins.length'), 11, 'korte regels in de lijst'); wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p)

@proef
def kaart_zonder_beeld(t):
    t.mag += [r'Failed to load resource', r'(?i)tile|ajaxerror']
    p = t.open(tegels=False); wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p, 'node/1'); t.keur(p, 'zonder kaartbeeld')


# ---------- opslag ----------
@proef
def opslag_kapot(t):
    for naam, o in {'geen JSON': '{kapot', 'null': 'null', 'lijst': '[1]', 'verkeerde soorten': '{"saved":"x","log":{"a":1},"theme":7,"maps":[],"hello":"ja"}', 'vreemde inhoud': '{"saved":[null,7,"node/404040","node/1"],"log":["x",null,1],"theme":"paars","maps":"iets"}'}.items():
        x = {'pb_v2': o}
        if naam == 'geen JSON': x |= {f'pb_x_{n}': '{kapot' for n in t.extra_opslag}
        p = t.open(opslag=x); wacht_plek(t, p)
        for n in ('Dichtbij', 'Meer', 'Kaart'): tab(p, n)
        if naam in ('geen JSON', 'vreemde inhoud'): t.keur(p, 'opslag ' + naam)
        knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p, 'node/1', f'opslag met {naam}'); knop(p, 'start', kaartje(p)).click(); knop(p, 'weg', gids(p)).click(); t.wacht(p, "PBApp.log.length > 0", f'teller werkt niet bij opslag met {naam}')

@proef
def opslag_uit(t):
    p = t.open(init="for (const s of ['localStorage']) Object.defineProperty(window, s, { get() { throw new DOMException('uit', 'SecurityError'); } });"); wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p); knop(p, 'bewaar', kaartje(p)).click(); t.zeg(knop(p, 'bewaard', kaartje(p)).count(), 'bewaren werkt niet zonder opslag')
    for n in ('Dichtbij', 'Afvalhulp', 'Meer'): tab(p, n)
    instelling(p, 'donker'); t.gelijk(p.evaluate('document.documentElement.dataset.theme'), 'dark', 'thema zonder opslag')
    p = t.open(init="Storage.prototype.setItem = () => { throw new DOMException('vol', 'QuotaExceededError'); };"); wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p); knop(p, 'bewaar', kaartje(p)).click(); t.zeg(knop(p, 'bewaard', kaartje(p)).count(), 'bewaren werkt niet met volle opslag')


# ---------- gedeelde links ----------
@proef
def gedeelde_links(t):
    p = t.open(geo=None, hash_='#bak=node/11'); wacht_bak(t, p, 'node/11', 'gedeelde link opent de bak niet'); t.zeg('Glasbak' in kaartje(p).inner_text(), 'kaartje bij gedeelde link'); t.zeg(p.evaluate('location.hash').startswith('#bak=node/11'), 'adres blijft')
    p.evaluate("location.hash = '#bak=way/4'"); wacht_bak(t, p, 'way/4', 'andere link in hetzelfde venster')
    p = t.open(hash_='#bak=node/12'); wacht_plek(t, p); p.wait_for_timeout(150); t.gelijk(gekozen(p), 'node/12', 'locatie neemt de gedeelde bak weg')
    for h in ('#bak=node/404', '#bak=<img src=x onerror=alert(1)>', '#iets', '#bak=', '?bron=app'):
        p = t.open(hash_=h, geo=None); t.gelijk(gekozen(p), None, f'link {h}'); t.lees(p, Z['in_beeld'], f'kaart blijft leeg bij link {h}')


# ---------- eerste keer openen ----------
NIEUW = {'pb_x_welkom': '{}'}
@proef
def welkom_een_scherm(t):
    def begin(**k): return t.open(opslag=NIEUW, klaar=False, **k)
    open_ = "!!document.querySelector('#welkom[open]')"; dicht = "!document.querySelector('#welkom')"
    for k in (dict(w=320, h=568), dict(w=320, h=568, donker=True), dict(w=844, h=390), dict(rand=(59, 34))):
        p = begin(**k); t.wacht(p, open_, 'welkom komt niet'); t.gelijk(p.locator('#welkom .w-kaart').count(), 1, 'aantal schermen'); t.keur(p, 'welkom')
    knop(p, '^Zoek een prullenbak', p.locator('#welkom')).click(); t.wacht(p, dicht, 'welkom blijft staan'); wacht_bak(t, p)
    p.reload(); t.wacht(p, '!!window.PBApp', 'app start niet'); t.zeg(p.evaluate(dicht), 'welkom komt een tweede keer')
    p = begin(); knop(p, '^Zoek een toilet', p.locator('#welkom')).click(); t.wacht(p, "document.body.classList.contains('plek-gekozen')", 'geen toilet gekozen')
    p = begin(geo=None); knop(p, '^Eerst rondkijken', p.locator('#welkom')).click(); t.wacht(p, dicht, 'rondkijken sluit niet'); t.gelijk(gekozen(p), None, 'rondkijken zoekt zelf')
    for k in (dict(hash_='#bak=node/12'), dict(hash_='#plek=wc/node/1'), dict(pad='?doe=zoek')):
        p = begin(**k); t.wacht(p, '!!window.PBApp', 'app start niet'); p.wait_for_timeout(300); t.zeg(p.evaluate(dicht), f'welkom ligt over {k}')
    p = begin(ua='Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 380.0'); t.lees(p, 'Tik op de puntjes en open in Safari')


# ---------- zonder internet ----------
@proef
def zonder_internet(t):
    s = Server(t.site); p = t.open(sw=True, server=s); t.wacht(p, 'navigator.serviceWorker.getRegistration().then(r => !!r?.active)', 'app wordt niet bewaard voor zonder internet (klopt FILES in sw.js?)')
    if t.fouten: return s.stop()
    t.wacht(p, "caches.keys().then(async k => { for (const n of k) if (await (await caches.open(n)).match('js/app.js')) return true; })", 'app wordt niet bewaard voor zonder internet')
    p.reload(); p.evaluate('PBApp.ready'); t.wacht(p, '!!navigator.serviceWorker.controller', 'bewaarde versie neemt het niet over'); p.wait_for_timeout(100)
    s.stop(); t.mag += [r'Failed to load resource', r'net::ERR']; p.reload(); t.wacht(p, '!!window.PBApp', 'app start niet'); p.evaluate('PBApp.ready'); t.zeg(p.evaluate('PBApp.bins.length') > 100, 'geen bakken zonder internet'); wacht_plek(t, p)
    knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p, 'node/1', 'zoeken zonder internet'); t.keur(p, 'zonder internet')
    for n in ('Dichtbij', 'Afvalhulp', 'Meer'): tab(p, n); t.keur(p, 'zonder internet, ' + n)
    p.goto(s.url + 'privacy.html'); t.zeg('Privacy' in p.inner_text('body'), 'privacypagina zonder internet')


# ---------- de kaart zelf, zonder de bibliotheek te kennen ----------
def punten(p):
    """Zwaartepunt van felle kleuren (bakken) in het vrije stuk kaart."""
    r = p.evaluate("(() => { const t = document.querySelector('#top').getBoundingClientRect(), b = document.querySelector('#bottom').getBoundingClientRect(); return { x: 0, y: Math.ceil(t.bottom) + 30, width: innerWidth, height: Math.floor(b.top - t.bottom) - 36 }; })()")
    d = p.screenshot(clip=r); w, h, _, ct = struct.unpack('>IIBB', d[16:26]); n = 4 if ct == 6 else 3; i, z = 8, b''
    while i < len(d): l = struct.unpack('>I', d[i:i + 4])[0]; z += d[i + 8:i + 8 + l] if d[i + 4:i + 8] == b'IDAT' else b''; i += l + 12
    z = zlib.decompress(z); vorig = bytearray(w * n); xs = []; ys = []
    for y in range(h):
        f = z[y * (w * n + 1)]; q = bytearray(z[y * (w * n + 1) + 1:(y + 1) * (w * n + 1)])
        for k in range(w * n if f else 0):
            a = q[k - n] if k >= n else 0; b = vorig[k]; c = vorig[k - n] if k >= n else 0
            if f == 1: v = a
            elif f == 2: v = b
            elif f == 3: v = (a + b) // 2
            else: e = a + b - c; v = min((a, b, c), key=lambda m: (abs(e - m), (a, b, c).index(m)))
            q[k] = (q[k] + v) & 255
        for x in range(0, w, 2):
            s = q[x * n:x * n + 3]
            if max(s) - min(s) > 45: xs.append(x); ys.append(y)
        vorig = q
    return (len(xs), r['x'] + sum(xs) / len(xs), r['y'] + sum(ys) / len(ys)) if xs else (0, 0, 0)
@proef
def kaart_tekent_tikt_schuift(t):
    een = {'date': '2026-12-22', 'bins': [[52.3813, 4.6368, 'straat', 'node/1', 0, 0]]}; p = t.open(geo=None, data=een)
    for _ in range(40):
        n, x, y = punten(p)
        if n > 60: break
        p.wait_for_timeout(100)
    if not t.zeg(n > 60, 'bak staat niet op de kaart'): return
    p.mouse.move(60, y + 60); p.mouse.down(); p.mouse.move(100, y + 60, steps=4); p.mouse.move(130, y + 60, steps=4); p.wait_for_timeout(120); p.mouse.up(); p.wait_for_timeout(500); n2, x2, y2 = punten(p); t.zeg(n2 > 60 and 35 < x2 - x < 130 and abs(y2 - y) < 25, f'kaart schuift niet mee met je vinger ({x2 - x:.0f} px)')
    p.touchscreen.tap(x2, y2); wacht_bak(t, p, 'node/1', 'tik op een bak opent het kaartje niet'); knop(p, 'sluit', kaartje(p)).click()
    soort(p, 'glas'); p.wait_for_timeout(300); t.zeg(punten(p)[0] < 60, 'andere soort kiezen laat de oude bakken staan')


@proef
def kaart_blijft_vloeiend(t):
    """Een kaart die stilstaat vraagt geen nieuwe tegels op. Dat mag geen reden zijn om over te schakelen op de gewone kaart."""
    p = t.open(geo=None); vloeit = lambda tekst: t.wacht(p, "PBApp.map.engine === 'maplibre'", tekst); vloeit('vloeiende kaart start niet')
    p.wait_for_timeout(14000); t.gelijk(p.evaluate('PBApp.map.engine'), 'maplibre', 'kaart na 14 tellen stilstaan')
    leden = "PBApp.map.gl.getSource('bakken').workerOptions.geojsonVtOptions.cluster"; t.gelijk(p.evaluate(leden), True, 'groepjes staan aan')
    p.evaluate("PBApp.map.setView([52.38, 4.63], 14)"); groepen = "PBApp.map.gl.queryRenderedFeatures({ layers: ['groep'] }).length"; t.wacht(p, groepen + ' > 0', 'geen groepjes in beeld'); p.evaluate("PBApp.map.groepjes('uit')"); t.wacht(p, groepen + ' === 0', 'groepjes uitzetten werkt niet'); t.zeg(p.evaluate("PBApp.map.gl.queryRenderedFeatures({ layers: ['bak'] }).length") > 0, 'geen losse bakken met groepjes uit')
    p.evaluate("PBApp.map.groepjes('aan')"); t.wacht(p, groepen + ' > 0', 'groepjes weer aanzetten werkt niet')

@proef
def kaart_rustig_en_reserve(t):
    p = t.open(rustig=False, donker=True, pad='?kaart=simpel'); t.gelijk(p.evaluate('PBKaart.rustig()'), False, 'rustig zonder instelling'); p.evaluate("document.documentElement.dataset.rustig = ''"); t.gelijk(p.evaluate('PBKaart.rustig()'), True, 'eigen instelling voor minder beweging')
    p.locator('.leaflet-tile').first.wait_for(); t.zeg('invert' in p.evaluate("getComputedStyle(document.querySelector('.leaflet-tile')).filter"), 'gewone kaart is licht in donkere modus'); t.gelijk(p.evaluate("getComputedStyle(document.querySelector('.leaflet-tile-pane')).filter"), 'none', 'filter staat er dubbel op')

@proef
def terug_sluit_toilet(t):
    p = t.open(); wacht_plek(t, p); p.locator('#kiesrij .schakel button').nth(1).click(); k = p.locator('#plek-kaart'); zoek = k.get_by_role('button', name='Dichtstbijzijnde toilet'); zoek.click(); k.locator('.kaartje').wait_for(); p.wait_for_timeout(500)
    p.go_back(); k.locator('.kaartje').wait_for(state='detached'); t.zeg(p.evaluate("document.body.classList.contains('wc-aan') && PBApp.tab === 'kaart'"), 'Terug sluit meer dan het kaartje van het toilet')
    zoek.click(); k.locator('.kaartje').wait_for(); p.wait_for_timeout(400); p.evaluate("PBApp.map.fire('click', {})"); k.locator('.kaartje').wait_for(state='detached')
    p.evaluate("PBApp.map.setView([53.5, 4.4], 16)"); t.wacht(p, "document.querySelector('#kk-leeg').checkVisibility() && /Geen toiletten/.test(document.querySelector('#kk-leeg').textContent)", 'niets te zien zonder uitleg')

@proef
def toilet_vegen(t):
    p = t.open(rustig=False); wacht_plek(t, p); p.locator('#kiesrij .schakel button').nth(1).click(); k = p.locator('#plek-kaart'); k.get_by_role('button', name='Dichtstbijzijnde toilet').click(); k.locator('.kaartje').wait_for(); p.wait_for_timeout(900)
    veeg = """([dx, dy]) => { const d = document.querySelector('#plek-kaart .kaartje h2'), r = d.getBoundingClientRect(), stuur = (soort, n) => { const x = new Touch({ identifier: 1, target: d, clientX: r.x + 40 + dx * n, clientY: r.y + 8 + dy * n }); d.dispatchEvent(new TouchEvent(soort, { bubbles: true, cancelable: true, touches: soort === 'touchend' ? [] : [x], changedTouches: [x] })); }; stuur('touchstart', 0); for (let i = 1; i <= 8; i++) stuur('touchmove', i / 8); stuur('touchend', 1); }"""
    was = p.evaluate('PBPlekken.gekozen.id'); p.evaluate(veeg, [-220, 0]); t.wacht(p, 'id => PBPlekken.gekozen && PBPlekken.gekozen.id !== id', 'opzij vegen toont niet het volgende toilet', was); p.wait_for_timeout(900); t.gelijk(p.locator('#bottom .x-weg').count(), 0, 'oud kaartje blijft hangen')
    p.evaluate(veeg, [220, 0]); t.wacht(p, 'id => PBPlekken.gekozen?.id === id', 'terug vegen toont niet het vorige toilet', was); p.wait_for_timeout(900); p.evaluate(veeg, [0, 260]); t.wacht(p, '!PBPlekken.gekozen', 'omlaag vegen sluit het kaartje niet'); p.wait_for_timeout(900); t.gelijk(p.locator('#bottom .x-weg').count(), 0, 'oud kaartje blijft hangen na sluiten')

@proef
def tik_naast_en_tabs(t):
    p = t.open(); wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p); p.evaluate("PBApp.map.fire('click', {})"); t.wacht(p, '!PBApp.chosen', 'tik naast de bak sluit het kaartje niet')
    knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p); p.evaluate("PBApp.map.fire('click', {}); PBApp.map.fire('zoomstart', {})"); p.wait_for_timeout(400); t.zeg(gekozen(p), 'dubbel tikken om in te zoomen sluit het kaartje'); knop(p, 'sluit', kaartje(p)).click()
    rol = "document.querySelector('#view').scrollTop"; tab(p, 'Meer'); p.evaluate(rol + ' = 300'); y = p.evaluate(rol); t.zeg(y > 100, 'Meer is te kort voor deze proef')
    tab(p, 'Afvalhulp'); t.gelijk(p.evaluate(rol), 0, 'andere tab begint bovenaan'); tab(p, 'Meer'); t.gelijk(p.evaluate(rol), y, 'tab onthoudt de plek'); tab(p, 'Meer'); t.wacht(p, rol + ' === 0', 'nog een tik op dezelfde tab gaat naar boven')
    tab(p, 'Kaart'); zoekvak(p).fill('klever'); uitslag(p).first.wait_for(); tab(p, 'Meer'); tab(p, 'Kaart'); t.zeg(p.locator('#results').is_hidden() and p.locator('#kiesrij').is_visible(), 'zoekresultaten blijven openstaan')

@proef
def kaart_blijft_waar_je_kijkt(t):
    p = t.open(eigen_geo=True, init="Object.defineProperty(navigator, 'permissions', { value: undefined });", opslag={'pb_v2': '{"view":[52.36,4.6,16],"gps":true}'}); t.wacht(p, '__geo.vragen > 0', 'vraagt je plek niet'); p.mouse.move(200, 350); p.mouse.down(); p.mouse.move(230, 350, steps=3); p.mouse.up(); p.evaluate('([a, b]) => __geo.geef(a, b)', THUIS); wacht_plek(t, p); p.wait_for_timeout(300)
    t.zeg(abs(p.evaluate('PBApp.map.getCenter().lat') - 52.36) < .01, 'kaart springt weg terwijl je zelf al schoof')


@proef
def schakelaar_toiletten(t):
    p = t.open(); wacht_plek(t, p); sch = lambda w='#kiesrij': p.locator(w + ' .schakel button'); sch().nth(1).click(); t.wacht(p, "document.body.classList.contains('wc-aan')", 'schakelt niet naar toiletten'); t.keur(p, 'toiletten')
    k = p.locator('#plek-kaart'); k.get_by_role('button', name='Dichtstbijzijnde toilet').click(); k.locator('.kaartje').wait_for(); t.zeg('Openbaar toilet' in k.inner_text() and '505 m' in k.inner_text(), 'kiest niet het dichtstbijzijnde openbare toilet (klanten telt niet mee)'); t.keur(p, 'gekozen toilet'); t.zeg('#plek=wc/node/901@' in p.url, 'link met plek')
    k.get_by_role('button', name='Sluiten').click(); zoekvak(p).fill('klever'); uitslag(p).filter(has_text='Kleverparkweg').first.click(); t.wacht(p, "/907/.test(location.hash) || /901/.test(location.hash)", 'zoeken op straat geeft geen toilet'); t.gelijk(gekozen(p), None, 'zoeken kiest een bak'); k.get_by_role('button', name='Sluiten').click()
    p.locator('#wc-soort button').click(); p.locator('#view .plek-keuze button', has_text='Rolstoel').click(); t.gelijk(p.locator('#wc-soort').inner_text().strip(), 'Rolstoel', 'filter'); p.locator('#wc-soort button').click(); t.keur(p, 'soort toilet'); p.locator('#view .plek-keuze button').first.click()
    tab(p, 'Dichtbij'); t.lees(p, 'Bibliotheek'); t.zeg('Café' not in p.locator('#view').inner_text(), 'toilet voor klanten in de lijst'); t.keur(p, 'dichtbij toiletten'); sch('#view').first.click(); t.lees(p, 'Bakken bij Kleverparkweg'); p.locator('#view .item').first.wait_for()
    sch('#view').nth(1).click(); tab(p, 'Kaart'); p.wait_for_timeout(400); p.reload(); p.evaluate('PBApp.ready'); t.wacht(p, "document.body.classList.contains('wc-aan')", 'keuze blijft niet bewaard'); sch().first.click(); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p)

@proef
def heel_nederland(t):
    ver = {'date': '2026-12-22T00:00:00Z', 'bins': [*BAKKEN, [50.8514, 5.6910, 'straat', 'node/700', 0, 0], [53.2194, 6.5665, 'glas', 'node/701', 0, 0]]}
    p = t.open(data=ver, geo=(50.8500, 5.6900), opslag={'pb_v2': '{}'}); wacht_plek(t, p); p.evaluate('PBApp.map.setView([52.2, 5.3], 7)'); t.wacht(p, "PBApp.map.gl ? PBApp.map._klaar && PBApp.map.gl.queryRenderedFeatures({ layers: ['over'] }).length > 1 : document.querySelectorAll('#map .groep').length > 1", 'geen overzicht van heel Nederland'); t.keur(p, 'overzicht'); t.gelijk(p.evaluate('PBLijst.bins.length < 1600'), True, 'haalt te veel op')
    knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p, 'node/700', 'dichtstbijzijnde in Maastricht'); knop(p, 'sluit', kaartje(p)).click(); soort(p, 'glas'); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p, dichtst((50.85, 5.69), 'glas')[0][3], 'zoekt niet verder in een ander vakje')
    p = t.open(data=ver, geo=None, hash_='#bak=node/701@53.2194,6.5665'); wacht_bak(t, p, 'node/701', 'link naar een bak ver weg')

@proef
def andere_plekken(t):
    p = t.open(); wacht_plek(t, p); tab(p, 'Meer'); k = p.locator('.plek-keuze button'); t.gelijk(k.all_inner_texts(), ['Drinkwater', 'Textiel', 'Batterijen', 'Milieustraat'], 'soorten zonder plekken blijven staan')
    k.filter(has_text='Drinkwater').click(); p.locator('#view [data-plek]').first.wait_for(); t.keur(p, 'pagina plekken'); p.get_by_role('button', name='Bekijk op de kaart').click()
    p.locator('#plek-balk').wait_for(); t.zeg(not p.locator('#kiesrij').is_visible(), 'schakelaar staat over de balk'); t.keur(p, 'water op de kaart'); p.locator('#plek-balk button').click(); p.locator('#kiesrij').wait_for()


@proef
def bak_toevoegen(t):
    p = t.open(); wacht_plek(t, p); b = p.locator('#bak-erbij'); b.click(); t.lees(p, 'precies genoeg'); t.keur(p, 'toevoegen'); p.locator('[data-soort=glas]').click(); v = p.locator('#view'); v.get_by_role('button', name='Voeg toe').click()
    t.wacht(p, "PBApp.chosen?.id.startsWith('mens/')", 'nieuwe bak wordt niet getoond'); t.gelijk(t.mens['spots'][0]['type'], 'glas', 'soort'); t.lees(p, 'Door jou toegevoegd'); t.keur(p, 'eigen nieuwe bak'); kaartje(p).get_by_role('button', name='Verwijder').click(); t.wacht(p, "!PBApp.bins.some(b => b.source === 'mens')", 'weghalen werkt niet')
    p.locator('#kiesrij .schakel button').nth(1).click(); b.click(); t.gelijk(p.locator('[data-soort=wc]').get_attribute('aria-pressed'), 'true', 'toilet niet voorgekozen'); v.get_by_role('button', name='Voeg toe').click(); t.lees(p, 'Door jou toegevoegd'); t.keur(p, 'eigen nieuw toilet')
    p.locator('#plek-kaart').get_by_role('button', name='Sluiten').click(); b.click(); v.get_by_role('button', name='Voeg toe').click(); t.lees(p, 'Deze staat er al'); t.gelijk(len(t.mens['spots']), 1, 'dubbel toilet')
    p.locator('#plek-kaart').get_by_role('button', name='Sluiten').click(); p.wait_for_timeout(300); b.click(); p.locator('[data-soort=papier]').click(); v.get_by_role('button', name='Voeg toe').click(); t.wacht(p, "PBApp.chosen?.id.startsWith('mens/') && !document.body.classList.contains('wc-aan')", 'bak toevoegen vanuit toiletten')
    t.mag += [r'Failed to load']; t.mens['fout'] = 'TE_VAAK'; tab(p, 'Meer'); v.get_by_role('button', name=re.compile('Bak of toilet toevoegen')).click(); p.locator('[data-soort=plastic]').click(); v.get_by_role('button', name='Voeg toe').click(); t.lees(p, 'al vaak gedaan')
    p = t.open(geo=None); p.locator('#bak-erbij').click(); t.lees(p, 'Zet je locatie aan. Zonder'); t.keur(p, 'toevoegen zonder locatie')

@proef
def staat_hij_er_nog(t):
    ver = dichtst(THUIS, n=3)[2]; bij = (BAKKEN[0][0], BAKKEN[0][1]); p = t.open(geo=bij); wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p); k = kaartje(p); t.lees(p, 'Staat hij er nog'); t.keur(p, 'staat hij er nog')
    k.get_by_role('button', name='Ja', exact=True).click(); t.lees(p, 'Jij zei: hij staat er nog'); k.get_by_role('button', name='Toch weg').click(); t.wacht(p, "PBApp.bins.find(b => b.id === 'node/1').gone", 'eigen stem weg telt niet'); knop(p, 'sluit', k).click(); knop(p, 'dichtst', k).click(); t.wacht(p, "PBApp.chosen && PBApp.chosen.id !== 'node/1'", 'bak die weg is, blijft de dichtstbijzijnde')
    t.mens['votes'] = {'node/2': {'a': True, 'b': True}, 'node/3': {'a': False}}; t.mens['spots'] = [{'id': 5, 'type': 'straat', 'lat': bij[0] + .00005, 'lon': bij[1], 'ok': False, 'd': 'ander'}]
    p = t.open(geo=bij); wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); t.wacht(p, "PBApp.chosen?.id === 'mens/5' || PBApp.chosen?.id === 'node/1'", 'geen bak'); p.evaluate("PBApp.choose(PBApp.bins.find(b => b.id === 'mens/5'))"); t.lees(p, 'Klopt deze plek'); t.keur(p, 'nieuwe plek van een ander'); kaartje(p).get_by_role('button', name='Ja', exact=True).click(); t.wacht(p, "PBApp.bins.find(b => b.id === 'mens/5').mens.pending === false", 'bevestigen werkt niet')
    t.zeg(p.evaluate("PBApp.nearest(PBApp.me, 'straat', 50).every(x => x.b.id !== 'node/2')"), 'twee keer weg en toch dichtstbijzijnde'); p.evaluate("PBApp.choose(PBApp.bins.find(b => b.id === 'node/3'))"); t.lees(p, 'Gezien op 20 december')
    t.mens['fout'] = 'weg'; t.mag += [r'Failed to load', r'net::ERR']; p = t.open(geo=bij); wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p, None, 'zonder database werkt zoeken niet')


@proef
def vol_of_kapot(t):
    bij = (BAKKEN[0][0], BAKKEN[0][1]); p = t.open(geo=bij); wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p); k = kaartje(p); knop(p, 'fout', k).click(); t.lees(p, 'Laat het anderen weten'); t.keur(p, 'vol of kapot')
    k.get_by_role('button', name='Vol', exact=True).click(); t.lees(p, 'Vol, gemeld vandaag'); t.keur(p, 'vol gemeld'); k.get_by_role('button', name='Weer goed').click(); t.wacht(p, "!document.querySelector('#card .let-op')", 'melding blijft staan')
    t.mens['meld'] = {'node/1': {'ander': 'kapot'}}; p = t.open(); wacht_plek(t, p); p.evaluate("PBApp.choose(PBApp.bins.find(b => b.id === 'node/1'))"); t.lees(p, 'Kapot, gemeld vandaag')


@proef
def vol_overslaan(t):
    p = t.open(); t.mens['meld'] = {'node/1': {'ander': 'vol'}}; p.reload(); wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); t.wacht(p, "PBApp.chosen && PBApp.chosen.id !== 'node/1'", 'volle bak is toch de dichtstbijzijnde'); t.lees(p, 'is vol. Dit is de volgende')
    t.zeg(p.evaluate("PBApp.liever([{ b: { meld: { vol: 1 } }, d: 10 }, { b: {}, d: 900 }])[0].d === 10"), 'een goede bak die veel verder is, gaat voor')


@proef
def deel_met_qr(t):
    p = t.open(); wacht_plek(t, p); tab(p, 'Meer'); knop(p, '^Deel deze app', p.locator('#view')).click(); t.lees(p, 'Laat iemand deze code scannen'); t.wacht(p, "document.querySelector('.qr img').naturalWidth > 0", 'QR-code laadt niet'); t.keur(p, 'deel binloo')


@proef
def mee_badges(t):
    bij = (BAKKEN[0][0], BAKKEN[0][1]); p = t.open(geo=bij); wacht_plek(t, p); p.evaluate("['meld','meld'].forEach(k => dispatchEvent(new CustomEvent('binloo-mee', { detail: k })))"); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p); knop(p, 'fout', kaartje(p)).click(); kaartje(p).get_by_role('button', name='Kapot', exact=True).click()
    t.lees(p, 'Buurtheld'); p.reload(); wacht_plek(t, p); t.gelijk(p.evaluate("JSON.parse(localStorage.getItem('pb_x_badges')).mee.meld"), 3, 'meldingen bewaard')


@proef
def lopen_naar_toilet(t):
    p = t.open(); wacht_plek(t, p); p.locator('#kiesrij .schakel button').nth(1).click(); k = p.locator('#plek-kaart'); knop(p, 'dichtst', k).click(); k.locator('.meet').wait_for(); g = p.locator('#guide')
    t.gelijk(k.locator('.kk-rij button').all_inner_texts(), ['Vorige', 'Volgende', 'Delen', 'Melden'], 'zelfde knoppen als bij een bak'); t.zeg('1 van' in k.inner_text(), 'geen teller'); knop(p, 'volgende', k).click(); t.lees(p, 'Bibliotheek'); t.zeg(p.evaluate("document.activeElement?.dataset.blader === '1' || document.activeElement?.tagName === 'H2'"), 'focus weg na Volgende'); knop(p, '^Vorige', k).click(); t.lees(p, 'Openbaar toilet')
    knop(p, 'fout', k).click(); t.lees(p, 'Is weg of klopt niet'); t.keur(p, 'toilet melden'); knop(p, 'terug', k).click()
    knop(p, 'start', k).click(); g.wait_for(); t.keur(p, 'wijzer toilet'); t.zeg('505 m' in g.inner_text(), 'afstand in de wijzer'); t.gelijk(p.evaluate('PBApp.target.id'), 'node/901', 'doel'); p.context.set_geolocation({'latitude': 52.3819, 'longitude': 4.6294, 'accuracy': 5}); t.wacht(p, "document.querySelector('#guide.er')", 'geen aankomst bij toilet'); t.keur(p, 'aangekomen toilet')
    knop(p, '^Ik ben er', g).click(); t.zeg(not g.is_visible(), 'wijzer blijft open'); t.gelijk(p.evaluate('PBApp.log.length'), 0, 'toilet telt als weggegooid'); k.locator('.meet').wait_for(); t.zeg('Staat hij er nog' in k.inner_text(), 'geen vraag bij het toilet'); knop(p, 'fout', k).click(); knop(p, '^Kapot of dicht', k).click(); t.lees(p, 'Kapot of dicht, gemeld vandaag')


@proef
def opent_dichtbij(t):
    p = t.open(geo=None); p.evaluate("localStorage.setItem('pb_v2', JSON.stringify({ ...JSON.parse(localStorage.getItem('pb_v2') || '{}'), view: [52.38, 4.63, 12.3] }))"); p.reload(); p.evaluate('PBApp.ready'); t.wacht(p, 'PBApp.map.getZoom() >= 15', 'opent te ver uitgezoomd')
    p.evaluate("(() => { const o = JSON.parse(localStorage.getItem('pb_v2')); o.opent = 'laatst'; o.view = [52.38, 4.63, 12]; localStorage.setItem('pb_v2', JSON.stringify(o)); })()"); p.reload(); p.evaluate('PBApp.ready'); t.zeg(p.evaluate('PBApp.map.getZoom()') < 13, 'laatste plek wordt niet precies teruggezet')


@proef
def toilet_voor_klanten(t):
    p = t.open(); wacht_plek(t, p); p.evaluate("localStorage.setItem('pb_x_plekken', JSON.stringify({ soort: 'wc', wc: 'alles', aan: true }))"); p.reload(); p.evaluate('PBApp.ready'); t.wacht(p, "document.body.classList.contains('wc-aan')", 'geen toiletten'); t.gelijk(p.locator('#wc-soort').inner_text().strip(), 'Alle', 'oude keuze wordt voor iedereen')
    p.locator('#wc-soort button').click(); p.locator('#view .plek-keuze button', has_text='Ook voor klanten').click(); t.gelijk(p.locator('#wc-soort').inner_text().strip(), 'Klanten', 'keuze'); p.wait_for_timeout(400); p.reload(); p.evaluate('PBApp.ready'); t.wacht(p, "document.querySelector('#wc-soort')?.innerText.trim() === 'Klanten'", 'keuze blijft niet bewaard'); t.keur(p, 'ook voor klanten')
    wacht_plek(t, p); tab(p, 'Dichtbij'); t.lees(p, 'Bibliotheek'); t.zeg('alleen voor klanten' in p.locator('#view').inner_text(), 'uitleg over klanten ontbreekt'); t.zeg('min, westen, gratis' in p.locator('#view').inner_text(), 'looprichting bij toiletten'); p.evaluate("PBPlekken.toon(PBLijst.places.find(x => x.id === 'node/906'))"); k = p.locator('#plek-kaart'); t.gelijk(k.inner_text().count('Alleen voor klanten'), 1, 'staat er een keer'); t.zeg('Openbaar toilet' not in k.inner_text(), 'toilet voor klanten heet openbaar')
    p.evaluate("PBPlekken.toon(PBLijst.places.find(x => x.id === 'node/901'))"); t.gelijk(k.locator('.kop p').count(), 0, 'lege of dubbele ondertitel')


@proef
def stem_en_letters(t):
    """De stem werkt ook naar een toilet, en Groot rekent vanaf de lettergrootte van de telefoon."""
    p = t.open(); wacht_plek(t, p); p.evaluate("() => { window.gezegd = []; SpeechSynthesis.prototype.getVoices = () => [{ lang: 'nl-NL', name: 'x', localService: true }]; window.SpeechSynthesisUtterance = function (s) { this.text = s; }; SpeechSynthesis.prototype.speak = u => { gezegd.push(u.text); setTimeout(() => { u.onstart?.(); u.onend?.(); }, 10); }; }")
    p.locator('#kiesrij .schakel button').nth(1).click(); k = p.locator('#plek-kaart'); knop(p, 'dichtst', k).click(); k.locator('.meet').wait_for(); knop(p, 'start', k).click(); p.locator('.stemknop').click(); t.wacht(p, "gezegd.some(s => /De plek is in het westen/.test(s))", 'stem zwijgt of zegt bak bij een toilet'); knop(p, 'stop', p.locator('#guide')).click()
    p.evaluate("PBApp.choose(PBApp.bins.find(b => b.id === 'node/1'))"); knop(p, 'start', kaartje(p)).click(); t.wacht(p, "gezegd.some(s => /De bak is in het/.test(s))", 'stem zwijgt bij een bak'); knop(p, 'stop', gids(p)).click()
    maat = lambda: float(p.evaluate("getComputedStyle(document.documentElement).fontSize").replace('px', '')); tab(p, 'Meer'); knop(p, 'instellingen', p.locator('#view')).click(); keuze(p, 'Lettergrootte', 'Groot'); t.zeg(abs(maat() - 19.55) < .1, f'groot is {maat()}')
    p.evaluate("document.head.append(Object.assign(document.createElement('style'), { textContent: 'html{font-size:24px}' }))"); keuze(p, 'Lettergrootte', 'Extra groot'); t.zeg(maat() > 27, f'extra groot is kleiner dan de telefoon wil: {maat()}'); keuze(p, 'Lettergrootte', 'Normaal'); t.gelijk(maat(), 24.0, 'normaal volgt de telefoon')


@proef
def account_google(t):
    """Google aan, accounts met een naam nog niet: alleen de knop van Google."""
    t.mens['dienst'] = False; t.mens['google'] = True; t.mens['account'] = {'app': 'prullenbak-zoeker', 'versie': 1, 'weggegooid': [[1700000000000, 'glas']], 'bewaard': ['node/2'], 'waar': {}}
    p = t.open(); wacht_plek(t, p); p.evaluate("localStorage.setItem('pb_v2', JSON.stringify({ ...JSON.parse(localStorage.getItem('pb_v2') || '{}'), saved: ['node/1'], log: [1710000000000], where: {} }))"); p.reload(); wacht_plek(t, p)
    tab(p, 'Meer'); v = p.locator('#view'); knop(p, '^Inloggen', v).click(); t.lees(p, 'Heb je nog geen account'); t.zeg(not v.locator('form').count(), 'naamformulier terwijl de dienst nog niet bestaat'); t.keur(p, 'inloggen met Google'); v.get_by_role('button', name='Ga verder met Google').click(); t.lees(p, 'Je bent ingelogd')
    t.wacht(p, "PBApp.log.length === 2", 'telling niet samengevoegd'); t.zeg('code=' not in p.url, 'code blijft in het adres'); t.wacht(p, "!!localStorage.getItem('pb_x_basis')", 'niet bijgewerkt'); t.gelijk(sorted(t.mens['account']['bewaard']), ['node/1', 'node/2'], 'bewaard in account')
    t.mens['account']['bewaard'] = ['node/2']; p.reload(); t.wacht(p, "JSON.parse(localStorage.getItem('pb_v2')).saved.join() === 'node/2'", 'elders weggehaalde bak komt terug')
    tab(p, 'Meer'); knop(p, '^Test Persoon|Test Persoon', v).click(); t.lees(p, 'test@voorbeeld.nl'); t.lees(p, 'Zojuist bijgewerkt'); t.zeg(not v.get_by_role('button', name=re.compile('^Wachtwoord wijzigen')).count(), 'wachtwoord wijzigen bij Google'); t.keur(p, 'account Google'); knop(p, '^Verwijder mijn account', v).click(); t.keur(p, 'account verwijderen'); knop(p, '^Ja, verwijder', v).click(); t.lees(p, 'Je account is verwijderd'); t.gelijk(t.mens['account'], None, 'account weg'); t.zeg(p.evaluate("!localStorage.getItem('pb_x_sessie') && PBApp.log.length === 2"), 'uitgelogd, toestel houdt gegevens')
    t.mens['weiger'] = True; v.get_by_role('button', name='Ga verder met Google').click(); t.lees(p, 'Inloggen is niet gelukt')

def account_open(t, p, knopnaam='^Inloggen of account maken'):
    tab(p, 'Meer'); t.wacht(p, "!!document.querySelector('.xa-rij .item')", 'geen rij voor je account'); knop(p, knopnaam, p.locator('#view')).click(); return p.locator('#view')
def account_verstuur(v, naam=None, ww=None, code=None):
    if naam is not None: v.get_by_label('Naam', exact=True).fill(naam)
    if code is not None: v.get_by_label('Herstelcode', exact=True).fill(code)
    if ww is not None: v.locator('input[autocomplete=new-password], input[autocomplete=current-password]').last.fill(ww)
    v.locator('form [type=submit]').click()
def account_maak(t, p, naam='sanne', ww='fiets paars 77'):
    v = account_open(t, p); v.get_by_role('button', name='Account maken').click(); account_verstuur(v, naam, ww); return v

@proef
def spel(t):
    """Verover je stad: inloggen met Google, meedoen, een bak afpakken, ranglijst, vlaggen uit en stoppen."""
    lat, lon = BAKKEN[0][0], BAKKEN[0][1]; t.mens['google'] = True; t.mens['spel'] = {'ik': None, 'bakken': {i: {'t': i, 'lat': a, 'lon': b, 'n': n, 'k': k} for i, a, b, n, k in [('node/1', lat, lon, 'Bram_9', 1), ('node/2', BAKKEN[1][0], BAKKEN[1][1], 'Bram_9', 1), ('node/3', BAKKEN[2][0], BAKKEN[2][1], 'Lotte', 3)]}}
    p = t.open(geo=(lat, lon)); wacht_plek(t, p); v = p.locator('#view'); vlag = "document.querySelectorAll('#map .sp-vlag').length"; foto = lambda n: p.screenshot(path=str(FOTO / f'spel-{n}.png')) if FOTO else None
    open_ = lambda: (tab(p, 'Meer'), knop(p, '^Verover je stad', v).click())
    open_(); t.lees(p, 'Van wie zijn de meeste bakken'); t.keur(p, 'spel zonder account'); foto('uit'); t.gelijk(p.evaluate(vlag), 0, 'vlaggen zonder mee te doen'); knop(p, '^Log in om mee', v).click(); t.wacht(p, "[...document.querySelectorAll('button')].some(b => b.textContent === 'Ga verder met Google')", 'geen Google-knop'); v.get_by_role('button', name='Ga verder met Google').click(); t.lees(p, 'Je bent ingelogd'); wacht_plek(t, p)
    open_(); v.get_by_label('Je spelnaam').wait_for(); t.keur(p, 'meedoen'); foto('mee'); doe = lambda n: (v.get_by_label('Je spelnaam').fill(n), knop(p, '^Doe mee', v).click()); doe('a b'); t.lees(p, 'zonder spaties'); t.mag += ['status of 400']; doe('bezet'); t.lees(p, 'al bezet'); t.keur(p, 'meedoen, fout'); v.get_by_role('button', name='Blauw').click(); doe('Toontje'); t.lees(p, 'Je hebt 0 bakken'); t.lees(p, 'Bram_9'); t.gelijk(t.mens['spel']['ik'], {'naam': 'Toontje', 'kleur': 1}, 'speler'); foto('ranglijst'); t.keur(p, 'spel')
    knop(p, '^Bekijk de kaart', v).click(); t.wacht(p, vlag + ' === 3', 'vlaggen op de kaart'); p.wait_for_timeout(600); foto('kaart')
    knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p); k = kaartje(p); t.lees(p, 'Bram_9'); t.keur(p, 'kaartje met eigenaar'); foto('kaartje'); knop(p, '^Pak hem af', k).click(); t.lees(p, 'Afgepakt van Bram_9! Je hebt nu 1 bak.'); t.lees(p, 'Deze bak is van jou'); t.gelijk(t.mens['spel']['bakken']['node/1']['n'], 'Toontje', 'eigenaar')
    vraag = next(a for n, a in t.mens['vragen'] if n == 'binloo_spel_pak'); t.gelijk(sorted(vraag), ['p_accuracy', 'p_lat', 'p_lon', 'p_target', 'p_user_lat', 'p_user_lon'], 'wat we sturen')
    knop(p, 'start', k).click(); p.locator('#guide').get_by_role('button', name=re.compile('^Weggegooid')).click(); t.lees(p, 'Deze bak blijft van jou'); t.gelijk(p.evaluate('PBApp.log.length'), 1, 'telling telt gewoon door'); p.wait_for_timeout(700)
    p.reload(); wacht_plek(t, p); open_(); t.lees(p, 'Je hebt 1 bak'); v.get_by_role('button', name='Heel Nederland').click(); t.wacht(p, "document.querySelectorAll('.sp-top .sp-ik').length === 1", 'ik in de ranglijst'); v.get_by_role('switch', name=re.compile('^Vlaggen')).click(); tab(p, 'Kaart'); p.wait_for_timeout(500); t.gelijk(p.evaluate(vlag), 0, 'vlaggen uit')
    open_(); knop(p, '^Stoppen met het spel', v).click(); t.keur(p, 'spel stoppen'); knop(p, '^Ja, stop', v).click(); v.get_by_label('Je spelnaam').wait_for(); t.gelijk(t.mens['spel']['ik'], None, 'gestopt'); t.zeg(all(b['n'] != 'Toontje' for b in t.mens['spel']['bakken'].values()), 'bakken blijven staan')
@proef
def spel_klein_donker(t):
    t.mens['google'] = True; t.mens['spel'] = {'ik': {'naam': 'Toontje_de_Grote', 'kleur': 7}, 'bakken': {}}; p = t.open(w=320, h=568, donker=True); wacht_plek(t, p); v = account_open(t, p, '^Inloggen'); v.get_by_role('button', name='Ga verder met Google').click(); t.lees(p, 'Je bent ingelogd'); tab(p, 'Meer'); knop(p, '^Verover je stad', v).click(); t.lees(p, 'nog niemand een bak'); t.keur(p, 'spel donker'); knop(p, '^Naam of kleur', v).click(); t.keur(p, 'naam wijzigen')
    if FOTO: p.screenshot(path=str(FOTO / 'spel-donker.png'))
def met_google(t, **k):
    t.mens['google'] = True; p = t.open(**k); wacht_plek(t, p); v = account_open(t, p, '^Inloggen'); v.get_by_role('button', name='Ga verder met Google').click(); t.lees(p, 'Je bent ingelogd'); wacht_plek(t, p); return p, v
def maak_foto(t, p, n): p.wait_for_timeout(350); p.screenshot(path=str(FOTO / f'{n}.png')) if FOTO else None
@proef
def terug_zonder_plus(t):
    p = t.open(); wacht_plek(t, p); v = p.locator('#view'); t.zeg(not p.locator('#terug-pil').is_visible(), 'knop zonder Plus'); tab(p, 'Meer'); maak_foto(t, p, 't-meer'); knop(p, '^Breng me terug', v).click(); t.lees(p, 'Deze functie hoort bij Binloo Plus'); t.keur(p, 'verkoop'); maak_foto(t, p, 't-verkoop'); t.zeg(not v.get_by_role('button', name=re.compile('^Onthoud deze')).count(), 'bewaren zonder Plus')
    knop(p, '^Bekijk Binloo Plus', v).click(); t.lees(p, 'Eén keer betalen'); t.keur(p, 'Plus'); maak_foto(t, p, 't-plus'); t.zeg(v.get_by_role('button', name='Binnenkort te koop').is_disabled(), 'kopen kan al'); t.zeg(not any(n == 'binloo_plus' for n, _ in t.mens['vragen']), 'vraagt Plus zonder account')
@proef
def terug_met_plus(t):
    """Fiets onthouden met foto en notitie, wijzer, preciezer zetten, delen, teruglopen, gevonden."""
    t.mens['plus'] = True; p, v = met_google(t); tab(p, 'Kaart'); pil = p.locator('#terug-pil'); t.lees(p, 'Onthoud plek'); t.keur(p, 'kaart met Plus'); maak_foto(t, p, 't-kaart0'); pil.click(); t.lees(p, 'Wat laat je hier achter'); t.keur(p, 'soort kiezen'); maak_foto(t, p, 't-soort'); v.get_by_role('button', name='Fiets').click(); t.lees(p, 'Onthouden!'); t.keur(p, 'onthouden')
    png = p.evaluate("() => { const c = document.createElement('canvas'); c.width = 2400; c.height = 1600; const x = c.getContext('2d'); x.fillStyle = '#3a7'; x.fillRect(0, 0, 2400, 1600); x.fillStyle = '#fc3'; x.fillRect(900, 500, 600, 600); return c.toDataURL('image/png').split(',')[1]; }")
    p.locator('#tr-kies').set_input_files({'name': 'foto.png', 'mimeType': 'image/png', 'buffer': __import__('base64').b64decode(png)}); v.locator('.tr-foto img').wait_for(); v.locator('#tr-notitie').fill('rek 4 <b>boom</b>'); v.locator('#tr-notitie').blur(); maak_foto(t, p, 't-detail'); t.keur(p, 'detail met foto')
    o = lambda: p.evaluate("JSON.parse(localStorage.getItem('pb_x_terug')).plekken"); x = o()[0]; t.zeg(x['f'].startswith('data:image/jpeg') and len(x['f']) < 180000 and x['n'] == 'rek 4 <b>boom</b>' and x['s'] == 'fiets', 'niet goed bewaard'); t.zeg('binloo_area' in str(t.mens['vragen']) and str(x['lat']) not in str([a for n, a in t.mens['vragen'] if n != 'binloo_area']), 'plek gaat naar de server')
    knop(p, '^Stuur naar een vriend', v).click(); link = p.evaluate("JSON.stringify(__t)"); t.zeg('#samen=' in link and 'boom' not in link, f'delen klopt niet: {link[:200]}')
    knop(p, '^Zet hem preciezer', v).click(); p.locator('#terug-richt').wait_for(); maak_foto(t, p, 't-richt'); p.evaluate('PBApp.map.setView([52.38200, 4.63720], 19, { animate: false })'); p.get_by_role('button', name='Hier staat hij').click(); t.lees(p, 'De plek is aangepast'); t.gelijk([round(o()[0]['lat'], 4), round(o()[0]['lon'], 4)], [52.382, 4.6372], 'nieuwe plek')
    p.reload(); wacht_plek(t, p); t.lees(p, 'Fiets'); t.wacht(p, "document.querySelectorAll('#map .tr-speld').length === 1", 'speld op de kaart'); maak_foto(t, p, 't-kaart1'); pil.click(); knop(p, '^Terug', v).click(); t.keur(p, 'lijst'); maak_foto(t, p, 't-lijst'); v.locator('.tr-kaart .hoofd').click(); g = p.locator('#guide'); g.wait_for(); t.lees(p, 'rek 4 <b>boom</b>'); t.keur(p, 'wijzer'); maak_foto(t, p, 't-wijzer')
    p.context.set_geolocation({'latitude': 52.38200, 'longitude': 4.63720}); t.lees(p, 'Je bent er'); maak_foto(t, p, 't-er'); knop(p, '^Ik ben er', g).click(); t.lees(p, 'Heb je hem gevonden'); t.keur(p, 'gevonden'); knop(p, '^Ja, haal weg', v).click(); t.gelijk(o(), [], 'plek weg'); t.gelijk(p.evaluate('PBApp.log.length'), 0, 'telt als weggegooid')
@proef
def terug_snel(t):
    """Fiets staat er meteen in, ook als de plek nog grof is. Daarna wordt hij vanzelf preciezer."""
    t.mens['plus'] = True; p, v = met_google(t); p.context.set_geolocation({'latitude': 52.38100, 'longitude': 4.63700, 'accuracy': 60}); t.wacht(p, 'PBApp.me?.acc === 60', 'grove plek'); tab(p, 'Kaart'); p.locator('#terug-pil').click(); t.lees(p, 'Wat laat je hier achter')
    ms = p.evaluate("""async () => { const a = performance.now(); [...document.querySelectorAll('.tr-tegels button')][0].click(); while (!document.querySelector('.tr-stand')) { if (performance.now() - a > 9000) return 9999; await new Promise(r => setTimeout(r, 10)); } return performance.now() - a; }"""); print('   onthouden in', round(ms), 'ms'); t.zeg(ms < 1000, f'onthouden duurt {ms:.0f} ms'); t.lees(p, 'Je plek wordt nog preciezer'); t.keur(p, 'snel onthouden'); o = lambda: p.evaluate("JSON.parse(localStorage.getItem('pb_x_terug')).plekken[0]")
    p.context.set_geolocation({'latitude': 52.38110, 'longitude': 4.63710, 'accuracy': 6}); t.lees(p, 'Ongeveer 6 meter precies'); t.gelijk([o()['lat'], o()['lon']], [52.3811, 4.6371], 'preciezere plek'); p.context.set_geolocation({'latitude': 52.38300, 'longitude': 4.63900, 'accuracy': 5}); p.wait_for_timeout(800); t.gelijk(o()['lat'], 52.3811, 'plek loopt mee als je wegloopt')
    p.reload(); wacht_plek(t, p); t.wacht(p, 'PBPlus.heeft()', 'Plus'); p.evaluate("(() => { const d = Date.now.bind(Date); Date.now = () => d() + 120000; })()"); p.locator('#terug-pil').click(); knop(p, '^Terug', v).click(); knop(p, '^Nog een plek', v).click(); v.get_by_role('button', name='Auto').click(); t.lees(p, 'Onthouden!'); t.gelijk([o()['s'], o()['lat']], ['auto', 52.383], 'oude locatie gebruikt')
@proef
def terug_gedeeld(t):
    p = t.open(hash_='#samen=52.38300,4.63900,afspreken'); wacht_plek(t, p); v = p.locator('#view'); t.lees(p, 'Iemand stuurde je deze plek'); t.keur(p, 'gedeeld'); t.zeg('samen' not in p.url, 'plek blijft in het adres'); maak_foto(t, p, 't-gedeeld'); knop(p, '^Loop erheen', v).click(); p.locator('#guide').wait_for(); knop(p, 'stop', p.locator('#guide')).click()
    p.evaluate("location.hash = '#samen=52.38300,4.63900,constructor'"); t.lees(p, 'Deze link klopt niet')
@proef
def spel_plus(t):
    """Eigen vlag en teams, met en zonder Plus."""
    t.mens['spel'] = {'ik': {'naam': 'Toontje', 'kleur': 1, 'teken': 0, 'stijl': 0, 'team': None}, 'bakken': {i: {'t': i, 'lat': BAKKEN[k][0], 'lon': BAKKEN[k][1], 'n': 'Bram_9', 'k': 1 + k, 'v': [2, 6, 1, 3][k], 's': 1 + k, 'g': 'Kampioen'} for k, i in enumerate(['node/1', 'node/2', 'node/3', 'way/4'])}}
    p, v = met_google(t); naar = lambda: (tab(p, 'Meer'), knop(p, '^Verover je stad', v).click(), t.lees(p, 'Ranglijst')); naar(); v.get_by_role('button', name='Teams').click(); t.lees(p, 'Kampioen'); t.keur(p, 'teams'); knop(p, '^Je vlag versieren', v).click(); t.lees(p, 'Bewaren kan met Binloo Plus'); t.keur(p, 'vlag zonder Plus'); naar(); knop(p, '^Team ', v).click(); t.lees(p, 'Je vrienden doen gratis mee'); t.keur(p, 'team zonder Plus'); maak_foto(t, p, 's-team0')
    v.get_by_label('Heb je een code').fill('fout'); knop(p, '^Doe mee', v).click(); t.lees(p, 'Deze code klopt niet'); v.get_by_label('Heb je een code').fill('abcd-2345'); knop(p, '^Doe mee', v).click(); t.lees(p, 'Geef deze code'); t.keur(p, 'team'); maak_foto(t, p, 's-team1'); knop(p, '^Team verlaten', v).click(); knop(p, '^Ja, ga eruit', v).click(); t.lees(p, 'Heb je een code')
    t.mens['plus'] = True; p.reload(); wacht_plek(t, p); t.wacht(p, 'PBPlus.heeft()', 'Plus komt niet aan'); p.wait_for_timeout(700); maak_foto(t, p, 's-kaart'); naar(); knop(p, '^Je vlag versieren', v).click(); v.get_by_role('button', name='Raket').click(); v.get_by_role('button', name='Goud').click(); t.keur(p, 'vlag'); maak_foto(t, p, 's-vlag'); knop(p, '^Bewaren', v).click(); t.lees(p, 'Je nieuwe vlag'); t.gelijk([t.mens['spel']['ik']['teken'], t.mens['spel']['ik']['stijl']], [8, 1], 'vlag bewaard'); naar(); knop(p, '^Team ', v).click(); v.get_by_label('Naam van je team').fill('Sterren'); knop(p, '^Maak team', v).click(); t.lees(p, 'Sterren')
@proef
def terug_klein(t):
    t.mens['plus'] = True; p, v = met_google(t, w=320, h=568, donker=True); tab(p, 'Kaart'); t.keur(p, 'kaart klein'); p.locator('#terug-pil').click(); t.keur(p, 'soort klein'); v.get_by_role('button', name='Afspreekpunt').click(); t.lees(p, 'Onthouden!'); t.keur(p, 'detail klein'); knop(p, '^Weghalen', v).click(); t.keur(p, 'weghalen'); knop(p, '^Zet hem', v).click(); t.keur(p, 'richten klein'); p.get_by_role('button', name='Annuleer').click(); maak_foto(t, p, 't-klein')
    p.evaluate("PBSessie.forget(); dispatchEvent(new Event('binloo-account'))"); tab(p, 'Kaart'); t.wacht(p, "!document.querySelector('#map .tr-speld') && document.getElementById('terug-pil').hidden", 'plekken zichtbaar na uitloggen')
@proef
def meer_breed(t):
    """Op een computer staat alles in Meer en op de Plus-pagina's netjes onder elkaar."""
    t.mens['plus'] = True; p, v = met_google(t, w=1200, h=780, donker=True); recht = """() => { const v = document.querySelector('#view'), m = v.clientWidth / 2; return [...v.children].filter(e => e.offsetWidth && !e.matches('h2')).map(e => { const r = e.getBoundingClientRect(); return [e.className, Math.round(r.left + r.width / 2 - m - v.getBoundingClientRect().left)]; }).filter(x => Math.abs(x[1]) > 2); }"""
    tab(p, 'Meer'); t.gelijk(p.evaluate(recht), [], 'scheef in Meer'); maak_foto(t, p, 'b-meer')
    for n in ('^Breng me terug', '^Binloo Plus', '^Verover je stad'): tab(p, 'Meer'); knop(p, n, v).click(); p.wait_for_timeout(200); t.gelijk(p.evaluate(recht), [], 'scheef bij ' + n); t.keur(p, 'breed ' + n)
@proef
def plus_kopen(t):
    t.mens['winkel'] = {'koop': True, 'test': False}; p = t.open(); wacht_plek(t, p); v = p.locator('#view'); naar = lambda: (tab(p, 'Meer'), knop(p, '^Binloo Plus', v).click()); naar(); v.get_by_role('button', name='Log in om te kopen').wait_for(); t.mens['google'] = True; p.reload(); wacht_plek(t, p); account_open(t, p, '^Inloggen'); v.get_by_role('button', name='Ga verder met Google').click(); t.lees(p, 'Je bent ingelogd'); wacht_plek(t, p); naar(); k = v.get_by_role('button', name='Koop Plus'); k.click(); t.lees(p, 'Zet eerst het vinkje aan'); t.zeg(all(b['actie'] == 'stand' for b in t.mens['kassa']), 'koopt zonder akkoord'); t.keur(p, 'kopen'); maak_foto(t, p, 'p-kopen')
    v.locator('#pl-akkoord').check(); t.mens['kassalink'] = 'https://nep.nl/creem.io/'; k.click(); t.lees(p, 'Dat lukt nu niet'); t.mens['kassalink'] = 'https://checkout.creem.io/x'; terug = p.url.split('?')[0].split('#')[0] + '?betaald=1&checkout_id=ch_x&signature=abc'; p.route('https://checkout.creem.io/**', lambda r: r.fulfill(status=302, headers={'Location': terug})); t.mens['betaald'] = 'mislukt'; k.click(); t.lees(p, 'Er is niet betaald'); t.zeg('betaald' not in p.url and 'signature' not in p.url and not p.evaluate('PBPlus.heeft()'), 'Plus zonder betalen')
    t.mens['betaald'] = 'betaald'; v.locator('#pl-akkoord').check(); v.get_by_role('button', name='Koop Plus').click(); t.lees(p, 'Je betaling is gelukt'); t.wacht(p, 'PBPlus.heeft()', 'Plus niet aan na betalen'); t.keur(p, 'gekocht'); maak_foto(t, p, 'p-gekocht')
@proef
def plus_op_slot(t):
    """Zelf de stand op het toestel aanpassen helpt niet, en zonder Plus verdwijnt alles."""
    p, v = met_google(t); p.evaluate("localStorage.setItem('pb_x_plus', JSON.stringify({ id: PBSessie.user.id, aan: true }))"); p.reload(); wacht_plek(t, p); t.wacht(p, "!PBPlus.heeft()", 'nagemaakte Plus blijft'); t.zeg(p.locator('#terug-pil').is_hidden(), 'knop zonder Plus')
    t.mens['plus'] = True; p.reload(); t.wacht(p, 'PBPlus.heeft()', 'Plus komt niet'); wacht_plek(t, p); tab(p, 'Meer'); knop(p, '^Breng me terug', v).click(); t.lees(p, 'Waar laat je je fiets'); t.mens['plus'] = False; tab(p, 'Meer'); knop(p, '^Breng me terug', v).click(); t.lees(p, 'Deze functie hoort bij Binloo Plus')
@proef
def account_niet_beschikbaar(t):
    """Dienst nog niet aan en geen Google: nergens een rij. Gaat de dienst aan, dan komt de rij vanzelf en blijft hij ook zonder internet."""
    t.mens['dienst'] = False; p = t.open(); wacht_plek(t, p); tab(p, 'Meer'); t.wacht(p, 'PBSessie.naamBestaat().then(() => true)', 'geen antwoord'); p.wait_for_timeout(300)
    zicht = "[...document.querySelectorAll('.xa-rij')].filter(e => e.checkVisibility()).length"; t.gelijk(p.evaluate(zicht), 0, 'rij bij Meer'); knop(p, 'Instellingen', p.locator('#view')).click(); t.gelijk(p.evaluate(zicht), 0, 'rij bij Instellingen'); t.gelijk(p.evaluate('PBSessie.naamKan'), False, 'naamKan')
    t.mens['dienst'] = True; p.reload(); tab(p, 'Meer'); t.wacht(p, zicht + ' === 1', 'rij komt niet vanzelf'); knop(p, 'Instellingen', p.locator('#view')).click(); t.gelijk(p.evaluate(zicht), 1, 'rij bij Instellingen'); t.gelijk(t.mens['dienstvragen'], ['bestaat'] * 2, 'een vraag per start')
    p.route('**/functions/v1/account', lambda r: r.abort()); p.reload(); p.evaluate('PBApp.ready'); tab(p, 'Meer'); t.gelijk(p.evaluate(zicht), 1, 'rij meteen, zonder antwoord'); t.wacht(p, 'PBSessie.naamBestaat().then(() => true)', 'geen antwoord'); t.gelijk(p.evaluate(zicht), 1, 'rij blijft zonder internet')
    knop(p, '^Inloggen of account maken', p.locator('#view')).click(); p.context.set_offline(True); t.lees(p, 'Je hebt nu geen internet'); p.context.set_offline(False); t.wacht(p, "document.querySelector('.xa-net').hidden", 'melding blijft staan')

@proef
def account_maken(t):
    p = t.open(w=320, h=640); wacht_plek(t, p); p.evaluate("dispatchEvent(new CustomEvent('binloo-mee', { detail: 'check' }))"); v = account_open(t, p); t.keur(p, 'inloggen'); v.get_by_role('button', name='Account maken').click(); t.keur(p, 'account maken')
    account_verstuur(v, 'Sanne de Vries', 'kort'); t.lees(p, 'Kies een naam van 3 tot 20'); t.lees(p, 'Gebruik minstens 10 tekens'); t.zeg('maak' not in t.mens.get('dienstvragen', []), 'foute invoer wordt verstuurd'); t.gelijk(p.evaluate("document.activeElement.autocomplete"), 'username', 'focus op de eerste fout'); t.keur(p, 'account maken, fouten')
    t.gelijk(v.locator('form input').first.evaluate("e => [e.autocomplete, e.autocapitalize, e.getAttribute('autocorrect'), e.spellcheck, parseFloat(getComputedStyle(e).fontSize) >= 16]"), ['username', 'none', 'off', False, True], 'naamveld')
    v.get_by_role('button', name='Toon wachtwoord').click(); t.gelijk(v.locator('[autocomplete=new-password]').get_attribute('type'), 'text', 'toon wachtwoord'); account_verstuur(v, ww='wachtwoord123', naam='Sanne'); t.lees(p, 'makkelijk te raden')
    vast = []; p.route('**/functions/v1/account', lambda r: vast.append(r)); account_verstuur(v, ww='fiets paars 77'); t.wacht(p, "document.querySelector('form [type=submit]').disabled", 'knop niet bezig'); t.lees(p, 'Account maken…'); v.locator('form').evaluate('f => { f.requestSubmit(); f.requestSubmit(); }'); p.wait_for_timeout(100); t.gelijk(len(vast), 1, 'aantal aanvragen'); vast[0].fallback(); p.wait_for_timeout(200); p.unroute('**/functions/v1/account')
    t.lees(p, 'Wij kunnen hem niet opzoeken'); code = p.locator('.xa-code').inner_text().replace('\n', ''); t.gelijk(code, t.mens['namen']['sanne']['code'], 'herstelcode'); t.keur(p, 'herstelcode'); p.evaluate('PBApp.render()'); tab(p, 'Kaart'); account_open(t, p, '^S?sanne|sanne'); t.zeg(p.locator('.xa-code').count(), 'code weg na een ander scherm')
    v.get_by_role('button', name='Kopieer').click(); t.gelijk(p.evaluate('__t.copy.at(-1)'), code, 'gekopieerd'); t.zeg(not p.evaluate("c => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]).match(new RegExp(c + '|fiets paars'))", code), 'geheim in de opslag'); v.get_by_role('button', name='Ik heb hem bewaard').click(); t.lees(p, 'Zojuist bijgewerkt'); t.zeg(not p.locator('.xa-code').count(), 'code blijft staan'); t.keur(p, 'account'); t.gelijk(t.mens['account']['mee'], {'erbij': 0, 'check': 1, 'meld': 0}, 'badges in account')
    t.mens['account']['mee']['check'] = 12; p.reload(); t.wacht(p, "JSON.parse(localStorage.getItem('pb_x_badges')).mee.check === 12", 'hoogste stand van de badges komt niet terug')

@proef
def account_inloggen(t):
    t.mens['namen'] = {'sanne': {'ww': 'fiets paars 77', 'code': 'AB2CD-EF3GH-JK4MN-00000'}}; p = t.open(donker=True); wacht_plek(t, p); v = account_open(t, p); account_verstuur(v, 'sanne', ''); t.lees(p, 'Vul je wachtwoord in'); account_verstuur(v, 'sanne', 'verkeerd wachtwoord'); t.lees(p, 'De naam of het wachtwoord klopt niet'); t.gelijk(p.evaluate('document.activeElement.autocomplete'), 'current-password', 'focus na fout wachtwoord'); t.keur(p, 'fout wachtwoord')
    p.route('**/auth/v1/token*', lambda r: r.abort()); t.mag += ['ERR_FAILED']; account_verstuur(v, ww='fiets paars 77'); t.lees(p, 'Controleer je internet'); p.unroute('**/auth/v1/token*')
    account_verstuur(v, ' Sanne ', 'fiets paars 77'); t.lees(p, 'Je bent ingelogd'); t.wacht(p, "!!localStorage.getItem('pb_x_basis')", 'niet bijgewerkt'); t.gelijk(p.evaluate('[PBSessie.user.name, PBSessie.user.mail]'), ['sanne', ''], 'gebruiker'); t.zeg('gebruiker.binloo' not in p.inner_text('body'), 'nepadres zichtbaar'); t.keur(p, 'account donker')
    knop(p, '^Uitloggen', v).click(); t.keur(p, 'uitloggen'); v.get_by_role('button', name='Alleen uitloggen').click(); t.lees(p, 'Je bent uitgelogd'); t.zeg(not p.evaluate("PBSessie.user || localStorage.getItem('pb_x_sessie')"), 'niet uitgelogd'); t.wacht(p, 'true', ''); t.zeg('logout' in t.mens['inlog'], 'sessie blijft bestaan bij Supabase')

@proef
def account_herstel(t):
    t.mens['namen'] = {'sanne': {'ww': 'fiets paars 77', 'code': 'AB2CD-EF3GH-JK4MN-00000'}}; p = t.open(w=320, h=640); wacht_plek(t, p); v = account_open(t, p); v.get_by_label('Naam', exact=True).fill('sanne'); v.get_by_role('button', name='Wachtwoord vergeten?').click(); t.gelijk(v.get_by_label('Naam', exact=True).input_value(), 'sanne', 'naam blijft staan'); t.keur(p, 'wachtwoord vergeten')
    account_verstuur(v, code='kort', ww='groene tafel 5'); t.lees(p, '20 letters en cijfers'); account_verstuur(v, code='00000 00000 00000 00000'); t.lees(p, 'De naam of de herstelcode klopt niet'); account_verstuur(v, code='ab2cd ef3gh jk4mn 00000'); t.lees(p, 'Je nieuwe wachtwoord is bewaard'); t.gelijk(p.locator('.xa-code').inner_text().replace('\n', ''), t.mens['namen']['sanne']['code'], 'nieuwe code'); t.gelijk(t.mens['namen']['sanne']['ww'], 'groene tafel 5', 'nieuw wachtwoord'); v.get_by_role('button', name='Ik heb hem bewaard').click(); t.lees(p, 'Zojuist bijgewerkt')

@proef
def account_wijzigen(t):
    t.mens['zondercode'] = True; p = t.open(); wacht_plek(t, p); v = account_maak(t, p); t.lees(p, 'maar de herstelcode kwam niet aan. Maak hieronder een nieuwe'); t.lees(p, 'Zojuist bijgewerkt'); account_verstuur(v, ww='verkeerd wachtwoord'); t.lees(p, 'Dit wachtwoord klopt niet'); account_verstuur(v, ww='fiets paars 77'); t.lees(p, 'Je nieuwe herstelcode'); v.get_by_role('button', name='Ik heb hem bewaard').click()
    knop(p, '^Wachtwoord wijzigen', v).click(); t.keur(p, 'wachtwoord wijzigen'); v.get_by_label('Je wachtwoord nu').fill('verkeerd wachtwoord'); account_verstuur(v, ww='groene tafel 5'); t.lees(p, 'Dit wachtwoord klopt niet'); t.zeg(p.evaluate('!!PBSessie.user'), 'uitgelogd na een fout wachtwoord'); v.get_by_label('Je wachtwoord nu').fill('fiets paars 77'); account_verstuur(v); t.lees(p, 'Je nieuwe wachtwoord is bewaard'); t.gelijk(t.mens['namen']['sanne']['ww'], 'groene tafel 5', 'wachtwoord'); t.zeg(p.evaluate('!!PBSessie.user'), 'uitgelogd na wijzigen')
    knop(p, '^Verwijder mijn account', v).click(); knop(p, '^Nee, behoud', v).click(); t.zeg(t.mens['namen'], 'toch verwijderd'); knop(p, '^Verwijder mijn account', v).click(); knop(p, '^Ja, verwijder', v).click(); t.lees(p, 'Je account is verwijderd'); t.gelijk(t.mens['namen'], {}, 'account weg'); t.zeg(not p.evaluate("PBSessie.user || localStorage.getItem('pb_x_sessie')"), 'nog ingelogd')

@proef
def account_leegmaken(t):
    p = t.open(); wacht_plek(t, p); p.evaluate("caches.open('prullenbak-kaart').then(c => c.put('/x', new Response('x')))"); v = account_maak(t, p); v.get_by_role('button', name='Ik heb hem bewaard').click(); t.lees(p, 'Zojuist bijgewerkt'); p.evaluate("PBApp.setOwn({ log: [1710000000000], saved: ['node/1'], where: {} })")
    knop(p, '^Uitloggen', v).click(); t.mens['fout'] = 'STUK'; t.mag += ['status of 400']; v.get_by_role('button', name='Uitloggen en leegmaken').click(); t.lees(p, 'maken we dit toestel nog niet leeg'); t.gelijk(p.evaluate('[PBApp.log.length, !!PBSessie.user]'), [1, True], 'toch leeggemaakt'); t.mens['fout'] = None
    v.get_by_role('button', name='Uitloggen en leegmaken').click(); t.lees(p, 'dit toestel is leeg'); t.gelijk(p.evaluate('[PBApp.log.length, PBSessie.user]'), [0, None], 'toestel'); t.gelijk(p.evaluate("caches.has('prullenbak-kaart')"), False, 'kaartstukken'); t.gelijk(t.mens['account']['bewaard'], ['node/1'], 'account blijft'); t.zeg('logout' in t.mens['inlog'], 'sessie blijft bestaan bij Supabase')


@proef
def nieuwe_instellingen(t):
    data = {'date': '2026-12-22T00:00:00Z', 'bins': [[THUIS[0] + .0001, THUIS[1], 'straat', 'bgt/7', 0, 0, 'b', 1, 2012], [THUIS[0] + .0009, THUIS[1], 'straat', 'node/8', 0, 0]], 'places': []}
    p = t.open(data=data); wacht_plek(t, p); t.zeg(p.evaluate("PBApp.nearest(PBApp.me, 'straat', 5).length") == 2 or p.evaluate("PBApp.bins.some(b => b.old)"), 'proefbak niet oud'); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p, 'bgt/7')
    tab(p, 'Meer'); v = p.locator('#view'); knop(p, 'instellingen', v).click(); t.keur(p, 'instellingen nieuw'); s = schakelaar(p, 'Oude bakken'); s.click(); t.gelijk(s.get_attribute('aria-checked'), 'false', 'schakelaar')
    keuze(p, 'Straatnamen', 'Groot'); keuze(p, 'Bij openen', 'Toiletten'); tab(p, 'Kaart'); knop(p, 'sluit', kaartje(p)).click(); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p, 'node/8', 'oude bak wordt nog gekozen')
    p.goto(p.url.split('#')[0]); t.wacht(p, "document.body.classList.contains('wc-aan')", 'begint niet met toiletten'); tab(p, 'Meer'); t.keur(p, 'meer nieuw'); p.locator('#view').get_by_role('button', name=re.compile('Jouw resultaten')).click(); t.keur(p, 'resultaten')


@proef
def instellingen_werken(t):
    """Elke nieuwe instelling doet echt iets, blijft bewaard en is in een keer terug te zetten."""
    data = {'date': '2026-12-22T00:00:00Z', 'bins': [[THUIS[0] + .0001, THUIS[1], 'straat', 'node/7', 1, 0], [THUIS[0] + .003, THUIS[1], 'straat', 'node/8', 0, 0], [THUIS[0] + .0006, THUIS[1], 'glas', 'node/9', 0, 0]], 'places': []}
    p = t.open(data=data); wacht_plek(t, p); p.evaluate('PBApp.ready')
    def open_(): tab(p, 'Meer'); knop(p, 'instellingen', p.locator('#view')).click()
    loop = "+PBApp.walk(2000).match(/\\d+/)[0]"; bew = lambda k: p.evaluate("k => JSON.parse(localStorage.getItem('pb_v2'))[k]", k)
    gewoon = p.evaluate(loop); open_(); t.gelijk(p.locator('#view .in-rij').evaluate_all("l => l.filter(e => e.offsetHeight < 44).length"), 0, 'rijen te laag')
    keuze(p, 'Loopsnelheid', 'Rustig'); t.zeg(p.evaluate(loop) > gewoon, 'rustig lopen duurt niet langer'); keuze(p, 'Loopsnelheid', 'Snel'); t.zeg(p.evaluate(loop) < gewoon, 'snel lopen duurt niet korter')
    keuze(p, 'Eerste soort bak', 'Glasbak'); t.gelijk(p.evaluate('PBApp.filter'), 'glas', 'eerste soort')
    for naam, k, uit in (('Bakken voor bewoners', 'prive', 'uit'), ('Volle of kapotte overslaan', 'liever', 'uit'), ('Bakken samenvoegen', 'groepjes', 'uit'), ('Badge-meldingen', 'feest', 'uit'), ('Minder beweging', 'beweging', 'minder')):
        schakelaar(p, naam).click(); t.gelijk(bew(k), uit, naam)
    t.gelijk(p.evaluate("PBApp.liever([{ b: { meld: { vol: 1 } }, d: 1 }, { b: {}, d: 2 }])[0].d"), 1, 'volle bak wordt toch overgeslagen')
    t.zeg(p.evaluate("PBKaart.rustig() && document.documentElement.hasAttribute('data-rustig')"), 'minder beweging doet niets'); t.keur(p, 'instellingen aangepast')
    p.reload(); wacht_plek(t, p); t.gelijk(p.evaluate('PBApp.filter'), 'glas', 'eerste soort na opnieuw openen'); t.zeg(p.evaluate("PBKaart.rustig()"), 'minder beweging blijft niet'); tab(p, 'Kaart'); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p, 'node/9')
    # Route via straten vraagt eerst toestemming; nee laat hem uit staan. Soort toilet werkt meteen door op de kaart.
    open_(); r = schakelaar(p, 'Route via straten'); r.click(); p.get_by_role('button', name='Nee, liever niet').click(); p.wait_for_timeout(100); t.gelijk(r.get_attribute('aria-checked'), 'false', 'route aan zonder toestemming'); r.click(); p.get_by_role('button', name='Ja, maak de route').click(); p.wait_for_timeout(100); t.gelijk(r.get_attribute('aria-checked'), 'true', 'route blijft uit na toestemming'); r.click(); t.zeg(not p.evaluate("JSON.parse(localStorage.getItem('pb_x_route')).ok"), 'toestemming niet ingetrokken')
    keuze(p, 'Soort toilet', 'Gratis'); t.gelijk(p.evaluate("JSON.parse(localStorage.getItem('pb_x_plekken')).wc"), 'gratis', 'soort toilet'); keuze(p, 'Lettergrootte', 'Groot'); t.gelijk(p.evaluate('document.documentElement.dataset.tekst'), 'groot', 'lettergrootte')
    # Een pagina op een pagina: Terug gaat een stap terug, niet meteen naar Meer. Ook met de terugknop van de browser.
    open_(); knop(p, 'Mijn gegevens', p.locator('#view')).click(); t.lees(p, 'Maak een kopie'); t.keur(p, 'mijn gegevens'); knop(p, 'terug', p.locator('#view')).click(); t.zeg(schakelaar(p, 'Oude bakken').count(), 'Terug gaat niet naar Instellingen')
    p.wait_for_timeout(500); knop(p, 'Mijn gegevens', p.locator('#view')).click(); p.wait_for_timeout(200); p.go_back(); t.wacht(p, "document.querySelector('#view .terug h2')?.textContent === 'Instellingen'", 'terugknop van de browser gaat te ver')
    knop(p, 'Instellingen terugzetten', p.locator('#view')).click(); t.keur(p, 'terugzetten'); knop(p, 'Zet terug', p.locator('#view')).click()
    t.gelijk([bew(k) for k in ('tempo', 'soort', 'prive', 'liever', 'groepjes', 'feest', 'beweging')], ['gewoon', 'straat', 'aan', 'aan', 'aan', 'aan', 'gewoon'], 'terugzetten'); t.gelijk(p.evaluate(loop), gewoon, 'loopsnelheid na terugzetten'); t.gelijk(schakelaar(p, 'Bakken voor bewoners').get_attribute('aria-checked'), 'true', 'scherm na terugzetten')


@proef
def iphone_laag(t):
    """iphone/laag.js met een nagemaakte iPhone: locatie, delen, trillen en scherm aan lopen via de app, de rest van de app merkt er niets van."""
    laag = (Path(__file__).parent.parent / 'iphone/laag.js').read_text(); t.zeg("LIVE = 'https://toinejanssenfamilie-design.github.io/Prullebak-zoeker/'" in laag, 'adres van de gegevens')
    nep = """(() => { const o = window.__app = { roep: [], cb: null, geo: true, share: null }, plek = () => ({ timestamp: Date.now(), coords: { latitude: %s, longitude: %s, accuracy: 6 } });
      const nee = c => Promise.reject(Object.assign(new Error('Location permission request was denied.'), { code: c }));
      window.Capacitor = { nativePromise: (p, m, x) => { o.roep.push(p + '.' + m); if (m === 'getCurrentPosition') return o.geo ? Promise.resolve(plek()) : nee('OS-PLUG-GLOC-0003'); if (m === 'share') { o.share = x; return Promise.resolve({}); } if (m === 'clearWatch') o.gestopt = x.id; return Promise.resolve({}); },
        nativeCallback: (p, m, x, cb) => { o.roep.push(p + '.' + m); o.cb = cb; setTimeout(() => cb(plek()), 50); return '77'; } }; })();""" % tuple(THUIS[:2])
    p = t.open(geo=None, init=nep + 'new MutationObserver((_, m) => { if (!document.documentElement) return; m.disconnect();' + laag.replace("'https://toinejanssenfamilie-design.github.io/Prullebak-zoeker/'", "location.origin + '/'") + '}).observe(document, { childList: true });')
    p.evaluate('PBApp.ready'); t.zeg(p.evaluate('PBIphone && navigator.standalone'), 'laag niet actief'); knop(p, 'dichtst', kaartje(p)).click(); t.wacht(p, 'PBApp.chosen && PBApp.me', 'geen bak via de locatie van de app')
    knop(p, 'start', kaartje(p)).click(); t.wacht(p, "__app.roep.includes('KeepAwake.keepAwake') && __app.roep.includes('Geolocation.watchPosition')", 'scherm blijft niet aan of plek wordt niet gevolgd'); knop(p, 'stop', gids(p)).click(); t.wacht(p, "__app.roep.includes('KeepAwake.allowSleep')", 'scherm blijft voor altijd aan')
    p.evaluate("navigator.vibrate(200)"); t.zeg(p.evaluate("__app.roep.includes('Haptics.notification')"), 'trilt niet')
    p.evaluate("navigator.share({ text: 'x', url: 'capacitor://localhost/#bak=node/1' })"); t.gelijk(p.evaluate('__app.share.url'), p.evaluate("location.origin + '/#bak=node/1'"), 'gedeelde link')
    p.evaluate("(() => { const i = navigator.geolocation.watchPosition(() => {}); navigator.geolocation.clearWatch(i); })()"); t.wacht(p, "__app.gestopt === '77'", 'volgen stopt niet')
    tab(p, 'Meer'); knop(p, 'instellingen', p.locator('#view')).click(); tekst = p.locator('#view').inner_text(); t.zeg('snelknop' not in tekst.lower() and 'Controleer op updates' not in tekst and 'App herstellen' not in tekst, 'website-knoppen in de app'); t.keur(p, 'instellingen in de app')
    p.evaluate("__app.geo = false"); t.gelijk(p.evaluate("new Promise(k => navigator.geolocation.getCurrentPosition(() => k(0), e => k(e.code)))"), 1, 'geweigerde locatie')


# ---------- afspraken voor uitbreidingen ----------
@proef
def pbapp_afspraken(t):
    p = t.open(); wacht_plek(t, p)
    weg = p.evaluate("'el btn link round tile ic addIcon addMore addCard openPage closePage action bins me from chosen filter log nearest ready choose show find go toast send copy on data home render typeName tab'.split(' ').filter(k => !(k in PBApp))"); t.zeg(not weg, f'PBApp mist {weg}')
    t.gelijk(p.evaluate("""() => { const g = []; for (const n of ['place', 'choose', 'thrown', 'theme']) PBApp.on(n, () => g.push(n)); window.__g = g; const d = PBApp.data('proef', { x: 1 }); d.v.x = 2; d.save(); return PBApp.data('proef', { x: 1, y: 3 }).v; }"""), {'x': 2, 'y': 3}, 'PBApp.data')
    p.evaluate("PBApp.addMore(1, () => [PBApp.el('ul', { className: 'lijst' }, PBApp.action('check', 'Proefregel', 'Uitleg', () => PBApp.openPage('Proefpagina', v => v.append(PBApp.el('p', { textContent: '<b>gewoon</b>' }), PBApp.btn('Knop', 'check', () => {}, 'hoofd')))))])"); p.evaluate("PBApp.addCard(1, b => PBApp.el('p', { textContent: 'Proef ' + b.id }))")
    knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p); t.zeg('Proef node/1' in kaartje(p).inner_text(), 'addCard werkt niet'); knop(p, 'start', kaartje(p)).click(); knop(p, 'weg', gids(p)).click(); t.sluit_melding(p)
    tab(p, 'Meer'); p.locator('#view').get_by_role('button', name=re.compile('Proefregel')).click(); t.zeg('<b>gewoon</b>' in p.locator('#view').inner_text(), 'openPage of el maakt van tekst code'); t.keur(p, 'proefpagina'); knop(p, 'terug', p.locator('#view')).click(); instelling(p, 'donker')
    t.gelijk(sorted(p.evaluate('[...new Set(__g)]')), ['choose', 'theme', 'thrown'], 'gebeurtenissen'); p.context.set_geolocation({'latitude': 52.3814, 'longitude': 4.6369}); t.wacht(p, "__g.includes('place')", 'gebeurtenis place komt niet')
    t.mag += [r'kapotte uitbreiding']; p.evaluate("PBApp.on('choose', () => { throw new Error('kapotte uitbreiding'); }); PBApp.addMore(2, () => { throw new Error('kapotte uitbreiding'); }); PBApp.addCard(2, () => { throw new Error('kapotte uitbreiding'); })"); tab(p, 'Kaart'); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p, None, 'een kapotte uitbreiding stopt de app'); tab(p, 'Meer'); t.zeg(p.locator('#view').inner_text().count('Privacy'), 'een kapotte uitbreiding maakt Meer leeg')


# ---------- fouten die nu al in de app zitten ----------
@proef
def bekend_kapotte_link(t):
    p = t.open(hash_='#bak=%E0%A4%A', geo=None, klaar=False); t.wacht(p, '!!window.PBApp', 'app start niet'); t.lees(p, Z['in_beeld'], 'kaart blijft leeg', 2500)

@proef
def bekend_kapotte_bewaarde_bakken(t):
    t.mag += [r'Failed to load resource']; p = t.open(klaar=False, opslag={'pb_x_eigen': '[null,{"lat":"x"},{"lat":52.38,"lon":4.63,"id":"eigen/1","type":"raar"}]', 'pb_v2': '{"saved":["node/1"],"where":{"node/1":"x"},"view":[1,2]}'}); t.wacht(p, 'PBLijst.index', 'kapotte eigen bakken stoppen de app', ms=2500); tab(p, 'Dichtbij'); t.lees(p, 'Bewaard')

@proef
def bekend_bak_zonder_plek(t):
    p = t.open(data={**LIJST, 'bins': [*BAKKEN, ['x', None, 'straat', 'node/66', 0, 0]]}); wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p, ms=2500)

@proef
def bekend_onbekende_soort(t):
    p = t.open(data={**LIJST, 'bins': [*BAKKEN, [52.3813, 4.6368, 'textiel', 'node/77', 0, 0]]}); wacht_plek(t, p); soort(p, 'alles'); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p) if not t.fouten else None

@proef
def bekend_trage_locatie_trekt_terug(t):
    p = t.open(eigen_geo=True); knop(p, 'dichtst', kaartje(p)).click(); t.wacht(p, '__geo.vragen > 0', 'vraagt niet'); tab(p, 'Meer'); p.evaluate('([a, b]) => __geo.geef(a, b)', THUIS); p.wait_for_timeout(250); t.gelijk(p.evaluate('PBApp.tab'), 'meer', 'scherm na trage locatie')

@proef
def bekend_wijzer_na_sluiten(t):
    p = t.open(eigen_geo=True, hash_='#bak=node/1'); wacht_bak(t, p); knop(p, 'start', kaartje(p)).click(); t.wacht(p, '__geo.vragen > 0', 'vraagt niet'); knop(p, 'sluit', kaartje(p)).click(); p.evaluate('([a, b]) => __geo.geef(a, b)', THUIS); p.wait_for_timeout(250); t.zeg(not gids(p).count(), 'wijzer gaat toch open')


def main():
    a = argparse.ArgumentParser(description='Proeven voor de Binloo'); a.add_argument('filter', nargs='*'); a.add_argument('--site', default=str(HIER.parent)); a.add_argument('--lijst', action='store_true'); a.add_argument('--stop', action='store_true', help='stop bij de eerste fout'); a.add_argument('--json', help='uitkomst ook als JSON in dit bestand'); o = a.parse_args()
    kies = [x for x in PROEVEN if not o.filter or any(f in x[0] for f in o.filter)]
    if o.lijst: print('\n'.join(x[0] for x in kies)); return 0
    if not kies: print('Geen proef met die naam'); return 1
    repo = Path(o.site).resolve(); uit = HIER / 'uitvoer'; shutil.rmtree(uit, ignore_errors=True); uit.mkdir(); t0 = time.time(); slecht = 0; staat = {}; oud = Proef.oud; Proef.bekend_scherm = BEKEND_SCHERM; bezig = ['', time.time()]
    def waak():      # een pagina die vastloopt, mag de hele reeks niet laten hangen
        while time.time() - bezig[1] < WACHT / 1000 * 15: time.sleep(1)
        print(f'FOUT     {bezig[0]} loopt vast; gestopt', flush=True); os._exit(2)
    threading.Thread(target=waak, daemon=True).start()
    with tempfile.TemporaryDirectory(prefix='pb-') as tmp:
        try: site = bouw(repo, tmp)
        except Exception as e: print('FOUT  bouwen:', e); return 1
        extra = set(re.findall(r"\bdata\(\s*['\"]([\w-]+)['\"]", ' '.join(f.read_text() for f in site.glob('js/x-*.js'))))
        server = Server(site)
        with sync_playwright() as pw:
            b = pw.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'])
            for naam, f, bekend in kies:
                t1 = time.time(); bezig[:] = [naam, t1]; t = Proef(b, server, naam); t.site, t.repo, t.info, t.extra_opslag = site, repo, '', extra; server.mist.clear()
                try: f(t)
                except Exception as e:
                    plek = next((r.lineno for r in reversed(traceback.extract_tb(e.__traceback__)) if r.filename.endswith('run.py')), 0); t.fouten.append(f'gestopt op run.py:{plek}: ' + ' '.join(str(e).split())[:330])
                for m in set(server.mist): t.log(f'bestand bestaat niet: {m} (Failed to load resource)')
                if t.fouten and not bekend: t.foto(uit)
                t.einde(); s = ('BEKEND' if t.fouten else 'OPGELOST') if bekend else 'FOUT' if t.fouten else 'OK'; slecht += s == 'FOUT'; staat[naam] = dict(staat=s, fouten=t.fouten)
                print(f'{s:<9}{naam} ({time.time() - t1:.1f} s) {bekend or t.info}', flush=True)
                if not bekend:
                    for x in t.fouten: print('         -', x)
                for x in t.let_op: print('         ', x)
                if s == 'FOUT' and o.stop: break
            b.close()
        server.stop()
    for r, u in BEKEND_SCHERM:
        if u in oud: print('BEKEND   scherm:', u)
        elif not o.filter: print('OPGELOST scherm:', u, '(haal de regel weg uit BEKEND_SCHERM)')
    if o.json: Path(o.json).write_text(json.dumps(staat, ensure_ascii=False, indent=1))
    print(f'\n{len(staat)} proeven, {slecht} fout, {time.time() - t0:.0f} s' + (f'. Foto\'s: {uit}' if slecht else '')); return 1 if slecht else 0
if __name__ == '__main__': sys.exit(main())
