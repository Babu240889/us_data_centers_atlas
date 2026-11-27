{
const CHARTS = {
  dw: {img: 'trend.png', url: 'https://datawrapper.dwcdn.net/KGSXd/', alt: 'Datawrapper line chart: local data center actions passed per year, by type'},
  fl: {img: 'treemap.png', url: 'https://public.flourish.studio/visualisation/31064887/', alt: 'Flourish treemap: local data center restrictions by state and type'}
};
const SITE_UPDATED = '2026-11-27';
const ST = {AL:'Alabama',AK:'Alaska',AZ:'Arizona',AR:'Arkansas',CA:'California',CO:'Colorado',CT:'Connecticut',DE:'Delaware',DC:'District of Columbia',FL:'Florida',GA:'Georgia',HI:'Hawaii',ID:'Idaho',IL:'Illinois',IN:'Indiana',IA:'Iowa',KS:'Kansas',KY:'Kentucky',LA:'Louisiana',ME:'Maine',MD:'Maryland',MA:'Massachusetts',MI:'Michigan',MN:'Minnesota',MS:'Mississippi',MO:'Missouri',MT:'Montana',NE:'Nebraska',NV:'Nevada',NH:'New Hampshire',NJ:'New Jersey',NM:'New Mexico',NY:'New York',NC:'North Carolina',ND:'North Dakota',OH:'Ohio',OK:'Oklahoma',OR:'Oregon',PA:'Pennsylvania',RI:'Rhode Island',SC:'South Carolina',SD:'South Dakota',TN:'Tennessee',TX:'Texas',UT:'Utah',VT:'Vermont',VA:'Virginia',WA:'Washington',WV:'West Virginia',WI:'Wisconsin',WY:'Wyoming'};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = d3.format(',');
const fdate = s => s ? new Date(s + 'T12:00:00').toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric'}) : '—';
const fdateLong = s => new Date(s + 'T12:00:00').toLocaleDateString('en-US', {month: 'long', day: 'numeric', year: 'numeric'});
const proj = d3.geoAlbersUsa().scale(1300).translate([487.5, 305]);
const tip = document.getElementById('tip');
const showTip = (e, h) => { tip.innerHTML = h; tip.style.display = 'block'; tip.style.left = Math.min(e.clientX + 14, innerWidth - 285) + 'px'; tip.style.top = (e.clientY + 14) + 'px'; };
const hideTip = () => { tip.style.display = 'none'; };
const q = d => `<span class="q" tabindex="0" data-d="${esc(d)}" aria-label="${esc(d)}">?</span>`;
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; } };
const links = arr => arr.map(u => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(host(u))}</a>`).join(' · ');
const pct = x => Math.round(x * 100) + '%';
const eff = x => (x >= 0 ? '+' : '−') + Math.abs(Math.round(x * 100)) + '%';
const pv = p => p < 0.001 ? 'p < 0.001' : 'p = ' + p.toFixed(2);
const SRC_FT = 'Data provided by FracTracker Alliance (2026). Accessed via https://www.fractracker.org/data-centers/.';

// dark mode
const root = document.documentElement, modeBtn = document.getElementById('mode');
const setMode = m => { if (m === 'dark') root.dataset.mode = 'dark'; else delete root.dataset.mode; modeBtn.setAttribute('aria-label', m === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'); try { localStorage.setItem('atlas-mode', m); } catch (e) {} };
try { if (localStorage.getItem('atlas-mode') === 'dark') setMode('dark'); } catch (e) {}
modeBtn.addEventListener('click', () => setMode(root.dataset.mode === 'dark' ? 'light' : 'dark'));

// routing
const PAGES = ['operating', 'restrictions', 'backlash', 'howto'];
let resizers = [];
function route() {
  const h = location.hash.slice(1);
  const page = PAGES.includes(h) ? h : (h.startsWith('h-') ? 'howto' : 'operating');
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('on', p.dataset.page === page));
  document.querySelectorAll('nav.tabs a').forEach(a => a.getAttribute('href') === '#' + page ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (h.startsWith('h-')) document.getElementById(h)?.scrollIntoView(); else window.scrollTo(0, 0);
  resizers.forEach(f => f());
}
addEventListener('hashchange', route);
function addZoom(svg, g, onZoom) {
  const z = d3.zoom().scaleExtent([1, 14]).translateExtent([[0, 0], [975, 610]]).on('zoom', e => { g.attr('transform', e.transform); onZoom && onZoom(e.transform.k); });
  svg.call(z).on('dblclick.zoom', null);
  svg.node().parentNode.querySelectorAll('.zoom button').forEach(b => b.addEventListener('click', () => {
    const t = b.dataset.z; if (t === 'reset') svg.transition().duration(400).call(z.transform, d3.zoomIdentity); else svg.transition().duration(300).call(z.scaleBy, t === 'in' ? 1.8 : 1 / 1.8);
  }));
}
function table(el, cols, rows, key) {
  let k = key, dir = -1;
  const draw = () => {
    const r = rows.slice().sort((a, b) => { const x = a[k], y = b[k]; return (typeof x === 'string' ? x.localeCompare(y) : x - y) * dir || a.name?.localeCompare?.(b.name); });
    el.innerHTML = `<thead><tr>${cols.map(c => `<th class="${c.n ? 'n' : ''}${c.k === k ? ' sorted' : ''}" data-k="${c.k}">${esc(c.label)}${c.k === k ? (dir < 0 ? ' ▾' : ' ▴') : ''}${c.d ? q(c.d) : ''}</th>`).join('')}</tr></thead><tbody>${r.map(row => `<tr>${cols.map(c => `<td class="${c.n ? 'n' : ''}">${c.f ? c.f(row) : esc(row[c.k])}</td>`).join('')}</tr>`).join('')}</tbody>`;
    el.querySelectorAll('th').forEach(th => th.addEventListener('click', e => { if (e.target.classList.contains('q')) return; const nk = th.dataset.k; if (nk === k) dir = -dir; else { k = nk; dir = typeof rows[0][nk] === 'string' ? 1 : -1; } draw(); }));
  };
  draw();
}

Promise.all(['facilities.json', 'policies.json', 'backlash.json', 'us-albers.json'].map(f => fetch(f).then(r => r.json()))).then(([FAC, POL, BK, US]) => {
  const M = BK.meta, path = d3.geoPath();
  const nationF = topojson.feature(US, US.objects.nation), stMesh = topojson.mesh(US, US.objects.states, (a, b) => a !== b);
  const counties = topojson.feature(US, US.objects.counties);
  const updated = `Last updated: ${fdateLong(SITE_UPDATED)}; Last data refresh on <b>${fdateLong(M.refreshed)}</b>`;
  const base = svg => { const g = svg.append('g'); g.append('path').attr('d', path(nationF)).attr('fill', 'var(--land)'); g.append('path').attr('class', 'stl').attr('d', path(stMesh)).attr('fill', 'none').attr('stroke', 'var(--stl)').attr('stroke-width', 1); return g; };

  // ======================= PAGE 1 =======================
  FAC.forEach((f, i) => { f.i = i; f.xy = proj([f.lon, f.lat]); const nums = (f.mw || '').replace(/,/g, '').match(/\d+(\.\d+)?/g); f.mwmax = nums ? Math.max(...nums.map(Number)) : 0; f.mwmin = nums ? Number(nums[0]) : 0; });
  const fac = FAC.filter(f => f.xy);
  const R = [2, 2.4, 3, 3.8, 5, 7.5];
    const opName = f => /^(Amazon|AWS)/i.test(f.op || '') ? 'Amazon' : f.op;
  const _oc = d3.rollups(FAC.filter(f => f.op), v => v.length, opName).sort((a, b) => b[1] - a[1]);
  function kpis(list) {
    const oc = d3.rollups(list.filter(f => f.op), v => v.length, opName).sort((a, b) => b[1] - a[1]);
    document.getElementById('op-kpis').innerHTML = [[fmt(list.length), 'operating data centers'], [new Set(list.map(f => f.st)).size, 'states'], [list.filter(f => f.s >= 4).length, 'hyperscale or mega campuses'], [oc.length ? oc[0][0] : '—', oc.length ? `top operator (${oc[0][1]} sites)` : 'top operator']].map(([b, s]) => `<div class="kpi"><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('');
  }
  const dk = (r, fill, extra = '') => `<svg width="${2 * r + 4}" height="${2 * r + 4}"><circle cx="${r + 2}" cy="${r + 2}" r="${r}" fill="${fill}" ${extra}/></svg>`;
  document.getElementById('op-legend').innerHTML = `<li style="color:var(--ink);font-weight:500">${dk(5, 'var(--pb)')}Community pushback reported</li><li>${dk(5, 'var(--dot)')}No pushback reported</li>
    <li style="margin-top:8px">${dk(9, 'var(--dot)')}Mega campus (1,000+ MW)</li><li>${dk(6.5, 'var(--dot)')}Hyperscale (100–999 MW)</li>
    <li class="row2">${dk(4.5, 'var(--dot)')}Large (51–99 MW)</li><li class="row2">${dk(3.6, 'var(--dot)')}Medium (11–50 MW)</li><br>
    <li class="row2">${dk(2.6, 'var(--dot)')}Small (up to 10 MW)</li><li class="row2">${dk(2.4, 'var(--dot)')}Size not reported</li>
    <li>${dk(6, 'none', 'stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="3 3"')}Approximate location (medium or low confidence)</li>`;
  const svg1 = d3.select('#op-map'), g1 = base(svg1);
  const dots = g1.append('g').selectAll('circle').data(fac.slice().sort((a, b) => b.s - a.s || a.pb - b.pb)).join('circle')
    .attr('cx', d => d.xy[0]).attr('cy', d => d.xy[1]).attr('r', d => R[d.s]).attr('fill', d => d.pb ? 'var(--pb)' : 'var(--dot)').attr('fill-opacity', .85)
    .attr('stroke', d => d.conf !== 'High' ? 'var(--ink)' : 'var(--card)').attr('stroke-width', d => d.conf !== 'High' ? 1.2 : .5).attr('stroke-dasharray', d => d.conf !== 'High' ? '2 2' : null).style('cursor', 'pointer')
    .on('mousemove', (e, d) => showTip(e, `<b>${esc(d.n)}</b><br>${esc(d.op || 'Operator not listed')} · ${esc([d.city, d.st].filter(Boolean).join(', '))}${d.mw ? ' · ' + esc(d.mw) + ' MW' : ''}${d.pb ? '<br><b style="color:var(--pb)">Community pushback reported</b>' : ''}`))
    .on('mouseleave', hideTip).on('click', (e, d) => facDetail(d));
  dots.filter(d => d.pb).raise();
  let k1 = 1;
  addZoom(svg1, g1, k => { k1 = k; dots.attr('r', d => R[d.s] / Math.sqrt(k)).attr('stroke-width', d => (d.conf !== 'High' ? 1.2 : .5) / k); g1.selectAll('.stl').attr('stroke-width', 1 / k); });
  const panel1 = document.getElementById('op-panel');
  const bySize = list => list.slice().sort((a, b) => b.s - a.s || (b.mwv != null) - (a.mwv != null) || (b.mwv || 0) - (a.mwv || 0) || a.i - b.i);
  const largest = bySize(FAC).slice(0, 25);
  const fmeta = d => [d.op || 'Operator not listed', [d.city, d.st].filter(Boolean).join(', '), d.mw ? d.mw + ' MW' : (d.s ? d.sz.replace('-', '–') : '')].filter(Boolean).map(esc).join(' · ');
  let lastList = null;
  function facList(list, title, sub) {
    lastList = [list, title, sub];
    panel1.innerHTML = `<h2>${esc(title)}</h2><p class="sub">${esc(sub)}</p><ul class="list">${list.map(d => `<li class="click" data-i="${d.i}"><div class="t">${esc(d.n)}</div><div class="meta">${fmeta(d)}</div></li>`).join('') || '<li class="meta">No matching sites.</li>'}</ul>`;
    panel1.querySelectorAll('li.click').forEach(li => { const i = +li.dataset.i; li.addEventListener('mouseenter', () => hl(i)); li.addEventListener('mouseleave', () => hl(null)); li.addEventListener('click', () => facDetail(FAC[i])); });
  }
  function hl(i) { dots.attr('stroke', d => d.i === i ? '#000' : (d.conf !== 'High' ? 'var(--ink)' : 'var(--card)')).attr('stroke-width', d => (d.i === i ? 3 : d.conf !== 'High' ? 1.2 : .5) / k1); if (i != null) dots.filter(d => d.i === i).raise(); }
  function facDetail(d) {
    const rows = [['Operator', d.op], ['Tenant', d.t], ['Location', [d.city, d.co && (d.co + ' County'), ST[d.st] || d.st].filter(Boolean).join(', ')], ['Size', d.sz], ['Capacity', d.mw ? d.mw + ' MW' : ''], ['Purpose', d.pur], ['Location confidence', d.conf], ['Community pushback', d.pb ? 'Yes' : 'None reported'], ['Resistance status', d.res]].filter(r => r[1]);
    panel1.innerHTML = `<button class="pill" id="op-back" style="min-height:36px;padding:4px 12px;font-size:14px">← Back</button><h2 style="margin-top:12px">${esc(d.n)}</h2>
      <ul class="list">${rows.map(r => `<li style="padding:8px 0"><div class="meta" style="margin:0">${esc(r[0])}</div>${esc(r[1])}</li>`).join('')}</ul>
      ${d.adv ? `<p class="note">${esc(d.adv)}</p>` : ''}
      ${d.pb ? `<p><b>Community pushback links:</b><br>${d.cg.length ? links(d.cg) : '<span class="note">FracTracker reports pushback here but lists no community group or petition link.</span>'}</p>` : ''}
      <p><b>Sources:</b> ${d.src.length ? links(d.src) : 'none listed'}</p>`;
    document.getElementById('op-back').onclick = () => facList(...lastList); hl(d.i);
  }
  const search = document.getElementById('op-search'), pbOnly = document.getElementById('op-pb');
  const match = d => { const t = search.value.trim().toLowerCase(); return (!pbOnly.checked || d.pb) && (!t || [d.n, d.op, d.t, d.city, d.st, ST[d.st], d.co].join(' ').toLowerCase().includes(t)); };
  function refilter(full) {
    const r = FAC.filter(match); dots.attr('display', d => match(d) ? null : 'none'); kpis(r);
    if (full && search.value.trim()) facList(bySize(r), `Results for “${search.value.trim()}”`, `${r.length} of ${FAC.length} sites match. Click one, or a dot on the map.`);
    else { const top = bySize(r).slice(0, 25); facList(top, 'Largest facilities shown', `Top ${top.length} of ${r.length} by size. Click one, or a dot on the map.`); }
  }
  search.addEventListener('input', () => refilter(false));
  search.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); refilter(true); } });
  pbOnly.addEventListener('change', () => refilter(false));
  refilter(false);
  const byS = d3.groups(FAC, d => d.st).map(([st, g]) => { const oc = d3.rollups(g.filter(d => d.op), v => v.length, opName).sort((a, b) => b[1] - a[1]); return {name: ST[st] || st, fac: g.length, hy: g.filter(d => d.s >= 4).length, mwn: g.filter(d => d.mwv != null).length, mw: Math.round(d3.sum(g, d => d.mwv || 0)), top: oc.length ? `${oc[0][0]} (${oc[0][1]})` : '—'}; });
  table(document.getElementById('op-table'), [
    {k: 'name', label: 'State'},
    {k: 'fac', label: 'Facilities', n: 1, d: 'Operating data centers FracTracker lists in the state, at any location-confidence level.'},
    {k: 'hy', label: 'Hyperscale or mega', n: 1, d: 'Facilities in FracTracker’s two largest size classes: hyperscale (100–999 MW) or mega campus (1,000+ MW).'},
    {k: 'mwn', label: 'With reported MW', n: 1, d: 'Facilities that have a single capacity figure in FracTracker’s data. Ranges and blanks are not counted.'},
    {k: 'mw', label: 'Reported MW', n: 1, f: r => fmt(r.mw), d: 'The capacity of just those facilities, added up. A minimum, not the state’s total capacity.'},
    {k: 'top', label: 'Top operator', d: 'The operator with the most operating facilities in the state, with its count.'}
  ], byS, 'fac');
  const va = byS.find(r => r.name === 'Virginia');
  document.getElementById('op-mwnote').innerHTML = `<b style="color:var(--ink)">With reported MW</b> counts the facilities in each state that have a capacity figure in FracTracker’s data. <b style="color:var(--ink)">Reported MW</b> adds up the capacity of just those facilities. Sites with no capacity listed, or listed only as a range such as “150–400”, are left out, so Reported MW is a minimum. For example, Virginia has ${va.fac} operating data centers, but only ${va.mwn} have a reported capacity, and those ${va.mwn} total ${fmt(va.mw)} MW.`;
  const conf = d3.rollup(FAC, v => v.length, f => f.conf);
  document.getElementById('op-notes').innerHTML = `<p>Map notes: all rows from the "FracTracker Data Centers" sheet with status Operating (${FAC.length} facilities, of which ${conf.get('High') || 0} have high location confidence, ${conf.get('Medium') || 0} medium and ${conf.get('Low') || 0} low; latest record update ${fdate(M.ft_latest)}). Dot size and color follow the sheet's size class; ${FAC.filter(f => !f.s).length} facilities have no size reported. Reported MW totals use only rows with a single number and skip ranges such as "150-400".</p>
    <p>Data source: <a href="https://www.fractracker.org/data-centers/">FracTracker Alliance, Data Centers Identified by FracTracker Alliance</a>. ${SRC_FT} FracTracker provides the data as is and notes that its list of existing data centers is still being filled in, so this map undercounts operating facilities. ${updated} [FracTracker Alliance: most recent record ${fdateLong(M.ft_latest)}].</p>`;

  // ======================= PAGE 2 =======================
  const TCOL = {ban: 'var(--ban)', moratorium: 'var(--mor)', expired: 'var(--morx)', zoning: 'var(--zon)'};
  const TLAB = {moratorium: 'Moratorium', ban: 'Ban', zoning: 'Zoning & siting rules'};
  POL.forEach((p, i) => p.i = i);
  const months = []; for (let d = new Date(2019, 7, 15); d <= new Date(M.refreshed + 'T12:00:00'); d.setMonth(d.getMonth() + 1)) months.push(d.toISOString().slice(0, 7));
  const mEl = document.getElementById('rs-month'), mOut = document.getElementById('rs-month-out');
  mEl.min = 0; mEl.max = months.length - 1; mEl.value = months.length - 1;
  const S2 = {types: new Set(['moratorium', 'ban', 'zoning']), hide: false, focus: null, county: null};
  const atEnd = () => +mEl.value === months.length - 1;
  const day = () => atEnd() ? M.refreshed : new Date(+months[+mEl.value].slice(0, 4), +months[+mEl.value].slice(5, 7), 0).toISOString().slice(0, 10);
  const cls = (p, dd) => p.ty === 'moratorium' && p.end && p.end < dd ? 'expired' : p.ty;
  const RK = {ban: 4, moratorium: 3, expired: 2, zoning: 1};
  function vis() { const dd = day(), cut = months[+mEl.value]; return POL.filter(p => S2.types.has(p.ty) && (p.d ? p.d.slice(0, 7) <= cut : atEnd()) && !(S2.hide && cls(p, dd) === 'expired') && (!S2.focus || cls(p, dd) === S2.focus || (S2.focus === 'moratorium' && p.ty === 'moratorium' && cls(p, dd) !== 'expired'))); }
  const cnt = t => POL.filter(p => p.ty === t).length;
  document.getElementById('rs-pills').innerHTML = ['moratorium', 'ban', 'zoning'].map(t => `<button class="pill" aria-pressed="true" data-t="${t}"><span class="sw" style="background:${TCOL[t]}"></span>${TLAB[t]} <span class="c">${cnt(t)}</span></button>`).join('');
  const LEG = [['ban', 'Ban'], ['moratorium', 'Moratorium in effect'], ['expired', 'Moratorium expired'], ['zoning', 'Zoning & siting rules only']];
  document.getElementById('rs-legend').innerHTML = LEG.map(([k, l]) => `<li class="${k === 'ban' || k === 'moratorium' ? 'row2' : ''}"><button data-f="${k}" aria-pressed="false"><span class="sw" style="background:${TCOL[k]}"></span>${l}</button></li>`).join('');
  const svg2 = d3.select('#rs-map'), g2 = svg2.append('g');
  g2.append('path').attr('d', path(nationF)).attr('fill', 'var(--land)');
  const byF = new Map(); POL.forEach(p => p.fips.forEach(f => { if (!byF.has(f)) byF.set(f, []); byF.get(f).push(p); }));
  const cty = g2.append('g').selectAll('path').data(counties.features).join('path').attr('d', path).attr('stroke', 'var(--stl)').attr('stroke-width', .2)
    .style('cursor', d => byF.has(d.id) ? 'pointer' : null)
    .on('mousemove', (e, d) => { if (!byF.has(d.id)) return hideTip(); const l = byF.get(d.id); showTip(e, `<b>${esc(d.properties.name)}, ${esc(l[0].st)}</b><br>${l.length} local polic${l.length === 1 ? 'y' : 'ies'}`); })
    .on('mouseleave', hideTip).on('click', (e, d) => { if (byF.has(d.id)) { S2.county = d.id; draw2(); } });
  const st2 = g2.append('path').attr('d', path(stMesh)).attr('fill', 'none').attr('stroke', 'var(--stl)').attr('stroke-width', 1.2).attr('pointer-events', 'none');
  const hl2 = g2.append('g').attr('pointer-events', 'none'); let k2 = 1;
  addZoom(svg2, g2, k => { k2 = k; st2.attr('stroke-width', 1.2 / k); cty.attr('stroke-width', .2 / k); });
  const panel2 = document.getElementById('rs-panel');
  const placeFull = p => `${p.place}${p.place.includes(p.st) ? '' : ', ' + p.st}`;
  function card(p, dd) {
    const c = cls(p, dd);
    const end = p.ty === 'moratorium' && p.end ? `<span class="chip">${c === 'expired' ? 'Expired ' : 'Until '}${esc(fdate(p.end))}</span>` : '';
    return `<div class="act" data-i="${p.i}" style="border-left-color:${TCOL[c]}"><div class="stamp">${p.d ? esc(fdate(p.d)) : 'Date not listed'}<small>PASSED</small></div><div class="place">${esc(placeFull(p))}</div>
      <span class="chip solid" style="background:${TCOL[c]};${c === 'zoning' || c === 'expired' ? 'color:#1d211f' : ''}">${c === 'expired' ? 'Moratorium · expired' : esc(TLAB[p.ty])}</span>${end}
      ${p.name ? `<div class="nm">${esc(p.name)}</div>` : ''}${p.desc ? `<p>${esc(p.desc)}</p>` : ''}
      <p style="font-size:14px">${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">Source</a>` : ''}${p.fixed ? ` · <span style="color:var(--mute)">Corrected: ${esc(p.fixed)}</span>` : ''}</p></div>`;
  }
  function draw2() {
    const dd = day(), v = vis();
    mOut.textContent = 'Through ' + new Date(months[+mEl.value] + '-15').toLocaleDateString('en-US', {month: 'short', year: 'numeric'});
    const vb = new Map(); v.forEach(p => p.fips.forEach(f => { if (!vb.has(f)) vb.set(f, []); vb.get(f).push(p); }));
    cty.attr('fill', d => { const l = vb.get(d.id); if (!l) return 'var(--land)'; let b = null; l.forEach(p => { const c = cls(p, dd); if (!b || RK[c] > RK[b]) b = c; }); return TCOL[b]; });
    hl2.selectAll('path.sel').data(S2.county ? counties.features.filter(f => f.id === S2.county) : []).join('path').attr('class', 'sel').attr('d', path).attr('fill', 'none').attr('stroke', 'var(--ink)').attr('stroke-width', 2 / k2);
    const all = POL; const allC = new Set(all.flatMap(p => p.fips));
    document.getElementById('rs-kpis').innerHTML = [[allC.size, 'counties'], [all.length, 'local policies'], [new Set(all.map(p => p.st)).size, 'states'], [all.filter(p => p.ty === 'moratorium' && cls(p, M.refreshed) !== 'expired').length, 'moratoria still in effect']].map(([b, s]) => `<div class="kpi"><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('');
    document.getElementById('rs-stat').innerHTML = `<b>${fmt(v.length)}</b> local actions in <b>${fmt(vb.size)}</b> counties`;
    let list, head;
    if (S2.county) { list = vb.get(S2.county) || []; const f = counties.features.find(c => c.id === S2.county); head = `<button class="pill" id="rs-back" style="min-height:36px;padding:4px 12px;font-size:14px">← Most recent actions</button><h2 style="margin-top:12px">${esc(f.properties.name)}, ${esc((byF.get(S2.county) || [{}])[0].st || '')}</h2><p class="sub">${list.length} local polic${list.length === 1 ? 'y' : 'ies'} shown.</p>`; }
    else { list = v; head = `<h2>${S2.focus ? esc(LEG.find(l => l[0] === S2.focus)[1]) : 'Most recent actions'}</h2><p class="sub">Click a shaded county for its full list, or a filter button or legend item to list only those.</p>`; }
    list = list.slice().sort((a, b) => (b.d || '').localeCompare(a.d || ''));
    let html = '', lastM = '';
    list.forEach(p => { const m = p.d ? p.d.slice(0, 7) : 'none'; if (m !== lastM) { html += `<p class="month">${m === 'none' ? 'DATE NOT LISTED' : new Date(m + '-15').toLocaleDateString('en-US', {month: 'long', year: 'numeric'}).toUpperCase()}</p>`; lastM = m; } html += card(p, dd); });
    panel2.innerHTML = head + (html || '<p class="sub">No actions match these filters.</p>');
    if (S2.county) document.getElementById('rs-back').onclick = () => { S2.county = null; draw2(); };
    panel2.querySelectorAll('.act').forEach(el => { const p = POL[+el.dataset.i]; el.addEventListener('mouseenter', () => hl2.selectAll('path.h').data(counties.features.filter(f => p.fips.includes(f.id))).join('path').attr('class', 'h').attr('d', path).attr('fill', 'none').attr('stroke', 'var(--ink)').attr('stroke-width', 2.5 / k2)); el.addEventListener('mouseleave', () => hl2.selectAll('path.h').remove()); });
  }
  document.querySelectorAll('#rs-pills .pill').forEach(b => b.addEventListener('click', () => { const t = b.dataset.t; S2.types.has(t) ? S2.types.delete(t) : S2.types.add(t); b.setAttribute('aria-pressed', S2.types.has(t)); S2.county = null; draw2(); }));
  document.querySelectorAll('#rs-legend button').forEach(b => b.addEventListener('click', () => { S2.focus = S2.focus === b.dataset.f ? null : b.dataset.f; document.querySelectorAll('#rs-legend button').forEach(x => x.setAttribute('aria-pressed', x.dataset.f === S2.focus)); S2.county = null; draw2(); }));
  document.getElementById('rs-hideexp').addEventListener('change', e => { S2.hide = e.target.checked; draw2(); });
  mEl.addEventListener('input', draw2);
  const player = (btn, el, onStep, start, ms) => { let t = null; btn.addEventListener('click', () => { if (t) { clearInterval(t); t = null; btn.textContent = '▶'; return; } if (+el.value >= +el.max) el.value = start(); btn.textContent = '❚❚'; t = setInterval(() => { if (+el.value >= +el.max) { clearInterval(t); t = null; btn.textContent = '▶'; return; } el.value = +el.value + 1; onStep(); }, ms); }); };
  player(document.getElementById('rs-play'), mEl, draw2, () => months.indexOf('2025-01'), 450);
  draw2();
  // state table
  const rows2 = d3.groups(POL, p => p.st).map(([st, g]) => ({name: st, c: new Set(g.flatMap(p => p.fips)).size, n: g.length, mor: g.filter(p => p.ty === 'moratorium').length, ban: g.filter(p => p.ty === 'ban').length, zon: g.filter(p => p.ty === 'zoning').length}));
  table(document.getElementById('rs-table'), [
    {k: 'name', label: 'State'},
    {k: 'c', label: 'Counties', n: 1},
    {k: 'n', label: 'Policies', n: 1, d: 'Local policies passed or enacted by the state’s cities, towns, townships and counties.'},
    {k: 'mor', label: 'Moratoria', n: 1, d: 'Temporary pauses on accepting, reviewing or approving data center applications, whether still in effect or expired.'},
    {k: 'ban', label: 'Bans', n: 1, d: 'Outright prohibitions of data centers in all or part of a jurisdiction.'},
    {k: 'zon', label: 'Zoning', n: 1, d: 'Zoning and siting rules: where data centers may go and on what terms (setbacks, noise, water). Some limit data centers; some simply allow them in set districts.'},
    {k: 'mix', label: 'Mix', f: r => `<div class="mix" title="${r.mor} moratoria, ${r.ban} bans, ${r.zon} zoning">${[['mor', 'var(--mor)'], ['ban', 'var(--ban)'], ['zon', 'var(--zon)']].map(([k, c]) => `<span style="width:${r[k] / r.n * 100}%;background:${c}"></span>`).join('')}</div>`}
  ], rows2.map(r => ({...r, mix: r.mor / r.n})), 'c');
  document.getElementById('rs-notes').innerHTML = `<p>Map notes: ${POL.length} local policies with status Passed or Signed/Enacted. Town and township actions are shown on the county that contains them; a county is colored by its strongest action (ban, then moratorium, then zoning). "Zoning &amp; siting rules" covers zoning, land-use, setback, noise and water ordinances and can include rules that set where data centers are allowed, not only limits. Moratoria count as expired when their listed end date is before ${fdateLong(M.refreshed)}; on the timeline, expiry is judged against the month shown. Records whose state or county name was wrong in the source were corrected; each correction is noted on the record.</p>
    <p>Data source: Bridges, M., et al. (2026). <i>The Data Center Policy Database.</i> University of Virginia Environmental Institute. <a href="https://www.datacenterpolicy.com/">datacenterpolicy.com</a>, <a href="https://doi.org/10.17613/PVSTG-4A775">doi.org/10.17613/PVSTG-4A775</a>. ${updated} [Data Center Policy Database: most recent record ${fdateLong(M.pol_latest)}].</p>`;
  const LIVE = /github\.io$/.test(location.hostname);   // GitHub Pages can embed the live charts; a Claude artifact cannot
  const EMBED = {dw: '<iframe title="Local data center moratoria took off in 2026" aria-label="Line chart" id="datawrapper-chart-KGSXd" src="https://datawrapper.dwcdn.net/KGSXd/1/" scrolling="no" frameborder="0" style="width:0;min-width:100%!important;border:none;" height="560" data-external="1"></iframe>',
                 fl: '<iframe title="U.S. Local County Data Center Restrictions" src="https://flo.uri.sh/visualisation/31064887/embed" scrolling="no" frameborder="0" style="width:100%;height:720px;border:none;" sandbox="allow-same-origin allow-forms allow-scripts allow-downloads allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation"></iframe>'};
  if (LIVE) addEventListener('message', e => { const d = e.data && e.data['datawrapper-height']; if (d) for (const k in d) { const f = document.getElementById('datawrapper-chart-' + k); if (f) f.style.height = d[k] + 'px'; } });
  for (const [id, c] of Object.entries(CHARTS)) {
    if (LIVE) { document.querySelector(`#chart-${id} .chartimg`).innerHTML = EMBED[id]; const cap = document.querySelector(`#chart-${id} .caption`); if (cap) cap.textContent = id === 'dw' ? 'Interactive chart made with Datawrapper. It shows all states and policy types; the map filters above don\'t change it.' : 'Interactive Flourish treemap of all 469 passed or enacted local policies; hover a tile for its count. The map filters above don\'t change it.'; continue; }
    const box = document.querySelector(`#chart-${id} .chartimg`); const img = new Image(); img.alt = c.alt; img.src = c.img;
    img.onload = () => { box.innerHTML = ''; if (c.url) { const a = document.createElement('a'); a.href = c.url; a.target = '_blank'; a.rel = 'noopener'; a.appendChild(img); box.appendChild(a); } else box.appendChild(img); };
    img.onerror = () => { box.innerHTML = '<p class="caption">Chart image to come.</p>'; };
  }
  if (CHARTS.dw.url) document.getElementById('dw-link').href = CHARTS.dw.url; else document.getElementById('dw-link').style.display = 'none';

  // ======================= PAGE 3 =======================
  const H = BK.headline, PF = BK.proposal_first, NB = BK.nb, SP = BK.spearman, EX = BK.explains;
  const BAND = {u25: 'var(--u25)', b25_50: 'var(--b25)', b50_100: 'var(--b50)', o100: 'var(--o100)'};
  document.getElementById('bk-kpis').innerHTML = [
    [`${Math.round(H.median_pre2025)} → ${Math.round(H.median_2026)} mi`, 'median distance from a restriction to the nearest operating data center, before 2025 vs. 2026'],
    [pct(PF.share), `of restrictions since mid-2024 came after a proposal within 25 mi (random towns: ${pct(PF.baseline)})`],
    [`${Math.round(PF.median_gap_months)} months`, 'median gap between a nearby proposal being logged and the restriction'],
    [`${SP.proposed.rho.toFixed(2)} vs ${SP.operating.rho.toFixed(2)}`, 'how closely states’ restrictions match their proposals vs. their operating data centers (1 = perfect match)']
  ].map(([b, s]) => `<div class="kpi"><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('');
  const REST = BK.restrictions.map(r => ({...r, xy: proj([r.lon, r.lat])})).filter(r => r.xy);
  const mile = proj([-98, 39.25])[1] - proj([-98, 39.25 + 25 / 69])[1]; // px per 25 miles
  // map 1
  const svg3 = d3.select('#bk1-map'), g3 = base(svg3);
  g3.append('g').selectAll('circle').data(fac).join('circle').attr('cx', d => d.xy[0]).attr('cy', d => d.xy[1]).attr('r', mile).attr('fill', '#777').attr('fill-opacity', .12);
  const rd1 = g3.append('g').selectAll('circle').data(REST).join('circle').attr('cx', d => d.xy[0]).attr('cy', d => d.xy[1]).attr('r', 3).attr('fill', d => BAND[d.band]).attr('stroke', 'var(--card)').attr('stroke-width', .5)
    .on('mousemove', (e, d) => showTip(e, `<b>${esc(d.place)}, ${esc(d.st)}</b><br>${fdate(d.d)} · ${d.mi} mi from the nearest operating data center`)).on('mouseleave', hideTip);
  const hubs = BK.hubs.map(h => ({...h, xy: proj([h.lon, h.lat])})).filter(h => h.xy);
  const hg = g3.append('g').attr('pointer-events', 'none');
  hubs.forEach(h => { hg.append('circle').attr('cx', h.xy[0]).attr('cy', h.xy[1]).attr('r', 6).attr('fill', '#555').attr('stroke', '#fff'); hg.append('text').attr('x', h.name.startsWith('New York') ? h.xy[0] - 8 : h.xy[0] + 8).attr('text-anchor', h.name.startsWith('New York') ? 'end' : 'start').attr('y', h.xy[1] + (h.name.startsWith('Rich') ? 12 : h.name.startsWith('New York') ? -6 : 4)).attr('font-size', 11).attr('fill', 'var(--ink)').attr('paint-order', 'stroke').attr('stroke', 'var(--card)').attr('stroke-width', 3).text(`${h.name} (${h.n})`); });
  const bmonths = months.filter(m => m >= '2024-01'); const b1 = document.getElementById('bk1-month');
  b1.min = 0; b1.max = bmonths.length - 1; b1.value = bmonths.length - 1;
  function draw3a() {
    const cut = bmonths[+b1.value]; document.getElementById('bk1-out').textContent = 'Through ' + new Date(cut + '-15').toLocaleDateString('en-US', {month: 'short', year: 'numeric'});
    rd1.attr('display', d => d.d.slice(0, 7) <= cut ? null : 'none');
    const s = REST.filter(d => d.d.slice(0, 7) <= cut), yr = cut.slice(0, 4), thisYr = s.filter(d => d.d.slice(0, 4) === yr);
    document.getElementById('bk1-stat').innerHTML = `<b>${s.length}</b> restrictions so far · <b>${s.length ? pct(s.filter(d => d.mi < 25).length / s.length) : '0%'}</b> within 25 mi of a hub · <b>${s.filter(d => d.mi >= 50).length}</b> are 50+ mi away · median this year: <b>${thisYr.length ? Math.round(d3.median(thisYr, d => d.mi)) : '—'} mi</b>`;
  }
  b1.addEventListener('input', draw3a); player(document.getElementById('bk1-play'), b1, draw3a, () => 0, 500); draw3a();
  const hmax = d3.max(BK.hubs, h => h.n);
  document.getElementById('bk-hubbars').innerHTML = BK.hubs.map(h => `<div class="r"><span>${esc(h.name)}</span><span><span class="b" style="width:${h.n / hmax * 75}%"></span><b style="color:var(--ink)">${h.n}</b></span></div>`).join('');
  const QS = BK.quarters.filter(qq => qq.q !== '2026 Q4');
  function drawQ() {
    const s = document.querySelector('#bk-q svg'); const W = s.clientWidth || 300, Hh = 190; s.setAttribute('height', Hh); s.setAttribute('viewBox', `0 0 ${W} ${Hh}`);
    const m = {l: 28, r: 4, t: 16, b: 34}; const x = d3.scaleBand(QS.map(d => d.q), [m.l, W - m.r]).padding(.3); const y = d3.scaleLinear([0, d3.max(QS, d => d.total)], [Hh - m.b, m.t]).nice();
    let o = ''; y.ticks(6).forEach(t => o += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line)"/><text x="${m.l - 4}" y="${y(t) + 3}" font-size="9" text-anchor="end" fill="var(--mute)" font-family="IBM Plex Mono, ui-monospace, monospace">${t}</text>`);
    QS.forEach(d => { let y0 = 0; ['u25', 'b25_50', 'b50_100', 'o100'].forEach(b => { if (d[b]) o += `<rect x="${x(d.q)}" width="${x.bandwidth()}" y="${y(y0 + d[b])}" height="${y(y0) - y(y0 + d[b])}" fill="${BAND[b]}"><title>${d.q}: ${d[b]}</title></rect>`; y0 += d[b]; });
      o += `<text x="${x(d.q) + x.bandwidth() / 2}" y="${y(d.total) - 4}" font-size="10" text-anchor="middle" fill="var(--ink)" font-family="IBM Plex Mono, ui-monospace, monospace">${d.total}</text><text x="${x(d.q) + x.bandwidth() / 2}" y="${Hh - m.b + 12}" font-size="9" text-anchor="middle" fill="var(--mute)" font-family="IBM Plex Mono, ui-monospace, monospace">${d.q === '<2025' ? '<2025' : d.q.slice(5)}</text>`; });
    const yrs = [['2025', QS.filter(d => d.q.startsWith('2025'))], ['2026', QS.filter(d => d.q.startsWith('2026'))]];
    yrs.forEach(([yy, a]) => { if (a.length) o += `<text x="${(x(a[0].q) + x(a[a.length - 1].q) + x.bandwidth()) / 2}" y="${Hh - 6}" font-size="9" text-anchor="middle" fill="var(--mute)" font-family="IBM Plex Mono, ui-monospace, monospace">${yy}</text>`; });
    s.innerHTML = o;
  }
  // map 2
  const svg4 = d3.select('#bk2-map'), g4 = base(svg4);
  const PROPS = BK.proposals.map(p => ({...p, xy: proj([p.lon, p.lat])})).filter(p => p.xy);
  const LINKS = BK.links.map(l => ({...l, xy: proj([l.lon, l.lat]), pxy: l.plat != null ? proj([l.plon, l.plat]) : null})).filter(l => l.xy);
  const pd = g4.append('g').selectAll('path').data(PROPS).join('path').attr('transform', d => `translate(${d.xy[0]},${d.xy[1]})`).attr('d', 'M0,-3.4L3.4,0L0,3.4L-3.4,0Z').attr('fill', 'none').attr('stroke', 'var(--prop)').attr('stroke-width', 1.1);
  const ln = g4.append('g').selectAll('line').data(LINKS.filter(l => l.pxy)).join('line').attr('x1', d => d.xy[0]).attr('y1', d => d.xy[1]).attr('x2', d => d.pxy[0]).attr('y2', d => d.pxy[1]).attr('stroke', 'var(--prop)').attr('stroke-width', 1.2);
  const rd2 = g4.append('g').selectAll('circle').data(LINKS).join('circle').attr('cx', d => d.xy[0]).attr('cy', d => d.xy[1]).attr('r', 3).attr('fill', d => d.after ? 'var(--u25)' : '#9a9a9a').attr('stroke', 'var(--card)').attr('stroke-width', .5);
  const outs = g4.append('g').selectAll('circle').data(REST.filter(r => r.out)).join('circle').attr('cx', d => d.xy[0]).attr('cy', d => d.xy[1]).attr('r', 4.5).attr('fill', '#9a9a9a').attr('stroke', '#111').attr('stroke-width', 1.8)
    .on('mousemove', (e, d) => showTip(e, `<b>${esc(d.place)}, ${esc(d.st)}</b><br>${d.mi} mi from any operating data center, 50+ mi from any proposal`)).on('mouseleave', hideTip);
  const b2 = document.getElementById('bk2-month'); b2.min = 0; b2.max = bmonths.length - 1; b2.value = bmonths.length - 1;
  function draw3b() {
    const cut = bmonths[+b2.value]; document.getElementById('bk2-out').textContent = 'Through ' + new Date(cut + '-15').toLocaleDateString('en-US', {month: 'short', year: 'numeric'});
    pd.attr('display', d => d.d.slice(0, 7) <= cut ? null : 'none'); ln.attr('display', d => d.d.slice(0, 7) <= cut ? null : 'none'); rd2.attr('display', d => d.d.slice(0, 7) <= cut ? null : 'none'); outs.attr('display', d => d.d.slice(0, 7) <= cut ? null : 'none');
    const r = LINKS.filter(d => d.d.slice(0, 7) <= cut);
    document.getElementById('bk2-stat').innerHTML = `<b>${PROPS.filter(d => d.d.slice(0, 7) <= cut).length}</b> proposals logged · <b>${r.length}</b> restrictions passed · <b>${r.length ? pct(r.filter(d => d.after).length / r.length) : '0%'}</b> came after a nearby proposal`;
  }
  b2.addEventListener('input', draw3b); player(document.getElementById('bk2-play'), b2, draw3b, () => bmonths.indexOf('2024-07'), 500); draw3b();
  const BT = PF.band_test, beat = Object.entries(BT).filter(([k, v]) => k !== 'u25' && v.obs > v.rand_hi).map(([k]) => k);
  document.getElementById('bk2-text').innerHTML = `<p>Local restrictions are mostly reactions to specific projects. A developer files for a rezoning or buys farmland, neighbors organize, and within months the town or county pauses or limits data centers. The project nearby, not the data centers already running in the region, is what tips a community into action.</p>
    <ul class="bul"><li><b>Proposals come first.</b> ${pct(PF.share)} of restrictions since mid-2024 followed a project logged within 25 miles, compared with ${pct(PF.baseline)} for random towns on the same dates.</li>
    <li><b>The lag is short.</b> The typical gap between a nearby proposal being logged and a restriction passing is about ${Math.round(PF.median_gap_months)} months.</li>
    <li><b>Proposals cluster around hubs.</b> ${pct(PF.prop_within25_share)} of proposed sites are within 25 miles of an operating data center (median ${Math.round(PF.prop_median_mi)} miles), and states with more data centers get more proposals (r = ${NB.r_predictors.toFixed(2)}). That overlap is why existing hubs <i>look</i> like they drive backlash.</li>
    <li><b>The spillover is the flashpoint.</b> New campuses push past the hub’s edge into farmland and small towns. Inside the 25-mile zone almost any town has a proposal nearby (${pct(BT.u25.obs)} of restrictions vs. ${pct(BT.u25.rand)} by chance), so the test says little there. ${beat.length === 3 ? `Beyond it, restrictions clearly beat chance in every band, starting with the 25–50 mile ring (${pct(BT.b25_50.obs)} vs. ${pct(BT.b25_50.rand)}).` : `In the 25–50 mile ring, restrictions follow a proposal ${pct(BT.b25_50.obs)} of the time vs. ${pct(BT.b25_50.rand)} by chance.`}</li></ul>`;
  const O = BK.outliers, ks = O.by_state.KS || 0;
  document.getElementById('bk-outliers').innerHTML = `<p style="margin:0"><b>Outliers.</b> ${O.n} restrictions are 100+ miles from any operating data center <i>and</i> 50+ miles from any proposal, outlined in black on the map. Kansas has ${ks} of them, around Wichita and the Flint Hills; others include ${['Anchorage (AK)', 'Nye County (NV)', 'Grand County (UT)'].filter(p => O.places.includes(p)).map(p => p.replace(' (AK)', '').replace(/\((\w\w)\)/, '($1)')).join(', ')}, northern Wisconsin, the Carolina coast and Escondido (CA).</p>
    <p style="margin:0">With no project nearby, these look less like local reactions and more like contagion: towns acting preemptively as the nationwide backlash against AI and its energy and water demands spreads through news, state politics and organizing networks. Some may also reflect proposals that were never made public.</p>`;
  // scatter
  const S = BK.states, TICK = [0, 1, 3, 10, 30, 100, 300];
  function scatter(id, key, color, lbl, line, sp) {
    const s = document.querySelector(`#${id} svg`); const W = s.clientWidth || 400, Hh = Math.max(280, Math.min(380, W * .8)); s.setAttribute('height', Hh); s.setAttribute('viewBox', `0 0 ${W} ${Hh}`);
    const m = {l: 44, r: 10, t: 10, b: 40}; const lx = v => Math.log1p(v);
    const xmax = Math.max(300, d3.max(S, d => d[key])); const x = d3.scaleLinear([0, lx(xmax) * 1.02], [m.l, W - m.r - 4]), y = d3.scaleLinear([0, lx(35)], [Hh - m.b, m.t]);
    let o = '';
    TICK.forEach(t => o += `<line x1="${x(lx(t))}" x2="${x(lx(t))}" y1="${m.t}" y2="${Hh - m.b}" stroke="var(--line)"/><text x="${x(lx(t))}" y="${Hh - m.b + 14}" font-size="10" text-anchor="middle" fill="var(--mute)" font-family="IBM Plex Mono, ui-monospace, monospace">${t}</text>`);
    [0, 1, 3, 10, 30].forEach(t => o += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(lx(t))}" y2="${y(lx(t))}" stroke="var(--line)"/><text x="${m.l - 6}" y="${y(lx(t)) + 3}" font-size="10" text-anchor="end" fill="var(--mute)" font-family="IBM Plex Mono, ui-monospace, monospace">${t}</text>`);
    o += `<text x="${(m.l + W) / 2}" y="${Hh - 6}" font-size="11" text-anchor="middle" fill="var(--mute)" font-family="IBM Plex Mono, ui-monospace, monospace">${lbl}</text><text transform="translate(12,${(Hh - m.b) / 2}) rotate(-90)" font-size="11" text-anchor="middle" fill="var(--mute)" font-family="IBM Plex Mono, ui-monospace, monospace">Local restrictions</text>`;
    const xe = Math.min(lx(xmax), (lx(35) - line.a) / line.b);
    o += `<line x1="${x(0)}" y1="${y(line.a)}" x2="${x(xe)}" y2="${y(line.a + line.b * xe)}" stroke="var(--ink)" stroke-dasharray="4 4" opacity=".7"/>`;
    const groups = d3.groups(S, d => d[key] + '|' + d.restrictions);
    const boxes = [];
    groups.sort((a, b) => (b[1][0].restrictions + b[1][0][key]) - (a[1][0].restrictions + a[1][0][key]));
    groups.forEach(([k, g]) => { const d = g[0]; const cx = x(lx(d[key])), cy = y(lx(d.restrictions)); o += `<circle cx="${cx}" cy="${cy}" r="4.5" fill="${color}"><title>${g.map(z => z.name).join(', ')}: ${d[key]} · ${d.restrictions} restrictions</title></circle>`;
      const label = g.map(z => z.st).join(' · '), w = label.length * 6.2, left = cx + 7 + w > W - 2;
      const bx = left ? [cx - 7 - w, cy - 6, cx - 5, cy + 5] : [cx + 5, cy - 6, cx + 7 + w, cy + 5];
      if (!boxes.some(b => bx[0] < b[2] && bx[2] > b[0] && bx[1] < b[3] && bx[3] > b[1])) { boxes.push(bx); o += `<text x="${left ? cx - 6 : cx + 6}" y="${cy + 3.5}" text-anchor="${left ? 'end' : 'start'}" font-size="10" font-weight="600" fill="var(--ink)">${label}</text>`; } });
    o += `<text x="${W - m.r - 4}" y="${Hh - m.b - 40}" font-size="11" text-anchor="end" fill="var(--mute)" font-family="IBM Plex Mono, ui-monospace, monospace">trend explains ${pct(line.r2)} of the differences</text><text x="${W - m.r - 4}" y="${Hh - m.b - 25}" font-size="12" text-anchor="end" font-weight="700" fill="var(--ink)">match score: ${sp.rho.toFixed(2)} out of 1</text><text x="${W - m.r - 4}" y="${Hh - m.b - 11}" font-size="11" text-anchor="end" fill="var(--mute)" font-family="IBM Plex Mono, ui-monospace, monospace">${sp.p < 0.01 ? 'very unlikely to be chance' : 'could be chance'}</text>`;
    s.innerHTML = o;
  }
  // forest
  document.getElementById('bk-forest-lede').innerHTML = `We compared all 50 states to see what best predicts how many local restrictions a state has: how many data centers it already runs, or how many new ones are being proposed. Each square shows how much restrictions go up when that number doubles. The line through it is the likely range. A square right of the dotted line means more restrictions; one sitting on the line means no effect. <b>Explains</b> is the share of the differences between states that each one accounts for. Proposals and operating data centers overlap: together they explain ${pct(EX.both)}, of which ${pct(EX.shared)} could be credited to either, and on top of that proposals add ${pct(EX.pr_adds)} while operating data centers add ${EX.op_adds < 0.01 ? 'under 1%' : pct(EX.op_adds)}.`;
  const rng = e => `${eff(e.eff)} (${eff(e.lo)} to ${eff(e.hi)})`;
  const FR = [['h', 'Each predictor alone'], ['r', 'Operating data centers', NB.alone_operating, 'var(--b25)', pct(EX.op_alone)], ['r', 'Proposed projects', NB.alone_proposed, 'var(--prop)', pct(EX.pr_alone)], ['h', 'Both together (main model)', null, null, `${pct(EX.both)} combined`], ['r', 'Operating data centers', NB.full.operating, 'var(--b25)', EX.op_adds < 0.01 ? 'adds <1%' : 'adds ' + pct(EX.op_adds)], ['r', 'Proposed projects', NB.full.proposed, 'var(--prop)', 'adds ' + pct(EX.pr_adds)]];
  function drawForest() {
    const s = document.querySelector('#bk-forest svg'); const W = s.clientWidth || 600, small = W < 470; const rowH = 30, Hh = FR.length * rowH + 50; s.setAttribute('height', Hh); s.setAttribute('viewBox', `0 0 ${W} ${Hh}`);
    const L = small ? 8 : 150, pc = small ? W - 8 : W - 190; const x = d3.scaleLog([0.72, 2.1], [L + (small ? 0 : 10), small ? W - 8 : W - 225]);
    let o = `<text x="${x(1)}" y="12" font-size="10" text-anchor="middle" fill="var(--mute)" font-family="IBM Plex Mono, ui-monospace, monospace">← fewer  more restrictions →</text>`;
    if (!small) o += `<text x="${W - 215}" y="12" font-size="10" fill="var(--mute)" font-family="IBM Plex Mono, ui-monospace, monospace">Per doubling</text><text x="${W - 85}" y="12" font-size="10" fill="var(--mute)" font-family="IBM Plex Mono, ui-monospace, monospace">Explains</text>`;
    o += `<line x1="${x(1)}" x2="${x(1)}" y1="20" y2="${Hh - 24}" stroke="var(--soft)" stroke-dasharray="3 3"/>`;
    FR.forEach((r, i) => { const cy = 32 + i * rowH;
      if (r[0] === 'h') { o += `<text x="${small ? 8 : 10}" y="${cy + 4}" font-size="11" font-weight="700" fill="var(--ink)">${r[1]}</text>`; if (r[4] && !small) o += `<text x="${W - 85}" y="${cy + 4}" font-size="10" fill="var(--mute)" font-family="IBM Plex Mono, ui-monospace, monospace">${r[4]}</text>`; return; }
      const e = r[2]; o += small ? '' : `<text x="22" y="${cy + 4}" font-size="11" fill="var(--ink)">${r[1]}</text>`;
      o += `<line x1="${x(1 + e.lo)}" x2="${x(1 + e.hi)}" y1="${cy}" y2="${cy}" stroke="${r[3]}" stroke-width="1.5"/><rect x="${x(1 + e.eff) - 4}" y="${cy - 4}" width="8" height="8" fill="${r[3]}"/>`;
      if (small) o += `<text x="8" y="${cy - 7}" font-size="10" fill="var(--ink)">${r[1]}: ${rng(e)} · ${r[4]}</text>`;
      else o += `<text x="${W - 215}" y="${cy + 4}" font-size="10" fill="var(--ink)" font-family="IBM Plex Mono, ui-monospace, monospace">${rng(e)}</text><text x="${W - 85}" y="${cy + 4}" font-size="10" fill="var(--ink)" font-family="IBM Plex Mono, ui-monospace, monospace">${r[4]}</text>`; });
    [[0.75, '×0.75'], [1, '1'], [1.5, '×1.5'], [2, '×2']].forEach(([v, l]) => o += `<text x="${x(v)}" y="${Hh - 8}" font-size="10" text-anchor="middle" fill="var(--mute)" font-family="IBM Plex Mono, ui-monospace, monospace">${l}</text>`);
    s.innerHTML = o;
  }
  const st = k => S.find(d => d.st === k);
  const mi = st('MI'), nc = st('NC'), tx = st('TX');
  const times = Math.round(nc.operating / Math.max(1, mi.operating));
  document.getElementById('bk-forest-notes').innerHTML = `<p><b>Looked at alone,</b> both seem to matter, because states with many data centers also get many new proposals.</p>
    <p><b>Compared side by side,</b> only proposals still count. States with the same number of proposals have about the same number of restrictions, however many data centers they already have.</p>
    <p><b>Example:</b> Michigan and North Carolina each have ${mi.proposed === nc.proposed ? mi.proposed : mi.proposed + ' and ' + nc.proposed} proposals and about ${Math.round((mi.restrictions + nc.restrictions) / 2)} restrictions, even though North Carolina has ${['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][times] || times} times as many operating data centers.</p>
    <p><b>Why:</b> a moratorium can only stop what isn’t built yet, so towns react to the next project.</p>
    <p><b>Hubs still matter indirectly:</b> they attract the proposals that spark the backlash.</p>`;
  const F = NB.full, sub = s => `<sub>${s}</sub>`;
  document.getElementById('bk-model').innerHTML = `<p class="eyebrow" style="font-weight:700;color:var(--ink)">The main model</p>
    <div class="eq">Restrictions${sub('s')} ~ NegativeBinomial(μ${sub('s')}, α)<br>log(μ${sub('s')}) = β${sub(0)} + β${sub(1)}·log${sub(2)}(1 + Operating${sub('s')}) + β${sub(2)}·log${sub(2)}(1 + Proposed${sub('s')})</div>
    <table><tr><td>s</td><td>One of the 50 states. Each state is one data point.</td></tr>
    <tr><td>Restrictions${sub('s')}</td><td>Local moratoria, bans and zoning rules the state’s counties and towns have passed (Data Center Policy Database).</td></tr>
    <tr><td>μ${sub('s')}</td><td>The number of restrictions the model expects for that state.</td></tr>
    <tr><td>Operating${sub('s')}, Proposed${sub('s')}</td><td>FracTracker’s counts of operating data centers and proposed projects. Adding 1 lets states with zero stay in; log${sub(2)} makes one step equal a doubling.</td></tr>
    <tr><td>β${sub(0)} = ${F.const.toFixed(2)}</td><td>Starting level: a state with no operating or proposed sites is expected to have about ${Math.exp(F.const).toFixed(1)} restrictions (e<sup>${F.const.toFixed(2)}</sup>).</td></tr>
    <tr><td>β${sub(1)} = ${F.operating.beta.toFixed(2).replace('-', '−')}</td><td>Effect of operating data centers, with proposals held fixed. e<sup>${F.operating.beta.toFixed(2).replace('-', '−')}</sup> = ${Math.exp(F.operating.beta).toFixed(2)}, so ${eff(F.operating.eff)} per doubling; range ${eff(F.operating.lo)} to ${eff(F.operating.hi)} (${pv(F.operating.p)}). This is the blue square in the main model.</td></tr>
    <tr><td>β${sub(2)} = ${F.proposed.beta.toFixed(2)}</td><td>Effect of proposed projects, with operating sites held fixed. e<sup>${F.proposed.beta.toFixed(2)}</sup> = ${Math.exp(F.proposed.beta).toFixed(2)}, so ${eff(F.proposed.eff)} per doubling; range ${eff(F.proposed.lo)} to ${eff(F.proposed.hi)} (${pv(F.proposed.p)}). This is the orange square.</td></tr>
    <tr><td>α = ${F.alpha.toFixed(2)}</td><td>Spread: the variance is μ + αμ², so states can differ more than pure chance would allow. At α = 0 this would be a plain Poisson count model.</td></tr></table>`;
  const few = ['MI', 'WI', 'KS', 'TN'].map(st);
  document.getElementById('bk-shows').innerHTML = `<p><b>Next door first.</b> Before 2025, ${H.pre_u25 * 2 >= H.pre_n - 1 && H.pre_u25 * 2 <= H.pre_n + 3 ? 'about half' : pct(H.pre_u25 / H.pre_n)} of the restrictions (${H.pre_u25} of ${H.pre_n}) were within 25 miles of an operating data center: Northern Virginia counties writing zoning rules around Ashburn, Atlanta and Phoenix. Their median distance was ${Math.round(H.median_pre2025)} miles.</p>
    <p><b>Then the fan-out.</b> In 2026 the count jumped to ${H.y26_through_sep} through September, and the share inside a hub zone fell to about a quarter (${pct(H.y26_u25_share)}). 2026's median distance is ${Math.round(H.median_2026)} miles; ${H.y26_o100} of this year's restrictions are 100+ miles from any operating site.</p>
    <p><b>Proposals light the fuse.</b> ${pct(PF.share)} of restrictions since mid-2024 came after FracTracker logged a project within 25 miles, compared with ${pct(PF.baseline)} for random towns on the same dates. The typical gap is about ${Math.round(PF.median_gap_months)} months.</p>
    <p><b>Across states, the pipeline matters, not the installed base.</b> States’ restriction counts match their proposal counts more closely (match score ${SP.proposed.rho.toFixed(2)} out of 1) than their operating data centers (${SP.operating.rho.toFixed(2)}). Comparing states side by side, each doubling of proposed projects goes with ${Math.round(F.proposed.eff * 100)}% more restrictions, while operating data centers add nothing once proposals are counted, and that holds even without Virginia and Texas. Michigan, Wisconsin, Kansas and Tennessee have few operating sites but many restrictions; Texas has ${tx.operating} operating sites and only ${tx.restrictions} restrictions.</p>
    <p><b>Outliers.</b> About ${Math.round(PF.no_prior_share * 10) * 10}% of restrictions have no logged proposal nearby beforehand, including preemptive waves around Wichita and the Carolina coast. Some may instead reflect gaps in FracTracker Alliance’s data: operating sites it hasn’t listed yet, or proposals that were never public, logged late or mislocated.</p>`;
  document.getElementById('bk-measured').textContent = `Restrictions: ${POL.length} passed or enacted local policies from the Data Center Policy Database, collapsed to ${H.places} places and placed at the town that passed them (${H.places_town}) or the county center (${H.places_county}). Data centers: ${M.n_fac} operating sites and ${fmt(M.n_prop)} proposed, approved, suspended, expanding or cancelled projects from FracTracker Alliance. Distances are straight-line miles. Hub zones are 25-mile circles around operating sites; hub names come from grouping sites that are within 25 miles of each other. A proposal's date is when FracTracker first logged it (tracking began in April 2024), which can lag the public announcement, so "proposal first" is a conservative test. The random-town baseline uses about 16,700 U.S. places with 1,000+ residents (GeoNames) given the same dates as the restrictions, repeated ${PF.sims} times. FracTracker lists no operating sites in Florida, Kansas or Utah and one in Michigan, so distances there are overstated. These are associations, not proof of cause.`;
  const notes3 = `<p>Data sources: local restrictions from <a href="https://www.datacenterpolicy.com/">The Data Center Policy Database</a> (Bridges et al., 2026, <a href="https://doi.org/10.17613/PVSTG-4A775">doi.org/10.17613/PVSTG-4A775</a>); operating and proposed data centers from <a href="https://www.fractracker.org/data-centers/">FracTracker Alliance</a> (${SRC_FT}); town locations from GeoNames (CC BY 4.0). ${updated} [FracTracker Alliance: most recent record ${fdateLong(M.ft_latest)}; Data Center Policy Database: most recent record ${fdateLong(M.pol_latest)}].</p>`;
  document.getElementById('bk-notes').innerHTML = notes3;
  document.getElementById('hw-notes').innerHTML = `<p>Data sources: FracTracker Alliance (2026), accessed via fractracker.org/data-centers; The Data Center Policy Database (Bridges et al., 2026); GeoNames (CC BY 4.0); us-atlas. Built with Claude. ${updated} [FracTracker Alliance: most recent record ${fdateLong(M.ft_latest)}; Data Center Policy Database: most recent record ${fdateLong(M.pol_latest)}].</p>`;
  resizers = [drawQ, () => scatter('bk-sc1', 'operating', 'var(--b25)', 'Operating data centers (FracTracker)', BK.lines.operating, SP.operating), () => scatter('bk-sc2', 'proposed', 'var(--prop)', 'Proposed projects (FracTracker)', BK.lines.proposed, SP.proposed), drawForest];
  const ro = new ResizeObserver(() => resizers.forEach(f => f()));
  ['bk-q', 'bk-sc1', 'bk-sc2', 'bk-forest'].forEach(id => ro.observe(document.getElementById(id)));
  route();
}).catch(err => { document.querySelector('main').insertAdjacentHTML('afterbegin', `<p>The data failed to load: ${esc(err.message)}</p>`); console.error(err); });
route();
}
