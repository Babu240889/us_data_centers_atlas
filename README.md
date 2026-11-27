# U.S. Data Center Atlas

Where U.S. data centers operate, where local governments are restricting them, and how the two are connected.

**Live site:** https://babu240889.github.io/us_data_centers_atlas/
(also published as a Claude artifact: https://claude.ai/artifact/VgJXorjZrtYBXCxZkQY3U9)

| Page | Question |
|---|---|
| Operating data centers | Where is the installed base? 536 operating sites from FracTracker Alliance |
| Local restrictions | Where are communities saying no? 469 local moratoria, bans and zoning rules in 339 counties |
| Backlash next door | What sparks a restriction? The next proposal, not the data center already there |
| How Claude built this site | Sources, methods, reliability decisions and the prompts used |

Charts: [Datawrapper line chart](https://datawrapper.dwcdn.net/KGSXd/) · [Flourish treemap](https://public.flourish.studio/visualisation/31064887/)

## Data
- FracTracker Alliance (2026), data center tracker, accessed via https://www.fractracker.org/data-centers/ (`data/fractracker_2026-11-27.csv`)
- Bridges, M., et al. (2026). *The Data Center Policy Database.* University of Virginia Environmental Institute. https://doi.org/10.17613/PVSTG-4A775 (`data/policies.csv`)
- GeoNames (CC BY 4.0) for town locations; us-atlas for U.S. Census boundaries

Data refreshed November 27, 2026.

## Rebuilding
`scripts/01_geocode_policies.py` (match policies to counties, apply corrections), `02_build_data.py` (site data files and chart CSVs), `03_analysis.py` (page 3 statistics). They expect `geo/` (us-atlas counties as GeoJSON and a GeoNames places CSV) next to `data/`.

Built with Claude for a data visualization midterm, November 2026.
