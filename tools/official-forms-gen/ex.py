import pdfplumber,sys,json,collections
def runs(p):
    dots=[r for r in p.rects if r['height']<=1.2 and r['width']<=2.5 and r['top']>140]
    byy=collections.defaultdict(list)
    for r in dots: byy[round(r['top']*2)/2].append(r)
    out=[]
    for y,l in sorted(byy.items()):
        l.sort(key=lambda r:r['x0']);cur=[l[0]]
        for r in l[1:]:
            if r['x0']-cur[-1]['x1']<=4: cur.append(r)
            else: out.append((cur[0]['x0'],cur[-1]['x1'],y,len(cur)));cur=[r]
        out.append((cur[0]['x0'],cur[-1]['x1'],y,len(cur)))
    return [o for o in out if o[3]>=5]
if __name__=='__main__':
    pdf=pdfplumber.open(sys.argv[1]);p=pdf.pages[int(sys.argv[2])]
    for r in runs(p):print([round(v,1) for v in r])
