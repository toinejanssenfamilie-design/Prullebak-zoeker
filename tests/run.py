#!/usr/bin/env python3
"""Proeven voor Pinloo. Draai na elke samenvoeging:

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
import argparse, base64, json, math, re, struct, sys, tempfile, time, traceback, zlib
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
from hulp import *
from playwright.sync_api import sync_playwright

# Alle teksten waar de proeven op klikken of naar kijken. Verandert een knop? Pas het hier aan.
N = dict(
    dichtst=r'^(Toilet|Water) zoeken', start=r'^Volg de pijl', kaartroute=r'^Volg de kaart', volgende=r'^Volgende', delen=r'^Stuur naar iemand', fout=r'^Er klopt iets niet', info=r'^Meer info', bewaar=r'^Bewaren', bewaard=r'^Niet meer bewaren', sluit=r'^Sluiten', terug=r'^Terug',
    er=r'^Ik ben er', stop=r'^Stop', mijn_plek=r'^Ga naar mijn locatie', wis=r'^Zoeken wissen', gebruik_plek=r'^Gebruik mijn locatie', opnieuw=r'^Probeer opnieuw', instellingen=r'^Instellingen')
# Teksten die je moet kunnen lezen (regex, hoofdletters maken niet uit).
Z = dict(geen_ja='Geen toestemming', niet_gevonden='niet te vinden', te_lang='te lang', geen_gps='kan je locatie niet bepalen', bezig='locatie zoeken', buiten='Pinloo werkt in Nederland, België', buiten_lijst='Pinloo werkt in Nederland, België', in_beeld=r'in beeld|Geen toiletten', laden='laden', laden_fout='laden lukt nu niet',
    zoek_niets='Niets gevonden|niet gevonden|Zoeken lukt nu niet', hier='Je bent er', volg='Volg de pijl', zonder_kompas='Loop een stukje')

# Schermfouten die al in de app zaten. Ze tellen niet mee. Opgelost? Haal de regel weg.
BEKEND_SCHERM = [
]
IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
SCHERMEN = {'klein': dict(w=320, h=568), 'laag_donker': dict(w=390, h=660, donker=True), 'gewoon': dict(w=390, h=760), 'liggend': dict(w=760, h=360), 'laptop': dict(w=1200, h=760), 'iphone_rand': dict(w=390, h=844, rand=(47, 34), ua=IPHONE)}

PROEVEN = []
import os; FOTO = Path(os.environ['PB_FOTO']) if os.environ.get('PB_FOTO') else None   # map voor eigen foto's
def proef(f=None, *, bekend=None, naam=None):
    def zet(f): PROEVEN.append((naam or f.__name__, f, bekend)); return f
    return zet(f) if f else zet

def knop(p, naam, binnen=None): return (binnen or p).get_by_role('button', name=re.compile(N.get(naam, naam))).filter(visible=True).first
def kaartje(p): return p.locator('#card')
def gids(p): return p.locator('#guide').filter(visible=True)
def tab(p, naam):
    if naam == 'Toiletten': tab(p, 'Kaart'); p.evaluate("PBApp.go('toiletten')"); return   # de lijst hoort bij de kaart; de rij bij Meer heeft zijn eigen proef
    p.get_by_role('navigation', name='Menu').get_by_role('button', name=re.compile('^' + naam)).click()
def soort(p, naam): p.evaluate('t => { PBApp.zetSoort(t); PBApp.home(); }', naam)
THEMA = dict(donker='Donker', licht='Licht', auto='Automatisch')
def keuze(p, naam, waarde): p.locator('#view').get_by_label(naam, exact=True).select_option(label=waarde)
def schakelaar(p, naam): return p.locator('#view').get_by_role('switch', name=re.compile('^' + naam))
def instelling(p, naam):
    tab(p, 'Meer'); knop(p, 'instellingen', p.locator('#view')).click(); keuze(p, 'Thema', THEMA[naam])
def zoekvak(p): return p.get_by_role('searchbox', name=re.compile('Zoek een straat')).first
def uitslag(p): return p.locator('#results').get_by_role('button').filter(visible=True)
def gekozen(p): return p.evaluate('PBApp.chosen?.id ?? null')
def wacht_plek(t, p): t.wacht(p, 'PBApp.me', 'locatie komt niet binnen')
def wacht_bak(t, p, id=None, tekst='geen toilet gekozen', ms=None): return t.wacht(p, "id => id ? PBApp.chosen?.id === id : !!PBApp.chosen", f'{tekst} (verwacht {id}, is {gekozen(p)})' if id else tekst, id, ms)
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
    knop(p, 'info', kaartje(p)).click(); t.keur(p, 'meer info'); p.evaluate("document.querySelector('#view').scrollTop = 1e6"); t.keur(p, 'meer info onderaan'); knop(p, 'fout', p.locator('#view')).click(); t.keur(p, 'wat is er mis'); knop(p, 'terug', kaartje(p)).click(); knop(p, 'info', kaartje(p)).click(); p.locator('#view').get_by_role('button', name='Aanvullen').click(); t.keur(p, 'aanvullen'); tab(p, 'Kaart')
    # het langste kaartje: alles wat we kunnen weten, met een lange naam
    p.evaluate("PBApp.choose({ lat: 52.3821, lon: 4.6375, types: ['wc'], id: 'node/99999999999', restricted: true, source: 'bgt', ster: { g: 3.5, n: 12, mijn: 0 }, van: ['h'], i: { n: 'Openbaar toilet Kleverparkwegbrug bij de Bibliotheek', h: 'Mo-Fr 08:00-18:00; Sa 10:00-17:00; Su 12:00-17:00', c: '0.70', f: 'yes', x: 'v', w: 'limited', l: 1, v: 1, a: 'customers', o: 1, j: 2014, g: 1 } })"); t.keur(p, 'lang kaartje')
    p.evaluate("PBApp.choose(PBApp.bins.find(b => b.id === 'node/1'))")
    knop(p, 'start', kaartje(p)).click(); gids(p).wait_for(); t.keur(p, 'wijzer')
    p.context.set_geolocation({'latitude': PLEKKEN[0][0], 'longitude': PLEKKEN[0][1], 'accuracy': 5}); t.wacht(p, "document.querySelector('#guide').innerText.includes('Je bent er')", 'aankomst niet gemeld'); t.keur(p, 'aangekomen')
    knop(p, 'er', gids(p)).click(); p.wait_for_timeout(30); t.keur(p, 'na aankomst')
    tab(p, 'Toiletten'); p.locator('#view .item').first.wait_for(); t.keur(p, 'toiletten'); p.locator('#view').get_by_role('button', name=re.compile('^Filter')).first.click(); t.keur(p, 'filter')
    tab(p, 'Mijn plek'); t.keur(p, 'mijn plek leeg'); knop(p, '^Onthoud deze plek', p.locator('#view')).click(); t.keur(p, 'wat laat je achter'); p.locator('.tr-tegels button').first.click(); t.lees(p, 'Onthouden!'); t.keur(p, 'onthouden'); tab(p, 'Mijn plek'); t.keur(p, 'mijn plek')
    tab(p, 'Vrienden'); t.keur(p, 'vrienden leeg'); knop(p, '^Ik heb een code', p.locator('#view')).click(); t.keur(p, 'code')
    tab(p, 'Meer'); t.keur(p, 'meer'); p.evaluate("document.querySelector('#view').scrollTop = 1e6"); t.keur(p, 'meer onderaan')
    tab(p, 'Kaart'); knop(p, 'sluit', kaartje(p)).click(); t.keur(p, 'start met een plek'); zoekvak(p).fill('klever'); uitslag(p).first.wait_for(); t.keur(p, 'zoekresultaten')
    uitslag(p).first.click(); wacht_bak(t, p); t.keur(p, 'toilet bij straat')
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
def dichtbij_leeft(t):
    """De lijst telt mee als je loopt, zonder te springen, en is eerlijk als laden niet lukt."""
    p = t.open(); wacht_plek(t, p); tab(p, 'Toiletten'); v = p.locator('#view'); rij = v.locator('ul.lijst').first.locator('li'); rij.first.wait_for(); t.zeg(re.search('min, (noord|oost|zuid|west)', rij.first.inner_text()), 'richting ontbreekt in Toiletten')
    p.evaluate("document.querySelector('#view').scrollTop = 120"); oud = rij.first.inner_text(); p.context.set_geolocation({'latitude': THUIS[0] + .0004, 'longitude': THUIS[1], 'accuracy': 6})
    t.wacht(p, "x => document.querySelector('#view ul.lijst li').innerText !== x", 'afstand verandert niet als je loopt', oud); t.gelijk(p.evaluate("document.querySelector('#view').scrollTop"), 120, 'lijst springt als je loopt')
    m = [meters(x) for x in rij.all_inner_texts()]; t.zeg(m == sorted(m), f'lijst niet op afstand na lopen: {m}')
    t.mag += [r'Failed to load resource']; p = t.open(data=404); t.wacht(p, "PBApp.me", 'geen plek'); tab(p, 'Toiletten'); t.lees(p, 'Controleer je internet'); p.nep['data'] = LIJST; knop(p, 'opnieuw', p.locator('#view')).click(); p.locator('#view .item .m').first.wait_for()


# ---------- zoeken op straat ----------
@proef
def zoeken_straat(t):
    p = t.open(); wacht_plek(t, p); zoekvak(p).fill('klever'); uitslag(p).first.wait_for(); r = uitslag(p).all_inner_texts()
    t.zeg(any('Kleverparkweg' in x for x in r), f'straat niet gevonden: {r}'); t.zeg(any('<img src=x' in x for x in r), 'vreemde tekst wordt niet als tekst getoond'); t.zeg(not any('Parijs' in x for x in r), 'plek buiten het gebied staat ertussen')
    uitslag(p).filter(has_text='Kleverparkweg').first.click(); s = (52.3950, 4.6300); wacht_bak(t, p, dichtst(s)[0][3], 'verkeerde bak bij straat'); t.zeg('Kleverparkweg' in kaartje(p).inner_text(), 'kaartje noemt de straat niet'); t.zeg(not uitslag(p).count(), 'lijst blijft open')
    knop(p, 'mijn_plek').click(); t.wacht(p, "PBApp.from === PBApp.me", 'Ga naar mijn locatie vergeet de straat niet'); t.gelijk(zoekvak(p).input_value(), '', 'zoekvak na mijn plek')
    zoekvak(p).fill('kleverpark'); zoekvak(p).press('Enter'); t.wacht(p, "PBApp.from !== PBApp.me", 'Enter kiest geen straat')
    knop(p, 'wis').click(); t.gelijk(zoekvak(p).input_value(), '', 'wissen'); t.gelijk(gekozen(p), None, 'bak na wissen')
    zoekvak(p).fill('drinkwater'); zoekvak(p).press('Enter'); wacht_bak(t, p, dichtst(THUIS, 'water')[0][3], 'zoeken op drinkwater'); knop(p, 'sluit', kaartje(p)).click()
    zoekvak(p).fill('kl'); p.wait_for_timeout(450); t.zeg(not uitslag(p).count(), 'zoekt al bij 2 letters')
    p.nep['pdok'] = [{'type': 'weg', 'weergavenaam': 'Grote Markt, Hulst', 'centroide_ll': 'POINT(4.0537 51.2795)'}, {'type': 'weg', 'weergavenaam': 'Grote Markt, Haarlem', 'centroide_ll': 'POINT(4.6368 52.3813)'}]; zoekvak(p).fill('grote markt haarlem'); zoekvak(p).press('Enter'); t.wacht(p, "document.querySelector('#q').value === 'Grote Markt, Haarlem'", 'plaatsnaam gaat niet voor')

@proef
def zoeken_fouten(t):
    t.mag += [r'Failed to load resource.*pdok']
    p = t.open(pdok=500); wacht_plek(t, p)
    for i, (x, naam) in enumerate(((500, 'storing'), ('weg', 'geen internet'), ('{kapot', 'kapot antwoord'), ('{"iets":1}', 'ander antwoord'), ([], 'niets gevonden'), ([{'type': 'weg', 'weergavenaam': 'Zonder plek'}], 'straat zonder plek'))):
        p.nep['pdok'] = x; zoekvak(p).fill(f'straat {i}'); t.lees(p, Z['zoek_niets'], f'zoeken: geen uitleg bij {naam}'); zoekvak(p).fill(''); t.wacht(p, "!document.querySelector('#results')?.checkVisibility()", f'zoeken: melding blijft staan na {naam}')
    p.nep['pdok'] = [STRAAT]; zoekvak(p).fill('klever'); uitslag(p).first.wait_for(); t.gelijk(uitslag(p).count(), 2, 'zoeken na een storing')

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
    tab(p, 'Toiletten'); t.keur(p, 'dichtbij zonder plek'); knop(p, 'gebruik_plek').click(); t.lees(p, Z['geen_ja'])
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
    p = t.open(geo=(48.85, 2.35)); wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); t.lees(p, Z['buiten']); t.gelijk(gekozen(p), None, 'bak buiten het gebied'); tab(p, 'Toiletten'); t.lees(p, Z['buiten_lijst']); t.keur(p, 'dichtbij buiten gebied')

@proef
def lopen_en_aankomen(t):
    p = t.open(eigen_geo=True); knop(p, 'dichtst', kaartje(p)).click(); t.wacht(p, '__geo.vragen > 0', 'vraagt niet om locatie'); p.evaluate('([a, b]) => __geo.geef(a, b)', THUIS); wacht_bak(t, p); knop(p, 'start', kaartje(p)).click(); gids(p).wait_for(); g = gids(p)
    b = PLEKKEN[0]; punt = lambda f: (THUIS[0] + (b[0] - THUIS[0]) * f, THUIS[1] + (b[1] - THUIS[1]) * f); vorig = 1e9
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
    r = richting(THUIS, PLEKKEN[0]); stuur = "([n, x]) => dispatchEvent(Object.assign(new Event(n), x))"
    p = t.open(); wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p); knop(p, 'start', kaartje(p)).click(); gids(p).wait_for()
    for alpha in (270, 10, 350): p.evaluate(stuur, ['deviceorientationabsolute', {'absolute': True, 'alpha': alpha}]); wacht_pijl(t, p, (r - (360 - alpha)) % 360, f'Android-kompas {360 - alpha}')
    t.lees(p, Z['volg']); t.keur(p, 'wijzer met kompas')
    p.evaluate(stuur, ['deviceorientationabsolute', {'absolute': True, 'alpha': None}]); t.zeg('NaN' not in gids(p).inner_text(), 'kompas zonder waarde')
    for antwoord in ('granted', 'denied'):
        p = t.open(ua=IPHONE, init=f"delete window.ondeviceorientationabsolute; window.__kv = 0; DeviceOrientationEvent.requestPermission = async () => {{ window.__kv += navigator.userActivation.isActive ? 1 : 100; return '{antwoord}'; }};"); wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p)
        knop(p, 'start', kaartje(p)).click(); gids(p).wait_for(); t.gelijk(p.evaluate('__kv'), 1, 'iPhone: kompas vragen, direct na een tik')
        p.evaluate(stuur, ['deviceorientation', {'webkitCompassHeading': 90, 'alpha': 5}]); wacht_pijl(t, p, (r - 90) % 360 if antwoord == 'granted' else r, f'iPhone-kompas {antwoord}'); t.lees(p, Z['volg'] if antwoord == 'granted' else Z['zonder_kompas'])


@proef
def kijkrichting(t):
    """De blauwe bundel op de kaart: gaat aan met de plek-knop, volgt de draaisensor meteen en springt niet om als je je telefoon rechtop houdt."""
    p = t.open(ua=IPHONE, init="delete window.ondeviceorientationabsolute; window.__kv = 0; DeviceOrientationEvent.requestPermission = async () => { window.__kv++; return 'granted'; };"); wacht_plek(t, p); t.gelijk(p.evaluate('__kv'), 0, 'vraagt al zonder tik')
    p.locator('#locate').click(); t.wacht(p, '__kv === 1', 'kompas gaat niet aan'); p.wait_for_timeout(100)
    zet = "([kompas, a, b, g]) => { for (let i = 0; i < 3; i++) dispatchEvent(Object.assign(new Event('deviceorientation'), { webkitCompassHeading: kompas, webkitCompassAccuracy: 10, alpha: a, beta: b, gamma: g })); return PBApp.heading?.deg; }"
    def hoek(w, kompas, a, b, g, wat): d = p.evaluate(zet, [kompas, a, b, g]); t.zeg(d is not None and abs((d - w + 180) % 360 - 180) < 4, f'{wat}: {d}, verwacht {w}')
    hoek(90, 90, 200, 20, 0, 'plat'); hoek(180, 90, 110, 20, 0, 'draait meteen mee, ook als het kompas nog achterloopt')
    hoek(180, 0, 110, 85, 0, 'bijna rechtop'); hoek(180, 0, 110, 100, 0, 'voorbij rechtop'); hoek(270, 0, 20, 90, 0, 'rechtop gedraaid')
    t.wacht(p, "(() => { const c = document.querySelector('.kijkt'), m = /rotate\\((-?[\\d.]+)/.exec(c?.style.transform || ''); return c && !c.hidden && m && Math.abs((+m[1] - 270) % 360) < 5 })()", 'bundel staat verkeerd')
    p.reload(); wacht_plek(t, p); t.gelijk(p.evaluate('__kv'), 0, 'vraagt na herladen zonder tik'); knop(p, 'dichtst', kaartje(p)).click(); t.wacht(p, '__kv === 1', 'na een ja gaat het kompas niet vanzelf mee aan')

# ---------- bakken ontbreken of zijn kapot ----------
@proef
def bakken_ontbreken(t):
    t.mag += [r'Failed to load resource']
    for d, naam in ((404, 'overzicht ontbreekt'), ('{kapot', 'overzicht kapot'), ('{"iets":1}', 'ander antwoord'), ({'date': 'x', 'plekken': []}, 'leeg')):
        p = t.open(data=d); t.lees(p, Z['laden_fout'], naam); wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); p.wait_for_timeout(120); t.gelijk(gekozen(p), None, f'{naam}: bak zonder gegevens')
    p.nep['data'] = LIJST; knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p, 'node/1', 'probeert het later niet opnieuw')
    p = t.open(geo=None); p.nep['vak'] = 503; p.evaluate('PBApp.map.setView([52.44, 4.52], 15)'); p.wait_for_timeout(200); p.nep['vak'] = None; p.evaluate('PBApp.map.setView([52.441, 4.521], 15)'); t.wacht(p, 'PBLijst.bins.some(b => b.lat > 52.4 && b.lon < 4.56)', 'een mislukt vakje komt niet alsnog')
    p = t.open(data=404); t.keur(p, 'geen bakken')
    for x in ('Toiletten', 'Mijn plek', 'Vrienden', 'Meer'): tab(p, x); t.keur(p, 'geen bakken, ' + x)

@proef
def bakken_traag(t):
    p = t.open(data='vast', klaar=False); t.wacht(p, '!!window.PBApp', 'app start niet'); t.welkom(p); t.lees(p, Z['laden']); t.keur(p, 'bakken laden')
    for x in ('Toiletten', 'Meer', 'Kaart'): tab(p, x)
    wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); tab(p, 'Toiletten'); tab(p, 'Kaart'); t.vast[0].fulfill(json=knip(LIJST)[0]); wacht_bak(t, p, 'node/1', 'tik tijdens laden gaat verloren')

@proef
def kaart_zonder_beeld(t):
    t.mag += [r'Failed to load resource', r'(?i)tile|ajaxerror']
    p = t.open(tegels=False); wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p, 'node/1'); t.keur(p, 'zonder kaartbeeld')


# ---------- opslag ----------
@proef
def opslag_uit(t):
    p = t.open(init="for (const s of ['localStorage']) Object.defineProperty(window, s, { get() { throw new DOMException('uit', 'SecurityError'); } });"); wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p); knop(p, 'bewaar', kaartje(p)).click(); t.zeg(knop(p, 'bewaard', kaartje(p)).count(), 'bewaren werkt niet zonder opslag')
    for n in ('Toiletten', 'Mijn plek', 'Vrienden', 'Meer'): tab(p, n)
    instelling(p, 'donker'); t.gelijk(p.evaluate('document.documentElement.dataset.theme'), 'dark', 'thema zonder opslag')
    p = t.open(init="Storage.prototype.setItem = () => { throw new DOMException('vol', 'QuotaExceededError'); };"); wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p); knop(p, 'bewaar', kaartje(p)).click(); t.zeg(knop(p, 'bewaard', kaartje(p)).count(), 'bewaren werkt niet met volle opslag')


# ---------- gedeelde links ----------
@proef
def gedeelde_links(t):
    p = t.open(geo=None, hash_='#plek=node/11@52.3813,4.6368'); wacht_bak(t, p, 'node/11', 'gedeelde link opent de bak niet'); t.zeg('Watertap' in kaartje(p).inner_text(), 'kaartje bij gedeelde link'); t.zeg(p.evaluate('location.hash').startswith('#plek=node/11@'), 'adres blijft')
    p.evaluate("location.hash = '#plek=way/4@52.3813,4.6368'"); wacht_bak(t, p, 'way/4', 'andere link in hetzelfde venster')
    p = t.open(hash_='#plek=node/12@52.3813,4.6368'); wacht_plek(t, p); p.wait_for_timeout(150); t.gelijk(gekozen(p), 'node/12', 'locatie neemt de gedeelde bak weg')
    for h in ('#plek=node/404', '#plek=<img src=x onerror=alert(1)>', '#iets', '#plek=', '?bron=app'):
        p = t.open(hash_=h, geo=None); t.gelijk(gekozen(p), None, f'link {h}'); t.lees(p, Z['in_beeld'], f'kaart blijft leeg bij link {h}')


# ---------- eerste keer openen ----------
NIEUW = {'pb_x_welkom': '{}'}
@proef
def zonder_internet(t):
    s = Server(t.site); p = t.open(sw=True, server=s); t.wacht(p, 'navigator.serviceWorker.getRegistration().then(r => !!r?.active)', 'app wordt niet bewaard voor zonder internet (klopt FILES in sw.js?)')
    if t.fouten: return s.stop()
    t.wacht(p, "caches.keys().then(async k => { for (const n of k) if (await (await caches.open(n)).match('js/app.js')) return true; })", 'app wordt niet bewaard voor zonder internet')
    p.reload(); p.evaluate('PBApp.ready'); t.wacht(p, '!!navigator.serviceWorker.controller', 'bewaarde versie neemt het niet over'); t.wacht(p, 'PBApp.bins.length > 100', 'geen toiletten met bewaarde versie'); p.wait_for_timeout(400)
    s.stop(); t.mag += [r'Failed to load resource', r'net::ERR']; p.reload(); t.wacht(p, '!!window.PBApp', 'app start niet'); p.evaluate('PBApp.ready'); t.wacht(p, 'PBApp.bins.length > 100', 'geen toiletten zonder internet'); wacht_plek(t, p)
    knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p, 'node/1', 'zoeken zonder internet'); t.keur(p, 'zonder internet')
    for n in ('Toiletten', 'Mijn plek', 'Vrienden', 'Meer'): tab(p, n); t.keur(p, 'zonder internet, ' + n)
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
    een = {'date': '2026-12-22', 'plekken': [[52.3813, 4.6368, 'wc', 'node/1', {}]]}; p = t.open(geo=None, data=een)
    for _ in range(40):
        n, x, y = punten(p)
        if n > 60: break
        p.wait_for_timeout(100)
    if not t.zeg(n > 60, 'bak staat niet op de kaart'): return
    p.mouse.move(60, y + 60); p.mouse.down(); p.mouse.move(100, y + 60, steps=4); p.mouse.move(130, y + 60, steps=4); p.wait_for_timeout(120); p.mouse.up(); p.wait_for_timeout(500); n2, x2, y2 = punten(p); t.zeg(n2 > 60 and 35 < x2 - x < 130 and abs(y2 - y) < 25, f'kaart schuift niet mee met je vinger ({x2 - x:.0f} px)')
    p.touchscreen.tap(x2, y2); wacht_bak(t, p, 'node/1', 'tik op een bak opent het kaartje niet'); knop(p, 'sluit', kaartje(p)).click()
    soort(p, 'water'); p.wait_for_timeout(300); t.zeg(punten(p)[0] < 60, 'andere soort kiezen laat de oude bakken staan')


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
def tik_naast_en_tabs(t):
    p = t.open(); wacht_plek(t, p); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p); p.evaluate("PBApp.map.fire('click', {})"); t.wacht(p, '!PBApp.chosen', 'tik naast de bak sluit het kaartje niet')
    knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p); p.evaluate("PBApp.map.fire('click', {}); PBApp.map.fire('zoomstart', {})"); p.wait_for_timeout(400); t.zeg(gekozen(p), 'dubbel tikken om in te zoomen sluit het kaartje'); knop(p, 'sluit', kaartje(p)).click()
    rol = "document.querySelector('#view').scrollTop"; tab(p, 'Meer'); p.evaluate(rol + ' = 300'); y = p.evaluate(rol); t.zeg(y > 100, 'Meer is te kort voor deze proef')
    tab(p, 'Vrienden'); t.gelijk(p.evaluate(rol), 0, 'andere tab begint bovenaan'); tab(p, 'Meer'); t.gelijk(p.evaluate(rol), y, 'tab onthoudt de plek'); tab(p, 'Meer'); t.wacht(p, rol + ' === 0', 'nog een tik op dezelfde tab gaat naar boven')
    tab(p, 'Kaart'); zoekvak(p).fill('klever'); uitslag(p).first.wait_for(); tab(p, 'Meer'); tab(p, 'Kaart'); t.zeg(p.locator('#results').is_hidden() and p.locator('#kiesrij').is_visible(), 'zoekresultaten blijven openstaan')

@proef
def kaart_blijft_waar_je_kijkt(t):
    p = t.open(eigen_geo=True, init="Object.defineProperty(navigator, 'permissions', { value: { query: async () => ({ state: 'granted' }) } });", opslag={'pb_v3': '{"view":[52.36,4.6,16],"gps":true}'}); t.wacht(p, '__geo.vragen > 0', 'vraagt je plek niet'); p.mouse.move(200, 350); p.mouse.down(); p.mouse.move(230, 350, steps=3); p.mouse.up(); p.evaluate('([a, b]) => __geo.geef(a, b)', THUIS); wacht_plek(t, p); p.wait_for_timeout(300)
    t.zeg(abs(p.evaluate('PBApp.map.getCenter().lat') - 52.36) < .01, 'kaart springt weg terwijl je zelf al schoof')


@proef
def locatie_niet_uit_onszelf(t):
    """Een iPhone zonder vaste toestemming: bij het openen vragen we niets, pas na een tik."""
    p = t.open(eigen_geo=True, ua=IPHONE, init="Object.defineProperty(navigator, 'permissions', { value: { query: async () => ({ state: 'prompt' }) } });", opslag={'pb_v3': '{"view":[52.36,4.6,16],"gps":true}', 'pb_x_tel': '{"dag":"","plus":"","keer":2,"tip":false}'}); p.wait_for_timeout(900); t.gelijk(p.evaluate('__geo.vragen'), 0, 'vraagt je plek bij het openen')
    p.locator('#locate').click(); t.wacht(p, '__geo.vragen > 0', 'vraagt niet na een tik'); p.evaluate('([a, b]) => __geo.geef(a, b)', THUIS); t.lees(p, 'Vraagt je iPhone steeds om je locatie'); p.get_by_role('button', name='Zet dat uit').click(); t.lees(p, 'Zet Locatie op Sta toe'); t.keur(p, 'uitleg locatie')

@proef
def telt_bezoek(t):
    """Eén keer per dag, alleen een woord, en niet als je browser vraagt om je niet te volgen."""
    p = t.open(pad='?van=tiktok'); wacht_plek(t, p); p.wait_for_timeout(3200); t.gelijk(t.mens.get('tel'), ['tiktok'], 'bron'); t.zeg('van=' not in p.url, 'adres niet opgeruimd'); p.reload(); wacht_plek(t, p); p.wait_for_timeout(3200); t.gelijk(t.mens.get('tel'), ['tiktok'], 'telt dubbel')
    t.mens['tel'] = []; p = t.open(init="Object.defineProperty(navigator, 'globalPrivacyControl', { value: true });"); wacht_plek(t, p); p.wait_for_timeout(3200); t.gelijk(t.mens['tel'], [], 'telt toch')

@proef
def deel_met_qr(t):
    p = t.open(); wacht_plek(t, p); tab(p, 'Meer'); knop(p, '^Deel deze app', p.locator('#view')).click(); t.lees(p, 'Laat iemand deze code scannen'); t.wacht(p, "document.querySelector('.qr img').naturalWidth > 0", 'QR-code laadt niet'); t.keur(p, 'deel pinloo')


def account_open(t, p, knopnaam='^Inloggen of account maken'):
    tab(p, 'Meer'); t.wacht(p, "!!document.querySelector('.xa-rij .item')", 'geen rij voor je account'); knop(p, knopnaam, p.locator('#view')).click(); return p.locator('#view')
def account_verstuur(v, naam=None, ww=None, code=None):
    if naam is not None: v.get_by_label('Naam', exact=True).fill(naam)
    if code is not None: v.get_by_label('Herstelcode', exact=True).fill(code)
    if ww is not None: v.locator('input[autocomplete=new-password], input[autocomplete=current-password]').last.fill(ww)
    v.locator('form [type=submit]').click()
def account_maak(t, p, naam='sanne', ww='fiets paars 77'):
    v = account_open(t, p); v.get_by_role('button', name='Account maken').click(); account_verstuur(v, naam, ww); return v

def met_google(t, **k):
    t.mens['google'] = True; p = t.open(**k); wacht_plek(t, p); v = account_open(t, p, '^Inloggen'); v.get_by_role('button', name='Ga verder met Google').click(); t.lees(p, 'Je bent ingelogd'); wacht_plek(t, p); return p, v
def maak_foto(t, p, n): p.wait_for_timeout(350); p.screenshot(path=str(FOTO / f'{n}.png')) if FOTO else None
@proef
def terug_gedeeld(t):
    p = t.open(hash_='#samen=52.38300,4.63900,afspreken'); wacht_plek(t, p); v = p.locator('#view'); t.lees(p, 'Iemand stuurde je deze plek'); t.keur(p, 'gedeeld'); t.zeg('samen' not in p.url, 'plek blijft in het adres'); maak_foto(t, p, 't-gedeeld'); knop(p, '^Loop erheen', v).click(); p.locator('#guide').wait_for(); knop(p, 'stop', p.locator('#guide')).click()
    p.evaluate("location.hash = '#samen=52.38300,4.63900,constructor'"); t.lees(p, 'Deze link klopt niet')
@proef
def plus_kopen(t):
    t.mens['winkel'] = {'koop': True, 'test': False}; p = t.open(); wacht_plek(t, p); v = p.locator('#view'); naar = lambda: (tab(p, 'Meer'), knop(p, '^Pinloo Plus', v).click()); naar(); v.get_by_role('button', name='Log in om te kopen').wait_for(); t.mens['google'] = True; p.reload(); wacht_plek(t, p); account_open(t, p, '^Inloggen'); v.get_by_role('button', name='Ga verder met Google').click(); t.lees(p, 'Je bent ingelogd'); wacht_plek(t, p); naar(); k = v.get_by_role('button', name='Koop Plus'); k.click(); t.lees(p, 'Zet eerst het vinkje aan'); t.zeg(all(b['actie'] == 'stand' for b in t.mens['kassa']), 'koopt zonder akkoord'); t.keur(p, 'kopen'); maak_foto(t, p, 'p-kopen')
    v.locator('#pl-akkoord').check(); t.mens['kassalink'] = 'https://nep.nl/creem.io/'; k.click(); t.lees(p, 'Dat lukt nu niet'); t.mens['kassalink'] = 'https://checkout.creem.io/x'; terug = p.url.split('?')[0].split('#')[0] + '?betaald=1&checkout_id=ch_x&signature=abc'; p.route('https://checkout.creem.io/**', lambda r: r.fulfill(status=302, headers={'Location': terug})); t.mens['betaald'] = 'mislukt'; k.click(); t.lees(p, 'Er is niet betaald'); t.zeg('betaald' not in p.url and 'signature' not in p.url and not p.evaluate('PBPlus.heeft()'), 'Plus zonder betalen')
    t.mens['betaald'] = 'betaald'; v.locator('#pl-akkoord').check(); v.get_by_role('button', name='Koop Plus').click(); t.lees(p, 'Je betaling is gelukt'); t.wacht(p, 'PBPlus.heeft()', 'Plus niet aan na betalen'); t.keur(p, 'gekocht'); maak_foto(t, p, 'p-gekocht')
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
    p = t.open(w=320, h=640); wacht_plek(t, p); v = account_open(t, p); t.keur(p, 'inloggen'); v.get_by_role('button', name='Account maken').click(); t.keur(p, 'account maken')
    account_verstuur(v, 'Sanne de Vries', 'kort'); t.lees(p, 'Kies een naam van 3 tot 20'); t.lees(p, 'Gebruik minstens 10 tekens'); t.zeg('maak' not in t.mens.get('dienstvragen', []), 'foute invoer wordt verstuurd'); t.gelijk(p.evaluate("document.activeElement.autocomplete"), 'username', 'focus op de eerste fout'); t.keur(p, 'account maken, fouten')
    t.gelijk(v.locator('form input').first.evaluate("e => [e.autocomplete, e.autocapitalize, e.getAttribute('autocorrect'), e.spellcheck, parseFloat(getComputedStyle(e).fontSize) >= 16]"), ['username', 'none', 'off', False, True], 'naamveld')
    v.get_by_role('button', name='Toon wachtwoord').click(); t.gelijk(v.locator('[autocomplete=new-password]').get_attribute('type'), 'text', 'toon wachtwoord'); account_verstuur(v, ww='wachtwoord123', naam='Sanne'); t.lees(p, 'makkelijk te raden')
    vast = []; p.route('**/functions/v1/account', lambda r: vast.append(r)); account_verstuur(v, ww='fiets paars 77'); t.wacht(p, "document.querySelector('form [type=submit]').disabled", 'knop niet bezig'); t.lees(p, 'Account maken…'); v.locator('form').evaluate('f => { f.requestSubmit(); f.requestSubmit(); }'); p.wait_for_timeout(100); t.gelijk(len(vast), 1, 'aantal aanvragen'); vast[0].fallback(); p.wait_for_timeout(200); p.unroute('**/functions/v1/account')
    t.lees(p, 'Wij kunnen hem niet opzoeken'); code = p.locator('.xa-code').inner_text().replace('\n', ''); t.gelijk(code, t.mens['namen']['sanne']['code'], 'herstelcode'); t.keur(p, 'herstelcode'); p.evaluate('PBApp.render()'); tab(p, 'Kaart'); account_open(t, p, '^S?sanne|sanne'); t.zeg(p.locator('.xa-code').count(), 'code weg na een ander scherm')
    v.get_by_role('button', name='Kopieer').click(); t.gelijk(p.evaluate('__t.copy.at(-1)'), code, 'gekopieerd'); t.zeg(not p.evaluate("c => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]).match(new RegExp(c + '|fiets paars'))", code), 'geheim in de opslag'); v.get_by_role('button', name='Ik heb hem bewaard').click(); t.lees(p, 'Zojuist bijgewerkt'); t.zeg(not p.locator('.xa-code').count(), 'code blijft staan'); t.keur(p, 'account')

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
def iphone_laag(t):
    """iphone/laag.js met een nagemaakte iPhone: locatie, delen, trillen en scherm aan lopen via de app, de rest van de app merkt er niets van."""
    laag = (Path(__file__).parent.parent / 'iphone/laag.js').read_text(); t.zeg("LIVE = 'https://toinejanssenfamilie-design.github.io/Prullebak-zoeker/'" in laag, 'adres van de gegevens')
    nep = """(() => { const o = window.__app = { roep: [], cb: null, geo: true, share: null }, plek = () => ({ timestamp: Date.now(), coords: { latitude: %s, longitude: %s, accuracy: 6 } });
      const nee = c => Promise.reject(Object.assign(new Error('Location permission request was denied.'), { code: c }));
      window.Capacitor = { nativePromise: (p, m, x) => { o.roep.push(p + '.' + m); if (m === 'getCurrentPosition') return o.geo ? Promise.resolve(plek()) : nee('OS-PLUG-GLOC-0003'); if (m === 'share') { o.share = x; return Promise.resolve({}); } if (m === 'clearWatch') o.gestopt = x.id; return Promise.resolve({}); },
        nativeCallback: (p, m, x, cb) => { o.roep.push(p + '.' + m); o.cb = cb; setTimeout(() => cb(plek()), 50); return '77'; } }; })();""" % tuple(THUIS[:2])
    p = t.open(geo=None, init=nep + 'new MutationObserver((_, m) => { if (!document.documentElement) return; m.disconnect();' + laag.replace("'https://toinejanssenfamilie-design.github.io/Prullebak-zoeker/'", "location.origin + '/'") + '}).observe(document, { childList: true });')
    p.evaluate('PBApp.ready'); t.zeg(p.evaluate('PBIphone && navigator.standalone'), 'laag niet actief'); knop(p, 'dichtst', kaartje(p)).click(); t.wacht(p, 'PBApp.chosen && PBApp.me', 'geen toilet via de locatie van de app')
    knop(p, 'start', kaartje(p)).click(); t.wacht(p, "__app.roep.includes('KeepAwake.keepAwake') && __app.roep.includes('Geolocation.watchPosition')", 'scherm blijft niet aan of plek wordt niet gevolgd'); knop(p, 'stop', gids(p)).click(); t.wacht(p, "__app.roep.includes('KeepAwake.allowSleep')", 'scherm blijft voor altijd aan')
    p.evaluate("navigator.vibrate(200)"); t.zeg(p.evaluate("__app.roep.includes('Haptics.notification')"), 'trilt niet')
    p.evaluate("navigator.share({ text: 'x', url: 'capacitor://localhost/#plek=node/1' })"); t.gelijk(p.evaluate('__app.share.url'), p.evaluate("location.origin + '/#plek=node/1'"), 'gedeelde link')
    p.evaluate("(() => { const i = navigator.geolocation.watchPosition(() => {}); navigator.geolocation.clearWatch(i); })()"); t.wacht(p, "__app.gestopt === '77'", 'volgen stopt niet')
    tab(p, 'Meer'); knop(p, 'instellingen', p.locator('#view')).click(); tekst = p.locator('#view').inner_text(); t.zeg('snelknop' not in tekst.lower() and 'Controleer op updates' not in tekst and 'App herstellen' not in tekst, 'website-knoppen in de app'); t.keur(p, 'instellingen in de app')
    p.evaluate("__app.geo = false"); t.gelijk(p.evaluate("new Promise(k => navigator.geolocation.getCurrentPosition(() => k(0), e => k(e.code)))"), 1, 'geweigerde locatie')


# ---------- toiletten ----------
WC = "(id) => PBApp.bins.find(b => b.id === id)"
@proef
def dichtste_en_volgende(t):
    p = t.open(); wacht_plek(t, p); k = kaartje(p); knop(p, 'dichtst', k).click(); r = dichtst(THUIS, n=4); wacht_bak(t, p, r[0][3]); t.zeg('65 m' in k.inner_text() and '1 van' in k.inner_text(), 'afstand of teller'); t.zeg('Café Proef' not in k.inner_text(), 'klantentoilet is de dichtste')
    for x in r[1:]: knop(p, 'volgende', k).click(); wacht_bak(t, p, x[3], 'volgende')
    t.gelijk(k.locator('.kk-rij button').all_inner_texts(), ['Vorige', 'Meer info', 'Volgende'], 'knoppen'); knop(p, 'info', k).click(); knop(p, 'delen', p.locator('#view')).click(); t.wacht(p, "__t.share.length === 1 && /#plek=\\w+\\/\\d+@52/.test(__t.share[0].url)", 'delen')
    knop(p, 'terug', p.locator('#view')).click(); t.zeg(k.is_visible(), 'kaartje weg na meer info'); knop(p, 'sluit', k).click(); soort(p, 'water'); knop(p, 'dichtst', k).click(); wacht_bak(t, p, dichtst(THUIS, 'water')[0][3], 'water'); t.zeg('Watertap' in k.inner_text() and not k.locator('.ster-vak').count(), 'kaartje van een watertap')

@proef
def weetjes(t):
    t.mens['sterren'] = {'node/2': {'a': 4, 'b': 3}}; p = t.open(); wacht_plek(t, p); k = kaartje(p); kies = lambda i: p.evaluate("id => PBApp.choose(PBApp.bins.find(b => b.id === id))", i)
    kies('node/1'); x = k.inner_text(); t.zeg(all(w in x for w in ('Altijd open', 'Gratis', 'Rolstoel', 'Verschoontafel')), f'weetjes: {x}'); kies('node/2'); t.lees(p, '3,5 van 5 .2.'); x = k.inner_text(); t.zeg(all(w in x for w in ('Toilet Grote Markt', 'Kost € 0,70')), f'weetjes: {x}')
    for i, w in (('node/3', 'Alleen urinoirs'), ('way/4', 'Alleen voor dames'), ('node/91', 'Alleen voor klanten'), ('way/92', 'In een gebouw')): kies(i); t.zeg(w in k.inner_text(), f'{i}: {w}')

@proef
def kaartroute(t):
    """Volg de kaart: route over de straten, de kaart loopt mee, en je wisselt zo naar de pijl. Zonder toestemming een rechte lijn."""
    a, z = THUIS, PLEKKEN[1]; pts = [[a[1], a[0]], [a[1], (a[0] + z[0]) / 2], [z[1], (a[0] + z[0]) / 2], [z[1], z[0]]]; n = []
    antw = {'code': 'Ok', 'routes': [{'geometry': {'coordinates': pts}, 'duration': 200, 'legs': [{'steps': [{'name': 'Zijlstraat', 'maneuver': {'type': 'turn', 'location': pts[1]}}]}]}]}
    p = t.open(); wacht_plek(t, p); p.route('**/functions/v1/route', lambda r: r.fulfill(status=204, headers={'access-control-allow-origin': '*', 'access-control-allow-headers': '*'}) if r.request.method == 'OPTIONS' else (n.append(json.loads(r.request.post_data)), r.fulfill(status=200, content_type='application/json', headers={'access-control-allow-origin': '*'}, body=json.dumps(antw)))); k = kaartje(p)
    p.evaluate("PBApp.choose(PBApp.bins.find(b => b.id === 'node/2'))"); knop(p, 'kaartroute', k).click(); knop(p, '^Nee, liever niet', p.locator('dialog')).click(); g = gids(p); g.wait_for(); t.lees(p, 'Volg de lijn op de kaart'); t.zeg(not n, 'route gevraagd zonder toestemming'); t.keur(p, 'rechte lijn'); knop(p, 'stop', g).click(); t.zeg(k.is_visible(), 'kaartje weg')
    knop(p, 'kaartroute', k).click(); knop(p, '^Ja, maak', p.locator('dialog')).click(); t.lees(p, 'Dan linksaf: Zijlstraat'); t.zeg(n and abs(n[0]['van'][0] - a[0]) < .001 and abs(n[0]['naar'][1] - z[1]) < .001, f'verkeerde aanvraag: {n}'); t.keur(p, 'kaartroute'); m = p.evaluate('PBApp.map.getCenter().lat')
    p.context.set_geolocation({'latitude': a[0] * .6 + z[0] * .4, 'longitude': a[1], 'accuracy': 5}); t.lees(p, 'Nu linksaf'); t.wacht(p, 'm => PBApp.map.getCenter().lat !== m', 'kaart loopt niet mee', m)
    knop(p, 'start', g).click(); t.zeg(p.locator('#guide .pijl').bounding_box()['width'] > 150, 'geen grote pijl'); knop(p, 'kaartroute', g).click(); p.context.set_geolocation({'latitude': z[0], 'longitude': z[1], 'accuracy': 5}); t.lees(p, 'Je bent er'); t.keur(p, 'aangekomen op de kaart'); knop(p, 'er', g).click(); t.zeg(not p.evaluate("document.body.classList.contains('gids-kaart')") and p.get_by_role('navigation', name='Menu').is_visible(), 'kaartstand blijft hangen')

@proef
def filmpje(t):
    """Het filmpje opent vanaf het eerste scherm en bij Meer, en stopt als je het sluit."""
    p = t.open(); wacht_plek(t, p); tab(p, 'Meer'); knop(p, '^Bekijk het filmpje', p.locator('#view')).click(); f = p.locator('#film'); f.wait_for(); t.zeg(f.locator('video').get_attribute('src') == 'img/uitleg.mp4', 'verkeerd bestand'); f.get_by_role('button', name='Sluiten').click(); t.wacht(p, "!document.querySelector('#film')", 'filmpje blijft open')

@proef
def meer_info(t):
    """Alles over een toilet: adres als naam, de week, en wat we niet weten staat er eerlijk bij."""
    p = t.open(); wacht_plek(t, p); k = kaartje(p); v = p.locator('#view'); t.gelijk(p.locator('#lijst-knop').count(), 0, 'geen lijstknop op de kaart'); tab(p, 'Meer'); knop(p, '^Lijst met toiletten', v).click(); v.locator('.item .bol').first.wait_for(); t.gelijk(p.locator('#tabs button').all_inner_texts(), ['Kaart', 'Mijn plek', 'Vrienden', 'Meer'], 'knoppen onderin'); t.gelijk(p.locator('#tabs [aria-current]').inner_text(), 'Kaart', 'lijst hoort bij de kaart'); knop(p, 'terug', v).click(); t.gelijk(p.evaluate('PBApp.tab'), 'kaart', 'terug uit de lijst')
    kies = lambda x: p.evaluate("x => PBApp.choose({ lat: 52.3821, lon: 4.6375, types: ['wc'], id: 'node/99999999999', source: 'osm', ...x })", x)
    kies({'i': {'p': 'Grote Markt 20, Haarlem', 'q': 1, 'h': 'Mo-Fr 08:00-18:00; Sa 10:00-17:00', 'e': -1, 'b': 'Gemeente Haarlem', 't': 'https://www.voorbeeld.nl/wc', 'd': '<b>Achter de kerk</b>', 'm': '2025-06-01'}}); t.zeg(k.locator('h2').inner_text() == 'Grote Markt', 'straat is geen naam'); knop(p, 'info', k).click()
    for w in ('Bij Grote Markt 20, Haarlem', 'maandag', '08:00 tot 18:00', 'zondag', 'Nog niet bekend', 'Gemeente Haarlem', 'voorbeeld.nl', '-1', 'juni 2025', 'Bron: OpenStreetMap', '<b>Achter de kerk</b>'): t.lees(p, w)
    t.gelijk(v.locator('.info-week li').count(), 7, 'dagen'); t.gelijk(v.locator('.info-week .nu').count(), 1, 'vandaag'); t.keur(p, 'veel info'); knop(p, 'start', v).click(); gids(p).wait_for()
    p = t.open(); wacht_plek(t, p); p.evaluate("PBApp.choose({ lat: 52.3821, lon: 4.6375, types: ['wc'], id: 'node/99999999999', source: 'osm', i: { t: 'javascript:alert(1)' } })"); t.zeg(not re.search(r'^0$', kaartje(p).inner_text(), re.M), 'losse 0 op het kaartje'); knop(p, 'info', kaartje(p)).click(); t.gelijk(p.locator('#view a[href^=javascript]').count(), 0, 'gevaarlijke link')

@proef
def filters(t):
    """Elk filter laat precies zien wat het zegt, blijft bewaard en is met een tik weg."""
    t.mens['sterren'] = {'node/1': {'a': 5}, 'node/2': {'a': 2}}; p = t.open(); wacht_plek(t, p); t.wacht(p, "PBApp.bins.some(b => b.ster)", 'geen sterren'); v = p.locator('#view'); ids = lambda: p.evaluate("PBApp.nearest(PBApp.me, 'wc', 6, true).map(x => x.b.id)")
    t.gelijk(ids()[:4], ['node/91', 'node/1', 'node/2', 'node/3'], 'alles'); c = p.locator('#chips button')
    c.filter(has_text='Gratis').click(); t.zeg(all(x in ('node/1', 'node/3') for x in ids()), f'gratis {ids()}'); c.filter(has_text='Gratis').click(); c.filter(has_text='Schoon').click(); t.gelijk(ids(), ['node/1'], 'schoon'); c.filter(has_text='Schoon').click(); c.filter(has_text='Nu open').click(); t.gelijk(ids(), ['node/1', 'node/2'], 'nu open')
    p.reload(); wacht_plek(t, p); t.gelijk(p.locator('#chips [aria-pressed=true]').count(), 2, 'filter blijft niet bewaard'); c.first.click(); v.get_by_role('button', name='Dames').click(); schakelaar(p, 'Nu open').click(); t.keur(p, 'filter aan'); i = ids(); t.zeg('node/3' not in i and 'way/4' in p.evaluate("PBApp.nearest(PBApp.me, 'wc', 20, true).map(x => x.b.id)"), 'dames'); v.get_by_role('button', name='Heren').click(); t.zeg('way/4' not in p.evaluate("PBApp.nearest(PBApp.me, 'wc', 20, true).map(x => x.b.id)"), 'heren')
    t.zeg(not p.evaluate('PBApp.bins.some(b => b.id === "node/93" || b.id === "node/94")'), 'een gegokt toilet staat op de kaart'); schakelaar(p, 'Toiletten voor klanten').click(); t.zeg('node/91' not in ids() and 'node/94' not in ids(), 'klanten blijven staan'); schakelaar(p, 'Met verschoontafel').click(); schakelaar(p, 'Schoon').click(); schakelaar(p, 'Geschikt voor een rolstoel').click(); knop(p, '^Laat zien', v).click(); t.gelijk(ids(), ['node/1'], 'alles tegelijk')
    p.evaluate("PBApp.map.setView([53.2, 5.0], 16)"); t.lees(p, 'pas je filter aan'); t.mens['sterren'] = {}; tab(p, 'Toiletten'); p.evaluate("(() => { const f = JSON.parse(localStorage.getItem('pb_v3')); f.f.voor = 'v'; localStorage.setItem('pb_v3', JSON.stringify(f)); })()"); p.reload(); wacht_plek(t, p); tab(p, 'Toiletten'); t.lees(p, 'Niets gevonden met dit filter'); t.keur(p, 'niets gevonden'); knop(p, '^Filter weghalen', v).click(); v.locator('.item').first.wait_for(); t.gelijk(p.locator('#chips [aria-pressed=true]').count(), 0, 'filter weg')

@proef
def sterren_geven(t):
    p = t.open(); wacht_plek(t, p); k = kaartje(p); kies = "PBApp.choose(PBApp.bins.find(b => b.id === 'node/2'))"; p.evaluate(kies); t.lees(p, 'Hoe schoon is dit toilet?')
    # Van ver geven kan, en na elke tik zie je precies het aantal dat je koos. Ook als er intussen een ander stuk kaart is geladen dat de oude sterren nog kent.
    k.get_by_role('button', name='5 sterren').click(); t.lees(p, '5,0 van 5'); p.evaluate("PBMens.load(['1040_70'])"); p.wait_for_timeout(300)
    for n in (3, 1, 4, 2): k.get_by_role('button', name='1 ster' if n == 1 else f'{n} sterren', exact=True).click(); t.wacht(p, f"document.querySelectorAll('#card .ster-rij .mijn').length === {n}", f'{n} sterren niet te zien'); t.lees(p, f'{n},0 van 5')
    v = next(a for n, a in t.mens['vragen'] if n == 'binloo_ster'); t.gelijk((v['p_user_lat'], v['p_user_lon'], v['p_accuracy']), (None, None, None), 'plek meegestuurd bij sterren'); t.mens['sterren'] = {}
    p = t.open(geo=PLEKKEN[1][:2]); wacht_plek(t, p); k = kaartje(p); knop(p, 'dichtst', k).click(); wacht_bak(t, p, 'node/2'); t.lees(p, 'Hoe schoon is dit toilet?'); k.get_by_role('button', name='4 sterren').click(); t.lees(p, 'Jouw sterren'); t.lees(p, '4,0 van 5'); t.gelijk(k.locator('.ster-rij .mijn').count(), 4, 'sterren'); t.keur(p, 'sterren gegeven'); a = next(a for n, a in t.mens['vragen'] if n == 'binloo_ster'); t.gelijk(sorted(a), ['p_accuracy', 'p_device', 'p_lat', 'p_lon', 'p_ster', 'p_target', 'p_user_lat', 'p_user_lon'], 'wat we sturen')
    k.get_by_role('button', name='4 sterren').click(); t.lees(p, 'Je sterren zijn weg'); t.gelijk(t.mens['sterren']['node/2'], {}, 'sterren blijven'); t.mens['fout'] = 'TE_VAAK'; t.mag += ['status of 400']; k.get_by_role('button', name='1 ster', exact=True).click(); t.lees(p, 'al vaak gedaan')

@proef
def baas(t):
    """Het CEO-paneel: alleen voor de eigenaar. Verbergen geldt voor iedereen en kan terug, sterren wissen vraagt een tweede tik."""
    p, v = met_google(t); tab(p, 'Meer'); p.wait_for_timeout(300); t.gelijk(v.get_by_text('CEO-paneel').count(), 0, 'paneel voor gewone gebruiker')
    p.evaluate("localStorage.setItem('pb_x_baas', JSON.stringify({ id: PBSessie.user.id }))"); p.reload(); wacht_plek(t, p); t.wacht(p, "JSON.parse(localStorage.getItem('pb_x_baas')).id === ''", 'nagemaakte baas blijft')
    t.mens['baas'] = True; t.mens['sterren'] = {'node/2': {'x': 1}}; p.reload(); wacht_plek(t, p); tab(p, 'Meer'); knop(p, '^CEO-paneel', v).click(); t.lees(p, 'keer verkocht'); t.lees(p, '4 vandaag, 21 in 30 dagen'); t.lees(p, '3 keer Plus bekeken'); t.lees(p, 'Laatste sterren'); t.keur(p, 'paneel')
    v.locator('.ba .item').filter(has_text='van 5').first.click(); wacht_bak(t, p, 'node/2'); knop(p, 'Meer info').click(); t.lees(p, 'Alleen voor jou als baas'); t.keur(p, 'knoppen'); knop(p, 'Wis alle sterren', v).click(); t.lees(p, 'Zeker weten?'); t.zeg(t.mens['sterren'], 'te snel gewist'); knop(p, 'Zeker weten', v).click(); t.lees(p, 'De sterren zijn weg'); t.gelijk(t.mens['sterren'], {}, 'sterren')
    knop(p, 'Verberg voor iedereen', v).click(); t.lees(p, 'Terugzetten kan altijd'); t.zeg('node/2' in t.mens['dicht'], 'niet verborgen'); q = t.open(); wacht_plek(t, q); t.wacht(q, "PBApp.bins.find(b => b.id === 'node/2')?.gone === true", 'nog te zien voor een ander'); t.gelijk(q.get_by_text('CEO-paneel').count(), 0, 'paneel bij een ander')
    knop(p, 'Zet terug op de kaart', v).click(); t.lees(p, 'weer op de kaart'); t.gelijk(t.mens['dicht'], {}, 'niet terug')

@proef
def meteen_zichtbaar(t):
    """Sterren zie je binnen een halve seconde, ook als het internet traag is. Mislukt het, dan gaan ze weer weg en zie je waarom."""
    t.mens['traag'] = 3; p = t.open(); wacht_plek(t, p); k = kaartje(p); p.evaluate("PBApp.choose(PBApp.bins.find(b => b.id === 'node/2'))")
    ms = p.evaluate("new Promise(ok => { const t = performance.now(), kijk = () => document.querySelectorAll('#card .ster-rij .mijn').length === 3 ? ok(performance.now() - t) : requestAnimationFrame(kijk); document.querySelectorAll('#card .ster-rij button')[2].click(); kijk(); })")
    t.zeg(ms < 500, f'sterren pas na {ms:.0f} ms te zien'); t.lees(p, 'Anderen zien je sterren'); t.gelijk(list(t.mens['sterren']['node/2'].values()), [3], 'niet bewaard'); t.lees(p, '3,0 van 5')
    t.mens['traag'] = 0; t.mens['fout'] = 'TE_VAAK'; t.mag += ['status of 400']; k.get_by_role('button', name='5 sterren').click(); t.lees(p, 'al vaak gedaan'); t.wacht(p, "document.querySelectorAll('#card .ster-rij .mijn').length === 3", 'oude sterren komen niet terug')

@proef
def baas_regels(t):
    """De baas zet dingen aan en uit voor iedereen, plaatst een bericht en vult aan zonder er te staan."""
    t.mens['baas'] = True; p, v = met_google(t); t.wacht(p, 'PBBaas.ben()', 'baas'); tab(p, 'Meer'); knop(p, '^CEO-paneel', v).click(); knop(p, '^Regels voor iedereen', v).click(); t.keur(p, 'regels')
    v.get_by_role('switch', name='Sterren geven').click(); t.lees(p, 'Dit geldt nu voor iedereen'); t.gelijk(t.mens['instel'], {'sterren': False}, 'regel'); v.get_by_role('switch', name='Toiletten toevoegen').click(); t.wacht(p, "PBInstel.aan('toevoegen', true) === false", 'toevoegen'); v.locator('textarea').fill('Fijne <b>jaarwisseling</b>!'); knop(p, 'Zet bericht', v).click(); t.lees(p, 'staat op de kaart')
    q = t.open(); wacht_plek(t, q); t.lees(q, 'Fijne <b>jaarwisseling</b>!'); t.zeg(not q.locator('#toilet-erbij').is_visible(), 'toevoegen nog te zien'); q.evaluate("PBApp.choose(PBApp.bins.find(b => b.id === 'node/2'))"); t.zeg(not q.locator('.ster-vak').first.is_visible(), 'sterren nog te zien'); knop(q, 'sluit', kaartje(q)).click(); t.keur(q, 'bericht'); q.get_by_label('Sluit bericht').click(); t.zeg(not q.locator('#baas-bericht').is_visible(), 'bericht blijft'); q.reload(); wacht_plek(t, q); t.zeg(not q.locator('#baas-bericht').is_visible(), 'bericht komt terug')
    tab(p, 'Kaart'); p.evaluate("PBApp.choose(PBApp.bins.find(b => b.id === 'node/2'))"); knop(p, 'Meer info').click(); knop(p, 'Pas aan', v).click(); v.get_by_role('button', name='Gratis').click(); knop(p, '^Bewaar', v).click(); t.lees(p, 'Zo weten anderen het ook'); t.wacht(p, "PBApp.prijs(PBApp.chosen.i) === 'Gratis'", 'baas verbetert de prijs niet')
    p.evaluate('PBApp.home(); PBApp.addBin("wc")'); knop(p, 'midden van de kaart', v).click(); wacht_bak(t, p, 'mens/900', 'neergezet toilet')

@proef
def aanvullen(t):
    p = t.open(geo=PLEKKEN[7][:2]); wacht_plek(t, p); k = kaartje(p); p.evaluate("PBApp.choose(PBApp.bins.find(b => b.id === 'way/92'))"); v = p.locator('#view'); knop(p, 'info', k).click(); v.get_by_role('button', name='Aanvullen').click(); knop(p, '^Bewaar', v).click(); t.lees(p, 'minstens één ding'); v.get_by_role('group', name='Voor wie?').get_by_role('button', name='Dames').click(); v.get_by_role('button', name='Betaald').click(); v.get_by_label('Prijs in euro').fill('12'); knop(p, '^Bewaar', v).click(); t.lees(p, 'hoogstens 10,00'); v.get_by_label('Prijs in euro').fill('0,50'); v.get_by_role('button', name='Van tot').click(); v.get_by_label('Open tot').fill('22:00'); t.keur(p, 'aanvullen gevuld'); knop(p, '^Bewaar', v).click()
    t.lees(p, 'Zo weten anderen het ook'); t.gelijk(list(t.mens['infos']['way/92'].values())[0], {'voor': 'v', 'prijs': 50, 'open': '08:00-22:00'}, 'verstuurd'); knop(p, 'info', k).click(); t.lees(p, 'Kost € 0,50 .van een bezoeker.'); t.lees(p, '08:00 tot 22:00'); t.lees(p, 'Van een bezoeker'); t.lees(p, 'Alleen voor dames .van een bezoeker.')
    t.mens['infos'] = {'node/1': {'x': {'voor': 'm', 'prijs': 300, 'open': '09:00-10:00'}}}; p = t.open(); wacht_plek(t, p); p.evaluate("PBApp.choose(PBApp.bins.find(b => b.id === 'node/1'))"); t.lees(p, 'Alleen voor heren'); t.zeg('Gratis' in kaartje(p).inner_text() and 'Altijd open' in kaartje(p).inner_text(), 'een bezoeker overschrijft wat we zeker weten')

@proef
def toevoegen_en_bevestigen(t):
    plek = (52.4310, 4.5310); p = t.open(geo=plek, data={**LIJST, 'plekken': PLEKKEN[:10]}); wacht_plek(t, p); p.locator('#toilet-erbij').click(); v = p.locator('#view'); t.lees(p, 'precies genoeg'); t.keur(p, 'toevoegen'); knop(p, '^Voeg toe', v).click(); t.lees(p, 'Iedereen kan het nu zien'); t.wacht(p, "/^mens/.test(PBApp.chosen?.id)", 'nieuw toilet niet gekozen'); t.lees(p, 'Door jou toegevoegd'); t.gelijk(t.mens['spots'][0]['type'], 'wc', 'soort'); p.evaluate('PBApp.home()'); p.locator('#toilet-erbij').click(); knop(p, '^Voeg toe', v).click(); t.lees(p, 'Deze staat er al'); knop(p, '^Verwijder', kaartje(p)).click(); t.lees(p, 'Weggehaald'); t.gelijk(t.mens['spots'], [], 'weghalen')
    t.mens['spots'] = [{'id': 5, 'type': 'wc', 'lat': plek[0], 'lon': plek[1], 'ok': False, 'd': 'ander'}]; p = t.open(geo=plek, data={**LIJST, 'plekken': PLEKKEN[:10]}); wacht_plek(t, p); t.wacht(p, "PBApp.bins.some(b => b.mens)", 'plek van een ander'); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p, 'mens/5'); t.lees(p, 'Klopt deze plek'); kaartje(p).get_by_role('button', name='Ja', exact=True).click(); t.lees(p, 'voor iedereen bevestigd'); t.zeg(t.mens['spots'][0]['ok'], 'niet bevestigd')

@proef
def er_nog_en_kapot(t):
    p = t.open(geo=PLEKKEN[0][:2]); wacht_plek(t, p); k = kaartje(p); knop(p, 'dichtst', k).click(); wacht_bak(t, p, 'node/1'); t.lees(p, 'Is het er nog'); t.keur(p, 'is het er nog'); knop(p, 'info', k).click(); knop(p, 'fout', p.locator('#view')).click(); t.keur(p, 'melden'); k.get_by_role('button', name='Kapot of dicht').click(); t.lees(p, 'gemeld vandaag'); k.get_by_role('button', name='Weer goed').click(); t.wacht(p, "!PBApp.chosen.meld", 'melding blijft')
    k.get_by_role('button', name='Weg', exact=True).click(); t.lees(p, 'Bedankt voor het doorgeven'); t.wacht(p, "PBApp.bins.find(b => b.id === 'node/1').gone", 'toilet blijft staan'); t.mens['meld'] = {'node/2': {'x': 'kapot', 'y': 'kapot'}}; t.mens['votes'] = {}; p = t.open(geo=PLEKKEN[1][:2]); wacht_plek(t, p); t.wacht(p, "PBApp.bins.some(b => b.meld)", 'geen melding'); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p); t.zeg(gekozen(p) != 'node/2', 'kapot toilet is de dichtste'); t.lees(p, 'kapot of dicht. Dit is de volgende')

@proef
def lijst_en_bewaren(t):
    p = t.open(); wacht_plek(t, p); k = kaartje(p); knop(p, 'dichtst', k).click(); wacht_bak(t, p); knop(p, 'bewaar', k).click(); t.zeg(knop(p, 'bewaard', k).count(), 'bewaren'); tab(p, 'Toiletten'); v = p.locator('#view'); t.lees(p, 'Bewaard'); m = [meters(x) for x in v.locator('ul.lijst').nth(1).locator('.mt').all_inner_texts()]; t.zeg(len(m) == 15 and m == sorted(m), f'volgorde {m}'); x = v.inner_text(); t.zeg('voor klanten' in x and 'niet nagekeken' not in x and 'dames' in x and 'kost € 0,70' in x, 'regels zeggen te weinig'); t.keur(p, 'lijst')
    p.reload(); wacht_plek(t, p); tab(p, 'Toiletten'); t.lees(p, 'Bewaard'); v.locator('.item').first.click(); wacht_bak(t, p, 'node/1'); instelling(p, 'donker'); t.gelijk(p.evaluate('document.documentElement.dataset.theme'), 'dark', 'thema'); p.reload(); p.evaluate('PBApp.ready'); t.gelijk(p.evaluate('document.documentElement.dataset.theme'), 'dark', 'thema blijft')

@proef
def oude_app_gaat_mee(t):
    """Wie Binloo had: instellingen en onthouden plekken blijven, bewaarde bakken en de teller niet. De oude opslag blijft staan."""
    p = t.open(opslag={'pb_v3': '', 'pb_v2': '{"saved":["node/1"],"log":[1,2],"theme":"dark","soort":"glas","tempo":"snel","gps":true}', 'pb_x_terug': '{"plekken":[{"id":"abcdef12","s":"fiets","lat":52.3815,"lon":4.637,"t":1,"n":"rek 4"}]}', 'pb_x_badges': '{"soort":{}}'}); wacht_plek(t, p)
    t.gelijk(p.evaluate("[document.documentElement.dataset.theme, PBApp.filter, PBApp.pref('tempo'), PBApp.own.saved.length]"), ['dark', 'wc', 'snel', 0], 'overstap'); t.zeg(p.evaluate("!!localStorage.getItem('pb_v2')"), 'oude opslag weg'); t.lees(p, 'Naar mijn fiets')

@proef
def vegen_en_terug(t):
    p = t.open(rustig=False); wacht_plek(t, p); k = kaartje(p); knop(p, 'dichtst', k).click(); wacht_bak(t, p); p.wait_for_timeout(900); was = gekozen(p)
    veeg = """([dx, dy]) => { const d = document.querySelector('#card .kaartje h2'), r = d.getBoundingClientRect(), stuur = (soort, n) => { const x = new Touch({ identifier: 1, target: d, clientX: r.x + 40 + dx * n, clientY: r.y + 8 + dy * n }); d.dispatchEvent(new TouchEvent(soort, { bubbles: true, cancelable: true, touches: soort === 'touchend' ? [] : [x], changedTouches: [x] })); }; stuur('touchstart', 0); for (let i = 1; i <= 8; i++) stuur('touchmove', i / 8); stuur('touchend', 1); }"""
    p.evaluate(veeg, [-220, 0]); t.wacht(p, 'id => PBApp.chosen && PBApp.chosen.id !== id', 'opzij vegen', was); p.wait_for_timeout(900); p.evaluate(veeg, [220, 0]); wacht_bak(t, p, was, 'terug vegen'); p.wait_for_timeout(900); p.evaluate(veeg, [0, 260]); t.wacht(p, '!PBApp.chosen', 'omlaag vegen'); p.wait_for_timeout(900); t.gelijk(p.locator('#bottom .x-weg').count(), 0, 'oud kaartje blijft hangen')
    knop(p, 'dichtst', k).click(); wacht_bak(t, p); p.wait_for_timeout(500); p.go_back(); t.wacht(p, "!PBApp.chosen && PBApp.tab === 'kaart'", 'terugknop sluit het kaartje'); tab(p, 'Mijn plek'); knop(p, '^Onthoud deze', p.locator('#view')).click(); p.wait_for_timeout(500); p.go_back(); t.wacht(p, "PBApp.tab === 'plek' && !PBApp.depth", 'terugknop uit een pagina'); p.wait_for_timeout(300); p.go_back(); t.wacht(p, "PBApp.tab === 'kaart'", 'terugknop uit een tab')

@proef
def kaart_leeg_en_nederland(t):
    ver = {'date': '2026-12-22T00:00:00Z', 'plekken': [*PLEKKEN, [50.8514, 5.6910, 'wc', 'node/700', {}], [53.2194, 6.5665, 'wc', 'node/701', {}]]}
    p = t.open(data=ver, geo=(50.8500, 5.6900), opslag={'pb_v3': '{}'}); wacht_plek(t, p); p.evaluate('PBApp.map.setView([52.2, 5.3], 7)'); t.wacht(p, "PBApp.map.gl ? PBApp.map._klaar && PBApp.map.gl.queryRenderedFeatures({ layers: ['over'] }).length > 1 : document.querySelectorAll('#map .groep').length > 1", 'geen overzicht van heel Nederland'); t.keur(p, 'overzicht'); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p, 'node/700', 'Maastricht'); knop(p, 'sluit', kaartje(p)).click(); p.evaluate("PBApp.map.setView([53.5, 4.4], 16)"); t.lees(p, 'Geen toiletten hier. Zoom uit')
    p = t.open(data=ver, geo=None, hash_='#plek=node/701@53.2194,6.5665'); wacht_bak(t, p, 'node/701', 'link ver weg'); p = t.open(data=ver, geo=None, hash_='#plek=wc/node/701@53.2194,6.5665'); wacht_bak(t, p, 'node/701', 'oude link')
    p = t.open(geo=None, hash_='#plek=node/404@52.38,4.63'); t.lees(p, 'staat niet meer in de lijst')

@proef
def andere_landen(t):
    """Londen en Keulen: vakjes links van Greenwich, ponden, plaatsen en straten zoeken, en aantallen die fijner worden als je inzoomt."""
    ld = (51.5074, -0.1278); lijst = {'date': '2026-12-22T00:00:00Z', 'plekken': [*PLEKKEN, [51.5080, -0.1270, 'wc', 'node/800', {'z': 'gb', 'c': '20p', 'f': 'yes', 'h': 'Mo-Su 00:00-24:00'}], [51.52, -0.35, 'wc', 'node/801', {'z': 'gb'}], [51.44, 0.05, 'wc', 'node/802', {'z': 'gb'}], [50.9390, 6.9600, 'wc', 'node/803', {'z': 'de', 'c': '0,50€'}], [32.6480, -16.9080, 'wc', 'node/804', {'z': 'pt'}]]}
    p = t.open(data=lijst, geo=ld); t.wacht(p, 'PBApp.me', 'geen plek'); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p, 'node/800', 'dichtstbijzijnde in Londen'); t.lees(p, '£ 0,20'); t.keur(p, 'Londen')
    t.gelijk(p.evaluate("PBApp.prijs({ c: '0,50€', z: 'de' }) + PBApp.prijs({ c: '1', z: 'gb' }) + PBApp.prijs({ c: '0 EUR' }) + PBApp.prijs({ c: '70 ct' })"), 'Kost € 0,50Kost £ 1,00GratisKost € 0,70', 'prijzen'); knop(p, 'sluit', kaartje(p)).click()
    zoekvak(p).fill('keulen'); uitslag(p).filter(has_text='Keulen, Duitsland').first.click(); wacht_bak(t, p, 'node/803', 'toilet in Keulen')
    zoekvak(p).fill('funchal'); uitslag(p).filter(has_text='Funchal, Portugal').first.click(); wacht_bak(t, p, 'node/804', 'toilet in Funchal')
    zoekvak(p).fill('oxford street'); uitslag(p).filter(has_text='Zoek deze straat').first.click(); uitslag(p).filter(has_text='Oxford Street, Londen, Verenigd Koninkrijk').first.click(); wacht_bak(t, p, 'node/800', 'straat in Londen'); t.gelijk(p.straat['countrycodes'], ['be,de,gb,pt'], 'landen')
    knop(p, 'sluit', kaartje(p)).click(); p.evaluate('PBApp.map.setView([51.5, -0.1], 6)'); t.wacht(p, "PBLijst.counts('wc').filter(c => c.lon < .4 && c.lat > 50).length === 2", 'overzicht per hok'); t.gelijk(p.evaluate("PBLijst.counts('wc').reduce((n, c) => n + c.n, 0)"), p.evaluate("PBLijst.total('wc')"), 'telling')
    p.evaluate('PBApp.map.setView([51.5, -0.1], 10)'); t.wacht(p, "PBLijst.counts('wc').some(c => Math.abs(c.lat - 51.525) < .001)", 'aantallen worden niet fijner'); t.gelijk(p.evaluate("PBLijst.counts('wc').reduce((n, c) => n + c.n, 0)"), p.evaluate("PBLijst.total('wc')"), 'telling na inzoomen')
    p = t.open(data=lijst, geo=(48.85, 2.35)); knop(p, 'dichtst', kaartje(p)).click(); t.lees(p, 'Pinloo werkt in Nederland, België')

@proef
def links_ver_weg(t):
    """Een gedeelde link met een min in de lengtegraad (Madeira, Engeland) opent gewoon."""
    lijst = {'date': 'x', 'plekken': [*PLEKKEN, [32.6480, -16.9080, 'wc', 'node/804', {'z': 'pt'}]]}
    p = t.open(data=lijst, hash_='#plek=node/804@32.64800,-16.90800'); wacht_bak(t, p, 'node/804', 'link naar Madeira'); p = t.open(data=lijst, hash_='#samen=32.64800,-16.90800,afspreken'); t.lees(p, 'Iemand stuurde je deze plek')

@proef
def welkom(t):
    def begin(**k): return t.open(opslag={'pb_x_welkom': '{}'}, klaar=False, **k)
    open_ = "!!document.querySelector('#welkom[open]')"; dicht = "!document.querySelector('#welkom')"
    for k in (dict(w=320, h=568), dict(w=320, h=568, donker=True), dict(w=844, h=390), dict(rand=(59, 34))): p = begin(**k); t.wacht(p, open_, 'welkom komt niet'); t.keur(p, 'welkom')
    maak_foto(t, p, 'welkom'); knop(p, '^Zoek een toilet', p.locator('#welkom')).click(); t.wacht(p, dicht, 'welkom blijft staan'); wacht_bak(t, p); p.reload(); t.wacht(p, '!!window.PBApp', 'start niet'); t.zeg(p.evaluate(dicht), 'welkom komt een tweede keer')
    p = begin(); knop(p, '^Maak een vriendengroep', p.locator('#welkom')).click(); t.lees(p, 'Hoe noemen je vrienden je'); p = begin(geo=None); knop(p, '^Eerst rondkijken', p.locator('#welkom')).click(); t.wacht(p, dicht, 'rondkijken'); t.gelijk(gekozen(p), None, 'rondkijken zoekt zelf')
    for k in (dict(hash_='#plek=node/12@52.3813,4.6368'), dict(hash_='#groep=ABCD2345'), dict(hash_='#samen=52.38300,4.63900,fiets'), dict(pad='?doe=zoek')): p = begin(**k); t.wacht(p, '!!window.PBApp', 'start niet'); p.wait_for_timeout(300); t.zeg(p.evaluate(dicht), f'welkom ligt over {k}')
    p = begin(ua='Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 380.0'); t.lees(p, 'Tik op de puntjes en open in Safari')

@proef
def nacht_uit(t):
    """'s Nachts slaat Toilet zoeken een dicht toilet over als er in de buurt een open is, en een kluisje kun je onthouden."""
    p = t.open(); wacht_plek(t, p); r = lambda u: p.evaluate("""u => { const D = Date; class N extends D { constructor(...a) { a.length ? super(...a) : super(2026, 5, 13, u, 30); } static now() { return new D(2026, 5, 13, u, 30).getTime(); } } window.Date = N;
        const b = (id, i, d) => ({ b: { id, i }, d }), uit = l => PBApp.liever(l).map(x => x.b.id).join(); const o = [uit([b('winkel', { v: 1 }, 100), b('open', { h: '24/7' }, 900)]), uit([b('dicht', { h: 'Mo-Su 09:00-12:00' }, 100), b('straat', {}, 600)]), uit([b('dicht', { h: 'Mo-Su 09:00-12:00' }, 100), b('ver', {}, 2000)])]; window.Date = D; return o; }""", u)
    t.gelijk(r(23), ['open,winkel', 'straat,dicht', 'dicht,ver'], 'nacht'); t.gelijk(r(14), ['winkel,open', 'straat,dicht', 'dicht,ver'], 'middag')
    k = kaartje(p); knop(p, '^Plek onthouden', k).click(); v = p.locator('#view'); t.lees(p, 'Wat laat je hier achter'); t.keur(p, 'wat onthouden'); knop(p, '^Kluisje', v).click(); t.lees(p, 'Je kluisje'); tab(p, 'Kaart'); knop(p, '^Naar mijn kluisje', k).wait_for(); t.keur(p, 'kaart met kluisje')

