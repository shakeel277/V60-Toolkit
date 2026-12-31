import math
def seg(cx,cy,r1,r2,a0,a1):
    p=lambda r,a:(cx+r*math.sin(a),cy-r*math.cos(a))
    (x1,y1),(x2,y2),(x3,y3),(x4,y4)=p(r2,a0),p(r2,a1),p(r1,a1),p(r1,a0)
    return f'M{x1:.2f} {y1:.2f}A{r2} {r2} 0 0 1 {x2:.2f} {y2:.2f}L{x3:.2f} {y3:.2f}A{r1} {r1} 0 0 0 {x4:.2f} {y4:.2f}Z'
def ring(cx,cy,r1,r2,n=18,gap=.075):
    st=2*math.pi/n
    return [seg(cx,cy,r1,r2,i*st+gap/2*1.6,(i+1)*st-gap/2*1.6) for i in range(n)]
# 108 grid. V is a down arrow; the tray under it makes the backup sign.
V='M39.5 37.5 H48 L54 53.2 L60 37.5 H68.5 L58 61.5 Q54 66.5 50 61.5 Z'
TRAY='M37.5 61.5 v5.2 a6.2 6.2 0 0 0 6.2 6.2 h20.6 a6.2 6.2 0 0 0 6.2 -6.2 v-5.2'
def fg():
    R=ring(54,54,28.4,32.6)
    o='<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF3D6"/><stop offset=".45" stop-color="#F0C884"/><stop offset="1" stop-color="#C98B3F"/></linearGradient>'
    o+='<linearGradient id="gl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>'
    o+='<linearGradient id="tr" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9CC4FF"/><stop offset="1" stop-color="#E7F1FF"/></linearGradient>'
    o+='<radialGradient id="disc" cx=".35" cy=".2" r="1"><stop offset="0" stop-color="#6E9BE6" stop-opacity=".55"/><stop offset=".55" stop-color="#2C4E8F" stop-opacity=".35"/><stop offset="1" stop-color="#0B1A35" stop-opacity=".55"/></radialGradient>'
    o+='<filter id="s" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="1.6" stdDeviation="1.7" flood-color="#030A18" flood-opacity=".6"/></filter><clipPath id="cv"><path d="'+V+'"/></clipPath></defs>'
    for i,d in enumerate(R): o+=f'<path d="{d}" fill="{"url(#g)" if i<13 else "#6F93CC"}" fill-opacity="{1 if i<13 else .55}"/>'
    o+='<circle cx="54" cy="54" r="26" fill="url(#disc)"/><circle cx="54" cy="54" r="25.7" fill="none" stroke="#CFE0FF" stroke-opacity=".5" stroke-width=".6"/>'
    o+='<path d="M31.5 46a24 24 0 0 1 45 0c-9-6.500-36-6.500-45 0Z" fill="url(#gl)" opacity=".28"/>'
    o+=f'<g filter="url(#s)"><path d="{TRAY}" fill="none" stroke="url(#tr)" stroke-width="4.2" stroke-linecap="round"/><path d="{V}" fill="url(#g)" stroke="url(#g)" stroke-width="1.6" stroke-linejoin="round"/></g>'
    o+='<g clip-path="url(#cv)"><path d="M36 34h36v9q-18 6-36 0Z" fill="#fff" opacity=".35"/></g>'
    return o
def bg(): return '<defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2A4C8C"/><stop offset=".5" stop-color="#132A55"/><stop offset="1" stop-color="#0A1530"/></linearGradient><radialGradient id="b2" cx=".2" cy=".1" r=".8"><stop offset="0" stop-color="#7FB0FF" stop-opacity=".65"/><stop offset="1" stop-color="#7FB0FF" stop-opacity="0"/></radialGradient><radialGradient id="b3" cx=".9" cy=".95" r=".6"><stop offset="0" stop-color="#5E7BE0" stop-opacity=".55"/><stop offset="1" stop-color="#5E7BE0" stop-opacity="0"/></radialGradient></defs><rect width="108" height="108" fill="url(#b)"/><rect width="108" height="108" fill="url(#b2)"/><rect width="108" height="108" fill="url(#b3)"/>'
def svg(b,vb='0 0 108 108'): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}">{b}</svg>'
if __name__=='__main__':
    open('fg.svg','w').write(svg(fg())); open('bg.svg','w').write(svg(bg()))
    # what a launcher shows: 72 of 108, rounded
    open('app.svg','w').write(svg('<clipPath id="m"><rect x="18" y="18" width="72" height="72" rx="20"/></clipPath><g clip-path="url(#m)">'+bg()+fg()+'</g>','18 18 72 72'))
    # the same logo for the app's own screens
    import re, os
    f=fg()
    f=re.sub(r'(<path d="M[^"]+" fill="(?:url\(#g\)|#6F93CC)" fill-opacity)',r'@@\1',f); k=[0]
    def seg_cls(m): k[0]+=1; return f'<path class="lseg" style="--k:{k[0]}" '
    f=re.sub(r'@@<path ',seg_cls,f)
    v='<path d="'+V+'" fill'; f=f.replace(v,'<path class="lv" d="'+V+'" fill')
    out=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../assets/ui/logo.js')
    tile=svg('<clipPath id="m"><rect x="18" y="18" width="72" height="72" rx="20"/></clipPath><g clip-path="url(#m)">'+bg()+fg()+'</g>','18 18 72 72')
    if os.path.isdir(os.path.dirname(out)): open(out,'w').write('// Made by tools/logo/make.py\nconst LOGO='+repr(tile)+';\nconst LOGO_MARK='+repr(svg(f,'18 18 72 72'))+';\n')
