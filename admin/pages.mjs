/** The five dashboard pages. Every number comes from the database; anything not connected says so. */
import { db, series, fact, connections, connection, lastDays } from './db.mjs';
import { esc, num, day, time, dateTime, ZONE_LABEL, sum, head, panel, tile, status, chart, bars, callout } from './ui.mjs';

const ENGINES = [['google', 'Google'], ['bing', 'Bing'], ['yandex', 'Yandex'], ['apple', 'Apple']];
const pct = (a, b) => (b ? Math.round(((a - b) / b) * 100) : null);
const linked = (name) => connection(name)?.status === 'ok';
const button = (action, label, { arg = '', back = '', cls = '' } = {}) =>
  `<form method="post" action="/request" class="inline"><input type="hidden" name="action" value="${action}"><input type="hidden" name="arg" value="${esc(arg)}">${back ? `<input type="hidden" name="back" value="${esc(back)}">` : ''}<button class="btn ${cls}" type="submit">${esc(label)}</button></form>`;
const pendingRequest = (action, arg = '') => db.prepare("select status from request where action = ? and arg = ? and status in ('new','working') order by id desc").get(action, arg);

/** Days that have GSC data, the most recent n of them (Google reports with a 2-3 day delay). */
function gscDays(n) {
  return db.prepare("select distinct day from metric where source = 'gsc' order by day desc limit ?").all(n).map((r) => r.day).reverse();
}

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
  const g = connection('gsc');
  if (g?.status === 'warn') out.push({ title: 'Finish linking Search Console', why: g.detail, how: 'Search Console → Settings → Users and permissions → Add user.' });
  else if (!linked('gsc')) {
    out.push({ title: 'Link Google Search Console', why: 'It is the only source for clicks, rankings and the searches people use.', how: 'Follow the steps I sent in the chat.' });
  }
  if (!['youtube', 'instagram', 'tiktok'].some(linked)) {
    out.push({ title: 'Link a social channel', why: 'No channel is linked, so the Social tab has nothing to show.', how: 'Tell me which channel exists (YouTube is the easiest to link).' });
  }
  return out;
}

const needsList = (items) => (items.length
  ? `<ol class="needs">${items.map((n) => `<li><strong>${esc(n.title)}</strong><span>${esc(n.why)}</span><em>${esc(n.how)}</em></li>`).join('')}</ol>`
  : '<p class="quiet">Nothing. Everything else I handle myself.</p>');

const crawl = (days) => Object.fromEntries(ENGINES.map(([k]) => [k, series('server', `crawl.${k}`, days)]));
const serverDays = (n) => {
  const have = db.prepare("select min(day) a from metric where source = 'server'").get().a;
  const d = lastDays(n);
  return have ? d.filter((x) => x >= have) : d;
};

