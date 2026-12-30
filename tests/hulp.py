"""Gereedschap voor run.py: site klaarzetten, server, nepdiensten, browser. Alleen Python en Playwright nodig."""
import base64, hashlib
from urllib.parse import parse_qs
import http.server, json, math, os, random, re, shutil, struct, subprocess, tempfile, threading, time, traceback, zlib
from pathlib import Path
from urllib.parse import urlparse, parse_qs, unquote

HIER = Path(__file__).resolve().parent
BASIS = '/Prullebak-zoeker/'          # net als op GitHub Pages: niet in de hoofdmap
WACHT = int(os.environ.get('PB_WACHT', '12000'))   # hoogste wachttijd (ms); kost alleen tijd als iets fout is
THUIS = (52.3813, 4.6368)

# Diensten die de site mag gebruiken. Nieuwe dienst? Eerst het beleid nakijken, dan hier toevoegen.
DIENSTEN = {'ppvwlsxonuybcopdvubd.supabase.co', 'nominatim.openstreetmap.org', 'service.pdok.nl', 'api.pdok.nl',
            'tiles.openfreemap.org'}   # nieuwe kaart (01-kaart)
CORS = {'Access-Control-Allow-Origin': '*'}


# ---------- vaste gegevens ----------
def maak_plekken():
    r = random.Random(20)
    m = lambda n, o: (round(THUIS[0] + n / 111195, 6), round(THUIS[1] + o / 111195 / math.cos(math.radians(THUIS[0])), 6))
    rij = lambda y_, x_, t, i, **w: [*m(y_, x_), t, i, w]
    b = [rij(60, 20, 'wc', 'node/1', f='no', w='yes', h='24/7', l=1), rij(-90, 40, 'wc', 'node/2', c='0.70', f='yes', h='Mo-Su,PH 00:00-24:00', n='Toilet Grote Markt', x='b'), rij(10, 130, 'wc', 'node/3', f='no', x='m', u=1), rij(150, -100, 'wc', 'way/4', x='v'),
         rij(100, 90, 'water', 'node/11', f='no'), rij(-160, 30, 'water', 'node/12'),
         rij(12, -9, 'wc', 'node/91', a='customers', n='Café Proef', v=1),          # heel dichtbij, maar nooit de dichtstbijzijnde
         rij(-60, -120, 'wc', 'way/92', n='Bibliotheek', v=1), rij(5, 25, 'wc', 'node/94', a='customers', n='Eetcafé', v=1, k=2), rij(20, 60, 'wc', 'node/93', a='customers', n='Tankstation', v=1, k=1)]
    for i in range(1500):
        b.append([round(r.uniform(52.31, 52.45), 6), round(r.uniform(4.50, 4.71), 6), r.choice(['wc', 'wc', 'wc', 'water']), f'node/{1000 + i}', {'a': 'customers', 'v': 1} if r.random() < .2 else {}])
    return b
PLEKKEN = maak_plekken()
LIJST = {'date': '2026-12-22T21:21:12Z', 'plekken': PLEKKEN}
TEL = ['wc', 'wcvrij', 'water']
def knip(lijst):
    """Zelfde indeling als scripts/haal.mjs: een overzicht en een bestand per vakje."""
    vak = lambda r: f'{math.floor(r[0] * 20 + 1e-9)}_{math.floor(r[1] * 12.5 + 1e-9)}'; v = {}
    for r in lijst.get('plekken') or []: v.setdefault(vak(r) if all(isinstance(x, (int, float)) for x in r[:2]) else vak((*THUIS,)), {'p': []})['p'].append(r)
    cellen = {}
    for k, c in v.items():
        n = dict.fromkeys(TEL, 0)
        for r in c['p']:
            if r[2] in n: n[r[2]] += 1; n['wcvrij'] += r[2] == 'wc' and r[4].get('a') != 'customers'
        cellen[k] = [n[t] for t in TEL]
    hok, tel = {}, {}
    for k, n in cellen.items():
        y, x = map(int, k.split('_')); h = hok.setdefault(f'{y // 5}_{x // 5}', [0] * 5); bit = 1 << (y % 5 * 5 + x % 5)
        for i in range(3): h[i] += n[i]
        if n[0]: h[3] |= bit
        if n[2]: h[4] |= bit
        tel.setdefault(f'{y // 10}_{x // 10}', {'cells': {}})['cells'][k] = n
    return {'date': lijst.get('date', 'x'), 'tel': TEL, 'total': [sum(c[i] for c in cellen.values()) for i in range(len(TEL))], 'hok': hok, 'sources': [{'id': 'osm', 'count': sum(len(c['p']) for c in v.values()), 'date': lijst.get('date', 'x')}]}, v, tel
