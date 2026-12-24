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
    weg=r'^Weggegooid', stop=r'^Stop', mijn_plek=r'^Ga naar mijn plek', wis=r'^Zoeken wissen', gebruik_plek=r'^Gebruik mijn locatie', opnieuw=r'^Probeer opnieuw', instellingen=r'^Alle instellingen', donker=r'^Donker', licht=r'^Licht', auto=r'^Automatisch')
SOORT = dict(straat='Prullenbakken', glas='Glas', papier='Papier', plastic='Plastic en blik', container='Restafval', hond='Hondenpoep', alles='Alles')
# Teksten die je moet kunnen lezen (regex, hoofdletters maken niet uit).
Z = dict(geen_ja='Geen toestemming', niet_gevonden='niet te vinden', te_lang='te lang', geen_gps='kan je locatie niet bepalen', bezig='locatie zoeken', buiten='buiten Nederland', buiten_lijst='buiten Nederland', in_beeld=r'bak(ken)? in beeld|Geen bakken', laden='laden', laden_fout='laden lukt nu niet',
    zoek_niets='Niets gevonden|niet gevonden|Zoeken lukt nu niet', hier='Hier!', volg='Volg de pijl', zonder_kompas='Loop een stukje', eerste='eerste', geen_bewaard='Tik bij een bak op het hartje')

# Schermfouten die al in de app zaten. Ze tellen niet mee. Opgelost? Haal de regel weg.
BEKEND_SCHERM = [
]
IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
SCHERMEN = {'klein': dict(w=320, h=568), 'laag_donker': dict(w=390, h=660, donker=True), 'gewoon': dict(w=390, h=760), 'liggend': dict(w=760, h=360), 'iphone_rand': dict(w=390, h=844, rand=(47, 34), ua=IPHONE)}

PROEVEN = []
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
def instelling(p, naam):
    tab(p, 'Meer'); k = knop(p, naam, p.locator('#view'))
    if not k.count(): knop(p, 'instellingen', p.locator('#view')).click()
    k.click()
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
    for i in mf['icons']: t.zeg((s / i['src']).is_file(), f'icoon ontbreekt: {i["src"]}')


# ---------- elk scherm keuren, op elke maat ----------
def rondgang(t, scherm):
    p = t.open(**scherm); wacht_plek(t, p); t.keur(p, 'start')
    knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p); t.keur(p, 'kaartje')
    knop(p, 'fout', kaartje(p)).click(); t.keur(p, 'klopt niet'); knop(p, 'terug', kaartje(p)).click()
    # het langste kaartje: twee soorten, alleen voor bewoners, met een zoekplek
    p.evaluate("PBApp.choose({ lat: 52.3821, lon: 4.6375, types: ['glas', 'papier', 'plastic'], id: 'node/99999999999', restricted: true, dog: false })"); t.keur(p, 'lang kaartje')
    p.evaluate("PBApp.choose(PBApp.bins.find(b => b.id === 'node/1'))")
    knop(p, 'start', kaartje(p)).click(); gids(p).wait_for(); t.keur(p, 'wijzer')
    p.context.set_geolocation({'latitude': BAKKEN[0][0], 'longitude': BAKKEN[0][1], 'accuracy': 5}); t.wacht(p, "document.querySelector('#guide').innerText.includes('Hier')", 'aankomst niet gemeld'); t.keur(p, 'aangekomen')
    knop(p, 'weg', gids(p)).click(); p.wait_for_timeout(30); t.keur(p, 'na weggooien'); t.sluit_melding(p)
    tab(p, 'Dichtbij'); p.locator('#view').wait_for(); t.keur(p, 'dichtbij')
    tab(p, 'Afvalhulp'); p.locator('#view').get_by_role('button', name=re.compile('Wijnfles')).click(); t.keur(p, 'afvalhulp')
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
    instelling(p, 'licht'); t.zeg(not p.evaluate(donker), 'licht kiezen werkt niet'); knop(p, 'auto').click(); t.zeg(not p.evaluate('document.documentElement.dataset.theme'), 'automatisch kiezen werkt niet')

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
    q.fill('batterij'); v.get_by_role('button', name=re.compile('Batterij')).click(); t.zeg('prullenbak: kans op brand' in v.inner_text(), 'uitleg batterij ontbreekt'); t.zeg(not v.get_by_role('button', name=re.compile('^Zoek (prullen|glas|plastic)')).count(), 'batterij mag geen prullenbak aanraden')
    q.fill('WIJN'); v.get_by_role('button', name=re.compile('Wijnfles')).click(); v.get_by_role('button', name='Zoek glasbak').click(); wacht_bak(t, p, dichtst(THUIS, 'glas')[0][3], 'Afvalhulp zoekt verkeerde bak')


