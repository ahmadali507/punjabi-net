/**
 * Pulls as much as Search Console's API gives and keeps it in the dashboard database, so every view
 * (any date range, any comparison) is worked out locally:
 *  - daily rows by search, page, country and device (gsc_row);
 *  - daily totals for web, image, video, news and Discover results (metric source 'gsc-<type>');
 *  - search appearance totals (Google will not split those by day);
 *  - Google's index status for every page in the sitemap, a few hundred pages per run (gsc_index).
 */
import { db, setMetric, setFact, fact, now } from './db.mjs';
import * as gsc from './gsc.mjs';

db.exec(`
create table if not exists gsc_row (day text, dim text, key text, clicks real, impressions real, possum real, primary key (day, dim, key)) without rowid;
create index if not exists gsc_row_dim on gsc_row (dim, day);
create table if not exists site_url (url text primary key, section text, lang text, seen_at text) without rowid;
create table if not exists gsc_index (
  url text primary key, verdict text, coverage text, last_crawl text, crawled_as text,
  google_canonical text, user_canonical text, robots text, fetch text, mobile text, rich text, inspected_at text) without rowid;
`);

const iso = (d) => d.toISOString().slice(0, 10);
const daysAgo = (n) => iso(new Date(Date.now() - n * 864e5));

/** Which part of the site a URL belongs to, and which interface language. */
export function sectionOf(url) {
  let path;
  try { path = new URL(url).pathname; } catch { path = url; }
  const lang = path === '/pa' || path.startsWith('/pa/') ? 'pa' : 'en';
  const rest = lang === 'pa' ? path.slice(3) : path;
  const first = rest.split('/').filter(Boolean)[0] ?? '';
  const section = first === '' ? 'home' : ['poems', 'poets', 'works', 'dictionary', 'proverbs', 'forms', 'search', 'about'].includes(first) ? first : 'other';
  return { section, lang };
}

/** Daily rows for the four dimensions. The first run reaches back 16 months; later runs redo the last 10 days. */
export async function syncRows(site) {
  const from = fact('gsc.backfilled') ? daysAgo(10) : daysAgo(480);
  const to = daysAgo(0);
  const put = db.prepare('insert into gsc_row values (?,?,?,?,?,?) on conflict do update set clicks = excluded.clicks, impressions = excluded.impressions, possum = excluded.possum');
  let n = 0;
  for (const dim of ['query', 'page', 'country', 'device']) {
    const rows = await gsc.queryAll(site, { startDate: from, endDate: to, dimensions: ['date', dim] });
    db.exec('begin');
    try {
      db.prepare('delete from gsc_row where dim = ? and day >= ?').run(dim, from);
      for (const r of rows) put.run(r.keys[0], dim, r.keys[1], r.clicks, r.impressions, r.position * r.impressions);
      db.exec('commit');
    } catch (e) { db.exec('rollback'); throw e; }
    n += rows.length;
  }
  setFact('gsc.backfilled', now());
  return n;
}

/** Image, video, news and Discover results are separate in Google's numbers; web is the main one. */
export async function syncTypes(site) {
  const from = fact('gsc.typesBackfilled') ? daysAgo(10) : daysAgo(480);
  for (const type of ['image', 'video', 'news', 'discover', 'googleNews']) {
    let rows;
    try { rows = await gsc.query(site, { startDate: from, endDate: daysAgo(0), dimensions: ['date'], type, rowLimit: 1000 }); } catch { continue; }
    for (const r of rows) {
      setMetric(`gsc-${type}`, r.keys[0], 'clicks', r.clicks);
      setMetric(`gsc-${type}`, r.keys[0], 'impressions', r.impressions);
    }
  }
  setFact('gsc.typesBackfilled', now());
}

/** Rich results, translated results and the like. Google gives these only as totals for a range. */
export async function syncAppearance(site) {
  const out = {};
  for (const days of [7, 28, 90]) {
    const rows = await gsc.query(site, { startDate: daysAgo(days + 2), endDate: daysAgo(0), dimensions: ['searchAppearance'], rowLimit: 100 });
    out[days] = rows.map((r) => ({ key: r.keys[0], clicks: r.clicks, impressions: r.impressions }));
  }
  setFact('gsc.appearance', out);
}

/** Every URL in the live sitemap, so index checks can walk the whole site. */
export function saveSiteUrls(urls) {
  const put = db.prepare('insert into site_url values (?,?,?,?) on conflict do update set seen_at = excluded.seen_at');
  const t = now();
  db.exec('begin');
  for (const u of urls) { const { section, lang } = sectionOf(u); put.run(u, section, lang, t); }
  db.prepare('delete from site_url where seen_at < ?').run(new Date(Date.now() - 3 * 864e5).toISOString());
  db.exec('commit');
}

/**
 * Ask Google about up to `limit` pages: first pages never asked about (the ones people already see in
 * search, then the main pages, then the rest), then the ones asked about longest ago.
 */
export async function inspectBatch(site, limit = 300) {
  const urls = db.prepare(`
    select u.url from site_url u left join gsc_index i on i.url = u.url
    left join (select key, sum(impressions) imp from gsc_row where dim = 'page' group by key) g on g.key = u.url
    where i.url is null or i.inspected_at < ?
    order by (i.url is null) desc, coalesce(g.imp, 0) desc,
      case u.section when 'home' then 0 when 'poets' then 1 when 'works' then 2 when 'poems' then 3 else 4 end,
      i.inspected_at, u.url
    limit ?`).all(new Date(Date.now() - 6 * 864e5).toISOString(), limit).map((r) => r.url);
  const put = db.prepare(`insert into gsc_index values (?,?,?,?,?,?,?,?,?,?,?,?) on conflict do update set
    verdict = excluded.verdict, coverage = excluded.coverage, last_crawl = excluded.last_crawl, crawled_as = excluded.crawled_as,
    google_canonical = excluded.google_canonical, user_canonical = excluded.user_canonical, robots = excluded.robots,
    fetch = excluded.fetch, mobile = excluded.mobile, rich = excluded.rich, inspected_at = excluded.inspected_at`);
  let done = 0, stop = null;
  const worker = async () => {
    while (urls.length && !stop) {
      const url = urls.shift();
      try {
        const r = await gsc.inspect(site, url);
        const s = r.indexStatusResult ?? {};
        put.run(url, s.verdict ?? null, s.coverageState ?? null, s.lastCrawlTime ?? null, s.crawledAs ?? null,
          s.googleCanonical ?? null, s.userCanonical ?? null, s.robotsTxtState ?? null, s.pageFetchState ?? null,
          r.mobileUsabilityResult?.verdict ?? null, r.richResultsResult?.verdict ?? null, now());
        done++;
      } catch (e) {
        if (/quota|rate|429/i.test(e.message)) stop = e.message; // the daily allowance is used up: try next run
      }
    }
  };
  await Promise.all(Array.from({ length: 10 }, worker));
  // A daily snapshot of what is known, so the index can be followed over time.
  const today = iso(new Date());
  for (const r of db.prepare('select coverage, count(*) n from gsc_index group by coverage').all()) setMetric('gscidx', today, r.coverage ?? 'Unknown', r.n);
  setMetric('gscidx', today, '_checked', db.prepare('select count(*) n from gsc_index').get().n);
  return { done, stop };
}
