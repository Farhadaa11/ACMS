import pdfplumber,glob,json,sys,os,collections
sys.path.insert(0,'.')
from gen import *
from gen2 import rows_of,TBL_KEYS,COLK,colname,ts_field,header
def stream(pdf,pgs):
    S=dict(runs=[],cb=[],tb=[],words={})
    for k,pg in enumerate(pgs):
        p=pdf.pages[pg];S['words'][pg]=p.extract_words()
        rs=[r for r in runs(p,140 if k==0 else 60) if (k==0 or r[2]<140)]
        for row in rows_of(rs,lambda t:t[2]):S['runs'].append((pg,row))
        if k==0:
            for row in rows_of(cbs(p,S['words'][pg]),lambda t:t[1]):S['cb'].append((pg,row))
            for t in tables(p):S['tb'].append((pg,t))
    # ردیف‌های «برای استفادهٔ رسمی» (کارمند/مهر) پر نمی‌شوند: همان ردیف‌ها از هر دو زبان حذف می‌شوند
    S['runs']=[(pg,row) for pg,row in S['runs']]
    return S
def drop_official(S,mask=None):
    keep=[]
    for i,(pg,row) in enumerate(S['runs']):
        l=lab(S['words'][pg],row[0][0] if len(row)==1 else min(r[0] for r in row),row[0][2])
        keep.append(not('officer' in l or 'seal' in l))
    return keep
def images(P,rtl,out):
    D=dashed(P);rows=rows_of(D,lambda t:t[1])
    for r in rows:
        r=sorted(r)
        ph=[b for b in r if 70<b[2]<90 and 85<b[3]<105];rest=[b for b in r if b not in ph]
        for (x,y,w,h) in ph:out.append(dict(kind='image',key='photo',x=round(x+3.1,1),y=round(y+2.3,1),w=round(w-4.4,1),h=round(h-4.2,1),fit='cover'))
        if len(rest)==4:
            names=['fpLIndex','fpLThumb','fpRIndex','fpRThumb'] if rtl else ['fpRThumb','fpRIndex','fpLThumb','fpLIndex']
            for nm,(x,y,w,h) in zip(names,rest):out.append(dict(kind='image',key=nm,x=round(x+3,1),y=round(y+3,1),w=round(w-6,1),h=round(h-16,1)))
        elif len(rest)==2 and any(b[2]>=300 for b in rest):
            wide=[b for b in rest if b[2]>=300][0];nar=[b for b in rest if b[2]<300][0]
            for nm,(x,y,w,h) in (('signature',wide),('fingerprint',nar)):out.append(dict(kind='image',key=nm,x=round(x+4.3,1),y=round(y+15,1),w=round(w-8.5,1),h=round(h-12,1)))
        elif rest:out.append(dict(kind='note',msg=f'unclassified boxes {rest}'))
