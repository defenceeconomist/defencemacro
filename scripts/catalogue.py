"""Forecast-free annual series. The identifiers here are also stable URL parameters."""

from datetime import date, timedelta

START = 2010
TODAY = date.today()
WDI = {}
INDICATORS = {}


def metric(key, group, name, unit, kind, source, note, link=None):
    INDICATORS[key] = {
        "group": group,
        "name": name,
        "unit": unit,
        "kind": kind,
        "source": source,
        "note": note,
        "link": link,
    }


def wb(key, code, group, name, unit, kind, note):
    WDI[key] = code
    metric(key, group, name, unit, kind, key, note, "https://data.worldbank.org/indicator/" + code)


wb(
    "burden",
    "MS.MIL.XPND.GD.ZS",
    "Defence",
    "Military expenditure",
    "% of GDP",
    "pct",
    "SIPRI military spending as a share of GDP. Includes current and capital expenditure.",
)
wb(
    "spend",
    "MS.MIL.XPND.CD",
    "Defence",
    "Military expenditure",
    "current US$",
    "usd",
    "SIPRI expenditure in current US dollars. Exchange rates and inflation affect comparisons over time.",
)
wb(
    "growth",
    "NY.GDP.MKTP.KD.ZG",
    "Economy",
    "Real GDP growth",
    "annual %",
    "pct",
    "Annual change in gross domestic product at constant prices.",
)
wb(
    "inflation",
    "FP.CPI.TOTL.ZG",
    "Economy",
    "Consumer price inflation",
    "annual %",
    "pct",
    "Annual percentage change in the consumer price index.",
)
wb(
    "unemployment",
    "SL.UEM.TOTL.ZS",
    "Economy",
    "Unemployment",
    "% of labour force",
    "pct",
    "ILO modelled estimate of the share of the labour force without work, available and seeking employment.",
)
wb(
    "gdp",
    "NY.GDP.MKTP.CD",
    "Economy",
    "Nominal GDP",
    "current US$",
    "usd",
    "GDP at current prices, converted to US dollars.",
)
wb(
    "pppgdp",
    "NY.GDP.MKTP.PP.CD",
    "Prices & currencies",
    "GDP at PPP",
    "current international $",
    "intl",
    "GDP adjusted for differences in purchasing power across economies.",
)
wb(
    "ppp",
    "PA.NUS.PPP",
    "Prices & currencies",
    "PPP conversion factor",
    "local units per international $",
    "fx",
    "Local currency needed to buy the equivalent of one US dollar of GDP in the US. Currency denominations differ.",
)
wb(
    "pli",
    "PA.NUS.GDP.PLI",
    "Prices & currencies",
    "Relative price level",
    "US = 100",
    "index",
    "Economy-wide GDP price level compared with the United States. A value of 80 means 20% lower.",
)
wb(
    "fx",
    "PA.NUS.FCRF",
    "Prices & currencies",
    "Official exchange rate",
    "local units per US$",
    "fx",
    "Annual average in local currency units per US dollar. See Markets for current reference rates.",
)
wb(
    "currentPct",
    "BN.CAB.XOKA.GD.ZS",
    "Balance of payments",
    "Current account",
    "% of GDP",
    "pct",
    "The current account surplus or deficit relative to GDP.",
)
wb(
    "current",
    "BN.CAB.XOKA.CD",
    "Balance of payments",
    "Current account",
    "current US$",
    "usd",
    "Net goods, services, primary income and secondary income. Positive values indicate a surplus.",
)
wb(
    "capital",
    "BN.TRF.KOGT.CD",
    "Balance of payments",
    "Net capital account",
    "current US$",
    "usd",
    "Net capital transfers and transactions in non-produced non-financial assets.",
)
wb(
    "financial",
    "BN.FIN.TOTL.CD",
    "Balance of payments",
    "Net financial account",
    "current US$",
    "usd",
    "Net acquisition of financial assets less net incurrence of liabilities. Positive values indicate net lending.",
)
wb(
    "stability",
    "GOV_WGI_PV_SC",
    "Governance",
    "Political stability",
    "score out of 100",
    "score",
    "World Bank perception-based governance score. Higher values indicate greater political stability. Small changes may reflect uncertainty.",
)
wb(
    "corruption",
    "GOV_WGI_CC_SC",
    "Governance",
    "Control of corruption",
    "score out of 100",
    "score",
    "World Bank perception-based governance score. Higher scores indicate stronger control of corruption, not more corruption.",
)
wb(
    "rd",
    "GB.XPD.RSDV.GD.ZS",
    "Research & development",
    "Total R&D spending",
    "% of GDP",
    "pct",
    "Gross domestic expenditure on research and development across all sectors.",
)

