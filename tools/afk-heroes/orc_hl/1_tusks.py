# Depthcrawl AFK heroes, the Half-Orc's and Halfling's pictures (2026-12-21; gear_prompts.md "The second Half-Orc and Halfling"). Run in a work folder holding r/;
# the FLUX pictures are read from ~/Tools/comfy-gen/out (O).
# the small tusks put on the clean orc head -> r/orc_head.png, r/orc_tuskmask.png
import os
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
O=os.path.join(os.path.expanduser('~'),'Tools','comfy-gen','out','')
src=np.asarray(Image.open(O+'art1_rheadt_11600.png').convert('RGB')); hd=Image.open(O+'art1_rheadn_11501.png').convert('RGB'); base=np.asarray(hd).astype(float)
from PIL import ImageDraw
PM=Image.new('L',(8192,8192)); ImageDraw.Draw(PM).polygon([(int(x*8),int(y*8)) for x,y in ((430,699),(441,698),(453,699),(454,714),(455,728),(458,742),(461,754),(459,755),(452,750),(445,742),(438.5,732),(434,722),(431,710))],fill=255)
mask=np.zeros((1024,1024))
K=0.9
for (x0,x1,y0,y1),cx,fl in (((424,468,695,760),590,0),((424,468,695,760),473,1)):   # (swapped: the points lean outward)
    c=src[y0:y1,x0:x1].astype(float); m=np.asarray(PM.crop((x0*8,y0*8,x1*8,y1*8)).resize((x1-x0,y1-y0),4))>127
    # colours spread past the edge
    idx=ndimage.distance_transform_edt(~ndimage.binary_erosion(m),return_distances=False,return_indices=True); c=c[idx[0],idx[1]]
    im=Image.fromarray(c.astype(np.uint8)).transpose(Image.FLIP_TOP_BOTTOM); mm=Image.fromarray((m*255).astype(np.uint8)).transpose(Image.FLIP_TOP_BOTTOM)
    if fl: im=im.transpose(Image.FLIP_LEFT_RIGHT); mm=mm.transpose(Image.FLIP_LEFT_RIGHT)
    w,h=int(im.width*K*1.45),int(im.height*K*1.1); im=im.resize((w,h),3); mm=mm.resize((w,h),3).filter(ImageFilter.GaussianBlur(0.7))
    A=np.asarray(mm).astype(float)/255; ys,xs=np.where(A>0.5); by=ys.max(); bx=xs[ys>ys.max()-8].mean()
    X=int(round(cx-bx)); Y=int(round(729-by))
    # a soft dark edge round it, darker at the root (the lip's shadow)
    sh=np.zeros((1024,1024)); sh[Y:Y+h,X:X+w]=A; soft=ndimage.gaussian_filter(sh,3.0)*0.6; base*= (1-np.clip(soft,0,0.55)*(1-sh))[...,None]
    C=np.asarray(im).astype(float); yy=(np.arange(h)-(by-14))/14; root=np.clip(yy,0,1)[:,None,None]
    C=C*0.95*(1-root*0.35)*np.array([1,0.97,0.9])
    r=base[Y:Y+h,X:X+w]; base[Y:Y+h,X:X+w]=r*(1-A[...,None])+C*A[...,None]; mask[Y:Y+h,X:X+w]=np.maximum(mask[Y:Y+h,X:X+w],A)
Image.fromarray(np.clip(base,0,255).astype(np.uint8)).save('r/orc_head.png'); Image.fromarray((mask*255).astype(np.uint8)).save('r/orc_tuskmask.png')

