/** The five dashboard pages. Every number comes from the database; anything not connected says so. */
import { db, series, fact, connections, connection, lastDays } from './db.mjs';
import { esc, num, day, time, dateTime, ZONE_LABEL, sum, head, panel, tile, status, chart, bars, callout } from './ui.mjs';

const ENGINES = [['google', 'Google'], ['bing', 'Bing'], ['yandex', 'Yandex'], ['apple', 'Apple']];
const pct = (a, b) => (b ? Math.round(((a - b) / b) * 100) : null);
const linked = (name) => connection(name)?.status === 'ok';

/** Things only the owner can do, worked out from what is and is not connected. */
function needs() {
  const out = [];
  const missing = ['visitors', 'pages'].map(connection).filter((c) => c?.status === 'warn');
  if (missing.length) {
    out.push({
      title: `Add ${missing.length === 2 ? 'two permissions' : 'one permission'} to the Cloudflare token`,
      why: `${missing.map((c) => c.detail.replace('token needs ', '')).join(' and ')}. Without ${missing.length === 2 ? 'them' : 'it'} I cannot count real visitors${missing.some((c) => c.name === 'pages') ? ' or see when the live site was last built' : ''}.`,
      how: 'Cloudflare → API Tokens → punjabii-admin → Edit. The token itself stays the same.',
    });
  }
  const b = fact('backlog');
  if (b?.count) {
    out.push({
      title: `Allow me to publish: ${b.count} changes are waiting`,
      why: `The live site was last updated on ${day(b.live.date)}. The autopilot ships by publishing to GitHub, so it needs this first.`,
      how: 'Say "publish" in the chat.',
    });
  }
  if (!linked('gsc')) {
    out.push({
      title: 'Link Google Search Console',
      why: 'It is the only source for clicks, rankings and which pages Google has listed.',
      how: 'I will give you the steps in the chat; it takes about five minutes.',
    });
  }
  if (!['youtube', 'instagram', 'tiktok'].some(linked)) {
    out.push({
      title: 'Link a social channel',
      why: 'No channel is linked, so the Social tab has nothing to show.',
      how: 'Tell me which channel exists (YouTube is the easiest to link).',
    });
  }
  return out;
}

const needsList = (items) => (items.length
  ? `<ol class="needs">${items.map((n) => `<li><strong>${esc(n.title)}</strong><span>${esc(n.why)}</span><em>${esc(n.how)}</em></li>`).join('')}</ol>`
  : '<p class="quiet">Nothing. Everything else I handle myself.</p>');

function crawl(days) {
  return Object.fromEntries(ENGINES.map(([k]) => [k, series('server', `crawl.${k}`, days)]));
}

export function today() {
  const d30 = lastDays(30), d7 = d30.slice(-7);
  const have = db.prepare("select min(day) a from metric where source = 'server'").get().a;
  const days = have ? d30.filter((d) => d >= have) : d30;
  const site = fact('sitemap'), live = fact('live'), backlog = fact('backlog');
  const c7 = crawl(d7);
  const g7 = sum(c7.google), b7 = sum(c7.bing);
  const brief = [];
  if (have) {
    brief.push(['info', `Google's crawler read ${num(g7)} pages in the last 7 days. Bing's read ${num(b7)}.${site && g7 < site.total / 50 ? ' Google is reading very little of the site.' : ''}`]);
  }
  if (live) brief.push([live.status === 200 ? 'ok' : 'bad', live.status === 200 ? `The live site is up and answered in ${num(live.ms)} ms. It lists ${num(site?.total)} pages.` : `The live site answered with an error (${live.status}).`]);
  if (backlog?.count) brief.push(['warn', `${backlog.count} changes on this server are not on the live site yet.`]);
  brief.push(['off', 'The autopilot has not started yet. It is the next thing I build.']);

  const vis = linked('visitors') ? series('visitors', 'visits', d30) : null;
  const v7 = vis && sum(vis.slice(-7)), vPrev = vis && sum(vis.slice(-14, -7));
  const p = site?.parts ?? {};
  const tiles = [
    vis ? tile({ label: 'Visitors · 7 days', value: num(v7), delta: pct(v7, vPrev), sub: 'vs the week before', spark: vis.slice(-14) })
      : tile({ label: 'Visitors · 7 days', off: 'Needs a token permission' }),
    tile({ label: 'Google clicks · 7 days', off: 'Search Console not linked' }),
    site ? tile({ label: 'Pages on the site', value: num(site.total), sub: `${num(p.poems)} poems · ${num(p.dictionary)} words` })
      : tile({ label: 'Pages on the site', off: 'Not counted yet' }),
    tile({ label: 'Followers · all channels', off: 'No channel linked' }),
  ].join('');

  const machines = days.map((_, i) => ENGINES.reduce((a, [k]) => a + (series('server', `crawl.${k}`, days)[i] ?? 0), 0));
  const events = db.prepare('select ts, text from event order by id desc limit 6').all();
  const n = needs();

  return [
    head('Here is what changed', new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })),
    `<ul class="brief">${brief.map(([k, t]) => `<li class="b-${k}">${esc(t)}</li>`).join('')}</ul>`,
    `<div class="tiles">${tiles}</div>`,
    '<div class="grid two">',
    panel(`Needs you (${n.length})`, needsList(n)),
    panel('What the server saw each day', have ? `<p class="lede">Page requests counted by Cloudflare. Nearly all of them are machines, so this is not a visitor count.</p>${chart({
      days,
      series: [
        { name: 'Search engines', values: machines },
        { name: 'Other machines', values: series('server', 'crawl.other', days) },
        { name: 'Claims to be a browser', values: series('server', 'browser_named', days) },
      ],
    })}` : '<p class="quiet">No numbers yet.</p>'),
    '</div>',
    panel('What I did', events.length
      ? `<ol class="timeline">${events.map((e) => `<li><time>${esc(dateTime(e.ts))}</time><span>${esc(e.text)}</span></li>`).join('')}</ol>`
      : '<p class="quiet">Nothing yet.</p>', { note: `times in ${ZONE_LABEL}` }),
  ].join('\n');
}

