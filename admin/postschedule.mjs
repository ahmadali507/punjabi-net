/**
 * The evening posting window (owner rule 2026-12-19), Pakistan time:
 * 6–7 pm for four days, then 8–9 pm for four days, then 10–11 pm for four days, then back to 6–7 pm.
 * Each posting day the reel goes out at a different minute inside that hour.
 * Cadence (owner, 2026-12-21): one reel every two days, the two kinds taking turns — a sung kalam, then a narrated
 * folk tale, then a sung kalam… (counted from 23 Dec 2026). A post with its own time (post_at) goes out then instead.
 * Run every 5 minutes through the evening by pn-post-schedule.timer. Nothing is posted that the owner has not approved.
 */
import { db, now, addEvent, fact, setFact } from './db.mjs';
import { update, waitHours, hasVideo, reelKind } from './posts.mjs';
import { publishPost } from './postpublish.mjs';

const PKT = 5 * 36e5;              // Pakistan is UTC+5 all year
const CYCLE_START = Date.UTC(2026, 11, 19); // 19 Dec 2026: first day of a 6 pm block
const STARTS = [18, 20, 22];       // the window's first hour, moving 2 h every 4 days
export const EVERY_DAYS = 2;       // one reel every two days
const CADENCE_FROM = '2026-12-23'; // posts before this day ran daily and do not count for the gap
const pktDay = (iso) => new Date(Date.parse(iso) + PKT).toISOString().slice(0, 10);
const dayDiff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

/** The last reel posted, and which kind comes next. */
export function lastPosted() {
  return db.prepare("select * from post where status = 'posted' order by posted_at desc limit 1").get() ?? null;
}
export function nextKind() {
  const last = lastPosted();
  return reelKind(last) === 'story' ? 'song' : 'story';
}

/** The next posting turns from today: [{ day, kind, at, post? }]. Pinned posts take their own day. */
/** `also`: a post not approved yet, counted as if it were, to tell the owner when it would go out. */
export function upcoming(n = 4, t = Date.now(), also = null) {
  const queue = db.prepare("select * from post where status = 'scheduled' or id = ? order by id").all(also ?? -1).filter((p) => p.video && hasVideo(p.id));
  const pinned = queue.filter((p) => p.post_at).sort((a, b) => a.post_at.localeCompare(b.post_at));
  const free = queue.filter((p) => !p.post_at);
  const last = lastPosted();
  let kind = reelKind(last) === 'story' ? 'song' : 'story';
  let lastDay = last ? pktDay(last.posted_at) : null;
  const out = [];
  for (let d = 0; out.length < n && d < 60; d++) {
    const w = windowFor(t + d * 864e5);
    const pin = pinned.find((p) => pktDay(p.post_at) === w.day);
    if (pin) { out.push({ day: w.day, kind: reelKind(pin), at: Date.parse(pin.post_at), post: pin, pinned: true }); kind = reelKind(pin) === 'story' ? 'song' : 'story'; lastDay = w.day; continue; }
    if (d === 0 && (lastDay === w.day || t >= w.to)) continue; // already posted today, or today's window has closed
    if (lastDay && lastDay >= CADENCE_FROM && dayDiff(lastDay, w.day) < EVERY_DAYS) continue;
    if (lastDay && w.day < CADENCE_FROM && dayDiff(lastDay, w.day) < 1) continue;
    const i = free.findIndex((p) => reelKind(p) === kind);
    const post = i >= 0 ? free.splice(i, 1)[0] : null;
    out.push({ day: w.day, kind, at: w.at, post });
    kind = kind === 'story' ? 'song' : 'story'; lastDay = w.day;
  }
  return out;
}

/** Today's window in Pakistan time, as UTC milliseconds: { day, from, to, at } (at: today's chosen minute). */
export function windowFor(t = Date.now()) {
  const local = t + PKT;
  const dayStart = Math.floor(local / 864e5) * 864e5;
  const days = Math.floor((dayStart - CYCLE_START) / 864e5);
  const hour = STARTS[(((Math.floor(days / 4)) % STARTS.length) + STARTS.length) % STARTS.length];
  const from = dayStart + hour * 36e5 - PKT;
  let h = 2166136261;              // a steady pick of minute for the day (0–49), so a retry keeps the same time
  for (const c of String(days)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const minute = (h >>> 0) % 50;
  return { day: new Date(dayStart).toISOString().slice(0, 10), dayFrom: dayStart - PKT, from, to: from + 36e5, at: from + minute * 6e4 };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const t = Date.now();
  const fmt = (x) => new Date(x + PKT).toISOString().slice(11, 16);
  const turn = upcoming(1, t)[0];
  const w = windowFor(t);
  if (!turn || turn.day !== w.day) { console.log(`not a posting day (${w.day}); next: ${turn?.day} ${turn?.kind}`); process.exit(0); }
  const to = turn.pinned ? turn.at + 3 * 36e5 : w.to;
  if (t < turn.at || t >= to) { console.log(`outside today's slot (${w.day}, ${fmt(turn.at)} PKT, ${turn.kind})`); process.exit(0); }
  const next = turn.post;
  if (!next) {
    if (fact(`post.missing.${w.day}`, null) == null) { setFact(`post.missing.${w.day}`, turn.kind); addEvent('post', `No ${turn.kind === 'story' ? 'folk-tale' : 'sung kalam'} reel was ready for today's turn; nothing posted.`); }
    console.log(`no ${turn.kind} reel ready`); process.exit(0);
  }
  if (!turn.pinned && waitHours() > 0) { console.log(`last post too recent, ${waitHours().toFixed(1)} h to go`); process.exit(0); }
  update(next.id, { status: 'publishing', busy_since: now(), error: null });
  try {
    const r = await publishPost(next.id, turn.pinned ? { force: true } : {});
    update(next.id, { busy_since: null });
    console.log(r.done ? 'posted' : `not finished: ${r.errors.join(' | ')}`, next.id);
  } catch (e) {
    update(next.id, { status: 'failed', error: String(e.message).slice(0, 400), busy_since: null });
    addEvent('post', `Evening post failed: “${next.title}”`);
    console.error(e);
  }
  process.exit(0);
}
