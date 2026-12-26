"""Fetch and validate observations from public providers."""

import csv
import json
import math
from datetime import date
from io import StringIO

import pycountry
import requests
from babel.numbers import get_territory_currencies
from catalogue import OECD, START, TODAY, WDI
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

ATLAS_IDS = {"KOS": "XKX", "SDS": "SSD", "PSX": "PSE"}
NAMES = {
    "USA": "United States",
    "TUR": "Türkiye",
    "RUS": "Russia",
    "KOR": "South Korea",
    "PRK": "North Korea",
    "EGY": "Egypt",
    "IRN": "Iran",
    "VEN": "Venezuela",
    "YEM": "Yemen",
    "CZE": "Czechia",
    "SYR": "Syria",
    "LAO": "Laos",
    "COD": "DR Congo",
    "COG": "Republic of the Congo",
    "KGZ": "Kyrgyzstan",
    "BHS": "Bahamas",
    "SVK": "Slovakia",
    "GMB": "Gambia",
    "VNM": "Vietnam",
    "PSE": "West Bank and Gaza",
    "HKG": "Hong Kong",
    "MAC": "Macao",
    "FSM": "Micronesia",
    "XKX": "Kosovo",
}
CURRENCIES = {
    "BTN": "BTN",
    "CHI": "GBP",
    "HTI": "HTG",
    "LSO": "LSL",
    "NAM": "NAD",
    "PAN": "PAB",
    "PSE": "ILS",
    "ZWE": "ZWG",
    "XKX": "EUR",
}
FLAGS = {"P": "Provisional", "B": "Series break", "D": "Definition differs", "E": "Estimate"}


def require(test, message):
    if not test:
        raise ValueError(message)


def finite(value):
    number = float(value)
    require(math.isfinite(number), "Non-finite observation")
    return number


def worldbank(key, raw):
    meta, data = json.loads(raw)
    require(meta["pages"] == 1 and len(data) == meta["total"], "Incomplete World Bank response")
    if key == "countries":
        result = {}
        for r in data:
            if r["region"]["id"] == "NA" or r["region"]["value"] == "Aggregates":
                continue
            code = r["id"]
            tender = get_territory_currencies(r["iso2Code"])
            result[code] = {
                "name": NAMES.get(code, r["name"]),
                "region": r["region"]["value"].strip(),
                "iso2": r["iso2Code"],
                "currency": CURRENCIES.get(code, tender[0] if tender else None),
            }
        result["TWN"] = {
            "name": "Taiwan",
            "region": "East Asia & Pacific",
            "currency": "TWD",
            "iso2": "TW",
        }
        require(len(result) >= 210 and "WLD" not in result, "Country catalogue incomplete")
        return result
    rows = []
    for d in data:
        require(d["indicator"]["id"] == WDI[key], "Wrong indicator for " + key)
        if d["value"] is None:
            continue
        value = finite(d["value"])
        if key in ("stability", "corruption", "unemployment"):
            require(0 <= value <= 100, "Invalid score for " + key)
        if key in ("ppp", "pli", "fx"):
            require(value > 0, "Invalid conversion factor")
        rows.append((d["countryiso3code"], int(d["date"]), value, None))
    require(len(rows) > 1000, "Unexpected World Bank coverage for " + key)
    if key == "pli":
        require(any(c == "USA" and v == 100 for c, y, v, _ in rows), "Expected US base 100")
    return rows


def oecd(key, raw):
    rows = []
    for r in csv.DictReader(StringIO(raw.decode("utf-8-sig"))):
        require(
            r["FREQ"] == "A"
            and r["BASE_PER"] == "2020"
            and r["UNIT_MULT"] == "6"
            and r["UNIT_MEASURE"] == "USD_PPP"
            and r["PRICE_BASE"] == "Q"
            and r["SEO"] == ("_Z" if key == "gerd" else "NABS14")
            and r.get("SECT_PERF", "_T") == "_T"
            and r.get("FUNDMODE", "_T") == "_T"
            and r["MEASURE"] == ("C" if key == "budget" else "G"),
            "Unexpected OECD basis for " + key,
        )
        if not r["OBS_VALUE"] or r["CONF_STATUS"]:
            continue
        flags = [FLAGS.get(r[k], r[k]) for k in r if "OBS_STATUS" in k and r[k]]
        rows.append(
            (
                r["REF_AREA"],
                int(r["TIME_PERIOD"]),
                finite(r["OBS_VALUE"]),
                {"flag": ", ".join(flags)} if flags else None,
            )
        )
    require(len(rows) > 50, "Unexpected OECD coverage")
    return rows


def validate(key, raw):
    if key == "countries" or key in WDI:
        return worldbank(key, raw)
    if key in OECD:
        return oecd(key, raw)
    if key == "rates":
        rows = []
        for r in json.loads(raw):
            code = r["quote"]
            if (
                not pycountry.currencies.get(alpha_3=code)
                or code.startswith("X")
                and code not in ("XAF", "XCD", "XOF", "XPF", "XCG")
            ):
                continue
            if code == "USD":
                continue
            when = date.fromisoformat(r["date"])
            rate = finite(r["rate"])
            require(r["base"] == "USD" and rate > 0 and when <= TODAY, "Unexpected currency quote")
            rows.append((code, when, rate))
        require(sum(c == "GBP" for c, _, _ in rows) >= 5 and len(rows) > 1000, "Incomplete rates")
        return rows
    require(key in ("brenta", "brentd"), "Unknown provider")
    daily = key == "brentd"
    rows = []
    table = csv.DictReader(StringIO(raw.decode("utf-8-sig")))
    fred = ["observation_date", key[-1].upper() + "COILBRENTEU"]
    require(table.fieldnames in (["Date", "Price"], fred), "Wrong Brent series")
    period, value = table.fieldnames
    for row in table:
        stamp = date.fromisoformat(row[period])
        if not daily:
            # FRED and DataHub use different dates to identify the same reporting year.
            stamp = date(stamp.year, 1, 1)
        if START <= stamp.year and stamp <= TODAY and row[value].strip() not in ("", "."):
            rows.append(("BRENT" if daily else "BRENT-AVG", stamp, finite(row[value])))
    require(len(rows) >= (3000 if daily else 14), "Short Brent history")
    require(len(set(r[1] for r in rows)) == len(rows), "Duplicate Brent observations")
    require(min(r[1] for r in rows).year == START, "Missing first year")
    require(all(r[2] > 0 for r in rows), "Invalid Brent price")
    return rows


def fetch(key, url):
    with requests.Session() as session:
        retry = Retry(total=2, backoff_factor=1, status_forcelist=(429, 500, 502, 503, 504))
        session.mount("https://", HTTPAdapter(max_retries=retry))
        res = session.get(
            url,
            timeout=(10, 12 if key.startswith("brent") else 60),
            headers={
                "Accept": "text/csv" if key in OECD else "*/*",
                "User-Agent": "DefenceMacro/1.0 research dashboard",
            },
        )
        res.raise_for_status()
        return res.content