def gegeven(lijst, rel):
    """Het bestand data/... dat bij deze lijst hoort, of None."""
    i, v, tel = knip(lijst); m = re.search(r'data/(?:([vtp])/)?([^/]+)\.json$', rel)
    return None if not m else {None: {'gebied': i}, 'v': v, 't': tel, 'p': {m[2]: {'p': [r for r in PLAATSEN if r[0].lower().startswith(m[2])]}}}[m[1]].get(m[2])
PLAATSEN = [['London', 51.5074, -0.1278, 'gb', 0], ['Londen', 51.5074, -0.1278, 'gb', 0], ['Köln', 50.9384, 6.96, 'de', 0], ['Keulen', 50.9384, 6.96, 'de', 0], ['Funchal', 32.6497, -16.9084, 'pt', 0], ['Newport', 51.588, -2.998, 'gb', 1, 'Cardiff']]
STRAAT = {'type': 'weg', 'id': 'weg-1', 'weergavenaam': 'Kleverparkweg, Haarlem', 'centroide_ll': 'POINT(4.6300 52.3950)'}
CODE = {'type': 'weg', 'id': 'weg-2', 'weergavenaam': '<img src=x onerror=alert(1)>, Haarlem', 'centroide_ll': 'POINT(4.6310 52.3950)'}
VER = {'type': 'weg', 'id': 'weg-3', 'weergavenaam': 'Rue de Rivoli, Parijs', 'centroide_ll': 'POINT(2.35 48.85)'}


def afstand(a, b):
    r = math.radians; s = math.sin(r(b[0] - a[0]) / 2) ** 2 + math.cos(r(a[0])) * math.cos(r(b[0])) * math.sin(r(b[1] - a[1]) / 2) ** 2
    return 2 * 6371000 * math.asin(math.sqrt(s))
def richting(a, b):
    r = math.radians; y = math.sin(r(b[1] - a[1])) * math.cos(r(b[0]))
    x = math.cos(r(a[0])) * math.sin(r(b[0])) - math.sin(r(a[0])) * math.cos(r(b[0])) * math.cos(r(b[1] - a[1]))
    return (math.degrees(math.atan2(y, x)) + 360) % 360
def dichtst(p, soort='wc', n=1):
    k = [b for b in PLEKKEN if b[2] == soort and b[4].get('a') != 'customers']
    return sorted(k, key=lambda b: afstand(p, b))[:n]


def maak_tegel():
    """Grijze tegel met straten, 256x256. Bewust zonder felle kleuren: dan vallen de spelden op."""
    rijen = b''.join(b'\0' + bytes(v for x in range(256) for v in ((250, 250, 250) if x % 64 < 7 or y % 64 < 7 else (226, 226, 222))) for y in range(256))
    stuk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    return b'\x89PNG\r\n\x1a\n' + stuk(b'IHDR', struct.pack('>IIBBBBB', 256, 256, 8, 2, 0, 0, 0)) + stuk(b'IDAT', zlib.compress(rijen, 9)) + stuk(b'IEND', b'')
TEGEL = maak_tegel()


# ---------- site klaarzetten zoals de workflow dat doet ----------
def bouw(repo, doel):
    """Voert de bouwstap uit .github/workflows uit op een kopie. Zo test je precies wat online komt."""
    kopie = Path(doel) / 'repo'
    shutil.copytree(repo, kopie, ignore=shutil.ignore_patterns('.git', 'node_modules', 'uitvoer', '__pycache__', '_site', 'data' if not (Path(repo) / 'data').is_dir() else ' '))
    if (kopie / 'scripts/bouw.mjs').is_file():
        u = subprocess.run(['node', 'scripts/bouw.mjs', '_site'], cwd=kopie, capture_output=True, text=True, timeout=90)
        if u.returncode: raise RuntimeError('bouwen mislukt: ' + (u.stderr + u.stdout)[-600:])
        return kopie / '_site'
    for w in sorted((kopie / '.github/workflows').glob('*.y*ml')):
        regels = w.read_text().splitlines()
        for i, r in enumerate(regels):
            m = re.match(r'(\s*)(?:- )?run: \|', r)
            if not m: continue
            blok = []
            for s in regels[i + 1:]:
                if s.strip() and len(s) - len(s.lstrip()) <= len(m[1]) + (2 if '- ' in r else 0): break
                blok.append(s.strip())
            if any('_site' in s for s in blok):
                u = subprocess.run(['bash', '-e', '-c', '\n'.join(blok)], cwd=kopie, capture_output=True, text=True, timeout=60)
                if u.returncode: raise RuntimeError('bouwstap van de workflow mislukt: ' + u.stderr[-400:])
                return kopie / '_site'
    raise RuntimeError('geen bouwstap met _site gevonden in .github/workflows')


