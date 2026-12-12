/** Shared HTML pieces for the dashboard. Everything is rendered on the server; admin.js only draws charts. */
import { TZ } from './config.mjs';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const num = (n) => (n == null ? '–' : new Intl.NumberFormat('en').format(Math.round(n)));
export const day = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const zone = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, timeZoneName: 'short' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value ?? TZ;
export const ZONE_LABEL = zone === 'GMT+5' ? 'PKT' : zone;
export const time = (iso) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
export const dateTime = (iso) => `${new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: TZ })}, ${time(iso)}`;
export const sum = (a) => a.reduce((x, y) => x + (y ?? 0), 0);

const ICON = {
  today: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  social: '<circle cx="8" cy="9" r="3.2"/><path d="M2.5 19.5c.6-3.2 2.7-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="17" cy="8" r="2.5"/><path d="M16 13.6c2.8-.3 4.9 1.5 5.5 4.4"/>',
  changes: '<path d="M4 7h10"/><path d="m11 3.5 3.5 3.5L11 10.5"/><path d="M20 17H10"/><path d="m13 13.5-3.5 3.5 3.5 3.5"/>',
  autopilot: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
};
const TABS = [
  ['today', '/', 'Today'], ['search', '/search', 'Search'], ['social', '/social', 'Social'],
  ['changes', '/changes', 'Site changes'], ['autopilot', '/autopilot', 'Autopilot'],
];

export function layout({ title, active, body, asset, autopilot = 'not started', synced }) {
  const tabs = TABS.map(([id, href, label]) => `<a href="${href}"${id === active ? ' aria-current="page"' : ''}>
      <svg viewBox="0 0 24 24" aria-hidden="true">${ICON[id]}</svg><span>${label === 'Site changes' ? '<i>Site </i>changes' : label}</span></a>`).join('');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${esc(title)} · punjabii.net admin</title>
<link rel="icon" href="/static/favicon.svg">
<link rel="stylesheet" href="/static/admin.css?v=${asset}">
<script src="/static/admin.js?v=${asset}" defer></script>
</head>
<body>
<header class="top">
  <a class="brand" href="/"><img src="/static/favicon.svg" alt="" width="22" height="22">punjabii.net <span>admin</span></a>
  <nav class="tabs" aria-label="Sections">${tabs}</nav>
  <div class="top-right">
    <span class="pill ${autopilot === 'on' ? 'ok' : 'off'}">autopilot: ${esc(autopilot)}</span>
    <form method="post" action="/logout"><button class="link" type="submit">Sign out</button></form>
  </div>
</header>
<main>
${body}
<p class="foot">${synced ? `Numbers last pulled ${esc(dateTime(synced))} ${ZONE_LABEL}.` : 'No numbers pulled yet.'} Days run midnight to midnight UTC.</p>
</main>
</body>
</html>`;
}

export const head = (h1, sub = '') => `<div class="head"><h1>${esc(h1)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</div>`;

export function panel(title, body, { note = '', cls = '' } = {}) {
  return `<section class="panel ${cls}"><div class="panel-head"><h2>${esc(title)}</h2>${note ? `<span class="note">${esc(note)}</span>` : ''}</div>${body}</section>`;
}

/** A headline number. With `off`, the tile says what is missing instead of showing a made-up value. */
export function tile({ label, value, sub = '', off = '', delta = null, spark = null }) {
  if (off) return `<div class="tile is-off"><div class="label">${esc(label)}</div><div class="value">–</div><div class="sub">${esc(off)}</div></div>`;
  const d = delta == null ? '' : `<span class="delta ${delta >= 0 ? 'up' : 'down'}">${delta >= 0 ? '▲' : '▼'} ${esc(num(Math.abs(delta)))}%</span> `;
  return `<div class="tile"><div class="label">${esc(label)}</div><div class="value">${esc(value)}</div><div class="sub">${d}${esc(sub)}</div>${spark ? sparkline(spark) : ''}</div>`;
}

function sparkline(values) {
  const v = values.map((x) => x ?? 0), max = Math.max(...v, 1), n = v.length - 1 || 1;
  const pts = v.map((y, i) => `${((i / n) * 100).toFixed(1)},${(28 - (y / max) * 26).toFixed(1)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}"/></svg>`;
}

const MARK = { ok: '✓', warn: '!', error: '✕', off: '○' };
const WORD = { ok: 'working', warn: 'needs you', error: 'failing', off: 'not linked' };
export const status = (s) => `<span class="st st-${s}" title="${WORD[s] ?? s}"><b aria-hidden="true">${MARK[s] ?? '?'}</b><span class="sr">${WORD[s] ?? s}</span></span>`;

/**
 * A line chart. The data rides in a data attribute and admin.js draws it at the real width, with a
 * crosshair tooltip. The table underneath is the same data for anyone who wants the exact numbers.
 */
export function chart({ days, series, unit = '' }) {
  const data = { days: days.map(day), series: series.map((s, i) => ({ name: s.name, slot: i + 1, values: s.values })), unit };
  const legend = series.length > 1
    ? `<ul class="legend">${series.map((s, i) => `<li><i class="sw s${i + 1}"></i>${esc(s.name)}</li>`).join('')}</ul>` : '';
  const rows = days.map((d, i) => `<tr><th scope="row">${day(d)}</th>${series.map((s) => `<td>${num(s.values[i])}</td>`).join('')}</tr>`).reverse().join('');
  return `<figure class="chart" data-chart="${esc(JSON.stringify(data))}">${legend}<div class="plot" role="img" aria-label="Line chart: ${esc(series.map((s) => s.name).join(', '))}, ${day(days[0])} to ${day(days.at(-1))}"></div>
<details><summary>Show as a table</summary><div class="scroll"><table><thead><tr><th scope="col">Day</th>${series.map((s) => `<th scope="col">${esc(s.name)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div></details></figure>`;
}

/** Horizontal bars for a short ranked list: [[name, value]]. One hue; the value sits at the bar's end. */
export function bars(rows) {
  const max = Math.max(...rows.map((r) => r[1]), 1);
  return `<ul class="bars">${rows.map(([name, v]) => `<li><span class="name">${esc(name)}</span><span class="track"><i style="width:${Math.max(1, (v / max) * 100).toFixed(1)}%"></i></span><span class="val">${num(v)}</span></li>`).join('')}</ul>`;
}

export const callout = (title, html, kind = '') => `<div class="callout ${kind}"><h3>${esc(title)}</h3>${html}</div>`;
