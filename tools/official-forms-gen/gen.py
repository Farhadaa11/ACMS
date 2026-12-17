import pdfplumber,glob,collections,json,re,sys,os
from ex import runs as _runs
FORMS={ '02':('tazkira','TAZKIRA'),'03':('power_of_attorney','POWER_OF_ATTORNEY'),'04':('document_attestation','ATTESTATION'),'05':('marriage_confirmation','MARRIAGE'),
 '06':('celibacy_confirmation','CELIBACY'),'07':('birth_certificate','BIRTH'),'09':('confession_letter','CONFESSION'),'10':('identity_confirmation','IDENTITY_VERIFY'),
 '11':('character_certificate','CHARACTER_CERT'),'12':('no_passport_issuance','NO_PASSPORT'),'13':('tazkira_translation','TAZKIRA_TRANSLATION'),'14':('transfer_of_deceased','DECEASED_TRANSFER'),'15':('entry_permit','ENTRY_PERMIT')}
def find_pdf(n):
    d=FORMS[n][0];here=os.path.dirname(os.path.abspath(__file__))
    roots=[os.environ.get('OFFICIAL_FORMS_DIR'),'/mnt/user-data/uploads',os.path.expanduser('~/Downloads'),os.path.join(here,'pdfs'),os.path.join(here,'..','..','assets','official-forms')]
    for r in roots:
        if not r:continue
        e=os.path.join(r,'%s_%s.pdf'%(n,d))
        if os.path.isfile(e):return e
        hits=sorted(glob.glob(os.path.join(r,'%s_*.pdf'%n)))
        hits=[h for h in hits if d in os.path.basename(h).lower()] or hits
        if hits:return hits[0]
    raise FileNotFoundError('PDF فرم %s پیدا نشد؛ در OFFICIAL_FORMS_DIR یا ~/Downloads بگذارید'%n)
def runs(p,lo):
    dots=[r for r in p.rects if r['height']<=1.2 and r['width']<=2.5 and r['top']>lo]
    byy=collections.defaultdict(list)
    for r in dots: byy[round(r['top']*2)/2].append(r)
    out=[]
    for y,l in sorted(byy.items()):
        l.sort(key=lambda r:r['x0']);cur=[l[0]]
        for r in l[1:]:
            if r['x0']-cur[-1]['x1']<=4: cur.append(r)
            else: out.append([cur[0]['x0'],cur[-1]['x1'],y,len(cur)]);cur=[r]
        out.append([cur[0]['x0'],cur[-1]['x1'],y,len(cur)])
    return [o for o in out if o[3]>=5]
def lab(ws,x0,y,rtl=False):
    c=[w for w in ws if abs(w['bottom']-(y+0.2))<3 and w['x1']<=x0+3 and w['x1']>x0-170]
    c.sort(key=lambda w:w['x0']);o=[];last=None
    for w in reversed(c):
        if last is None or last-w['x1']<7:o.insert(0,w['text']);last=w['x0']
        else:break
    return ' '.join(o)
