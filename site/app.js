import { point, difference, ranking, pair, levels, csv } from './model.mjs';
import { icon, escapeHtml as esc, q, spark, plot } from './visuals.mjs';

const tabs = {
  overview: 'Global overview',
  rankings: 'Global rankings',
  markets: 'Markets',
  sources: 'Sources & methodology',
};
const groups = {
  All: [],
  Defence: ['Defence', 'Personnel'],
  Economy: ['Economy', 'Prices & currencies', 'Balance of payments'],
  Equipment: ['Land', 'Sea', 'Air'],
  Governance: ['Governance'],
  'R&D': ['Research & development'],
};
const days = (d) =>
  new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
const num = (v, dp = 2) =>
  v.toLocaleString('en-GB', { maximumFractionDigits: dp, minimumFractionDigits: dp });
const signed = (n, dp = 2) => (n > 0 ? '+' : n < 0 ? '−' : '') + num(Math.abs(n), dp);
const compact = (n, axis = false) => {
  const a = Math.abs(n),
    m =
      a >= 1e12
        ? [1e12, 'tn']
        : a >= 1e9
          ? [1e9, 'bn']
          : a >= 1e6
            ? [1e6, 'm']
            : a >= 1e3
              ? [1e3, 'k']
              : [1, ''];
  return (
    (n < 0 ? '−' : '') +
    Number((a / m[0]).toPrecision(axis ? 3 : 4)).toLocaleString('en-GB', { maximumFractionDigits: 4 }) +
    m[1]
  );
};
const rate = (n) => num(n, Math.max(2, Math.min(10, 4 - Math.floor(Math.log10(Math.abs(n) || 1)))));
const array = (start, end) => Array.from({ length: end - start + 1 }, (_, i) => start + i);
const params = new URLSearchParams(location.search);
let data,
  metrics,
  markets,
  countries,
  map,
  geo,
  selected,
  compare,
  key,
  year,
  tab,
  chartYears,
  group = 'All',
  comparing = false,
  sort = 'value',
  ascending = false;
const chosen = () => [selected, compare].filter(Boolean);
const flag = (id) =>
  '<span class="flag" aria-hidden="true">' +
  String.fromCodePoint(
    ...countries[id].iso2
      .toUpperCase()
      .split('')
      .map((c) => 127397 + c.charCodeAt(0)),
  ) +
  '</span>';
const countryName = (id) => flag(id) + ' ' + esc(countries[id].name);
const label = (k) => metrics[k].name + ' · ' + metrics[k].unit;
const empty = '<span class="muted" title="Unavailable">—</span>';
const val = (k, n, axis = false) => {
  const type = metrics[k].kind;
  if (type === 'pct')
    return (
      (axis ? Number(n.toPrecision(3)) : n !== 0 && Math.abs(n) < 0.005 ? Number(n.toPrecision(2)) : num(n)) +
      '%'
    );
  if (type === 'count') return axis ? compact(n, true) : num(n, 0);
  if (type === 'usd' || type === 'intl')
    return (n < 0 ? '−' : '') + (type === 'intl' ? 'Int$' : '$') + compact(Math.abs(n), axis);
  if (type === 'pppm' || type === 'gbpm') return (type === 'gbpm' ? '£' : '$') + compact(n * 1e6, axis);
  if (type === 'fx') return axis ? compact(n, true) : rate(n);
  return num(n, axis ? 1 : 2);
};
function show(k, p) {
  if (!p) return empty;
  return (
    (p.detail.flag?.includes('Estimate') && !p.detail.bound ? '≈ ' : '') +
    (p.detail.bound ? '≥ ' : '') +
    val(k, p.value)
  );
}
function change(d) {
  if (!d) return empty;
  const str =
    d.unit === 'US$'
      ? (d.value < 0 ? '−' : '+') + '$' + compact(Math.abs(d.value))
      : signed(d.value) + (d.unit === '%' ? '' : ' ') + d.unit;
  return `<span class="${d.value > 0 ? 'up' : d.value < 0 ? 'down' : 'flat'}">${str}</span>`;
}
const delta = (id, k, p) => change(difference(countries[id], k, p, metrics[k].kind));
const obs = (id, k = key, y = year) => point(countries[id], k, y);
const period = (p) => p?.detail.period || p?.year || '—';
const sourceLink = (k) => metrics[k].link;
const match = (id, query) =>
  (
    countries[id].name +
    ' ' +
    id +
    ' ' +
    countries[id].iso2 +
    ' ' +
    (id === 'GBR' ? 'uk britain' : id === 'USA' ? 'america us' : id === 'TUR' ? 'turkey' : '')
  )
    .toLowerCase()
    .includes(query.toLowerCase().trim());