# ---------- zoeken op straat ----------
@proef
def zoeken_straat(t):
    p = t.open(); wacht_plek(t, p); zoekvak(p).fill('klever'); uitslag(p).first.wait_for(); r = uitslag(p).all_inner_texts()
    t.zeg(any('Kleverparkweg' in x for x in r), f'straat niet gevonden: {r}'); t.zeg(any('<img src=x' in x for x in r), 'vreemde tekst wordt niet als tekst getoond'); t.zeg(not any('Antwerpen' in x for x in r), 'plek buiten het gebied staat ertussen')
    uitslag(p).filter(has_text='Kleverparkweg').first.click(); s = (52.3950, 4.6300); wacht_bak(t, p, dichtst(s)[0][3], 'verkeerde bak bij straat'); t.zeg('Kleverparkweg' in kaartje(p).inner_text(), 'kaartje noemt de straat niet'); t.zeg(not uitslag(p).count(), 'lijst blijft open')
    knop(p, 'mijn_plek').click(); t.wacht(p, "PBApp.from === PBApp.me", 'Ga naar mijn plek vergeet de straat niet'); t.gelijk(zoekvak(p).input_value(), '', 'zoekvak na mijn plek')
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
    p = t.open(nauwkeurig=900); wacht_plek(t, p); t.gelijk(p.evaluate('PBApp.me.acc'), 900, 'nauwkeurigheid'); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p, 'node/1'); t.keur(p, 'onnauwkeurig'); knop(p, 'start', kaartje(p)).click(); gids(p).wait_for(); t.zeg('Hier!' not in gids(p).inner_text(), 'zegt Hier! bij een onnauwkeurige plek')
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
    p.evaluate('([a, b]) => __geo.geef(a, b)', punt(1)); t.lees(p, Z['hier']); t.zeg(p.evaluate('__t.tril') == 1, 'trilt niet precies een keer bij aankomst'); p.evaluate('([a, b]) => __geo.geef(a, b)', punt(0)); t.wacht(p, "!document.querySelector('#guide').innerText.includes('Hier!')", 'blijft Hier! zeggen als je wegloopt')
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
def schakelaar_toiletten(t):
    p = t.open(); wacht_plek(t, p); sch = lambda w='#kiesrij': p.locator(w + ' .schakel button'); sch().nth(1).click(); t.wacht(p, "document.body.classList.contains('wc-aan')", 'schakelt niet naar toiletten'); t.keur(p, 'toiletten')
    k = p.locator('#plek-kaart'); k.get_by_role('button', name='Dichtstbijzijnde toilet').click(); k.locator('.kaartje').wait_for(); t.zeg('Openbaar toilet' in k.inner_text() and '505 m' in k.inner_text(), 'kiest niet het dichtstbijzijnde openbare toilet (klanten telt niet mee)'); t.keur(p, 'gekozen toilet'); t.zeg('#plek=wc/node/901@' in p.url, 'link met plek')
    k.get_by_role('button', name='Sluiten').click(); zoekvak(p).fill('klever'); uitslag(p).filter(has_text='Kleverparkweg').first.click(); t.wacht(p, "/907/.test(location.hash) || /901/.test(location.hash)", 'zoeken op straat geeft geen toilet'); t.gelijk(gekozen(p), None, 'zoeken kiest een bak'); k.get_by_role('button', name='Sluiten').click()
    p.locator('#wc-soort button').click(); p.locator('#view .plek-keuze button', has_text='Rolstoel').click(); t.gelijk(p.locator('#wc-soort').inner_text().strip(), 'Rolstoel', 'filter'); p.locator('#wc-soort button').click(); t.keur(p, 'soort toilet'); p.locator('#view .plek-keuze button').first.click()
    tab(p, 'Dichtbij'); t.lees(p, 'Bibliotheek'); t.zeg('Café' not in p.locator('#view').inner_text(), 'toilet voor klanten in de lijst'); t.keur(p, 'dichtbij toiletten'); sch('#view').first.click(); t.lees(p, 'Bakken bij Kleverparkweg'); p.locator('#view .item').first.wait_for()
    sch('#view').nth(1).click(); tab(p, 'Kaart'); p.reload(); p.evaluate('PBApp.ready'); t.wacht(p, "document.body.classList.contains('wc-aan')", 'keuze blijft niet bewaard'); sch().first.click(); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p)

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
    t.wacht(p, "PBApp.chosen?.id.startsWith('mens/')", 'nieuwe bak wordt niet getoond'); t.gelijk(t.mens['spots'][0]['type'], 'glas', 'soort'); t.lees(p, 'Door jou toegevoegd'); t.keur(p, 'eigen nieuwe bak'); kaartje(p).get_by_role('button', name='Haal weg').click(); t.wacht(p, "!PBApp.bins.some(b => b.source === 'mens')", 'weghalen werkt niet')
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
    bij = (BAKKEN[0][0], BAKKEN[0][1]); p = t.open(geo=bij); wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p); k = kaartje(p); t.lees(p, 'Vol of kapot'); t.keur(p, 'vol of kapot')
    k.get_by_role('button', name='Vol', exact=True).click(); t.lees(p, 'Vol, gemeld vandaag'); t.keur(p, 'vol gemeld'); k.get_by_role('button', name='Weer goed').click(); t.lees(p, 'Vol of kapot')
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
    bij = (BAKKEN[0][0], BAKKEN[0][1]); p = t.open(geo=bij); wacht_plek(t, p); p.evaluate("['meld','meld'].forEach(k => dispatchEvent(new CustomEvent('binloo-mee', { detail: k })))"); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p); kaartje(p).get_by_role('button', name='Kapot', exact=True).click()
    t.lees(p, 'Buurtheld'); p.reload(); wacht_plek(t, p); t.gelijk(p.evaluate("JSON.parse(localStorage.getItem('pb_x_badges')).mee.meld"), 3, 'meldingen bewaard')


