/**
 * Collector: pulls numbers into the dashboard's database. Run by the pn-admin-collect timer and by hand:
 *   node admin/collect.mjs
 * Each source is tried on its own; one failing never stops the others. Nothing here writes to the site.
 */
import { execFileSync } from 'node:child_process';
import { cf, gql, zoneIds } from './cf.mjs';
import * as gsc from './gsc.mjs';
import * as bing from './bing.mjs';
import * as ig from './ig.mjs';
import * as yt from './yt.mjs';
import { syncRows, syncTypes, syncAppearance, inspectBatch, saveSiteUrls } from './gscsync.mjs';
import { REPO, SITE } from './config.mjs';
import { db, now, setMetric, setFact, setConnection, addEvent, setToplist, lastDays } from './db.mjs';

const notes = [];
const fails = [];
async function step(name, fn) {
  try {
    const note = await fn();
    if (note) notes.push(note);
  } catch (e) {
    fails.push(`${name}: ${e.message}`);
  }
}

/** Search-engine crawlers, by the browser family Cloudflare reports. */
const CRAWLERS = [
  ['google', /google/i], ['bing', /bing/i], ['yandex', /yandex/i], ['apple', /applebot/i],
];
const OTHER_BOT = /bot|spider|crawl|slurp|curl|python|go-http|unknown|wget|scrap|headless/i;

/** Server-side traffic, as Cloudflare saw it. Mostly machines: this is not a visitor count. */
async function serverTraffic() {
  const { zone } = await zoneIds();
  const days = lastDays(40);
  const data = await gql(`{ viewer { zones(filter:{zoneTag:"${zone}"}) {
    httpRequests1dGroups(limit: 60, filter:{date_geq:"${days[0]}", date_leq:"${days.at(-1)}"}, orderBy:[date_ASC]) {
      dimensions { date } sum { requests pageViews browserMap { pageViews uaBrowserFamily } responseStatusMap { requests edgeResponseStatus } }
    } } } }`);
  const groups = data.viewer.zones[0]?.httpRequests1dGroups ?? [];
  for (const g of groups) {
    const day = g.dimensions.date;
    const crawl = { google: 0, bing: 0, yandex: 0, apple: 0, other: 0 };
    let browsers = 0;
    for (const b of g.sum.browserMap) {
      const hit = CRAWLERS.find(([, re]) => re.test(b.uaBrowserFamily));
      if (hit) crawl[hit[0]] += b.pageViews;
      else if (OTHER_BOT.test(b.uaBrowserFamily)) crawl.other += b.pageViews;
      else browsers += b.pageViews;
    }
    setMetric('server', day, 'requests', g.sum.requests);
    setMetric('server', day, 'pageviews', g.sum.pageViews);
    setMetric('server', day, 'browser_named', browsers);
    for (const k in crawl) setMetric('server', day, `crawl.${k}`, crawl[k]);
    const st = (lo, hi) => g.sum.responseStatusMap.filter((s) => s.edgeResponseStatus >= lo && s.edgeResponseStatus <= hi).reduce((a, s) => a + s.requests, 0);
    setMetric('server', day, 'status.404', st(404, 404));
    setMetric('server', day, 'status.5xx', st(500, 599));
  }
  setConnection('cloudflare', 'Cloudflare', 'ok', 'token works', 10);
  return `server traffic for ${groups.length} days`;
}

/**
 * Real visitors, from the Cloudflare Web Analytics beacon already on the site (browsers only, no bots).
 * Needs the token permission "Account Analytics: Read".
 */