function download(name, rows) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['\ufeff', csv(rows)], { type: 'text/csv;charset=utf-8' }));
  link.download = 'defence-macro-' + name + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function exportRows(name, rows) {
  download(name, [
    [
      'Country',
      'Code',
      'Indicator',
      'Period',
      'Value',
      'Unit',
      'Annual change',
      'Change unit',
      'Flag',
      'Lower bound',
      'Scope',
      'Source',
      'Link',
      'Rank',
    ],
    ...rows.map(([id, k, p, rank, missingYear]) => {
      const m = metrics[k],
        d = p?.detail || {},
        diff = difference(countries[id], k, p, m.kind);
      return [
        countries[id].name,
        id,
        m.name,
        p ? period(p) : missingYear,
        p?.value,
        m.unit,
        diff?.value,
        diff?.unit,
        d.flag,
        d.bound ? 'Yes' : '',
        d.scope,
        m.provider,
        new URL(sourceLink(k, p), location.href).href,
        rank,
      ];
    }),
  ]);
}
function trendRow(country, k) {
  const years = metrics[k].years;
  const slots = array(years[0], years.at(-1)).map((y) => point(country, k, y));
  const values = slots.map((p) =>
    p?.detail.bound || p?.detail.flag?.includes('Series break') ? null : p?.value,
  );
  return spark(values, 90, 26, '#197e82');
}
function metricOptions() {
  return [...new Set(Object.values(metrics).map((m) => m.group))]
    .map(
      (group) =>
        `<optgroup label="${esc(group)}">${Object.entries(metrics)
          .filter(([, m]) => m.group === group)
          .map(([k]) => `<option value="${k}">${esc(label(k))}</option>`)
          .join('')}</optgroup>`,
    )
    .join('');
}
function storeState() {
  const s = new URLSearchParams({ country: selected, metric: key, year });
  if (compare) s.set('compare', compare);
  history.replaceState(null, '', '?' + s + '#' + tab);
}
function setMetric(k, y) {
  const years = metrics[k].years;
  const previous = metrics[key]?.years.at(-1);
  key = k;
  year = y || (year === previous || year > years.at(-1) ? years.at(-1) : year);
  if (!year || year < years[0] || year > years.at(-1)) year = years.at(-1);
  render();
}

