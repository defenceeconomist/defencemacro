"""Validate the data contract, coverage and page links before upload."""

import json
import xml.etree.ElementTree as ET
from pathlib import Path

site = Path(__file__).resolve().parents[1] / "site"
snapshot, summary = [json.loads((site / name).read_text()) for name in ("snapshot.json", "summary.json")]
assert summary["sourceDate"] == snapshot["asof"] and summary["schema"] == 1
assert snapshot["countries"].keys() == summary["countries"].keys()
assert len(snapshot["countries"]) >= 210
assert "WLD" not in snapshot["countries"]
for key, definition in snapshot["metrics"].items():
    assert definition["link"].startswith("https://")
    assert definition["provider"] in {
        "UK MOD",
        "SIPRI · Atlas",
        "World Bank · WGI",
        "World Bank · WDI",
        "OECD",
    }
    assert definition["source"] in snapshot["sources"]
assert snapshot["metrics"]["burden"]["years"] == list(range(2021, 2026))
assert snapshot["metrics"]["forces"]["years"][-1] == 2020
for code, country in snapshot["countries"].items():
    assert set(country) == {"name", "currency", "iso2", "data", "region"}
    for key, series in country["data"].items():
        if snapshot["metrics"][key]["provider"] == "UK MOD":
            assert code == "GBR"
        for year, item in series.items():
            assert len(item) == 1 or (len(item) == 2 and set(item[1]) <= {"flag", "scope", "period"})
    for key in ["spend", "burden", "inflation", "growth"]:
        obs = country["data"].get(key, {}).get(str(summary["year"]), [None])
        assert summary["countries"][code].get(key) == obs[0]
assert set(snapshot["countries"]["GBR"]["data"]) >= set(
    ["regular", "reserve", "gdp", "budget", "stability", "mbt"]
)
assert snapshot["countries"]["GBR"]["data"]["regular"]["2026"][0] == 138666
assert snapshot["countries"]["GBR"]["data"]["reserve"]["2026"][0] == 73023
assert snapshot["countries"]["GBR"]["data"]["mod"]["2026"][0] == 3280
assert 2.35 < summary["countries"]["GBR"]["burden"] < 2.36
assert len(ET.parse(site / "preview.svg").getroot()) > 5
assert len(json.loads((site / "world.json").read_text())["features"]) > 210
assert not any(f.is_symlink() for f in site.rglob("*"))
print("Validated the public site and Observatory feed.")
