import re,sys,collections
src=open(sys.argv[1],encoding='utf8').read()
models={}
cur=None
for line in src.splitlines():
    s=line.split('//')[0].strip()
    m=re.match(r'model\s+(\w+)\s*\{',s)
    if m: cur=m.group(1); models[cur]={'fields':{}, 'attrs':[]}; continue
    if s=='}': cur=None; continue
    if not cur or not s: continue
    if s.startswith('@@'): models[cur]['attrs'].append(s); continue
    m=re.match(r'(\w+)\s+(\w+)(\[\])?(\?)?\s*(.*)',s)
    if m:
        n,t,lst,opt,rest=m.groups()
        models[cur]['fields'][n]={'type':t,'list':bool(lst),'opt':bool(opt),'attrs':rest}
scalars={'String','Int','Boolean','DateTime','BigInt','Float','Decimal','Json','Bytes'}
issues=[];info=[]
for mn,m in models.items():
    f=m['fields']
    has_id=any('@id' in v['attrs'] for v in f.values()) or any(a.startswith('@@id') for a in m['attrs'])
    if not has_id: issues.append(f'{mn}: no @id')
    idx=[]  # leading columns that are indexed
    for n,v in f.items():
        if '@unique' in v['attrs'] or '@id' in v['attrs']: idx.append([n])
    for a in m['attrs']:
        mm=re.match(r'@@(index|unique|id)\(\[([^\]]*)\]',a)
        if mm: idx.append([x.strip().split('(')[0] for x in mm.group(2).split(',')])
    for n,v in f.items():
        if v['type'] in models:
            rel=re.search(r'@relation\(([^)]*)\)',v['attrs'])
            if rel and 'fields:' in rel.group(1):
                fk=re.search(r'fields:\s*\[([^\]]*)\]',rel.group(1)).group(1).split(',')
                rf=re.search(r'references:\s*\[([^\]]*)\]',rel.group(1)).group(1).split(',')
                fk=[x.strip() for x in fk]; rf=[x.strip() for x in rf]
                tgt=models[v['type']]['fields']
                for a,b in zip(fk,rf):
                    if a not in f: issues.append(f'{mn}.{n}: FK field {a} missing'); continue
                    if b not in tgt: issues.append(f'{mn}.{n}: ref {v["type"]}.{b} missing'); continue
                    if f[a]['type']!=tgt[b]['type']: issues.append(f'{mn}.{n}: type mismatch {a}:{f[a]["type"]} vs {b}:{tgt[b]["type"]}')
                    if f[a]['opt']!=v['opt']: issues.append(f'{mn}.{n}: optionality of relation vs FK {a} differ')
                od=re.search(r'onDelete:\s*(\w+)',rel.group(1))
                info.append((mn,n,v['type'],fk,od.group(1) if od else 'default',v['opt']))
                if not any(i[:len(fk)]==fk for i in idx): issues.append(f'PERF {mn}.{",".join(fk)}: FK without leading index')
                if od and od.group(1)=='SetNull' and not v['opt']: issues.append(f'{mn}.{n}: SetNull on required relation')
            # opposite side
            opp=[x for x,y in models[v['type']]['fields'].items() if y['type']==mn]
            if not opp: issues.append(f'{mn}.{n}: no opposite relation field on {v["type"]}')
        elif v['type'] not in scalars:
            issues.append(f'{mn}.{n}: unknown type {v["type"]}')
print('models',len(models),'relations(FK)',len(info))
print('onDelete distribution',collections.Counter(i[4] for i in info))
print('ISSUES',len(issues))
for i in issues: print(' -',i)
if '--rels' in sys.argv:
    for i in info: print(i)