@proef
def snelknoppen(t):
    for doe, moet in (('zoek', "PBApp.chosen?.types.includes('wc')"), ('water', "PBApp.chosen?.types.includes('water')"), ('terug', "PBApp.tab === 'plek'"), ('vrienden', "PBApp.tab === 'vrienden'")): p = t.open(pad='?doe=' + doe); t.wacht(p, moet, f'snelknop {doe}'); t.zeg('doe=' not in p.url, 'adres')

@proef
def opslag_kapot(t):
    for naam, o in {'geen JSON': '{kapot', 'null': 'null', 'lijst': '[1]', 'verkeerde soorten': '{"saved":"x","f":[1],"theme":7,"maps":[]}', 'vreemde inhoud': '{"saved":[null,7,"node/404040","node/1"],"theme":"paars","soort":"glas","f":{"voor":"x","iets":1}}'}.items():
        x = {'pb_v3': o} | ({f'pb_x_{n}': '{kapot' for n in t.extra_opslag} if naam == 'geen JSON' else {}); p = t.open(opslag=x); wacht_plek(t, p)
        for n in ('Toiletten', 'Mijn plek', 'Vrienden', 'Meer', 'Kaart'): tab(p, n)
        if naam in ('geen JSON', 'vreemde inhoud'): t.keur(p, 'opslag ' + naam)
        knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p, 'node/1', f'opslag met {naam}')

