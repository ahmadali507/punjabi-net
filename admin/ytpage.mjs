/** The YouTube part of the Social tab, in plain words. */
import { db, fact, series, connection, lastDays } from './db.mjs';
import { esc, num, day, sum, panel, tile, chart, rankTable, stack } from './ui.mjs';
import { sectionHead } from './searchpage.mjs';

const SOURCE = { YT_CHANNEL: 'Your channel page', PLAYLIST: 'Playlists', SUBSCRIBER: 'Subscriber feed', NOTIFICATION: 'Notifications', YT_SEARCH: 'YouTube search', SHORTS: 'Shorts feed', EXT_URL: 'Links from other sites', RELATED_VIDEO: 'Suggested videos', YT_OTHER_PAGE: 'Other YouTube pages', NO_LINK_OTHER: 'Direct or unknown', NO_LINK_EMBEDDED: 'Embedded players', ADVERTISING: 'Ads', CAMPAIGN_CARD: 'Cards', END_SCREEN: 'End screens', HASHTAGS: 'Hashtag pages', YT_CHANNEL_PAGE: 'Channel page' };
const SURFACE = { shorts: 'Shorts', videoOnDemand: 'Regular videos', liveStream: 'Live', storys: 'Stories' };
const DEVICE = { MOBILE: 'Phone', DESKTOP: 'Computer', TABLET: 'Tablet', TV: 'TV', GAME_CONSOLE: 'Game console' };
const COUNTRY = new Intl.DisplayNames('en', { type: 'region' });
const mins = (m) => (m >= 120 ? `${num(m / 60)} hours` : `${num(m)} min`);
const sec = (s) => (s >= 60 ? `${Math.floor(s / 60)}m ${Math.round(s % 60)}s` : `${Math.round(s)}s`);

export function youtubeSection() {
  const c = connection('youtube');
  if (c?.status !== 'ok') return '';
  const ch = fact('yt.channel') ?? {}, videos = fact('yt.videos') ?? [];
  const days = lastDays(28);
  const get = (k) => series('yt', k, days);
  const views = get('views'), minutes = get('minutes'), gained = get('subs_gained'), lost = get('subs_lost'), likes = get('likes');
  const sdays = db.prepare("select distinct day from metric where source = 'yt' and key = 'subscribers' order by day").all().map((r) => r.day);
  const subs = series('yt', 'subscribers', sdays);
  const net = gained.map((g, i) => (g == null ? null : g - (lost[i] ?? 0)));
  const watchAvg = (() => { const v = sum(views); return v ? (sum(minutes) * 60) / v : 0; })();
  const shorts = videos.filter((v) => v.short && v.privacy === 'public'), longs = videos.filter((v) => !v.short && v.privacy === 'public');
  const top = [...videos].sort((a, b) => b.views - a.views)[0];
  const lines = [
    ['', `<b>${esc(ch.title)}</b> has <b>${num(ch.subscribers)} subscribers</b>, ${num(ch.videos)} videos and ${num(ch.views)} views in all.`],
    ['', `In the last 28 days the channel got <b>${num(sum(views))} views</b> and <b>${mins(sum(minutes))}</b> of watch time, with ${num(sum(gained))} new subscribers.`],
    top ? ['', `The video with the most views overall is <b>“${esc(top.title)}”</b> (${num(top.views)} views).`] : null,
    shorts.length ? ['', `${num(shorts.length)} of the videos are Shorts, which is the format we post from now on.`] : null,
  ].filter(Boolean);
  const tiles = [
    tile({ label: 'Subscribers', value: num(ch.subscribers), sub: 'people subscribed', spark: subs.length > 1 ? subs : null }),
    tile({ label: 'Views · 28 days', value: num(sum(views)), sub: 'times videos were watched', spark: views }),
    tile({ label: 'Watch time · 28 days', value: mins(sum(minutes)), sub: `about ${sec(watchAvg)} per view`, spark: minutes }),
    tile({ label: 'New subscribers · 28 days', value: num(sum(gained)), sub: `${num(sum(lost))} left`, spark: gained }),
  ].join('');
  const cols = [
    { label: 'Video', html: (v) => `<a href="https://www.youtube.com/${v.short ? 'shorts/' : 'watch?v='}${esc(v.id)}" target="_blank" rel="noopener">${esc(v.title)}</a><br><small>${v.short ? 'Short' : 'Video'} · ${esc(day(v.at.slice(0, 10)))}${v.privacy !== 'public' ? ` · ${esc(v.privacy)}` : ''}</small>`, get: (v) => v.title },
    { label: 'Views', get: (v) => v.views, bar: true },
    { label: 'Likes', get: (v) => v.likes },
    { label: 'Comments', get: (v) => v.comments },
    { label: 'Watched on average', get: (v) => (v.avg_pct != null ? `${Math.round(v.avg_pct)}%` : '–') },
    { label: 'New subscribers', get: (v) => v.subs ?? 0 },
  ];
  const list = (key, map, label) => rankTable((fact(`yt.${key}`) ?? []).filter((x) => x.views > 0), [{ label, get: (x) => (map ? map(x.key) : x.key) }, { label: 'Views', get: (x) => x.views, bar: true }, { label: 'Watch time', get: (x) => mins(x.minutes) }], { empty: 'Nothing yet.', limit: 10 });
  const demo = fact('yt.demo') ?? [];
  return [
    sectionHead('YouTube', `${ch.title}${ch.handle ? ` (${ch.handle})` : ''}. Read through YouTube's official stats service, refreshed four times a day.`),
    `<ul class="plain">${lines.map(([cls, html]) => `<li class="${cls}">${html}</li>`).join('')}</ul>`,
    `<div class="tiles">${tiles}</div>`,
    `<div class="grid two-even">${panel('Views per day', chart({ days, series: [{ name: 'Views', values: views }] }))}${panel('Watch time per day (minutes)', chart({ days, series: [{ name: 'Minutes', values: minutes }] }))}${panel('New subscribers per day', chart({ days, series: [{ name: 'Gained', values: gained }, { name: 'Lost', values: lost }] }))}${panel('Likes per day', chart({ days, series: [{ name: 'Likes', values: likes }] }))}</div>`,
    subs.length > 1 ? panel('Subscribers over time', chart({ days: sdays, series: [{ name: 'Subscribers', values: subs }] })) : '',
    panel('Every video', rankTable(videos, cols, { empty: 'No videos yet.', limit: 30 })),
    `<div class="grid two-even">${panel('Where viewers find the videos', list('sources', (k) => SOURCE[k] ?? k.replace(/_/g, ' ').toLowerCase(), 'Source'))}${panel('Shorts or regular videos', list('surfaces', (k) => SURFACE[k] ?? k, 'Kind'))}${panel('Countries', list('countries', (k) => { try { return COUNTRY.of(k) ?? k; } catch { return k; } }, 'Country'))}${panel('Devices', list('devices', (k) => DEVICE[k] ?? k, 'Device'))}</div>`,
    demo.length ? panel('Who watches', rankTable([...demo].sort((a, b) => b.pct - a.pct), [{ label: 'Age and gender', get: (x) => `${x.age.replace('age', '').replace('-', '–')} · ${x.gender}` }, { label: 'Share of viewers', get: (x) => x.pct, fmt: (v) => `${v.toFixed(1)}%`, bar: true }], { limit: 12 })) : '',
    `<p class="foot">Numbers from YouTube arrive a day or two late. Age, gender and country appear once enough people have watched.</p>`,
  ].join('\n');
}
