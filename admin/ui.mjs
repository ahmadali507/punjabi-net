/** Shared HTML pieces for the dashboard. Everything is rendered on the server; admin.js only draws charts. */
import { TZ } from './config.mjs';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const num = (n) => (n == null ? '–' : new Intl.NumberFormat('en').format(Math.round(n)));
export const day = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const zone = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, timeZoneName: 'short' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value ?? TZ;
export const ZONE_LABEL = zone === 'GMT+5' ? 'PKT' : zone;
export const time = (iso) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
export const dateTime = (iso) => `${new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: TZ })}, ${time(iso)}`;
/** A posting time the way it is said: "Fri 25 Dec, 8:25 pm" (always Pakistan time). */
export const turnDay = (ms) => new Date(ms).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Karachi' }).replace(',', '');
export const turnTime = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Karachi' }).toLowerCase();
export const turnAt = (ms) => `${turnDay(ms)}, ${turnTime(ms)}`;
export const sum = (a) => a.reduce((x, y) => x + (y ?? 0), 0);

const ICON = {
  today: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  social: '<circle cx="8" cy="9" r="3.2"/><path d="M2.5 19.5c.6-3.2 2.7-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="17" cy="8" r="2.5"/><path d="M16 13.6c2.8-.3 4.9 1.5 5.5 4.4"/>',
  changes: '<path d="M4 7h10"/><path d="m11 3.5 3.5 3.5L11 10.5"/><path d="M20 17H10"/><path d="m13 13.5-3.5 3.5 3.5 3.5"/>',
  post: '<path d="M4 12 20 4l-4.5 16-3.5-6.5z"/><path d="m12 13.5 3.5-5"/>',
  autopilot: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
};
const TABS = [
  ['today', '/', 'Today'], ['search', '/search', 'Search'], ['social', '/social', 'Social'], ['post', '/post', 'Post'],
  ['changes', '/changes', 'Site changes'], ['autopilot', '/autopilot', 'Autopilot'],
];

/** Short messages after an action (?done=…), so every button press is answered. */
const DONE = {
  scheduled: 'Approved. It is in the queue.', unscheduled: 'Taken out of the queue.', caption: 'Caption saved.',
  notapproved: 'Not approved: tick “I have watched the video” and choose at least one place to post.',
  rendering: 'Rendering has started.', publishing: 'Posting now.', posted: 'Marked as posted.', busy: 'Still working on the last request. Try again in a minute.',
  chosen: 'Picked. The reel maker starts within two minutes.', cancelled: 'Cancelled. It is back in the list.',
  dropped: 'Set aside.', restored: 'Back in the list.',
  pause: 'Pausing the autopilot. Takes up to two minutes.', resume: 'Switching the autopilot on. Takes up to two minutes.',
  run: 'Run requested. It starts within two minutes.', undo: 'Undo requested. The site is rebuilt in a few minutes.',
};
export function toast(params) {
  const key = params?.get('done');
  if (!Object.hasOwn(DONE, key ?? '')) return '';
  const pick = key === 'dropped' && /^\d+$/.test(params.get('pick') ?? '') ? params.get('pick') : '';
  return `<div class="toast${['notapproved', 'busy'].includes(key) ? ' warn' : ''}" role="status"><span>${esc(DONE[key])}</span>${pick
    ? `<form method="post" action="/post/pick"><input type="hidden" name="id" value="${pick}"><input type="hidden" name="action" value="restore"><button type="submit">Undo</button></form>` : ''}</div>`;
}