async function visitors() {
  const { account } = await zoneIds();
  const days = lastDays(40);
  const base = `accountTag:"${account}"`;
  const range = (d) => `date_geq:"${d[0]}", date_leq:"${d.at(-1)}", requestHost:"${new URL(SITE).host}", bot:0`;
  let data;
  try {
    data = await gql(`{ viewer { accounts(filter:{${base}}) {
      days: rumPageloadEventsAdaptiveGroups(limit: 60, filter:{${range(days)}}, orderBy:[date_ASC]) { count sum { visits } dimensions { date } }
    } } }`);
  } catch (e) {
    const denied = /not authorized|authz|access/i.test(e.message);
    setConnection('visitors', 'Visitor stats', denied ? 'warn' : 'error',
      denied ? 'token needs "Account Analytics: Read"' : e.message.slice(0, 120), 20);
    if (denied) return 'visitor stats: permission missing';
    throw e;
  }
  for (const g of data.viewer.accounts[0]?.days ?? []) {
    setMetric('visitors', g.dimensions.date, 'pageviews', g.count);
    setMetric('visitors', g.dimensions.date, 'visits', g.sum.visits);
  }
  const week = lastDays(7);
  const tops = { page: 'requestPath', referrer: 'refererHost', country: 'countryName', device: 'deviceType' };
  for (const [kind, dim] of Object.entries(tops)) {
    try {
      const d = await gql(`{ viewer { accounts(filter:{${base}}) {
        rows: rumPageloadEventsAdaptiveGroups(limit: 15, filter:{${range(week)}}, orderBy:[count_DESC]) { count dimensions { ${dim} } }
      } } }`);
      setToplist('visitors', kind, (d.viewer.accounts[0]?.rows ?? []).map((r) => [r.dimensions[dim] || '(direct)', r.count]));
    } catch (e) {
      fails.push(`visitors by ${kind}: ${e.message}`);
    }
  }
  setConnection('visitors', 'Visitor stats', 'ok', 'Cloudflare Web Analytics', 20);
  return 'visitor stats';
}

/** Latest deployment of the live site. Needs the token permission "Cloudflare Pages: Read". */
async function pages() {
  const { account } = await zoneIds();
  let projects;
  try {
    projects = await cf(`/accounts/${account}/pages/projects`);
  } catch (e) {
    const denied = /authentic|authoriz|permission/i.test(e.message);
    setConnection('pages', 'Deploy status', denied ? 'warn' : 'error', denied ? 'token needs "Cloudflare Pages: Read"' : e.message.slice(0, 120), 30);
    if (denied) return 'deploy status: permission missing';
    throw e;
  }
  const p = projects.find((x) => (x.domains ?? []).includes(new URL(SITE).host)) ?? projects[0];
  const d = p?.latest_deployment;
  if (d) {
    setFact('deploy', {
      project: p.name, at: d.created_on, status: d.latest_stage?.status ?? null,
      commit: d.deployment_trigger?.metadata?.commit_hash?.slice(0, 7) ?? null,
      message: d.deployment_trigger?.metadata?.commit_message?.split('\n')[0] ?? null,
    });
  }
  setConnection('pages', 'Deploy status', 'ok', p ? `project ${p.name}` : 'no project found', 30);
  return 'deploy status';
}

/** What the live site publishes: page count from the sitemaps, and whether the home page answers. */
async function liveSite() {
  const t0 = Date.now();
  const home = await fetch(SITE, { signal: AbortSignal.timeout(20_000) });
  setFact('live', { status: home.status, ms: Date.now() - t0, at: now() });
  const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const index = await (await fetch(`${SITE}/sitemap-index.xml`, { signal: AbortSignal.timeout(20_000) })).text();
  const parts = {};
  let total = 0;
  const all = [];
  for (const url of locs(index)) {
    const list = locs(await (await fetch(url, { signal: AbortSignal.timeout(30_000) })).text());
    all.push(...list);
    const n = list.length;
    const name = /sitemap-([a-z]+)-/.exec(url)?.[1] ?? 'other';
    parts[name] = (parts[name] ?? 0) + n;
    total += n;
  }
  setFact('sitemap', { total, parts, at: now() });
  if (all.length) saveSiteUrls(all);
  setMetric('site', new Date().toISOString().slice(0, 10), 'pages', total);
  return `${total} pages in the sitemap`;
}

/** How far the code on this server is ahead of GitHub, which is what the live site is built from. */
async function backlog() {
  const git = (...a) => execFileSync('git', a, { cwd: REPO, encoding: 'utf8', timeout: 60_000 }).trim();
  try { git('fetch', '--quiet', 'origin'); } catch { /* offline: use the last known state */ }
  const count = Number(git('rev-list', '--count', 'origin/main..main'));
  const items = git('log', 'origin/main..main', '--format=%ad%x09%s', '--date=short', '-n', '60')
    .split('\n').filter(Boolean).map((l) => { const [date, subject] = l.split('\t'); return { date, subject }; });
  const live = git('log', 'origin/main', '-1', '--format=%ad%x09%h%x09%s', '--date=short').split('\t');
  setFact('backlog', { count, items, live: { date: live[0], commit: live[1], subject: live[2] } });
  setConnection('github', 'GitHub', 'ok', count ? `${count} changes not published` : 'in step with the server', 40);
  return count ? `${count} unpublished changes` : null;
}

