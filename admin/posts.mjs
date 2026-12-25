/**
 * The posting queue: one short video a day for YouTube Shorts and Instagram Reels.
 * A post goes: draft (a poem picked) -> audio uploaded -> lines timed -> rendered -> approved -> posted.
 * The video and the audio live on the VPS only until the post is live, then they are deleted.
 */
import { readFileSync, mkdirSync, rmSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import { parse } from 'yaml';
import { db, now } from './db.mjs';
import { DATA, REPO } from './config.mjs';

db.exec(`create table if not exists post (
  id integer primary key, created_at text, poem text, title text, poet text, poet_pa text, poet_en text,
  singer text default '', caption text default '', status text default 'draft',
  audio text, audio_secs real, a_from real default 0, a_to real, timings text,
  video text, video_secs real, platforms text default '["youtube","instagram"]',
  results text, error text, posted_at text, busy_since text, note text)`);

try { db.exec('alter table post add column tap integer default 0'); } catch { /* already there */ }
// When the closing card comes in (seconds into the video); null: 3 s before the end.
try { db.exec('alter table post add column card_at real'); } catch { /* already there */ }
// The words as the singer sings them, one entry per poem line (null: the poem's own words). Owner rule 2026-12-17:
// when the singing differs from the poem, the reel shows what is sung; the archive poem itself is never changed.
try { db.exec('alter table post add column sung text'); } catch { /* already there */ }

// A reel that follows the singer's own order (refrains, repeats, verses out of order): JSON
// [{ t, text, verse, refrain }] with t in seconds from the start of the video, text as sung.
try { db.exec('alter table post add column script text'); } catch { /* already there */ }
// The reel's opening line at the top (2026-12-21 format); empty means "<poet> wrote this N years ago".
try { db.exec('alter table post add column hook text'); } catch { /* already there */ }
// A fixed posting time chosen by the owner (UTC ISO), overriding the evening window and the cadence for this post.
try { db.exec('alter table post add column post_at text'); } catch { /* already there */ }

/** Two kinds of reel take turns (owner, 2026-12-21): a sung kalam, then a narrated folk tale, then a sung kalam… */
export const reelKind = (p) => (p?.note === 'story' ? 'story' : 'song');

/** The script's lines in time order, or null when the post is timed per poem line instead. */
export function scriptLines(p, duration) {
  const s = json(p.script, null);
  if (!Array.isArray(s) || !s.length) return null;
  return s.filter((x) => Number.isFinite(x.t) && x.t >= 0 && x.t < duration - 1 && String(x.text ?? '').trim())
    .sort((a, b) => a.t - b.t).map((x) => ({ text: String(x.text).trim(), verse: Number(x.verse) || 0, refrain: Boolean(x.refrain), t: x.t,
      roman: String(x.roman ?? '').trim(), en: String(x.en ?? '').trim() }));
}

/** A new post for a poem in the archive. */
export function createPost(slug, fields = {}) {
  const p = poem(slug);
  const r = db.prepare('insert into post (created_at, poem, title, poet, poet_pa, poet_en) values (?,?,?,?,?,?)').run(now(), slug, p.title, p.poet, p.poetPa, p.poetEn);
  const id = Number(r.lastInsertRowid);
  if (Object.keys(fields).length) update(id, fields);
  return id;
}

/** The lines as the reel shows them: the poem's lines with the sung wording put in where it differs. */
export function reelLines(p, src) {
  const sung = json(p.sung, []);
  return src.lines.map((l, i) => (typeof sung[i] === 'string' && sung[i].trim() ? { ...l, text: sung[i].trim(), sungEdit: true } : l));
}

export const FFMPEG = process.env.FFMPEG ?? join(homedir(), '.local/tools/bin/ffmpeg');
export const FFPROBE = process.env.FFPROBE ?? join(homedir(), '.local/tools/bin/ffprobe');
export const MAX_SECONDS = 180;
export const postDir = (id) => join(DATA, 'posts', String(Number(id)));
export const mediaPath = (id, name) => join(postDir(id), name);
export const json = (s, fallback) => { try { return JSON.parse(s ?? 'null') ?? fallback; } catch { return fallback; } };

/** Kalams added on first load (none now: reels are made from the owner's own recordings, 2026-12-17). */
export const CANDIDATES = [];

const front = (file) => parse(readFileSync(file, 'utf8').split(/^---$/m)[1]);

/** Posts and reel picks keep the name a poem had when they were made; public/_redirects says what it is called now. */
export function currentName(slug) {
  if (existsSync(join(REPO, 'src/content/poems', `${slug}.md`))) return slug;
  const moved = readFileSync(join(REPO, 'public/_redirects'), 'utf8').match(new RegExp(`^/poems/${slug} /poems/([a-z0-9-]+) 301$`, 'm'));
  return moved ? moved[1] : slug;
}

/** A poem straight from the archive: lines in order, each remembering its verse and whether it is a refrain. */
export function poem(name) {
  if (!/^[a-z0-9-]+$/.test(name)) throw new Error('bad poem name');
  const slug = currentName(name);
  const p = front(join(REPO, 'src/content/poems', `${slug}.md`));
  const poet = front(join(REPO, 'src/content/poets', `${p.poet}.md`));
  const form = front(join(REPO, 'src/content/forms', `${p.form}.md`));
  const lines = [];
  p.verses.forEach((v, vi) => v.text.split('\n').map((t) => t.trim()).filter(Boolean).forEach((text) => lines.push({ text, verse: vi, refrain: Boolean(v.refrain) })));
  return { slug, title: p.title, titleEn: p.title_en ?? '', died: String(poet.died ?? ''), poet: p.poet, poetPa: poet.name.pa, poetEn: poet.name.en, formPa: form.name.pa, formEn: form.name.en, lines, sourceBook: p.source?.book ?? '' };
}

export function seed() {
  const have = new Set(db.prepare('select poem from post').all().map((r) => r.poem));
  for (const slug of CANDIDATES) {
    if (have.has(slug)) continue;
    const p = poem(slug);
    db.prepare('insert into post (created_at, poem, title, poet, poet_pa, poet_en, a_to) values (?,?,?,?,?,?,null)')
      .run(now(), slug, p.title, p.poet, p.poetPa, p.poetEn);
  }
}

export const get = (id) => db.prepare('select * from post where id = ?').get(Number(id));
export const all = () => db.prepare('select * from post order by case status when \'posted\' then 1 else 0 end, id').all();
export function update(id, fields) {
  const keys = Object.keys(fields);
  db.prepare(`update post set ${keys.map((k) => `${k} = ?`).join(', ')} where id = ?`).run(...keys.map((k) => fields[k]), Number(id));
}

/** How the post stands: which step is next. */
export function step(p) {
  if (p.status === 'posted') return 'posted';
  if (p.status === 'publishing') return 'publishing';
  if (p.status === 'rendering') return 'rendering';
  if (p.status === 'scheduled' && p.video) return 'scheduled';
  if (!p.audio && p.video) return p.status === 'failed' ? 'failed' : 'approve'; // finished reel, source audio deleted
  if (!p.audio) return 'audio';
  const t = json(p.timings, []);
  if (!t.some((x) => x != null) && !json(p.script, []).length) return 'timing';
  if (!p.video) return 'render';
  return p.status === 'failed' ? 'failed' : 'approve';
}

/** Times (seconds from the start of the video) for every line; null means that line is left out of the video. */
export function cleanTimings(raw, count, duration) {
  const t = Array.from({ length: count }, (_, i) => (raw?.[i] == null || raw[i] === '' ? null : Number(raw[i])));
  let last = -1;
  return t.map((x) => {
    if (x == null || !Number.isFinite(x) || x < 0 || x > duration - 1) return null;
    if (x < last + 0.6) x = last + 0.6;
    if (x > duration - 1) return null;
    last = x;
    return +x.toFixed(2);
  });
}

export function probeAudio(file) {
  const out = execFileSync(FFPROBE, ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=codec_type:format=duration', '-of', 'json', file], { encoding: 'utf8' });
  const j = JSON.parse(out);
  const secs = Number(j.format?.duration);
  if (!j.streams?.length || !Number.isFinite(secs) || secs < 5) throw new Error('That file has no usable audio.');
  return secs;
}

/** A soft original symphony (admin/symphony.py) as the post's audio, every line timed to it: no singing. */
export function makeSymphony(id) {
  const p = get(id);
  const n = poem(p.poem).lines.length;
  if (n > 60) throw new Error('This poem is too long for one video.');
  ensureDir(id);
  const wav = mediaPath(id, 'symphony.wav'), out = mediaPath(id, 'audio.m4a');
  const py = join(homedir(), '.local/tts-venv/bin/python');
  const r = JSON.parse(execFileSync(py, ['-I', join(REPO, 'admin/symphony.py'), wav, String(n), '--seed', String(1 + Math.floor(Math.random() * 9999))], { encoding: 'utf8', timeout: 300_000 }));
  execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-i', wav, '-c:a', 'aac', '-b:a', '192k', out]);
  rmSync(wav, { force: true });
  update(id, { audio: out, audio_secs: r.seconds, a_from: 0, a_to: r.seconds, card_at: null, sung: null, tap: 0, singer: '', note: 'symphony', timings: JSON.stringify(r.timings), video: null, error: null });
  return r;
}

/** The suggested caption: short, plain, no verses. */
/** The Roman title people search for ("Meri Bukkal De Vich Chor"), from the poem's title_en. */
const romanTitle = (p) => { try { return poem(p.poem).titleEn || ''; } catch { return ''; } };

/**
 * The suggested caption: short and plain, no verses. Since 2026-12-21 it opens with the Roman title (what people
 * type into Instagram/YouTube search) and asks for a comment (comments lift reach more than likes).
 */
export function suggestCaption(p) {
  const tag = p.poet_en.replace(/[^A-Za-z]/g, '');
  const head = romanTitle(p) ? `${romanTitle(p)} | ${p.title}` : '';
  const ask = 'Which line stays with you? Tell us in the comments.';
  if (p.note === 'symphony') return [head, `Kalam of Sufi poet: ${p.poet_en}`, 'Music: an original soft symphony, made for punjabii.net', '', ask, '', `#Punjabi #SufiKalam #${tag} #SufiPoetry`].filter((x, i, a) => x || (i && a[i - 1])).join('\n');
  const ai = /^AI\b/i.test(p.singer);
  return [head, `Kalam of Sufi poet: ${p.poet_en}`, ai ? 'Voice: AI-generated in the style of a Sufi kafi. Not a real singer.' : p.singer ? `Sung in the melodious voice of legendary artist: ${p.singer}` : '', '', ask, '', `#Punjabi #SufiKalam #${tag} #SufiPoetry${ai ? ' #AIvoice' : ''}`].filter((x, i, a) => x || (i && a[i - 1])).join('\n');
}

export function youtubeTitle(p) {
  const tail = ` · ${p.poet_en} #Shorts`;
  const roman = romanTitle(p);
  let title = roman ? `${roman} | ${p.title}` : p.title;
  if (title.length + tail.length > 100) title = p.title;
  if (title.length + tail.length > 100) title = title.slice(0, 100 - tail.length - 1).replace(/\s+\S*$/, '') + '…';
  return title + tail;
}

/** Delete the media once a post is live (or on request). The row stays as the record. */
export function deleteMedia(id) {
  rmSync(postDir(id), { recursive: true, force: true });
  update(id, { audio: null, video: null });
}

export const hasYtCut = (id) => existsSync(mediaPath(id, 'video-yt.mp4'));
export const hasVideo = (id) => existsSync(mediaPath(id, 'video.mp4')) && statSync(mediaPath(id, 'video.mp4')).size > 0;
export const ensureDir = (id) => mkdirSync(postDir(id), { recursive: true, mode: 0o700 });

/** One post a day: the last post must be at least this long ago (18 h: the evening window can move back from 10 pm to 6 pm). */
export const GAP_HOURS = 18;
export function waitHours() {
  const last = db.prepare("select posted_at from post where status = 'posted' order by posted_at desc limit 1").get()?.posted_at;
  if (!last) return 0;
  return Math.max(0, GAP_HOURS - (Date.now() - Date.parse(last)) / 36e5);
}
