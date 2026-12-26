const paths = {
  layers: 'M12 3 2 8l10 5 10-5-10-5ZM2 12l10 5 10-5M2 16l10 5 10-5',
  left: 'm15 6-6 6 6 6',
  right: 'm9 6 6 6-6 6',
  down: 'm6 9 6 6 6-6',
  plus: 'M12 5v14M5 12h14',
  x: 'm6 6 12 12M18 6 6 18',
  out: 'M5 19 19 5M6 5h13v13',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  search: 'M17 17l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20Z',
  expand: 'M4 10V4h6M14 4h6v6M20 14v6h-6M4 14v6h6',
  collapse: 'M10 4v6H4M14 4v6h6M14 20v-6h6M10 20v-6H4',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6m0-10v.3',
  swap: 'M4 8h16l-4-4m4 12H4l4 4',
  up: 'm5 12 7-7 7 7m-7-7v15',
};
export const icon = (name) =>
  '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="' + paths[name] + '"/></svg>';
export const escapeHtml = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
export const q = (id) => document.getElementById(id);
export const colours = ['#007e77', '#bf5914'];
let uid = 0;
export function spark(values, w = 92, h = 30, colour = null) {
  const nums = values.filter(Number.isFinite);
  if (!nums.length) return '—';
  const min = Math.min(...nums),
    diff = Math.max(...nums) - min;
  const ink = colour || (nums.at(-1) >= nums[0] ? '#07987c' : '#d05963');
  let path = '',
    dots = '',
    prev = false;
  values.forEach((n, i) => {
    if (Number.isFinite(n)) {
      const x = 1 + (i * (w - 2)) / Math.max(1, values.length - 1),
        y = diff ? h - 3 - ((n - min) * (h - 6)) / diff : h / 2;
      path += (prev ? 'L' : 'M') + x + ' ' + y;
      if (!prev && !Number.isFinite(values[i + 1]))
        dots += '<circle cx="' + x + '" cy="' + y + '" r="2" fill="' + ink + '"/>';
    }
    prev = Number.isFinite(n);
  });
  const id = 's' + ++uid;
  const fill =
    nums.length === values.length
      ? '<defs><linearGradient id="' +
        id +
        '" x1="0" x2="0" y1="0" y2="1"><stop stop-color="' +
        ink +
        '" stop-opacity=".17"/><stop offset="1" stop-color="' +
        ink +
        '" stop-opacity=".01"/></linearGradient></defs><path d="' +
        path +
        'L' +
        (w - 1) +
        ' ' +
        h +
        'H1Z" fill="url(#' +
        id +
        ')"/>'
      : '';
  return (
    '<svg aria-hidden="true" class="spark" viewBox="0 0 ' +
    w +
    ' ' +
    h +
    '">' +
    fill +
    '<path d="' +
    path +
    '" fill="none" stroke="' +
    ink +
    '" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"/>' +
    dots +
    '</svg>'
  );
}

