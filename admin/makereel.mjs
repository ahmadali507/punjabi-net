/**
 * Makes a finished reel from a recording the owner sent, following the singer's own order:
 *   node admin/makereel.mjs spec.json
 * spec: { slug, src, from, to, card_at, singer, schedule, lines: [[t, text, verse, refrain?], ...] }
 * Times are seconds in the source recording. `card_at` is when the closing card comes in (after the last
 * sung word, over the music). The passage from..to is cut, the video rendered, and the cut audio deleted:
 * only the video stays on the server, until it is posted. With "schedule": true the reel joins the
 * daily evening queue (the owner asked for that when sending the recordings).
 */
import { readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createPost, ensureDir, mediaPath, update, get, FFMPEG, MAX_SECONDS } from './posts.mjs';
import { renderPost } from './postrender.mjs';

const spec = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const D = +(spec.to - spec.from).toFixed(2);
if (!(D > 10 && D <= MAX_SECONDS)) throw new Error(`passage is ${D} s; it must be 10–${MAX_SECONDS} s`);
const rel = (t) => +(t - spec.from).toFixed(2);
const script = spec.lines.map(([t, text, verse, refrain]) => ({ t: rel(t), text, verse, refrain: Boolean(refrain) }));
if (script.some((l) => l.t < 0 || l.t > D - 1)) throw new Error('a line falls outside the passage');

const id = createPost(spec.slug, { singer: spec.singer ?? '', note: 'owner-recording' });
ensureDir(id);
const audio = mediaPath(id, 'audio.m4a');
execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-ss', String(spec.from), '-t', String(D), '-i', spec.src, '-vn', '-c:a', 'aac', '-b:a', '192k', '-ar', '44100', '-ac', '2', audio]);
update(id, { audio, audio_secs: D, a_from: 0, a_to: D, script: JSON.stringify(script), card_at: rel(spec.card_at), tap: 0 });
await renderPost(id);
rmSync(audio, { force: true });
update(id, { audio: null, status: spec.schedule ? 'scheduled' : 'draft' });
const p = get(id);
console.log(JSON.stringify({ id, seconds: p.video_secs, status: p.status, lines: script.length }));
