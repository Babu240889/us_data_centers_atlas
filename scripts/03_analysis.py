"""Page 3 analysis (instructor-style). Writes site/backlash.json and build/stats.json.
Restrictions = all 469 passed/enacted local policies, collapsed to places (town if found, else county point),
dated by the earliest dated action at that place."""
import json, math, numpy as np, pandas as pd
from scipy import stats
import statsmodels.api as sm
from statsmodels.stats.outliers_influence import variance_inflation_factor

rng = np.random.default_rng(20261127)
fac = pd.DataFrame(json.load(open('site/facilities.json')))
props = pd.DataFrame(json.load(open('site/proposals.json')))
pol = pd.DataFrame(json.load(open('site/policies.json')))
meta = json.load(open('build/meta.json'))
props['date'] = pd.to_datetime(props.d)
P = props.dropna(subset=['date']).reset_index(drop=True)

def hav(lat1, lon1, lat2, lon2):
    lat1, lon1, lat2, lon2 = map(np.radians, (lat1, lon1, lat2, lon2))
    a = np.sin((lat2 - lat1) / 2) ** 2 + np.cos(lat1) * np.cos(lat2) * np.sin((lon2 - lon1) / 2) ** 2
    return 3958.8 * 2 * np.arcsin(np.sqrt(a))

# ---- collapse to places
pol['key'] = pol.place.str.lower().str.strip() + '|' + pol.ab   # one place per locality name (as in the reference site)
RANK = {'ban': 4, 'moratorium': 3, 'zoning': 2, 'other': 1}
places = []
for k, g in pol.groupby('key'):
    dated = g[g.d.notna()]
    places.append(dict(key=k, lat=g.lat.iloc[0], lon=g.lon.iloc[0], town=int(g.town.iloc[0]),
                       place=g.place.iloc[0].split(',')[0] if g.town.iloc[0] else g.place.iloc[0].split(',')[-1].strip() if ',' in g.place.iloc[0] else g.place.iloc[0],
                       st=g.ab.iloc[0], n=len(g), d=dated.d.min() if len(dated) else None,
                       ty=max(g.ty, key=lambda t: RANK[t])))
R = pd.DataFrame(places)
n_places, n_town, n_cty = len(R), int(R.town.sum()), int((R.town == 0).sum())
R = R[R.d.notna()].copy(); R['date'] = pd.to_datetime(R.d)

# distances
Dop = hav(R.lat.values[:, None], R.lon.values[:, None], fac.lat.values[None, :], fac.lon.values[None, :])
R['op_mi'] = Dop.min(axis=1)
Dpr = hav(R.lat.values[:, None], R.lon.values[:, None], P.lat.values[None, :], P.lon.values[None, :])
R['pr_mi_any'] = Dpr.min(axis=1)
bins = [0, 25, 50, 100, 1e9]; BANDS = ['u25', 'b25_50', 'b50_100', 'o100']
R['band'] = pd.cut(R.op_mi, bins, labels=BANDS, right=False).astype(str)

def q(d):
    return '<2025' if d < pd.Timestamp('2025-01-01') else f"{d.year} Q{(d.month - 1) // 3 + 1}"
R['q'] = R.date.map(q)
order = ['<2025'] + [f'{y} Q{i}' for y in (2025, 2026) for i in (1, 2, 3, 4)]
quarters = []
for qq in order:
    g = R[R.q == qq]
    if qq.startswith('2026 Q4') and len(g) == 0: continue
    quarters.append(dict(q=qq, **{b: int((g.band == b).sum()) for b in BANDS}, total=int(len(g))))

pre = R[R.date < '2025-01-01']; y26 = R[R.date >= '2026-01-01']; y26s = y26[y26.date < '2026-10-01']
headline = dict(
    places=n_places, places_town=n_town, places_county=n_cty, dated=int(len(R)),
    median_pre2025=float(pre.op_mi.median()), median_2026=float(y26.op_mi.median()),
    pre_n=int(len(pre)), pre_u25=int((pre.op_mi < 25).sum()),
    y26_through_sep=int(len(y26s)), y26_u25_share=float((y26.op_mi < 25).mean()),
    y26_o100=int((y26.op_mi >= 100).sum()),
    share_u25_all=float((R.op_mi < 25).mean()), n_50plus=int((R.op_mi >= 50).sum()))

