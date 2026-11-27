import pandas as pd, json, re, unicodedata
from shapely.geometry import shape, Point
from shapely.strtree import STRtree
ST = {"Alabama":("AL","01"),"Alaska":("AK","02"),"Arizona":("AZ","04"),"Arkansas":("AR","05"),"California":("CA","06"),"Colorado":("CO","08"),"Connecticut":("CT","09"),"Delaware":("DE","10"),"District of Columbia":("DC","11"),"Florida":("FL","12"),"Georgia":("GA","13"),"Hawaii":("HI","15"),"Idaho":("ID","16"),"Illinois":("IL","17"),"Indiana":("IN","18"),"Iowa":("IA","19"),"Kansas":("KS","20"),"Kentucky":("KY","21"),"Louisiana":("LA","22"),"Maine":("ME","23"),"Maryland":("MD","24"),"Massachusetts":("MA","25"),"Michigan":("MI","26"),"Minnesota":("MN","27"),"Mississippi":("MS","28"),"Missouri":("MO","29"),"Montana":("MT","30"),"Nebraska":("NE","31"),"Nevada":("NV","32"),"New Hampshire":("NH","33"),"New Jersey":("NJ","34"),"New Mexico":("NM","35"),"New York":("NY","36"),"North Carolina":("NC","37"),"North Dakota":("ND","38"),"Ohio":("OH","39"),"Oklahoma":("OK","40"),"Oregon":("OR","41"),"Pennsylvania":("PA","42"),"Rhode Island":("RI","44"),"South Carolina":("SC","45"),"South Dakota":("SD","46"),"Tennessee":("TN","47"),"Texas":("TX","48"),"Utah":("UT","49"),"Vermont":("VT","50"),"Virginia":("VA","51"),"Washington":("WA","53"),"West Virginia":("WV","54"),"Wisconsin":("WI","55"),"Wyoming":("WY","56")}
ALIAS={'Lousiana':'Louisiana'}
AB2NAME={v[0]:k for k,v in ST.items()}; FIPS2AB={v[1]:v[0] for v in ST.values()}
def norm(s):
    s=unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()
    s=s.replace('saint ','st. ').replace('st ','st. ').replace('ste. ','ste ').replace('.', '')
    return re.sub(r'[^a-z ]','',s).strip()
gj=json.load(open('geo/counties.geojson'))
cty={}; geoms=[]; ids=[]
for f in gj['features']:
    fid=f['id']; nm=f['properties']['name']; ab=FIPS2AB.get(fid[:2])
    if not ab: continue
    cty.setdefault((ab,norm(nm)),[]).append(fid)
    geoms.append(shape(f['geometry'])); ids.append(fid)
tree=STRtree(geoms)
def county_at(lat,lon):
    pt=Point(lon,lat)
    for i in tree.query(pt):
        if geoms[i].contains(pt): return ids[i]
    return None
NAMES={f['id']:f['properties']['name'] for f in gj['features']}
pl=pd.read_csv('geo/us_places.csv')
pl['k']=pl.name.map(norm)
pl=pl.sort_values('population',ascending=False).drop_duplicates(['state','k'])
P={(r.state,r.k):(r.lat,r.lon,r.population) for r in pl.itertuples()}

def find_county(ab,name):
    n=norm(re.sub(r'\b(county|counties|parish|borough|city and borough|census area|municipality)\b','',name,flags=re.I))
    if (ab,n) in cty:
        c=cty[(ab,n)]
        return c[0] if len(c)==1 else sorted(c)[0]   # VA city/county name clash -> county (lower fips)
    return None
def place(ab,name):
    n=norm(re.sub(r'^(city|town|village|township|borough) of ','',name.strip(),flags=re.I))
    n2=re.sub(r' (city|town|village|township|charter township|borough)$','',n)
    for k in (n,n2):
        if (ab,k) in P: return P[(ab,k)]
    return None

p=pd.read_csv('data/policies.csv',dtype=str,keep_default_na=False)
L=p[(p.level_of_government=='Local')&p.status.isin(['Passed','Signed/Enacted'])].copy()
out=[]; unresolved=[]; mism=[]; badc=[]
# Corrections found by the Prompt 3 check (see build/corrections.json)
FIX={'72439':dict(state='South Carolina',locality='Laurens County',why='Filed under Alabama; source is the Laurens County Advertiser (Laurens, SC). Alabama has no Laurens County.'),
     '72499':dict(locality='Clarke County',why='Consolidated Athens-Clarke County = Clarke County (13059).'),
     '72502':dict(locality='Richmond County',why='Consolidated Augusta-Richmond County = Richmond County (13245).'),
     '72570':dict(locality='Dubuque County',why='Misspelled "Dubeque".'),
     '72848':dict(locality='Royalton, Windsor County',why='Misspelled "Winsdor".'),
     '72772':dict(locality='Washington Township, Montgomery County',why='Misspelled "Mongtomery"; Washington Township is in Montgomery County.'),
     '72669':dict(locality='North Mankato, Nicollet County',why='Misspelled "Nicolett".')}
L['state']=L.state.replace({'Lousiana':'Louisiana'})
for i,f in FIX.items():
    for k in ('state','locality'):
        if k in f: L.loc[L.id==i,k]=f[k]
json.dump([dict(id=i,**f) for i,f in FIX.items()]+[dict(id='(3 rows)',state='Louisiana',why='State misspelled "Lousiana".')],open('build/corrections.json','w'),indent=1)
for r in L.itertuples():
    stn=ALIAS.get(r.state.strip(),r.state.strip()); ab=ST[stn][0]; loc=r.locality.strip()
    parts=[x.strip() for x in loc.split(',') if x.strip()]
    counties=[]; town=None; tll=None
    # multi-county "A, B, C Counties"
    if re.search(r'Counties$',loc):
        names=re.split(r',| and ',re.sub(r'Counties$','',loc))
        first=parts[0]
        for nm in names:
            nm=nm.strip()
            if not nm: continue
            c=find_county(ab,nm)
            if c: counties.append(c)
            elif nm==first: town=nm
    else:
        for x in parts:
            if re.search(r'\b(County|Parish|Borough)\b',x) and not re.match(r'(City|Town) of',x):
                c=find_county(ab,x)
                if c: counties.append(c)
                else: badc.append((r.id,loc,r.state,x))
            elif town is None: town=x
    if town:
        g=place(ab,town)
        if g:
            tll=(g[0],g[1]); c=county_at(*tll)
            if c and not counties: counties=[c]
            elif c and counties and c not in counties: mism.append((r.id,loc,r.state,town,NAMES.get(c),[NAMES[x] for x in counties])); tll=None
    if not counties and town:   # independent city / county named without "County"
        c=find_county(ab,town)
        if c: counties=[c]
    rec=dict(id=r.id,locality=loc,state=r.state,ab=ab,counties=counties,town=town if tll else None,
             lat=tll[0] if tll else None,lon=tll[1] if tll else None)
    out.append(rec)
    if not counties: unresolved.append((r.id,loc,r.state,r.url[:90]))
json.dump(out,open('build/policy_geo.json','w'))
print('resolved',sum(1 for o in out if o['counties']),'of',len(out),'; town-placed',sum(1 for o in out if o['lat']))
print('TOWN NOT IN NAMED COUNTY',len(mism))
for m in mism: print(m)
print('COUNTY NAME NOT FOUND',badc)
print('UNRESOLVED',len(unresolved))
for u in unresolved: print(u)
