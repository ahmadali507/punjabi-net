/**
 * The Google part of the Search tab: everything Search Console gives, in plain words first and
 * charts and tables after. All of it is worked out from the local database (see gscsync.mjs), so
 * any date range can be shown and compared with the one before it.
 */
import { db, series, fact } from './db.mjs';
import { esc, num, day, dateTime, ZONE_LABEL, sum, panel, tile, chart, stack, rankTable, change, status } from './ui.mjs';
import { sectionOf } from './gscsync.mjs';

export const RANGES = [['7', '7 days'], ['28', '28 days'], ['90', '3 months'], ['all', 'All time']];
const SECTION = { home: 'Home page', poems: 'Poems', poets: 'Poets', works: 'Books and collections', dictionary: 'Dictionary', proverbs: 'Proverbs', forms: 'Poetry forms', about: 'About', search: 'Search', other: 'Other' };
const COUNTRY = {
  pak: 'Pakistan', ind: 'India', gbr: 'United Kingdom', usa: 'United States', can: 'Canada', are: 'UAE', sau: 'Saudi Arabia', aus: 'Australia',
  deu: 'Germany', afg: 'Afghanistan', qat: 'Qatar', omn: 'Oman', kwt: 'Kuwait', bhr: 'Bahrain', ita: 'Italy', esp: 'Spain', fra: 'France',
  nor: 'Norway', swe: 'Sweden', dnk: 'Denmark', nld: 'Netherlands', bel: 'Belgium', grc: 'Greece', irl: 'Ireland', nzl: 'New Zealand',
  zaf: 'South Africa', mys: 'Malaysia', sgp: 'Singapore', chn: 'China', jpn: 'Japan', kor: 'South Korea', tur: 'Turkey', irn: 'Iran',
  bgd: 'Bangladesh', npl: 'Nepal', lka: 'Sri Lanka', arg: 'Argentina', arm: 'Armenia', bra: 'Brazil', mex: 'Mexico', rus: 'Russia',
  ukr: 'Ukraine', pol: 'Poland', aut: 'Austria', che: 'Switzerland', prt: 'Portugal', fin: 'Finland', hkg: 'Hong Kong', idn: 'Indonesia',
  phl: 'Philippines', tha: 'Thailand', vnm: 'Vietnam', egy: 'Egypt', ken: 'Kenya', nga: 'Nigeria', zzz: 'Unknown',
};
const DEVICE = { MOBILE: 'Phone', DESKTOP: 'Computer', TABLET: 'Tablet' };
const TYPE = { web: 'Normal results', image: 'Google Images', video: 'Video results', news: 'News tab', discover: 'Discover feed', googleNews: 'Google News' };

const iso = (t) => new Date(t).toISOString().slice(0, 10);
const span = (end, n) => Array.from({ length: n }, (_, i) => iso(Date.parse(end) - (n - 1 - i) * 864e5));
const pctOf = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const rate = (c, i) => (i ? `${((c / i) * 100).toFixed(1)}%` : '–');
const pos = (p) => (p ? `#${p.toFixed(1)}` : '–');
const path = (u) => { try { const x = new URL(u); return decodeURIComponent(x.pathname) + (x.host.startsWith('www.') ? '  (www)' : ''); } catch { return u; } };
const apex = (u) => u.replace('://www.', '://');

/** The days of the chosen range (ending on Google's latest day) and the same number of days before. */
function period(r) {
  const known = db.prepare("select min(day) a, max(day) b from metric where source = 'gsc' and key = 'impressions'").get();
  if (!known?.b) return null;
  const all = Math.round((Date.parse(known.b) - Date.parse(known.a)) / 864e5) + 1;
  const n = r === 'all' ? all : Math.min(Number(r), all);
  const days = span(known.b, n);
  const prev = r === 'all' ? [] : span(iso(Date.parse(days[0]) - 864e5), n).filter((d) => d >= known.a);
  return { days, prev, first: known.a, last: known.b, label: RANGES.find(([k]) => k === r)?.[1] ?? '' };
}

function totals(days) {
  if (!days.length) return { clicks: 0, impressions: 0, position: null };
  const c = series('gsc', 'clicks', days), i = series('gsc', 'impressions', days), p = series('gsc', 'position', days);
  const imp = sum(i);
  return { clicks: sum(c), impressions: imp, position: imp ? sum(days.map((_, k) => (p[k] ?? 0) * (i[k] ?? 0))) / imp : null, c, i, p };
}