@proef
def stem_en_letters(t):
    p = t.open(); wacht_plek(t, p); p.evaluate("() => { window.gezegd = []; SpeechSynthesis.prototype.getVoices = () => [{ lang: 'nl-NL', name: 'x', localService: true }]; window.SpeechSynthesisUtterance = function (s) { this.text = s; }; SpeechSynthesis.prototype.speak = u => { gezegd.push(u.text); setTimeout(() => { u.onstart?.(); u.onend?.(); }, 5); }; }")
    knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p); knop(p, 'start', kaartje(p)).click(); p.locator('.stemknop').click(); t.wacht(p, "gezegd.some(s => /De plek is in het/.test(s))", 'stem zwijgt'); knop(p, 'stop', gids(p)).click()
    maat = lambda: float(p.evaluate("getComputedStyle(document.documentElement).fontSize").replace('px', '')); tab(p, 'Meer'); knop(p, 'instellingen', p.locator('#view')).click(); g = maat(); keuze(p, 'Lettergrootte', 'Extra groot'); t.zeg(maat() > g * 1.25, 'letters groeien niet'); t.keur(p, 'grote letters'); tab(p, 'Kaart'); t.keur(p, 'grote letters op de kaart')

@proef
def instellingen(t):
    p = t.open(); wacht_plek(t, p); v = p.locator('#view'); bew = lambda k: p.evaluate("k => JSON.parse(localStorage.getItem('pb_v3'))[k]", k); open_ = lambda: (tab(p, 'Meer'), knop(p, 'instellingen', v).click()); loop = "+PBApp.walk(2000).match(/\\d+/)[0]"; g = p.evaluate(loop); open_(); keuze(p, 'Loopsnelheid', 'Rustig'); t.zeg(p.evaluate(loop) > g, 'loopsnelheid')
    for naam, k, uit in (('Toiletten samenvoegen', 'groepjes', 'uit'), ('Kapot of dicht overslaan', 'liever', 'uit'), ('Minder beweging', 'beweging', 'minder'), ('Scherm blijft aan', 'wakker', 'uit')): schakelaar(p, naam).click(); t.gelijk(bew(k), uit, naam)
    r = schakelaar(p, 'Route via straten'); r.click(); p.get_by_role('button', name='Nee, liever niet').click(); p.wait_for_timeout(100); t.gelijk(r.get_attribute('aria-checked'), 'false', 'route zonder toestemming'); knop(p, '^Instellingen terugzetten', v).click(); t.keur(p, 'terugzetten'); knop(p, '^Zet terug', v).click(); t.gelijk([bew(k) for k in ('tempo', 'groepjes', 'liever', 'beweging', 'wakker')], ['gewoon', 'aan', 'aan', 'gewoon', 'aan'], 'terugzetten')