class Server:
    """Eigen server op een vrije poort. Kent Range (nodig voor grote kaartbestanden) en onthoudt 404's."""
    def __init__(self, map_):
        self.mist = mist = []
        class H(http.server.SimpleHTTPRequestHandler):
            protocol_version = 'HTTP/1.1'
            extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.mjs': 'text/javascript', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.json': 'application/json', '.pbf': 'application/x-protobuf'}
            def log_message(s, *a): pass
            def do_GET(s):
                pad = unquote(urlparse(s.path).path)
                if pad == '/favicon.ico': return s.stuur(204, b'')
                f = None
                if pad.startswith(BASIS):
                    rel = pad[len(BASIS):] or 'index.html'
                    for basis in (Path(map_), HIER):
                        if basis == HIER and not rel.startswith('data/'): continue   # tests/data vult ontbrekende databestanden aan
                        k = (basis / rel).resolve()
                        if k.is_dir(): k = k / 'index.html'
                        if k.is_relative_to(basis.resolve()) and k.is_file(): f = k; break
                    if not f and rel.startswith('data/'):
                        x = gegeven(LIJST, rel)
                        if x: return s.stuur(200, json.dumps(x).encode(), 'application/json')
                if not f: mist.append(pad); return s.stuur(404, b'weg')
                d = f.read_bytes(); soort = s.guess_type(str(f)); m = re.match(r'bytes=(\d+)-(\d*)$', s.headers.get('Range', ''))
                if m and int(m[1]) < len(d):
                    a = int(m[1]); z = min(int(m[2] or len(d) - 1), len(d) - 1)
                    return s.stuur(206, d[a:z + 1], soort, {'Content-Range': f'bytes {a}-{z}/{len(d)}'})
                s.stuur(200, d, soort, {'Accept-Ranges': 'bytes'})
            do_HEAD = do_GET   # js/x-snel.js kijkt zo of er weer internet is
            def stuur(s, code, d, soort='text/plain', extra={}):
                try:
                    s.send_response(code); s.send_header('Content-Type', soort); s.send_header('Content-Length', str(len(d)))
                    for k, v in extra.items(): s.send_header(k, v)
                    s.end_headers()
                    if s.command != 'HEAD': s.wfile.write(d)
                except (BrokenPipeError, ConnectionResetError): pass
        class S(http.server.ThreadingHTTPServer):
            daemon_threads = True
            def handle_error(s, *a): pass
        self.s = S(('127.0.0.1', 0), H)
        self.poort = self.s.server_address[1]; self.url = f'http://127.0.0.1:{self.poort}{BASIS}'
        threading.Thread(target=self.s.serve_forever, kwargs={'poll_interval': .05}, daemon=True).start()
    def stop(self): self.s.shutdown(); self.s.server_close()


# ---------- in de pagina, voor alles anders ----------
STUBS = r"""(() => {
  window.__t = { open: [], share: [], copy: [], tril: 0 };
  window.open = (u) => { __t.open.push(String(u)); return null; };
  if (!%(geen_delen)s) Object.defineProperty(navigator, 'share', { configurable: true, value: async d => { __t.share.push({ ...d }); } });
  else Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { __t.copy.push(t); }, readText: async () => '' } });
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => { __t.tril++; return true; } });
})();"""
# Locatie die de test zelf bestuurt: __geo.geef(lat, lon, {accuracy, speed, heading}) of __geo.fout(code)
GEO = r"""(() => {
  const vraag = [], volg = new Map(); let nr = 0;
  const maak = (lat, lon, x = {}) => ({ timestamp: Date.now(), coords: { latitude: lat, longitude: lon, accuracy: 6, altitude: null, altitudeAccuracy: null, speed: null, heading: null, ...x } });
  window.__geo = { get vragen() { return vraag.length; }, get volgers() { return volg.size; },
    geef(lat, lon, x) { const p = maak(lat, lon, x); vraag.splice(0).forEach(v => v.ok(p)); volg.forEach(v => v.ok(p)); },
    fout(code) { const e = { code, message: 'test', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }; vraag.splice(0).forEach(v => v.no?.(e)); volg.forEach(v => v.no?.(e)); } };
  const geo = { getCurrentPosition(ok, no) { vraag.push({ ok, no }); }, watchPosition(ok, no) { volg.set(++nr, { ok, no }); return nr; }, clearWatch(i) { volg.delete(i); } };
  Object.defineProperty(Navigator.prototype, 'geolocation', { configurable: true, get: () => %(geo)s });
})();"""


class Fout(AssertionError): pass

