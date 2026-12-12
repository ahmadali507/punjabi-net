/**
 * YouTube channel intro Short (1080x1920, ~27 s) in the dark logo theme, with our own synthesized drone (no third-party audio).
 * Verse text is read from the poem file, never typed here.
 *   node social/youtube/intro/short.mjs  ->  $POST_OUT (default /tmp/pn-yt-intro)/intro-short.mp4 + description.txt; delete after upload
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..', '..');
const FFMPEG = process.env.FFMPEG ?? '/home/azureuser/.local/tools/bin/ffmpeg';
const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? '/home/azureuser/.local/tools/node_modules/playwright-core/index.mjs');
const font = (f) => `url(data:font/woff2;base64,${readFileSync(join(ROOT, 'public/fonts', f)).toString('base64')})`;
// Post files are temporary (owner rule 2026-12-11): written outside the repo, deleted once uploaded.
const OUT = process.env.POST_OUT ?? join(tmpdir(), 'pn-yt-intro'); mkdirSync(OUT, { recursive: true });
const FR = join(OUT, 'frames'); mkdirSync(FR, { recursive: true });

const poem = parse(readFileSync(join(ROOT, 'src/content/poems/almon-bs-krin-ao-iar.md'), 'utf8').split(/^---$/m)[1]);
const line = poem.verses[0].text.split('\n')[1].replace(/\s*۔\s*$/, '');
const [h1, h2] = line.split('،').map((s) => s.trim());
const poems = readdirSync(join(ROOT, 'src/content/poems')).filter((f) => f.endsWith('.md')).length;
const poets = readdirSync(join(ROOT, 'src/content/poets')).filter((f) => f.endsWith('.md')).length;

const logo = readFileSync(join(ROOT, 'social/instagram/profile/logo/logo-dark.svg'), 'utf8');
const C = { ink: '#1d1b18', cream: '#f4ecdc', sarson: '#e0a72e', dim: 'rgba(244,236,220,.62)' };
const CSS = `
@font-face{font-family:N;src:${font('nastaliq-core.woff2')}}@font-face{font-family:N;src:${font('nastaliq-ext.woff2')}}
@font-face{font-family:S;src:${font('serif-core.woff2')};font-weight:400 700}@font-face{font-family:S;src:${font('serif-ext.woff2')};font-weight:400 700}
*{margin:0;box-sizing:border-box}
body{width:1080px;height:1920px;overflow:hidden;background:${C.ink};color:${C.cream};font-family:S;position:relative}
.glow{position:absolute;inset:0;background:radial-gradient(75% 40% at 50% 42%,rgba(244,236,220,.07),transparent 70%)}
.frame{position:absolute;inset:48px;border:1.5px solid rgba(224,167,46,.32)}
/* text kept in the Shorts safe zone: clear of the bottom caption area and the right-side buttons */
.wrap{position:absolute;left:0;right:0;top:0;bottom:300px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 130px}
.ur{font-family:N;direction:rtl}
.mini{position:absolute;top:150px;left:0;right:0;display:flex;justify-content:center}
.mini svg{width:190px;height:190px;border-radius:50%}
.rule{width:130px;height:2px;background:${C.sarson};margin:50px auto}
.small{font-size:36px;line-height:1.5;color:${C.dim}}
.en{font-size:44px;line-height:1.45}
.gold{color:${C.sarson}}
.hide{visibility:hidden}`;
const mini = `<div class="mini">${logo}</div>`;
const scene = (inner, withMini = true) => `<div class="glow"></div><div class="frame"></div>${withMini ? mini : ''}<div class="wrap">${inner}</div>`;
const verse = (show2, showEn) => scene(`<div class="small" style="letter-spacing:.22em;font-size:30px;margin-bottom:40px">BULLEH SHAH · بلھے شاہ</div>
  <div class="ur" style="font-size:104px;line-height:2.1">${h1}،</div>
  <div class="ur ${show2 ? '' : 'hide'}" style="font-size:104px;line-height:2.1">${h2}</div>
  <div class="${showEn ? '' : 'hide'}"><div class="rule"></div>
  <div class="en">“Life slips away and cannot be trusted;<br>enough of book-learning, my friend.”</div></div>`);

// [html, seconds on screen]
const scenes = [
  [scene(`<div style="width:340px;height:340px;border-radius:50%;overflow:hidden;box-shadow:0 0 0 2px rgba(224,167,46,.45)">${logo}</div>
    <div class="ur" style="font-size:156px;line-height:1.9;margin-top:50px">پنجابی شاعری</div>
    <div style="font-size:42px;letter-spacing:.32em;margin-top:50px">PUNJABI POETRY</div>
    <div class="rule"></div>
    <div class="small">Sufi poetry of Punjab,<br>in its own script.</div>`, false), 4.5],
  [verse(false, false), 2.6],
  [verse(true, false), 2.6],
  [verse(true, true), 5],
  [scene(`<div class="small" style="letter-spacing:.22em;font-size:30px">THE POETS</div>
    <div class="ur" style="font-size:76px;line-height:2.3;margin-top:36px">بلھے شاہ<br>سلطان باہو · بابا فرید<br>وارث شاہ · شاہ حسین</div>
    <div class="rule"></div>
    <div class="en">One verse at a time,<br>with its meaning in English.</div>`), 5],
  [scene(`<div class="small" style="letter-spacing:.22em;font-size:30px">READ THEM ALL, FREE</div>
    <div style="font-size:118px;font-weight:700;margin-top:40px">punjabii.net</div>
    <div class="rule"></div>
    <div class="en">${poems.toLocaleString('en')} poems · ${poets} poets</div>
    <div class="en gold" style="margin-top:70px">Subscribe for new Shorts</div>`), 6],
];

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
for (const [i, [html]] of scenes.entries()) {
  await p.setContent(`<!doctype html><meta charset="utf-8"><style>${CSS}</style><body>${html}</body>`);
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: join(FR, `s${i}.png`) });
}
await b.close();

// video: one slow continuous zoom across all scenes (same zoom at every cross-fade, so text never doubles); scenes cross-fade
const X = 0.7, FPS = 30;
const args = ['-y', '-loglevel', 'error'];
scenes.forEach(([, d], i) => args.push('-loop', '1', '-t', String(d + X), '-i', join(FR, `s${i}.png`)));
const total = scenes.reduce((s, [, d]) => s + d, 0) + X;
// audio: a soft tanpura-like drone on D (our own, synthesized) with a gentle swell
const drone = `sine=f=73.42:d=${total}[a0];sine=f=110:d=${total}[a1];sine=f=146.83:d=${total}[a2];sine=f=220:d=${total}[a3];` +
  `[a0][a1][a2][a3]amix=inputs=4:weights=1 0.7 0.5 0.18,tremolo=f=0.35:d=0.35,lowpass=f=900,aecho=0.8:0.7:180|360:0.35|0.2,` +
  `volume=0.55,afade=t=in:d=2.5,afade=t=out:st=${total - 2.5}:d=2.5[aud]`;
const starts = scenes.map((_, i) => scenes.slice(0, i).reduce((s, [, d]) => s + d, 0));
let f = scenes.map(([, d], i) => `[${i}:v]scale=2160:-1,zoompan=z='1+0.00008*(on+${Math.round(starts[i] * FPS)})':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=${Math.round((d + X) * FPS)}:s=1080x1920:fps=${FPS},format=yuv420p,setsar=1[v${i}]`).join(';');
let prev = 'v0', off = 0;
for (let i = 1; i < scenes.length; i++) {
  off += scenes[i - 1][1];
  f += `;[${prev}][v${i}]xfade=transition=fade:duration=${X}:offset=${off.toFixed(2)}[x${i}]`; prev = `x${i}`;
}
f += `;[${prev}]fade=t=in:d=0.6,fade=t=out:st=${(total - 0.8).toFixed(2)}:d=0.8[vout];${drone}`;
const mp4 = join(OUT, 'intro-short.mp4');
execFileSync(FFMPEG, [...args, '-filter_complex', f, '-map', '[vout]', '-map', '[aud]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-profile:v', 'high',
  '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-t', String(total), mp4], { stdio: 'inherit' });
rmSync(FR, { recursive: true, force: true });

writeFileSync(join(OUT, 'description.txt'), `Title: پنجابی شاعری · Punjabi Poetry — Welcome #Shorts

Salaam 🌾 Sufi poetry of Punjab — Bulleh Shah, Sultan Bahu, Baba Farid, Waris Shah and Shah Hussain — in Shahmukhi, one verse at a time, with its meaning in English.

Read all ${poems.toLocaleString('en')} poems free: https://punjabii.net

#PunjabiPoetry #BullehShah #Shorts
`);
console.log('ok', mp4, total.toFixed(1) + 's');
