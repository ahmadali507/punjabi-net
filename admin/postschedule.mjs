/**
 * The daily 3 pm (PKT) slot: posts the oldest approved ("scheduled") video, if the one-a-day gap allows.
 * Run by pn-post-schedule.timer. Nothing is posted that the owner has not approved.
 */
import { db, now, addEvent } from './db.mjs';
import { update, waitHours, hasVideo } from './posts.mjs';
import { publishPost } from './postpublish.mjs';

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
  addEvent('post', `3 pm post failed: “${next.title}”`);
  console.error(e);
}
process.exit(0);
