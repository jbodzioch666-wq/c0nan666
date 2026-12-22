# people_orc.webp from the sheet's three-quarter view (the user's own pixels): on the other icons' dark ground, lit a little lower, a warm rim behind
import os
import numpy as np
from PIL import Image
from scipy import ndimage as nd
P=os.path.expanduser('~').replace(chr(92),'/')+'/Tools/comfy-gen/afk-orc-head/'; import os; OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','..','afk','icons','people_orc.webp')
im=np.asarray(Image.open(P+'r/q.png').convert('RGB')).astype(float)/255; m=np.asarray(Image.open(P+'r/q_m.png').convert('L').resize((im.shape[1],im.shape[0]),Image.LANCZOS)).astype(float)/255
pad=96; ed=im[:,[0,-1]]; im=np.concatenate([np.repeat(im[:,:1],pad,1),im,np.repeat(im[:,-1:],pad,1)],1); m=np.pad(m,((0,0),(pad,pad)),mode='edge'); xf=np.arange(im.shape[1]); m=m*np.where(np.arange(m.shape[0])[:,None]>1230,np.clip(np.minimum(xf-20,im.shape[1]-20-xf)/200,0,1),1)
lin=lambda c:np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4); srgb=lambda c:np.where(c<=.0031308,c*12.92,1.055*np.clip(c,1e-9,None)**(1/2.4)-.055)
bg=lin(np.array([214,214,214])/255.); a=np.clip((m-.12)/.8,0,1)[...,None]; I=lin(im); F=np.clip((I-(1-a)*bg)/np.maximum(a,.15),0,1)
a2=a[...,0]; F=np.where((a<.97),np.minimum(F,nd.gaussian_filter(F*(a>.97),(9,9,0))/np.maximum(nd.gaussian_filter((a>.97).astype(float),(9,9,0)),.02)*1.15),F)   # (no grey fringe in the loose hair)
H,W=a2.shape; yy,xx=np.mgrid[0:H,0:W]; g=nd.gaussian_filter(a2,14); gx=nd.sobel(g,1); gy=nd.sobel(g,0); n=np.hypot(gx,gy)+1e-6
edge=np.clip(1-nd.gaussian_filter(a2,11),0,1)*2*a2; rim=edge**1.5*np.clip(.55+.45*(-gx/n)*0+.45*(gy/n),0,1)
lum=F.mean(2,keepdims=True); G=F*np.array([1.02,.97,.86])*.86; shade=1-.35*np.clip((yy/H-.72)/.28,0,1); G=G*shade[...,None]; G=G+rim[...,None]*(lum*1.3+.05)*np.array([1.0,.62,.28])*2.2
gl=np.exp(-(((xx/W-.5)/.42)**2+((yy/H-.45)/.5)**2)); B=lin(np.array([9,6,4])/255.)+gl[...,None]*lin(np.array([34,22,13])/255.)
O=G*a+B*(1-a); O=srgb(np.clip(O,0,1)); O=Image.fromarray((np.clip(O,0,1)*255+.5).astype(np.uint8))
S=1536; O.crop((0,0,S,S)).resize((256,256),Image.LANCZOS).convert('RGBA' if 0 else 'RGB').save(OUT,quality=92,method=6)
o=Image.new('RGB',(1536,512))
for i,p in enumerate(('dwarf','orc','human')): o.paste(Image.open(OUT.replace('orc.webp',p+'.webp')).convert('RGB').resize((512,512),Image.LANCZOS),(i*512,0))
o.save('icon.jpg',quality=92)
