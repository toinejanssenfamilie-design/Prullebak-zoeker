# Eigen muziek: warme piano, zachte bas en een klein ritme. Alles zelf gespeeld door dit script. 30,5 s, 112 tellen per minuut.
import numpy as np
from scipy.signal import fftconvolve,butter,lfilter
from scipy.io import wavfile
import json,sys
R=48000;D=float(sys.argv[1]);TIK=json.loads(sys.argv[2]);ER=json.loads(sys.argv[3]);N=int(R*D);B=np.zeros((N+R*6,2));Dr=np.zeros((N+R*6,2));rg=np.random.default_rng(5);hz=lambda n:440*2**((n-69)/12)
def noot(t,n,v,d=2.6):
    x=np.arange(int(R*d))/R;f=hz(n);y=0
    for h in range(1,10):
        fh=f*h*np.sqrt(1+.0004*h*h)
        if fh<10000:
            for dt in(-.35,.35):y=y+np.sin(2*np.pi*(fh+dt*h*.4)*x+rg.uniform(0,6))*np.exp(-x*(1.1+.6*h)*(f/260)**.4)/h**1.75
    y*=np.minimum(1,x/.005)*np.minimum(1,(d-x)/.3);k=np.exp(-x*75)*lfilter(*butter(2,900/R*2),rg.normal(size=len(x)))*.22
    p=np.clip((n-62)/45,-.32,.32);i=int(max(0,t+rg.uniform(-.009,.009))*R);z=(y+k)*v*rg.uniform(.9,1.08);z=z[:len(B)-i];B[i:i+len(z),0]+=z*np.sqrt((1-p)/2);B[i:i+len(z),1]+=z*np.sqrt((1+p)/2)
def slag(t,soort,v):
    i=int((t+rg.uniform(-.006,.006))*R)
    if soort=='voet':x=np.arange(int(.3*R))/R;z=np.sin(2*np.pi*(48*x+22*(1-np.exp(-x*32))/32*3.4))*np.exp(-x*13)
    elif soort=='knip':x=np.arange(int(.12*R))/R;z=lfilter(*butter(2,[1300/R*2,3800/R*2],'band'),rg.normal(size=len(x)))*np.exp(-x*48)*1.5
    else:x=np.arange(int(.05*R))/R;z=lfilter(*butter(2,6500/R*2,'high'),rg.normal(size=len(x)))*np.exp(-x*85)
    Dr[i:i+len(z)]+=(z*v)[:,None]*(np.array([.8,1.05]) if soort=='hi' else 1)
b=60/104
AK=[(41,[60,65,69,72]),(48,[60,64,67,72]),(45,[60,64,69,72]),(43,[59,62,67,74])]   # F C Am G
MEL=[(0,77),(1,76),(1.5,74),(2.5,72),(4,76),(5,79),(6,76),(8,72),(9,74),(9.5,76),(10.5,72),(12,74),(13,71),(14,74),(15,79)]
eind=D-3.2;m=0
while m*4*b<eind-.2:
    s=m*4*b;bas,tr=AK[m%4];vol=.62 if m<1 else 1.
    noot(s,bas,.30*vol,3);noot(s+2.5*b,bas+12,.15*vol,2)
    for q in range(8):
        if s+q*b/2<eind:noot(s+q*b/2,tr[(0,2,1,3,2,1,3,2)[q]],(.15 if q in(0,3,6) else .10)*vol,2)
    if m>=1:
        for q,v in((0,.62),(1.5,.35),(2.5,.5)):
            if s+q*b<eind:slag(s+q*b,'voet',v)
        for q in(1,3):
            if s+q*b<eind:slag(s+q*b,'knip',.34)
        for q in range(8):
            if s+q*b/2<eind:slag(s+q*b/2,'hi',.055 if q%2 else .032)
    m+=1
for r in range(1,8):
    for q,n in MEL:
        t=(r*16-12+q)*b
        if (r*16-12)*b<eind and t<eind:noot(t,n,.17 if r%2 else .15,2.4)
for i,n in enumerate((41,53,60,65,69,72,77)):noot(eind+i*.045,n,.24,4.5)
ir=rg.normal(size=(int(R*1.7),2))*np.exp(-np.arange(int(R*1.7))/R*4.2)[:,None];ir=lfilter(*butter(1,4200/R*2),ir,axis=0);ir/=np.sqrt((ir**2).sum(0))
nat=np.stack([fftconvolve(B[:,c]+.25*Dr[:,c],ir[:,c])[:len(B)] for c in(0,1)],1)
x=lfilter(*butter(2,6800/R*2),B,axis=0)+.26*nat+.8*Dr
for t0 in TIK:   # zachte tik van een vinger op glas
    t=np.arange(int(.05*R))/R;i=int(t0*R);x[i:i+len(t)]+=((np.sin(2*np.pi*1150*t)*.5+np.sin(2*np.pi*310*t))*np.exp(-t*130)*.20)[:,None]
for t0 in ER:    # 'je bent er': twee klokjes
    for k,n in enumerate((84,88)):
        t=np.arange(int(1.1*R))/R;i=int((t0+k*.09)*R);z=np.sin(2*np.pi*hz(n)*t)*np.exp(-t*6)*.12;x[i:i+len(z)]+=z[:len(x)-i,None]
x=x[:N]*np.minimum(1,(D-np.arange(N)/R)/1.0)[:,None];x=np.tanh(x/np.percentile(abs(x),99.95)*1.1)*.82
wavfile.write('/tmp/pf/muziek.wav',R,(x*32767).astype(np.int16))