def build(n):
    d,code=FORMS[n];f=find_pdf(n);pdf=pdfplumber.open(f);notes=[]
    SE=stream(pdf,[4,5]);pages={i:[] for i in range(6)}
    keep=[]
    for pg,row in SE['runs']:
        W=SE['words'][pg];keep.append(not any(('officer' in lab(W,r[0],r[2]) or 'seal' in lab(W,r[0],r[2])) for r in row))
    SE['runs']=[x for x,k in zip(SE['runs'],keep) if k]
    for lang,pgs,rtl in (('en',[4,5],False),('dari',[0,1],True),('pashto',[2,3],True)):
        SL=SE if lang=='en' else stream(pdf,pgs)
        if lang!='en':
            # حذف ردیف‌های رسمی از متنِ دری/پشتو: ردیف‌های y>140 در صفحهٔ دوم قبلاً فیلتر شده‌اند؛ ردیف‌های y<140 که رسمی‌اند به‌ترتیب حذف می‌شوند
            nOff=sum(1 for k in keep if not k)
            if nOff:
                idx=[i for i,(pg,row) in enumerate(SL['runs']) if pg==pgs[1]]
                SL['runs']=[x for i,x in enumerate(SL['runs']) if not(i in idx[-nOff:])] if len(SL['runs'])>len(SE['runs']) else SL['runs']
        if lang!='en':
            for a in('runs','cb','tb'):
                if len(SE[a])!=len(SL[a]):notes.append(f'{n} {lang}: {a} count en={len(SE[a])} l={len(SL[a])}')
            if [len(r) for _,r in SE['runs']]!=[len(r) for _,r in SL['runs']]:notes.append(f'{n} {lang}: run row shapes differ {[len(r) for _,r in SE["runs"]]} vs {[len(r) for _,r in SL["runs"]]}')
        for (pe,ra),(pl,rb) in zip(SE['runs'],SL['runs']):
            a=sorted(ra,key=lambda t:t[0]);b=sorted(rb,key=lambda t:t[0] if not rtl else -t[0])
            for ea,lb in zip(a,b):
                lbl=lab(SE['words'][pe],ea[0],ea[2]);k=keyfor(n,pe,ea[2],lbl)
                if k is None:notes.append(f'{n} UNMAPPED p{pe+1} y{ea[2]} {lbl!r}');continue
                x2=round(lb[1]-(1.5 if rtl else -1.5),1)
                pages[pl].append(dict(kind='text',key=k,x1=round(lb[0],1),x2=x2,y=round(lb[2]+1.2,1)))
        for (pe,ra),(pl,rb) in zip(SE['cb'],SL['cb']):
            a=sorted(ra);b=sorted(rb,key=lambda t:-t[0] if rtl else t[0]);W=SE['words'][pe]
            g=lab(W,a[0][0]-3,a[0][1]+3);grp=GRP.get(g)
            for (xe,ye),(xl,yl) in zip(a,b):
                right=sorted([w for w in W if abs((w['top']+w['bottom'])/2-ye)<4 and w['x0']>xe+3],key=lambda w:w['x0']);o=[];last=xe+3
                for w in right:
                    if w['x0']-last<7:o.append(w['text']);last=w['x1']
                    else:break
                txt=' '.join(o);val=OPT.get(txt);key=grp
                if key=='type':key={'02':'appType','03':'poaType','07':'birthType'}.get(n,'type')
                if key is None or val is None:notes.append(f'{n} CB unmapped label={g!r} opt={txt!r}');continue
                pages[pl].append(dict(kind='check',key=key,is_=val,x=round(xl,1),y=round(yl,1)))
        for (pe,ta),(pl,tb) in zip(SE['tb'],SL['tb']):
            ti=[t for _,t in SE['tb']].index(ta);nn=len(ta['xs'])-1
            if len(tb['xs'])-1!=nn:notes.append(f'{n} {lang} table cols {nn} vs {len(tb["xs"])-1}');continue
            cols=[]
            for i in range(nn):
                nm=COLK.get(colname(SE['words'][pe],ta['xs'][i],ta['xs'][i+1],ta['top']),'?')
                if nm=='?':notes.append(f'{n} table col {colname(SE["words"][pe],ta["xs"][i],ta["xs"][i+1],ta["top"])!r}');continue
                if nm is None:continue
                j=(nn-1-i) if rtl else i
                cols.append(dict(key=nm,label=colname(SE['words'][pe],ta['xs'][i],ta['xs'][i+1],ta['top']),x1=tb['xs'][j],x2=tb['xs'][j+1]))
            pages[pl].append(dict(kind='table',key=TBL_KEYS[n][ti],title=TBL_KEYS[n][ti],top=tb['top'],rowH=tb['rowH'],rows=tb['rows'],cols=cols))
        for pl in pgs:
            P=pdf.pages[pl]
            if n in('03','09','10') and pl==pgs[0]:
                for c in P.curves:
                    if c['width']>500 and 25<c['height']<130 and 140<c['top']<800:
                        pages[pl].append(dict(kind='text',key={'03':'poaSubject','09':'confessionText','10':'noDocReason'}[n],x1=40,x2=556,y=round(c['top']+3,1),ml=round(c['bottom']-3,1)))
            images(P,rtl,pages[pl])
        pages[pgs[0]]=header(rtl)+pages[pgs[0]]
    for pl in pages:
        for f in [f for f in pages[pl] if f['kind']=='note']:notes.append(f"{n} p{pl+1} {f['msg']}");pages[pl].remove(f)
    return d,code,pages,notes
def _main():
    allnotes=[]
    for n in FORMS:
        d,code,pages,notes=build(n);allnotes+=notes
        print(n,d,{k+1:len(v) for k,v in pages.items()})
    print('\n'.join(allnotes))

def emit():
    out=["// تولیدشده از هندسهٔ واقعی PDFهای رسمی (خطوط نقطه‌چین، تیک‌خانه‌ها، شبکهٔ جدول‌ها، کادرهای عکس/امضا/اثر انگشت) با pdfplumber؛ هیچ مختصاتی حدسی نیست.",
         "// دری = صفحه‌های ۱–۲، پشتو = ۳–۴، انگلیسی = ۵–۶. کلیدها بین سه زبان مشترک‌اند. صفحهٔ «برای استفادهٔ رسمی» عمداً خالی می‌ماند.",
         "import type { FormSpec, Field } from './overlay-core';","const bg = (dir: string, n: number) => `/official-forms/${dir}/p-${n}.png`;"]
    reg=[];allnotes=[]
    for n,(d,code) in FORMS.items():
        _,_,pages,notes=build(n);allnotes+=notes
        const=code
        out.append(f"\nconst {code.lower()}_pages: Field[][] = [")
        for i in range(6):out.append("  ["+",\n   ".join(ts_field(f) for f in pages[i])+"],")
        out.append("];")
        out.append(f"export const {code}_FORM: FormSpec = {{ code: '{d}', title: '{d}', pages: {code.lower()}_pages.map((fields, i) => ({{ bg: bg('{d}', i + 1), fields, dir: i < 4 ? 'rtl' as const : 'ltr' as const }})) }};")
        reg.append(code)
    out_path=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','lib','official-forms','forms-generated.ts') if len(sys.argv)<2 else sys.argv[1]
    open(out_path,'w',encoding='utf-8').write('\n'.join(out)+'\n')
    print('\n'.join(allnotes));print('written:',os.path.normpath(out_path))
    return reg

if __name__=='__main__':
    emit()
