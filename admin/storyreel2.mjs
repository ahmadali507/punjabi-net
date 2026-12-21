/**
 * Story reels, "decoded" format (owner's model reel, 2026-12-21): a narrator tells the story behind a kalam and the
 * real recording comes up at full volume on the key sung lines. Between them the song keeps playing low under the voice.
 *  - picture: flat illustrated scenes (storyart.mjs), each beat a wide shot then a closer one (a cut every ~4 s);
 *  - text: one short Roman headline per narration beat; on a song moment, the sung line in Shahmukhi with its Roman;
 *  - a series label top-left, the punjabii.net pill at the bottom, the logo on the opening screen, the follow card last.
 *
 * story: { title, label, credit, song: file, speed?, beats: [
 *   { audio, ms, head, scenes: [name…] }                                   narration
 *   { song: [from, to], lines: [{ at, sung, roman }], scenes: [name…] }    the recording at full volume
 * ], tail?: seconds of song under the end card }
 */
import { createRequire } from 'node:module';
import { spawn, spawnSync, execSync, execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, rmSync, mkdtempSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { FFMPEG } from './posts.mjs';
import { PAPER_CSS, SCENE_CSS, END_CSS, endCard, LOGO, esc } from './postrender.mjs';
import { artScene, registerScenes } from './storyart.mjs';
import { SCENE_ANIM_CSS, SCENE_ANIM_JS } from './storyscenes.mjs';
import { ART_ANIM_JS } from './storyart.mjs';

const require = createRequire(join(homedir(), '.local/tools/'));
const { chromium } = require('playwright-core');
const FPS = 25, GAP = 0.45, XF = 0.55, CARD = 4.2, RATE = 44100;
const DARK = (svg) => svg.replaceAll('#1d1b18', '#f3ead8').replaceAll('fill="#f6f3ec"', 'fill="#171512"').replaceAll('stroke="#f6f3ec"', 'stroke="#171512"').replaceAll('#855c00', '#e0a72e');

const decode = (file, from = 0, dur = null) => {
  const b = execFileSync(FFMPEG, ['-v', 'quiet', '-ss', String(from), ...(dur ? ['-t', String(dur)] : []), '-i', file, '-f', 'f32le', '-ac', '2', '-ar', String(RATE), '-'], { maxBuffer: 1 << 30 });
  return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4);
};

/** Lay out the beats: narration takes its spoken length (at the chosen speed), a song moment its clip length. */
export function layout(story) {
  const speed = story.speed ?? 1;
  let t = 0.1;
  const beats = story.beats.map((b) => {
    const len = b.song ? b.song[1] - b.song[0] : b.ms / 1000 / speed;
    const s = t; t += len; const e = t; t += b.song ? 0.1 : GAP;
    return { ...b, t: s, end: e, len };
  });
  const cardAt = beats.at(-1).end + 0.4;
  return { beats, cardAt, D: cardAt + (story.tail ?? CARD) };
}

/**
 * The sound. The song is laid in continuous stretches: from before the first song moment (running low under the
 * narration) through each song moment (full) and on (low again); a new stretch starts at each later song moment with
 * a short crossfade. Narration sits on top. Returns the path of a WAV.
 */
