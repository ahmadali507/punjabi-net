/**
 * The evening posting window (owner rule 2026-12-19), Pakistan time:
 * 6–7 pm for four days, then 8–9 pm for four days, then 10–11 pm for four days, then back to 6–7 pm.
 * Each day the post goes out at a different minute inside that hour. One post a day, oldest approved first.
 * Run every 5 minutes through the evening by pn-post-schedule.timer. Nothing is posted that the owner has not approved.
 */
import { db, now, addEvent } from './db.mjs';
import { update, waitHours, hasVideo } from './posts.mjs';
import { publishPost } from './postpublish.mjs';

const PKT = 5 * 36e5;              // Pakistan is UTC+5 all year
const CYCLE_START = Date.UTC(2026, 11, 19); // 19 Dec 2026: first day of a 6 pm block
const STARTS = [18, 20, 22];       // the window's first hour, moving 2 h every 4 days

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
  const w = windowFor();
  const t = Date.now();
  const fmt = (x) => new Date(x + PKT).toISOString().slice(11, 16);
  if (t < w.at || t >= w.to) { console.log(`outside today's slot (${w.day}, ${fmt(w.at)} PKT, window ${fmt(w.from)}–${fmt(w.to)})`); process.exit(0); }
  const today = db.prepare("select count(*) n from post where status = 'posted' and posted_at >= ?").get(new Date(w.dayFrom).toISOString()).n;
  if (today) { console.log('already posted today'); process.exit(0); }
  const next = db.prepare("select * from post where status = 'scheduled' order by id").all().find((p) => p.video && hasVideo(p.id));
  if (!next) { console.log('no approved video waiting'); process.exit(0); }
  if (waitHours() > 0) { console.log(`last post too recent, ${waitHours().toFixed(1)} h to go`); process.exit(0); }
  update(next.id, { status: 'publishing', busy_since: now(), error: null });
  try {
    const r = await publishPost(next.id);
    update(next.id, { busy_since: null });
    console.log(r.done ? 'posted' : `not finished: ${r.errors.join(' | ')}`, next.id);
  } catch (e) {
    update(next.id, { status: 'failed', error: String(e.message).slice(0, 400), busy_since: null });
    addEvent('post', `Evening post failed: “${next.title}”`);
    console.error(e);
  }
  process.exit(0);
}
