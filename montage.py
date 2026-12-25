import cv2,numpy as np,subprocess,sys,json,math
from PIL import Image,ImageDraw,ImageFont
W,H,R=1080,1920,30; B=60/92
hx=lambda s:tuple(int(s[i:i+2],16) for i in(1,3,5))
PA,OR,RO,INK,WIT=map(hx,('#4033c7','#ff7a3d','#d6336c','#17152b','#ffffff')); L_PA,L_OR,L_RO,L_TE=map(hx,('#dcd8ff','#ffd9c4','#ffd3e0','#dcd8ff'))
cl=lambda q:max(0.,min(1.,q)); zacht=lambda q:(lambda x:x*x*(3-2*x))(cl(q)); uit=lambda q:1-(1-cl(q))**4
def veer(q): q=max(0,q); return 1-math.exp(-7*q)*math.cos(11*q)
F=lambda n,m:ImageFont.truetype(f'/usr/share/fonts/opentype/inter/InterDisplay-{n}.otf',m)
# --- beelden
CL={}; KL={}
def laad(n):
    w=1080; p=subprocess.Popen(['ffmpeg','-v','error','-i',f'uit/{n}.mp4','-vf','scale=1080:2344:flags=area','-f','rawvideo','-pix_fmt','bgr24','-'],stdout=subprocess.PIPE); CL[n]=[]
    while len(b:=p.stdout.read(1080*2344*3))==1080*2344*3: CL[n].append(cv2.imencode('.jpg',np.frombuffer(b,np.uint8).reshape(2344,1080,3),[1,96])[1])
def beeld(c,i): return cv2.imdecode(CL[c][max(0,min(i,len(CL[c])-1))],1)[...,::-1].copy()
M={}
for f in('wc','fiets','vrienden','land'):
    for m in json.load(open(f'uit/{f}.json')): M.setdefault(m['scene'],[]).append(m)
# --- tijdlijn: (clip, van, tot, seconden, tekst, nadruk, hoofdstuk)
T0=6*B+.55
# (clip, [(seconde, beeldje)...], tekst, hoofdstuk, zoom, waar in het scherm (0-1), zin 2 pas na)
SEG=[('wc',[(0,4),(1.5,20),(1.75,27),(2.8,62)],['Tik op','Toilet zoeken.'],0,1,.8),
 ('wc',[(0,62),(2.6,81)],['Dit toilet is','het dichtst bij jou.'],0,1.24,.74),
 ('wc',[(0,81),(1.1,82),(1.35,89),(1.9,106),(3.0,113),(4.3,163),(5.3,170)],['Tik op Meer info.','Tijden, prijs en adres.'],0,1.0,.5),
 ('wc',[(0,170),(1.1,173),(1.35,180),(5.0,263)],['Tik op Loop hierheen.','Volg de pijl.'],0,1,.5),
 ('wc',[(0,264),(1.7,300)],['Je bent er!'],0,1,.5),
 ('wc',[(0,322),(1.4,339),(1.65,346),(1.9,352),(3.1,390)],['Was het schoon?','Geef sterren.'],0,1.24,.78),
 ('fiets1',[(0,4),(1.6,16),(1.85,23),(2.7,42)],['Zet je fiets neer.','Tik op Plek onthouden.'],1,1,.8),
 ('fiets1',[(0,42),(1.2,43),(1.45,50),(2.1,68),(3.6,98)],['Kies Fiets.','Pinloo onthoudt de plek.'],1,1.0,.2),
 ('fiets2',[(0,4),(1.6,20),(1.85,27),(2.5,42)],['Wil je terug?','Tik op Naar mijn fiets.'],1,1,.8),
 ('fiets2',[(0,42),(2.9,108),(4.1,141)],['Volg de pijl','naar je fiets.'],1,1,.5),
 ('vrienden',[(0,104),(2.7,126)],['Maak een groep.','Stuur de link naar je vrienden.'],2,1.12,.5),
 ('vrienden',[(0,0),(3.1,84)],['Op de kaart zie je','waar iedereen is.'],2,1.2,.42),
 ('vrienden',[(0,126),(1.4,137),(1.65,144),(4.7,212)],['Tik op een vriend.','Volg de pijl.'],2,1,.4)]
