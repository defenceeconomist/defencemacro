"""Create a Pages release from the public APIs, Atlas excerpt and cited MOD tables."""

import json
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from pathlib import Path

from requests import RequestException

from catalogue import INDICATORS, OECD, START, TODAY, WDI, feeds, metric
from providers import ATLAS_IDS, fetch, finite, require, validate
from widget import write_widget

SITE = Path(__file__).resolve().parents[1] / "site"
ATLAS = "https://defenceeconomist.github.io/atlas-spending/data/sipri.json"


def read_feed(pair):
    key, url = pair
    stamp = {"fetched": str(TODAY)}
    try:
        raw = fetch(key, url)
        rows = validate(key, raw)
    except (RequestException, ValueError, KeyError, TypeError):
        if key not in ("brentd", "brenta"):
            raise
        mirror = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=" + key[-1].upper() + "COILBRENTEU"
        print(key, "using the FRED copy of EIA prices", flush=True)
        raw = fetch(key, mirror)
        rows = validate(key, raw)
        stamp["mirror"] = mirror
    if key in WDI:
        stamp["vintage"] = json.loads(raw)[0]["lastupdated"]
    print(key, len(rows), flush=True)
    return key, rows, stamp


def spending(countries, sources):
    atlas = json.loads(fetch("atlas", ATLAS))
    require(
        atlas["years"] == [2021, 2022, 2023, 2024, 2025],
        "Review the updated SIPRI excerpt before publishing",
    )
    for code, record in atlas["countries"].items():
        c = countries[ATLAS_IDS.get(code, code)]
        for col, k, mult in [("gdp", "burden", 100), ("usd", "spend", 1_000_000)]:
            series = record["series"].get(col)
            if not series:
                continue
            for year, entry in zip(atlas["years"], series, strict=True):
                if not entry:
                    continue
                value, flag = entry
                data = [finite(value) * mult]
                if flag:
                    data.append(
                        {"flag": {"estimate": "Estimate", "uncertain": "Highly uncertain"}[flag]}
                    )
                c["data"].setdefault(k, {})[year] = data
    for k in ("burden", "spend"):
        sources[k] = {"vintage": "2026-04-27"}


def refresh():
    sources, markets, values = {}, defaultdict(list), {}
    with ThreadPoolExecutor(max_workers=4) as pool:
        for k, rows, stamp in pool.map(read_feed, feeds()):
            sources[k], values[k] = stamp, rows
    countries = {
        k: {**v, "data": {}}
        for k, v in sorted(values.pop("countries").items(), key=lambda pair: pair[1]["name"])
    }
    for k, series in values.items():
        if k in WDI or k in OECD:
            for code, year, value, detail in series:
                if code not in countries:
                    continue
                dest = countries[code]["data"].setdefault(k, {})
                require(
                    year not in dest and START <= year <= TODAY.year, "Duplicate or invalid observation"
                )
                dest[year] = [value, detail] if detail else [value]
        else:
            for code, stamp, v in sorted(series):
                markets[code].append([stamp.isoformat(), v])
    spending(countries, sources)
    inputs = json.loads(Path(__file__).with_name("uk.json").read_text())
    for k, rec in inputs.items():
        if k != "mod":
            metric(k, rec["group"], rec["name"], rec["unit"], "count", k, rec["note"], rec["link"])
        countries["GBR"]["data"][k] = {int(y): p for y, p in rec["data"].items()}
        sources[k] = {"vintage": rec["vintage"]}
    for k, d in INDICATORS.items():
        if k in WDI:
            d["provider"] = "World Bank · " + ("WGI" if k in ("stability", "corruption") else "WDI")
            d["code"] = WDI[k]
        elif k in OECD:
            d["provider"] = "OECD"
            d["code"] = OECD[k][0].split("@")[1] + (" · NABS14" if k != "gerd" else "")
        elif k in inputs:
            d["provider"] = "UK MOD"
        d["years"] = sorted({y for c in countries.values() for y in c["data"].get(k, {})})
        require(d["years"] and d["link"].startswith("https://"), "Missing source or series: " + k)
    require(
        all(len(markets[k]) > 2 for k in ("BRENT", "BRENT-AVG", "GBP", "EUR", "JPY")), "Markets missing"
    )
    require(sum("burden" in c["data"] for c in countries.values()) >= 145, "Atlas coverage fell")
    stamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
    payload = {
        "version": stamp,
        "asof": str(TODAY),
        "start": START,
        "metrics": INDICATORS,
        "countries": countries,
        "sources": sources,
        "markets": markets,
    }
    (SITE / "snapshot.json").write_text(
        json.dumps(payload, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    )
    write_widget(SITE, payload, json.loads((SITE / "world.json").read_text()))
    print(stamp, len(INDICATORS), "indicators", len(countries), "economies")


if __name__ == "__main__":
    refresh()
