import pdfplumber,glob,json,sys,collections
sys.path.insert(0,'.')
from gen import *
def rows_of(items,key=lambda t:t[2]):
    items=sorted(items,key=key);rows=[]
    for it in items:
        if rows and abs(key(it)-key(rows[-1][0]))<=2.5:rows[-1].append(it)
        else:rows.append([it])
    return rows
TBL_KEYS={'02':['family'],'03':['witnesses'],'04':['docs'],'05':['witnesses'],'06':['confessors','witnesses'],'09':['witnesses'],'10':['relatives','witnesses']}
COLK={'Full name':'name','Father’s name':'father','Tazkira / passport no.':'idNo','Phone / mobile':'phone','Relationship':'relation','Province':'province','Document type':'docType','Issuing authority':'authority','No. / date':'noDate','Number of copies':'copies','Tazkira (ID) number':'idNo','Signature':None}
def colname(ws,x0,x1,top):
    c=[w for w in ws if w['x0']>=x0-1 and w['x1']<=x1+1 and top-14<w['top']<top and w['bottom']<top+1]
    c.sort(key=lambda w:(round(w['top']),w['x0']));return ' '.join(w['text'] for w in c)
def pairpage(pdf,form,pe,pl,rtl,notes):
    """pe=English page idx, pl=Dari/Pashto page idx → list of fields (dict)"""
    P_e,P_l=pdf.pages[pe],pdf.pages[pl]
    second= pe==5
    lo=60 if second else 140
    out=[]
    we=P_e.extract_words()
    re_=[r for r in runs(P_e,lo) if (r[2]<140 if second else True)]
    rl=[r for r in runs(P_l,lo) if (r[2]<140 if second else True)]
    if len(re_)!=len(rl):notes.append(f'{form} p{pl+1}: runs en={len(re_)} l={len(rl)}');
    # row pairing
    Re=rows_of(re_,lambda t:t[2]);Rl=rows_of(rl,lambda t:t[2])
    if [len(r) for r in Re]!=[len(r) for r in Rl]:notes.append(f'{form} p{pl+1}: row shape en={[len(r) for r in Re]} l={[len(r) for r in Rl]}')
    for a,b in zip(Re,Rl):
        a=sorted(a,key=lambda t:t[0]);b=sorted(b,key=lambda t:-t[0])
        for ea,lb in zip(a,b):
            k=keyfor(form,pe,ea[2],lab(we,ea[0],ea[2]))
            if k is None:notes.append(f'{form} UNMAPPED {pe} {ea[:3]} {lab(we,ea[0],ea[2])!r}');continue
            out.append(dict(kind='text',key=k,x1=round(lb[0],1),x2=round(lb[1]-1.5,1),y=round(lb[2]+1.2,1)))
    # checkboxes
    ce=cbs(P_e,we) if not second else [];cl=cbs(P_l,P_l.extract_words()) if not second else []
    if len(ce)!=len(cl):notes.append(f'{form} p{pl+1}: cbs en={len(ce)} l={len(cl)}')
    Ce=rows_of(ce,lambda t:t[1]);Cl=rows_of(cl,lambda t:t[1])
    for a,b in zip(Ce,Cl):
        a=sorted(a);b=sorted(b,key=lambda t:-t[0])
        g=lab(we,a[0][0]-3,a[0][1]-3) # label left of first box
        grp=GRP.get(g)
        if grp is None:
            # purpose row (15) أو بدون برچسب
            grp=None
        for (xe,ye),(xl,yl) in zip(a,b):
            right=[w for w in we if abs((w['top']+w['bottom'])/2-ye)<4 and w['x0']>xe+3]
            right.sort(key=lambda w:w['x0']);o=[];last=xe+3
            for w in right:
                if w['x0']-last<7:o.append(w['text']);last=w['x1']
                else:break
            txt=' '.join(o);val=OPT.get(txt)
            if grp is None or val is None:notes.append(f'{form} CB unmapped label={g!r} opt={txt!r}');continue
            key=grp
            if grp=='type':key={'02':'appType','03':'poaType','07':'birthType'}.get(form,'type')
            out.append(dict(kind='check',key=key,is_=val,x=round(xl,1),y=round(yl,1)))
    # tables
    Te,Tl=tables(P_e) if not second else [],tables(P_l) if not second else []
    if len(Te)!=len(Tl):notes.append(f'{form} p{pl+1}: tables {len(Te)} vs {len(Tl)}')
    for ti,(a,b) in enumerate(zip(Te,Tl)):
        cols=[]
        n=len(a['xs'])-1
        for i in range(n):
            nm=COLK.get(colname(we,a['xs'][i],a['xs'][i+1],a['top']),'?')
            if nm=='?':notes.append(f"{form} table col {colname(we,a['xs'][i],a['xs'][i+1],a['top'])!r}");continue
            if nm is None:continue
            j=n-1-i
            cols.append(dict(key=nm,label=colname(we,a['xs'][i],a['xs'][i+1],a['top']),x1=b['xs'][j],x2=b['xs'][j+1]))
        out.append(dict(kind='table',key=TBL_KEYS[form][ti],title=TBL_KEYS[form][ti],top=b['top'],rowH=b['rowH'],rows=b['rows'],cols=cols,_en=[dict(c,x1=a['xs'][i],x2=a['xs'][i+1]) for i,c in enumerate(cols)]))
    # multiline
    for c in P_l.curves:
        if form in('03','09','10') and c['width']>500 and 25<c['height']<130 and 140<c['top']<800 and not second:
            out.append(dict(kind='text',key={'03':'poaSubject','09':'confessionText','10':'noDocReason'}[form],x1=40,x2=556,y=round(c['top']+3,1),ml=round(c['bottom']-3,1)))
    # images
    Dl=dashed(P_l)
    rows=rows_of(Dl,lambda t:t[1])
    for r in rows:
        r=sorted(r)
        for (x,y,w,h) in r:
            if 70<w<90 and 85<h<105:out.append(dict(kind='image',key='photo',x=x,y=y,w=w,h=h,fit='cover'))
        rest=[b for b in r if not(70<b[2]<90 and 85<b[3]<105)]
        if len(rest)==4:
            names=['fpLIndex','fpLThumb','fpRIndex','fpRThumb'] if rtl else ['fpRThumb','fpRIndex','fpLThumb','fpLIndex']
            for nm,(x,y,w,h) in zip(names,rest):out.append(dict(kind='image',key=nm,x=round(x+3,1),y=round(y+3,1),w=round(w-6,1),h=round(h-16,1)))
        elif len(rest)==2:
            wide=[b for b in rest if b[2]>=300];nar=[b for b in rest if b[2]<300]
            if wide and nar:
                x,y,w,h=wide[0];out.append(dict(kind='image',key='signature',x=round(x+4.3,1),y=round(y+15,1),w=round(w-8.5,1),h=round(h-12,1)))
                x,y,w,h=nar[0];out.append(dict(kind='image',key='fingerprint',x=round(x+4.3,1),y=round(y+15,1),w=round(w-8.5,1),h=round(h-12,1)))
            else:notes.append(f'{form} p{pl+1} image row {rest}')
        elif len(rest)==1:notes.append(f'{form} p{pl+1} single box {rest}')
    return out
