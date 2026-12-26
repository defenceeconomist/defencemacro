export function point(country, key, year) {
  const series = country?.data[key];
  if (!series) return null;
  const y = year || Number(Object.keys(series).at(-1));
  const row = series[y];
  return row ? { year: y, value: row[0], detail: row[1] || {} } : null;
}

export function difference(country, key, obs, kind) {
  if (!obs || obs.detail.bound || obs.detail.flag?.includes('Series break')) return null;
  const prev = point(country, key, obs.year - 1);
  if (!prev || prev.detail.bound) return null;
  const delta = obs.value - prev.value;
  if (kind === 'pct') return { value: delta, unit: 'pp' };
  if (kind === 'score' || kind === 'index') return { value: delta, unit: 'pts' };
  if (['financial', 'current', 'capital'].includes(key)) return { value: delta, unit: 'US$' };
  if (prev.value <= 0) return null;
  return { value: (100 * delta) / prev.value, unit: '%' };
}

export function ranking(countries, key, year, region = '') {
  const rows = Object.entries(countries)
    .filter(([, c]) => !region || region === c.region)
    .map(([id, c]) => ({ id, c, obs: point(c, key, year) }));
  const exact = rows.filter((r) => r.obs && !r.obs.detail.bound).sort((a, b) => b.obs.value - a.obs.value);
  exact.forEach((r, i) => {
    r.rank = i && r.obs.value === exact[i - 1].obs.value ? exact[i - 1].rank : i + 1;
  });
  return rows;
}

// Rates are units of the quote currency per unit of the base, on matching dates.
export function pair(markets, base, quote) {
  const dates = new Map(markets[base === 'USD' ? 'GBP' : base] || []);
  const quotes = new Map(markets[quote === 'USD' ? (base === 'USD' ? 'GBP' : base) : quote] || []);
  if (base === 'USD') return [...quotes];
  return [...dates]
    .filter(([d]) => quotes.has(d))
    .map(([d, v]) => [d, (quote === 'USD' ? 1 : quotes.get(d)) / v]);
}

export function levels(key, kind, values) {
  const fixed = {
    burden: [1, 2, 3, 4, 5],
    growth: [-3, 0, 2, 4, 6],
    inflation: [0, 2, 5, 10, 20],
    currentPct: [-6, -2, 0, 2, 6],
    unemployment: [3, 5, 8, 12, 20],
    rd: [0.5, 1, 2, 3, 4],
    active: [10000, 50000, 100000, 250000, 500000],
    spend: [1e9, 5e9, 10e9, 25e9, 100e9],
    pli: [30, 50, 75, 100, 125],
  };
  if (kind === 'score') return [20, 40, 50, 60, 80];
  if (fixed[key]) return fixed[key];
  const sorted = values.slice().sort((a, b) => a - b);
  if (!sorted.length) return [];
  const cuts = [1, 2, 3, 4, 5].map((i) => Number(sorted[Math.floor((i * sorted.length) / 6)].toPrecision(3)));
  return [...new Set(cuts)].filter((x) => x > sorted[0] && x <= sorted.at(-1));
}

export function csv(rows) {
  const cell = (value) => '"' + String(value ?? '').replaceAll('"', '""') + '"';
  return rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}