@proef
def opent_dichtbij(t):
    p = t.open(geo=None); p.evaluate("localStorage.setItem('pb_v2', JSON.stringify({ ...JSON.parse(localStorage.getItem('pb_v2') || '{}'), view: [52.38, 4.63, 12.3] }))"); p.reload(); p.evaluate('PBApp.ready'); t.wacht(p, 'PBApp.map.getZoom() >= 15', 'opent te ver uitgezoomd')
    p.evaluate("(() => { const o = JSON.parse(localStorage.getItem('pb_v2')); o.opent = 'laatst'; o.view = [52.38, 4.63, 12]; localStorage.setItem('pb_v2', JSON.stringify(o)); })()"); p.reload(); p.evaluate('PBApp.ready'); t.zeg(p.evaluate('PBApp.map.getZoom()') < 13, 'laatste plek wordt niet precies teruggezet')


@proef
def toilet_voor_klanten(t):
    p = t.open(); wacht_plek(t, p); p.evaluate("localStorage.setItem('pb_x_plekken', JSON.stringify({ soort: 'wc', wc: 'alles', aan: true }))"); p.reload(); p.evaluate('PBApp.ready'); t.wacht(p, "document.body.classList.contains('wc-aan')", 'geen toiletten'); t.gelijk(p.locator('#wc-soort').inner_text().strip(), 'Alle', 'oude keuze wordt voor iedereen')
    p.locator('#wc-soort button').click(); p.locator('#view .plek-keuze button', has_text='Ook voor klanten').click(); t.gelijk(p.locator('#wc-soort').inner_text().strip(), 'Klanten', 'keuze'); p.reload(); p.evaluate('PBApp.ready'); t.wacht(p, "document.querySelector('#wc-soort')?.innerText.trim() === 'Klanten'", 'keuze blijft niet bewaard'); t.keur(p, 'ook voor klanten')


