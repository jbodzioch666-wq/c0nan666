# sRGB <-> Lab
import numpy as np
M=np.array([[.4124,.3576,.1805],[.2126,.7152,.0722],[.0193,.1192,.9505]]); WP=np.array([.9505,1,1.089])
def s2l(c): return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
def l2s(c): c=np.clip(c,0,1); return np.where(c<=.0031308,c*12.92,1.055*c**(1/2.4)-.055)
def lab(rgb):
    x=s2l(rgb)@M.T/WP; f=np.where(x>.008856,np.cbrt(x),7.787*x+16/116); return np.stack([116*f[...,1]-16,500*(f[...,0]-f[...,1]),200*(f[...,1]-f[...,2])],-1)
def rgb(L):
    fy=(L[...,0]+16)/116; f=np.stack([fy+L[...,1]/500,fy,fy-L[...,2]/200],-1); x=np.where(f>.2069,f**3,(f-16/116)/7.787)*WP; return l2s(x@np.linalg.inv(M).T)