t=T0; TL=[]
for c,kf,tekst,h,z,fy in SEG: TL.append(dict(a=t,d=kf[-1][0],c=c,kf=kf,tekst=tekst,h=h,z=z,fy=fy)); t+=kf[-1][0]
TE=t; EIND=TE+6.2; N=round(EIND*R)
def bron(S,u): return float(np.interp(u,[k[0] for k in S['kf']],[k[1] for k in S['kf']]))
def tikken():   # op welk moment komt de vinger neer, en waar
    uit=[]
    for S in TL:
        for m in M.get(S['c'],[]):
            n=m['n']
            if S['kf'][0][1]<=n<S['kf'][-1][1] and any(k[1]==n for k in S['kf']): uit.append((S,S['a']+[k[0] for k in S['kf'] if k[1]==n][0],m['x'],m['y']))
    return uit
# --- tekst: elk woord schuift van onder zijn regel omhoog
class Zin:
    def __init__(s,regels,nadruk,kleur,klem,t0,t1,x=76,y=128,m=92,mid=False):
        s.t0,s.t1=t0,t1; s.w=[]; k=0; f=F('ExtraBold',m)
        while max(f.getlength(r) for r in regels)>W-2*76: m-=2; f=F('ExtraBold',m)
        lh=round(m*1.14); s.lh=lh; y0=y+(0 if len(regels)>1 else lh//2)
        for j,r in enumerate(regels):
            px=x if not mid else (W-f.getlength(r))/2
            for wd in r.split(' '):
                b=Image.new('L',(int(f.getlength(wd))+24,int(m*1.35))); ImageDraw.Draw(b).text((8,int(m*.02)),wd,font=f,fill=255); s.w.append((np.array(b),int(px)-8,y0+j*lh,klem if j==nadruk else kleur,k)); px+=f.getlength(wd+' '); k+=1
    def teken(s,im,t):
        if not s.t0<=t<s.t1: return
        for a,x,y,kl,k in s.w:
            q=uit((t-s.t0-k*.045)/.42); r=cl((t-s.t1+.16)/.16); dy=int(round(a.shape[0]*(1-q)-26*r)); h,w=a.shape
            if q<=0: continue
            c=a[:h-dy] if dy>=0 else a[-dy:]; yy=y+dy if dy>=0 else y
            if c.shape[0]<2: continue
            c=c[:max(0,h-max(dy,0))]; al=(c.astype(np.uint16)*int(256*(1-r))>>8).astype(np.uint8); w=min(w,W-x); mix(im,al[:,:w],kl,x,yy)
def mix(im,al,kl,x,y):
    h,w=al.shape; y1=max(0,y);y2=min(H,y+h);x1=max(0,x);x2=min(W,x+w)
    if y2<=y1 or x2<=x1: return
    al=al[y1-y:y2-y,x1-x:x2-x]; roi=im[y1:y2,x1:x2]; a=cv2.merge([al]*3); im[y1:y2,x1:x2]=cv2.add(cv2.multiply(roi,255-a,scale=1/255),cv2.multiply(np.full_like(roi,kl),a,scale=1/255))
def plak(im,src,al,x,y):
    h,w=al.shape; y1=max(0,y);y2=min(H,y+h);x1=max(0,x);x2=min(W,x+w)
    if y2<=y1 or x2<=x1: return
    a=cv2.merge([al[y1-y:y2-y,x1-x:x2-x]]*3); s=src[y1-y:y2-y,x1-x:x2-x]; im[y1:y2,x1:x2]=cv2.add(cv2.multiply(im[y1:y2,x1:x2],255-a,scale=1/255),cv2.multiply(s,a,scale=1/255))
# --- de pin valt, veert en krijgt een schaduw
PIN={n:np.array(Image.open(n+'.png').convert('RGBA')) for n in('wc','fiets','vriend','logo')}
def pin(im,n,t,cx,voet,hoog,schaduw=60):
    if t<0: return
    val=cl(t/.2); y=voet-(1-val*val)*1500; na=max(0,t-.2); sq=1-.16*math.exp(-9*na)*math.cos(19*na) if na>0 else 1.06
    h=int(hoog*sq); w=int(hoog*760/960*(2-sq)); p=cv2.resize(PIN[n],(w,h),interpolation=cv2.INTER_AREA)
    s=np.zeros((90,460),np.uint8); cv2.ellipse(s,(230,45),(int(110*val+20),int(18*val+4)),0,0,360,int(schaduw*val),-1,cv2.LINE_AA); s=cv2.GaussianBlur(s,(0,0),7); mix(im,s,(10,6,40),cx-230,voet-45-int(hoog*.03))
    plak(im,p[...,:3],p[...,3],cx-w//2,int(y-h*46/48))
# --- telefoon
PW=736; PH=1596; RND=int(55*PW/393)
def rond(w,h,r):
    m=np.zeros((h,w),np.uint8); cv2.rectangle(m,(r,0),(w-r-1,h),255,-1); cv2.rectangle(m,(0,r),(w,h-r-1),255,-1)
    for a,b in((r,r),(w-r-1,r),(r,h-r-1),(w-r-1,h-r-1)): cv2.circle(m,(a,b),r,255,-1,cv2.LINE_AA)
    return m
KD=13; MS=rond(PW,PH,RND); MF=rond(PW+2*KD,PH+2*KD,RND+KD); SCH=cv2.GaussianBlur(cv2.copyMakeBorder(MF,140,140,140,140,cv2.BORDER_CONSTANT,value=0),(0,0),38); SCH=(SCH.astype(np.float32)*.34).astype(np.uint8)
fs=ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-SemiBold.otf',30)
fk=ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-SemiBold.otf',24)
def balk(gr,donker):
    scr=cv2.resize(gr[:135],(736,92),interpolation=cv2.INTER_AREA)   # klok, signaal en batterij, zoals op je eigen telefoon
    k=WIT if donker else INK; i=Image.fromarray(scr); d=ImageDraw.Draw(i); d.text((62,31),'14:20',font=fs,fill=k)
    for j in range(4): d.rounded_rectangle((576+j*9,56-6-j*5,582+j*9,56),2,fill=k)
    d.rounded_rectangle((632,36,676,57),6,outline=k,width=2); d.rounded_rectangle((636,40,664,53),3,fill=k); d.rounded_rectangle((678,43,681,50),1,fill=k); d.rounded_rectangle((PW//2-112,20,PW//2+112,83),32,fill=(0,0,0)); gr[:135]=cv2.resize(np.array(i),(1080,135),interpolation=cv2.INTER_CUBIC)
SW,SH=1080,2342; MB=rond(SW,SH,int(55*SW/393))
def seg(t):
    return next((S for S in reversed(TL) if S['a']<=t),TL[0])
def scherm(t):
    S=seg(t); n=bron(S,min(max(t-S['a'],0),S['d'])); i=int(round(n)); s=beeld(S['c'],i)
    s=s[:SH].copy()
    for T,tt,x,y in TIKKEN:
        if T is not S: continue
        X,Y=int(x*SW/393),int(y*SW/393); u=t-tt
        if -1.05<u<0:   # een ring om de knop: hier gaat het gebeuren
            for k in(0,.5):
                f=((u+1.05)/.75+k)%1; o=s.copy(); cv2.circle(o,(X,Y),int(118-58*f),WIT,13,cv2.LINE_AA); cv2.circle(o,(X,Y),int(118-58*f),OR,8,cv2.LINE_AA); al=math.sin(math.pi*f)*cl((u+1.05)*6); s=cv2.addWeighted(o,al,s,1-al,0)
        if -.12<u<.3:
            o=s.copy(); r=int(58-12*math.sin(cl((u+.12)/.3)*math.pi)); cv2.circle(o,(X,Y),r,INK,-1,cv2.LINE_AA); cv2.circle(o,(X,Y),r,WIT,5,cv2.LINE_AA); al=.6*cl((u+.12)*10)*(1-cl((u-.08)/.12)); s=cv2.addWeighted(o,al,s,1-al,0)
    balk(s,int(s[141,29].sum())<420); return s
def zoom(t):
    S=seg(t); i=TL.index(S); P=TL[i-1] if i else S; q=zacht((t-S['a']-.1)/.7) if P['h']==S['h'] else 1; z0,f0=(P['z'],P['fy']) if P['h']==S['h'] else (1,S['fy']); return z0+(S['z']-z0)*q,(f0*z0+(S['fy']*S['z']-f0*z0)*q)/(z0+(S['z']-z0)*q)
def telefoon(im,t,x,y,z,kant=0):
    s=scherm(t); zz,fy=zoom(t) if y<=441 else (1,.5); z=z*zz; w=int(PW*z)//2*2; h=int(PH*z); k=int(KD*z); y=int(y-(h-PH)*fy)
    sw,sh=int(SCH.shape[1]*z),int(SCH.shape[0]*z); mix(im,cv2.resize(SCH,(sw,sh)),(20,12,60),int(x-sw/2),int(y-140*z-k+34))
    f=cv2.resize(MF,(w+2*k,h+2*k),interpolation=cv2.INTER_AREA if z<=1 else cv2.INTER_LINEAR); mix(im,f,(18,17,26),int(x-w/2)-k,int(y)-k)
    plak(im,cv2.resize(s,(w,h),interpolation=cv2.INTER_AREA),cv2.resize(MB,(w,h),interpolation=cv2.INTER_AREA),int(x-w/2),int(y)); return zz
# --- hoofdstukken
HK=[(L_PA,PA,INK),(L_OR,hx('#c2410c'),INK),(L_RO,hx('#c2255c'),INK)]
VR=[('wc',PA,['Waar is hier','een wc?'],0),('fiets',OR,['Waar stond','mijn fiets?'],B*2),('vriend',RO,['Waar','zijn jullie?'],B*4)]
Z=[Zin(r,-1,WIT if n!='fiets' else INK,WIT,t0+.1,(t0+2*B if n!='vriend' else T0-.3),mid=True,y=1230,m=128) for n,_,r,t0 in VR]
for i,S in enumerate(TL):
    e=S['a']+S['d']; Z.append(Zin(S['tekst'],len(S['tekst'])-1,HK[S['h']][2],HK[S['h']][1],S['a']+.1,e,y=150))
Z+=[Zin(['Ruim 10.000 toiletten.','In heel Nederland.'],1,INK,PA,TE+.5,TE+3.3,y=170)]
LG=TE+3.3; Z+=[Zin(['Pinloo'],-1,WIT,WIT,LG+.35,99,mid=True,y=1060,m=210),Zin(['Vind het terug.'],-1,hx('#ffb48e'),WIT,LG+.65,99,mid=True,y=1352,m=78)]
def cirkel(im,kl,x,y,q):
    if q<=0: return
    r=q*2350; cv2.circle(im,(int(x),int(y)),int(r),kl,-1,cv2.LINE_AA)
fh=F('Bold',34)
def hoofd(im,h,t):   # bovenaan zie je waar je bent: toilet, fiets of vrienden
    d=Image.fromarray(im[56:120]); p=ImageDraw.Draw(d); x=76
    for k,n in enumerate(('Toilet','Fiets','Vrienden')):
        w=fh.getlength(n)+48; aan=k==h; p.rounded_rectangle((x,4,x+w,58),27,fill=HK[h][1] if aan else None); p.text((x+24,31),n,font=fh,fill=WIT if aan else tuple(int(a*.55+b*.45) for a,b in zip(INK,HK[h][0])),anchor='lm'); x+=w+(10 if aan else 0)
    im[56:120]=np.array(d)
def frame(n):
    t=n/R; im=np.empty((H,W,3),np.uint8)
    if t<T0:
        im[:]=PA
        for k,(nm,kl,_,t0) in enumerate(VR):
            if k and t>=t0-.0: cirkel(im,kl,W/2,1010,zacht((t-t0-.17)/.42))
        c=[k for k,v in enumerate(VR) if t>=v[3]][-1]; nm,_,_,t0=VR[c]
        if c and t-t0<.2:   # de vorige pin springt weg
            q=(t-t0)/.2; o=PIN[VR[c-1][0]]; hh=int(620*(1-q*.9)); ww=int(hh*760/960); p=cv2.resize(o,(ww,hh),interpolation=cv2.INTER_AREA); plak(im,p[...,:3],(p[...,3]*(1-q)).astype(np.uint8),W//2-ww//2,int(1010-hh*46/48))
        q=zacht((t-T0+.42)/.42)
        if q>0: cirkel(im,L_PA,W/2,1010,q)
        if t<T0-.12: pin(im,nm,t-t0,W//2,1010,620)
        if t>T0-.32: telefoon(im,T0,W/2,440+1500*(1-uit((t-T0+.32)/.75)),1)
    elif t<TE+.6:
        S=seg(t); i=TL.index(S); h=S['h']; im[:]=HK[h][0]; a=S['a']
        if i and TL[i-1]['h']!=h and t-a<.55: im[:]=HK[TL[i-1]['h']][0]; cirkel(im,HK[h][0],W/2,1000,zacht((t-a)/.55))
        y=440+1500*(1-uit((t-T0+.32)/.75))
        if t<TE:
            wis=i and TL[i-1]['h']!=h and t-a<.55; onder=im[:440].copy(); telefoon(im,t,W/2,y,1)
            if y<=441 and zoom(t)[0]>1.001 or i and TL[i-1]['z']>1 and t-a<.9: g=np.clip((np.arange(440)-385)/45.,0,1)[:,None,None]; im[:440]=(im[:440]*g+onder*(1-g)).astype(np.uint8)
            if not wis and y<=441: hoofd(im,h,t)
        else:   # het scherm groeit tot de hele film
            q=zacht((t-TE)/.6); g=beeld('land',int((t-TE)*R*.98)); w=int(PW+(W-PW)*q); hh=int(PH+(2344-PH)*q); yy=int(440+(-150-440)*q); r=max(1,int(RND*(1-q))); v=cv2.resize(g,(w,hh),interpolation=cv2.INTER_AREA)
            if q<.15: s=scherm(TE-.01); s=cv2.resize(s,(w,hh),interpolation=cv2.INTER_AREA); v=cv2.addWeighted(v,q/.15,s,1-q/.15,0)
            mix(im,rond(w+26,hh+26,r+13),(18,17,26),(W-w)//2-13,yy-13); plak(im,v,rond(w,hh,r),(W-w)//2,yy)
    else:
        g=beeld('land',int((t-TE)*R*.98)); im[:]=g[150:150+H]
    if TE+.1<t<LG+.5:   # licht vlak achter de tekst, zodat je hem goed leest
        q=zacht((t-TE-.1)/.4); g=np.clip(1.25-np.arange(H)/520.,0,1)**1.2*.94*q; g=(g*255).astype(np.uint8)[:560,None].repeat(W,1); mix(im,g,L_PA,0,0)
    if t>=LG:
        cirkel(im,PA,W/2,980,zacht((t-LG-.18)/.5)); pin(im,'logo',t-LG,W//2,980,560)
    for z in Z: z.teken(im,t)
    if t>TE+.6:
        d=Image.fromarray(im[H-70:H-24]); q=t<LG+.45; ImageDraw.Draw(d).text((W/2,20),'Kaart: © OpenStreetMap, OpenFreeMap',font=fk,fill=(70,66,110) if q else (178,170,245),anchor='mm'); im[H-70:H-24]=np.array(d)
    return im
if __name__=='__main__':
    for n in('wc','fiets1','fiets2','vrienden','land'): laad(n)
    TIKKEN=[(S,tt+.17,x,y) for S,tt,x,y in tikken()]; TIK=[round(x[1],3) for x in TIKKEN]; ER=[TL[4]['a']+.02,TL[9]['a']+2.9]
    print('duur',N/R,'TE',TE)
    if sys.argv[1]=='blad':
        ks=[float(x) for x in sys.argv[2].split(',')] if len(sys.argv)>2 else [.12,.35,.8,1.2,1.5,2.4,2.95,3.2,3.45]+[S['a']+x*S['d'] for S in TL for x in(.22,.42,.9)]+[TE+x for x in(.1,.3,.7,1.6,3,3.6,4,6)]
        o=[cv2.resize(frame(round(k*R)),(216,384),interpolation=cv2.INTER_AREA) for k in ks]; c=int(sys.argv[3]) if len(sys.argv)>3 else 12
        while len(o)%c: o.append(o[0]*0)
        Image.fromarray(np.vstack([np.hstack(o[i:i+c]) for i in range(0,len(o),c)])).save('blad.jpg',quality=88)
    else:
        subprocess.check_call([sys.executable,'muziek.py',str(N/R),json.dumps(TIK),json.dumps(ER)])
        p=subprocess.Popen(f'ffmpeg -y -v error -f rawvideo -pix_fmt rgb24 -s {W}x{H} -r {R} -i - -c:v libx264 -crf 17 -preset medium -vf scale=out_color_matrix=bt709:out_range=tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 -pix_fmt yuv420p beeld_.mp4'.split(),stdin=subprocess.PIPE)
        for n in range(N): p.stdin.write(frame(n).tobytes())
        p.stdin.close(); assert p.wait()==0; import os; os.rename('beeld_.mp4','beeld.mp4')
        subprocess.check_call('ffmpeg -y -v error -i beeld.mp4 -i muziek.wav -c:v copy -c:a aac -b:a 192k -ar 48000 -movflags +faststart -shortest film.mp4'.split())
