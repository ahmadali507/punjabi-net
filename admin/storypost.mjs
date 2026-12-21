/**
 * Queue a finished story reel as a post and (with --now) publish it to YouTube and Instagram.
 * node storypost.mjs video.mp4 '{"title":"…","caption":"…","link":"…","tags":[…]}' [--now | --at <ISO time> | --queue | --draft]
 * --queue: the next story turn in the alternating schedule; --at: a fixed time the owner chose; --draft: waits for
 * the owner's approval in the dashboard.
 * Story reels run alongside the daily song reels: they are marked note='story'.
 */
import { copyFileSync } from 'node:fs';
import { db, now } from './db.mjs';
import { update, ensureDir, mediaPath } from './posts.mjs';
import { publishPost } from './postpublish.mjs';

const [file, metaJson, flag, at] = process.argv.slice(2);
const meta = JSON.parse(metaJson);
const r = db.prepare("insert into post (created_at, poem, title, poet, poet_pa, poet_en, note) values (?,?,?,?,?,?, 'story')")
  .run(now(), '', meta.title, 'story', '', meta.teller ?? 'Punjabi folk tale');
const id = Number(r.lastInsertRowid);
ensureDir(id);
copyFileSync(file, mediaPath(id, 'video.mp4'));
update(id, { video: 'video.mp4', caption: meta.caption, script: JSON.stringify({ link: meta.link, tags: meta.tags }), status: flag === '--draft' ? 'draft' : 'scheduled', ...(flag === '--at' ? { post_at: new Date(at).toISOString() } : {}) });
console.log('post', id);
if (flag === '--now') {
  update(id, { status: 'publishing', busy_since: now() });
  const res = await publishPost(id, { force: true });
  update(id, { busy_since: null });
  console.log(JSON.stringify(res, null, 1));
}
process.exit(0);