/** Google Search Console: clicks, times shown, rank; top searches and pages; sitemap status. */
async function searchConsole() {
  if (!gsc.hasKey()) return null;
  let site;
  try {
    site = await gsc.property();
  } catch (e) {
    setConnection('gsc', 'Search Console', 'warn', e.message.slice(0, 160), 50);
    return 'Search Console: not visible to the service account yet';
  }
  const iso = (d) => d.toISOString().slice(0, 10);
  const end = iso(new Date(Date.now() - 864e5));
  const start = iso(new Date(Date.now() - 480 * 864e5));
  const daily = await gsc.query(site, { startDate: start, endDate: end, dimensions: ['date'], rowLimit: 1000 });
  for (const r of daily) {
    const d = r.keys[0];
    setMetric('gsc', d, 'clicks', r.clicks);
    setMetric('gsc', d, 'impressions', r.impressions);
    setMetric('gsc', d, 'position', r.position);
  }
  const last = daily.at(-1)?.keys[0] ?? end;
  const from28 = iso(new Date(Date.parse(last) - 27 * 864e5));
  const rows = (dim, limit) => gsc.query(site, { startDate: from28, endDate: last, dimensions: [dim], rowLimit: limit })
    .then((rs) => rs.map((r) => ({ key: r.keys[0], clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position }))
      .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions));
  const queries = await rows('query', 250);
  const pagesTop = await rows('page', 250);
  setFact('gsc.queries', queries.slice(0, 50));
  setFact('gsc.pages', pagesTop.slice(0, 50));
  // Searches where the site is shown a lot but sits just off the first page: the cheapest wins.
  setFact('gsc.chances', queries.filter((q) => q.position >= 7 && q.position <= 25 && q.impressions >= 20)
    .sort((a, b) => b.impressions - a.impressions).slice(0, 15));
  setFact('gsc.zeroClickPages', pagesTop.filter((p) => p.clicks === 0 && p.impressions >= 30).slice(0, 30));
  try {
    setFact('gsc.sitemaps', (await gsc.sitemaps(site)).map((s) => ({
      path: s.path, read: s.lastDownloaded ?? null, errors: Number(s.errors ?? 0), warnings: Number(s.warnings ?? 0),
      submitted: (s.contents ?? []).reduce((a, c) => a + Number(c.submitted ?? 0), 0),
    })));
  } catch (e) { fails.push(`sitemaps: ${e.message}`); }
  setFact('gsc.range', { from: from28, to: last, property: site });
  const extra = [];
  try { extra.push(`${await syncRows(site)} detail rows`); } catch (e) { fails.push(`Search Console detail: ${e.message}`); }
  try { await syncTypes(site); await syncAppearance(site); } catch (e) { fails.push(`Search Console types: ${e.message}`); }
  try {
    const r = await inspectBatch(site, Number(process.env.GSC_INSPECT ?? 300));
    extra.push(`${r.done} pages checked in Google's index${r.stop ? ' (daily allowance used up)' : ''}`);
  } catch (e) { fails.push(`index check: ${e.message}`); }
  setConnection('gsc', 'Search Console', 'ok', site, 50);
  return `Search Console (${daily.length} days${extra.length ? `, ${extra.join(', ')}` : ''})`;
}