class Proef:
    """Een test: opent pagina's, verzamelt fouten en ruimt op."""
    bekend_scherm, oud = [], set()
    def __init__(self, browser, server, naam):
        self.b, self.server, self.naam, self.fouten, self.ctx, self.paginas, self.mag = browser, server, naam, [], [], [], []
        self.mens = {'spots': [], 'votes': {}, 'vragen': [], 'fout': None}   # de nepdatabase; een proef mag hem vooraf vullen
        self.vast = []          # vastgehouden aanvragen (volgorde bepaalt de test)
        self.gemeld, self.let_op, self.gekeurd = set(), [], 0

    # --- controles
    def zeg(self, ok, tekst):
        if not ok and tekst not in self.fouten: self.fouten.append(tekst)
        return bool(ok)
    def gelijk(self, is_, moet, tekst): return self.zeg(is_ == moet, f'{tekst}: {is_!r}, verwacht {moet!r}')

    # --- pagina openen
    def open(self, w=390, h=760, geo=THUIS, eigen_geo=False, donker=False, ua=None, sw=False, data=LIJST, pdok=(STRAAT, CODE, VER), tegels=True,
             init='', hash_='', pad='', rustig=True, geen_delen=False, rand=None, klaar=True, server=None, opslag=None, nauwkeurig=6):
        """geo=None: geweigerd. eigen_geo: bestuur __geo. data: lijst, int (HTTP-code), str (letterlijk) of 'vast'. pdok: rij, int, str of 'vast'."""
        server = server or self.server; g_ok = geo and not eigen_geo
        c = self.b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, has_touch=True, is_mobile=True, locale='nl-NL', timezone_id='Europe/Amsterdam',
            color_scheme='dark' if donker else 'light', reduced_motion='reduce' if rustig else 'no-preference', service_workers='allow' if sw else 'block',
            permissions=['geolocation', 'accelerometer', 'gyroscope', 'magnetometer'] if g_ok else [], **({'geolocation': {'latitude': geo[0], 'longitude': geo[1], 'accuracy': nauwkeurig}} if g_ok else {}), **({'user_agent': ua} if ua else {}))
        c.set_default_timeout(WACHT); self.ctx.append(c)
        c.add_init_script(STUBS % {'geen_delen': str(geen_delen).lower()})
        if eigen_geo: c.add_init_script(GEO % {'geo': 'undefined' if eigen_geo == 'geen' else 'geo'})
        opslag = {'pb_x_welkom': '{"gezien":true}', 'pb_v3': json.dumps({'view': [*THUIS, 16]}), **(opslag or {})}
        if opslag: c.add_init_script(f"try {{ if (!sessionStorage.getItem('__o')) {{ sessionStorage.setItem('__o', 1); for (const [k, v] of Object.entries({json.dumps(opslag)})) localStorage.setItem(k, v); }} }} catch {{}}")
        if init: c.add_init_script(init)
        p = c.new_page(); p.pb = dict(w=w, h=h, boven=0, onder=0, naam=f'{w}x{h}' + (' donker' if donker else ''))
        eigen = {'data': data, 'pdok': pdok, 'tegels': tegels}; p.nep = eigen

        def antwoord(r, x, vorm=lambda x: x):
            if x == 'vast': self.vast.append(r); return
            if x == 'weg': return r.abort()
            if isinstance(x, int): return r.fulfill(status=x, body='fout', headers=CORS)
            if isinstance(x, str): return r.fulfill(body=x, content_type='application/json', headers=CORS)
            return r.fulfill(json=vorm(x), headers=CORS)
        def route(r):
            u = r.request.url; d = urlparse(u)
            try:
                if d.hostname == '127.0.0.1':
                    if '/data/' in d.path and not sw:
                        x = eigen['data']; g = gegeven(x if isinstance(x, dict) else LIJST, d.path)
                        if d.path.endswith('/gebied.json'): return antwoord(r, g if isinstance(x, dict) else x)
                        return antwoord(r, 404 if g is None else g) if eigen.get('vak') is None or '/data/v/' not in d.path else antwoord(r, eigen['vak'])
                    return r.continue_()
                if d.scheme in ('data', 'blob'): return r.continue_()
                if d.hostname not in DIENSTEN: self.zeg(False, f'onbekende dienst gebruikt: {d.scheme}://{d.hostname} ({r.request.resource_type})')
                if 'supabase' in d.hostname:
                    if r.request.method == 'OPTIONS': return r.fulfill(status=204, headers={**CORS, 'Access-Control-Allow-Headers': '*'})
                    if '/auth/v1/' in d.path: return self.nepinlog(r, d)
                    if d.path == '/functions/v1/account': return self.nepaccount(r, json.loads(r.request.post_data))
                    if d.path == '/functions/v1/betaal':
                        m = self.mens; b = json.loads(r.request.post_data); w = m.get('winkel', {'koop': False, 'test': False}); m['kassa'] = m.get('kassa', []) + [b]
                        if b['actie'] == 'stand': return r.fulfill(json=w, headers=CORS)
                        if r.request.headers.get('authorization') != 'Bearer sleutel': return r.fulfill(status=401, json={'fout': 'NIET_INGELOGD'}, headers=CORS)
                        if b['actie'] == 'koop': return r.fulfill(json={'link': m.get('kassalink', 'https://checkout.creem.io/x')}, headers=CORS)
                        m['plus'] = m.get('plus') or m.get('betaald') == 'betaald' and not w['test']; return r.fulfill(json={'stand': m.get('betaald'), 'test': w['test']}, headers=CORS)
                    return self.nepbank(r, d.path.rsplit('/', 1)[-1], json.loads(r.request.post_data or '{}'))
                if d.hostname == 'nominatim.openstreetmap.org': p.straat = parse_qs(d.query); return r.fulfill(json=[{'lat': '51.5145', 'lon': '-0.1444', 'name': 'Oxford Street', 'display_name': 'x', 'address': {'road': 'Oxford Street', 'city': 'Londen', 'country_code': 'gb'}}], headers=CORS)
                if d.hostname == 'api.pdok.nl':
                    p.vraag = parse_qs(d.query).get('q', [''])[0]
                    return antwoord(r, eigen['pdok'], lambda x: {'response': {'numFound': len(x), 'start': 0, 'docs': list(x)}})
                if r.request.resource_type == 'image' or re.search(r'\.(png|jpe?g|webp)$', d.path): return r.fulfill(body=TEGEL, content_type='image/png', headers=CORS) if eigen['tegels'] else r.fulfill(status=503, body='', headers=CORS)
                if d.path.endswith(('.pbf', '.mvt')): return r.fulfill(body=b'', content_type='application/x-protobuf', headers=CORS)
                if 'openfreemap' in d.hostname: return r.fulfill(json={'tilejson': '3.0.0', 'tiles': [f'https://{d.hostname}/planet/nep/{{z}}/{{x}}/{{y}}.pbf'], 'minzoom': 0, 'maxzoom': 14, 'vector_layers': []}, headers=CORS)
                return r.fulfill(json={}, headers=CORS)
            except Exception as e:
                if 'closed' not in str(e) and 'handled' not in str(e): raise
        c.route('**/*', route)
        c.on('page', lambda q: self.luister(q))
        self.luister(p)
        if rand:
            p.pb.update(boven=rand[0], onder=rand[1]); cdp = c.new_cdp_session(p); cdp.send('Emulation.setSafeAreaInsetsOverride', {'insets': {'top': rand[0], 'bottom': rand[1], 'topMax': rand[0], 'bottomMax': rand[1]}})
        p.goto(server.url + pad + hash_, wait_until='load')
        if klaar and not pad:
            p.evaluate("Promise.race([PBApp.ready.then(() => 1), new Promise((_, no) => setTimeout(() => no(new Error('PBApp.ready komt niet')), %d))])" % WACHT)
            p.evaluate('PBApp.map.mooi')
            self.welkom(p)
        return p
    def nepinlog(self, r, d):
        """Doet Supabase Auth na: instellingen, omweg via Google, sleutel ophalen en uitloggen."""
        m = self.mens; q = parse_qs(d.query); m['inlog'] = m.get('inlog', []) + [d.path.rsplit('/', 1)[-1]]
        if d.path.endswith('/settings'): return r.fulfill(json={'external': {'google': m.get('google', False)}}, headers=CORS)
        if d.path.endswith('/authorize'): m['pkce'] = q['code_challenge'][0]; return r.fulfill(status=302, headers={'Location': q['redirect_to'][0] + ('?error=access_denied' if m.get('weiger') else '?code=abc')})
        if d.path.endswith('/token'):
            b = json.loads(r.request.post_data)
            if q.get('grant_type') == ['password']:
                naam = b['email'].removesuffix('@gebruiker.binloo.invalid'); n = m.get('namen', {}).get(naam)
                if not n or n['ww'] != b['password']: return r.fulfill(status=400, json={'error_code': 'invalid_credentials'}, headers=CORS)
                return r.fulfill(json={'access_token': 'sleutel', 'refresh_token': 'verder', 'expires_in': 3600, 'user': {'id': 'n-' + naam, 'email': b['email'], 'user_metadata': {}}}, headers=CORS)
            if 'auth_code' in b and base64.urlsafe_b64encode(hashlib.sha256(b['code_verifier'].encode()).digest()).rstrip(b'=').decode() != m['pkce']: return r.fulfill(status=400, json={}, headers=CORS)
            return r.fulfill(json={'access_token': 'sleutel', 'refresh_token': 'verder', 'expires_in': 3600, 'user': {'id': 'u1', 'email': 'test@voorbeeld.nl', 'user_metadata': {'full_name': 'Test Persoon'}}}, headers=CORS)
        return r.fulfill(status=204, headers=CORS)
    def nepaccount(self, r, b):
        """Doet supabase/functions/account na, zonder limieten. mens['dienst'] = False: de dienst staat nog niet aan. mens['zondercode']: de code komt niet aan."""
        m = self.mens; namen = m.setdefault('namen', {}); m['dienstvragen'] = m.get('dienstvragen', []) + [b['actie']]
        if not m.get('dienst', True): return r.fulfill(status=404, json={'code': 'NOT_FOUND'}, headers=CORS)
        mis = lambda c, s=400: r.fulfill(status=s, json={'fout': c}, headers=CORS); actie, naam = b['actie'], str(b.get('naam', '')).strip().lower(); m['teller'] = m.get('teller', 0) + 1
        code = f'AB2CD-EF3GH-JK4MN-{m["teller"]:05d}'; geef = lambda: r.fulfill(json={'naam': naam, 'code': None if m.get('zondercode') else code}, headers=CORS)
        if actie == 'maak':
            if naam in namen: return mis('NAAM_BEZET', 409)
            if b['wachtwoord'] == 'wachtwoord123': return mis('WACHTWOORD_ZWAK')
            namen[naam] = {'ww': b['wachtwoord'], 'code': code}; return geef()
        if actie == 'herstel':
            schoon = lambda c: re.sub('[^a-z0-9]', '', c.lower())
            if naam not in namen or schoon(namen[naam]['code']) != schoon(b['code']): return mis('HERSTEL_FOUT')
            namen[naam] = {'ww': b['wachtwoord'], 'code': code}; return geef()
        if actie in ('wachtwoord', 'code'):
            if r.request.headers.get('authorization') != 'Bearer sleutel': return mis('NIET_INGELOGD', 401)
            naam = next(iter(namen))   # de proeven gebruiken een account tegelijk
            if actie == 'wachtwoord': namen[naam]['ww'] = b['wachtwoord']; return r.fulfill(json={'naam': naam}, headers=CORS)
            namen[naam]['code'] = code; return r.fulfill(json={'naam': naam, 'code': code}, headers=CORS)
        return mis('VERZOEK_ONGELDIG')
    def nepbank(self, r, naam, a):
        """Doet de functies uit database/schema.sql na, zonder de limieten."""
        m = self.mens; m['vragen'].append((naam, a)); klaar = lambda x=None: r.fulfill(json=x, headers=CORS); mis = lambda c: r.fulfill(status=400, json={'message': c}, headers=CORS)
        if m['fout'] and naam != 'binloo_area': return mis(m['fout'])
        in_nl = r.request.headers.get('authorization') == 'Bearer sleutel'
        if naam == 'binloo_plus': return klaar(m.get('plus', False)) if in_nl else mis('NIET_INGELOGD')
        if naam == 'binloo_tel': m.setdefault('tel', []).append(a['p_bron']); return klaar()
        if naam == 'binloo_instel': return klaar(m.get('instel', {}))
        if m.get('traag') and naam in ('binloo_ster', 'binloo_aanvul'): time.sleep(m['traag'])
        if naam == 'binloo_account_baas_zet' and m.get('baas'): m.setdefault('instel', {})[a['p_wat']] = a['p_waarde']; return klaar(m['instel'])
        if naam == 'binloo_account_baas_erbij' and m.get('baas'): m['spots'].append({'id': 900, 'type': a['p_type'], 'lat': a['p_lat'], 'lon': a['p_lon'], 'ok': True, 'd': None}); return klaar(900)
        if naam == 'binloo_account_baas': return klaar(m.get('baas', False)) if in_nl else mis('NIET_INGELOGD')
        if naam.startswith('binloo_account_baas'):
            if not (in_nl and m.get('baas')): return mis('GEEN_BAAS')
            dicht = m.setdefault('dicht', {}); t = a.get('p_target')
            if naam.endswith('_stand'): return klaar({'accounts': 2, 'plus': 1, 'verkocht': 0, 'groepen': 0, 'sterren': 1, 'toegevoegd': 0, 'bezoek': [{'b': 'tiktok', 'v': 4, 'w': 9, 'm': 21}, {'b': 'plus-bekeken', 'v': 1, 'w': 2, 'm': 3}], 'nieuw': [], 'kapot': [], 'weg': [], 'beoordeeld': [{'t': 'node/2', 'g': 1.0, 'n': 1, 'lat': 52.380491, 'lon': 4.637389, 'on': '2026-12-27'}],
                                                       'verborgen': [{'t': k, 'naam': w[0], 'lat': w[1], 'lon': w[2], 'on': '2026-12-27'} for k, w in dicht.items()]})
            if a['p_wat'] == 'verberg': dicht[t] = (a['p_naam'], a['p_lat'], a['p_lon'])
            elif a['p_wat'] == 'toon': dicht.pop(t, None)
            elif a['p_wat'] == 'sterren': m.setdefault('sterren', {}).pop(t, None)
            return klaar()
        if naam.startswith('binloo_groep'):
            g = m.get('groep'); d = a['p_device']; nu = __import__('datetime').datetime.now(__import__('datetime').timezone.utc)
            if naam == 'binloo_groep_maak':
                if a['p_uren'] > 24 and not (in_nl and m.get('plus')): return mis('GEEN_PLUS')
                g = m['groep'] = {'code': 'ABCD2345', 'uren': a['p_uren'], 'maker': d, 'punt': None, 'leden': [{'d': d, 'naam': a['p_naam']}]}
            if naam == 'binloo_groep_erbij':
                if not g or a['p_code'].upper().replace(' ', '') != g['code']: return klaar({'fout': 'GROEP_WEG'})
                g['leden'].append({'d': d, 'naam': a['p_naam']})
            if naam == 'binloo_groep_uit':
                if g: g['leden'] = [x for x in g['leden'] if x['d'] != d]
                if a.get('p_alles'): m['groep'] = None
                return klaar()
            ik = next((x for x in g['leden'] if x['d'] == d), None) if g else None
            if not ik: return klaar(None)
            if naam == 'binloo_groep_punt': g['punt'] = {'lat': a['p_lat'], 'lon': a['p_lon']} if a.get('p_lat') is not None else None
            if naam == 'binloo_groep' and a.get('p_stil'): ik['lat'] = None
            if naam == 'binloo_groep' and a.get('p_lat') is not None: ik.update(lat=a['p_lat'], lon=a['p_lon'], acc=a['p_accuracy'], gezien=nu.isoformat())
            return klaar({'code': g['code'], 'tot': (nu + __import__('datetime').timedelta(hours=g['uren'])).isoformat(), 'nu': nu.isoformat(), 'baas': g['maker'] == d, 'punt': g['punt'],
                          'leden': [{'nr': i, 'naam': x['naam'], 'ik': x['d'] == d, 'lat': x.get('lat'), 'lon': x.get('lon'), 'acc': x.get('acc'), 'gezien': x.get('gezien') and (x['gezien'] if isinstance(x['gezien'], str) else (nu - __import__('datetime').timedelta(seconds=x['gezien'])).isoformat())} for i, x in enumerate(g['leden'])]})
        if naam.startswith('binloo_account'):
            if r.request.headers.get('authorization') != 'Bearer sleutel': return mis('NIET_INGELOGD')
            if naam == 'binloo_account': return klaar(m.get('account'))
            if naam == 'binloo_account_save': m['account'] = a['p_data']
            if naam == 'binloo_account_delete': m['account'] = None; m['namen'] = {}
            return klaar()
        if naam == 'binloo_area':
            if m['fout'] == 'weg': return r.abort()
            in_ = lambda x: a['min_lat'] <= x['lat'] <= a['max_lat'] and a['min_lon'] <= x['lon'] <= a['max_lon']
            klaar_ = klaar; klaar = lambda x: klaar_({k: v for k, v in x.items() if not (m.get('oud') and k in ('sterren', 'infos'))})
            return klaar({'spots': [{k: s[k] for k in ('id', 'type', 'lat', 'lon', 'ok')} | {'mine': s['d'] == a['p_device'] and a['p_device'] is not None} for s in m['spots'] if in_(s)],
                          'votes': [{'t': t, 'er': sum(not g for g in v.values()), 'weg': sum(v.values()), 'on': '2026-12-20', 'mine': None if a['p_device'] not in v else 'weg' if v[a['p_device']] else 'er'} for t, v in m['votes'].items()],
                          'reports': [{'t': t, 'vol': list(v.values()).count('vol'), 'kapot': list(v.values()).count('kapot'), 'on': __import__('datetime').date.today().isoformat(), 'mine': v.get(a['p_device'])} for t, v in m.setdefault('meld', {}).items()],
                          'sterren': [{'t': t, 'g': round(sum(v.values()) / len(v), 1), 'n': len(v), 'mijn': v.get(a['p_device'])} for t, v in m.setdefault('sterren', {}).items() if v],
                          'dicht': [{'t': t} for t in m.get('dicht', {})],
                          'infos': [{'t': t, **list(v.values())[-1], 'n': len(v), 'mijn': v.get(a['p_device'])} for t, v in m.setdefault('infos', {}).items()]})
        if naam == 'binloo_add': m['spots'].append({'id': 100 + len(m['spots']), 'type': a['p_type'], 'lat': a['p_lat'], 'lon': a['p_lon'], 'ok': False, 'd': a['p_device']}); return klaar(m['spots'][-1]['id'])
        s = next((s for s in m['spots'] if s['id'] == a.get('p_id')), None)
        if naam == 'binloo_confirm': s['ok'] = True
        if naam == 'binloo_remove': m['spots'].remove(s)
        if naam == 'binloo_report':
            if a['p_kind'] == 'goed': m['meld'].pop(a['p_target'], None)
            else: m['meld'].setdefault(a['p_target'], {})[a['p_device']] = a['p_kind']
        if naam == 'binloo_ster':
            w = m.setdefault('sterren', {}).setdefault(a['p_target'], {}); w.pop(a['p_device'], None)
            if a['p_ster']: w[a['p_device']] = a['p_ster']
        if naam == 'binloo_aanvul': m.setdefault('infos', {}).setdefault(a['p_target'], {})[a['p_device']] = {'voor': a['p_voor'], 'prijs': a['p_prijs'], 'open': a['p_open'], **({'baas': True} if in_nl and m.get('baas') else {})}
        if naam == 'binloo_vote': m['votes'].setdefault(a['p_target'], {})[a['p_device']] = a['p_gone']
        return klaar()
    def luister(self, p):
        if p in self.paginas: return
        self.paginas.append(p)
        p.on('pageerror', lambda e: self.log('JavaScript-fout: ' + str(e)[:300]))
        p.on('console', lambda m: self.log(f'console: {m.text[:300]}' + (f' ({m.location.get("url", "")[:90]})' if 'Failed to load' in m.text else '')) if m.type == 'error' and not re.search(r'supabase\.co/(functions/v1/account|auth/v1/token\?grant_type=password)$', m.location.get('url', '')) else None)   # deze twee geven gewoon een foutcode bij een verkeerd wachtwoord
        def dia(d):
            if d.type == 'alert': self.log('alert-venster: ' + d.message[:100])
            d.dismiss()
        p.on('dialog', dia)
    def log(self, t):
        if not any(re.search(m, t) for m in self.mag): self.zeg(False, t)
    def welkom(self, p):
        """Een eventueel welkomstvenster: eerst keuren, dan sluiten."""
        for _ in range(8):
            v = p.locator('dialog[open], [role=dialog]').filter(visible=True)
            if not v.count(): return
            if not self.gekeurd: self.keur(p, 'welkom')
            k = v.first.get_by_role('button', name=re.compile(r'sluit|rondkijken|overslaan|begrepen|aan de slag|niet nu|later|klaar|verder|volgende|begin|oké', re.I)).filter(visible=True)
            if not k.count(): return self.zeg(False, 'venster bij de start heeft geen knop om het te sluiten')
            k.first.click(); p.wait_for_timeout(80)

    def sluit_melding(self, p):
        """Sluit een losse melding die over de knoppen ligt."""
        p.wait_for_timeout(60); p.evaluate("[...document.querySelectorAll('button[aria-label^=Sluit]')].filter(b => b.checkVisibility() && !b.closest('#card,#view,#guide,#map,dialog,[role=dialog]')).forEach(b => b.click())"); p.wait_for_timeout(30)

    # --- hulpjes
    def keur(self, p, waar):
        self.gekeurd += 1
        for f in p.evaluate((HIER / 'keur.js').read_text(), {k: p.pb[k] for k in ('w', 'h', 'boven', 'onder')}):
            x = f'[{p.pb["naam"]}, {waar}] {f}'; bekend = [u for m, u in self.bekend_scherm if re.search(m, x)]
            if bekend: self.oud.update(bekend)
            elif f in self.gemeld: pass          # dezelfde fout op een volgend scherm: een keer noemen is genoeg
            else: self.gemeld.add(f); (self.let_op.append(x) if f.startswith('LET OP') else self.zeg(False, x))
    def wacht(self, p, js, tekst, arg=None, ms=None):
        # Zelf herhalen: wait_for_function gebruikt soms eval in de pagina en dat verbiedt onze CSP.
        eind = time.time() + (ms or WACHT) / 1000
        while True:
            try:
                if p.evaluate(js, arg): return True
            except Exception as e:
                if not re.search('context was destroyed|navigat', str(e)): raise
            if time.time() > eind: return self.zeg(False, tekst)
            p.wait_for_timeout(40)
    def lees(self, p, tekst, waar=None, ms=None):
        """Wacht tot deze tekst (regex) te lezen is."""
        return self.wacht(p, "t => new RegExp(t, 'i').test([...(document.body?.children || [])].filter(e => e.checkVisibility()).map(e => e.innerText).join('\\n'))", waar or f'tekst niet gezien: {tekst}', tekst, ms)
    def einde(self):
        for r in self.vast:
            try: r.abort()
            except Exception: pass
        for c in self.ctx:
            try: c.close()
            except Exception: pass
    def foto(self, map_):
        for i, p in enumerate(self.paginas):
            try: p.screenshot(path=str(Path(map_) / f'{self.naam}{"-" + str(i) if i else ""}.png'), timeout=4000)
            except Exception: pass
