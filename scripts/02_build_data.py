"""Build site data files from data/fractracker_*.csv, data/policies.csv and build/policy_geo.json.
Outputs: site/facilities.json, site/policies.json, site/proposals.json, data/*_for_*.csv, build/meta.json
"""
import pandas as pd, json, glob, re, math
from shapely.geometry import shape

REFRESH = json.load(open('data_meta.json'))['refreshed']  # YYYY-MM-DD
ft_file = sorted(glob.glob('data/fractracker_*.csv'))[-1]
f = pd.read_csv(ft_file, dtype=str, keep_default_na=False)
f['lat'] = pd.to_numeric(f.lat, errors='coerce'); f['lon'] = pd.to_numeric(f.long, errors='coerce')
f = f.dropna(subset=['lat', 'lon'])
f['created'] = pd.to_datetime(f.date_created, format='%m/%d/%Y', errors='coerce')

def mw_single(v):
    v = v.replace(',', '').strip()
    return float(v) if re.fullmatch(r'\d+(\.\d+)?', v) else None

SIZE = {'Small (0-10 MW)': 1, 'Medium (11-50 MW)': 2, 'Large (51-99 MW)': 3,
        'Hyperscale (100-999 MW)': 4, 'Mega campus (>1,000 MW)': 5}
def links(r, cols):
    return [r[c] for c in cols if r[c].startswith('http')]

op = f[f.status == 'Operating']
fac = []
for _, r in op.iterrows():
    fac.append(dict(
        n=r.facility_name, op=r.operator_name, t=r.tenant, city=r.city, st=r.state, co=r.county,
        lat=round(r.lat, 5), lon=round(r.lon, 5), sz=r.sizerank or 'Unknown', s=SIZE.get(r.sizerank, 0),
        mw=r.mw, mwv=mw_single(r.mw), pb=1 if r.community_pushback == 'Yes' else 0,
        conf=r.location_confidence or 'Unknown', pur=r.purpose, adv=r.advocacy_information,
        res=r.resistance_status,
        cg=links(r, ['community_group_website_1', 'community_group_website_2', 'petition_url']),
        src=links(r, [f'info_source_{i}' for i in range(1, 9)])))
json.dump(fac, open('site/facilities.json', 'w'), separators=(',', ':'))

PROP_STATUSES = ['Proposed', 'Approved/Permitted/Under construction', 'Suspended', 'Expanding', 'Cancelled', 'Pre-proposal']
pr = f[f.status.isin(PROP_STATUSES)]
props = [dict(n=r.facility_name, st=r.state, s=r.status, lat=round(r.lat, 4), lon=round(r.lon, 4),
              d=r.created.strftime('%Y-%m-%d') if pd.notna(r.created) else None) for _, r in pr.iterrows()]
json.dump(props, open('site/proposals.json', 'w'), separators=(',', ':'))

# ---- policies
p = pd.read_csv('data/policies.csv', dtype=str, keep_default_na=False)
geo = {g['id']: g for g in json.load(open('build/policy_geo.json'))}
fixes = {c['id']: c for c in json.load(open('build/corrections.json'))}
L = p[(p.level_of_government == 'Local') & p.status.isin(['Passed', 'Signed/Enacted'])].copy()

def cat(m, name=''):
    # A record tagged both moratorium and ban, or titled as a moratorium, counts as a moratorium.
    m = m.lower(); n = name.lower()
    if 'moratorium' in m or 'moratorium' in n: return 'moratorium'
    if 'ban' in m: return 'ban'
    return 'zoning'   # zoning, land use, setbacks, noise, water... (and 7 tax/permit actions, as in the reference site)

cents = {}
for ft in json.load(open('geo/counties.geojson'))['features']:
    c = shape(ft['geometry']).representative_point(); cents[ft['id']] = (round(c.y, 4), round(c.x, 4))

pol = []
for _, r in L.iterrows():
    g = geo[r.id]
    end = r.end_date_moratorium.strip()[:10] or None
    typ = cat(r.key_mechanism, r['name'])
    lat, lon = (g['lat'], g['lon']) if g['lat'] else cents[g['counties'][0]]
    pol.append(dict(
        id=r.id, place=g['locality'] if r.id not in fixes else fixes[r.id].get('locality', g['locality']),
        st=fixes.get(r.id, {}).get('state', g['state']), ab=g['ab'], fips=g['counties'], ty=typ,
        mech=r.key_mechanism, name=r['name'], d=r.last_action_date or None, end=end,
        exp=1 if (typ == 'moratorium' and end and end < REFRESH) else 0,
        lat=lat, lon=lon, town=1 if g['lat'] else 0,
        desc=r.description[:400], url=r.url or r.source_info or r.url2,
        fixed=fixes.get(r.id, {}).get('why')))
json.dump(pol, open('site/policies.json', 'w'), separators=(',', ':'))

# ---- chart CSVs (prompts 9, 10)
P = pd.DataFrame(pol)
P['year'] = P.d.str[:4]
lab = {'moratorium': 'Moratoria', 'ban': 'Bans', 'zoning': 'Zoning & siting rules'}
yt = P[P.year.notna()].pivot_table(index='year', columns='ty', values='id', aggfunc='count', fill_value=0)
yt = yt.rename(columns=lab)[['Moratoria', 'Zoning & siting rules', 'Bans']]
yt = yt.reindex([str(y) for y in range(int(yt.index.min()), int(REFRESH[:4]) + 1)], fill_value=0)
yt['Total'] = yt.sum(axis=1)
yt.index.name = 'Year'; yt.to_csv('data/actions_per_year_for_datawrapper.csv')
tm = P.groupby(['st', 'ty']).size().reset_index(name='Actions')
tm['Type'] = tm.ty.map({'moratorium': 'Moratorium', 'ban': 'Ban', 'zoning': 'Zoning & siting rules'}); tm = tm.rename(columns={'st': 'State'})[['State', 'Type', 'Actions']]
tm.sort_values(['State', 'Type']).to_csv('data/actions_by_state_type_for_flourish.csv', index=False)

meta = dict(refreshed=REFRESH, ft_file=ft_file, ft_latest=f.created.max().strftime('%Y-%m-%d'),
            pol_latest=p.created_at.str[:10].max(), n_fac=len(fac), n_prop=len(props), n_pol=len(pol),
            n_counties=len({c for x in pol for c in x['fips']}),
            n_restrictions=len(P))
json.dump(meta, open('build/meta.json', 'w'), indent=1)
print(meta); print(P.ty.value_counts().to_dict(), 'expired', int(P.exp.sum()))
