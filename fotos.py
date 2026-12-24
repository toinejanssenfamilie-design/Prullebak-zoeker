import math,time
from playwright.sync_api import sync_playwright
U='https://toinejanssenfamilie-design.github.io/Prullebak-zoeker/'
A=(52.38165,4.63665)
with sync_playwright() as pw:
    b=pw.webkit.launch(); d=dict(pw.devices['iPhone 15']); d.pop('default_browser_type',None); d['viewport']={'width':393,'height':800}; d.pop('screen',None)
    c=b.new_context(**d,bypass_csp=True,locale='nl-NL',timezone_id='Europe/Amsterdam',geolocation={'latitude':A[0],'longitude':A[1],'accuracy':5},permissions=['geolocation'])
    c.add_init_script("""Object.defineProperty(navigator,'standalone',{value:true});localStorage.setItem('pb_x_welkom','{"gezien":true,"uitleg":true,"tip":true}');
      const s=()=>{const e=document.createElement('style');e.textContent=':root{--letter:"Inter"!important;--kopletter:"Inter"!important}#toast{display:none!important}';document.head.append(e)};document.addEventListener('DOMContentLoaded',s);""")
    p=c.new_page(); p.on('pageerror',lambda e:print('T FOUT',str(e)[:200]))
    f=lambda n:p.screenshot(path=f'uit/{n}.jpg',type='jpeg',quality=93)
    def kompas(g): p.evaluate("g=>{const e=new Event('deviceorientation');e.webkitCompassHeading=g;e.webkitCompassAccuracy=5;dispatchEvent(e)}",g)
    p.goto(U); p.wait_for_timeout(9000)
    p.locator('#locate').click(); p.wait_for_timeout(3500); f('kaart')
    print('T aantallen',p.evaluate("(()=>{const x=PBLijst.index;const o={};for(const k of ['straat','glas','papier','plastic','container','hond','wc','alles','wcvrij'])try{o[k]=PBLijst.total(k)}catch(e){o[k]=String(e)};return JSON.stringify(o)})()"))
    p.locator('#card .hoofd').first.click()
    for i in range(6): f(f'vind_{i}')
    p.wait_for_timeout(2500); f('kaartje')
    doel=p.evaluate("[PBApp.chosen.lat,PBApp.chosen.lon]"); print('T doel',doel,p.locator('#card').inner_text()[:80].replace('\n',' | '))
    p.get_by_role('button',name='Loop hierheen').first.click(); p.wait_for_timeout(1500)
    n=44; kx=math.cos(math.radians(A[0])); dy=(doel[0]-A[0])*111320; dx=(doel[1]-A[1])*111320*kx; az=math.degrees(math.atan2(dx,dy))%360; ln=math.hypot(dx,dy); print('T afstand',ln)
    s=max(ln,60); van=(doel[0]-dy/ln*s/111320,doel[1]-dx/ln*s/111320/kx)
    for i in range(n):
        t=i/(n-1); q=min(1,t/.9)*(1-2/s); c.set_geolocation({'latitude':van[0]+(doel[0]-van[0])*q,'longitude':van[1]+(doel[1]-van[1])*q,'accuracy':5})
        g=az+70*math.exp(-t*4)*math.cos(t*9)+6*math.sin(t*14); p.wait_for_timeout(160); kompas(g%360); p.wait_for_timeout(230); kompas((g+1.5)%360); p.wait_for_timeout(120); f(f'loop_{i:02d}')
    p.wait_for_timeout(1200); f('er'); print('T gids',p.locator('#guide').inner_text()[:120].replace('\n',' | '))
    p.goto(U+'?w=1'); p.wait_for_timeout(8000); p.locator('#kiesrij .schakel button').nth(1).click(); p.wait_for_timeout(1500); p.evaluate("PBApp.map.setView([52.3812,4.6366],15)"); p.wait_for_timeout(4000); f('wc_kaart')
    p.evaluate("document.querySelector('#kiesrij .schakel button').click()"); p.wait_for_timeout(800); p.evaluate("PBApp.map.setView([52.3812,4.6366],15.4)"); p.wait_for_timeout(4000); f('stad')
    p.evaluate("PBApp.map.setView([52.2,5.3],7)"); p.wait_for_timeout(4500); f('nl')
