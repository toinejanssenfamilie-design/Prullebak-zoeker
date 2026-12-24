import re
from playwright.sync_api import sync_playwright
U='https://toinejanssenfamilie-design.github.io/Prullebak-zoeker/'
with sync_playwright() as pw:
    b=pw.webkit.launch(); d=dict(pw.devices['iPhone 15']); d.pop('default_browser_type',None)
    c=b.new_context(**d,locale='nl-NL',timezone_id='Europe/Amsterdam',geolocation={'latitude':52.3922,'longitude':4.6300,'accuracy':8},permissions=['geolocation'])
    p=c.new_page(); p.on('pageerror',lambda e:print('T FOUT',str(e)[:200])); p.goto(U); p.wait_for_timeout(4000); p.get_by_text('Eerst rondkijken').click()
    z="()=>[document.querySelector('#view').hidden,document.querySelector('#view h2')?.textContent,!!document.querySelector('canvas'),history.length,JSON.stringify(history.state)]"
    for n,w in enumerate([300,800,1500,2500,3500,5000,5000,5000,8000]):
        p.goto(U+f'?y={n}'); p.wait_for_timeout(w)
        if n in(6,7): p.locator('input[type=search]').first.fill('Grote Markt'); p.wait_for_timeout(1500); p.goto(U+f'?z={n}'); p.wait_for_timeout(w)
        p.evaluate("()=>{window.L0=[];for(const e of ['popstate','click','touchstart','hashchange'])addEventListener(e,x=>L0.push(e+':'+(x.target.id||x.target.className||'')+'@'+Math.round(performance.now())),true)}")
        try: p.locator('#kiesrij .chip').first.click(timeout=5000)
        except Exception as e: print('T',w,'KLIK MIS',str(e)[:200].replace('\n',' '))
        r=[]
        for t in(100,500,1500): p.wait_for_timeout(t); r.append(p.evaluate(z))
        print('T',w,r,p.evaluate('L0'))
    # looproute
    p.goto(U+'?w=1'); p.wait_for_timeout(6000)
    for x,f in [('dichtst',lambda:p.locator('#card .hoofd').first.click()),('loop',lambda:p.get_by_role('button',name=re.compile('Loop hierheen')).first.click()),('na',lambda:None)]:
        try: f()
        except Exception as e: print('T',x,str(e)[:150])
        p.wait_for_timeout(1500); p.screenshot(path=f'uit/{x}.jpg',type='jpeg',quality=75)
