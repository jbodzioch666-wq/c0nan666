"""python hex3back.py (in the work folder): hex3's back picture (b3_95903) without the blotched strips TRELLIS had made up on the robe's back, before the clean-up edit e3."""
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter as G
a=np.asarray(Image.open('p/b3_95903.png').convert('RGB')).astype(float);H,W=a.shape[:2];n=np.random.default_rng(0).normal(0,1,(H,W));n=(G(n,1.2)*14)[...,None]*[1,.35,1]
f=lambda x:134+(x-1916)*2.244
def poly(p,s=4): i=Image.new('L',(W,H));ImageDraw.Draw(i).polygon([(f(x),y*2.24) for x,y in p],fill=255);return G(np.asarray(i)/255.,s)[...,None]
y0,y1,x0,x1=1040,1450,652,752;t=np.linspace(0,1,x1-x0)[None,:,None];l=G(a[y0:y1,x0-14:x0].mean(1),(8,0))[:,None];r=G(a[y0:y1,x1:x1+14].mean(1),(8,0))[:,None];b=a.copy();b[y0:y1,x0:x1]=l*(1-t)+r*t+n[y0:y1,x0:x1];w=poly([(2147,466),(2190,466),(2190,646),(2147,646)]);a=a*(1-w)+b*w
b=a.copy();b[1418:1490]=a[1346:1418];w=poly([(2020,634),(2296,634),(2296,664),(2160,668),(2020,664)],2);a=a*(1-w)+b*w
b=np.roll(a,-130,0);w=poly([(2085,178),(2236,178),(2222,212),(2160,220),(2095,208)]);a=a*(1-w)+b*w
w=poly([(2094,160),(2226,160),(2234,182),(2160,186),(2084,182)],1.5);a=a*(1-w)+(np.array([44,44,47.])+n*.4)*w
Image.fromarray(a.clip(0,255).astype(np.uint8)).save('r/hex3backmix.png')