@proef
def account(t):
    p = t.open(); wacht_plek(t, p); tab(p, 'Meer'); t.zeg(not p.locator('#view').get_by_role('button', name='Inloggen').count(), 'inlogknop zichtbaar terwijl Google uit staat')
    t.mens['google'] = True; t.mens['account'] = {'app': 'prullenbak-zoeker', 'versie': 1, 'weggegooid': [[1700000000000, 'glas']], 'bewaard': ['node/2'], 'waar': {}}
    p = t.open(); wacht_plek(t, p); p.evaluate("localStorage.setItem('pb_v2', JSON.stringify({ ...JSON.parse(localStorage.getItem('pb_v2') || '{}'), saved: ['node/1'], log: [1710000000000], where: {} }))"); p.reload(); wacht_plek(t, p)
    tab(p, 'Meer'); v = p.locator('#view'); v.get_by_role('button', name='Inloggen').click(); t.lees(p, 'Heb je nog geen account'); t.keur(p, 'inloggen'); v.get_by_role('button', name='Ga verder met Google').click(); t.lees(p, 'Je bent ingelogd')
    t.wacht(p, "PBApp.log.length === 2", 'telling niet samengevoegd'); t.zeg('code=' not in p.url, 'code blijft in het adres'); t.wacht(p, "!!localStorage.getItem('pb_x_basis')", 'niet bijgewerkt'); t.gelijk(sorted(t.mens['account']['bewaard']), ['node/1', 'node/2'], 'bewaard in account')
    t.mens['account']['bewaard'] = ['node/2']; p.reload(); t.wacht(p, "JSON.parse(localStorage.getItem('pb_v2')).saved.join() === 'node/2'", 'elders weggehaalde bak komt terug')
    tab(p, 'Meer'); v.get_by_role('button', name=re.compile('^Account')).click(); t.lees(p, 'Test Persoon'); t.lees(p, 'Alles is bijgewerkt'); t.keur(p, 'account'); v.get_by_role('button', name='Verwijder mijn account').click(); t.keur(p, 'account verwijderen'); v.get_by_role('button', name='Ja, verwijder mijn account').click(); t.lees(p, 'Je account is verwijderd'); t.gelijk(t.mens['account'], None, 'account weg'); t.zeg(p.evaluate("!localStorage.getItem('pb_x_sessie') && PBApp.log.length === 2"), 'uitgelogd, toestel houdt gegevens')
    t.mens['weiger'] = True; v.get_by_role('button', name='Inloggen').click(); v.get_by_role('button', name='Ga verder met Google').click(); t.lees(p, 'Inloggen is niet gelukt')


@proef
def nieuwe_instellingen(t):
    data = {'date': '2026-12-22T00:00:00Z', 'bins': [[THUIS[0] + .0001, THUIS[1], 'straat', 'bgt/7', 0, 0, 'b', 1, 2012], [THUIS[0] + .0009, THUIS[1], 'straat', 'node/8', 0, 0]], 'places': []}
    p = t.open(data=data); wacht_plek(t, p); t.zeg(p.evaluate("PBApp.nearest(PBApp.me, 'straat', 5).length") == 2 or p.evaluate("PBApp.bins.some(b => b.old)"), 'proefbak niet oud'); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p, 'bgt/7')
    tab(p, 'Meer'); v = p.locator('#view'); knop(p, 'instellingen', v).click(); t.keur(p, 'instellingen nieuw'); s = v.get_by_role('switch', name=re.compile('Oude bakken')); s.click(); t.gelijk(v.get_by_role('switch', name=re.compile('Oude bakken')).get_attribute('aria-checked'), 'false', 'schakelaar')
    v.get_by_role('group', name='Straatnamen').get_by_role('button', name='Groot').click(); v.get_by_role('group', name='Begin met').get_by_role('button', name='Toiletten').click(); tab(p, 'Kaart'); knop(p, 'sluit', kaartje(p)).click(); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p, 'node/8', 'oude bak wordt nog gekozen')
    p.goto(p.url.split('#')[0]); t.wacht(p, "document.body.classList.contains('wc-aan')", 'begint niet met toiletten'); tab(p, 'Meer'); t.keur(p, 'meer nieuw'); p.locator('#view').get_by_role('button', name=re.compile('Jouw resultaten')).click(); t.keur(p, 'resultaten')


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

@proef(bekend='trage locatie haalt je later terug naar de kaart')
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