# hubs (single linkage, 25 mi)
F = hav(fac.lat.values[:, None], fac.lon.values[:, None], fac.lat.values[None, :], fac.lon.values[None, :])
parent = list(range(len(fac)))
def find(i):
    while parent[i] != i:
        parent[i] = parent[parent[i]]; i = parent[i]
    return i
for a, b in zip(*np.where(np.triu(F <= 25, 1))):
    ra, rb = find(a), find(b)
    if ra != rb: parent[ra] = rb
fac['hub'] = [find(i) for i in range(len(fac))]
NAMES = {'VA': {'Loudoun': 'Northern Virginia', 'Henrico': 'Richmond'}}
def hub_name(g):
    sts = set(g.st)
    city = g.city.where(g.city != '', g.co).value_counts().index[0]
    if 'VA' in sts and len(g) > 100: return 'Northern Virginia'
    if 'GA' in sts: return 'Atlanta'
    if city in ('Dallas', 'Fort Worth', 'Plano', 'Richardson', 'Carrollton', 'Garland', 'Irving'): return 'Dallas–Fort Worth'
    if 'NJ' in sts and 'NY' in sts: return 'New York–New Jersey'
    if 'VA' in sts: return 'Richmond'
    return city
hubs = []
for h, g in fac.groupby('hub'):
    if len(g) >= 12:
        hubs.append(dict(name=hub_name(g), n=len(g), lat=round(g.lat.mean(), 3), lon=round(g.lon.mean(), 3)))
hubs.sort(key=lambda x: -x['n'])

# proposal first (places since mid-2024)
since = R[R.date >= '2024-07-01'].copy()
def proposal_first(lat, lon, dates):
    d = hav(lat[:, None], lon[:, None], P.lat.values[None, :], P.lon.values[None, :])
    ok = (d <= 25) & (P.date.values[None, :] < dates[:, None])
    hit = ok.any(axis=1); gaps = []; link = []
    for k in range(len(lat)):
        if hit[k]:
            idx = np.where(ok[k])[0]
            first = P.date.values[idx].min()
            gaps.append((dates[k] - first) / np.timedelta64(1, 'D') / 30.44)
            j = idx[np.argmin(d[k, idx])]; link.append(int(j))
        else: link.append(-1)
    return hit, np.array(gaps), link
hit, gaps, link = proposal_first(since.lat.values, since.lon.values, since.date.values)
since['after'] = hit; since['link'] = link
towns = pd.read_csv('geo/us_places.csv')
towns = towns[(towns.lat > 24) & (towns.lat < 50) & (towns.lon > -125) & (towns.lon < -66)]
sims = []; band_rand = {b: [] for b in BANDS}
for _ in range(200):
    t = towns.sample(len(since), random_state=int(rng.integers(1e9)))
    h, _g, _l = proposal_first(t.lat.values, t.lon.values, since.date.values)
    sims.append(h.mean())
    tb = pd.cut(hav(t.lat.values[:, None], t.lon.values[:, None], fac.lat.values[None, :], fac.lon.values[None, :]).min(axis=1), bins, labels=BANDS, right=False).astype(str)
    for b in BANDS:
        m = (tb == b)
        if m.sum(): band_rand[b].append(h[m].mean())
sims = np.array(sims)
band_test = {}
for b in BANDS:
    m = since.band == b
    obs = float(since.after[m].mean()) if m.sum() else None
    rnd = np.array(band_rand[b])
    band_test[b] = dict(n=int(m.sum()), obs=obs, rand=float(rnd.mean()), rand_hi=float(np.percentile(rnd, 97.5)))
# proposals near operating sites
Ppo = hav(P.lat.values[:, None], P.lon.values[:, None], fac.lat.values[None, :], fac.lon.values[None, :]).min(axis=1)
# outliers: 100+ from operating and 50+ from any proposal
R['outlier'] = (R.op_mi >= 100) & (R.pr_mi_any >= 50)
out = R[R.outlier]

PF = dict(n=int(len(since)), share=float(hit.mean()), median_gap_months=float(np.median(gaps)),
          baseline=float(sims.mean()), baseline_ci=[float(np.percentile(sims, 2.5)), float(np.percentile(sims, 97.5))],
          sims=200, n_proposals_dated=int(len(P)), prop_within25_share=float((Ppo <= 25).mean()),
          prop_median_mi=float(np.median(Ppo)), band_test=band_test, no_prior_share=float(1 - hit.mean()))
