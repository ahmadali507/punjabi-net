/**
 * The autopilot: once a day, find the one change most likely to help the site, make it, prove it builds,
 * picture it, ship it, and later measure it. Run by pn-autopilot.timer, or by hand:
 *   node admin/autopilot.mjs          normal run
 *   node admin/autopilot.mjs --force  ignore the one-change-a-day limit (not the pause switch)
 */
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA, SITE } from './config.mjs';
import { db, now, fact, setFact, addEvent, series, lastDays, connection } from './db.mjs';
import { freshWorktree, cleanWorktree, cleanBuildOutputs, run, buildAndTest, withPreview, pushToMain, waitForDeploy, withLock, FORBIDDEN, changedFiles, git, WORK } from './repo.mjs';
import { capture } from './shots.mjs';
import * as gsc from './gsc.mjs';

const FORCE = process.argv.includes('--force') || fact('autopilot.forceNext', false) === true;
setFact('autopilot.forceNext', false);
const CLAUDE = process.env.PN_CLAUDE ?? join(process.env.HOME, '.local/bin/claude');
const SHOTS = join(DATA, 'shots');
const sum = (a) => a.reduce((x, y) => x + (y ?? 0), 0);

const autorun = db.prepare('insert into autorun (started_at, status) values (?, ?)').run(now(), 'running').lastInsertRowid;
function finish(status, summary, extra = {}) {
  db.prepare('update autorun set finished_at = ?, status = ?, summary = ?, change_id = ?, cost_usd = ? where id = ?')
    .run(now(), status, summary, extra.change ?? null, extra.cost ?? null, autorun);
  addEvent('autopilot', summary);
  console.log(status, '-', summary);
}

/* ---------------------------------------------------------------- measure */

/** Search Console numbers for some pages over a date range, or null when not linked. */
async function gscFor(pages, from, to) {
  if (connection('gsc')?.status !== 'ok') return null;
  const site = await gsc.property();
  const rows = await gsc.query(site, {
    startDate: from, endDate: to, dimensions: ['page'], rowLimit: 1000,
    dimensionFilterGroups: [{ groupType: 'or', filters: pages.map((p) => ({ dimension: 'page', operator: 'equals', expression: new URL(p, SITE).href })) }],
  });
  return { clicks: sum(rows.map((r) => r.clicks)), impressions: sum(rows.map((r) => r.impressions)) };
}

/** Seven days after shipping: compare, then keep, or undo a change that clearly hurt. */
async function measure() {
  const due = db.prepare("select * from change where status = 'shipped' and verdict is null and shipped_at <= ?")
    .all(new Date(Date.now() - 7 * 864e5).toISOString());
  for (const c of due) {
    const shipDay = c.shipped_at.slice(0, 10);
    const before = lastDays(7, new Date(shipDay));
    const after = lastDays(7, new Date(Date.parse(shipDay) + 8 * 864e5));
    const m = {};
    const pair = (source, key) => [sum(series(source, key, before)), sum(series(source, key, after))];
    m.errors404 = pair('server', 'status.404');
    m.errors5xx = pair('server', 'status.5xx');
    if (connection('visitors')?.status === 'ok') m.visits = pair('visitors', 'visits');
    const pages = JSON.parse(c.pages ?? '[]');
    try {
      const b = await gscFor(pages, before[0], before.at(-1));
      const a = await gscFor(pages, after[0], after.at(-1));
      if (b && a) m.pageSearch = { before: b, after: a };
    } catch (e) { m.gscError = e.message; }

    let verdict = 'keep', note = 'Nothing got worse.';
    const [e5b, e5a] = m.errors5xx;
    if (e5a > Math.max(20, e5b * 3)) { verdict = 'undo'; note = `Server errors went from ${e5b} to ${e5a} in the week after.`; }
    else if (m.pageSearch && m.pageSearch.before.impressions >= 100 && m.pageSearch.after.impressions < m.pageSearch.before.impressions * 0.6) {
      verdict = 'undo';
      note = `Google showed these pages ${m.pageSearch.before.impressions} times the week before and ${m.pageSearch.after.impressions} the week after.`;
    } else if (!m.pageSearch && !m.visits) {
      verdict = 'unclear'; note = 'Not enough data to tell yet (no Search Console or visitor numbers for that week).';
    } else if (m.pageSearch && m.pageSearch.before.impressions < 100) {
      verdict = 'unclear'; note = 'Too few searches on these pages to tell.';
    }
    db.prepare('update change set result = ?, verdict = ?, measure = ? where id = ?').run(note, verdict, JSON.stringify(m), c.id);
    addEvent('measure', `#${c.id} after 7 days: ${verdict}. ${note}`);
    if (verdict === 'undo') db.prepare("insert into request (ts, action, arg, note) values (?, 'undo', ?, 'autopilot: the numbers got worse')").run(now(), String(c.id));
  }
}