@proef
def eigen_gegevens(t):
    p = t.open(opslag={'pb_x_terug': '{"plekken":[{"id":"abcdef12","s":"tent","lat":52.3815,"lon":4.637,"t":1,"n":"bij de vlag"}]}'}); wacht_plek(t, p); v = p.locator('#view'); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p); knop(p, 'bewaar', kaartje(p)).click(); naar = lambda: (tab(p, 'Meer'), knop(p, 'instellingen', v).click(), knop(p, '^Mijn gegevens', v).click()); naar(); knop(p, '^Maak een kopie', v).click(); t.keur(p, 'kopie'); tekst = v.locator('textarea').input_value(); t.zeg('node/1' in tekst and 'bij de vlag' in tekst, 'kopie mist iets')
    naar(); knop(p, '^Wis mijn gegevens', v).click(); t.keur(p, 'wissen'); knop(p, '^Ja, wis alles', v).click(); t.lees(p, 'Je gegevens zijn gewist'); p.evaluate('PBApp.ready'); t.gelijk(p.evaluate("[PBApp.own.saved.length, localStorage.getItem('pb_x_terug')]"), [0, None], 'gewist'); t.welkom(p); wacht_plek(t, p)
    naar(); knop(p, '^Zet een kopie terug', v).click(); v.locator('textarea').fill('{"app":"iets"}'); knop(p, '^Zet terug', v).click(); t.lees(p, 'komt niet uit deze app'); v.locator('textarea').fill(tekst); knop(p, '^Zet terug', v).click(); t.lees(p, 'Je kopie is teruggezet'); t.gelijk(p.evaluate("PBApp.own.saved"), ['node/1'], 'teruggezet'); t.lees(p, 'Naar mijn tent')

