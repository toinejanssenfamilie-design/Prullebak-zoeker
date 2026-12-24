import re,time
from playwright.sync_api import sync_playwright
U='https://toinejanssenfamilie-design.github.io/Prullebak-zoeker/'
def reeks(pw,naam,eng,donker):
    b=getattr(pw,eng).launch(args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'] if eng=='chromium' else [])
    d=dict(pw.devices['iPhone 15']); d.pop('default_browser_type',None)
    c=b.new_context(**d,locale='nl-NL',timezone_id='Europe/Amsterdam',geolocation={'latitude':52.3922,'longitude':4.6300,'accuracy':8},permissions=['geolocation'],color_scheme='dark' if donker else 'light')
    p=c.new_page(); p.on('console',lambda m:m.type=='error' and print(naam,'CONSOLE',m.text[:200])); p.on('pageerror',lambda e:print(naam,'FOUT',str(e)[:200])); n=[0]
    def foto(x):
        p.wait_for_timeout(1200); n[0]+=1; p.screenshot(path=f'uit/{naam}_{n[0]:02d}_{x}.jpg',type='jpeg',quality=75)
    def stap(x,f):
        try: f(); foto(x)
        except Exception as e: print(naam,x,'MIS',str(e)[:160].replace('\n',' '))
    t0=time.time(); p.goto(U); p.wait_for_timeout(700); p.screenshot(path=f'uit/{naam}_00_start.jpg',type='jpeg',quality=75); 
    try: p.wait_for_function("document.querySelector('canvas')",timeout=25000)
    except Exception: pass
    p.wait_for_timeout(5000); foto('kaart'); print(naam,'kaart na',round(time.time()-t0,1),p.evaluate("!!document.querySelector('canvas')"))
    tab=lambda x:lambda:p.locator('nav button',has_text=re.compile('^'+x)).click()
    v=p.locator('#view')
    stap('dichtstbij',lambda:p.get_by_role('button',name=re.compile('Dichtstbijzijnde')).first.click())
    stap('onderweg',lambda:p.get_by_role('button',name=re.compile('Loop hierheen')).first.click())
    p.goto(U+'?x=1'); p.wait_for_timeout(5000)
    stap('zoeken',lambda:(p.locator('input[type=search]').first.fill('Grote Markt Haarlem'),p.wait_for_timeout(1500)))
    p.goto(U+'?x=2'); p.wait_for_timeout(5000)
    stap('soortbak',lambda:p.locator('#kiesrij .chip').first.click()); stap('kaart_terug',tab('Kaart'))
    stap('toevoegen',lambda:p.locator('#bak-erbij').click())
    stap('dichtbij',tab('Dichtbij')); stap('afval',tab('Afvalhulp')); stap('meer',tab('Meer'))
    stap('account',lambda:p.locator('.xa-rij .item').first.click()); stap('account2',lambda:v.evaluate('e=>e.scrollBy(0,500)'))
    tab('Meer')(); p.wait_for_timeout(500)
    stap('instellingen',lambda:v.get_by_role('button',name=re.compile('^Instellingen')).first.click()); stap('instellingen2',lambda:v.evaluate('e=>e.scrollBy(0,650)')); stap('instellingen3',lambda:v.evaluate('e=>e.scrollBy(0,650)'))
    tab('Kaart')(); stap('toiletten',lambda:p.locator('#kiesrij .schakel button').nth(1).click()); stap('wc_kaartje',lambda:p.get_by_role('button',name=re.compile('Dichtstbijzijnde toilet')).first.click())
    p.wait_for_timeout(14000); foto('na_14s'); print(naam,'nog vloeiend',p.evaluate("!!document.querySelector('canvas')"))
    b.close()
with sync_playwright() as pw:
    reeks(pw,'ios','webkit',False); reeks(pw,'donker','webkit',True)
exec(open('server.py').read())
