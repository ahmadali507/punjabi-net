/**
 * Story reels (owner, 2026-12-21): famous Punjabi legends told by a narrator voice over realistic
 * cinematic stills, hook first. Separate from the sung kalam reels, which keep running as they are.
 *  - narration: one audio file per beat (Uplift AI, voice "qissa-khawan"), joined with short pauses;
 *  - each beat shows one or more stills with a slow push-in / drift and soft cross-dissolves;
 *  - Urdu subtitles phrase by phrase (Nastaliq) with a short English line under them;
 *  - a hook card for the first seconds, a quiet river-and-drone sound bed, then the follow & subscribe card.
 * Frames are drawn in a headless browser at 25 fps and piped into ffmpeg, like reelv2.
 *
 * story: { title, hook, beats: [{ audio, ms, text, en, imgs: [path...], gapAfter? }] }
 */
import { createRequire } from 'node:module';
import { spawn, execSync, execFileSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { FFMPEG } from './posts.mjs';
import { PAPER_CSS, SCENE_CSS, END_CSS, endCard, LOGO, esc } from './postrender.mjs';
import { storyScene, SCENE_ANIM_CSS, SCENE_ANIM_JS } from './storyscenes.mjs';

const require = createRequire(join(homedir(), '.local/tools/'));
const { chromium } = require('playwright-core');
const FPS = 25, LEAD = 0.15, GAP = 0.55, CARD = 3.2, XF = 0.8;
const DARK = (svg) => svg.replaceAll('#1d1b18', '#f3ead8').replaceAll('fill="#f6f3ec"', 'fill="#171512"').replaceAll('stroke="#f6f3ec"', 'stroke="#171512"').replaceAll('#855c00', '#e0a72e');

/** Lay the beats out in time: returns beats with t (start) and end, plus the card time and total length. */
export function layout(beats) {
  let t = LEAD;
  const out = beats.map((b) => { const s = t; t += b.ms / 1000; const e = t; t += b.gapAfter ?? GAP; return { ...b, t: s, end: e }; });
  const cardAt = out.at(-1).end + 1.0;
  return { beats: out, cardAt, D: cardAt + CARD };
}

/** Split a beat into subtitle phrases at "..." and sentence/clause marks, timed by length. */
function phrases(b) {
  const parts = b.text.split(/(?<=\.\.\.|۔|،|\?|؟)\s*/).map((s) => s.replace(/\.\.\.$/, '…').trim()).filter(Boolean);
  const w = parts.map((p) => p.length + 6), sum = w.reduce((a, c) => a + c, 0);
  let acc = 0;
  return parts.map((p, k) => { const a = b.t + ((b.end - b.t) * acc) / sum; acc += w[k]; return { text: p, t: a, end: b.t + ((b.end - b.t) * acc) / sum }; });
}

/** The sound: narration beats at their times over a soft bed (brown-noise "river" + low drone), faded. */
export function mixAudio({ beats, D, out }) {
  {
    const inputs = beats.flatMap((b) => ['-i', b.audio]);
    const n = beats.length;
    const dl = beats.map((b, i) => `[${i}:a]aresample=44100,aformat=channel_layouts=stereo,adelay=${Math.round(b.t * 1000)}|${Math.round(b.t * 1000)}[v${i}]`).join(';');
    const bed = `anoisesrc=c=brown:r=44100:a=0.5:d=${D.toFixed(2)},lowpass=f=420,highpass=f=60,volume=0.10,aformat=channel_layouts=stereo[river];`
      + `sine=f=55:r=44100:d=${D.toFixed(2)},volume=0.05,tremolo=f=0.15:d=0.6[d1];sine=f=82.4:r=44100:d=${D.toFixed(2)},volume=0.03,tremolo=f=0.11:d=0.7[d2];`
      + `[d1][d2]amix=inputs=2:normalize=0,aformat=channel_layouts=stereo[drone];[river][drone]amix=inputs=2:normalize=0,afade=t=in:d=1.5,afade=t=out:st=${(D - 2).toFixed(2)}:d=2[bed]`;
    const voice = `${beats.map((_, i) => `[v${i}]`).join('')}amix=inputs=${n}:normalize=0,volume=1.0[voice]`;
    const fc = `${dl};${bed};${voice};[voice][bed]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,atrim=0:${D.toFixed(3)}[a]`;
    execFileSync(FFMPEG, ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', fc, '-map', '[a]', '-ar', '44100', '-ac', '2', '-c:a', 'pcm_s16le', out]);
  }
}

/** Downscale a still to a JPEG data URI (keeps the page small). */
function dataUri(path) {
  const jpg = execFileSync(FFMPEG, ['-loglevel', 'error', '-i', path, '-vf', 'scale=1188:-2', '-q:v', '3', '-f', 'mjpeg', '-']);
  return `data:image/jpeg;base64,${jpg.toString('base64')}`;
}

export async function renderStory({ story, out, stills }) {
  const { beats, cardAt, D } = layout(story.beats);
  // Shots: each beat's stills share its time; a shot runs from its start to the next shot's start.
  const shots = [];
  beats.forEach((b, i) => {
    const t0 = i === 0 ? 0 : b.t - 0.3, t1 = i + 1 < beats.length ? beats[i + 1].t - 0.3 : cardAt;
    b.imgs.forEach((img, k) => shots.push({ img, t: t0 + ((t1 - t0) * k) / b.imgs.length }));
  });
  shots.forEach((s, i) => { s.end = i + 1 < shots.length ? shots[i + 1].t : cardAt + 0.5; });
  const uris = new Map();
  for (const s of shots) if (!uris.has(s.img) && !s.img.startsWith('scene:')) uris.set(s.img, dataUri(s.img));
  const subs = beats.flatMap((b) => phrases(b).map((p) => ({ ...p, en: b.en, bi: beats.indexOf(b) })));
  // Camera moves cycle so neighbouring shots never move the same way.
  const MOVES = [[1.0, 1.12, 0, 0, 0, -30], [1.12, 1.02, 0, 0, -20, 20], [1.04, 1.14, -30, 30, 0, 0], [1.14, 1.04, 25, -25, 10, -10]];

  const html = `<!doctype html><html lang="ur" dir="rtl"><head><meta charset="utf-8"><style>${PAPER_CSS()}${SCENE_CSS}${END_CSS}
html,body{overflow:hidden;background:#000}${SCENE_ANIM_CSS}.shot svg{display:block;width:100%;height:100%}
.shot{position:absolute;inset:-54px;background-size:cover;background-position:center;opacity:0;will-change:transform,opacity}
#vig,#tag,#hook,#sub,#site,#brand{z-index:100}
#brand{position:absolute;top:70px;left:0;right:0;display:flex;flex-direction:column;align-items:center}
#brand .bn{direction:ltr;font:600 34px S;letter-spacing:.16em;color:#f3ead8;margin-top:6px;text-shadow:0 2px 12px #000}
#brand .bs{direction:ltr;font:600 26px S;letter-spacing:.26em;text-transform:uppercase;color:#e0a72e;margin-top:10px;text-shadow:0 2px 12px #000}
#vig{position:absolute;inset:0;background:radial-gradient(120% 75% at 50% 42%,transparent 55%,rgba(0,0,0,.55)),linear-gradient(to bottom,rgba(0,0,0,.35),transparent 22%,transparent 52%,rgba(0,0,0,.82) 88%)}
#hook{position:absolute;top:330px;left:70px;right:70px;text-align:center}
#hook .u{font-size:84px;line-height:2.1;color:#fff;text-shadow:0 4px 30px rgba(0,0,0,.9)}
#hook .e{direction:ltr;font:600 40px/1.3 S;color:#e0a72e;text-shadow:0 2px 18px rgba(0,0,0,.9);margin-top:10px}
#tag{position:absolute;top:110px;left:0;right:0;text-align:center;direction:ltr;font:600 28px S;letter-spacing:.26em;text-transform:uppercase;color:#e0a72e;opacity:.9;text-shadow:0 2px 12px #000}
#sub{position:absolute;left:60px;right:60px;bottom:330px;height:420px}
.s{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;text-align:center;opacity:0}
.s .u{font-size:66px;line-height:2.05;color:#fff;text-shadow:0 3px 22px rgba(0,0,0,.95),0 0 4px rgba(0,0,0,.8)}
.s .e{direction:ltr;font:italic 400 34px/1.35 S;color:#e6dcc8;text-shadow:0 2px 12px #000;margin-top:4px;text-wrap:balance}
#site{position:absolute;bottom:250px;left:0;right:0;text-align:center;direction:ltr;font:600 28px S;letter-spacing:.14em;color:#e0a72e;opacity:.8;text-shadow:0 2px 10px #000}
#end{z-index:200;background:#171512}
.end .name{color:#f3ead8}.end .hen{color:#a89f8f}.end .cta{color:#e0a72e}.end .cen{color:#f3ead8}
.end .acc{background:rgba(255,255,255,.05);border-color:rgba(224,167,46,.4)}.end .acc div{color:#f3ead8}.end .acc small{color:#a89f8f}
</style></head><body>
${shots.map((s, i) => s.img.startsWith('scene:') ? `<div class="shot" data-i="${i}">${storyScene(s.img.slice(6), i)}</div>` : `<div class="shot" data-i="${i}" style="background-image:url(${uris.get(s.img)})"></div>`).join('')}
<div id="vig"></div>
<div id="brand">${DARK(LOGO(120))}<div class="bn">punjabii.net</div><div class="bs">${esc(story.tag ?? 'Punjab ki kahaniyan')}</div></div>
<div id="tag">${esc(story.tag ?? 'Punjab ki kahaniyan')}</div>
<div id="hook"><div class="u">${esc(story.hook.ur)}</div><div class="e">${esc(story.hook.en)}</div></div>
<div id="sub">${subs.map((p, i) => `<div class="s" data-i="${i}"><div class="u">${esc(p.text)}</div><div class="e">${esc(p.en)}</div></div>`).join('')}</div>
<div id="site">punjabii.net</div>
${DARK(endCard())}
<script>
const SH = ${JSON.stringify(shots.map(({ t, end }) => ({ t, end })))}, SU = ${JSON.stringify(subs.map(({ t, end, bi }) => ({ t, end, bi })))};
const M = ${JSON.stringify(MOVES)}, D = ${D}, CARD_AT = ${cardAt}, XF = ${XF}, HOOK_END = ${beats[0].end + 0.2};
const $ = (q) => document.querySelector(q), ease = (x) => x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3), sm = (x) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
const shots = [...document.querySelectorAll('.shot')], subs = [...document.querySelectorAll('.s')];
window.frame = (t) => {
  if (window.seekScenes) window.seekScenes(t);
  shots.forEach((el, i) => {
    const s = SH[i], len = s.end - s.t + XF;
    const op = t < s.t ? 0 : t < s.t + XF ? sm((t - s.t) / XF) : t < s.end ? 1 : t < s.end + XF ? 1 : 0;
    el.style.opacity = (i === 0 && t < XF) ? 1 : op.toFixed(3);
    el.style.zIndex = i;
    if (op > 0 || i === 0) { const m = M[i % M.length], p = Math.min(1, Math.max(0, (t - s.t) / len));
      const k = m[0] + (m[1] - m[0]) * p, x = m[2] + (m[3] - m[2]) * p, y = m[4] + (m[5] - m[4]) * p;
      el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(' + k.toFixed(4) + ')'; }
    el.style.display = (t > s.end + XF && i < shots.length - 1) ? 'none' : 'block';
  });
  // The hook card holds while the first beat is spoken; then the subtitles take over.
  const hk = t < HOOK_END ? 1 : 1 - ease((t - HOOK_END) / 0.5);
  $('#hook').style.opacity = hk.toFixed(3); $('#brand').style.opacity = hk.toFixed(3); $('#tag').style.opacity = (0.9 * (1 - hk)).toFixed(3); $('#hook').style.transform = 'scale(' + (1 + 0.03 * Math.min(t, HOOK_END) / HOOK_END).toFixed(4) + ')';
  subs.forEach((el, i) => {
    const s = SU[i], vis = s.bi > 0 && t >= s.t - 0.1 && t < (SU[i + 1] && SU[i + 1].bi === s.bi ? SU[i + 1].t - 0.1 : s.end + 0.35);
    const a = vis ? ease((t - (s.t - 0.1)) / 0.25) : 0;
    el.style.opacity = a.toFixed(3); el.style.transform = 'translateY(' + (18 * (1 - a)).toFixed(1) + 'px)';
  });
  const e = ease((t - CARD_AT) / 0.6);
  $('#end').style.display = e > 0 ? 'flex' : 'none'; $('#end').style.opacity = e;
};
</script><script>${SCENE_ANIM_JS}</script></body></html>`;

  const shell = execSync('ls -d ~/.cache/ms-playwright/chromium_headless_shell-*/chrome-*/headless_shell 2>/dev/null | tail -1', { shell: '/bin/bash', encoding: 'utf8' }).trim();
  const browser = await chromium.launch(shell ? { executablePath: shell } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluate(async () => { await document.fonts.ready; });
    if (stills) {
      for (const t of stills.times) { await page.evaluate((x) => window.frame(x), t); await page.screenshot({ path: join(stills.dir, `still-${String(t).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 80 }); }
      return { stills: stills.times.length, D };
    }
    const wav = join(tmpdir(), `story-${process.pid}.wav`);
    mixAudio({ beats, D, out: wav });
    const N = Math.round(D * FPS);
    const ff = spawn(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-i', wav,
      '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', String(FPS),
      '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-t', D.toFixed(3), out], { stdio: ['pipe', 'ignore', 'inherit'] });
    const done = new Promise((res, rej) => ff.on('close', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c}`)))));
    try {
      for (let f = 0; f < N; f++) {
        await page.evaluate((t) => window.frame(t), f / FPS);
        const buf = await page.screenshot({ type: 'jpeg', quality: 88 });
        if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
      }
    } finally { ff.stdin.end(); }
    await done;
    rmSync(wav, { force: true });
    return { seconds: D, frames: N };
  } finally { await browser.close(); }
}

// CLI: node storyreel.mjs story.json out.mp4 [stills-dir]
if (process.argv[1]?.endsWith('storyreel.mjs')) {
  const story = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  const [, , , out, sdir] = process.argv;
  const r = await renderStory({ story, out, stills: sdir ? { dir: sdir, times: [0, 3, 6.4, 82, 84.3, 7, 12, 18, 24, 30, 36, 42, 48, 54, 60, 66, 72].filter((x) => x < layout(story.beats).D) } : null });
  console.log(JSON.stringify(r));
}