export function today() {
  const d30 = lastDays(30), d7 = d30.slice(-7);
  const days = serverDays(30);
  const site = fact('sitemap'), live = fact('live'), backlog = fact('backlog');
  const c7 = crawl(d7);
  const brief = [];
  const lastRun = db.prepare('select * from autorun where finished_at is not null order by id desc limit 1').get();
  if (lastRun) brief.push([lastRun.status === 'failed' ? 'bad' : 'info', `Autopilot, ${dateTime(lastRun.finished_at)} ${ZONE_LABEL}: ${lastRun.summary}`]);
  if (linked('gsc')) {
    const gd = gscDays(14), clicks = series('gsc', 'clicks', gd);
    const a = sum(clicks.slice(-7)), b = sum(clicks.slice(-14, -7));
    brief.push(['info', `Google sent ${num(a)} clicks in the latest 7 days of data${b ? ` (${a >= b ? 'up' : 'down'} from ${num(b)} the week before)` : ''}.`]);
  } else {
    brief.push(['info', `Google's crawler read ${num(sum(c7.google))} pages in the last 7 days. Bing's read ${num(sum(c7.bing))}.`]);
  }
  if (live) brief.push([live.status === 200 ? 'ok' : 'bad', live.status === 200 ? `The live site is up and answered in ${num(live.ms)} ms. It lists ${num(site?.total)} pages.` : `The live site answered with an error (${live.status}).`]);
  const dep = fact('deploy');
  if (dep?.at) brief.push([dep.status === 'success' ? 'ok' : dep.status === 'failure' ? 'bad' : 'info', `Last site rebuild: ${dateTime(dep.at)} ${ZONE_LABEL}, ${dep.status ?? 'in progress'} (${dep.message ?? dep.commit ?? ''}).`]);
  if (backlog?.count) brief.push(['warn', `${backlog.count} changes on this server are not on the live site yet.`]);
  if (fact('autopilot.state', 'on') === 'paused') brief.push(['warn', 'The autopilot is paused.']);

  const vis = linked('visitors') ? series('visitors', 'visits', d30) : null;
  const v7 = vis && sum(vis.slice(-7)), vPrev = vis && sum(vis.slice(-14, -7));
  let clicksTile = tile({ label: 'Google clicks · 7 days', off: connection('gsc')?.status === 'warn' ? 'Search Console: finish linking' : 'Search Console not linked' });
  if (linked('gsc')) {
    const gd = gscDays(14), cl = series('gsc', 'clicks', gd);
    clicksTile = tile({ label: 'Google clicks · 7 days', value: num(sum(cl.slice(-7))), delta: pct(sum(cl.slice(-7)), sum(cl.slice(-14, -7))), sub: gd.length ? `to ${day(gd.at(-1))}` : '', spark: cl });
  }
  const p = site?.parts ?? {};
  const tiles = [
    vis ? tile({ label: 'Visitors · 7 days', value: num(v7), delta: pct(v7, vPrev), sub: 'vs the week before', spark: vis.slice(-14) })
      : tile({ label: 'Visitors · 7 days', off: 'Needs a token permission' }),
    clicksTile,
    site ? tile({ label: 'Pages on the site', value: num(site.total), sub: `${num(p.poems)} poems · ${num(p.dictionary)} words` })
      : tile({ label: 'Pages on the site', off: 'Not counted yet' }),
    tile({ label: 'Followers · all channels', off: 'No channel linked' }),
  ].join('');

  const all = crawl(days);
  const machines = days.map((_, i) => ENGINES.reduce((a, [k]) => a + (all[k][i] ?? 0), 0));
  const events = db.prepare('select ts, text from event order by id desc limit 8').all();
  const n = needs();

  return [
    head('Here is what changed', new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })),
    `<ul class="brief">${brief.map(([k, t]) => `<li class="b-${k}">${esc(t)}</li>`).join('')}</ul>`,
    `<div class="tiles">${tiles}</div>`,
    '<div class="grid two">',
    panel(`Needs you (${n.length})`, needsList(n)),
    panel('What the server saw each day', days.length ? `<p class="lede">Page requests counted by Cloudflare. Nearly all of them are machines, so this is not a visitor count.</p>${chart({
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

function gscSection() {
  const gd = gscDays(28);
  const cv = series('gsc', 'clicks', gd), iv = series('gsc', 'impressions', gd), pos = series('gsc', 'position', gd);
  const clicks = sum(cv), imps = sum(iv);
  const range = fact('gsc.range');
  const prevDays = gd.length ? db.prepare("select distinct day from metric where source = 'gsc' and day < ? order by day desc limit 28").all(gd[0]).map((r) => r.day) : [];
  const prev = (key) => sum(series('gsc', key, prevDays.slice().reverse()));
  const enough = prevDays.length >= 20;
  const avgPos = imps ? sum(gd.map((_, i) => (pos[i] ?? 0) * (iv[i] ?? 0))) / imps : null;
  const tiles = [
    tile({ label: 'Clicks · 28 days', value: num(clicks), delta: enough ? pct(clicks, prev('clicks')) : null, sub: enough ? 'vs the 28 days before' : '', spark: cv }),
    tile({ label: 'Times shown · 28 days', value: num(imps), delta: enough ? pct(imps, prev('impressions')) : null, sub: enough ? 'vs the 28 days before' : '', spark: iv }),
    tile({ label: 'Click rate', value: imps ? `${((clicks / imps) * 100).toFixed(1)}%` : '–', sub: 'clicks ÷ times shown' }),
    tile({ label: 'Average position', value: avgPos ? `#${avgPos.toFixed(1)}` : '–', sub: 'lower is better' }),
  ].join('');
  const table = (rows, label, link) => (rows?.length
    ? `<div class="scroll"><table><thead><tr><th scope="col">${label}</th><th scope="col">Clicks</th><th scope="col">Shown</th><th scope="col">Position</th></tr></thead><tbody>${
      rows.slice(0, 12).map((r) => {
        let k = r.key;
        if (link) { try { k = decodeURIComponent(k.replace(/^https?:\/\/[^/]+/, '')) || '/'; } catch { /* keep raw */ } }
        return `<tr><th scope="row" class="wrap">${esc(k)}</th><td>${num(r.clicks)}</td><td>${num(r.impressions)}</td><td>${r.position.toFixed(1)}</td></tr>`;
      }).join('')
    }</tbody></table></div>` : '<p class="quiet">No data yet.</p>');
  const chances = fact('gsc.chances') ?? [];
  const maps = fact('gsc.sitemaps') ?? [];
  return [
    `<div class="tiles">${tiles}</div>`,
    gd.length ? '<div class="grid two-even">' + panel('Clicks from Google', chart({ days: gd, series: [{ name: 'Clicks', values: cv }] }), { note: `${day(gd[0])} – ${day(gd.at(-1))}` })
      + panel('Times shown in Google', chart({ days: gd, series: [{ name: 'Times shown', values: iv }] })) + '</div>' : '',
    '<div class="grid two-even">',
    panel('Top searches', table(fact('gsc.queries'), 'Search', false), { note: '28 days' }),
    panel('Top pages', table(fact('gsc.pages'), 'Page', true), { note: '28 days' }),
    '</div>',
    '<div class="grid two">',
    panel('Chances I spotted', chances.length ? `<p class="lede">Searches where Google shows the site often but below the top results. The autopilot reads this list every day.</p>${table(chances, 'Search', false)}` : '<p class="quiet">None yet. They appear once Google shows the site for more searches.</p>'),
    panel('Sitemaps in Search Console', maps.length ? `<ul class="cons">${maps.map((m) => `<li>${status(m.errors ? 'error' : 'ok')}<span class="name">${esc(m.path.replace(/^https?:\/\/[^/]+/, ''))}</span><small>${m.read ? `read ${esc(dateTime(m.read))}` : 'not read yet'} · ${num(m.submitted)} pages${m.errors ? ` · ${m.errors} errors` : ''}</small></li>`).join('')}</ul>` : '<p class="quiet">No sitemap submitted in Search Console yet.</p>'),
    '</div>',
    `<p class="foot">Search Console property ${esc(range?.property ?? '')}. Google's numbers arrive 2–3 days late.</p>`,
  ].join('\n');
}