# ---------- mijn plek ----------
OPSLAG = "JSON.parse(localStorage.getItem('pb_x_terug')).plekken"
@proef
def plek_gratis(t):
    """Zonder Plus: één plek onthouden, met notitie, wijzer en gevonden. Een tweede, een foto en delen horen bij Plus."""
    p = t.open(); wacht_plek(t, p); v = p.locator('#view'); knop(p, '^Plek onthouden', kaartje(p)).click(); t.lees(p, 'Wat laat je hier achter'); v.get_by_role('button', name='Fiets').click(); t.lees(p, 'Onthouden!'); v.locator('#tr-notitie').fill('rek 4 <b>boom</b>'); v.locator('#tr-notitie').blur(); maak_foto(t, p, 't-detail')
    knop(p, '^Foto erbij', v).click(); t.lees(p, 'Eén keer betalen'); t.keur(p, 'Plus'); maak_foto(t, p, 't-plus'); knop(p, 'terug', v).click(); knop(p, '^Stuur naar een vriend', v).click(); t.lees(p, 'Eén keer betalen'); t.zeg(not p.evaluate('__t.share.length'), 'deelt zonder Plus'); tab(p, 'Mijn plek'); t.zeg(not v.get_by_role('button', name=re.compile('^Nog een plek')).count(), 'tweede plek zonder Plus'); knop(p, '^Meer plekken', v).click(); t.lees(p, '10 plekken onthouden')
    t.gelijk(p.evaluate(OPSLAG + '.length'), 1, 'aantal'); t.zeg(str(p.evaluate(OPSLAG)[0]['lat']) not in str([a for n, a in t.mens['vragen'] if n != 'binloo_area']), 'plek gaat naar de server'); p.reload(); wacht_plek(t, p); t.wacht(p, "document.querySelectorAll('#map .tr-speld').length === 1", 'speld'); maak_foto(t, p, 't-kaart'); p.context.set_geolocation({'latitude': 52.3850, 'longitude': 4.6368, 'accuracy': 6}); t.wacht(p, "/4\\d\\d m/.test(document.querySelector('.start-terug b')?.textContent)", 'afstand op de knop'); knop(p, '^Naar mijn fiets', kaartje(p)).click(); g = gids(p); g.wait_for(); t.lees(p, 'rek 4 <b>boom</b>'); t.keur(p, 'wijzer'); maak_foto(t, p, 't-wijzer')
    p.context.set_geolocation({'latitude': THUIS[0], 'longitude': THUIS[1], 'accuracy': 6}); t.lees(p, 'Je bent er'); knop(p, 'er', g).click(); t.lees(p, 'Heb je hem gevonden'); t.keur(p, 'gevonden'); knop(p, '^Ja, haal weg', v).click(); t.gelijk(p.evaluate(OPSLAG), [], 'plek weg'); t.gelijk(p.evaluate('PBApp.tab'), 'kaart', 'niet terug op de kaart'); t.lees(p, 'Plek onthouden'); t.keur(p, 'weggehaald'); p.locator('#toast button').click(); t.gelijk(p.evaluate(OPSLAG + '.map(x => x.n)'), ['rek 4 <b>boom</b>'], 'terugzetten')
    tab(p, 'Mijn plek'); knop(p, '^Weghalen', v).click(); t.gelijk(p.evaluate('[PBApp.tab, ' + OPSLAG + '.length]'), ['kaart', 0], 'een tik haalt weg'); p.locator('#toast button').click(); tab(p, 'Mijn plek'); p.locator('.tr-top').click(); knop(p, '^Weghalen', v).click(); t.gelijk(p.evaluate('[PBApp.tab, ' + OPSLAG + '.length]'), ['kaart', 0], 'weghalen op de pagina')

