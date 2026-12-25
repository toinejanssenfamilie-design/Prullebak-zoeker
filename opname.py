import json,math,sys,subprocess,os,glob
from playwright.sync_api import sync_playwright
U='https://toinejanssenfamilie-design.github.io/Prullebak-zoeker/'
DEEL=sys.argv[1]; KX=math.cos(math.radians(52.38)); meta=[]
def plus(p,o,n): return (p[0]+n/111320,p[1]+o/111320/KX)
def tussen(a,b,q): return (a[0]+(b[0]-a[0])*q,a[1]+(b[1]-a[1])*q)
def meters(a,b): return math.hypot((b[0]-a[0])*111320,(b[1]-a[1])*111320*KX)
def richting(a,b): return math.degrees(math.atan2((b[1]-a[1])*KX,b[0]-a[0]))%360
zacht=lambda q:(lambda x:x*x*(3-2*x))(max(0,min(1,q)))
GROEP={'leden':[]}; STER=[]
def nep(r):
    n=r.request.url.split('/rpc/')[-1].split('?')[0]
    if n=='binloo_ster': STER.append(1)
    d={'binloo_area':{k:[] for k in ('spots','votes','reports','infos')}|{'sterren':[{'t':'node/6071805053','g':5,'n':1,'mijn':5}] if STER else []},'binloo_groep':GROEP if GROEP['leden'] else None}.get(n)
    r.fulfill(status=200,content_type='application/json',headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'},body=json.dumps(d))
def css(r):
    a=r.fetch(); r.fulfill(response=a,body=a.text().replace('env(safe-area-inset-top)','50px').replace('env(safe-area-inset-bottom)','22px'))
class Film:
    def __init__(s,b,pos,opslag={}):
        d=dict(s.pw_iphone); s.c=b.new_context(**d,bypass_csp=True,service_workers='block',locale='nl-NL',timezone_id='Europe/Amsterdam',geolocation={'latitude':pos[0],'longitude':pos[1],'accuracy':5},permissions=['geolocation'])
        o={'pb_x_welkom':'{"gezien":true,"uitleg":true,"tip":true}',**opslag}
        s.c.add_init_script("""Object.defineProperty(navigator,'standalone',{value:true});if(!sessionStorage.z){sessionStorage.z=1;const o=%s;for(const k in o)localStorage.setItem(k,o[k])}
          document.addEventListener('DOMContentLoaded',()=>{const e=document.createElement('style');e.textContent='body,button,input,textarea,select{font-family:"Inter"!important}:root{--letter:"Inter"!important;--kopletter:"Inter"!important}.kijkt{transition:none!important}*:focus,*:focus-visible{outline:none!important}::-webkit-scrollbar{display:none}#stage .leaflet-control-attribution,.maplibregl-ctrl-attrib{opacity:.0}';document.head.append(e)});"""%json.dumps(o))
        s.c.route('**/rest/v1/rpc/**',nep); s.c.route('**/*.css',css); s.c.clock.install(time='2026-12-22T14:20:00+01:00'); s.p=s.c.new_page(); s.p.on('pageerror',lambda e:print('T FOUT',str(e)[:200])); s.pos=pos; s.n=0; s.naam=None; s.gps=None
        s.p.goto(U); s.p.wait_for_timeout(7000)
    def zet(s,p): s.pos=p; s.c.set_geolocation({'latitude':p[0],'longitude':p[1],'accuracy':5})
    def kompas(s,g): s.p.evaluate("g=>{const e=new Event('deviceorientation');e.webkitCompassHeading=g;e.webkitCompassAccuracy=5;dispatchEvent(e)}",g%360)
    def scene(s,naam):
        s.naam=naam; s.n=0; os.makedirs('f/'+naam,exist_ok=True); s.p.clock.pause_at(s.p.evaluate('Date.now()')/1000+.4); s.p.wait_for_timeout(300)
    def stap(s,n=1,doe=None,wacht=0):
        for i in range(n):
            if doe: doe(i/max(1,n-1),i)
            s.p.evaluate("""()=>{for(const a of document.getAnimations()){if(a.__f)continue;a.__f=1;a.pause()}for(const a of document.getAnimations()){const e=a.effect?.getComputedTiming().endTime??0,t=(a.currentTime||0)+33.333;if(t>=e&&isFinite(e)){const k=a.onfinish;a.onfinish=null;try{a.finish()}catch{}try{k?.call(a,{})}catch{}}else a.currentTime=t}}""")
            s.p.clock.run_for(33 if s.n%3 else 34)
            if wacht: s.p.wait_for_timeout(wacht)
            s.p.screenshot(path=f'f/{s.naam}/{s.n:04d}.jpg',type='jpeg',quality=95); s.n+=1
    def tik(s,loc,na=7):   # de vinger komt neer, dan pas gebeurt het
        b=loc.bounding_box(); meta.append({'scene':s.naam,'n':s.n,'x':b['x']+b['width']/2,'y':b['y']+b['height']/2}); s.stap(na); loc.evaluate('e=>e.click()'); s.p.wait_for_timeout(120)
    def klaar(s):
        subprocess.check_call(f"ffmpeg -y -v error -framerate 30 -i f/{s.naam}/%04d.jpg -vf crop=1178:2556:0:0 -c:v libx264 -crf 13 -preset medium -pix_fmt yuv420p uit/{s.naam}.mp4",shell=True); print('T',s.naam,s.n)
        s.p.clock.resume()
    def loop(s,van,naar,n,kijk=0,eind=1.0,schud=55):
        az=richting(van,naar)
        def d(q,i):
            if i%2==0: s.zet(tussen(van,naar,zacht(q)*eind if q<1 else eind))
            s.kompas(az+schud*math.exp(-q*5)*math.cos(q*9)+4*math.sin(q*13))
        s.stap(n,d,40)
def knop(p,n,in_='body'): return p.locator(in_).get_by_role('button',name=n).locator('visible=true').first
def wc(b):
    f=Film(b,WC0,{'pb_x_route':'{"ok":true}'}); p=f.p; p.locator('#locate').click(); p.wait_for_timeout(4500)
    f.scene('wc'); f.stap(20); f.tik(p.locator('#card .hoofd').first); p.wait_for_timeout(500); f.stap(55,wacht=15)
    doel=tuple(p.evaluate('[PBApp.chosen.lat,PBApp.chosen.lon]')); f.tik(knop(p,'Meer info','#card')); f.stap(24)
    f.stap(50,lambda q,i:p.evaluate("y=>{document.querySelector('#view').scrollTop=y}",430*zacht(q))); f.stap(12); f.klaar()
    # route over de straten, op de kaart
    r=p.evaluate("""async([a,z])=>{const d=await(await fetch(`https://routing.openstreetmap.de/routed-foot/route/v1/foot/${a[1].toFixed(5)},${a[0].toFixed(5)};${z[1].toFixed(5)},${z[0].toFixed(5)}?overview=full&geometries=geojson&steps=true`)).json();return d.routes[0].geometry.coordinates}""",[list(WC0),list(doel)]); pad=[(y,x) for x,y in r]; print('T pad',len(pad),sum(meters(a,z) for a,z in zip(pad,pad[1:])))
    L=[0]
    for a,z in zip(pad,pad[1:]): L.append(L[-1]+meters(a,z))
    def op(s):
        s=max(0,min(L[-1],s)); k=next((i for i in range(1,len(L)) if L[i]>=s),len(L)-1); q=(s-L[k-1])/max(.01,L[k]-L[k-1]); return tussen(pad[k-1],pad[k],q),richting(pad[k-1],pad[k])
    kop=[op(0)[1]]
    def lopen(van,tot):
        def d(q,i):
            P,az=op(van+(tot-van)*q); kop[0]+=(((az-kop[0])%360+540)%360-180)*.16
            if i%2==0: f.zet(P)
            f.kompas(kop[0]+3*math.sin(i*.21))
        return d
    p.evaluate("PBApp.go('kaart')"); p.wait_for_timeout(1500); f.kompas(kop[0]); p.wait_for_timeout(500)
    f.scene('kaart'); f.stap(14); f.tik(knop(p,'Volg de kaart','#card')); p.wait_for_timeout(2500); f.stap(40,wacht=40); T=L[-1]
    f.stap(150,lopen(0,T*.62),45); f.stap(8); print('T kaart',p.locator('#guide').inner_text().replace('\n',' | '))
    f.tik(knop(p,'Volg de pijl','#guide')); f.stap(18,wacht=20); f.stap(85,lopen(T*.62,T),40); f.zet(doel); f.stap(45,wacht=15); print('T gids',p.locator('#guide').inner_text().replace('\n',' | '))
    f.tik(knop(p,'Ik ben er','#guide')); f.stap(22); s=p.locator('#card .ster-rij button').nth(4); print('T sterren',s.is_visible())
    f.tik(s); p.wait_for_timeout(400); f.stap(45); f.klaar()
def fiets(b):
    f=Film(b,FT); p=f.p; p.locator('#locate').click(); p.wait_for_timeout(4500)
    f.scene('fiets1'); f.stap(16); f.tik(knop(p,'Plek onthouden','#card')); f.stap(20); f.tik(knop(p,'Fiets','#view')); p.wait_for_timeout(500); f.stap(50); f.klaar()
    ver=plus(FT,210,-150); p.wait_for_timeout(22000); f.zet(ver); p.wait_for_timeout(1500); p.evaluate("PBApp.go('kaart');PBApp.home()"); p.wait_for_timeout(1200); p.evaluate("([a,b])=>PBApp.map.setView([(a[0]+b[0])/2-.0006,(a[1]+b[1])/2],16,{animate:false})",[list(FT),list(ver)]); p.wait_for_timeout(4500)
    f.scene('fiets2'); f.stap(20); f.tik(p.locator('.start-terug')); p.wait_for_timeout(300); f.loop(ver,FT,80); f.stap(35,wacht=10); f.klaar()
def vrienden(b):
    M=(52.38105,4.63665); L=[('Sam',plus(M,-95,70),plus(M,-40,30)),('Noor',plus(M,85,45),plus(M,60,-15)),('Daan',plus(M,30,-110),plus(M,25,-55))]
    def stand(q):
        nu=p0.evaluate('new Date().toISOString()') if p0 else '2026-12-22T13:20:00Z'
        GROEP.clear(); GROEP.update({'code':'FEST2345','tot':'2026-12-22T22:59:00Z','nu':nu,'baas':True,'punt':None,'leden':[{'nr':0,'naam':'Jij','ik':True,'lat':M[0],'lon':M[1],'acc':5,'gezien':nu}]+[{'nr':i+1,'naam':n,'ik':False,'lat':tussen(a,z,q)[0],'lon':tussen(a,z,q)[1],'acc':6,'gezien':nu} for i,(n,a,z) in enumerate(L)]})
    p0=None; stand(0); f=Film(b,M,{'pb_x_vrienden':'{"code":"FEST2345","naam":"Jij","deel":true}'}); p=f.p; p0=p; p.locator('#locate').click(); p.wait_for_timeout(3500)
    ha=lambda q:(stand(q),p.evaluate("document.dispatchEvent(new Event('visibilitychange'))"),p.wait_for_timeout(45))
    p.evaluate("([a,b])=>PBApp.map.setView([a-.0002,b],17.2,{animate:false})",list(M)); ha(0); p.wait_for_timeout(4000)
    f.scene('vrienden'); f.stap(10); f.stap(75,lambda q,i:ha(zacht(q)) if i%2==0 else None)
    f.tik(p.get_by_role('navigation').get_by_role('button',name='Vrienden')); p.wait_for_timeout(400); f.stap(45); print('T lijst',p.locator('#view').inner_text().replace('\n',' | ')[:200])
    f.tik(p.locator('#view button.item').first); p.wait_for_timeout(400); f.loop(M,L[0][2],70,eind=.86); f.klaar()
def land(b):
    f=Film(b,WC0); p=f.p; p.locator('#locate').click(); p.wait_for_timeout(3500)
    f.scene('erbij'); f.stap(10); f.tik(p.locator('#toilet-erbij')); f.stap(35); f.klaar()
    p.evaluate("PBApp.go('kaart')"); p.add_style_tag(content='#top,#bottom,#tabs,#toast{display:none!important}'); a=(52.3813,4.6366,15.5); z=(52.2,5.35,7.05)
    p.evaluate("PBApp.map.setView([52.3813,4.6366],15.5,{animate:false})"); p.wait_for_timeout(4000)
    def k(q,i):
        e=zacht(q); Z=a[2]+(z[2]-a[2])*e; w=(2**(a[2]-Z)-1)/(2**(a[2]-z[2])-1)
        p.evaluate("([x,y,z])=>PBApp.map.setView([x,y],z,{animate:false})",[a[0]+(z[0]-a[0])*w,a[1]+(z[1]-a[1])*w,Z])
    f.scene('land'); f.stap(6); f.stap(80,k,450); f.stap(40,wacht=60); f.klaar()
WC0=plus((52.381972,4.629455),170,-60); FT=(52.38125,4.63690)
with sync_playwright() as pw:
    b=pw.webkit.launch(); d=dict(pw.devices['iPhone 15']); d.pop('default_browser_type',None); d.pop('screen',None); d['viewport']={'width':393,'height':852}; Film.pw_iphone=d
    globals()[DEEL](b); json.dump(meta,open(f'uit/{DEEL}.json','w'))