export function search() {
  const days = serverDays(30);
  const c = crawl(days);
  const site = fact('sitemap');
  const rows = ENGINES.map(([k, name]) => {
    const now7 = sum(c[k].slice(-7)), prev7 = sum(c[k].slice(-14, -7));
    return { name, now7, prev7, change: prev7 >= 20 ? pct(now7, prev7) : null };
  });
  const perDay = rows[0].now7 / 7;
  const years = site && perDay > 0 ? site.total / perDay / 365 : null;
  const pace = !days.length ? '' : perDay === 0
    ? "Google's crawler did not read a single page in the last 7 days."
    : `Google's crawler reads about ${num(perDay)} pages a day. At that pace it needs ${years >= 1 ? `about ${years >= 10 ? num(years) : years.toFixed(1)} years` : `about ${num(site.total / perDay)} days`} to read all ${num(site?.total)} pages once. Bing reads about ${num(rows[1].now7 / 7)} a day.`;
  const table = `<div class="scroll"><table><thead><tr><th scope="col">Search engine</th><th scope="col">Last 7 days</th><th scope="col">7 days before</th><th scope="col">Change</th></tr></thead><tbody>${
    rows.map((r) => `<tr><th scope="row">${r.name}</th><td>${num(r.now7)}</td><td>${num(r.prev7)}</td><td>${r.change == null ? '–' : `<span class="delta ${r.change >= 0 ? 'up' : 'down'}">${r.change >= 0 ? '▲' : '▼'} ${Math.abs(r.change)}%</span>`}</td></tr>`).join('')
  }</tbody></table></div>`;
  const parts = site ? Object.entries(site.parts).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k[0].toUpperCase() + k.slice(1), v]) : [];
  const g = connection('gsc');

  return [
    head('How people find the site on Google', linked('gsc') ? 'From Google Search Console, read four times a day.' : 'Clicks and rankings appear here once Search Console is linked.'),
    linked('gsc') ? gscSection()
      : callout(g?.status === 'warn' ? 'Search Console is almost linked' : 'Google Search Console is not linked yet', `<p>${g?.status === 'warn' ? esc(g.detail) : 'Clicks, times shown, click rate, rankings and top searches all come from Search Console. Until it is linked, this tab shows only what the server can see: how often each search engine comes to read the site.'}</p>`, 'warn'),
    panel('Search engines reading the site', days.length ? `<p class="lede">${esc(pace)}</p>${chart({ days, series: ENGINES.map(([k, name]) => ({ name, values: c[k] })) })}` : '<p class="quiet">No numbers yet.</p>', { note: 'pages read per day' }),
    '<div class="grid two">',
    panel('Last 7 days against the week before', days.length ? table : '<p class="quiet">No numbers yet.</p>'),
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

const STATUS = { building: ['off', 'being built'], held: ['error', 'held back'], shipped: ['ok', 'shipped'], undone: ['error', 'undone'] };
const VERDICT = { keep: 'keep', undo: 'undo', unclear: 'too early to tell' };
const json = (s, fallback) => { try { return JSON.parse(s ?? 'null') ?? fallback; } catch { return fallback; } };

function shotsBlock(c) {
  const s = json(c.shots, null);
  if (!s) return '';
  const first = json(c.pages, ['/'])[0];
  const pick = (list, view) => (list ?? []).find((x) => x.view === view && x.file && x.path === first);
  const fig = (x, label) => (x
    ? `<figure><figcaption>${label}</figcaption><a href="/shot/${c.id}/${x.file}" target="_blank" rel="noopener"><img src="/shot/${c.id}/${x.file}" alt="${esc(label)}" loading="lazy"></a></figure>`
    : `<figure class="none"><figcaption>${label}</figcaption><p>no picture${label.startsWith('Before') ? ' (new page)' : ''}</p></figure>`);
  return `<div class="shots">
    <div class="pair">${fig(pick(s.before, 'desktop'), 'Before · desktop')}${fig(pick(s.after, 'desktop'), 'After · desktop')}</div>
    <div class="pair phone">${fig(pick(s.before, 'phone'), 'Before · phone')}${fig(pick(s.after, 'phone'), 'After · phone')}</div>
  </div>`;
}

function card(c, open) {
  const [st, word] = STATUS[c.status] ?? ['off', c.status];
  const files = json(c.files, []);
  const pages = json(c.pages, []);
  const undoing = pendingRequest('undo', String(c.id));
  const actions = c.status === 'shipped'
    ? (undoing ? '<span class="quiet">Undo requested; it takes a few minutes.</span>' : button('undo', 'Undo this change', { arg: String(c.id), back: '/changes' }))
    : '';
  const measure = c.verdict
    ? `<div class="result ${esc(c.verdict)}"><strong>After 7 days: ${esc(VERDICT[c.verdict] ?? c.verdict)}</strong><span>${esc(c.result)}</span></div>`
    : c.status === 'shipped' ? `<p class="quiet">The result is measured 7 days after shipping, on ${esc(day(new Date(Date.parse(c.shipped_at) + 7 * 864e5).toISOString().slice(0, 10)))}.</p>` : '';
  return `<details class="change"${open ? ' open' : ''}>
  <summary><span class="cid">#${c.id}</span><span class="ctitle">${esc(c.title)}</span><span class="cmeta">${status(st)} ${esc(word)}${c.shipped_at ? ` ${esc(dateTime(c.shipped_at))}` : ''}${c.size ? ` · ${esc(c.size)}` : ''}</span></summary>
  <div class="cbody">
    ${shotsBlock(c)}
    <div class="grid two-even">
      <div><h3>Why I did it</h3><p>${esc(c.why)}</p></div>
      <div><h3>What I changed</h3><p>${esc(c.what)}</p><p class="quiet">${files.length} file${files.length === 1 ? '' : 's'}${c.commit_sha ? ` · <a href="https://github.com/ahmadali507/punjabi-net/commit/${esc(c.commit_sha)}" target="_blank" rel="noopener">see the code</a>` : ''}${pages.length ? ` · ${pages.map((p) => `<a href="https://punjabii.net${esc(p)}" target="_blank" rel="noopener">${esc(p)}</a>`).join(', ')}` : ''}</p></div>
    </div>
    ${measure}
    ${actions ? `<div class="actions">${actions}</div>` : ''}
  </div>
</details>`;
}

export function changes() {
  const rows = db.prepare('select * from change order by id desc limit 60').all();
  const b = fact('backlog');
  const counts = Object.fromEntries(db.prepare('select status, count(*) n from change group by status').all().map((r) => [r.status, r.n]));
  const running = db.prepare("select 1 from autorun where status = 'running'").get();
  return [
    head('Changes I made to the website', 'Every change has before and after pictures, the reason, and an undo.'),
    rows.length ? `<p class="lede">${rows.length} so far: ${num(counts.shipped ?? 0)} live, ${num(counts.undone ?? 0)} undone, ${num(counts.held ?? 0)} held back.</p>${rows.map((c, i) => card(c, i === 0)).join('\n')}`
      : callout(running ? 'The first run is going on now' : 'No autopilot changes yet', '<p>Each change appears here as a card with the screenshots, why I made it, what I touched, and the result after seven days.</p>'),
    b?.count ? panel(`Not on the live site yet (${b.count})`, `<ol class="log">${b.items.slice(0, 12).map((i) => `<li><time>${day(i.date)}</time><span>${esc(i.subject)}</span></li>`).join('')}</ol>`) : '',
  ].join('\n');
}

const STEPS = [
  ['Collect', 'Pull the search, visitor and site numbers.'],
  ['Think', 'Read the numbers and the result of every past change. Pick the one change most likely to help.'],
  ['Build', 'Write the code on a separate copy. Run the tests and a full build.'],
  ['Capture', 'Take before and after screenshots, on a desktop and a phone.'],
  ['Ship', 'Publish to the live site, small changes and big ones alike. Check the live pages load.'],
  ['Measure', 'Seven days later compare the numbers. Keep the change, or undo it if it hurt.'],
];
const NEVER = ["Change a poet's words or any text in the archive", 'Add a poet who is not in the public domain', 'Pass 20,000 files', 'Add a new outside service or dependency'];
const ALWAYS = ['Tests and the build pass before anything ships', 'Every change has a one-tap undo', 'At most one change a day', 'A change that hurts the numbers is undone'];

export function autopilot() {
  const runs = db.prepare('select * from autorun order by id desc limit 12').all();
  const cons = connections();
  const paused = fact('autopilot.state', 'on') === 'paused';
  const running = runs.find((r) => r.status === 'running');
  const pend = ['pause', 'resume', 'run'].map((a) => pendingRequest(a)).find(Boolean);
  const controls = `<div class="controls">
    <p><strong>${paused ? 'Paused.' : 'On.'}</strong> ${paused ? 'No changes are made until you switch it back on.' : 'Runs every day at 06:30 PKT (01:30 UTC).'}${running ? ' A run is going on now.' : ''}</p>
    <div class="actions">${pend ? '<span class="quiet">Request received; it takes effect within 5 minutes.</span>'
      : `${paused ? button('resume', 'Switch on', { cls: 'primary' }) : button('pause', 'Pause')}${!paused && !running ? button('run', 'Run now') : ''}`}</div>
  </div>`;
  const runRow = (r) => `<li><time>${esc(dateTime(r.started_at))}</time><span>${status(r.status === 'ok' ? 'ok' : r.status === 'failed' ? 'error' : 'off')} ${esc(r.status === 'running' ? 'running now…' : r.summary ?? r.status)}</span></li>`;
  return [
    head('How the site improves itself', 'Once a day, on this server, with nobody at the keyboard.'),
    controls,
    `<ol class="steps">${STEPS.map(([t, d], i) => `<li><b>${i + 1}</b><h3>${t}</h3><p>${d}</p></li>`).join('')}</ol>`,
    '<div class="grid three">',
    panel('Rules I never break', `<ul class="rules">${NEVER.map((r) => `<li class="no"><b aria-hidden="true">✕</b><span><span class="sr">Never: </span>${esc(r)}</span></li>`).join('')}${ALWAYS.map((r) => `<li class="yes"><b aria-hidden="true">✓</b><span>${esc(r)}</span></li>`).join('')}</ul>`),
    panel('Connections', `<ul class="cons">${cons.map((c) => `<li>${status(c.status)}<span class="name">${esc(c.label)}</span><small>${esc(c.detail)}</small></li>`).join('')}</ul>`),
    panel('Run log', runs.length ? `<ol class="log">${runs.map(runRow).join('')}</ol>` : '<p class="quiet">No runs yet.</p>', { note: `times in ${ZONE_LABEL}` }),
    '</div>',
  ].join('\n');
}

export const lastSync = () => db.prepare("select finished_at t from run where finished_at is not null order by id desc limit 1").get()?.t ?? null;
export { time };