export function search() {
  const d30 = lastDays(30);
  const have = db.prepare("select min(day) a from metric where source = 'server'").get().a;
  const days = have ? d30.filter((d) => d >= have) : d30;
  const c = crawl(days);
  const site = fact('sitemap');
  const rows = ENGINES.map(([k, name]) => {
    const now7 = sum(c[k].slice(-7)), prev7 = sum(c[k].slice(-14, -7));
    return { name, now7, prev7, change: prev7 >= 20 ? pct(now7, prev7) : null };
  });
  const g = rows[0];
  const perDay = g.now7 / 7;
  const years = site && perDay > 0 ? site.total / perDay / 365 : null;
  const pace = !have ? '' : perDay === 0
    ? "Google's crawler did not read a single page in the last 7 days."
    : `Google's crawler reads about ${num(perDay)} pages a day. At that pace it needs ${years >= 1 ? `about ${years >= 10 ? num(years) : years.toFixed(1)} years` : `about ${num(site.total / perDay)} days`} to read all ${num(site?.total)} pages once. Bing reads about ${num(rows[1].now7 / 7)} a day.`;
  const table = `<div class="scroll"><table><thead><tr><th scope="col">Search engine</th><th scope="col">Last 7 days</th><th scope="col">7 days before</th><th scope="col">Change</th></tr></thead><tbody>${
    rows.map((r) => `<tr><th scope="row">${r.name}</th><td>${num(r.now7)}</td><td>${num(r.prev7)}</td><td>${r.change == null ? '–' : `<span class="delta ${r.change >= 0 ? 'up' : 'down'}">${r.change >= 0 ? '▲' : '▼'} ${Math.abs(r.change)}%</span>`}</td></tr>`).join('')
  }</tbody></table></div>`;
  const parts = site ? Object.entries(site.parts).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k[0].toUpperCase() + k.slice(1), v]) : [];

  return [
    head('How search engines see the site', 'Clicks and rankings appear here once Search Console is linked.'),
    linked('gsc') ? '' : callout('Google Search Console is not linked yet', `<p>Clicks, times shown, click rate, rankings, top searches and the list of pages Google has accepted all come from Search Console. Until it is linked, this tab shows only what the server can see: how often each search engine comes to read the site.</p>`, 'warn'),
    panel('Search engines reading the site', have ? `<p class="lede">${esc(pace)}</p>${chart({ days, series: ENGINES.map(([k, name]) => ({ name, values: c[k] })), unit: 'pages read' })}` : '<p class="quiet">No numbers yet.</p>', { note: 'pages read per day' }),
    '<div class="grid two">',
    panel('Last 7 days against the week before', have ? table : '<p class="quiet">No numbers yet.</p>'),
    panel('What the site offers to search engines', site ? `<p class="lede">${num(site.total)} pages in the sitemap, checked ${esc(dateTime(site.at))} ${ZONE_LABEL}.</p>${bars(parts)}` : '<p class="quiet">Not counted yet.</p>'),
    '</div>',
  ].join('\n');
}