@proef
def plek_met_plus(t):
    t.mens['plus'] = True; p, v = met_google(t); t.wacht(p, 'PBPlus.heeft()', 'Plus'); tab(p, 'Mijn plek'); knop(p, '^Onthoud deze', v).click(); v.get_by_role('button', name='Fiets').click(); t.lees(p, 'Onthouden!')
    png = p.evaluate("() => { const c = document.createElement('canvas'); c.width = 2400; c.height = 1600; const x = c.getContext('2d'); x.fillStyle = '#3a7'; x.fillRect(0, 0, 2400, 1600); return c.toDataURL('image/png').split(',')[1]; }"); p.locator('#tr-kies').set_input_files({'name': 'foto.png', 'mimeType': 'image/png', 'buffer': base64.b64decode(png)}); v.locator('.tr-foto img').wait_for(); t.keur(p, 'detail met foto'); x = p.evaluate(OPSLAG)[0]; t.zeg(x['f'].startswith('data:image/jpeg') and len(x['f']) < 180000, 'foto')
    knop(p, '^Stuur naar een vriend', v).click(); t.wacht(p, "__t.share.some(x => /#samen=52\\.38\\d+,4\\.63\\d+,fiets/.test(x.url))", 'delen'); knop(p, '^Zet hem preciezer', v).click(); p.locator('#terug-richt').wait_for(); t.keur(p, 'richten'); p.evaluate('PBApp.map.setView([52.38200, 4.63720], 19, { animate: false })'); p.get_by_role('button', name='Hier staat hij', exact=True).click(); t.lees(p, 'De plek is aangepast'); t.gelijk(round(p.evaluate(OPSLAG)[0]['lat'], 4), 52.382, 'nieuwe plek'); knop(p, '^Hier staat hij nu', v).click(); t.wacht(p, f"Math.abs({OPSLAG}[0].lat - {THUIS[0]}) < .0001", 'plek van nu')
    tab(p, 'Mijn plek'); knop(p, '^Nog een plek', v).click(); v.get_by_role('button', name='Auto').click(); t.lees(p, 'Onthouden!'); tab(p, 'Kaart'); t.lees(p, 'Mijn plekken'); knop(p, '^Mijn plekken', kaartje(p)).click(); t.gelijk(v.locator('.tr-kaart').count(), 2, 'plekken'); t.keur(p, 'twee plekken')
    t.mens['plus'] = False; p.reload(); t.wacht(p, '!PBPlus.heeft()', 'Plus blijft'); tab(p, 'Mijn plek'); t.gelijk(v.locator('.tr-kaart').count(), 2, 'plekken weg zonder Plus')

