import json,urllib.request as u
B='https://ppvwlsxonuybcopdvubd.supabase.co';K='sb_publishable_2QqXrFV77Yc1_z9xbkPFwQ_RaIAsygY';O='https://toinejanssenfamilie-design.github.io'
def v(p,d=None,o=O):
    q=u.Request(B+p,data=json.dumps(d).encode() if d is not None else None,headers={'apikey':K,'Content-Type':'application/json','Origin':o,'User-Agent':'Mozilla/5.0'})
    try: r=u.urlopen(q,timeout=30); s,t=r.status,r.read().decode()
    except u.HTTPError as e: s,t=e.code,e.read().decode()
    print('SERVER',p[:40],(d or {}).get('actie',''),s,t[:260])
F='/functions/v1/account'
v(F,{'actie':'bestaat'}); v(F,{'actie':'maak','naam':'proefje','wachtwoord':'kort'}); v(F,{'actie':'maak','naam':'x','wachtwoord':'eenlangwachtwoord'})
v(F,{'actie':'herstel','naam':'bestaatniet','wachtwoord':'eenlangwachtwoord','code':'00000-00000-00000-00000'}); v(F,{'actie':'wachtwoord','wachtwoord':'eenlangwachtwoord'}); v(F,{'actie':'bestaat'},'https://kwaad.example')
v('/auth/v1/token?grant_type=password',{'email':'bestaatniet@gebruiker.binloo.invalid','password':'eenlangwachtwoord'})
v('/auth/v1/settings'); v('/rest/v1/rpc/dienst_account_vrij',{'p_id':'00000000-0000-0000-0000-000000000000'})