const noData = '#d3dce3';
function initialiseMap(world) {
  const L = window.L;
  map = L.map('map', {
    crs: L.CRS.EPSG4326,
    zoomSnap: 0.05,
    zoomDelta: 0.6,
    minZoom: -2,
    maxZoom: 8,
    scrollWheelZoom: false,
    attributionControl: false,
    maxBounds: [
      [-90, -210],
      [90, 210],
    ],
    maxBoundsViscosity: 0.9,
  });
  L.control
    .attribution({ prefix: false })
    .addAttribution(
      '<a href="https://www.naturalearthdata.com/">Natural Earth</a> · <a href="assets/leaflet-LICENSE.txt">Leaflet</a>',
    )
    .addTo(map);
  geo = L.geoJSON(world, {
    onEachFeature(f, layer) {
      const id = f.properties.id;
      if (!countries[id]) return;
      layer.bindTooltip(
        () => {
          const p = obs(id);
          return `<strong>${esc(countries[id].name)}</strong>${p ? show(key, p) + ' · ' + esc(metrics[key].unit) : 'No data'} · ${year}`;
        },
        { sticky: true, opacity: 1 },
      );
      layer.on('click', () => selectCountry(id));
      layer.on('mouseover', () => layer.setStyle({ color: '#163653', weight: 1.7 }));
      layer.on('mouseout', () => geo.resetStyle(layer));
    },
  });
  function reset() {
    if (q('overview').hidden) return;
    map.invalidateSize({ animate: false });
    map.fitBounds(
      [
        [-57, -179],
        [83, 179],
      ],
      { padding: [5, 7], animate: false },
    );
    if (!map.hasLayer(geo)) geo.addTo(map);
  }
  q('reset').onclick = reset;
  q('expand').onclick = () => {
    const big = q('map-panel').classList.toggle('big');
    q('expand').innerHTML = icon(big ? 'collapse' : 'expand');
    q('expand').title = big ? 'Restore map' : 'Expand map';
    q('expand').setAttribute('aria-label', q('expand').title);
    reset();
  };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && q('map-panel').classList.contains('big')) q('expand').click();
  });
  new ResizeObserver(reset).observe(q('mapframe'));
  reset();
}
function renderMap(rows) {
  const m = metrics[key],
    values = rows.filter((r) => r.obs).map((r) => r.obs.value);
  const cuts = levels(key, m.kind, values);
  const palette = ['#c7e7e4', '#88cec8', '#46aba9', '#157f89', '#10556d', '#102e4b'];
  const bands = Array.from(
    { length: cuts.length + 1 },
    (_, i) => palette[cuts.length ? Math.round((i * 5) / cuts.length) : 3],
  );
  const scale = (v) => bands[cuts.filter((c) => v >= c).length];
  const legend = (n) => (m.kind === 'pct' ? n + '%' : val(key, n, true));
  const parts = values.length
    ? bands.map((colour, i) => {
        const txt = !cuts.length
          ? 'Reported'
          : i === 0
            ? '&lt;' + legend(cuts[0])
            : i === cuts.length
              ? '≥' + legend(cuts.at(-1))
              : legend(cuts[i - 1]) + '–' + legend(cuts[i]);
        return [colour, txt];
      })
    : [];
  parts.push([noData, 'No data']);
  q('legend').innerHTML = parts
    .map(
      ([colour, title]) =>
        `<span class="legend-item"><i class="swatch" style="background:${colour}"></i>${title}</span>`,
    )
    .join('');
  const style = (f) => {
    const id = f.properties.id,
      p = obs(id),
      focus = id === selected || id === compare;
    return {
      color: focus ? (id === selected ? '#e98016' : '#884bc8') : '#fff',
      weight: focus ? 2.3 : 0.65,
      fillOpacity: 1,
      opacity: 1,
      fillColor: p ? scale(p.value) : noData,
      dashArray: p?.detail.bound ? '2,2' : null,
    };
  };
  geo.options.style = style;
  geo.setStyle(style);
  const focused = geo.getLayers().filter((l) => chosen().includes(l.feature.properties.id));
  focused.forEach((l) => l.bringToFront());
  q('timeline').max = m.years.at(-1);
  q('end').textContent = m.years.at(-1);
  q('start').textContent = m.years[0];
  q('timeline').min = m.years[0];
  q('timeline').value = year;
  q('prev').disabled = year <= m.years[0];
  q('next').disabled = year >= m.years.at(-1);
  q('latest').disabled = q('next').disabled;
}
function profile(rows) {
  const m = metrics[key];
  const rankingText = (id) => {
    const r = rows.find((r) => r.id === id)?.rank;
    if (m.provider === 'UK MOD') return 'UK only';
    return r ? 'Rank ' + r + ' of ' + rows.filter((r) => r.rank).length : 'Unranked';
  };
  const stat = (id) => {
    const p = obs(id);
    const last = obs(id, key, 0);
    if (!last && m.provider === 'UK MOD' && !compare) return '<button class="text" data-country="GBR">View United Kingdom</button>';
    if (!p && last)
      return (
        '<div class="value-line"><strong>No data</strong><button class="text" data-jump="' +
        last.year +
        '">View ' +
        period(last) +
        '</button></div>'
      );
    return `<div class="value-line"><strong>${p ? show(key, p) : 'No data'}</strong>${p ? delta(id, key, p) : ''}${p && !compare ? '<small>vs ' + (year - 1) + '</small>' : ''}</div>`;
  };
  const displayYear = key === 'mod' ? String(year - 1) + '/' + String(year).slice(-2) : year;
  const summary = compare
    ? `<h2>${esc(m.name)}</h2><div class="sub">${esc(m.unit)} · ${displayYear}</div>
    <div class="row comparison">${chosen()
      .map(
        (id, i) =>
          `<div class="compare-box"><strong><i class="dot" style="background:${i ? '#884bc8' : '#d77513'}"></i>${countryName(id)}</strong>${stat(id)}<small>${rankingText(id)}</small></div>`,
      )
      .join('')}</div>`
    : `<div class="between"><h2 class="country-name">${countryName(selected)}</h2><span class="rank-badge">${rankingText(selected)}</span></div>
    <div><div class="sub">${esc(label(key))} · ${displayYear}</div>${stat(selected)}</div>`;
  const cards = ['spend', 'growth', 'inflation', 'unemployment', 'gdp']
    .filter((k) => k !== key)
    .slice(0, 4);
  const body = compare
    ? `<div class="between compare-link"><button class="text" id="swap">${icon('swap')} Swap countries</button><button class="text" data-detail="${key}">Compare history ${icon('right')}</button></div>`
    : `<div class="cards">${cards.map((k) => `<button data-metric="${k}"><small>${esc({ gdp: 'Nominal GDP', spend: 'Military spending', growth: 'Real GDP growth', inflation: 'Inflation', unemployment: 'Unemployment' }[k])}</small><b>${show(k, obs(selected, k))}</b></button>`).join('')}</div>`;
  q('profile').innerHTML =
    summary +
    '<div class="trend" id="chart"></div>' +
    body +
    `<div class="between source-row"><span>${esc(m.provider)} · ${m.years[0]}–${m.years.at(-1)}</span><button class="text" data-detail="${key}">${icon('info')} Details</button></div>`;
  chartYears = array(m.years[0], m.years.at(-1));
  plot(
    q('chart'),
    chartYears,
    chosen().map((id) => ({
      name: countries[id].name,
      colour: compare ? (id === selected ? '#d77513' : '#884bc8') : null,
      points: chartYears.map((y) => obs(id, key, y)),
    })),
    (n, a) => val(key, n, a),
    chartYears.indexOf(year),
  );
  if (compare)
    q('swap').onclick = () => {
      [selected, compare] = [compare, selected];
      render();
    };
}
function visibleMetrics() {
  return Object.keys(metrics).filter((k) => group === 'All' || groups[group].includes(metrics[k].group));
}
function indicators() {
  const ids = chosen(),
    y = q('scope').value === 'year' ? year : 0;
  q('scope').options[1].text = 'Map year · ' + year;
  q('groups').innerHTML = Object.keys(groups)
    .map((g) => `<button data-group="${g}" aria-pressed="${g === group}">${esc(g)}</button>`)
    .join('');
  const columns = ids
    .map((id) => `<th>${esc(countries[id].name)}</th><th>Annual change</th><th>Period</th>`)
    .join('');
  const body = visibleMetrics()
    .map((k) => {
      const m = metrics[k];
      const cells = ids
        .map((id) => {
          const p = obs(id, k, y);
          return `<td><b>${show(k, p)}</b>${p?.detail.flag ? '<br><small>' + esc(p.detail.flag) + '</small>' : ''}</td><td>${delta(id, k, p)}</td><td>${period(p)}</td>`;
        })
        .join('');
      return `<tr><td class="${k === key ? 'chosen' : ''}"><button class="name" data-metric="${k}" title="Show on map"><span>${esc(m.name)}<small>${esc(m.unit)}</small></span></button></td>${cells}${compare ? '' : '<td>' + trendRow(countries[selected], k) + '</td>'}<td><button class="info-btn" data-detail="${k}">${esc(m.provider)} ${icon('info')}</button></td></tr>`;
    })
    .join('');
  q('indicators').innerHTML =
    `<thead><tr><th>Indicator</th>${columns}${compare ? '' : '<th>History</th>'}<th>Source & history</th></tr></thead><tbody>${body}</tbody>`;
  q('download').onclick = () =>
    exportRows(
      ids.join('-') + '-' + (y || 'latest'),
      visibleMetrics().flatMap((k) => ids.map((id) => [id, k, obs(id, k, y), undefined, y || undefined])),
    );
}
function details(k) {
  const m = metrics[k],
    s = data.sources[m.source];
  const rows = array(m.years[0], m.years.at(-1))
    .reverse()
    .flatMap((y) => chosen().map((id) => [id, k, obs(id, k, y), y]));
  q('detail-title').textContent = m.name;
  q('detail-body').innerHTML = `<div class="eyebrow">${esc(m.unit)}</div><p>${esc(m.note)}</p>
    <p><a target="_blank" rel="noreferrer" href="${m.link}">${esc(m.provider)} ${icon('out')}</a> ${esc(m.code || '')} ${s.vintage ? ' · Updated ' + days(s.vintage) : ''}</p>
    <div class="tools"><button data-metric="${k}">${icon('layers')} Show on map</button><button id="history-csv">${icon('download')} History CSV</button></div>
    <div class="scroll"><table><thead><tr><th>Period</th><th>Country</th><th>Value</th><th>Annual change</th><th>Evidence</th></tr></thead><tbody>
    ${rows.map(([id, k, p, y]) => `<tr><td>${p ? period(p) : y}</td><td>${id}</td><td>${show(k, p)}</td><td>${delta(id, k, p)}</td><td>${p ? `<a href="${sourceLink(k, p)}" target="_blank" rel="noreferrer">${esc(m.provider)} ${icon('out')}</a><br><small>${[p.detail.scope, p.detail.asof, p.detail.flag, p.detail.bound ? 'Lower bound' : ''].filter(Boolean).map(esc).join(' · ')}</small>` : empty}</td></tr>`).join('')}
    </tbody></table></div>`;
  q('history-csv').onclick = () =>
    exportRows(
      k + '-' + chosen().join('-'),
      rows.map(([id, k, p, y]) => [id, k, p, undefined, y]),
    );
  q('detail').showModal();
}