export function social() {
  const ch = ['youtube', 'instagram', 'tiktok'].map(connection).filter(Boolean);
  const chips = ch.map((c) => `<li class="chip ${c.status === 'ok' ? 'on' : ''}">${status(c.status)} ${esc(c.label)}<small>${esc(c.detail)}</small></li>`).join('');
  return [
    head('How the posts are doing', 'One layout for every channel: followers, views, each post, best time to post.'),
    `<ul class="chips">${chips}</ul>`,
    callout('No channel is linked yet', `<p>There is nothing to show until a channel is linked. Each one is read through its official stats service, with a sign-in from you.</p>
<ul><li><strong>YouTube:</strong> tell me if a channel exists. Linking it takes one Google sign-in.</li>
<li><strong>Instagram:</strong> the @punjabiidotnet account is disabled, so there is nothing to read.</li>
<li><strong>TikTok:</strong> no account yet.</li></ul>`, 'warn'),
  ].join('\n');
}

export function changes() {
  const rows = db.prepare('select * from change order by id desc limit 50').all();
  const b = fact('backlog');
  const list = b?.count ? `<p class="lede">The live site was last updated on ${day(b.live.date)}. These were made on this server since then and are not published.</p>
<ol class="log">${b.items.slice(0, 12).map((i) => `<li><time>${day(i.date)}</time><span>${esc(i.subject)}</span></li>`).join('')}</ol>${b.count > 12 ? `<p class="quiet">and ${b.count - 12} more.</p>` : ''}` : '<p class="quiet">The live site is in step with this server.</p>';
  return [
    head('Changes I made to the website', 'Every change gets before and after pictures, the reason, and an undo.'),
    rows.length ? rows.map((r) => `<article class="panel"><h2>#${r.id} ${esc(r.title)}</h2><p>${esc(r.why)}</p></article>`).join('')
      : callout('No autopilot changes yet', '<p>The autopilot is not running yet. When it is, each change appears here as a card with the screenshots, why I made it, what I touched, and the result after seven days.</p>'),
    panel(`Waiting to go live (${b?.count ?? 0})`, list),
  ].join('\n');
}

const STEPS = [
  ['Collect', 'Pull the search, visitor and social numbers, and check the site for broken links, slow pages and errors.'],
  ['Think', 'Read the numbers and the result of every past change. Pick the one change most likely to help.'],
  ['Build', 'Write the code on a separate copy. Run the tests and a full build.'],
  ['Capture', 'Take before and after screenshots, on a desktop and a phone.'],
  ['Ship', 'Publish to the live site, small changes and big ones alike. Check the live pages load.'],
  ['Measure', 'Seven days later compare the numbers. Keep the change, or undo it if it hurt.'],
];
const NEVER = ["Change a poet's words", 'Add a poet who is not in the public domain', 'Pass 20,000 files', 'Add a new outside service without asking'];
const ALWAYS = ['Tests and the build pass before anything ships', 'Every change has a one-tap undo', 'At most one visible change a day', 'A change that hurts the numbers is undone'];

export function autopilot() {
  const runs = db.prepare('select * from run order by id desc limit 8').all();
  const cons = connections();
  return [
    head('How the site improves itself', 'Once a day, on this server, with nobody at the keyboard.'),
    callout('Not started yet', '<p>Today the dashboard only collects numbers. The daily improvement run is the next thing I build; this page then shows each run and lets you pause it.</p>'),
    `<ol class="steps">${STEPS.map(([t, d], i) => `<li><b>${i + 1}</b><h3>${t}</h3><p>${d}</p></li>`).join('')}</ol>`,
    '<div class="grid three">',
    panel('Rules I never break', `<ul class="rules">${NEVER.map((r) => `<li class="no"><b aria-hidden="true">✕</b><span><span class="sr">Never: </span>${esc(r)}</span></li>`).join('')}${ALWAYS.map((r) => `<li class="yes"><b aria-hidden="true">✓</b><span>${esc(r)}</span></li>`).join('')}</ul>`),
    panel('Connections', `<ul class="cons">${cons.map((c) => `<li>${status(c.status)}<span class="name">${esc(c.label)}</span><small>${esc(c.detail)}</small></li>`).join('')}</ul>`),
    panel('Run log', runs.length ? `<ol class="log">${runs.map((r) => `<li><time>${esc(dateTime(r.started_at))}</time><span>${status(r.status === 'ok' ? 'ok' : r.status === 'running' ? 'off' : 'error')} ${esc(r.status === 'ok' ? 'numbers pulled' : r.status === 'running' ? 'running' : (r.summary ?? r.status))}</span></li>`).join('')}</ol>` : '<p class="quiet">No runs yet.</p>', { note: `times in ${ZONE_LABEL}` }),
    '</div>',
  ].join('\n');
}

export const lastSync = () => db.prepare("select finished_at t from run where finished_at is not null order by id desc limit 1").get()?.t ?? null;
export { time };