export function layout({ title, active, body, asset, autopilot = 'not started', synced, waiting = 0, flash = '' }) {
  const tabs = TABS.map(([id, href, label]) => `<a href="${href}"${id === active ? ' aria-current="page"' : ''}>
      <svg viewBox="0 0 24 24" aria-hidden="true">${ICON[id]}</svg><span>${label === 'Site changes' ? '<i>Site </i>changes' : label}</span>${id === 'post' && waiting ? `<b class="badge">${waiting}<span class="sr"> waiting for your approval</span></b>` : ''}</a>`).join('');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<title>${waiting ? `(${waiting}) ` : ''}${esc(title)} · punjabii.net admin</title>
<link rel="icon" href="/static/favicon.svg">
<link rel="stylesheet" href="/static/admin.css?v=${asset}">
<script src="/static/admin.js?v=${asset}" defer></script>
</head>
<body>
<a class="skip" href="#main">Skip to the page</a>
<header class="top">
  <a class="brand" href="/"><img src="/static/favicon.svg" alt="" width="22" height="22">punjabii.net <span>admin</span></a>
  <nav class="tabs" aria-label="Sections">${tabs}</nav>
  <div class="top-right">
    <a class="pill ${autopilot === 'on' ? 'ok' : 'off'}" href="/autopilot">autopilot: ${esc(autopilot)}</a>
    <form method="post" action="/logout"><button class="link" type="submit">Sign out</button></form>
  </div>
</header>
<main id="main" tabindex="-1">
${body}
<p class="foot">${synced ? `Numbers last pulled ${esc(dateTime(synced))} ${ZONE_LABEL}.` : 'No numbers pulled yet.'} Days run midnight to midnight UTC.</p>
</main>
${flash}
</body>
</html>`;
}

export const head = (h1, sub = '') => `<div class="head"><h1>${esc(h1)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</div>`;

/** The second row of navigation inside a tab: [[key, label]]. `extra` keeps other query settings (the date range). */
export const subnav = (base, param, views, current, extra = '') => `<nav class="subnav" aria-label="Views"><div>${views.map(([k, label]) =>
  `<a href="${base}?${param}=${k}${extra}"${k === current ? ' aria-current="page"' : ''}>${esc(label)}</a>`).join('')}</div></nav>`;

export function panel(title, body, { note = '', cls = '', link = null } = {}) {
  return `<section class="panel ${cls}"><div class="panel-head"><h2>${esc(title)}</h2>${note ? `<span class="note">${esc(note)}</span>` : ''}</div>${body}${link ? `<p class="more"><a class="btn" href="${link[0]}">${esc(link[1])}</a></p>` : ''}</section>`;
}

const deltaMark = (delta) => (delta == null ? '' : `<span class="delta ${delta >= 0 ? 'up' : 'down'}">${delta >= 0 ? '▲' : '▼'} ${esc(num(Math.abs(delta)))}%</span> `);

/** A headline number. With `off`, the tile says what is missing instead of showing a made-up value. */
export function tile({ label, value, sub = '', off = '', delta = null, spark = null, href = '' }) {
  if (off) return `<div class="tile is-off"><div class="label">${esc(label)}</div><div class="value">–</div><div class="sub">${esc(off)}</div></div>`;
  const tag = href ? 'a' : 'div';
  return `<${tag} class="tile"${href ? ` href="${href}"` : ''}><div class="label">${esc(label)}</div><div class="value">${esc(value)}</div><div class="sub">${deltaMark(delta)}${esc(sub)}</div>${spark ? sparkline(spark) : ''}</${tag}>`;
}

/**
 * Headline numbers that share one chart: pressing a number shows its days below. Replaces a wall of
 * separate charts. metrics: [{ label, value, sub, delta, title, lede?, chart }], chart as in chart().
 */
let explorers = 0;
export function explorer(metrics) {
  const id = `x${(explorers = (explorers + 1) % 1000)}`;
  return `<section class="panel explore" data-tabs><div class="metrics" role="tablist" aria-label="Choose what the chart shows">${metrics.map((m, i) =>
    `<button type="button" role="tab" id="${id}t${i}" aria-controls="${id}p${i}" aria-selected="${i === 0}"${i ? ' tabindex="-1"' : ''}><span class="label">${esc(m.label)}</span><span class="value">${esc(m.value)}</span><span class="sub">${deltaMark(m.delta)}${esc(m.sub ?? '')}</span></button>`).join('')}</div>${
    metrics.map((m, i) => `<div class="xview" role="tabpanel" id="${id}p${i}" aria-labelledby="${id}t${i}"${i ? ' hidden' : ''}><div class="panel-head"><h2>${esc(m.title)}</h2>${m.chart.days.length ? `<span class="note">${day(m.chart.days[0])} – ${day(m.chart.days.at(-1))}</span>` : ''}</div>${m.lede ? `<p class="lede">${esc(m.lede)}</p>` : ''}${m.chart.days.length ? chart(m.chart) : '<p class="quiet">No numbers yet.</p>'}</div>`).join('')}</section>`;
}

/** What the numbers say, in sentences: [[tone, html]]. The first few show; the rest open on request. */
export function insights(lines, show = 4) {
  const li = ([cls, html]) => `<li class="${cls}">${html}</li>`;
  const rest = lines.slice(show);
  return `<div class="insights"><ul class="plain">${lines.slice(0, show).map(li).join('')}</ul>${rest.length ? `<details><summary>${rest.length} more</summary><ul class="plain">${rest.map(li).join('')}</ul></details>` : ''}</div>`;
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
export function chart({ days, series, unit = '', invert = false, digits = 0 }) {
  const data = { days: days.map(day), series: series.map((s, i) => ({ name: s.name, slot: i + 1, values: s.values })), unit, invert, digits };
  const cell = (v) => (v == null ? '–' : digits ? `${v.toFixed(digits)}${unit}` : `${num(v)}${unit}`);
  const legend = series.length > 1
    ? `<ul class="legend">${series.map((s, i) => `<li><i class="sw s${i + 1}"></i>${esc(s.name)}</li>`).join('')}</ul>` : '';
  const rows = days.map((d, i) => `<tr><th scope="row">${day(d)}</th>${series.map((s) => `<td>${cell(s.values[i])}</td>`).join('')}</tr>`).reverse().join('');
  return `<figure class="chart" data-chart="${esc(JSON.stringify(data))}">${legend}<div class="plot" role="img" aria-label="Line chart: ${esc(series.map((s) => s.name).join(', '))}, ${day(days[0])} to ${day(days.at(-1))}"></div>
<details><summary>Show as a table</summary><div class="scroll"><table><thead><tr><th scope="col">Day</th>${series.map((s) => `<th scope="col">${esc(s.name)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div></details></figure>`;
}

/** Horizontal bars for a short ranked list: [[name, value]]. One hue; the value sits at the bar's end. */
export function bars(rows) {
  const max = Math.max(...rows.map((r) => r[1]), 1);
  return `<ul class="bars">${rows.map(([name, v]) => `<li><span class="name">${esc(name)}</span><span class="track"><i style="width:${Math.max(1, (v / max) * 100).toFixed(1)}%"></i></span><span class="val">${num(v)}</span></li>`).join('')}</ul>`;
}

export const callout = (title, html, kind = '') => `<div class="callout ${kind}"><h3>${esc(title)}</h3>${html}</div>`;

/**
 * One bar split into parts that add up to a whole (for example: pages in Google's index, left out,
 * not checked yet). parts: [{ name, value, cls, mark }]. Legend and numbers always sit beside it.
 */
export function stack(parts, { total = null } = {}) {
  const t = total ?? sum(parts.map((p) => p.value));
  const shown = parts.filter((p) => p.value > 0);
  const pc = (v) => (t ? (v / t) * 100 : 0);
  const pctText = (v) => { const x = pc(v); return x > 0 && x < 1 ? '<1%' : `${Math.round(x)}%`; };
  return `<div class="stack" role="img" aria-label="${esc(shown.map((p) => `${p.name}: ${num(p.value)}`).join(', '))}">${
    shown.map((p) => `<i class="${p.cls}" style="flex-grow:${p.value}" title="${esc(p.name)}: ${num(p.value)}"></i>`).join('')}</div>
<ul class="stack-legend">${parts.map((p) => `<li><i class="sw-box ${p.cls}"></i><span class="lbl">${p.mark ? `<b>${p.mark}</b> ` : ''}${esc(p.name)}</span><span class="v">${num(p.value)} · ${pctText(p.value)}</span></li>`).join('')}</ul>`;
}

/**
 * A ranked table with an inline bar in the main number column, so the size of each row reads at a
 * glance and the exact numbers stay in the table. cols: [{ label, get, fmt?, bar? }].
 */
export function rankTable(rows, cols, { empty = 'No data yet.', limit = 10 } = {}) {
  if (!rows?.length) return `<p class="quiet empty">${esc(empty)}</p>`;
  const list = rows.slice(0, 100);
  const barCol = cols.find((c) => c.bar);
  const max = barCol ? Math.max(...list.map((r) => barCol.get(r) ?? 0), 1) : 1;
  const cellOf = (c, r) => {
    const v = c.get(r);
    const text = c.html ? c.html(r) : esc(c.fmt ? c.fmt(v, r) : typeof v === 'number' ? num(v) : v ?? '–');
    if (!c.bar) return text;
    const w = v ? Math.max(1, (v / max) * 100) : 0;
    return `<span class="cellbar"><span class="track">${w ? `<i style="width:${w.toFixed(1)}%"></i>` : ''}</span><span>${text}</span></span>`;
  };
  const extra = list.length - limit;
  return `<div class="scroll"><table class="rank${cols.length > 4 ? ' many' : ''}"><thead><tr>${cols.map((c) => `<th scope="col"${c.bar ? ' class="barcol"' : ''}>${esc(c.label)}</th>`).join('')}</tr></thead><tbody>${
    list.map((r, n) => `<tr${n >= limit ? ' class="extra" hidden' : ''}>${cols.map((c, i) => (i === 0 ? `<th scope="row" class="wrap" dir="auto">${cellOf(c, r)}</th>` : `<td data-label="${esc(c.label)}"${c.bar ? ' class="barcol"' : ''}>${cellOf(c, r)}</td>`)).join('')}</tr>`).join('')
  }</tbody></table></div>${extra > 0 ? `<p class="more"><button type="button" class="btn" data-more>Show ${extra} more</button>${rows.length > 100 ? `<span class="foot">the top 100 of ${num(rows.length)}</span>` : ''}</p>` : ''}`;
}

/** A change in percent as a small arrow and number; null when there is nothing fair to compare. */
export const change = (now, before, { min = 5, invert = false } = {}) => {
  if (before == null || before < min) return '<span class="quiet">–</span>';
  const p = Math.round(((now - before) / before) * 100);
  const good = invert ? p <= 0 : p >= 0;
  return `<span class="delta ${good ? 'up' : 'down'}">${p >= 0 ? '▲' : '▼'} ${Math.abs(p)}%</span>`;
};
