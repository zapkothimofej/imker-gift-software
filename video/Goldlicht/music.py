"""Original 18 s cue. D major, 80 BPM. One 3-second bar per phrase."""
import numpy as np,wave
from scipy.signal import butter,sosfilt
sr=48000
rng=np.random.default_rng(413)
a=np.zeros((sr*18,2))
pi=np.pi
def put(start,x,pan=0):
 i=round(start*sr); x=x[:len(a)-i]; a[i:i+len(x)]+=x[:,None]*np.sqrt([1-pan,1+pan])
def line(d):return np.arange(int(d*sr))/sr
def note(at,midi,v,pan=0,base=False):
 t=line(3.4);freq=440*2**((midi-69)/12)
 y=0
 for h,volume in enumerate([1,.38,.16,.075,.037,.014],1):
  f=freq*h*(1+.0002*h*h)
  y+=volume*np.cos(2*pi*f*t+.22*h)*np.exp(-t*(1.9+.92*h if not base else .85+.62*h))
 attack=1-np.exp(-t*(155 if not base else 60))
 put(at,v*y*attack,pan)
def noise(t,freq,band='bandpass'):
 return sosfilt(butter(3,freq,band,fs=sr,output='sos'),rng.normal(size=len(t)))
def tick(at,v=.07):
 t=line(.1);put(at,v*(.55*np.sin(2*pi*(1160*t-1540*t*t))+noise(t,[900,5300]))*np.exp(-t*82),.12)
chords=[[38,57,62,66,69,76],[35,54,59,62,66,73],[31,55,59,62,69,74],[33,52,57,61,64,71],[31,55,59,62,69,76],[38,54,57,62,69,74]]
for i,ch in enumerate(chords):
 b=3*i
 note(b,ch[0],.136,0,True)
 for j,m in enumerate(ch[1:]):note(b+.045*j,m,.065+(.022 if j==3 else 0),(-1)**j*.32)
 if i==5:break
 for j,m in enumerate([ch[2],ch[4],ch[3],ch[2],ch[5]]):
  note(b+[.57,.76,1.51,1.885,2.26][j],m,.057 if j!=1 else .09,np.sin(j*3.7)*.4)
 for j in [0,.75,1.5,2.25]:
  t=line(.22)
  put(b+j,.065*np.sin(2*pi*(78*t+1.6*(1-np.exp(-48*t))))*np.exp(-t*23),0)
  put(b+j+.37,noise(t,[5500,10700])*.021*np.exp(-45*t),-.43)
for b,seq in [(0,[78,76,74]),(3,[73,74,78]),(6,[79,78,74]),(9,[76,73,71]),(12,[71,74,76]),(15,[78,76,74])]:
 for n,m in enumerate(seq):note(b+[.36,1.105,1.49][n],m,[.056,.046,.069][n],.15)
for time in [3.53,4.35,7.24,10.12,11.51,15.31]:tick(time)
for when in [3,6.65,10.96,14.96]:
 t=line(.54);put(when-.16,noise(t,[180,2000])*.042*np.exp(-((t-.24)/.124)**2),-.2)
for start,duration,gain in [(0,3.54,.038),(10.45,2.13,.019),(15,2.89,.021)]:
 t=line(duration);u=t/duration
 f=205+9*np.sin(t*21)+23*np.cos(pi*u)+4*np.cos(t*46)
 ph=np.cumsum(f)*2*pi/sr
 buzz=sum(np.sin(ph*k+.12*k)/k**1.25 for k in range(1,8))*gain*np.sin(u*pi)**2
 for j in range(2):a[int(sr*start):int(sr*start)+len(t),j]+=buzz*np.sqrt(.25+1.5*(u if j else 1-u))
for j in range(2):
 t=line(18);a[:,j]+=.022*noise(t,[290,1350])*(.75+.16*np.sin(2.2*t+j))
for when in [.27,.48,5.88,12.76,13.04,16.57]:
 t=line(.19);put(when,.012*np.sin(2*pi*(2100*t+340*t*t+18*np.sin(t*24)))*np.sin(pi*t/.19)**2,.66)
src=a.copy()
for i,delay in enumerate([.043,.061,.118,.185,.282,.38,.56]):
 d=int(delay*sr);a[d:]+=src[:-d,::-1]*.135*.83**i
a*=np.clip(line(18)*20,0,1)[:,None]*np.clip((18-line(18))/.84,0,1)[:,None]**2
with wave.open('gold.wav','wb') as out:
 out.setparams((2,2,sr,0,'NONE','NONE'))
 out.writeframes((np.tanh(a*1.72)*29500).astype('<i2').tobytes())