export function mixAudio(story, L, out) {
  const n = Math.ceil(L.D * RATE) * 2, mix = new Float32Array(n);
  // Sources arrive at very different loudness (Uplift narration ≈ -24 dB, a studio song ≈ -8 dB), so each is
  // levelled by measured RMS: narration to -16 dB, the song at full to -14 dB, the bed under narration 18 dB lower.
  const rms = (a) => { let q = 0; for (let i = 0; i < a.length; i++) q += a[i] * a[i]; return Math.sqrt(q / Math.max(1, a.length)); };
  const dB = (d) => 10 ** (d / 20);
  const first = L.beats.find((b) => b.song);
  const songG = first ? dB(-14) / Math.max(1e-4, rms(decode(story.song, first.song[0], first.song[1] - first.song[0]))) : 1;
  const FULL = songG, LOW = songG * dB(-18), CARD = songG * dB(-3), RAMP = 0.6;
  const songIdx = L.beats.map((b, i) => (b.song ? i : -1)).filter((i) => i >= 0);
  // Stretches: [startT, endT, songFrom] — the song time that plays at startT.
  const stretches = songIdx.map((i, k) => {
    const b = L.beats[i];
    const startT = k === 0 ? 0 : L.beats[i].t - 1.0;
    const endT = k + 1 < songIdx.length ? L.beats[songIdx[k + 1]].t : L.D;
    return { startT, endT, from: b.song[0] - (b.t - startT) };
  });
  const level = (t) => { // full during song moments and the end card, low elsewhere, with ramps
    let v = LOW;
    for (const i of songIdx) { const b = L.beats[i]; if (t > b.t - RAMP && t < b.end + RAMP) v = Math.max(v, t < b.t ? LOW + (FULL - LOW) * (t - b.t + RAMP) / RAMP : t > b.end ? FULL - (FULL - LOW) * (t - b.end) / RAMP : FULL); }
    if (t > L.cardAt - RAMP) v = Math.max(v, Math.min(CARD, LOW + (CARD - LOW) * (t - L.cardAt + RAMP) / RAMP));
    if (t > L.D - 2) v *= Math.max(0, (L.D - t) / 2);
    if (t < 0.4) v *= t / 0.4;
    return v;
  };
  stretches.forEach((s, k) => {
    const a = decode(story.song, Math.max(0, s.from), s.endT - s.startT + 1.0);
    const o = Math.round(s.startT * RATE);
    for (let j = 0; j < a.length / 2; j++) {
      const t = s.startT + j / RATE;
      if (t >= L.D) break;
      let x = 1; // crossfade in over 1 s (not the first), out over 1 s past endT
      if (k > 0) x = Math.min(1, (t - s.startT) / 1.0);
      if (t > s.endT) x *= Math.max(0, 1 - (t - s.endT) / 1.0);
      const g = level(t) * x, p = (o + j) * 2;
      if (p + 1 < n) { mix[p] += a[2 * j] * g; mix[p + 1] += a[2 * j + 1] * g; }
    }
  });
  const speed = story.speed ?? 1;
  for (const b of L.beats) if (b.audio) {
    const v = decode(b.audio);
    const tmp = speed === 1 ? v : (() => { const f = join(tmpdir(), `n${process.pid}.wav`); execFileSync(FFMPEG, ['-v', 'quiet', '-y', '-i', b.audio, '-af', `atempo=${speed}`, f]); const d = decode(f); rmSync(f, { force: true }); return d; })();
    const o = Math.round(b.t * RATE) * 2;
    const g = dB(-16) / Math.max(1e-4, rms(tmp));
    for (let j = 0; j < tmp.length && o + j < n; j++) mix[o + j] += tmp[j] * g;
  }
  const raw = join(tmpdir(), `mix${process.pid}.f32`);
  writeFileSync(raw, Buffer.from(mix.buffer));
  // two-pass linear loudnorm: lifts the whole mix to -14 LUFS without flattening narrator vs singer
  const inp = ['-f', 'f32le', '-ac', '2', '-ar', String(RATE), '-i', raw];
  const probe = spawnSync(FFMPEG, ['-hide_banner', ...inp, '-af', 'alimiter=limit=0.9:level=false,loudnorm=I=-14:TP=-1.5:LRA=20:print_format=json', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const m = JSON.parse(probe.slice(probe.lastIndexOf('{'), probe.lastIndexOf('}') + 1));
  const ln = `loudnorm=I=-14:TP=-1.5:LRA=20:linear=true:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}`;
  execFileSync(FFMPEG, ['-v', 'quiet', '-y', ...inp, '-af', `alimiter=limit=0.9:level=false,${ln}`, '-ar', String(RATE), out]);
  rmSync(raw, { force: true });
  return out;
}

export async function renderStory2({ story, out, stills }) {
  // A tale's own scenes: story.art lists scene modules (absolute, or relative to admin/), each exporting `scenes`.
  for (const m of story.art ?? []) registerScenes((await import(m.startsWith('/') ? pathToFileURL(m).href : new URL(m, import.meta.url).href)).scenes);
  const L = layout(story);
  // Shots: each scene of a beat gets a wide then a close shot.
  const shots = [];
  L.beats.forEach((b, i) => {
    const t0 = i === 0 ? 0 : b.t - 0.25, t1 = i + 1 < L.beats.length ? L.beats[i + 1].t - 0.25 : L.cardAt + 0.6;
    const parts = b.scenes.flatMap((s) => (t1 - t0) / b.scenes.length > 5 ? [{ s, close: false }, { s, close: true }] : [{ s, close: false }]);
    parts.forEach((p, k) => shots.push({ ...p, t: t0 + ((t1 - t0) * k) / parts.length }));
  });
  shots.forEach((s, i) => { s.end = i + 1 < shots.length ? shots[i + 1].t : L.D; });
  const texts = L.beats.flatMap((b, i) => b.song
    ? b.lines.map((l, k) => ({ kind: 'sung', t: b.t + l.at, end: k + 1 < b.lines.length ? b.t + b.lines[k + 1].at : b.end, sung: l.sung, roman: l.roman }))
    : [{ kind: 'head', t: b.t, end: b.end + GAP, head: b.head, first: i === 0 }]);

  const html = `<!doctype html><html lang="ur"><head><meta charset="utf-8"><style>${PAPER_CSS()}${SCENE_CSS}${END_CSS}${SCENE_ANIM_CSS}
html,body{overflow:hidden;background:#000}
.shot{position:absolute;inset:0;opacity:0;will-change:transform,opacity}.shot svg{display:block;width:100%;height:100%}
#vig{position:absolute;inset:0;background:radial-gradient(130% 80% at 50% 45%,transparent 55%,rgba(0,0,0,.5)),linear-gradient(to bottom,rgba(10,4,10,.55),transparent 26%,transparent 80%,rgba(0,0,0,.45))}
#grain{position:absolute;inset:0;opacity:.07;background-image:url("data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/></filter><rect width="300" height="300" filter="url(#n)"/></svg>')}")}
.ui{position:absolute;z-index:100}
#label{top:58px;left:56px;direction:ltr;font:600 26px S;letter-spacing:.14em;color:#e9c98a;text-transform:uppercase;line-height:1.25}
#label small{display:block;font:500 18px S;letter-spacing:.3em;color:#bfae8e;border-top:1.5px solid rgba(224,167,46,.6);padding-top:6px;margin-top:6px;width:380px}
#brand{top:150px;left:0;right:0;display:flex;flex-direction:column;align-items:center}
#brand .bn{direction:ltr;font:600 34px S;letter-spacing:.16em;color:#f3ead8;margin-top:4px}
.tx{left:40px;right:40px;top:270px;text-align:center;opacity:0;padding:34px 30px 40px;background:radial-gradient(60% 55% at 50% 50%,rgba(12,5,12,.72),rgba(12,5,12,.45) 55%,transparent 80%)}
.tx.first{top:400px}
.head{direction:ltr;font:italic 500 62px/1.25 S;color:#f6ecd6;text-shadow:0 3px 18px rgba(0,0,0,.85);text-wrap:balance}
.head::after{content:"";display:block;width:180px;height:2px;margin:18px auto 0;background:linear-gradient(90deg,transparent,#e0a72e,transparent)}
.sung{font-family:N;font-size:76px;line-height:2.05;white-space:nowrap;color:#ffe6ad;text-shadow:0 3px 24px rgba(0,0,0,.9),0 0 30px rgba(224,167,46,.35);direction:rtl}
.roman{direction:ltr;font:italic 500 38px/1.3 S;color:#e9dcc2;text-shadow:0 2px 12px #000;margin-top:6px}
#pill{bottom:250px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:14px;padding:12px 30px 12px 16px;border:1.5px solid rgba(224,167,46,.55);border-radius:60px;background:rgba(10,6,10,.45);direction:ltr;font:600 28px S;letter-spacing:.12em;color:#f3ead8}
#end{z-index:200;background:#171512}
.end .name{color:#f3ead8}.end .hen{color:#a89f8f}.end .cta{color:#e0a72e}.end .cen{color:#f3ead8}
.end .acc{background:rgba(255,255,255,.05);border-color:rgba(224,167,46,.4)}.end .acc div{color:#f3ead8}.end .acc small{color:#a89f8f}
#credit{position:absolute;left:0;right:0;bottom:140px;text-align:center;direction:ltr;font:italic 400 30px S;color:#bfae8e;z-index:210}
</style></head><body>
${shots.map((s, i) => `<div class="shot" data-i="${i}">${artScene(s.s, i)}</div>`).join('')}
<div id="vig" class="ui" style="position:absolute;inset:0"></div><div id="grain" class="ui"></div>
<div id="label" class="ui">${esc(story.label)}<small>PUNJAB KI KAHANIYAN</small></div>
<div id="brand" class="ui">${DARK(LOGO(110))}<div class="bn">punjabii.net</div></div>
${texts.map((x, i) => `<div class="ui tx${x.first ? ' first' : ''}" data-i="${i}">${x.kind === 'head' ? `<div class="head">${esc(x.head)}</div>` : `<div class="sung">${x.sung.split(/(?<=،)\s*/).map(esc).join('<br>')}</div><div class="roman">${esc(x.roman)}</div>`}</div>`).join('')}
<div id="pill" class="ui">${DARK(LOGO(44))}<span>punjabii.net</span></div>
${DARK(endCard())}<div id="credit" style="opacity:0">${esc(story.credit ?? '')}</div>
<script>
const SH = ${JSON.stringify(shots.map(({ t, end, close }) => ({ t, end, close })))}, TX = ${JSON.stringify(texts.map(({ t, end }) => ({ t, end })))};
const CARD_AT = ${L.cardAt}, XF = ${XF}, FIRST_END = ${L.beats[0].end};
const $ = (q) => document.querySelector(q), ease = (x) => x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3), sm = (x) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
const shots = [...document.querySelectorAll('.shot')], tx = [...document.querySelectorAll('.tx')];
window.frame = (t) => {
  if (window.seekScenes) window.seekScenes(t);
  shots.forEach((el, i) => {
    const s = SH[i], vis = t >= s.t && t < s.end + XF;
    el.style.display = vis || (i === 0 && t < 0.01) ? 'block' : 'none';
    if (!vis) return;
    el.style.zIndex = i;
    el.style.opacity = i === 0 ? 1 : sm((t - s.t) / XF).toFixed(3);
    const p = Math.min(1, (t - s.t) / (s.end - s.t + XF));
    const k = s.close ? 1.3 + 0.05 * p : 1.02 + 0.06 * p;
    el.style.transformOrigin = s.close ? '50% 78%' : '50% 50%';
    el.style.transform = 'scale(' + k.toFixed(4) + ')';
  });
  const bf = t < FIRST_END ? 1 : 1 - ease((t - FIRST_END) / 0.5);
  $('#brand').style.opacity = bf.toFixed(3);
  tx.forEach((el, i) => {
    const x = TX[i], a = t < x.t - 0.05 || t > x.end ? 0 : Math.min(i === 0 ? 1 : ease((t - x.t + 0.05) / 0.35), 1 - ease((t - x.end + 0.3) / 0.3));
    el.style.opacity = a.toFixed(3); el.style.transform = 'translateY(' + (14 * (1 - a)).toFixed(1) + 'px)';
  });
  const e = ease((t - CARD_AT) / 0.6);
  $('#end').style.display = e > 0 ? 'flex' : 'none'; $('#end').style.opacity = e; $('#credit').style.opacity = e;
};
</script><script>${ART_ANIM_JS}</script><script>${SCENE_ANIM_JS}</script></body></html>`;

  const shell = execSync('ls -d ~/.cache/ms-playwright/chromium_headless_shell-*/chrome-*/headless_shell 2>/dev/null | tail -1', { shell: '/bin/bash', encoding: 'utf8' }).trim();
  const browser = await chromium.launch(shell ? { executablePath: shell } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluate(async () => { await document.fonts.ready; });
    if (stills) {
      for (const t of stills.times) { await page.evaluate((x) => window.frame(x), t); await page.screenshot({ path: join(stills.dir, `still-${String(t.toFixed(1)).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 80 }); }
      return { stills: stills.times.length, D: L.D, beats: L.beats.map((b) => [b.t.toFixed(1), b.end.toFixed(1)]) };
    }
    const dir = mkdtempSync(join(tmpdir(), 'story2-')), wav = join(dir, 'mix.wav');
    mixAudio(story, L, wav);
    const N = Math.round(L.D * FPS);
    const ff = spawn(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-i', wav,
      '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', String(FPS),
      '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-t', L.D.toFixed(3), out], { stdio: ['pipe', 'ignore', 'inherit'] });
    const done = new Promise((res, rej) => ff.on('close', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c}`)))));
    try {
      for (let f = 0; f < N; f++) {
        await page.evaluate((t) => window.frame(t), f / FPS);
        const buf = await page.screenshot({ type: 'jpeg', quality: 88 });
        if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
      }
    } finally { ff.stdin.end(); }
    await done;
    rmSync(dir, { recursive: true, force: true });
    return { seconds: L.D, frames: N };
  } finally { await browser.close(); }
}

// CLI: node storyreel2.mjs story.json out.mp4 [stills-dir]
if (process.argv[1]?.endsWith('storyreel2.mjs')) {
  const story = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  const [, , , out, sdir] = process.argv;
  const D = layout(story).D;
  const r = await renderStory2({ story, out, stills: sdir ? { dir: sdir, times: Array.from({ length: Math.floor(D / 4) + 1 }, (_, i) => Math.min(D - 0.1, i * 4 + 1.5)) } : null });
  console.log(JSON.stringify(r));
}
