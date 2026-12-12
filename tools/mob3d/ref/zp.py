import zlib,base64,re,sys
F='C:/Users/c0nan/c0nan666/depthcrawl.html'; SP='C:/Users/c0nan/AppData/Local/Temp/claude/d64c9706dc9ed255/e6029d12-a503-4849-a43a-1bd84703eea5/scratchpad/'
def z(js):
    c=zlib.compressobj(9,zlib.DEFLATED,-15,9); d=c.compress(js.encode())+c.flush(); return "zParts('"+base64.b64encode(d).decode()+"')"
def pack(s):
    for k in ['WELF_PARTS','DWF_PARTS','TFL_PARTS','KBD_PARTS','HMN_PARTS','HELF_PARTS','HALF_PARTS','HORC_PARTS','HFL_PARTS','GNM_PARTS','DBN_PARTS','ORC_PARTS']:
        if 'const '+k+' = ' not in s: continue
        i=s.index('const '+k+' = ')+len('const '+k+' = '); j=s.index(';\n',i)
        if s[i:i+6]=='zParts': continue
        s=s[:i]+z(s[i:j])+s[j:]
    if 'const zInflate' not in s:
        a="const WELF_PARTS = "; i=s.index(a); s=s[:i]+open(SP+'zpack.js',encoding='utf8').read()+s[i:]
    return s