PERSON={'Surname':'surname','First name':'firstName','Father’s name':'fatherName','Grandfather’s name':'grandfatherName','Date of birth (Gregorian)':'dob','Tazkira (ID) number':'tazkiraNo','Passport number':'passportNo','Nationality':'nationality','Place of birth':'birthPlace','Occupation':'occupation','Current address':'address','Phone / mobile':'phone','Email':'email','Country of residence':'residenceCountry','Residence permit (type / no.)':'residencePermit','Mother’s name':'motherName','Height (cm)':'height','Eye colour':'eyeColour','Hair colour':'hairColour','Mission / City':'mission'}
# بلوک‌های «شخص» دوم: (حداقلY, حداکثرY, پیشوند, نگاشت برچسب→پسوند)
PFX={'Full name':'Name','Father’s name':'Father','Date of birth (Gregorian)':'Dob','Tazkira / passport no.':'Id','Current address':'Address','Phone / mobile':'Phone','Nationality':'Nationality','Marital status':'Marital','Relationship':'Relation','Tazkira (ID) number':'Tazkira','Passport number':'Passport'}
GENERIC={'Full name':'fullName','Tazkira / passport no.':'idNo','Requesting authority':'requestingAuthority','Purpose of request':'purpose','Date and place of issue':'docIssue','Target language':'targetLang','Number of copies':'copies','Destination country / authority':'destination','Date of marriage':'marriageDate','Place of marriage':'marriagePlace','Mahr (dower)':'mahr','Officiant name':'officiant','Bank payment date':'bankDate','Reference / receipt no.':'bankRef','Period of residence in host country':'residencePeriod','Country / province of use':'useCountry','Address in Afghanistan':'afgAddress','Other nationality (if any)':'otherNationality','Second-country passport no.':'secondPassportNo','Issue date':'issueDate','Expiry date':'expiryDate','Date of arrival':'arrivalDate','Date of departure':'departureDate','Province':'province','District':'district','Village':'village','Previous paper Tazkira no. (if any)':'prevTazkiraNo','Volume / page / registration no.':'volumePage','If correction: incorrect → correct information':'correction','Place of birth (city / country)':'birthPlace','Hospital / clinic':'hospital','Host-country birth certificate no.':'hostBirthCertNo','Place of death':'deathPlace','Date of death':'deathDate','Cause of death (per certificate)':'deathCause','Death certificate no.':'deathCertNo','Destination in Afghanistan (province / district / village)':'destination','Transfer agency':'transferAgency','Flight date and number':'flightInfo','Receiver in Afghanistan (name / phone)':'receiver','Date':'date'}
# (فرم) → [(yMax,پیشوند)] برای بلوک‌های چندنفره در صفحهٔ ۵ انگلیسی؛ بلوک بدون پیشوند = شخص اصلی
BLOCKS={'03':[(430,''),(560,'agent')],'05':[(320,'groom'),(430,'bride'),(999,'')],'07':[(320,'child'),(420,'father'),(520,'mother'),(999,'')],
 '09':[(300,'confessor'),(400,'beneficiary')],'14':[(320,'deceased'),(420,'applicant'),(999,'')],'13':[(320,''),(430,'doc'),(999,'')]}
def keyfor(form,page,y,label):
    if label.startswith('Mission'):return 'mission'
    if page==5 and y<140 or (page==4 and y>500 and label in('Full name','Date')) :
        if label=='Full name':return 'declName'
        if label=='Date':return 'declDate'
    if label in('Full name','Date') and y>500 and page==4:return 'declName' if label=='Full name' else 'declDate'
    for ymax,pf in BLOCKS.get(form,[]):
        if y<ymax:
            if pf and label in PFX:return pf+PFX[label]
            if pf=='doc':
                m={'Tazkira (ID) number':'docTazkiraNo','Volume / page / registration no.':'docVolume','Date and place of issue':'docIssue','Full name':'docFullName','Father’s name':'docFather','Grandfather’s name':'docGrandfather','Date of birth (Gregorian)':'docDob'}
                if label in m:return m[label]
            break
    if form=='14':
        m={'Full name':'deceasedName','Father’s name':'deceasedFather','Date of birth (Gregorian)':'deceasedDob','Tazkira (ID) number':'deceasedTazkira','Passport number':'deceasedPassport'}
        if y<320 and label in m:return m[label]
    if form in('04','13') and label in('Father’s name',) :return 'fatherName'
    if form in('04','13') and label=='Date of birth (Gregorian)':return 'dob'
    if label in PERSON:return PERSON[label]
    if label in GENERIC:return GENERIC[label]
    return None