/* ---------------------------------------------------------------- brief */

function brief() {
  const d14 = lastDays(14);
  const line = (label, values) => `${label}: ${values.map((v) => v ?? '–').join(', ')}`;
  const out = [];
  out.push(`# Brief for the autopilot, ${new Date().toISOString().slice(0, 10)}`, '');
  out.push('## The site', `Live at ${SITE}. Built by Cloudflare Pages (Free plan, 20,000-file limit) from GitHub main.`);
  const sm = fact('sitemap');
  if (sm) out.push(`Sitemap: ${sm.total} pages (${Object.entries(sm.parts).map(([k, v]) => `${k} ${v}`).join(', ')}).`);
  const live = fact('live');
  if (live) out.push(`Home page answered ${live.status} in ${live.ms} ms.`);
  out.push('', `## Numbers, last 14 days (UTC days ${d14[0]} to ${d14.at(-1)}, oldest first)`);
  for (const k of ['google', 'bing', 'yandex', 'apple']) out.push(line(`Pages read by ${k}'s crawler`, series('server', `crawl.${k}`, d14)));
  out.push(line('404 responses', series('server', 'status.404', d14)));
  out.push(line('5xx responses', series('server', 'status.5xx', d14)));
  if (connection('visitors')?.status === 'ok') out.push(line('Real visits (analytics beacon)', series('visitors', 'visits', d14)));
  else out.push('Real visitor numbers: not available yet.');
  if (connection('gsc')?.status === 'ok') {
    out.push(line('Google clicks', series('gsc', 'clicks', d14)), line('Google impressions', series('gsc', 'impressions', d14)));
    const fmt = (r) => `- ${r.key} — ${r.clicks} clicks, ${r.impressions} shown, position ${r.position.toFixed(1)}`;
    const range = fact('gsc.range');
    out.push('', `## Search Console, ${range?.from} to ${range?.to}`, '### Top searches', ...(fact('gsc.queries') ?? []).slice(0, 25).map(fmt));
    out.push('### Top pages', ...(fact('gsc.pages') ?? []).slice(0, 25).map(fmt));
    out.push('### Shown often but off page 1 (chances)', ...(fact('gsc.chances') ?? []).map(fmt));
    out.push('### Shown but never clicked', ...(fact('gsc.zeroClickPages') ?? []).map(fmt));
  } else out.push('Search Console: not linked yet, so there are no clicks, rankings or search terms.');
  out.push('', '## Past autopilot changes (newest first)');
  const past = db.prepare('select id, title, status, shipped_at, verdict, result from change order by id desc limit 30').all();
  if (!past.length) out.push('None yet. This is the first run.');
  for (const c of past) out.push(`- #${c.id} ${c.title} — ${c.status}${c.shipped_at ? ` ${c.shipped_at.slice(0, 10)}` : ''}${c.verdict ? `; after 7 days: ${c.verdict} (${c.result})` : ''}`);
  return out.join('\n');
}