/** Bing Webmaster Tools: clicks, times shown, searches, pages, crawl and index counts, sitemaps. */
async function bingStats() {
  if (!bing.hasKey()) return null;
  const sites = await bing.get('GetUserSites', {});
  const me = (sites ?? []).find((s) => s.Url === bing.SITE_URL);
  if (!me?.IsVerified) {
    setConnection('bing', 'Bing Webmaster', 'warn', 'site not verified in Bing yet', 51);
    return 'Bing: site not verified yet';
  }
  const traffic = (await bing.get('GetRankAndTrafficStats')) ?? [];
  for (const r of traffic) {
    const d = bing.bingDay(r.Date);
    if (!d) continue;
    setMetric('bing', d, 'clicks', r.Clicks ?? 0);
    setMetric('bing', d, 'impressions', r.Impressions ?? 0);
  }
  const crawl = (await bing.get('GetCrawlStats')) ?? [];
  const CRAWL = { CrawledPages: 'crawled', CrawlErrors: 'errors', InIndex: 'in_index', InLinks: 'in_links', BlockedByRobotsTxt: 'blocked', Code2xx: 'code2xx', Code301: 'code301', Code302: 'code302', Code4xx: 'code4xx', Code5xx: 'code5xx' };
  for (const r of crawl) {
    const d = bing.bingDay(r.Date);
    if (!d) continue;
    for (const [k, name] of Object.entries(CRAWL)) if (r[k] != null) setMetric('bingcrawl', d, name, r[k]);
  }
  // Searches and pages come as weekly rows; keep the last 4 weeks Bing has, summed per search or page.
  const roll = (rows) => {
    const latest = Math.max(0, ...rows.map((r) => Date.parse(bing.bingDay(r.Date) ?? 0) || 0));
    const m = new Map();
    for (const r of rows) {
      const t = Date.parse(bing.bingDay(r.Date) ?? 0) || 0;
      if (latest && t < latest - 27 * 864e5) continue;
      const x = m.get(r.Query) ?? { key: r.Query, clicks: 0, impressions: 0, possum: 0 };
      x.clicks += r.Clicks ?? 0; x.impressions += r.Impressions ?? 0; x.possum += (r.AvgImpressionPosition ?? 0) * (r.Impressions ?? 0);
      m.set(r.Query, x);
    }
    return [...m.values()].map((x) => ({ key: x.key, clicks: x.clicks, impressions: x.impressions, position: x.impressions ? x.possum / x.impressions : null }))
      .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions).slice(0, 100);
  };
  setFact('bing.queries', roll((await bing.get('GetQueryStats')) ?? []));
  setFact('bing.pages', roll((await bing.get('GetPageStats')) ?? []));
  setFact('bing.issues', ((await bing.get('GetCrawlIssues')) ?? []).slice(0, 200).map((r) => ({ url: r.Url, code: r.HttpCode, issues: r.Issues, links: r.InLinks })));
  setFact('bing.feeds', ((await bing.get('GetFeeds')) ?? []).map((f) => ({ url: f.Url, status: f.Status, urls: f.UrlCount, crawled: bing.bingDay(f.LastCrawled), submitted: bing.bingDay(f.Submitted) })));
  try {
    const l = await bing.get('GetLinkCounts', { page: 0 });
    setFact('bing.links', (l?.Links ?? []).slice(0, 50).map((x) => ({ url: x.Url, count: x.Count })));
  } catch (e) { fails.push(`Bing links: ${e.message}`); }
  const q = await bing.get('GetUrlSubmissionQuota');
  setFact('bing.quota', { daily: q?.DailyQuota ?? null, monthly: q?.MonthlyQuota ?? null });
  setConnection('bing', 'Bing Webmaster', 'ok', bing.SITE_URL, 51);
  return `Bing (${traffic.length} days of traffic, ${crawl.length} days of crawl numbers)`;
}