OPT={'Male':'male','Female':'female','Single':'single','Married':'married','Divorced':'divorced','Widowed':'widowed','New card':'new','Replacement – lost':'lost','Replacement – damaged':'damaged','Correction of data':'correction','Inherited property':'inherited','Marriage & related documents':'marriage','Court claim':'court','Sale / purchase / property':'sale','Other':'other','Issue new birth certificate':'new','Certify existing birth certificate':'certify','Paper':'paper','Electronic':'electronic','In person':'inperson','By registered mail':'mail','Yes':'yes','No':'no','Power of attorney of absent spouse':'poa','Two witnesses present':'witnesses','Religious / customary marriage document':'document','Family visit':'family','Work / business':'work','Study':'study','Medical':'medical'}
GRP={'Gender':'gender','Marital status':'marital','Type':'type','Tazkira type':'docType','Collection method':'collection','Have you ever held an Afghan passport?':'heldPassport','Do you have a criminal record?':'criminal','Basis of request':'basis','Purpose of request':'purposeType'}
def cbs(p,ws):
    out=[]
    for c in p.curves:
        if 5.5<c['width']<8 and abs(c['width']-c['height'])<1 and c['top']>140 and isinstance(c.get('non_stroking_color'),(tuple,list)) and tuple(round(v,1) for v in c['non_stroking_color'])==(1.0,1.0,1.0):
            out.append((c['x0']+c['width']/2,c['top']+c['height']/2))
    return sorted(set((round(x,1),round(y,1)) for x,y in out),key=lambda t:(round(t[1]),t[0]))
def tables(p):
    hs=sorted({(round(r['top'],1),round(r['x0'],1),round(r['x1'],1)) for r in p.rects if r['height']<1.3 and r['width']>60 and r['top']>140})
    tops=sorted({h[0] for h in hs});groups=[];cur=[tops[0]] if tops else []
    for t in tops[1:]:
        if t-cur[-1]<=20:cur.append(t)
        else:groups.append(cur);cur=[t]
    if cur:groups.append(cur)
    res=[]
    for g in groups:
        vx=sorted({round(r['x0'],1) for r in p.rects if r['width']<1.3 and r['height']>8 and g[0]-1<=r['top']<=g[-1]})
        xs=[]
        for v in vx:
            if not xs or v-xs[-1]>3:xs.append(v)
        res.append(dict(top=g[1],rowH=round(g[2]-g[1],1),rows=len(g)-2,xs=xs,header=g[0]))
    return res
def boxes(p):
    out=[]
    for c in p.curves:
        w,h=c['width'],c['height']
        if c['top']>60 and ((60<w<90 and 85<h<105) or (w>60 and 22<h<70 and not (w>500))):out.append((round(c['x0'],1),round(c['top'],1),round(w,1),round(h,1)))
        if w>500 and 25<h<130 and c['top']>140 and c['top']<800:out.append(('ML',round(c['x0'],1),round(c['top'],1),round(w,1),round(h,1)))
    return sorted(set(out),key=lambda t:str(t))
if __name__=='__main__':
    for n,(d,code) in FORMS.items():
        f=find_pdf(n);pdf=pdfplumber.open(f)
        for pi in (4,):
            p=pdf.pages[pi];ws=p.extract_words()
            print('==',n,d,'cbs',len(cbs(p,ws)),'tables',[(t['top'],t['rows'],len(t['xs'])-1) for t in tables(p)],'boxes',boxes(p))

def dashed(p):
    it=[(o['x0'],o['top'],o['x1'],o['bottom']) for k in('rects','curves') for o in getattr(p,k) if isinstance(o.get('stroking_color'),(tuple,list)) and len(o['stroking_color'])==3 and all(isinstance(v,(int,float)) for v in o['stroking_color']) and tuple(round(v,2) for v in o['stroking_color'])==(0.53,0.53,0.6) and o['top']>20]
    cl=[]
    for b in it:
        m=[c for c in cl if not(b[0]>c[2]+4 or b[2]<c[0]-4 or b[1]>c[3]+4 or b[3]<c[1]-4)]
        n=[min([b[0]]+[c[0] for c in m]),min([b[1]]+[c[1] for c in m]),max([b[2]]+[c[2] for c in m]),max([b[3]]+[c[3] for c in m])]
        cl=[c for c in cl if c not in m]+[n]
    return sorted([(round(a,1),round(b,1),round(c-a,1),round(d-b,1)) for a,b,c,d in cl if c-a>25 and d-b>15],key=lambda t:(t[1],t[0]))
