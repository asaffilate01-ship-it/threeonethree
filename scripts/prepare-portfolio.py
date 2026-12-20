"""Produce separate, unassigned project plans from an owner's private handover."""
import csv,json,re,sys
from pathlib import Path
source,dest=map(Path,sys.argv[1:])
def records(name):
    with (source/(name+'.csv')).open(encoding='utf-8-sig') as file:
        return list(csv.reader(file))[1:]
plans={}
for row in records('Portfolio'):
    code=row[0]
    if not re.fullmatch('[A-Z0-9]{2,32}',code) or code in plans:
        raise ValueError('Invalid code')
    plans[code]=dict(format='compass-1',source=code,product=row[1],territory=row[5],identity=row[10],tasks=[])
seen=set()
for r in records('PA_review_queue'):
    k,c=r[3:5]
    deps=r[14].split('; ') if r[14] else []
    if k in seen or not re.fullmatch(c+'-[A-Z0-9-]{2,40}',k) or any(x not in seen or not x.startswith(c+'-') for x in deps):
        raise ValueError('Invalid task graph')
    if r[2]!='HOLD' or r[10]!='Backlog' or r[12] or r[20]!='Not requested':
        raise ValueError('Only unassigned hold records are supported')
    seen.add(k)
    brief='\n'.join([r[6]+' · '+r[7],r[15],r[16],'Evidence · '+r[17],r[19]])
    plans[c]['tasks'].append(dict(id=k,title=r[8],priority=r[9],brief=re.sub('lovable','build platform',brief,flags=re.I),requires=deps))
dest.mkdir(exist_ok=False)
for code,plan in plans.items():
    folder=dest/('review' if plan['identity']=='Source identity verified' else 'hold')
    folder.mkdir(exist_ok=True)
    (folder/(code+'.json')).write_text(json.dumps(plan,indent=2,ensure_ascii=False),encoding='utf8')
