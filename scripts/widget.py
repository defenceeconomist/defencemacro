"""Small, public indicator feed and map thumbnail for the Defence Economics Observatory."""

import json
from collections import defaultdict


def thumbnail(features, countries):
    fills = ["#c7e7e4", "#88cec8", "#46aba9", "#157f89", "#10556d", "#102e4b", "#d3dce3"]
    shapes = defaultdict(list)
    for f in features:
        value = countries.get(f["properties"]["id"], {}).get("burden")
        colour = fills[-1] if value is None else fills[min(5, max(0, int(value)))]
        geometry = f["geometry"]
        polygons = (
            geometry["coordinates"] if geometry["type"] == "MultiPolygon" else [geometry["coordinates"]]
        )
        for polygon in polygons:
            # One-pixel grid at preview size. Keep islands, omit holes too small to see.
            pts = []
            for lon, lat in polygon[0]:
                xy = round((180 + lon) * 2), round((86 - lat) * 2)
                if not pts or pts[-1] != xy:
                    pts.append(xy)
            if len(pts) < 4:
                continue
            shapes[colour].append("M" + " ".join(f"{a},{b}" for a, b in pts) + "Z")
    paths = "".join(f'<path fill="{colour}" d="{"".join(items)}"/>' for colour, items in shapes.items())
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 292" stroke="#fff" stroke-width=".65">'
        "<title>Military expenditure as a share of GDP</title>" + paths + "</svg>"
    )


def write_widget(out, payload, geo):
    year = max(payload["metrics"]["burden"]["years"])
    countries = {}
    for code, record in payload["countries"].items():
        row = {"name": record["name"]}
        for key in ("burden", "spend", "growth", "inflation"):
            series = record["data"].get(key, {})
            p = series.get(year) or series.get(str(year))
            if p is not None:
                row[key] = p[0]
                if len(p) > 1 and p[1].get("flag"):
                    row[key + "Flag"] = p[1]["flag"]
        countries[code] = row
    gbp = payload["markets"]["GBP"][-1]
    result = {
        "schema": 1,
        "sourceDate": payload["asof"],
        "year": year,
        "countries": countries,
        "brent": payload["markets"]["BRENT"][-1],
        "sterling": [gbp[0], 1 / gbp[1]],
        "retained": any(
            payload["sources"].get(k, {}).get("stale")
            for k in ("burden", "spend", "rates", "brentd", "growth", "inflation")
        ),
    }
    (out / "summary.json").write_text(
        json.dumps(result, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    )
    (out / "preview.svg").write_text(thumbnail(geo["features"], countries))
