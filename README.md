# Defence Macro

[Explore the world map](https://defenceeconomist.github.io/defencemacro/) or visit the [Defence Economics Observatory](https://defenceeconomist.github.io/observatory/#panel-macro).

Compare military spending, personnel, economic conditions, governance and R&D. Each measure has a reporting period, a source and a downloadable history. The country table opens on the latest reported values. Select **Map year** for a common year.

## Sources

- [World Development Indicators](https://datatopics.worldbank.org/world-development-indicators/) and [Worldwide Governance Indicators](https://www.worldbank.org/en/publication/worldwide-governance-indicators). The [armed forces personnel series](https://data.worldbank.org/indicator/MS.MIL.TOTL.P1) includes qualifying paramilitary personnel and runs through 2020. See the linked indicator pages for attribution and licences.
- [SIPRI Military Expenditure Database](https://doi.org/10.55163/CQGC9685), April 2026, via the [Defence Atlas](https://defenceeconomist.github.io/atlas-spending/) 2021–2025 research excerpt. USD millions are converted to dollars and fractions to percentages. [SIPRI reuse terms](https://www.sipri.org/about/terms-and-conditions) apply.
- [OECD Research and Development Statistics](https://www.oecd.org/en/data/datasets/research-and-development-statistics.html), including defence objective NABS14. National expenditure and budget allocations have separate definitions. [OECD terms](https://www.oecd.org/en/about/terms-conditions.html) apply.
- [UK MOD personnel](https://www.gov.uk/government/statistics/quarterly-service-personnel-statistics-2026/quarterly-service-personnel-statistics-1-october-2026), [equipment](https://www.gov.uk/government/statistics/uk-armed-forces-equipment-and-formations-2026) and [departmental resources](https://www.gov.uk/government/statistics/defence-departmental-resources-2026). Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). Reviewed UK figures are maintained in `scripts/uk.json` with table and cell references.
- [US Energy Information Administration](https://www.eia.gov/dnav/pet/hist/rbrted.htm) for Brent spot prices via [DataHub](https://github.com/datasets/oil-prices). The same EIA series are available through FRED, Federal Reserve Bank of St. Louis ([daily](https://fred.stlouisfed.org/series/DCOILBRENTEU) and [annual](https://fred.stlouisfed.org/series/ACOILBRENTEU)), as a fallback. [Frankfurter](https://frankfurter.dev/) for daily reference exchange rates. Cross-rates use matching observation dates.
- [Natural Earth](https://www.naturalearthdata.com/) boundaries via Defence Atlas and [Leaflet](https://leafletjs.com/) with its bundled licence.

## Build and publish

Serve the checked-in snapshot with `python3 -m http.server 8000 --directory site --bind 127.0.0.1`. To update it, use Python 3.14 and Node 22 or later.

```sh
python3 -m pip install -r requirements.txt
python3 scripts/refresh.py
python3 scripts/check.py
node --test tests/model.test.mjs
```

GitHub Pages publishes the tested site on pushes to main. The scheduled workflow refreshes the public feeds daily at 07:17 UTC. Manual runs also refresh the data. Only a validated result replaces the last Pages deployment. The Observatory reads `summary.json` and `preview.svg` from the same release. The repository stores the seed snapshot. A scheduled build updates the deployed site without committing daily data changes.