@proef
def plek_snel(t):
    """Fiets staat er meteen in, ook als de plek nog grof is. Daarna wordt hij vanzelf preciezer."""
    p = t.open(); wacht_plek(t, p); v = p.locator('#view'); p.context.set_geolocation({'latitude': 52.38100, 'longitude': 4.63700, 'accuracy': 60}); t.wacht(p, 'PBApp.me?.acc === 60', 'grove plek'); knop(p, '^Plek onthouden', kaartje(p)).click(); t.lees(p, 'Wat laat je hier achter')
    ms = p.evaluate("""async () => { const a = performance.now(); [...document.querySelectorAll('.tr-tegels button')][0].click(); while (!document.querySelector('.tr-stand')) { if (performance.now() - a > 9000) return 9999; await new Promise(r => setTimeout(r, 10)); } return performance.now() - a; }"""); t.zeg(ms < 1000, f'onthouden duurt {ms:.0f} ms'); t.lees(p, 'Je plek wordt nog preciezer'); o = lambda: p.evaluate(OPSLAG)[0]
    p.context.set_geolocation({'latitude': 52.38110, 'longitude': 4.63710, 'accuracy': 6}); t.lees(p, 'Ongeveer 6 meter precies'); t.gelijk([o()['lat'], o()['lon']], [52.3811, 4.6371], 'preciezere plek'); p.context.set_geolocation({'latitude': 52.38300, 'longitude': 4.63900, 'accuracy': 5}); p.wait_for_timeout(800); t.gelijk(o()['lat'], 52.3811, 'plek loopt mee als je wegloopt')

# ---------- vrienden ----------
def groep(t): t.mens['groep'] = {'code': 'ABCD2345', 'uren': 12, 'maker': 'zz', 'punt': None, 'leden': [{'d': 'zz', 'naam': 'Sam', 'lat': 52.3820, 'lon': 4.6385, 'gezien': 10}, {'d': 'yy', 'naam': 'Noor', 'lat': 52.3806, 'lon': 4.6352, 'gezien': 900}, {'d': 'xx', 'naam': 'Li'}]}
@proef
def vrienden_meedoen(t):
    """Via de link, zonder account: meedoen, zien, erheen lopen terwijl de vriend beweegt, afspreekpunt, stoppen met delen en weggaan."""
    groep(t); p = t.open(hash_='#groep=ABCD2345'); wacht_plek(t, p); v = p.locator('#view'); t.lees(p, 'Je vrienden willen je kunnen terugvinden'); t.zeg('groep' not in p.url, 'code blijft in het adres'); t.keur(p, 'uitnodiging'); t.zeg(not any(n.startswith('binloo_groep') for n, _ in t.mens['vragen']), 'deelt al voor je ja zegt'); knop(p, '^Doe mee', v).click(); t.lees(p, 'Kies een naam van 2 tot 16'); v.locator('#vr-naam').fill('Toine'); knop(p, '^Doe mee', v).click(); t.lees(p, 'Toine .jij.')
    x = v.inner_text(); t.zeg(all(w in x for w in ('Sam', 'Nu, noordoosten', '15 min geleden', 'Deelt nu geen plek', 'ABCD 2345')), f'lijst: {x[:300]}'); t.keur(p, 'groep'); maak_foto(t, p, 'v-groep'); t.wacht(p, "document.querySelectorAll('#map .vr-op').length === 2 && document.querySelector('#map .vr-op.oud')", 'vrienden op de kaart'); ik = t.mens['groep']['leden'][-1]; t.zeg(ik.get('lat') == THUIS[0], 'eigen plek niet gedeeld')
    knop(p, '^Spreek hier af', v).click(); t.lees(p, 'Loop naar het afspreekpunt'); t.gelijk(t.mens['groep']['punt']['lat'], THUIS[0], 'afspreekpunt'); knop(p, '^Haal het weg', v).click(); t.lees(p, 'Spreek hier af'); knop(p, 'Sam', v).click(); g = gids(p); g.wait_for(); t.zeg('Sam' in g.inner_text() and '140 m' in g.inner_text(), g.inner_text()); maak_foto(t, p, 'v-pijl'); t.mens['groep']['leden'][0].update(lat=52.3900, lon=4.6368); t.wacht(p, "/9\\d\\d m/.test(document.querySelector('#guide .ver').textContent)", 'pijl volgt de vriend niet', ms=15000); t.zeg(not any('routing' in str(r) for r in t.mens['vragen']), 'route'); knop(p, 'stop', g).click()
    tab(p, 'Vrienden'); schakelaar(p, 'Deel mijn plek').click(); t.lees(p, 'Je deelt je plek nu niet'); t.gelijk(ik.get('lat'), None, 'plek blijft staan'); p.reload(); wacht_plek(t, p); tab(p, 'Vrienden'); t.lees(p, 'Je deelt je plek nu niet'); p.wait_for_timeout(600); t.gelijk(ik.get('lat'), None, 'deelt toch weer'); t.keur(p, 'in de groep'); knop(p, '^Ga uit de groep', v).click(); t.lees(p, 'Je bent uit de groep'); t.gelijk(p.evaluate('PBApp.tab'), 'kaart', 'niet terug op de kaart'); t.zeg(all(x['naam'] != 'Toine' for x in t.mens['groep']['leden']), 'nog in de groep'); t.wacht(p, "!document.querySelector('#map .vr-op')", 'vrienden blijven op de kaart')

