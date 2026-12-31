import json,re,sys
from PIL import Image
o=sys.argv[1]
def lum(c):
    f=lambda v:(v/255)/12.92 if v/255<=.04045 else ((v/255+.055)/1.055)**2.4
    return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2])
worst={};bad=0
for s in json.load(open(o+'/all.json')):
    im=Image.open(o+'/'+s['f']).convert('RGB')
    for x,y,w,h,col,big,txt,op in s['texts']:
        if op<1: continue
        c=[float(v) for v in re.findall(r'[\d.]+(?:e-?\d+)?',col)][:4]
        if col.startswith('color('): c=[v*255 for v in c[:3]]
        px=[im.getpixel((min(411,int(x+w*i/12)),min(937,int(y+h*j/4)))) for i in range(13) for j in range(5)]
        r=sorted((max(lum(c),lum(p))+.05)/(min(lum(c),lum(p))+.05) for p in px)[3]
        need=3 if big else 4.5
        k=(s['d'],txt); 
        if r<need: bad+=1; worst[k]=min(worst.get(k,99),round(r,2))
for k,v in sorted(worst.items(),key=lambda a:a[1])[:40]: print(v,*k)
print('below limit:',bad)
