/**
 * Publishes a rendered post: YouTube Short (resumable upload, official API) and Instagram Reel (official API,
 * which fetches the video from a short-lived private link on this server). Each platform is done once; a retry
 * skips the one that already worked. The media is deleted when every chosen platform is done.
 */
import { readFileSync, statSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { setFact, db, now, addEvent } from './db.mjs';
import { ADMIN_HOST } from './config.mjs';
import * as yt from './yt.mjs';
import * as ig from './ig.mjs';
import { needsYouTubeCut, renderYouTubeCut } from './postrender.mjs';
import { currentName, get, update, json, mediaPath, deleteMedia, suggestCaption, youtubeTitle, waitHours } from './posts.mjs';

const IG_ID = '17841424496735616';

async function toYouTube(p, caption) {
  // The same sung reel as Instagram (owner 2026-12-21). needsYouTubeCut() is false now; kept for a symphony-only post.
  let file = mediaPath(p.id, 'video.mp4');
  if (needsYouTubeCut(p)) {
    file = mediaPath(p.id, 'video-yt.mp4');
    if (!existsSync(file)) await renderYouTubeCut(p.id);
    caption = suggestCaption({ ...p, note: 'symphony' });
  }
  const body = readFileSync(file);
  // A story reel (note 'story', 2026-12-21): a narrated folk tale; its title is set on the post and it links to the qissa.
  const story = p.note === 'story' ? json(p.script, {}) : null;
  const meta = {
    snippet: story ? {
      title: `${p.title} #Shorts`.slice(0, 100),
      description: `${caption}\n\n${story.link ? `Read the full qissa: ${story.link}\n\n` : ''}#Shorts #Punjabi #PunjabiFolklore`,
      tags: ['Punjabi folk tale', 'Punjabi qissa', ...(story.tags ?? []), 'Shorts'], categoryId: '24', defaultLanguage: 'ur',
    } : {
      title: youtubeTitle(p),
      description: `${caption}\n\nRead the full poem: https://punjabii.net/poems/${currentName(p.poem)}\n\n#Shorts #Punjabi #PunjabiPoetry`,
      tags: ['Punjabi poetry', 'Sufi kalam', p.poet_en, 'Shorts'], categoryId: '10', defaultLanguage: 'pa',
    },
    status: { privacyStatus: 'public', selfDeclaredMadeForKids: false, embeddable: true },
  };
  const start = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
    method: 'POST',
    headers: { Authorization: `Bearer ${await yt.accessToken()}`, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'video/mp4', 'X-Upload-Content-Length': String(body.length) },
    body: JSON.stringify(meta), signal: AbortSignal.timeout(30_000),
  });
  if (!start.ok) throw new Error(`YouTube upload refused: ${(await start.text()).slice(0, 240)}`);
  const put = await fetch(start.headers.get('location'), { method: 'PUT', headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(body.length) }, body, signal: AbortSignal.timeout(600_000) });
  const j = await put.json();
  if (!j.id) throw new Error(`YouTube upload failed: ${JSON.stringify(j).slice(0, 240)}`);
  return { id: j.id, url: `https://www.youtube.com/shorts/${j.id}`, privacy: j.status?.privacyStatus ?? 'unknown' };
}

async function toInstagram(p, caption) {
  const token = randomBytes(24).toString('hex');
  setFact(`post.link.${token}`, { id: p.id, exp: Date.now() + 40 * 60_000 });
  try {
    const url = `https://${ADMIN_HOST}/m/${token}.mp4`;
    const c = await ig.post(`${IG_ID}/media`, { media_type: 'REELS', video_url: url, caption, share_to_feed: 'true' });
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 5000));
      const s = await ig.get(c.id, { fields: 'status_code,status' });
      if (s.status_code === 'FINISHED') break;
      if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error(`Instagram could not process the video: ${s.status ?? s.status_code}`);
      if (i === 59) throw new Error('Instagram took too long to process the video.');
    }
    const pub = await ig.post(`${IG_ID}/media_publish`, { creation_id: c.id });
    const m = await ig.get(pub.id, { fields: 'permalink' }).catch(() => ({}));
    return { id: pub.id, url: m.permalink ?? null };
  } finally {
    db.prepare('delete from fact where key = ?').run(`post.link.${token}`);
  }
}

export async function publishPost(id, { force = false } = {}) {
  const p = get(id);
  if (!p?.video) throw new Error('Render the video first.');
  const wait = waitHours();
  if (wait > 0 && !force) throw new Error(`One post a day: the last one went out recently. Try again in ${wait.toFixed(1)} hours.`);
  const platforms = json(p.platforms, []);
  const caption = p.caption || suggestCaption(p);
  const results = json(p.results, {});
  const errors = [];
  for (const [name, fn] of [['youtube', toYouTube], ['instagram', toInstagram]]) {
    if (!platforms.includes(name) || results[name]?.id) continue;
    try { results[name] = await fn(p, caption); update(id, { results: JSON.stringify(results) }); }
    catch (e) { errors.push(`${name}: ${e.message}`); }
  }
  const done = platforms.every((n) => results[n]?.id);
  if (done) {
    update(id, { status: 'posted', posted_at: now(), error: null, results: JSON.stringify(results) });
    deleteMedia(id);
    addEvent('post', `Posted “${p.title}” (${platforms.join(' + ')})`);
  } else {
    update(id, { status: 'failed', error: errors.join(' | ') || 'Something did not finish.' });
  }
  return { done, results, errors };
}
