import threading,http.server,os,json
from playwright.sync_api import sync_playwright
os.makedirs('foto',exist_ok=True)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a): pass
threading.Thread(target=http.server.ThreadingHTTPServer(('127.0.0.1',8000),H).serve_forever,daemon=True).start()
with sync_playwright() as pw:
    b=pw.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    for naam,schema,plek,q,klik in [('a','light',[52.3810,4.6370,17],'',0),('b','light',[52.3810,4.6370,15],'',0),('c','light',[52.3790,4.6300,18.6],'',0),('d','light',[52.36,4.64,13],'',0),('e','dark',[52.3810,4.6370,16],'',0),('f','light',[52.3810,4.6370,17],'&kaart=simpel',0),('g','light',[52.3810,4.6370,16],'',1),('h','light',[52.2,5.0,8],'',0)]:
        c=b.new_context(viewport={'width':390,'height':760},device_scale_factor=2,color_scheme=schema,locale='nl-NL',service_workers='block')
        c.add_init_script("localStorage.setItem('pb_v2',"+json.dumps(json.dumps({'hello':True,'view':plek,'log':[1700000000000]}))+");localStorage.setItem('pb_x_welkom',JSON.stringify({gezien:true,uitleg:true,tip:true}))")
        p=c.new_page(); p.on('console',lambda m:print(naam,m.type,m.text[:200]) if m.type in('error','warning') else None)
        p.goto('http://127.0.0.1:8000/index.html?taal=nl'+q); p.wait_for_timeout(9000)
        if klik: p.locator('#kiesrij .schakel button').nth(1).click(); p.wait_for_timeout(2500)
        print(naam,p.evaluate('PBApp.map.engine||"leaflet"'),p.evaluate('PBApp.map.getZoom()')); p.screenshot(path=f'foto/{naam}.png'); c.close()
    b.close()

import sys
with sync_playwright() as pw:
    try:
        b=pw.webkit.launch(); c=b.new_context(**{**pw.devices['iPhone 15'],'locale':'nl-NL'}); p=c.new_page()
        p.on('console',lambda m:print('i',m.type,m.text[:300])); p.on('pageerror',lambda e:print('i','fout',str(e)[:300])); p.on('requestfailed',lambda r:print('i','mislukt',r.url[:120],r.failure))
        p.add_init_script("localStorage.setItem('pb_v2',JSON.stringify({hello:true,view:[52.381,4.637,17],log:[1700000000000]}));localStorage.setItem('pb_x_welkom',JSON.stringify({gezien:true,uitleg:true,tip:true}))")
        p.goto(os.environ.get('SITE','http://127.0.0.1:8000/index.html')+'?taal=nl')
        for t in (2,6,10): p.wait_for_timeout(4000); print('i na',t,p.evaluate('PBApp.map.engine||"leaflet"'),p.evaluate("!!document.createElement('canvas').getContext('webgl2')"))
        p.screenshot(path='foto/i.png'); b.close()
    except Exception as e: print('i','stuk',str(e)[:500])