function rankings() {
  const rows = ranking(countries, key, year, q('region').value);
  const qualified = rows.filter((r) => r.rank).length;
  const records = rows
    .filter((r) => match(r.id, q('rank-search').value))
    .map((r) => {
      r.diff = difference(r.c, key, r.obs, metrics[key].kind);
      return r;
    });
  const value = (r) =>
    sort === 'name' ? r.c.name : sort === 'rank' ? r.rank : sort === 'value' ? r.obs?.value : r.diff?.value;
  records.sort((a, b) => {
    const x = value(a),
      y = value(b);
    if (x == null || y == null) return Number(x == null) - Number(y == null);
    return (ascending ? 1 : -1) * (typeof x === 'string' ? x.localeCompare(y) : x - y);
  });
  const head = (field, title) =>
    `<th class="${field === 'name' ? 'left' : ''}" aria-sort="${field === sort ? (ascending ? 'ascending' : 'descending') : 'none'}"><button class="sort" data-sort="${field}">${title} ${field === sort ? (ascending ? '↑' : '↓') : '↕'}</button></th>`;
  const body = records
    .map(
      ({ id, c, obs: p, rank, diff }) => `<tr>
    <td>${rank || '—'}</td><td class="left"><button class="name" data-country="${id}">${countryName(id)}</button></td>
    <td><b>${show(key, p)}</b>${p?.detail.flag ? '<br><small>' + esc(p.detail.flag) + '</small>' : ''}</td><td>${change(diff)}</td><td>${trendRow(c, key)}</td>
    <td><button class="info-btn" data-versus="${id}" ${id === selected ? 'disabled' : ''}>${id === selected ? 'Selected' : 'Compare'}</button></td></tr>`,
    )
    .join('');
  q('rank-table').innerHTML =
    `<thead><tr>${head('rank', 'Rank')}${head('name', 'Economy')}${head('value', 'Value')}${head('diff', 'Annual change')}<th>History</th><th>vs ${esc(countries[selected].name)}</th></tr></thead><tbody>${body || '<tr><td colspan="6">No matching economies.</td></tr>'}</tbody>`;
  const m = metrics[key];
  q('rank-note').textContent =
    qualified +
    ' of ' +
    rows.length +
    ' economies ranked by ' +
    m.name.toLowerCase() +
    ' (' +
    m.unit +
    ') in ' +
    year +
    '. ' +
    (m.kind === 'fx' ? 'Currency denominations differ. ' : '') +
    'Missing values and lower bounds have no rank. ' +
    m.note;
  q('rank-csv').onclick = () =>
    exportRows(
      'ranking-' + key + '-' + year,
      records.map((r) => [r.id, key, r.obs, r.rank, year]),
    );
}
function movement(series) {
  if (series.length < 2 || !series.at(-2)[1]) return null;
  return { value: 100 * (series.at(-1)[1] / series.at(-2)[1] - 1), unit: '%' };
}
function ticker() {
  const entries = [
    ['Brent crude', 'USD / bbl', markets.BRENT.slice(-28)],
    ['GBP / USD', '', pair(markets, 'GBP', 'USD')],
    ['EUR / USD', '', pair(markets, 'EUR', 'USD')],
    ['USD / JPY', '', pair(markets, 'USD', 'JPY')],
  ];
  q('quotes').innerHTML = entries
    .map(([name, unit, series], i) => {
      if (!series.length) return '';
      const [d, v] = series.at(-1);
      return `<a href="#markets" class="quote" title="${name} · ${days(d)} vs previous observation">
      <div><div class="quote-label">${name} <small>${unit ? unit + ' · ' : ''}${days(d).slice(0, -5)}</small></div><div class="row"><strong>${i === 0 ? '$' + num(v) : num(v, i === 3 ? 2 : 4)}</strong>${change(movement(series))}</div></div>
      ${spark(
        series.slice(-28).map((p) => p[1]),
        92,
        30,
        '#397e88',
      )}</a>`;
    })
    .join('');
}
let daily = true;
function brent() {
  const rows = markets[daily ? 'BRENT' : 'BRENT-AVG'];
  const [d, v] = rows.at(-1);
  const slice = daily ? rows.slice(-30) : rows;
  q('market-head').innerHTML =
    `<div class="panel"><div class="between"><h2>Brent crude</h2><button class="text" id="oil-range">${daily ? 'Annual averages' : 'Daily prices'} ${icon('swap')}</button></div>
    <div class="value-line"><strong>$${num(v)}</strong>${change(movement(rows))}<small>per barrel · ${daily ? days(d) : d.slice(0, 4)}</small></div>
    <div class="trend" id="brent-chart"></div>
    <div class="between source-row"><a target="_blank" rel="noreferrer" href="https://www.eia.gov/dnav/pet/hist/rbrte${daily ? 'd' : 'a'}.htm">EIA · ${daily ? 'Last 30 observations' : 'Annual averages'} ${icon('out')}</a><button class="text" id="oil-csv">${icon('download')} History CSV</button></div></div>
    <div class="panel"><div class="between"><h2>Sterling</h2><span class="rank-badge">GBP / USD</span></div><div id="sterling"></div><div class="trend" id="fx-chart"></div>
    <div class="between source-row"><a href="https://frankfurter.dev/" target="_blank" rel="noreferrer">Frankfurter · Reference rates ${icon('out')}</a><span>USD per £1</span></div></div>`;
  plot(
    q('brent-chart'),
    slice.map(([d]) => (daily ? days(d).slice(0, 6) : d.slice(0, 4))),
    [{ name: 'Brent', points: slice.map((p) => ({ value: p[1] })) }],
    (v) => '$' + num(v),
  );
  const fx = pair(markets, 'GBP', 'USD').slice(-30),
    [date, price] = fx.at(-1);
  q('sterling').innerHTML =
    `<div class="value-line"><strong>${num(price, 4)}</strong>${change(movement(fx))}<small>${days(date)}</small></div>`;
  plot(
    q('fx-chart'),
    fx.map(([d]) => days(d).slice(0, 6)),
    [{ name: 'GBP / USD', points: fx.map((p) => ({ value: p[1] })) }],
    (v) => num(v, 5),
  );
  q('oil-range').onclick = () => {
    daily = !daily;
    brent();
  };
  q('oil-csv').onclick = () =>
    download('brent-' + (daily ? 'daily' : 'annual'), [
      [daily ? 'Date' : 'Year', 'Brent USD per barrel'],
      ...rows.map(([d, v]) => [daily ? d : d.slice(0, 4), v]),
    ]);
}
function fxTable() {
  const base = q('base').value,
    search = q('fx-search').value.trim().toLowerCase();
  const names = new Intl.DisplayNames(['en-GB'], { type: 'currency' });
  const order = ['GBP', 'USD', 'EUR', 'JPY', 'CNY', 'CAD', 'AUD', 'CHF', 'INR'];
  const list = [...new Set([...order, ...Object.keys(markets).sort()])].filter(
    (c) => c !== base && !c.startsWith('BRENT'),
  );
  const rows = [];
  for (const code of list) {
    const title = names.of(code);
    if (
      search &&
      !(code + ' ' + title).toLowerCase().includes(search) &&
      !Object.keys(countries).some((id) => countries[id].currency === code && match(id, search))
    )
      continue;
    const series = pair(markets, base, code);
    if (!series.length) continue;
    const [d, v] = series.at(-1);
    rows.push({ code, title, d, v, series, diff: movement(series) });
  }
  q('fx-info').textContent =
    rows.length + ' currencies · Units per 1 ' + base + ' · Change since previous quote';
  q('fx-table').innerHTML =
    `<thead><tr><th>Currency</th><th>Rate</th><th>Change</th><th>Last 30 quotes</th><th>As of</th></tr></thead><tbody>${rows.map(({ code, title, d, v, diff, series }) => `<tr><td><b>${code}</b> · ${esc(title)}</td><td><b>${rate(v)}</b></td><td>${change(diff)}</td><td>${spark(series.slice(-30).map((p) => p[1]))}</td><td>${days(d)}</td></tr>`).join('') || '<tr><td colspan="5">No matching currencies.</td></tr>'}</tbody>`;
  q('market-csv').onclick = () =>
    download('exchange-rates-' + base, [
      ['Base', 'Quote', 'Name', 'Quote per base', 'Change %', 'Observation date'],
      ...rows.map((r) => [base, r.code, r.title, r.v, r.diff?.value, r.d]),
    ]);
}
function sources() {
  const listed = Object.entries(metrics)
    .map(([k, m]) => {
      const s = data.sources[m.source];
      const y = m.years.at(-1),
        coverage = Object.keys(countries).filter((id) => obs(id, k, y)).length;
      return `<tr><td><button class="name" data-detail="${k}"><span>${esc(m.name)}<small>${esc(m.unit)}</small></span></button></td><td class="left"><a href="${m.link}" target="_blank" rel="noreferrer">${esc(m.provider)} ${icon('out')}</a><br><small>${esc(m.code || '')}</small></td>
      <td>${m.years[0]}–${y}</td><td>${coverage}</td><td>${s.vintage ? days(s.vintage) : s.fetched ? days(s.fetched.slice(0, 10)) : 'See source'}${s.stale ? ' · Retained' : ''}</td></tr>`;
    })
    .join('');
  q('sources').innerHTML = `<article class="panel">
      <h2>Reading the dashboard</h2>
      <p>The map and rankings compare the same reporting year. The country table starts with the latest observation for each series. Select “Map year” for a common period. Select any indicator for its full history and evidence.</p>
      <h3>Coverage and changes</h3>
      <p>${Object.keys(countries).length} economies. The Channel Islands and Gibraltar are available in search and tables. Boundaries use the <a href="/atlas-spending/">Defence Atlas</a> copy of <a href="https://www.naturalearthdata.com/">Natural Earth</a>. Map intervals include the lower endpoint. A dash indicates unavailable data. Reported zeroes are retained.</p>
      <p>Annual changes use consecutive years. Rates use percentage points (pp), governance scores and price indices use points, monetary account balances use dollars, and other measures use percentage changes from positive bases. Gaps, breaks and open-ended counts interrupt comparisons. Flags identify estimates (≈) and lower bounds (≥).</p>
      <h3>Defence and personnel</h3>
      <p>Military spending uses the 2021–2025 research excerpt in <a href="/atlas-spending/">Defence Atlas</a>, from the <a href="https://doi.org/10.55163/CQGC9685">SIPRI Military Expenditure Database</a>, April 2026. See <a href="https://www.sipri.org/about/terms-and-conditions">SIPRI terms</a>. Figures are converted from millions to US dollars and shares to percentages.</p>
      <p><a href="https://data.worldbank.org/indicator/MS.MIL.TOTL.P1">World Bank armed forces personnel</a> includes qualifying paramilitary forces and ends in 2020. Separate UK MOD series cover regulars and reserves on 1 October and equipment holdings on 1 April. Categories overlap. Holdings do not establish readiness.</p>
      <p>Contains public sector information licensed under the <a href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/">Open Government Licence v3.0</a>. See the individual World Bank indicator pages for data sources and reuse terms, and the <a href="https://www.oecd.org/en/about/terms-conditions.html">OECD data terms</a> for R&amp;D.</p>
      <h3>Governance and research</h3>
      <p><a href="https://www.worldbank.org/en/publication/worldwide-governance-indicators">World Bank governance scores</a> run from 0 to 100, with higher scores indicating stronger outcomes. The OECD defence objective is NABS14. Only all-sector expenditure totals are used. Government allocations and UK departmental outturns have separate definitions.</p>
      <h3>Markets</h3>
      <p><a href="https://frankfurter.dev/">Frankfurter</a> reference rates are dated by currency. GBP cross-rates use observations on matching dates. <a href="https://www.eia.gov/dnav/pet/hist/rbrted.htm">EIA Brent spot prices</a> are USD per barrel. The EIA series are distributed by the Federal Reserve Bank of St. Louis via FRED (<a href="https://fred.stlouisfed.org/series/DCOILBRENTEU">daily</a>, <a href="https://fred.stlouisfed.org/series/ACOILBRENTEU">annual</a>). Changes compare consecutive published observations. The public snapshot refreshes daily. Publication dates vary by source.</p>
    </article><div class="panel table-panel"><div class="section-title"><h2>Series directory</h2></div><p class="caption">Coverage counts economies reporting in each series’ latest year. Dates refer to the source release or retrieval.</p>
    <div class="scroll"><table><thead><tr><th>Indicator</th><th class="left">Provider</th><th>Years</th><th>Coverage</th><th>Release / retrieval</th></tr></thead><tbody>${listed}</tbody></table></div></div>
    <p class="muted" style="margin-top:14px">Snapshot ${esc(data.version)}</p>`;
}