const IG_ID = '17841424496735616';
/** Instagram: followers, daily reach/views/visits/interactions, every post with its numbers, audience. */
async function instagram() {
  if (!ig.hasKey()) return null;
  const a = await ig.account(IG_ID);
  const today = new Date().toISOString().slice(0, 10);
  setMetric('ig', today, 'followers', a.followers_count);
  setMetric('ig', today, 'following', a.follows_count);
  setMetric('ig', today, 'posts', a.media_count);
  setFact('ig.account', { username: a.username, name: a.name, followers: a.followers_count, following: a.follows_count, posts: a.media_count, picture: a.profile_picture_url ?? null });
  // Daily totals: one call per day for the last 7 days (Instagram only gives these as totals).
  const DAILY = ['reach', 'views', 'profile_views', 'accounts_engaged', 'total_interactions'];
  for (let k = 7; k >= 1; k--) {
    const d = new Date(Date.now() - k * 864e5).toISOString().slice(0, 10);
    const since = Math.floor(Date.parse(`${d}T00:00:00Z`) / 1000);
    try {
      const r = await ig.get(`${IG_ID}/insights`, { metric: DAILY.join(','), period: 'day', metric_type: 'total_value', since, until: since + 86400 });
      for (const m of r.data ?? []) setMetric('ig', d, m.name, m.total_value?.value ?? 0);
    } catch (e) { fails.push(e.message); break; }
  }
  // Every post, with its own numbers.
  const media = [];
  let url = { fields: 'id,caption,media_type,media_product_type,timestamp,permalink,like_count,comments_count', limit: 50 };
  const first = await ig.get(`${IG_ID}/media`, url);
  for (const m of first.data ?? []) {
    const reel = m.media_product_type === 'REELS';
    let stats = {};
    for (const metrics of [reel ? 'reach,views,saved,shares,likes,comments,ig_reels_avg_watch_time,total_interactions' : 'reach,views,saved,shares,likes,comments,total_interactions', 'reach,views,saved,shares']) {
      try {
        const r = await ig.get(`${m.id}/insights`, { metric: metrics });
        for (const x of r.data ?? []) stats[x.name] = x.values?.[0]?.value ?? 0;
        break;
      } catch { /* try the shorter list */ }
    }
    media.push({ id: m.id, caption: (m.caption ?? '').slice(0, 300), type: reel ? 'REEL' : m.media_type, at: m.timestamp, link: m.permalink, likes: m.like_count ?? 0, comments: m.comments_count ?? 0, ...stats });
  }
  setFact('ig.media', media);
  try {
    const out = [];
    for (const m of media.filter((x) => x.comments > 0).slice(0, 10)) {
      const c = await ig.get(`${m.id}/comments`, { fields: 'id,text,username,timestamp' });
      for (const x of c.data ?? []) out.push({ id: x.id, post: m.id, text: x.text, user: x.username, at: x.timestamp });
    }
    setFact('ig.comments', out.sort((x, y) => y.at.localeCompare(x.at)).slice(0, 30));
  } catch (e) { fails.push(e.message); }
  // Audience: Instagram only reports it once an account has 100 followers.
  const aud = {};
  for (const b of ['country', 'city', 'age', 'gender']) {
    try {
      const r = await ig.get(`${IG_ID}/insights`, { metric: 'follower_demographics', period: 'lifetime', metric_type: 'total_value', breakdown: b });
      const rows = r.data?.[0]?.total_value?.breakdowns?.[0]?.results ?? [];
      if (rows.length) aud[b] = rows.map((x) => ({ key: x.dimension_values.join(' '), value: x.value })).sort((x, y) => y.value - x.value).slice(0, 15);
    } catch { /* not available yet */ }
  }
  setFact('ig.audience', aud);
  const q = await ig.get(`${IG_ID}/content_publishing_limit`, { fields: 'quota_usage,config' }).catch(() => null);
  setFact('ig.quota', q?.data?.[0] ? { used: q.data[0].quota_usage, total: q.data[0].config?.quota_total } : null);
  setConnection('instagram', 'Instagram', 'ok', `@${a.username}`, 61);
  return `Instagram @${a.username} (${media.length} posts)`;
}