const PROMPT = `You are the autopilot for punjabii.net, a non-commercial archive of Punjabi poetry in Shahmukhi (Astro static site). Its owner has asked you to develop the site on your own: one change per run, shipped without asking. You are in a fresh copy of the code; the main docs are README.md, LAUNCH.md, DEPLOY.md and the code itself.

First read .autopilot/brief.md: today's numbers and every past change with its result. Then choose the ONE change most likely to bring more visitors from search, help readers stay and read more, or fix something broken. Prefer evidence from the numbers. Do not repeat a change that was undone.

Google comes first (owner, 2026-12-26). Google showed the site on 23-25 November 2026, then almost stopped, and leaves most of our pages out. Judge every idea by whether it makes an existing page more useful and trustworthy to a reader arriving from Google, best-loved kalams first. Until 2027-02-20 add no new pages or page types and change no page addresses: improve the pages that exist. Doing nothing is better than a small change made only for search engines.

Hard rules:
- Never change, add or remove any poem, verse, proverb, dictionary entry or other text under src/content/. Never invent Punjabi text. You may change how existing text is shown.
- Do not touch: src/content/, held/, package.json, package-lock.json, admin/, social/, tests/, public/_headers. No new dependencies and no new outside services, scripts, trackers or fonts from other sites.
- Do not change which pages search engines are offered: leave src/lib/google.mjs, src/data/ and the robots and googlebot tags alone.
- The site is Shahmukhi only (plus English UI). Keep the existing look; match the existing styles.
- The build must stay under 20,000 files: never add per-page generated files.
- Do not commit, push or deploy; the runner does that after its own checks. You may run \`npm run check\` to type-check.
- Keep the change focused: one idea, small enough to review from two screenshots.

When done, write .autopilot/result.json exactly in this shape:
{"action": "change" or "none",
 "title": "short title, under 60 characters",
 "kind": "seo" | "feature" | "fix" | "speed" | "design" | "content-layout",
 "size": "small" or "big",
 "why": "2-4 plain sentences for the owner: the evidence and the reason. No jargon.",
 "what": "1-3 plain sentences: what changed and where.",
 "pages": ["/url/path", ...] (1-3 live URL paths that show the change best; existing pages unless the change adds one),
 "focus": "a CSS selector for the changed part of the page, so the screenshots show it (or null)",
 "measure": "which number should move if this works"}
If nothing is worth changing today, write {"action": "none", "why": "..."} and change no files.`;

const ALLOWED = [
  'Read', 'Edit', 'Write', 'Glob', 'Grep', 'WebFetch(domain:punjabii.net)',
  'Bash(npm run check)', 'Bash(git diff:*)', 'Bash(git status:*)', 'Bash(git log:*)', 'Bash(ls:*)', 'Bash(wc:*)', 'Bash(find:*)',
];

async function claude(prompt) {
  const r = await run(CLAUDE, ['-p', prompt, '--output-format', 'json', '--permission-mode', 'acceptEdits', '--allowedTools', ...ALLOWED,
    '--disallowedTools', 'Bash(git commit:*)', 'Bash(git push:*)', '--no-session-persistence', '--max-budget-usd', '10'], { timeoutMs: 50 * 60_000 });
  let json = {};
  try { json = JSON.parse(r.out.slice(r.out.indexOf('{'))); } catch { /* reported below */ }
  return { ok: r.code === 0 && !json.is_error, cost: json.total_cost_usd ?? null, text: json.result ?? r.out.slice(-2000) };
}

/* ---------------------------------------------------------------- run */