function render() {
  tab = Object.hasOwn(tabs, location.hash.slice(1)) ? location.hash.slice(1) : 'overview';
  for (const [id, title] of Object.entries(tabs)) {
    q(id).hidden = id !== tab;
    const link = document.querySelector('nav a[href="#' + id + '"]');
    if (id === tab) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  q('country-tools').hidden = !['rankings', 'overview'].includes(tab);
  q('ticker').hidden = tab === 'markets';
  q('heading').textContent = tabs[tab];
  document.title = 'Defence Macro · ' + tabs[tab];
  q('choose').innerHTML = countryName(selected) + icon('down');
  q('compare').innerHTML = compare ? countryName(compare) + icon('down') : icon('plus') + ' Compare';
  q('clear').hidden = !compare;
  const options = array(metrics[key].years[0], metrics[key].years.at(-1))
    .reverse()
    .map((y) => '<option>' + y + '</option>')
    .join('');
  for (const prefix of ['', 'rank-']) {
    q(prefix + 'metric').value = key;
    q(prefix + 'year').innerHTML = options;
    q(prefix + 'year').value = year;
  }
  if (tab === 'overview') {
    const rows = ranking(countries, key, year);
    renderMap(rows);
    profile(rows);
    indicators();
  } else if (tab === 'rankings') rankings();
  else if (tab === 'markets') {
    brent();
    fxTable();
  } else sources();
  storeState();
}
function overview() {
  if (tab !== 'overview') location.hash = 'overview';
  else render();
  window.scrollTo({ top: 0, behavior: 'instant' });
}
function selectCountry(id) {
  if (id === compare) compare = selected;
  selected = id;
  render();
}
function pickerOptions() {
  const ids = Object.keys(countries).filter(
    (id) => (!comparing || id !== selected) && match(id, q('query').value),
  );
  q('options').innerHTML =
    ids.map((id) => `<button data-pick="${id}">${countryName(id)}<small>${id}</small></button>`).join('') ||
    '<p class="caption">No matching countries.</p>';
  q('options').scrollTop = 0;
}
function picker(vs) {
  comparing = vs;
  q('picker-title').textContent = vs ? 'Compare with ' + countries[selected].name : 'Select country';
  q('query').value = '';
  pickerOptions();
  q('picker').showModal();
  q('query').focus();
}
function bind() {
  for (const el of document.querySelectorAll('[data-icon]')) el.innerHTML = icon(el.dataset.icon);
  q('metric').innerHTML = q('rank-metric').innerHTML = metricOptions();
  for (const prefix of ['', 'rank-']) {
    q(prefix + 'metric').onchange = (e) => setMetric(e.target.value);
    q(prefix + 'year').onchange = (e) => setMetric(key, +e.target.value);
  }
  q('prev').onclick = () => setMetric(key, year - 1);
  q('next').onclick = () => setMetric(key, year + 1);
  q('latest').onclick = () => setMetric(key, metrics[key].years.at(-1));
  q('timeline').oninput = (e) => setMetric(key, +e.target.value);
  q('choose').onclick = () => picker(false);
  q('compare').onclick = () => picker(true);
  q('clear').onclick = () => {
    compare = null;
    render();
  };
  q('scope').onchange = indicators;
  q('close-picker').onclick = () => q('picker').close();
  q('close-detail').onclick = () => q('detail').close();
  q('query').oninput = pickerOptions;
  q('query').onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      q('options').querySelector('button')?.click();
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      q('options').querySelector('button')?.focus();
    }
  };
  q('options').onkeydown = (e) => {
    if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      (e.key === 'ArrowDown'
        ? e.target.nextElementSibling
        : e.target.previousElementSibling || q('query')
      )?.focus();
    }
  };
  const regions = [...new Set(Object.values(countries).map((c) => c.region))].sort();
  for (const r of regions) q('region').add(new Option(r, r));
  q('rank-search').oninput = q('region').onchange = rankings;
  q('base').onchange = q('fx-search').oninput = fxTable;
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.jump) {
      setMetric(key, +d.jump);
      return;
    }
    if (d.pick) {
      q('picker').close();
      if (comparing) {
        compare = d.pick;
        overview();
      } else selectCountry(d.pick);
    } else if (d.country) {
      selectCountry(d.country);
      overview();
    } else if (d.versus) {
      compare = d.versus;
      overview();
    } else if (d.metric) {
      q('detail').close();
      setMetric(d.metric);
      overview();
    } else if (d.group) {
      group = d.group;
      indicators();
      q('groups').querySelector('[aria-pressed=true]').focus({ preventScroll: true });
    } else if (d.detail) {
      details(d.detail);
    } else if (d.sort) {
      ascending = sort === d.sort ? !ascending : ['rank', 'name'].includes(d.sort);
      sort = d.sort;
      rankings();
      q('rank-table')
        .querySelector('[data-sort="' + sort + '"]')
        .focus({ preventScroll: true });
    }
  });
  window.onhashchange = () => {
    render();
    window.scrollTo(0, 0);
  };
}
async function load(url) {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error('Could not load ' + url);
  return response.json();
}
async function start() {
  const [payload, world] = await Promise.all([load('snapshot.json'), load('world.json')]);
  data = payload;
  ({ countries, markets, metrics } = data);
  selected = Object.hasOwn(countries, params.get('country')) ? params.get('country') : 'GBR';
  compare =
    Object.hasOwn(countries, params.get('compare')) && params.get('compare') !== selected
      ? params.get('compare')
      : null;
  key = Object.hasOwn(metrics, params.get('metric')) ? params.get('metric') : 'burden';
  year = Number(params.get('year'));
  if (!Number.isInteger(year) || year < metrics[key].years[0] || year > metrics[key].years.at(-1))
    year = metrics[key].years.at(-1);
  const stale = Object.entries(data.sources)
    .filter(([, s]) => s.stale)
    .map(([k]) => metrics[k]?.name || { brentd: 'Brent', brenta: 'Annual Brent', rates: 'FX' }[k] || k);
  const age = (d) => (Date.now() - Date.parse(d)) / 86400000;
  if (age(data.asof) > 2) stale.push('dashboard snapshot');
  if (age(markets.BRENT.at(-1)[0]) > 9) stale.push('Brent');
  if (age(markets.GBP.at(-1)[0]) > 5) stale.push('sterling');
  q('updated').textContent = 'Updated ' + days(data.asof);
  if (stale.length) {
    q('warning').textContent =
      'Showing retained data for ' +
      [...new Set(stale)].join(', ') +
      '. Check observation dates before comparing.';
    q('warning').hidden = false;
    q('updated').className = 'old';
  }
  bind();
  ticker();
  q('app').hidden = false;
  q('overview').hidden = false;
  initialiseMap(world);
  render();
  q('status').hidden = true;
}
start().catch((err) => {
  console.error(err);
  q('status').hidden = false;
  q('status').textContent = 'The dashboard could not load this snapshot. Reload the page to try again.';
});