@proef
def vrienden_maken(t):
    # Gratis en zonder account, tot 24 uur. Drie dagen hoort bij Plus.
    p = t.open(); wacht_plek(t, p); k = kaartje(p); knop(p, '^Vrienden vinden', k).click(); v = p.locator('#view'); t.lees(p, 'Gratis en zonder account'); t.keur(p, 'vrienden leeg'); knop(p, '^Ik heb een code', v).click(); v.locator('#vr-code').fill('FOUT2222'); v.locator('#vr-naam').fill('Toine'); knop(p, '^Doe mee', v).click(); t.lees(p, 'gestopt of bestaat niet')
    tab(p, 'Vrienden'); knop(p, '^Maak een groep', v).click(); t.lees(p, 'De groep stopt'); t.keur(p, 'groep maken'); v.get_by_role('button', name='3 dagen').click(); t.lees(p, 'Eén keer betalen'); tab(p, 'Vrienden'); knop(p, '^Maak een groep', v).click(); v.locator('#vr-naam').fill('Toine'); knop(p, '^Maak de groep', v).click(); t.lees(p, 'Nu je vrienden nog'); u = t.mens['groep']['uren']; t.zeg(3 <= u <= 24, f'uren {u}'); t.keur(p, 'nieuwe groep')
    knop(p, '^Nodig vrienden uit', v).click(); t.wacht(p, "__t.share.some(x => x.url.endsWith('#groep=ABCD2345'))", 'uitnodigen'); t.mens['groep']['leden'] += [{'d': 'yy', 'naam': 'Noor', 'lat': 52.3806, 'lon': 4.6352, 'gezien': 5}, {'d': 'zz', 'naam': 'Sam', 'lat': 52.3820, 'lon': 4.6385, 'gezien': 5}]; t.lees(p, 'Noor'); tab(p, 'Kaart'); knop(p, '^2 vrienden', k).wait_for(); t.keur(p, 'kaart met groep'); tab(p, 'Vrienden')
    knop(p, '^Stop de groep', v).click(); knop(p, '^Ja, stop', v).click(); t.lees(p, 'Je groep is gestopt'); t.gelijk(p.evaluate('PBApp.tab'), 'kaart', 'niet terug op de kaart'); t.gelijk(t.mens['groep'], None, 'groep gestopt'); knop(p, '^Vrienden vinden', k).wait_for()
    t.mens['plus'] = True; p, v = met_google(t); t.wacht(p, 'PBPlus.heeft()', 'Plus'); tab(p, 'Vrienden'); knop(p, '^Maak een groep', v).click(); v.locator('#vr-naam').fill('Toine'); v.get_by_role('button', name='3 dagen').click(); knop(p, '^Maak de groep', v).click(); t.lees(p, 'Nu je vrienden nog'); t.gelijk(t.mens['groep']['uren'], 72, 'uren met Plus')

@proef
def vrienden_verlopen_en_net(t):
    groep(t); p = t.open(opslag={'pb_x_vrienden': '{"code":"ABCD2345","naam":"Toine","deel":true}'}); p.evaluate('PBApp.ready'); t.wacht(p, "JSON.parse(localStorage.getItem('pb_x_vrienden')).code === ''", 'verlopen groep blijft'); tab(p, 'Vrienden'); t.lees(p, 'Elkaar kwijt')
    p = t.open(w=320, h=568, donker=True, hash_='#groep=ABCD2345'); wacht_plek(t, p); v = p.locator('#view'); v.locator('#vr-naam').fill('Toine'); knop(p, '^Doe mee', v).click(); t.lees(p, 'Sam'); t.keur(p, 'groep klein'); t.mens['fout'] = 'STUK'; t.mag += ['status of 400']; p.evaluate("PBApp.go('kaart'); PBApp.go('vrienden')"); t.lees(p, 'Dat lukt nu niet'); t.zeg('Sam' in v.inner_text(), 'vrienden weg door een storing'); t.mens['fout'] = None

@proef
def database_loopt_achter(t):
    """De database kent sterren en groepen nog niet: dan zie je ze niet, en de rest werkt gewoon."""
    t.mens['oud'] = True; p = t.open(); wacht_plek(t, p); t.wacht(p, 'PBMens.nieuw === false', 'niet gemerkt'); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p); t.zeg(p.locator('.ster-vak').is_hidden(), 'sterren zichtbaar'); tab(p, 'Vrienden'); t.lees(p, 'Komt er bijna aan'); t.keur(p, 'vrienden straks')

# ---------- account en Plus ----------
@proef
def plus_op_slot(t):
    p, v = met_google(t); p.evaluate("localStorage.setItem('pb_x_plus', JSON.stringify({ id: PBSessie.user.id, aan: true }))"); p.reload(); wacht_plek(t, p); t.wacht(p, "!PBPlus.heeft()", 'nagemaakte Plus blijft'); t.mens['plus'] = True; p.reload(); t.wacht(p, 'PBPlus.heeft()', 'Plus komt niet'); tab(p, 'Meer'); knop(p, '^Pinloo Plus', v).click(); t.lees(p, 'Je hebt Plus'); t.keur(p, 'heeft Plus'); maak_foto(t, p, 'p-heeft')

@proef
def account_gelijk(t):
    """Bewaarde toiletten samen met je account, en wat de oude app er bewaarde blijft staan."""
    t.mens['account'] = {'app': 'prullenbak-zoeker', 'versie': 1, 'weggegooid': [[1700000000000, 'glas']], 'bewaard': ['node/999'], 'toiletten': ['node/2'], 'toiletplek': {'node/2': PLEKKEN[1][:2]}}
    p = t.open(opslag={'pb_v3': json.dumps({'saved': ['node/1'], 'where': {'node/1': PLEKKEN[0][:2]}})}); t.mens['google'] = True; p.reload(); wacht_plek(t, p); v = account_open(t, p, '^Inloggen'); t.keur(p, 'inloggen met Google'); v.get_by_role('button', name='Ga verder met Google').click(); t.lees(p, 'Je bent ingelogd'); t.wacht(p, "!!localStorage.getItem('pb_x_basis')", 'niet bijgewerkt'); a = t.mens['account']; t.gelijk([sorted(a['toiletten']), a['weggegooid'], a['bewaard']], [['node/1', 'node/2'], [[1700000000000, 'glas']], ['node/999']], 'account')
    a['toiletten'] = ['node/2']; p.reload(); t.wacht(p, "PBApp.own.saved.join() === 'node/2'", 'elders weggehaald toilet komt terug'); tab(p, 'Toiletten'); t.lees(p, 'Toilet Grote Markt'); tab(p, 'Meer'); knop(p, 'Test Persoon', v).click(); t.lees(p, 'test@voorbeeld.nl'); t.keur(p, 'account Google')

@proef
def account_leegmaken(t):
    p = t.open(); wacht_plek(t, p); p.evaluate("caches.open('pinloo-kaart').then(c => c.put('/x', new Response('x')))"); v = account_maak(t, p); v.get_by_role('button', name='Ik heb hem bewaard').click(); t.lees(p, 'Zojuist bijgewerkt'); p.evaluate("PBApp.setOwn({ saved: ['node/1'], where: {} })")
    knop(p, '^Uitloggen', v).click(); t.mens['fout'] = 'STUK'; t.mag += ['status of 400']; v.get_by_role('button', name='Uitloggen en leegmaken').click(); t.lees(p, 'maken we dit toestel nog niet leeg'); t.gelijk(p.evaluate('[PBApp.own.saved.length, !!PBSessie.user]'), [1, True], 'toch leeggemaakt'); t.mens['fout'] = None
    v.get_by_role('button', name='Uitloggen en leegmaken').click(); t.lees(p, 'dit toestel is leeg'); t.gelijk(p.evaluate('[PBApp.own.saved.length, PBSessie.user]'), [0, None], 'toestel'); t.gelijk(p.evaluate("caches.has('pinloo-kaart')"), False, 'kaartstukken'); t.gelijk(t.mens['account']['toiletten'], ['node/1'], 'account blijft')

@proef
def geen_oude_woorden(t):
    """Nergens in de app nog een prullenbak of de oude naam."""
    slecht = re.compile(r'binloo|prullenbak|prullebak|glasbak|papierbak|afvalhulp|weggegooid|badge|\bbak(ken)?\b', re.I); s = t.site
    for f in s.rglob('*'):
        if f.suffix not in ('.js', '.html', '.webmanifest', '.svg') or 'vendor' in f.parts or 'data' in f.parts: continue
        x = f.read_text(); x = re.sub(r'(?m)(^|\s)//.*$|/\*.*?\*/', ' ', x, flags=re.S if False else 0)
        for m in slecht.finditer(x):
            om = x[max(0, m.start() - 40):m.end() + 30].replace('\n', ' ')
            if re.search(r"binloo[_\-](\w)|gekozen-bak|'(bak|bakken)'|prullenbak-|\.binloo\.|Prullebak-zoeker|IDEE|\bbak:|\.bak\b|_bak|pb_x_|prullenbak-zoeker|Gebruikte je Binloo|oude bakken en telling|pinloo\\|prullenbak|Did you use Binloo", om): continue
            t.zeg(False, f'{f.relative_to(s)}: …{om}…')

# ---------- afspraken voor uitbreidingen ----------
@proef
def pbapp_afspraken(t):
    p = t.open(); wacht_plek(t, p)
    weg = p.evaluate("'el btn link round tile ic addIcon addMore addCard openPage closePage action bins me from chosen filter nearest ready choose show find go toast send copy on data home render typeName tab'.split(' ').filter(k => !(k in PBApp))"); t.zeg(not weg, f'PBApp mist {weg}')
    t.gelijk(p.evaluate("""() => { const g = []; for (const n of ['place', 'choose', 'theme']) PBApp.on(n, () => g.push(n)); window.__g = g; const d = PBApp.data('proef', { x: 1 }); d.v.x = 2; d.save(); return PBApp.data('proef', { x: 1, y: 3 }).v; }"""), {'x': 2, 'y': 3}, 'PBApp.data')
    p.evaluate("PBApp.addMore(1, () => [PBApp.el('ul', { className: 'lijst' }, PBApp.action('check', 'Proefregel', 'Uitleg', () => PBApp.openPage('Proefpagina', v => v.append(PBApp.el('p', { textContent: '<b>gewoon</b>' }), PBApp.btn('Knop', 'check', () => {}, 'hoofd')))))])"); p.evaluate("PBApp.addCard(1, b => PBApp.el('p', { textContent: 'Proef ' + b.id }))")
    knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p); t.zeg('Proef node/1' in kaartje(p).inner_text(), 'addCard werkt niet'); knop(p, 'start', kaartje(p)).click(); knop(p, 'stop', gids(p)).click(); t.sluit_melding(p)
    tab(p, 'Meer'); p.locator('#view').get_by_role('button', name=re.compile('Proefregel')).click(); t.zeg('<b>gewoon</b>' in p.locator('#view').inner_text(), 'openPage of el maakt van tekst code'); t.keur(p, 'proefpagina'); knop(p, 'terug', p.locator('#view')).click(); instelling(p, 'donker')
    t.gelijk(sorted(p.evaluate('[...new Set(__g)]')), ['choose', 'theme'], 'gebeurtenissen'); p.context.set_geolocation({'latitude': 52.3814, 'longitude': 4.6369}); t.wacht(p, "__g.includes('place')", 'gebeurtenis place komt niet')
    tab(p, 'Kaart'); knop(p, 'sluit', kaartje(p)).click(); t.mag += [r'kapotte uitbreiding']; p.evaluate("PBApp.on('choose', () => { throw new Error('kapotte uitbreiding'); }); PBApp.addMore(2, () => { throw new Error('kapotte uitbreiding'); }); PBApp.addCard(2, () => { throw new Error('kapotte uitbreiding'); })"); tab(p, 'Kaart'); knop(p, 'dichtst', kaartje(p)).click(); wacht_bak(t, p, None, 'een kapotte uitbreiding stopt de app'); tab(p, 'Meer'); t.zeg(p.locator('#view').inner_text().count('Privacy'), 'een kapotte uitbreiding maakt Meer leeg')


# ---------- fouten die nu al in de app zitten ----------
@proef
def bekend_kapotte_link(t):
    p = t.open(hash_='#plek=%E0%A4%A', geo=None, klaar=False); t.wacht(p, '!!window.PBApp', 'app start niet'); t.lees(p, Z['in_beeld'], 'kaart blijft leeg', 2500)

@proef
def bekend_trage_locatie_trekt_terug(t):
    p = t.open(eigen_geo=True); knop(p, 'dichtst', kaartje(p)).click(); t.wacht(p, '__geo.vragen > 0', 'vraagt niet'); tab(p, 'Meer'); p.evaluate('([a, b]) => __geo.geef(a, b)', THUIS); p.wait_for_timeout(250); t.gelijk(p.evaluate('PBApp.tab'), 'meer', 'scherm na trage locatie')

@proef
def bekend_wijzer_na_sluiten(t):
    p = t.open(eigen_geo=True, hash_='#plek=node/1@52.3813,4.6368'); wacht_bak(t, p); knop(p, 'start', kaartje(p)).click(); t.wacht(p, '__geo.vragen > 0', 'vraagt niet'); knop(p, 'sluit', kaartje(p)).click(); p.evaluate('([a, b]) => __geo.geef(a, b)', THUIS); p.wait_for_timeout(250); t.zeg(not gids(p).count(), 'wijzer gaat toch open')


def main():
    a = argparse.ArgumentParser(description='Proeven voor Pinloo'); a.add_argument('filter', nargs='*'); a.add_argument('--site', default=str(HIER.parent)); a.add_argument('--lijst', action='store_true'); a.add_argument('--stop', action='store_true', help='stop bij de eerste fout'); a.add_argument('--json', help='uitkomst ook als JSON in dit bestand'); o = a.parse_args()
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
