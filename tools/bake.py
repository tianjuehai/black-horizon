import numpy as np, os
from PIL import Image,ImageDraw, ImageFilter
from scipy.ndimage import map_coordinates, gaussian_filter, zoom
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'src'/'art';rng=np.random.default_rng(9427)
def save(name,data):
 Image.fromarray(np.uint8(np.clip(data,0,255))).save(root/(name+'.webp'),quality=94,method=4)
def ns(x,y,f,sy=1):
 a=rng.standard_normal((f,f)).astype('f');return map_coordinates(a,[y*f*sy,x*f],order=3,mode='grid-wrap')
def field(x,y,lo=4,hi=512,sy=1,gain=.72):
 out=0.;k=1
 while lo<=hi:out+=k*ns(x,y,lo,sy);lo*=2;k*=gain
 return out
N=1024;y,x=np.mgrid[:N,:N].astype('f')/N
def pbr(name,h,c,r,m,strength=1):
 ao=np.clip(1+(h-gaussian_filter(h,4,mode='wrap'))*.54,.27,1)
 a,b=[(np.roll(h,1,i)-np.roll(h,-1,i))*strength for i in (1,0)]
 n=np.stack((a,-b,np.ones_like(a)),2);n=n/np.linalg.norm(n,axis=2,keepdims=True)
 save(name,c);save(name+'-n',128+126*n);save(name+'-orm',255*np.stack(np.broadcast_arrays(ao,r,m),axis=-1))
cr=Image.new('L',(N,N));pen=ImageDraw.Draw(cr)
def crack(px,py,a,l,w):
 for i in range(l):
  a+=rng.normal()*.31;dx,dy=np.cos(a)*6,np.sin(a)*6;pen.line((px,py,px+dx,py+dy),255,w);px+=dx;py+=dy
  if w>1 and rng.random()<.085:crack(px,py,a+1,10,1)
for i in range(12):crack(*rng.uniform(90,920,2),rng.random()*6,rng.integers(9,39),rng.integers(1,4))
cr=np.array(cr.filter(ImageFilter.GaussianBlur(.6)))/255
u=field(x,y);fine=rng.standard_normal(x.shape);sand=ns(x,y,355);chips=np.clip(sand+fine*.6-.65,0,2);h=field(x,y,32,512,gain=.9)*.06+chips*.27+fine*.12-cr*.57
wet=field(x,y,3,128,1,.54);save('rain',np.stack([126+54*wet,128+76*field(x,y,16,256,2,.78),128+66*field(x,y,5,320,1,.66)],2))
pbr('tar',h,(1+.14*u+.22*fine+.24*sand-.75*cr+.35*chips)[:,:,None]*[57,58,59],.76+u*.062+fine*.06,.06,1.1)
for name,col in [('clad',[121,130,133]),('wall',[162,155,144]),('alloy',[194,192,187])]:
 t=field(x,y,4,512,1,.82);fl=field(x,y,24,384,.125,.85);wear=np.clip((u*.6+t*.4+fl*.37+fine*.32)-1.35,0,1);stain=np.clip(.07*t+.05*fl+.09*fine+.06*u+.89,.18,1.25);h=.08*t+.06*fl+.17*fine
 if name=='wall':
  holes=(np.hypot((x*4+.11)%1-.22,(y*4+.11)%1-.22)<.021)*1.;j=np.minimum(x*2%1,y*4%1);cut=np.maximum(0,1-j*86);stain-=.45*holes+.12*cut+.5*cr;h-=1.5*holes+cut+cr;m=.015;r=.88-.09*t
 else:
  if name=='clad':
   rib=np.clip((np.abs((x*24)%1-.5)-.27)*12,0,1);h+=rib*2;stain-=rib*.18
  else:h*=.3;stain=stain*.5+.46;wear*=.36
  r=.52+.08*t+.22*wear;m=.74-.59*wear
 c=stain[:,:,None]*col;c=c*(1-wear[:,:,None])+np.array([104,52,29])*wear[:,:,None];pbr(name,h,c,r,m,.78)
# Sky density projected onto a horizontal storm front.
y,x=np.mgrid[:768,:1536].astype('f')/1536
cloud=field(x,y,5,1280,1,.59);v=field(x,y,7,896,1,.62);cloud=field(x+.021*v,y+.022*cloud,6,1536,1,.57)+.27*cloud;save('storm',np.stack([127+cloud*41,128+v*45,125+field(x,y,10,1024)*39],2))
print('pbr ok',flush=True)
# Evolving turbulent volumes. Project extinction, temperature and incident radiance along the depth axis.
N=192;U=6;atlas=np.zeros((U*N,U*N,3),np.uint8);Y,X=np.mgrid[-1:1:complex(N),-1:1:complex(N)].astype('f');Z=np.linspace(.93,-.93,39,dtype='f')[:,None,None];X=X[None];Y=Y[None];noise=rng.normal(size=(64,64,64)).astype('f')
def f3(a,b,c):return map_coordinates(noise,np.broadcast_arrays(a,b,c),order=1,prefilter=False,mode='grid-wrap')
for i in range(36):
 t=i/35;xx=X+.093*np.sin(Y*5+Z*3-t*6);yy=Y+.077*np.cos(X*6+t*4+Z*2);zz=Z+.09*np.cos(yy*5-t*3+X*4);p=xx*2.68+t*.72;q=yy*2.68+2*t;r=zz*2.68+t*.9
 a=f3(p+12,q+7,r);b=f3(q+14,r,p+18);c=f3(r+12,p+8,q);f=0
 for j in range(5):
  k=2**j;f=f+f3((p+.41*a)*k+3,(q+.35*b)*k+t*k*.34,(r+.35*c)*k+7)*(.55**j)
 d=np.sqrt(xx**2+yy**2+zz**2);h=np.clip((.68-d+f*.158+.033*a)*5.3,0,1);h*=np.clip((1-X**2-Y**2)*4,0,1);alpha=1-np.exp(-h*.56);trans=np.cumprod(1-alpha,axis=0);weight=alpha*np.concatenate((np.ones_like(alpha[:1]),trans[:-1]));light=np.exp(-.27*np.cumsum(h,axis=1));heat=(.86-d)*1.07+f*.34+.07*b
 col=np.stack([1-trans[-1],(weight*(light*.94+.09)).sum(0),(weight*(np.clip(heat+.25,0,1))).sum(0)],2);atlas[i//U*N:i//U*N+N,i%U*N:i%U*N+N]=np.clip(col*255,0,255).astype('uint8')
 if not i%8:print('baking',i,flush=True)
Image.fromarray(atlas).save(root/'plume.png');print('done')
