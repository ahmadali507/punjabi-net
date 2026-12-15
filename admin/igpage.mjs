/** The Instagram part of the Social tab, in plain words. */
import { db, fact, series, connection, lastDays } from './db.mjs';
import { esc, num, day, dateTime, sum, panel, tile, chart, rankTable, callout, stack } from './ui.mjs';
import { sectionHead } from './searchpage.mjs';

const TYPE = { REEL: 'Reel', IMAGE: 'Photo', CAROUSEL_ALBUM: 'Carousel', VIDEO: 'Video' };
const rate = (a, b) => (b ? `${((a / b) * 100).toFixed(1)}%` : '–');

export function instagramSection() {
  const c = connection('instagram');
  if (c?.status !== 'ok') return '';
  const acc = fact('ig.account') ?? {}, media = fact('ig.media') ?? [], aud = fact('ig.audience') ?? {}, comments = fact('ig.comments') ?? [], quota = fact('ig.quota');
  const days = lastDays(14);
  const get = (k) => series('ig', k, days);
  const reach = get('reach'), views = get('views'), visits = get('profile_views'), eng = get('accounts_engaged');
  const fdays = db.prepare("select distinct day from metric where source = 'ig' and key = 'followers' order by day").all().map((r) => r.day);
  const followers = series('ig', 'followers', fdays);
  const week = (a) => sum(a.slice(-7));
  const posts = [...media].sort((a, b) => (b.views ?? 0) - (a.views ?? 0));
  const best = posts[0];
  const likes = sum(media.map((m) => m.likes)), reachAll = sum(media.map((m) => m.reach ?? 0));
  const lines = [
    ['', `<b>@${esc(acc.username)}</b> has <b>${num(acc.followers)} follower${acc.followers === 1 ? '' : 's'}</b> and ${num(acc.posts)} post${acc.posts === 1 ? '' : 's'}.`],
    ['', `In the last 7 days the posts were seen <b>${num(week(views))} times</b> by <b>${num(week(reach))} different account${week(reach) === 1 ? "" : "s"}</b>, and the profile was visited ${num(week(visits))} times.`],
    best && (best.views ?? 0) > 0 ? ['good', `The most-seen post is <b>${esc(TYPE[best.type] ?? best.type)}</b> from ${esc(day(best.at.slice(0, 10)))}: ${num(best.views)} views, ${num(best.likes)} likes.`] : null,
    !Object.keys(aud).length ? ['', 'Instagram shows where followers live and their ages only after 100 followers, so that part appears on its own later.'] : null,
  ].filter(Boolean);
  const tiles = [
    tile({ label: 'Followers', value: num(acc.followers), sub: 'people following the account', spark: followers.length > 1 ? followers : null }),
    tile({ label: 'Views · 7 days', value: num(week(views)), sub: 'times posts were seen', spark: views }),
    tile({ label: 'Accounts reached · 7 days', value: num(week(reach)), sub: 'different people who saw a post', spark: reach }),
    tile({ label: 'Profile visits · 7 days', value: num(week(visits)), sub: 'people who opened the profile', spark: visits }),
  ].join('');
  const cols = [
    { label: 'Post', html: (m) => `<a href="${esc(m.link)}" target="_blank" rel="noopener">${esc(TYPE[m.type] ?? m.type)} · ${esc(day(m.at.slice(0, 10)))}</a><br><small>${esc((m.caption || '(no caption)').slice(0, 70))}</small>`, get: (m) => m.link },
    { label: 'Views', get: (m) => m.views ?? 0, bar: true },
    { label: 'Reached', get: (m) => m.reach ?? 0 },
    { label: 'Likes', get: (m) => m.likes },
    { label: 'Comments', get: (m) => m.comments },
    { label: 'Saved', get: (m) => m.saved ?? 0 },
    { label: 'Shared', get: (m) => m.shares ?? 0 },
    { label: 'Interaction rate', get: (m) => rate((m.likes ?? 0) + (m.comments ?? 0) + (m.saved ?? 0) + (m.shares ?? 0), m.reach) },
  ];
  const audPanels = Object.keys(aud).length
    ? `<div class="grid two-even">${[['country', 'Followers by country'], ['city', 'Followers by city'], ['age', 'Followers by age'], ['gender', 'Followers by gender']].filter(([k]) => aud[k]).map(([k, t]) => panel(t, rankTable(aud[k], [{ label: k, get: (x) => x.key }, { label: 'Followers', get: (x) => x.value, bar: true }]))).join('')}</div>` : '';
  const cm = comments.length ? `<ul class="plain">${comments.slice(0, 10).map((x) => `<li><b>${esc(x.user)}</b> <small>${esc(dateTime(x.at))}</small><br>${esc(x.text)}</li>`).join('')}</ul>` : '<p class="quiet">No comments yet.</p>';
  return [
    sectionHead('Instagram', `@${acc.username}. Read through Instagram's official stats service, refreshed four times a day.`),
    `<ul class="plain">${lines.map(([cls, html]) => `<li class="${cls}">${html}</li>`).join('')}</ul>`,
    `<div class="tiles">${tiles}</div>`,
    `<div class="grid two-even">${panel('Views per day', chart({ days, series: [{ name: 'Views', values: views }] }))}${panel('Accounts reached per day', chart({ days, series: [{ name: 'Reached', values: reach }] }))}${panel('Profile visits per day', chart({ days, series: [{ name: 'Visits', values: visits }] }))}${panel('Accounts that liked, commented, saved or shared', chart({ days, series: [{ name: 'Engaged', values: eng }] }))}</div>`,
    followers.length > 1 ? panel('Followers over time', chart({ days: fdays, series: [{ name: 'Followers', values: followers }] })) : '',
    panel('Every post', rankTable(posts, cols, { empty: 'No posts yet.', limit: 30 })),
    audPanels,
    panel('Latest comments', cm),
    quota ? `<p class="foot">Posting allowance today: ${num(quota.used)} of ${num(quota.total)} used.</p>` : '',
  ].join('\n');
}