/** YouTube: channel totals, daily views / watch time / subscribers, every video, where viewers come from. */
async function youtube() {
  if (!yt.hasKey()) return null;
  const iso = (d) => d.toISOString().slice(0, 10);
  const ch = (await yt.data('channels', { part: 'snippet,statistics,contentDetails', mine: 'true' })).items?.[0];
  if (!ch) throw new Error('no channel found for this sign-in');
  const today = iso(new Date());
  setMetric('yt', today, 'subscribers', Number(ch.statistics.subscriberCount));
  setMetric('yt', today, 'total_views', Number(ch.statistics.viewCount));
  setMetric('yt', today, 'videos', Number(ch.statistics.videoCount));
  setFact('yt.channel', { id: ch.id, title: ch.snippet.title, handle: ch.snippet.customUrl ?? null, subscribers: Number(ch.statistics.subscriberCount), views: Number(ch.statistics.viewCount), videos: Number(ch.statistics.videoCount) });
  const start = iso(new Date(Date.now() - 400 * 864e5)), end = iso(new Date(Date.now() - 864e5));
  const A = (extra) => yt.analytics({ ids: 'channel==MINE', startDate: start, endDate: end, ...extra });
  const daily = await A({ dimensions: 'day', metrics: 'views,estimatedMinutesWatched,averageViewDuration,subscribersGained,subscribersLost,likes,comments,shares', sort: 'day' });
  const NAMES = ['views', 'minutes', 'avg_seconds', 'subs_gained', 'subs_lost', 'likes', 'comments', 'shares'];
  for (const r of daily.rows ?? []) NAMES.forEach((n, i) => setMetric('yt', r[0], n, r[i + 1]));
  // Every video: the uploads list, then each video's totals and its own analytics.
  const ids = [];
  let pageToken;
  do {
    const r = await yt.data('playlistItems', { part: 'contentDetails', playlistId: ch.contentDetails.relatedPlaylists.uploads, maxResults: 50, ...(pageToken ? { pageToken } : {}) });
    ids.push(...(r.items ?? []).map((i) => i.contentDetails.videoId));
    pageToken = r.nextPageToken;
  } while (pageToken && ids.length < 200);
  const videos = [];
  for (let i = 0; i < ids.length; i += 50) {
    const r = await yt.data('videos', { part: 'snippet,statistics,contentDetails,status', id: ids.slice(i, i + 50).join(',') });
    for (const v of r.items ?? []) {
      const secs = (/PT(?:(\d+)M)?(?:(\d+)S)?/.exec(v.contentDetails.duration) ?? []).slice(1).map(Number);
      const dur = (secs[0] || 0) * 60 + (secs[1] || 0);
      videos.push({ id: v.id, title: v.snippet.title, at: v.snippet.publishedAt, seconds: dur, short: dur <= 180, privacy: v.status.privacyStatus, views: Number(v.statistics.viewCount ?? 0), likes: Number(v.statistics.likeCount ?? 0), comments: Number(v.statistics.commentCount ?? 0) });
    }
  }
  try {
    const per = await A({ dimensions: 'video', metrics: 'views,estimatedMinutesWatched,averageViewPercentage,subscribersGained', sort: '-views', maxResults: 50 });
    const m = new Map((per.rows ?? []).map((r) => [r[0], r]));
    for (const v of videos) { const r = m.get(v.id); if (r) Object.assign(v, { minutes: r[2], avg_pct: r[3], subs: r[4] }); }
  } catch (e) { fails.push(e.message); }
  setFact('yt.videos', videos.sort((a, b) => b.at.localeCompare(a.at)));
  // Where viewers come from and who they are (all-time).
  const breakdown = async (dimensions, metrics = 'views,estimatedMinutesWatched') => {
    try { return ((await A({ dimensions, metrics, sort: `-${metrics.split(',')[0]}`, maxResults: 15 })).rows ?? []).map((r) => ({ key: r[0], views: r[1], minutes: r[2] })); } catch { return []; }
  };
  setFact('yt.sources', await breakdown('insightTrafficSourceType'));
  setFact('yt.countries', await breakdown('country'));
  setFact('yt.devices', await breakdown('deviceType'));
  setFact('yt.surfaces', await breakdown('creatorContentType'));
  try {
    const r = await A({ dimensions: 'ageGroup,gender', metrics: 'viewerPercentage' });
    setFact('yt.demo', (r.rows ?? []).map((x) => ({ age: x[0], gender: x[1], pct: x[2] })));
  } catch { setFact('yt.demo', []); }
  setConnection('youtube', 'YouTube', 'ok', ch.snippet.title, 60);
  return `YouTube ${ch.snippet.title} (${videos.length} videos)`;
}

/** Sources that are not linked yet keep an honest "not linked" row until their collector exists. */
function placeholders() {
  const off = (name, label, detail, sort) => {
    if (!db.prepare("select 1 from connection where name = ? and status != 'off'").get(name)) setConnection(name, label, 'off', detail, sort);
  };
  off('gsc', 'Search Console', 'not linked', 50);
  off('youtube', 'YouTube', 'not linked', 60);
  off('instagram', 'Instagram', 'not linked', 61);
  off('tiktok', 'TikTok', 'not linked', 62);
}

const run = db.prepare('insert into run (started_at, status) values (?, ?)').run(now(), 'running');
await step('Server traffic', serverTraffic);
await step('Visitor stats', visitors);
await step('Deploy status', pages);
await step('Live site', liveSite);
await step('Unpublished changes', backlog);
await step('Search Console', searchConsole);
await step('Bing', bingStats);
await step('Instagram', instagram);
await step('YouTube', youtube);
placeholders();
const status = fails.length ? (notes.length ? 'partial' : 'failed') : 'ok';
const summary = [notes.join(', '), fails.length ? `Problems: ${fails.join(' | ')}` : ''].filter(Boolean).join('. ');
db.prepare('update run set finished_at = ?, status = ?, summary = ? where id = ?').run(now(), status, summary, run.lastInsertRowid);
addEvent('collect', status === 'ok' ? 'Pulled the latest numbers' : `Pulled numbers, with problems: ${fails.join(' | ')}`);
console.log(status, '-', summary);
process.exit(status === 'failed' ? 1 : 0);