function agg(dim, days) {
  if (!days.length) return [];
  return db.prepare(`select key, sum(clicks) clicks, sum(impressions) impressions, sum(possum) / nullif(sum(impressions), 0) position
    from gsc_row where dim = ? and day between ? and ? group by key order by impressions desc, clicks desc`).all(dim, days[0], days.at(-1));
}
const byKey = (rows) => new Map(rows.map((r) => [r.key, r]));

export const sectionHead = (title, sub) => `<div class="sectionhead"><h2>${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}</div>`;

/** Index status in plain words, grouped so the bar has few parts. */
function indexKind(coverage) {
  if (!coverage) return 'unknown';
  if (/indexed/i.test(coverage) && !/not indexed/i.test(coverage)) return 'in';
  if (/^Crawled/i.test(coverage)) return 'crawled';
  if (/^Discovered|unknown to Google/i.test(coverage)) return 'waiting';
  return 'other';
}
const KIND = {
  in: { name: 'In Google', cls: 'k-good', mark: '✓', say: 'Google has the page and can show it in results.' },
  crawled: { name: 'Read, but left out', cls: 'k-warn', mark: '!', say: 'Google read the page and chose not to show it for now. Usual for a new site; pages come in as the site earns links and visits.' },
  waiting: { name: 'Not read yet', cls: 'k-s1', mark: '…', say: 'Google knows the address (from the sitemap or a link) but has not read the page yet.' },
  other: { name: 'Other (duplicate, redirect, error)', cls: 'k-bad', mark: '✕', say: 'Google treats the page as a copy of another, or could not load it.' },
  unknown: { name: 'Not checked yet', cls: 'k-none', mark: '', say: 'The dashboard asks Google about about 1,200 pages a day, so the whole site is covered in about two weeks, then kept fresh.' },
};

