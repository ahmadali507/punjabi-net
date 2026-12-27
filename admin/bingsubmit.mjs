/**
 * Daily push to Bing (owner request 2026-12-21: "do whatever is faster for Bing").
 * Bing's URL Submission API takes up to 100 URLs a day for this site, and Bing crawls those first.
 * Each run fills today's quota: pages that changed since we last sent them, then pages never sent,
 * best first (home and section pages, the big poets, the best-loved kalams, works, other poems,
 * proverbs, dictionary). The same URLs also go to IndexNow, which has no quota.
 * Run once a day by pn-bing-submit.timer.
 *   node admin/bingsubmit.mjs            # fill today's quota
 *   node admin/bingsubmit.mjs --dry      # show what would be sent
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { db, now, addEvent } from './db.mjs';
import { SECRETS, REPO } from './config.mjs';
import { SITE_URL, get } from './bing.mjs';

db.exec('create table if not exists bing_submit (url text primary key, submitted_at text) without rowid');

const HOST = 'punjabii.net';
const BIG_POETS = ['bulleh-shah', 'sultan-bahu', 'baba-farid', 'shah-hussain', 'waris-shah', 'khwaja-ghulam-farid', 'mian-muhammad-bakhsh', 'sachal-sarmast', 'hashim-shah', 'qadir-yar'];

/** Every URL in the live sitemap with its lastmod. */
async function sitemap() {
  const index = await (await fetch(`https://${HOST}/sitemap-index.xml`)).text();
  const out = new Map();
  // sitemap-bing.xml: the pages Google is asked to skip for now (src/lib/google.mjs); Bing still gets them.
  for (const sm of [...index.match(/<loc>[^<]+/g).map((s) => s.slice(5)), `https://${HOST}/sitemap-bing.xml`]) {
    const xml = await (await fetch(sm)).text();
    for (const u of xml.match(/<url>[\s\S]*?<\/url>/g) ?? []) {
      const loc = /<loc>([^<]+)/.exec(u)?.[1];
      if (loc) out.set(loc, /<lastmod>([^<]+)/.exec(u)?.[1] ?? null);
    }
  }
  return out;
}

/** Lower is sooner. */
function rank(url, featured) {
  const path = url.replace(`https://${HOST}`, '') || '/';
  if (path === '/' || /^\/(poets|poems|works|forms|proverbs|dictionary|about)$/.test(path)) return 0;
  const poet = /^\/poets\/([^/]+)$/.exec(path)?.[1];
  if (poet && BIG_POETS.includes(poet)) return 1;
  if (featured.has(path)) return 2;
  if (poet) return 3;
  if (path.startsWith('/works/')) return 4;
  if (path.startsWith('/poems/')) return 5;
  if (path.startsWith('/forms/')) return 6;
  if (path.startsWith('/proverbs')) return 7;
  if (path.startsWith('/dictionary')) return 8;
  return 9;
}

function featuredPaths() {
  const dir = join(REPO, 'src/content/poems');
  const set = new Set();
  for (const f of readdirSync(dir)) if (f.endsWith('.md') && /^featured: true$/m.test(readFileSync(join(dir, f), 'utf8'))) set.add(`/poems/${f.slice(0, -3)}`);
  return set;
}

export async function pickUrls(limit) {
  const live = await sitemap();
  const sent = new Map(db.prepare('select url, submitted_at from bing_submit').all().map((r) => [r.url, r.submitted_at]));
  const featured = featuredPaths();
  const changed = [], fresh = [];
  for (const [url, lastmod] of live) {
    const at = sent.get(url);
    if (!at) fresh.push(url);
    else if (lastmod && Date.parse(lastmod) > Date.parse(at)) changed.push(url);
  }
  fresh.sort((a, b) => rank(a, featured) - rank(b, featured) || a.localeCompare(b));
  return { picked: [...changed, ...fresh].slice(0, limit), changed: changed.length, waiting: fresh.length, total: live.size };
}

async function indexNow(urls) {
  const key = readdirSync(join(REPO, 'public')).find((f) => /^[0-9a-f]{32}\.txt$/.test(f))?.slice(0, -4);
  if (!key || !urls.length) return 'skipped';
  const r = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: HOST, key, keyLocation: `https://${HOST}/${key}.txt`, urlList: urls }),
  });
  return String(r.status);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const keyFile = join(SECRETS, 'bing-key');
  if (!existsSync(keyFile)) { console.log('no Bing key'); process.exit(0); }
  const quota = (await get('GetUrlSubmissionQuota')).DailyQuota ?? 0;
  const { picked, changed, waiting, total } = await pickUrls(quota);
  console.log(`quota ${quota}; ${total} URLs in sitemap, ${waiting} never sent, ${changed} changed since sent; sending ${picked.length}`);
  if (process.argv.includes('--dry')) { console.log(picked.join('\n')); process.exit(0); }
  if (!picked.length) process.exit(0);
  const r = await fetch(`https://ssl.bing.com/webmaster/api.svc/json/SubmitUrlBatch?apikey=${readFileSync(keyFile, 'utf8').trim()}`, {
    method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ siteUrl: SITE_URL, urlList: picked }), signal: AbortSignal.timeout(60_000),
  });
  const body = await r.text();
  if (!r.ok) { addEvent('error', `Bing URL submission failed: ${r.status} ${body.slice(0, 120)}`); console.error(r.status, body); process.exit(1); }
  const ins = db.prepare('insert into bing_submit (url, submitted_at) values (?, ?) on conflict(url) do update set submitted_at = excluded.submitted_at');
  const t = now();
  for (const u of picked) ins.run(u, t);
  const inow = await indexNow(picked);
  const msg = `Sent ${picked.length} pages to Bing (${waiting - Math.max(0, picked.length - changed)} still waiting); IndexNow ${inow}`;
  addEvent('bing', msg);
  console.log(msg);
}