def ts_field(f):
    if f['kind']=='text':
        s=f"{{ kind: 'text', key: '{f['key']}', x1: {f['x1']}, x2: {f['x2']}, y: {f['y']}"
        if f.get('ml'):s+=f", multiline: {{ y2: {f['ml']} }}"
        return s+' }'
    if f['kind']=='check':return f"{{ kind: 'check', key: '{f['key']}', is: '{f['is_']}', x: {f['x']}, y: {f['y']} }}"
    if f['kind']=='image':return f"{{ kind: 'image', key: '{f['key']}', x: {f['x']}, y: {f['y']}, w: {f['w']}, h: {f['h']}"+(f", fit: '{f['fit']}'" if f.get('fit') else '')+' }'
    cols=', '.join(f"{{ key: '{c['key']}', label: {json.dumps(c['label'],ensure_ascii=False)}, x1: {min(c['x1'],c['x2'])}, x2: {max(c['x1'],c['x2'])} }}" for c in f['cols'])
    return f"{{ kind: 'table', key: '{f['key']}', title: '{f['title']}', top: {f['top']}, rowH: {f['rowH']}, rows: {f['rows']}, cols: [{cols}] }}"
def header(rtl):
    return [dict(kind='text',key='fileNo',x1=44,x2=118,y=55),dict(kind='text',key='date',x1=484,x2=560,y=55)] if rtl else [dict(kind='text',key='fileNo',x1=487,x2=560,y=55),dict(kind='text',key='date',x1=47,x2=120,y=55)]
def build(n):
    d,code=FORMS[n];f=glob.glob('/mnt/user-data/uploads/%s_*.pdf'%n)[0];pdf=pdfplumber.open(f);notes=[]
    pages={}
    # English fields computed against itself too (pe→pe) so geometry is exact
    for pe,pl,rtl in [(4,0,True),(5,1,True),(4,2,True),(5,3,True),(4,4,False),(5,5,False)]:
        flds=pairpage(pdf,n,pe,pl,rtl,notes)
        if pl in(0,2,4):flds=header(rtl)+flds
        pages[pl]=flds
    return d,code,pages,notes
if __name__=='__main__':
    allnotes=[]
    for n in FORMS:
        d,code,pages,notes=build(n);allnotes+=notes
        print(n,d,{k:len(v) for k,v in pages.items()})
    print('\n'.join(allnotes))