OUT = dict(n=int(len(out)), by_state={k: int(v) for k, v in out.st.value_counts().items()},
           places=[f"{r.place} ({r.st})" for r in out.itertuples()])

# ---- states
ab2name = dict(zip(pol.ab, pol.st))
states50 = ['AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY']
S = pd.DataFrame(index=states50)
S['operating'] = fac.st.value_counts().reindex(states50, fill_value=0)
S['proposed'] = props.st.value_counts().reindex(states50, fill_value=0)
S['restrictions'] = pol.ab.value_counts().reindex(states50, fill_value=0)
S = S.fillna(0).astype(int)
rho_o, p_o = stats.spearmanr(S.operating, S.restrictions)
rho_p, p_p = stats.spearmanr(S.proposed, S.restrictions)
Y = np.log1p(S.restrictions)
def r2(cols):
    X = sm.add_constant(np.column_stack([np.log1p(S[c]) for c in cols])); return sm.OLS(Y, X).fit().rsquared
def line(c):
    b, a, r, p, se = stats.linregress(np.log1p(S[c]), Y); return dict(a=a, b=b, r2=r * r)
r2o, r2p, r2b = r2(['operating']), r2(['proposed']), r2(['operating', 'proposed'])
explains = dict(op_alone=r2o, pr_alone=r2p, both=r2b, pr_adds=r2b - r2o, op_adds=r2b - r2p, shared=r2b - (r2b - r2o) - (r2b - r2p))

def nb(df, cols):
    X = sm.add_constant(pd.DataFrame({c: np.log2(1 + df[c]) for c in cols}))
    m = sm.NegativeBinomial(df.restrictions, X).fit(disp=0, maxiter=300)
    res = {}
    for c in cols:
        lo, hi = m.conf_int().loc[c]
        res[c] = dict(beta=float(m.params[c]), eff=math.exp(m.params[c]) - 1, lo=math.exp(lo) - 1, hi=math.exp(hi) - 1, p=float(m.pvalues[c]))
    res['const'] = float(m.params['const']); res['alpha'] = float(m.params['alpha'])
    return res, X
full, X = nb(S, ['operating', 'proposed'])
alone_o, _ = nb(S, ['operating']); alone_p, _ = nb(S, ['proposed'])
novatx, _ = nb(S.drop(['VA', 'TX']), ['operating', 'proposed'])
vif = float(variance_inflation_factor(X.values, 1))
r_pred = float(np.corrcoef(X.operating, X.proposed)[0, 1])

out_json = dict(
    meta=meta, headline=headline, quarters=quarters, hubs=hubs, proposal_first=PF, outliers=OUT,
    restrictions=[dict(lat=r.lat, lon=r.lon, d=r.d, place=r.place, st=r.st, ty=r.ty, mi=round(float(r.op_mi), 1), band=r.band,
                       out=int(r.outlier)) for r in R.itertuples()],
    links=[dict(lat=r.lat, lon=r.lon, d=r.d, after=int(r.after),
                plat=float(P.lat[r.link]) if r.link >= 0 else None, plon=float(P.lon[r.link]) if r.link >= 0 else None)
           for r in since.itertuples()],
    proposals=[dict(lat=p.lat, lon=p.lon, d=p.d) for p in P.itertuples()],
    states=[dict(st=s, name=ab2name.get(s, s), **{k: int(v) for k, v in S.loc[s].items()}) for s in states50],
    spearman=dict(operating=dict(rho=rho_o, p=p_o), proposed=dict(rho=rho_p, p=p_p)),
    lines=dict(operating=line('operating'), proposed=line('proposed')), explains=explains,
    nb=dict(full=full, alone_operating=alone_o['operating'], alone_proposed=alone_p['proposed'],
            without_va_tx=novatx, vif=vif, r_predictors=r_pred))
json.dump(out_json, open('site/backlash.json', 'w'), separators=(',', ':'), default=float)
small = {k: v for k, v in out_json.items() if k not in ('restrictions', 'links', 'proposals', 'states')}
json.dump(small, open('build/stats.json', 'w'), indent=1, default=float)
print(json.dumps(small, indent=1, default=lambda x: round(float(x), 3)))
print({s: S.loc[s].to_dict() for s in ['MI', 'NC', 'TX', 'WI', 'KS', 'TN']})
