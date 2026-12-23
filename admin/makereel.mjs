/**
 * Makes a finished reel from a recording, following the singer's own order:
 *   node admin/makereel.mjs spec.json
 * spec: { slug, src, singer, schedule, hook?, lines: [[t, text, verse, refrain?, roman?, en?], ...],
 *         card_at,                       // after the last sung word of the stretch, over the music
 *         clip?: "hook" | "full",        // default "hook": about 60 s, 4–5 couplets at a normal pace, opening on a sung line
 *         start?,                        // (hook) force the couplet the clip opens on (default: the best stretch)
 *         from?, to?,                    // (full) the passage to use
 *         cuts?: [[a, b], …],            // splice these stretches of the recording, in order, to drop repetitions
 *         card_cut?: [a, b],             // (cuts) music with no singing, played under the follow card
 *         post?: id }                    // re-cut an existing post instead of making a new one; src defaults to its video
 * Times are seconds in the source recording. The cut audio is deleted after rendering: only the video stays on
 * the server, until it is posted. With "schedule": true the reel joins the daily evening queue.
 * Owner rule 2026-12-23: no line may be sung more than twice in a reel; a reel carries the whole poem.
 */
import { readFileSync, rmSync, renameSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createPost, ensureDir, mediaPath, update, get, FFMPEG, MAX_SECONDS } from './posts.mjs';
import { renderPost } from './postrender.mjs';
import { chooseClip } from './reelv2.mjs';

const spec = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const all = spec.lines.map(([t, text, verse, refrain, roman, en]) => ({ t, text, verse: verse ?? 0, refrain: Boolean(refrain), roman: roman ?? '', en: en ?? '' }));
let { from, to } = spec, cardAt = spec.card_at, lines = all, src = spec.src, spliced = null;
if (spec.cuts) {
  // Splice the chosen stretches into one track; line times (source seconds) move with their stretch.
  if (!src) throw new Error('cuts need src');
  const parts = spec.card_cut ? [...spec.cuts, spec.card_cut] : spec.cuts;
  let at = 0;
  lines = [];
  parts.forEach(([a, b], k) => {
    for (const l of all) if (k < spec.cuts.length && l.t >= a && l.t < b) lines.push({ ...l, t: at + (l.t - a) });
    if (k === spec.cuts.length) cardAt = at;
    at += b - a;
  });
  if (lines.length !== all.length) throw new Error('every line must fall inside exactly one of the cuts');
  from = 0; to = at; cardAt ??= at - 3;
  spliced = join(dirname(process.argv[2]), `spliced-${process.pid}.wav`);
  const chain = parts.map(([a, b], k) => `[0:a]atrim=${a}:${b},asetpts=PTS-STARTPTS,afade=t=in:d=0.08,afade=t=out:st=${(b - a - 0.12).toFixed(3)}:d=0.12[a${k}]`).join(';');
  execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-i', src, '-filter_complex', `${chain};${parts.map((_, k) => `[a${k}]`).join('')}concat=n=${parts.length}:v=0:a=1[out]`, '-map', '[out]', spliced]);
  src = spliced;
} else if ((spec.clip ?? 'hook') === 'hook') {
  const total = Number(execFileSync(FFMPEG.replace(/ffmpeg$/, 'ffprobe'), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', spec.src ?? mediaPath(spec.post, 'video.mp4')], { encoding: 'utf8' }));
  ({ from, to, cardAt, lines } = chooseClip(all, { total, start: spec.start, lastEnd: spec.card_at }));
}
const seen = new Map();
for (const l of lines) {
  const k = l.text.replace(/[^\p{L}]/gu, '');
  seen.set(k, (seen.get(k) ?? 0) + 1);
  if (seen.get(k) > 2) throw new Error(`"${l.text}" comes more than twice: trim the repetitions with "cuts"`);
}
const D = +(to - from).toFixed(2);
if (!(D > 10 && D <= MAX_SECONDS)) throw new Error(`passage is ${D} s; it must be 10–${MAX_SECONDS} s`);
const rel = (t) => +(t - from).toFixed(2);
const script = lines.map((l) => ({ ...l, t: rel(l.t) }));
if (script.some((l) => l.t < 0 || l.t > D - 1)) throw new Error('a line falls outside the passage');

const id = spec.post ?? createPost(spec.slug, { singer: spec.singer ?? '', note: 'owner-recording' });
const before = spec.post ? get(id).status : null;
ensureDir(id);
const audio = mediaPath(id, 'audio.m4a');
let source = src;
if (!source) { source = mediaPath(id, 'source.mp4'); renameSync(mediaPath(id, 'video.mp4'), source); }
execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-ss', String(from), '-t', String(D), '-i', source, '-vn', '-c:a', 'aac', '-b:a', '192k', '-ar', '44100', '-ac', '2', audio]);
update(id, { audio, audio_secs: D, a_from: 0, a_to: D, script: JSON.stringify(script), card_at: rel(cardAt), tap: 0, ...(spec.hook ? { hook: spec.hook } : {}), ...(spec.singer ? { singer: spec.singer } : {}) });
try {
  await renderPost(id);
} catch (e) {
  if (!spec.src) renameSync(source, mediaPath(id, 'video.mp4')); // put the old video back
  throw e;
}
rmSync(audio, { force: true });
if (!spec.src) rmSync(source, { force: true });
if (spliced) rmSync(spliced, { force: true });
update(id, { audio: null, status: spec.schedule || before === 'scheduled' ? 'scheduled' : 'draft' });
const p = get(id);
console.log(JSON.stringify({ id, seconds: p.video_secs, status: p.status, lines: script.length, from, to }));