// Numeric x slots retain missing periods. Qualifiers interrupt lines at breaks and lower bounds.
export function plot(el, labels, series, fmt, selected = -1) {
  const all = series.flatMap((s) => s.points.map((p) => p?.value)).filter(Number.isFinite);
  if (!all.length) {
    el.textContent = 'No observations for this selection.';
    return;
  }
  const low = Math.min(...all),
    high = Math.max(...all);
  const buffer = (high - low || Math.abs(high) * 0.1 || 1) * 0.15;
  const min = low - buffer,
    max = high + buffer;
  const W = 425,
    H = 166,
    L = 65,
    R = 12,
    T = 10,
    B = 28;
  const x = (i) => L + ((W - L - R) * i) / Math.max(1, labels.length - 1),
    y = (n) => T + ((H - B - T) * (max - n)) / (max - min);
  const id = 'g' + ++uid;
  let svg =
    '<svg viewBox="0 0 ' +
    W +
    ' ' +
    H +
    '" role="img" aria-label="' +
    escapeHtml(
      series.map((s) => s.name).join(' and ') + ' trend from ' + labels[0] + ' to ' + labels.at(-1),
    ) +
    '">';
  for (let i = 0; i < 4; i++) {
    const v = min + ((max - min) * i) / 3;
    svg +=
      '<path d="M' +
      L +
      ' ' +
      y(v) +
      'H' +
      (W - R) +
      '" stroke="#dce5eb" stroke-dasharray="3 3"/><text x="' +
      (L - 9) +
      '" y="' +
      (y(v) + 4) +
      '" text-anchor="end">' +
      fmt(v, true) +
      '</text>';
  }
  const ticks = new Set(
    Array.from({ length: Math.min(5, labels.length) }, (_, i) =>
      Math.round((i * (labels.length - 1)) / Math.min(4, labels.length - 1 || 1)),
    ),
  );
  for (const i of ticks)
    svg +=
      '<text x="' +
      x(i) +
      '" y="161" text-anchor="' +
      (i === labels.length - 1 ? 'end' : 'middle') +
      '">' +
      escapeHtml(labels[i]) +
      '</text>';
  if (selected >= 0)
    svg +=
      '<path d="M' + x(selected) + ' ' + T + 'V' + (H - B) + '" stroke="#8da7b2" stroke-dasharray="3 3"/>';
  for (const [j, s] of series.entries()) {
    const colour = s.colour || colours[j];
    svg +=
      '<defs><linearGradient id="' +
      id +
      j +
      '" x1="0" y1="0" x2="0" y2="1"><stop stop-color="' +
      colour +
      '" stop-opacity=".17"/><stop offset="1" stop-color="' +
      colour +
      '" stop-opacity=".015"/></linearGradient></defs>';
    let section = [],
      dots = '';
    function finish() {
      if (!section.length) return;
      const line = 'M' + section.map((p) => p.join(' ')).join('L');
      if (series.length === 1)
        svg += '<path d="' + line + 'V' + (H - B) + 'H' + section[0][0] + 'Z" fill="url(#' + id + j + ')"/>';
      svg +=
        '<path d="' +
        line +
        '" fill="none" stroke="' +
        colour +
        '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>';
      section = [];
    }
    s.points.forEach((p, i) => {
      if (!p || p.detail?.bound || p.detail?.flag?.includes('Series break')) finish();
      if (!p) return;
      if (!p.detail?.bound) section.push([x(i), y(p.value)]);
      const active = i === selected;
      dots +=
        '<circle cx="' +
        x(i) +
        '" cy="' +
        y(p.value) +
        '" r="' +
        (active ? 4.5 : 2.5) +
        '" stroke="' +
        (active ? 'white' : colour) +
        '" stroke-width="1.5" fill="' +
        (p.detail?.bound ? 'white' : colour) +
        '"/>';
    });
    finish();
    svg += dots;
  }
  el.innerHTML =
    svg +
    '<line class="guide" y1="5" y2="138" stroke="#789bad" visibility="hidden"/></svg><div class="trend-tip" hidden></div>';
  const guide = el.querySelector('.guide'),
    tip = el.querySelector('.trend-tip'),
    chart = el.querySelector('svg');
  chart.onpointermove = (e) => {
    const a = chart.getScreenCTM().inverse(),
      pos = new DOMPoint(e.clientX, e.clientY).matrixTransform(a);
    const i = Math.max(
      0,
      Math.min(labels.length - 1, Math.round(((pos.x - L) / (W - L - R)) * (labels.length - 1))),
    );
    guide.setAttribute('x1', x(i));
    guide.setAttribute('x2', x(i));
    guide.setAttribute('visibility', 'visible');
    tip.innerHTML =
      '<b>' +
      escapeHtml(labels[i]) +
      '</b>' +
      series
        .map((s) => {
          const p = s.points[i];
          return (
            '<br>' +
            escapeHtml(s.name) +
            ' · ' +
            (p
              ? (p.detail?.bound ? '≥ ' : '') +
                fmt(p.value, false) +
                (p.detail?.flag ? ' · ' + escapeHtml(p.detail.flag) : '')
              : 'No data')
          );
        })
        .join('');
    tip.hidden = false;
    tip.style.left =
      Math.max(
        0,
        Math.min(e.clientX - el.getBoundingClientRect().left + 8, el.clientWidth - tip.offsetWidth),
      ) + 'px';
  };
  chart.onpointerleave = () => {
    tip.hidden = true;
    guide.setAttribute('visibility', 'hidden');
  };
}