async function improve() {
  if (fact('autopilot.state', 'on') === 'paused') return finish('skipped', 'Paused from the dashboard; no change made.');
  const recent = db.prepare("select id from change where shipped_at > ? and status in ('shipped','live')").get(new Date(Date.now() - 20 * 3600e3).toISOString());
  if (recent && !FORCE) return finish('skipped', `Already shipped #${recent.id} in the last 20 hours.`);

  freshWorktree();
  writeFileSync(join(WORK, '.autopilot', 'brief.md'), brief());
  let cost = 0;
  const first = await claude(PROMPT);
  cost += first.cost ?? 0;
  const resultFile = join(WORK, '.autopilot', 'result.json');
  if (!existsSync(resultFile)) return finish('failed', `Claude did not finish: ${first.text.slice(0, 300)}`, { cost });
  const result = JSON.parse(readFileSync(resultFile, 'utf8'));
  let files = changedFiles();
  if (result.action !== 'change' || !files.length) return finish('ok', `Nothing worth changing today. ${result.why ?? ''}`.trim(), { cost });

  const bad = files.filter((f) => FORBIDDEN.some((re) => re.test(f)));
  if (bad.length) return finish('failed', `Held back "${result.title}": it touched files the autopilot may not change (${bad.join(', ')}).`, { cost });

  let check = await buildAndTest();
  if (!check.ok) {
    writeFileSync(join(WORK, '.autopilot', 'build-error.txt'), `${check.why}\n\n${check.log}`);
    const fix = await claude(`${PROMPT}\n\nYou already made the change described in .autopilot/result.json, but the runner's check failed: ${check.why} The end of the log is in .autopilot/build-error.txt. Fix the problem (or undo your change and set action to "none"), keeping the same rules, and update .autopilot/result.json.`);
    cost += fix.cost ?? 0;
    files = changedFiles();
    if (!files.length) return finish('failed', `"${result.title}" did not build and was dropped. ${check.why}`, { cost });
    if (files.some((f) => FORBIDDEN.some((re) => re.test(f)))) return finish('failed', `Held back "${result.title}" after the fix: forbidden files.`, { cost });
    check = await buildAndTest();
    if (!check.ok) return finish('failed', `"${result.title}" still did not build; nothing shipped. ${check.why}`, { cost });
  }
  const final = JSON.parse(readFileSync(resultFile, 'utf8'));
  if (final.action !== 'change') return finish('ok', `Dropped the change after a failed build. ${final.why ?? ''}`.trim(), { cost });
  const pages = (Array.isArray(final.pages) ? final.pages : []).filter((p) => typeof p === 'string' && p.startsWith('/')).slice(0, 3);
  if (!pages.length) pages.push('/');

  const id = db.prepare(`insert into change (title, kind, size, status, why, what, pages, files) values (?,?,?,?,?,?,?,?)`)
    .run(String(final.title).slice(0, 80), final.kind ?? null, final.size ?? null, 'building', final.why ?? '', final.what ?? '', JSON.stringify(pages), JSON.stringify(files)).lastInsertRowid;
  const dir = join(SHOTS, String(id));
  const focus = typeof final.focus === 'string' && final.focus.length < 200 ? final.focus : null;
  const before = await capture(SITE, pages, dir, 'before', focus);
  const after = await withPreview((base) => capture(base, pages, dir, 'after', focus));
  const broken = after.filter((s) => s.status >= 400 || s.status === 0);
  if (broken.length) {
    db.prepare("update change set status = 'held', shots = ? where id = ?").run(JSON.stringify({ before, after }), id);
    return finish('failed', `Held back #${id} "${final.title}": ${broken.map((b) => `${b.path} gave ${b.status || b.error}`).join('; ')}.`, { change: id, cost });
  }

  git(['add', '--', ...files]);
  git(['commit', '--quiet', '-m', `Autopilot #${id}: ${final.title}`, '-m', `${final.why}\n\n${final.what}`]);
  const sha = pushToMain();
  db.prepare("update change set status = 'shipped', commit_sha = ?, shipped_at = ?, shots = ?, measure = ? where id = ?")
    .run(sha, now(), JSON.stringify({ before, after }), JSON.stringify({ expect: final.measure ?? null }), id);
  addEvent('ship', `Shipped #${id}: ${final.title}`);

  const deployed = await waitForDeploy(sha);
  if (deployed === 'success') {
    const codes = await Promise.all(pages.map((p) => fetch(new URL(p, SITE).href).then((r) => r.status).catch(() => 0)));
    if (codes.some((c) => c !== 200)) {
      db.prepare("insert into request (ts, action, arg, note) values (?, 'undo', ?, ?)").run(now(), String(id), `autopilot: live page answered ${codes.join(', ')}`);
      return finish('failed', `Shipped #${id} but a live page answered ${codes.join(', ')}; undoing it.`, { change: id, cost });
    }
    db.prepare('update change set live_checked_at = ? where id = ?').run(now(), id);
    return finish('ok', `Shipped #${id} "${final.title}"; it is live.`, { change: id, cost });
  }
  if (deployed === 'failure') {
    db.prepare("insert into request (ts, action, arg, note) values (?, 'undo', ?, 'autopilot: Cloudflare could not build it')").run(now(), String(id));
    return finish('failed', `Cloudflare failed to build #${id} "${final.title}"; undoing it.`, { change: id, cost });
  }
  return finish('ok', `Shipped #${id} "${final.title}"; Cloudflare had not finished rebuilding after 25 minutes.`, { change: id, cost });
}

const outcome = await withLock(async () => {
  try {
    await measure();
  } catch (e) { addEvent('measure', `Measuring failed: ${e.message}`); }
  try {
    await improve();
  } catch (e) {
    finish('failed', `The run stopped with an error: ${e.message.slice(0, 300)}`);
  } finally {
    cleanWorktree();
    try {
      const mb = cleanBuildOutputs();
      if (mb) addEvent('cleanup', `Removed ${mb} MB of old local build output`);
    } catch (e) { addEvent('cleanup', `Cleanup failed: ${e.message.slice(0, 200)}`); }
  }
});
if (outcome?.locked) finish('skipped', 'Another autopilot job was already running.');
setFact('autopilot.lastRun', now());