OECD = {
    "gerd": (
        "GERD@DF_GERD_TOE",
        ".A.._T.._T....USD_PPP.Q",
        "Total R&D spending",
        "Gross domestic R&D expenditure across all sectors of performance.",
    ),
    "defrd": (
        "GERD@DF_GERD_SEO",
        ".A.._T.....NABS14.USD_PPP.Q",
        "Defence R&D spending",
        "Expenditure performed for defence objectives (NABS14), all sectors. Coverage is limited.",
    ),
    "budget": (
        "GOV@DF_GBARD_NABS07",
        ".A..NABS14...USD_PPP.Q",
        "Defence R&D budget",
        "Government allocations for defence R&D (GBARD, NABS14). Budgets can differ from actual expenditure.",
    ),
}
for key, (flow, _, label, note) in OECD.items():
    metric(
        key,
        "Research & development",
        label,
        "million 2020 PPP US$",
        "pppm",
        key,
        note,
        "https://data-explorer.oecd.org/vis?df%5Bag%5D=OECD.STI.STP&df%5Bid%5D=DSD_RDS_"
        + flow.replace("@", "%40")
        + "&df%5Bvs%5D=1.0",
    )
metric(
    "mod",
    "Research & development",
    "UK MOD net R&D outturn",
    "£ million, current",
    "gbpm",
    "mod",
    "UK financial year ending in the selected year. Table 5a, column H. Series breaks in 2010/11 and 2018/19.",
    "https://www.gov.uk/government/statistics/defence-departmental-resources-2026/mod-departmental-resources-2026",
)

# The two spending series use the five-year Defence Atlas research excerpt.
for k in ("spend", "burden"):
    WDI.pop(k)
    INDICATORS[k].update(
        provider="SIPRI · Atlas",
        code="SIPRI Milex",
        link="https://defenceeconomist.github.io/atlas-spending/",
    )
wb(
    "forces",
    "MS.MIL.TOTL.P1",
    "Personnel",
    "Armed forces personnel",
    "personnel",
    "count",
    "World Bank series sourced from IISS. Includes qualifying paramilitary personnel. Coverage ends in 2020. The UK MOD series have separate definitions.",
)


def feeds():
    base = "https://api.worldbank.org/v2/country"
    yield "countries", base + "?format=json&per_page=500"
    for key, code in WDI.items():
        yield (
            key,
            f"{base}/all/indicator/{code}?format=json&date={START}:{TODAY.year}&source=2&per_page=10000",
        )
    for key, (flow, query, *_) in OECD.items():
        yield (
            key,
            f"https://sdmx.oecd.org/public/rest/data/OECD.STI.STP,DSD_RDS_{flow},1.0/{query}?startPeriod={START}&dimensionAtObservation=AllDimensions",
        )
    for freq, name in (("d", "daily"), ("a", "year")):
        yield (
            "brent" + freq,
            f"https://raw.githubusercontent.com/datasets/oil-prices/main/data/brent-{name}.csv",
        )
    yield (
        "rates",
        "https://api.frankfurter.dev/v2/rates?base=USD&from=" + str(TODAY - timedelta(days=35)),
    )