export function gscPage(r = '28') {
  const P = period(r);
  if (!P) return '<p class="quiet">No Search Console numbers yet.</p>';
  const { days, prev } = P;
  const now = totals(days), before = totals(prev);
  const fair = prev.length === days.length && before.impressions >= 20;
  const sitemapTotal = fact('sitemap')?.total ?? 0;

  const queries = agg('query', days), queriesPrev = byKey(agg('query', prev));
  const pagesRaw = agg('page', days), pagesPrev = byKey(agg('page', prev));
  const countries = agg('country', days), devices = agg('device', days);
  const idx = new Map(db.prepare('select url, coverage, last_crawl from gsc_index').all().map((x) => [x.url, x]));
  const checked = idx.size;
  const kinds = { in: 0, crawled: 0, waiting: 0, other: 0 };
  for (const x of idx.values()) kinds[indexKind(x.coverage)]++;

  /* ---- plain words ---- */
  const lines = [];
  const cmp = (a, b) => (fair && b ? `, ${a >= b ? 'up' : 'down'} ${Math.abs(Math.round(((a - b) / b) * 100))}% on the ${P.label} before` : '');
  lines.push([fair && now.impressions < before.impressions * 0.6 ? 'bad' : fair && now.impressions > before.impressions * 1.2 ? 'good' : '',
    `In the last ${P.label.toLowerCase()} Google showed the site in search results <b>${num(now.impressions)} times</b>${cmp(now.impressions, before.impressions)}, and people clicked through <b>${num(now.clicks)} times</b>${cmp(now.clicks, before.clicks)}.`]);
  const peak = now.i ? now.i.reduce((b, v, k) => ((v ?? 0) > (now.i[b] ?? 0) ? k : b), 0) : 0;
  if (now.impressions) {
    const lastWeek = sum((now.i ?? []).slice(-7));
    lines.push([lastWeek < (now.i[peak] ?? 0) / 3 ? 'warn' : '', `The busiest day was <b>${day(days[peak])}</b> (${num(now.i[peak])} times shown). The last 7 days had ${num(lastWeek)} in all.`]);
  }
  if (queries[0]) lines.push(['', `The search that showed the site most was <b>“${esc(queries[0].key)}”</b> (${num(queries[0].impressions)} times, usually around position ${Math.round(queries[0].position)}).`]);
  const topPage = [...pagesRaw].sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions)[0];
  if (topPage) lines.push(['', `The page people found most was <b>${esc(path(topPage.key))}</b> (${num(topPage.clicks)} clicks, ${num(topPage.impressions)} times shown).`]);
  const cTot = sum(countries.map((c) => c.impressions));
  if (countries.length) {
    const phone = devices.find((d) => d.key === 'MOBILE');
    lines.push(['', `Most searchers are in <b>${esc(COUNTRY[countries[0].key] ?? countries[0].key.toUpperCase())}</b> (${pctOf(countries[0].impressions, cTot)}%)${countries[1] ? ` and ${esc(COUNTRY[countries[1].key] ?? countries[1].key.toUpperCase())} (${pctOf(countries[1].impressions, cTot)}%)` : ''}${phone ? `; ${pctOf(phone.impressions, sum(devices.map((d) => d.impressions)))}% search on a phone` : ''}.`]);
  }
  if (checked) {
    lines.push([kinds.in / checked < 0.3 ? 'bad' : 'good', `Google's index: of the ${num(checked)} pages checked so far (of ${num(sitemapTotal)}), <b>${num(kinds.in)} are in Google</b> and ${num(kinds.crawled)} were read but left out. Only pages in Google can appear in results, so this is the number to grow.`]);
  }
  const wwwImp = sum(pagesRaw.filter((p) => p.key.includes('://www.')).map((p) => p.impressions)), allImp = sum(pagesRaw.map((p) => p.impressions));
  if (allImp && wwwImp / allImp > 0.1) lines.push(['warn', `${pctOf(wwwImp, allImp)}% of the times shown were for <b>www.punjabii.net</b> addresses, a second copy of the site. Sending www to the main address would put all of Google's attention on one copy.`]);
  const qImp = sum(queries.map((q) => q.impressions));
  if (now.impressions && qImp < now.impressions) lines.push(['', `Google hides searches that only a few people make. Here that is ${pctOf(now.impressions - qImp, now.impressions)}% of the times shown, so the search lists below are the part Google reveals.`]);

  /* ---- tiles ---- */
  const tiles = [
    tile({ label: `Times shown · ${P.label}`, value: num(now.impressions), delta: fair ? Math.round(((now.impressions - before.impressions) / before.impressions) * 100) : null, sub: fair ? 'vs the period before' : 'in Google results', spark: now.i }),
    tile({ label: `Clicks · ${P.label}`, value: num(now.clicks), delta: fair && before.clicks >= 5 ? Math.round(((now.clicks - before.clicks) / before.clicks) * 100) : null, sub: 'people who came to the site', spark: now.c }),
    tile({ label: 'Click rate', value: rate(now.clicks, now.impressions), sub: 'of people who saw the site, how many clicked' }),
    tile({ label: 'Average position', value: pos(now.position), sub: '1 is the top result · 1–10 is page one' }),
  ].join('');

  /* ---- daily charts ---- */
  const ctr = days.map((_, k) => (now.i[k] ? (now.c[k] / now.i[k]) * 100 : null));
  const posDaily = days.map((_, k) => (now.i[k] ? now.p[k] : null));
  const charts = `<div class="grid two-even">${
    panel('Times shown in Google, per day', chart({ days, series: [{ name: 'Times shown', values: now.i }] }), { note: `${day(days[0])} – ${day(days.at(-1))}` })
  }${panel('Clicks to the site, per day', chart({ days, series: [{ name: 'Clicks', values: now.c }] }))}${
    panel('Average position, per day', `<p class="lede">Higher on the chart is better: #1 is the top result.</p>${chart({ days, series: [{ name: 'Position', values: posDaily }], invert: true, digits: 1 })}`)
  }${panel('Click rate, per day', chart({ days, series: [{ name: 'Click rate', values: ctr }], unit: '%', digits: 1 }))}</div>`;

  /* ---- week by week ---- */
  const weeks = new Map();
  const allDays = span(P.last, Math.round((Date.parse(P.last) - Date.parse(P.first)) / 864e5) + 1);
  const t = totals(allDays);
  allDays.forEach((d, k) => {
    const dt = new Date(`${d}T00:00:00Z`), monday = iso(dt.getTime() - ((dt.getUTCDay() + 6) % 7) * 864e5);
    const w = weeks.get(monday) ?? { key: monday, clicks: 0, impressions: 0, possum: 0, days: 0 };
    w.clicks += t.c[k] ?? 0; w.impressions += t.i[k] ?? 0; w.possum += (t.p[k] ?? 0) * (t.i[k] ?? 0); w.days++;
    weeks.set(monday, w);
  });
  const wk = [...weeks.values()].reverse();
  wk.forEach((w, k) => { w.prev = wk[k + 1]?.impressions ?? null; });
  const weekTable = rankTable(wk, [
    { label: 'Week of', get: (w) => `${day(w.key)}${w.days < 7 ? ' (so far)' : ''}` },
    { label: 'Times shown', get: (w) => w.impressions, bar: true },
    { label: 'Clicks', get: (w) => w.clicks },
    { label: 'Click rate', get: (w) => rate(w.clicks, w.impressions) },
    { label: 'Position', get: (w) => (w.impressions ? pos(w.possum / w.impressions) : '–') },
    { label: 'vs week before', get: () => '', html: (w) => change(w.impressions, w.prev, { min: 10 }) },
  ], { limit: 70 });

  /* ---- Google's index ---- */
  const parts = ['in', 'crawled', 'waiting', 'other'].map((k) => ({ ...KIND[k], value: kinds[k] }));
  const secRows = db.prepare(`select u.section, count(*) pages, count(i.url) checked,
      sum(case when i.coverage like '%indexed%' and i.coverage not like '%not indexed%' then 1 else 0 end) in_google,
      sum(case when i.coverage like 'Crawled%' then 1 else 0 end) leftout
    from site_url u left join gsc_index i on i.url = u.url group by u.section order by pages desc`).all();
  const secTable = rankTable(secRows, [
    { label: 'Part of the site', get: (s) => SECTION[s.section] ?? s.section },
    { label: 'Pages', get: (s) => s.pages },
    { label: 'Checked', get: (s) => s.checked },
    { label: 'In Google', get: (s) => s.in_google, bar: true },
    { label: 'Left out', get: (s) => s.leftout },
    { label: 'Share in Google', get: (s) => (s.checked ? `${pctOf(s.in_google, s.checked)}%` : '–') },
  ]);
  const idxDays = db.prepare("select distinct day from metric where source = 'gscidx' order by day").all().map((x) => x.day);
  const idxSeries = (key) => series('gscidx', key, idxDays);
  const inSeries = idxDays.map((d) => sum(db.prepare("select value from metric where source = 'gscidx' and day = ? and key like '%indexed%' and key not like '%not indexed%'").all(d).map((x) => x.value)));
  const recent = db.prepare('select url, last_crawl from gsc_index where last_crawl is not null order by last_crawl desc limit 10').all();
  const indexPanel = panel("Pages in Google's index", `<p class="lede">Of the ${num(checked)} pages checked so far. The other ${num(Math.max(0, sitemapTotal - checked))} are still to be checked.</p>${stack(parts)}
    <div class="explain">${['in', 'crawled', 'waiting', 'other', 'unknown'].map((k) => `<p><b>${KIND[k].name}:</b> ${esc(KIND[k].say)}</p>`).join('')}</div>`, { note: `${num(checked)} of ${num(sitemapTotal)} pages checked` });
  const indexMore = `<div class="grid two-even">${panel('By part of the site', secTable)}${
    idxDays.length >= 2 ? panel('Pages in Google over time', chart({ days: idxDays, series: [{ name: 'In Google', values: inSeries }, { name: 'Checked', values: idxSeries('_checked') }] }))
      : panel('Pages Google read most recently', recent.length ? `<ul class="cons">${recent.map((x) => `<li>${status(indexKind(idx.get(x.url)?.coverage) === 'in' ? 'ok' : 'warn')}<span class="name">${esc(path(x.url))}</span><small>read ${esc(dateTime(x.last_crawl))} ${ZONE_LABEL} · ${esc(KIND[indexKind(idx.get(x.url)?.coverage)].name)}</small></li>`).join('')}</ul>` : '<p class="quiet">Not checked yet.</p>')
  }</div>`;

  /* ---- audience ---- */
  const countryTable = rankTable(countries, [
    { label: 'Country', get: (c) => COUNTRY[c.key] ?? c.key.toUpperCase() },
    { label: 'Times shown', get: (c) => c.impressions, bar: true },
    { label: 'Clicks', get: (c) => c.clicks },
    { label: 'Share', get: (c) => `${pctOf(c.impressions, cTot)}%` },
  ], { limit: 12 });
  const devStack = stack(['MOBILE', 'DESKTOP', 'TABLET'].map((k, i) => ({ name: DEVICE[k], value: devices.find((d) => d.key === k)?.impressions ?? 0, cls: `k-s${i + 1}` })));
  const langs = { en: 0, pa: 0 };
  for (const p of pagesRaw) langs[sectionOf(p.key).lang] += p.impressions;
  const langStack = stack([{ name: 'English-interface pages', value: langs.en, cls: 'k-s1' }, { name: 'Punjabi-interface pages (/pa/)', value: langs.pa, cls: 'k-s2' }]);
  const script = { sh: 0, gu: 0, la: 0 };
  for (const q of queries) script[/[؀-ۿ]/.test(q.key) ? 'sh' : /[਀-੿]/.test(q.key) ? 'gu' : 'la'] += q.impressions;
  const scriptStack = stack([{ name: 'Shahmukhi (شاہمکھی)', value: script.sh, cls: 'k-s1' }, { name: 'English or Roman letters', value: script.la, cls: 'k-s2' }, { name: 'Gurmukhi', value: script.gu, cls: 'k-s3' }]);
  const types = Object.keys(TYPE).map((k) => {
    const src = k === 'web' ? 'gsc' : `gsc-${k}`;
    return { key: k, impressions: sum(series(src, 'impressions', days)), clicks: sum(series(src, 'clicks', days)) };
  });
  const typeTable = rankTable(types, [
    { label: 'Where in Google', get: (x) => TYPE[x.key] },
    { label: 'Times shown', get: (x) => x.impressions, bar: true },
    { label: 'Clicks', get: (x) => x.clicks },
  ]);
  const appear = (fact('gsc.appearance') ?? {})[r === '7' ? 7 : r === '28' ? 28 : 90] ?? [];

  /* ---- what people search for ---- */
  const qCols = [
    { label: 'Search', get: (q) => q.key },
    { label: 'Times shown', get: (q) => q.impressions, bar: true },
    { label: 'Clicks', get: (q) => q.clicks },
    { label: 'Position', get: (q) => pos(q.position) },
    { label: 'vs before', get: () => '', html: (q) => (prev.length ? change(q.impressions, queriesPrev.get(q.key)?.impressions ?? 0, { min: 3 }) : '–') },
  ];
  const firstSeen = new Map(db.prepare("select key, min(day) d from gsc_row where dim = 'query' and impressions > 0 group by key").all().map((x) => [x.key, x.d]));
  const fresh = queries.filter((q) => (firstSeen.get(q.key) ?? '') >= days[Math.max(0, days.length - 7)]);
  const chances = queries.filter((q) => q.position >= 4 && q.position <= 20 && q.impressions >= 3).sort((a, b) => b.impressions - a.impressions);

  /* ---- pages ---- */
  const pCols = [
    { label: 'Page', get: (p) => path(p.key), html: (p) => `<a href="${esc(p.key)}" target="_blank" rel="noopener">${esc(path(p.key))}</a>` },
    { label: 'Times shown', get: (p) => p.impressions, bar: true },
    { label: 'Clicks', get: (p) => p.clicks },
    { label: 'Position', get: (p) => pos(p.position) },
    { label: 'In Google now?', get: () => '', html: (p) => { const x = idx.get(apex(p.key)); if (!x) return '<span class="quiet">not checked</span>'; const k = indexKind(x.coverage); return `${status(k === 'in' ? 'ok' : k === 'other' ? 'error' : 'warn')} ${esc(KIND[k].name.toLowerCase())}`; } },
  ];
  const noClick = pagesRaw.filter((p) => p.clicks === 0 && p.impressions >= 5);
  const sections = new Map();
  for (const p of pagesRaw) {
    const s = sectionOf(p.key).section;
    const x = sections.get(s) ?? { key: s, impressions: 0, clicks: 0, possum: 0, pages: new Set() };
    x.impressions += p.impressions; x.clicks += p.clicks; x.possum += (p.position ?? 0) * p.impressions; x.pages.add(apex(p.key));
    sections.set(s, x);
  }
  const sitemapBySection = new Map(db.prepare('select section, count(*) n from site_url group by section').all().map((x) => [x.section, x.n]));
  const sectionTable = rankTable([...sections.values()].sort((a, b) => b.impressions - a.impressions), [
    { label: 'Part of the site', get: (s) => SECTION[s.key] ?? s.key },
    { label: 'Times shown', get: (s) => s.impressions, bar: true },
    { label: 'Clicks', get: (s) => s.clicks },
    { label: 'Pages seen in Google', get: (s) => `${num(s.pages.size)} of ${num(sitemapBySection.get(s.key) ?? 0)}` },
    { label: 'Position', get: (s) => (s.impressions ? pos(s.possum / s.impressions) : '–') },
  ]);

  const maps = fact('gsc.sitemaps') ?? [];
  const rangeNav = `<nav class="range" aria-label="Date range"><span>Show</span>${RANGES.map(([k, label]) => `<a href="/search?range=${k}"${k === r ? ' aria-current="true"' : ''}>${label}</a>`).join('')}</nav>`;

  return [
    rangeNav,
    `<ul class="plain">${lines.map(([cls, html]) => `<li class="${cls}">${html}</li>`).join('')}</ul>`,
    `<div class="tiles">${tiles}</div>`,
    charts,
    panel('Week by week', weekTable, { note: `since ${day(P.first)}` }),
    sectionHead("Google's index", 'A page has to be in Google\'s index before it can show up in any search.'),
    indexPanel,
    indexMore,
    sectionHead('Who searches', `From where, on what, and in which script. ${P.label}.`),
    `<div class="grid two-even">${panel('Countries', countryTable)}${panel('Devices', devStack)}${panel('Which language of the site', langStack)}${panel('Script people search in', `${scriptStack}<p class="foot">Only from the searches Google reveals.</p>`)}</div>`,
    `<div class="grid two-even">${panel('Where in Google they saw the site', typeTable)}${panel('Special result types', appear.length ? rankTable(appear, [{ label: 'Type', get: (a) => a.key.replace(/_/g, ' ').toLowerCase() }, { label: 'Times shown', get: (a) => a.impressions, bar: true }, { label: 'Clicks', get: (a) => a.clicks }]) : '<p class="quiet">None yet: no rich results, videos or translated results so far.</p>')}</div>`,
    sectionHead('What they search for', `${P.label}. Searches Google hides for privacy are not listed.`),
    panel('Top searches', rankTable(queries, qCols, { limit: 25 })),
    `<div class="grid two-even">${panel('New searches this week', rankTable(fresh, qCols.slice(0, 4), { empty: 'No new searches in the last 7 days.', limit: 15 }))}${panel('Close to page one', `<p class="lede">Searches where the site already sits between position 4 and 20. A small push moves these up, so the autopilot reads this list.</p>${rankTable(chances, qCols.slice(0, 4), { empty: 'None in this range.', limit: 15 })}`)}</div>`,
    sectionHead('Which pages they find', P.label),
    panel('Parts of the site', sectionTable),
    panel('Top pages', rankTable(pagesRaw, pCols, { limit: 25 })),
    panel('Shown but never clicked', `<p class="lede">Pages Google showed at least 5 times that nobody clicked. A clearer title or description in the result usually helps.</p>${rankTable(noClick, pCols.slice(0, 4), { empty: 'None in this range.', limit: 15 })}`),
    panel('Sitemaps in Search Console', maps.length ? `<ul class="cons">${maps.map((m) => `<li>${status(m.errors ? 'error' : 'ok')}<span class="name">${esc(m.path.replace(/^https?:\/\/[^/]+/, ''))}</span><small>${m.read ? `read ${esc(dateTime(m.read))} ${ZONE_LABEL}` : 'not read yet'} · ${num(m.submitted)} pages${m.errors ? ` · ${m.errors} errors` : ''}</small></li>`).join('')}</ul>` : '<p class="quiet">No sitemap submitted in Search Console yet.</p>'),
    `<p class="foot">Search Console property ${esc(fact('gsc.range')?.property ?? '')}. Google has numbers from ${day(P.first)}; they arrive 2–3 days late, so the last days can still grow.</p>`,
  ].join('\n');
}
