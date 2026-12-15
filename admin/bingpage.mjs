/** The Bing part of the Search tab: everything the Bing Webmaster API gives, in plain words. */
import { db, fact, series, connection } from './db.mjs';
import { esc, num, day, sum, panel, tile, chart, rankTable, callout, status } from './ui.mjs';
import { sectionHead } from './searchpage.mjs';

const pos = (p) => (p ? `#${p.toFixed(1)}` : '–');
const rate = (c, i) => (i ? `${((c / i) * 100).toFixed(1)}%` : '–');
const path = (u) => { try { return decodeURIComponent(new URL(u).pathname); } catch { return u; } };
const daysOf = (source, n) => db.prepare('select distinct day from metric where source = ? order by day desc limit ?').all(source, n).map((r) => r.day).reverse();
const FEED = { Success: 'ok', Pending: 'warn', Processing: 'warn' };

export function bingSection() {
  const c = connection('bing');
  const head = sectionHead('Bing', 'Bing\'s results also feed DuckDuckGo, Yahoo, Ecosia and Copilot, so this covers more than Bing itself. Last 28 days Bing has.');
  if (c?.status !== 'ok') {
    return head + callout('Bing is not linked yet', `<p>${esc(c?.detail ?? 'No Bing Webmaster API key on the server yet.')}</p>`, 'warn');
  }
  const days = daysOf('bing', 28), cdays = daysOf('bingcrawl', 90);
  const feeds = fact('bing.feeds') ?? [];
  const feedPanel = panel('Sitemaps in Bing', feeds.length
    ? `<ul class="cons">${feeds.map((f) => `<li>${status(FEED[f.status] ?? 'error')}<span class="name">${esc(path(f.url))}</span><small>${esc(f.status)}${f.crawled ? ` · read ${esc(day(f.crawled))}` : ' · not read yet'} · ${num(f.urls)} ${/index/.test(f.url) ? "sitemaps inside" : "pages"}</small></li>`).join('')}</ul>`
    : '<p class="quiet">No sitemap submitted in Bing.</p>');

  if (!days.length && !cdays.length) {
    return [head, callout('Bing is linked, numbers are on their way',
      '<p>The site is verified in Bing and the sitemap is submitted. Bing fills in clicks, searches and crawl numbers about 48 hours after a site is added; they show up here on their own after that.</p>'), feedPanel].join('\n');
  }

  const imp = series('bing', 'impressions', days), clk = series('bing', 'clicks', days);
  const inIndex = series('bingcrawl', 'in_index', cdays), crawled = series('bingcrawl', 'crawled', cdays);
  const errors = series('bingcrawl', 'errors', cdays);
  const lastIdx = inIndex.filter((v) => v != null).at(-1) ?? null;
  const sitemapTotal = fact('sitemap')?.total ?? 0;
  const totImp = sum(imp), totClk = sum(clk);

  const queries = fact('bing.queries') ?? [], pages = fact('bing.pages') ?? [], issues = fact('bing.issues') ?? [];
  const lines = [
    ['', `In the last ${days.length} days Bing showed the site <b>${num(totImp)} times</b> and people clicked through <b>${num(totClk)} times</b>.`],
    lastIdx != null ? [sitemapTotal && lastIdx / sitemapTotal < 0.3 ? 'bad' : 'good', `Bing holds <b>${num(lastIdx)} pages</b> in its index${sitemapTotal ? ` of the ${num(sitemapTotal)} in the sitemap` : ''}.`] : null,
    queries[0] ? ['', `The search that showed the site most on Bing was <b>“${esc(queries[0].key)}”</b>.`] : null,
    issues.length ? ['warn', `Bing found problems on <b>${num(issues.length)} page${issues.length === 1 ? "" : "s"}</b> while reading the site; they are listed below.`] : null,
  ].filter(Boolean);

  const tiles = [
    tile({ label: 'Times shown on Bing', value: num(totImp), sub: `last ${days.length} days`, spark: imp }),
    tile({ label: 'Clicks from Bing', value: num(totClk), sub: `click rate ${rate(totClk, totImp)}`, spark: clk }),
    tile({ label: "Pages in Bing's index", value: lastIdx == null ? '–' : num(lastIdx), sub: sitemapTotal ? `of ${num(sitemapTotal)} in the sitemap` : '', spark: inIndex }),
    tile({ label: 'Pages Bing read', value: num(sum(crawled.slice(-7))), sub: `last 7 days · ${num(sum(errors.slice(-7)))} errors` }),
  ].join('');

  const qCols = [
    { label: 'Search', get: (q) => q.key },
    { label: 'Times shown', get: (q) => q.impressions, bar: true },
    { label: 'Clicks', get: (q) => q.clicks },
    { label: 'Position', get: (q) => pos(q.position) },
  ];
  const pCols = [{ label: 'Page', get: (p) => path(p.key) }, ...qCols.slice(1)];
  const iCols = [
    { label: 'Page', get: (x) => path(x.url) },
    { label: 'Answer', get: (x) => String(x.code ?? '–') },
    { label: 'Problem', get: (x) => String(x.issues ?? '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/,\s*/g, ', ').toLowerCase() },
  ];

  return [
    head,
    `<ul class="plain">${lines.map(([cls, html]) => `<li class="${cls}">${html}</li>`).join('')}</ul>`,
    `<div class="tiles">${tiles}</div>`,
    days.length ? `<div class="grid two-even">${panel('Times shown on Bing, per day', chart({ days, series: [{ name: 'Times shown', values: imp }] }))}${panel('Clicks from Bing, per day', chart({ days, series: [{ name: 'Clicks', values: clk }] }))}</div>` : '',
    cdays.length ? `<div class="grid two-even">${panel("Pages in Bing's index", chart({ days: cdays, series: [{ name: 'Pages in the index', values: inIndex }] }))}${panel('Pages Bing read, per day', chart({ days: cdays, series: [{ name: 'Pages read', values: crawled }] }))}</div>` : '',
    `<div class="grid two-even">${panel('Top searches on Bing', rankTable(queries, qCols, { empty: 'No searches yet.', limit: 20 }))}${panel('Top pages on Bing', rankTable(pages, pCols, { empty: 'No pages yet.', limit: 20 }))}</div>`,
    panel('Problems Bing found while reading', rankTable(issues, iCols, { empty: 'None. Bing read every page it tried without trouble.', limit: 25 })),
    feedPanel,
  ].join('\n');
}
