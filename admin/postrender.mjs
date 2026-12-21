/**
 * Renders a post to a 1080x1920 MP4: the site's paper look, the poem's lines arriving one at a time as
 * they are sung, the audio the owner chose. Plain layout, no illustrations.
 * One still picture per state, joined with short cross-fades by ffmpeg (fast on a small server).
 */
import { createRequire } from 'node:module';
import { execFileSync, execSync } from 'node:child_process';
import { readFileSync, mkdirSync, rmSync, readdirSync, renameSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { REPO } from './config.mjs';
import { db } from './db.mjs';
import { renderReel, defaultHook } from './reelv2.mjs';
import { poem, get, update, json, mediaPath, postDir, FFMPEG, cleanTimings, MAX_SECONDS, reelLines, scriptLines, ensureDir } from './posts.mjs';

const require = createRequire(join(homedir(), '.local/tools/'));
const { chromium } = require('playwright-core');
const FPS = 30, FADE = 0.4, PER_PAGE = 5;
export const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const font = (f) => `url(data:font/woff2;base64,${readFileSync(join(REPO, 'public/fonts', f)).toString('base64')})`;
// The pen nib and ink drop (social/instagram/profile/logo/logo-light.svg), on the reel's paper with no background square.
export const LOGO = (size) => `<svg width="${size}" height="${size}" viewBox="0 0 200 200"><g transform="translate(10.62 26.1) scale(0.7635)"><g transform="translate(10 -12) rotate(40 100 100)"><path d="M80 26 H120 V40 C121 60 126 76 124 92 C121 114 110 132 100 152 C90 132 79 114 76 92 C74 76 79 60 80 40 Z" fill="#1d1b18"/><rect x="80" y="40" width="40" height="3.2" fill="#f6f3ec"/><path d="M100 98 V150" stroke="#f6f3ec" stroke-width="3.2" stroke-linecap="round"/><circle cx="100" cy="94" r="6.5" fill="#f6f3ec"/></g><path d="M76 140 C82 151 88 158 88 166 A12 12 0 0 1 64 166 C64 158 70 151 76 140 Z" fill="#e0a72e"/></g></svg>`;

// Where to find us, for the end card: the accounts as the dashboard last read them.
const fact = (k) => { try { return JSON.parse(db.prepare('select value from fact where key = ?').get(k)?.value ?? 'null'); } catch { return null; } };
const IG_ICON = `<svg width="54" height="54" viewBox="0 0 24 24" fill="none" stroke="#855c00" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.4" cy="6.6" r="1" fill="#855c00" stroke="none"/></svg>`;
const YT_ICON = `<svg width="60" height="54" viewBox="0 0 26 24"><rect x="1" y="4" width="24" height="16" rx="5" fill="#855c00"/><path d="M10.5 8.5v7l6-3.5z" fill="#f6f3ec"/></svg>`;

// The paper every frame sits on (fonts, page colour, grain, border).
export const PAPER_CSS = () => `@font-face{font-family:N;src:${font('nastaliq-core.woff2')}}@font-face{font-family:N;src:${font('nastaliq-ext.woff2')}}
@font-face{font-family:S;src:${font('serif-core.woff2')};font-weight:400 700}@font-face{font-family:S;src:${font('serif-ext.woff2')};font-weight:400 700}
*{margin:0;box-sizing:border-box}
body{width:1080px;height:1920px;overflow:hidden;background:#f6f3ec;color:#23211d;font-family:N;position:relative}
.paper{position:absolute;inset:0;background:radial-gradient(80% 50% at 50% 35%,#fbf9f4,transparent 75%),radial-gradient(120% 60% at 50% 110%,rgba(133,92,0,.07),transparent 60%)}
.grain{position:absolute;inset:0;opacity:.35;mix-blend-mode:multiply}
.border{position:absolute;inset:44px;border:1.5px solid rgba(133,92,0,.28)}
.border::after{content:"";position:absolute;inset:10px;border:1px solid rgba(133,92,0,.14)}
`;
export const SCENE_CSS = `.scene{position:absolute;inset:44px;display:none;flex-direction:column;align-items:center;justify-content:center;text-align:center}`;
export const PAPER_HTML = `<div class="paper"></div>
<svg class="grain" width="1080" height="1920"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .45  0 0 0 0 .35  0 0 0 0 .3  0 0 0 .5 0"/></filter><rect width="100%" height="100%" filter="url(#g)"/></svg>
<div class="border"></div>
`;
// The closing card: who we are, then where to follow us (owner request 2026-12-20: ask viewers to follow and subscribe).
export const END_CSS = `.end .name{direction:ltr;font:600 80px S;color:#23211d;margin-top:30px}
.end .hook{font-size:60px;line-height:1.9;margin-top:24px}
.end .hen{direction:ltr;font:400 38px S;color:#77736b}
.end .cta{font-size:62px;line-height:1.75;color:#855c00;margin-top:50px}
.end .cen{direction:ltr;font:600 34px S;letter-spacing:.2em;text-transform:uppercase;color:#23211d;margin-top:4px}
.end .acc{direction:ltr;display:flex;flex-direction:column;align-items:flex-start;gap:26px;margin-top:44px;padding:34px 54px;border:1.5px solid rgba(133,92,0,.35);border-radius:28px;background:rgba(255,255,255,.35)}
.end .acc div{display:flex;align-items:center;gap:26px;font:600 44px S;color:#23211d}
.end .acc span{text-align:left}
.end .acc small{font:400 30px S;color:#77736b;display:block}`;
export function endCard() {
  const ig = { username: 'punjabi_poetry_sanjhi', ...fact('ig.account') }, yt = { title: 'Punjabi-Hub', ...fact('yt.channel') };
  return `<div class="scene end" id="end">${LOGO(200)}<div class="name">punjabii.net</div><div class="hen">to help you read Punjabi poetry</div>
<div class="cta">ساڈے نال جُڑے رہو<br>فالو تے سبسکرائب کرو</div><div class="cen">Follow &amp; Subscribe</div>
<div class="acc"><div>${IG_ICON}<span><small>Instagram</small>@${esc(ig.username)}</span></div><div>${YT_ICON}<span><small>YouTube</small>${esc(yt.title)}</span></div></div></div>`;
}

/**
 * Puts the current end card over a finished video from `at` seconds to the end (cross-fading in), keeping its sound.
 * For videos whose source audio is gone: the reel is not rendered again, only its closing card is replaced.
 */
export async function stampEndCard(file, at) {
  const still = `${file}.end.jpg`, tmp = `${file}.tmp.mp4`;
  const html = `<!doctype html><html lang="pnb" dir="rtl"><head><meta charset="utf-8"><style>${PAPER_CSS()}${SCENE_CSS}${END_CSS}</style></head><body>${PAPER_HTML}${endCard()}</body></html>`;
  const shell = execSync('ls -d ~/.cache/ms-playwright/chromium_headless_shell-*/chrome-*/headless_shell 2>/dev/null | tail -1', { shell: '/bin/bash', encoding: 'utf8' }).trim();
  const browser = await chromium.launch(shell ? { executablePath: shell } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => { document.querySelector('#end').style.display = 'flex'; });
    await page.screenshot({ path: still, type: 'jpeg', quality: 92 });
  } finally { await browser.close(); }
  const st = Math.max(0, at - FADE / 2);
  try {
    execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-i', file, '-loop', '1', '-framerate', String(FPS), '-i', still,
      '-filter_complex', `[1:v]format=yuva420p,fade=t=in:st=${st.toFixed(3)}:d=${FADE}:alpha=1[e];[0:v][e]overlay=enable='gte(t,${st.toFixed(3)})':shortest=1,format=yuv420p[v]`,
      '-map', '[v]', '-map', '0:a', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-r', String(FPS), '-c:a', 'copy', '-movflags', '+faststart', tmp], { stdio: ['ignore', 'ignore', 'inherit'] });
    renameSync(tmp, file);
  } finally { rmSync(still, { force: true }); rmSync(tmp, { force: true }); }
}

function pagesOf(lines) {
  // Consecutive timed lines of the same verse share a page, at most PER_PAGE to a page.
  const pages = [];
  for (const l of lines) {
    const last = pages.at(-1);
    if (last && last.verse === l.verse && last.lines.length < PER_PAGE) last.lines.push(l);
    else pages.push({ verse: l.verse, lines: [l] });
  }
  return pages;
}

/** The reel as it goes to Instagram: the post's own audio (the singer), lines as sung. Then the YouTube cut. */
export async function renderPost(id) {
  const p = get(id);
  const src = poem(p.poem);
  const D = Math.min(MAX_SECONDS, (p.a_to ?? p.audio_secs) - (p.a_from ?? 0));
  if (!p.audio || !(D > 5)) throw new Error('Upload the audio first, or choose tap-along and set the length.');
  const timed = scriptLines(p, D) ?? (() => {
    const times = cleanTimings(json(p.timings, []), src.lines.length, D);
    return reelLines(p, src).map((l, i) => ({ ...l, t: times[i] })).filter((l) => l.t != null);
  })();
  // The reel format of 2026-12-21 (admin/reelv2.mjs): one line per screen, lit as sung, Roman and English under it.
  const lastStart = timed.at(-1)?.t ?? 0;
  const cardAt = p.card_at > lastStart + 1 && p.card_at < D - 1 ? p.card_at : Math.max(lastStart + 3, D - 3);
  const r = await renderReel({ src, lines: timed, D, cardAt, audio: p.tap ? null : p.audio, from: p.a_from ?? 0, hook: p.hook || defaultHook(src), out: mediaPath(id, 'video.mp4') });
  update(id, { video: mediaPath(id, 'video.mp4'), video_secs: D, status: 'draft', error: null });
  if (needsYouTubeCut(p)) await renderYouTubeCut(id);
  return r;
}

/**
 * YouTube gets the same sung reel as Instagram (owner, 2026-12-21: the sung Shorts get 3-6x the views of the
 * symphony ones). The symphony cut below (rule of 2026-12-19, now retired) stays available but is not used.
 */
export const needsYouTubeCut = () => false;
export async function renderYouTubeCut(id) {
  const p = get(id);
  const src = poem(p.poem);
  const sung = scriptLines(p, Infinity) ?? (() => {
    const times = cleanTimings(json(p.timings, []), src.lines.length, Infinity);
    const timedLines = reelLines(p, src).filter((_, i) => times[i] != null);
    return timedLines.length ? timedLines : reelLines(p, src);
  })();
  const seen = new Set();
  const lines = sung.filter((l) => !seen.has(l.text) && seen.add(l.text));
  ensureDir(id);
  const wav = mediaPath(id, 'yt-symphony.wav');
  const py = join(homedir(), '.local/tts-venv/bin/python');
  try {
    const m = JSON.parse(execFileSync(py, ['-I', join(REPO, 'admin/symphony.py'), wav, String(lines.length), '--seed', String(1 + Math.floor(Math.random() * 9999))], { encoding: 'utf8', timeout: 600_000 }));
    const timed = lines.map((l, i) => ({ text: l.text, verse: l.verse, refrain: l.refrain, t: m.timings[i] }));
    await renderVideo(p, src, { timed, D: m.seconds, audio: wav, from: 0, cardAt: null, out: mediaPath(id, 'video-yt.mp4') });
  } finally { rmSync(wav, { force: true }); }
  return mediaPath(id, 'video-yt.mp4');
}

async function renderVideo(p, src, { timed, D, audio, from, cardAt, out }) {
  const id = p.id;
  if (!timed.length) throw new Error('Mark when at least one line starts.');
  const pages = pagesOf(timed);
  pages.forEach((pg, pi) => pg.lines.forEach((l, k) => { l.page = pi; l.k = k; }));

  // The states, each from its start time: the title card, every line arriving, the end card.
  const lastStart = timed.at(-1).t;
  const endAt = cardAt > lastStart + 1 && cardAt < D - 1 ? cardAt : Math.min(D - 1.5, Math.max(lastStart + 3, D - 3));
  const states = [{ at: 0, kind: 'title' }, ...timed.map((l) => ({ at: l.t, kind: 'line', page: l.page, k: l.k })), { at: Math.max(endAt, lastStart + 1.2), kind: 'end' }];
  if (states[1].at < 0.8) states.splice(0, 1); // the first line starts right away: no title card

  const dir = postDir(id), frames = join(dir, `frames-${Date.now()}`);
  rmSync(frames, { recursive: true, force: true });
  mkdirSync(frames, { recursive: true });

  const pageHtml = pages.map((pg, pi) => `<div class="pg" data-p="${pi}">${pg.lines.map((l, k) => `<p class="l${l.refrain ? ' r' : ''}" data-k="${k}">${esc(l.text).split(/(?<=،)\s*/).map((h) => `<span class="h">${h}</span>`).join('')}</p>`).join('')}</div>`).join('');
  const html = `<!doctype html><html lang="pnb" dir="rtl"><head><meta charset="utf-8"><style>
${PAPER_CSS()}.top{position:absolute;top:90px;left:0;right:0;display:flex;flex-direction:column;align-items:center;gap:4px}
.kicker{font-size:40px;color:#855c00;opacity:.85}
${SCENE_CSS}.title{font-size:96px;line-height:1.7;color:#855c00;padding:0 60px;text-wrap:balance}
.rule{width:150px;height:2px;background:rgba(133,92,0,.5);margin:26px auto 30px}
.pname{font-size:66px;line-height:1.5}
.pen{direction:ltr;font:600 30px S;letter-spacing:.22em;text-transform:uppercase;color:#77736b;margin-top:8px}
.pg{position:absolute;inset:300px 90px 420px;display:none;flex-direction:column;justify-content:center;align-items:center;text-align:center}
.l{font-size:var(--fs,80px);line-height:1.95;text-wrap:balance;opacity:0}
.l .h{display:block}.l.on{opacity:.55}.l.cur{opacity:1}
.l.r{color:#855c00}
.vfoot{position:absolute;bottom:170px;left:0;right:0;text-align:center;display:none}
.vfoot .pname{font-size:52px;color:#855c00}.vfoot .pen{font-size:24px}
${END_CSS}</style></head><body>
${PAPER_HTML}<div class="top" id="top">${LOGO(140)}<div class="kicker">${esc(src.formPa)}</div></div>
<div class="scene" id="title"><div class="title">${esc(src.title)}</div><div class="rule"></div><div class="pname">${esc(src.poetPa)}</div><div class="pen">${esc(src.poetEn)}</div></div>
${pageHtml}
<div class="vfoot" id="foot"><div class="pname">${esc(src.poetPa)}</div><div class="pen">${esc(src.poetEn)}</div></div>
${endCard()}
</body></html>`;

  const shell = execSync('ls -d ~/.cache/ms-playwright/chromium_headless_shell-*/chrome-*/headless_shell 2>/dev/null | tail -1', { shell: '/bin/bash', encoding: 'utf8' }).trim();
  const browser = await chromium.launch(shell ? { executablePath: shell } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    // The biggest type size at which each comma half fits on one row (two rows at small sizes) and the whole page fits.
    await page.evaluate(() => {
      document.querySelectorAll('.pg').forEach((pg) => {
        pg.style.display = 'flex';
        for (let fs = 104; fs >= 40; fs -= 2) {
          pg.style.setProperty('--fs', `${fs}px`);
          // Each comma half on one row where the size allows (a row is 1.95 x the type size).
          const row = fs * 1.95;
          const tall = [...pg.querySelectorAll('.h')].some((h) => h.getBoundingClientRect().height > row * (fs > 56 ? 1.3 : 2.3));
          if (!tall && pg.scrollHeight <= pg.clientHeight) break;
        }
        pg.style.display = 'none';
      });
    });
    for (let i = 0; i < states.length; i++) {
      await page.evaluate((s) => {
        const $ = (q) => document.querySelector(q);
        $('#title').style.display = s.kind === 'title' ? 'flex' : 'none';
        $('#end').style.display = s.kind === 'end' ? 'flex' : 'none';
        $('#top').style.display = s.kind === 'line' ? 'flex' : 'none';
        $('#foot').style.display = s.kind === 'line' ? 'block' : 'none';
        document.querySelectorAll('.pg').forEach((pg) => {
          const show = s.kind === 'line' && Number(pg.dataset.p) === s.page;
          pg.style.display = show ? 'flex' : 'none';
          if (show) pg.querySelectorAll('.l').forEach((l) => { const k = Number(l.dataset.k); l.className = `l${l.classList.contains('r') ? ' r' : ''}${k < s.k ? ' on' : k === s.k ? ' cur' : ''}`; });
        });
      }, states[i]);
      await page.screenshot({ path: join(frames, `${String(i).padStart(3, '0')}.jpg`), type: 'jpeg', quality: 92 });
    }
  } finally { await browser.close(); }

  // Join the stills: each fade is centred on the moment the next state starts.
  const N = states.length;
  const s = states.map((x, i) => (i === 0 ? 0 : Math.max(0, x.at - FADE / 2)));
  const len = (i) => (i + 1 < N ? s[i + 1] + FADE - s[i] : D - s[i] + 0.5);
  const inputs = states.flatMap((_, i) => ['-loop', '1', '-framerate', String(FPS), '-t', len(i).toFixed(3), '-i', join(frames, `${String(i).padStart(3, '0')}.jpg`)]);
  let chain = '', prev = '0:v';
  for (let i = 1; i < N; i++) { chain += `[${prev}][${i}:v]xfade=transition=fade:duration=${FADE}:offset=${s[i].toFixed(3)}[v${i}];`; prev = `v${i}`; }
  chain += `[${prev}]format=yuv420p[v]`;
  const af = `afade=t=in:d=0.4,afade=t=out:st=${Math.max(0, D - 1.6).toFixed(2)}:d=1.6`;
  execFileSync(FFMPEG, ['-y', '-loglevel', 'error', ...inputs, ...(!audio ? ['-f', 'lavfi', '-t', D.toFixed(3), '-i', 'anullsrc=r=44100:cl=stereo'] : ['-ss', String(from), '-t', D.toFixed(3), '-i', audio]),
    '-filter_complex', N > 1 ? chain : `[0:v]format=yuv420p[v]`, '-map', '[v]', '-map', `${N}:a`, '-af', af,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-r', String(FPS), '-c:a', 'aac', '-b:a', '192k', '-ar', '44100', '-ac', '2',
    '-movflags', '+faststart', '-t', D.toFixed(3), out], { stdio: ['ignore', 'ignore', 'inherit'] });
  rmSync(frames, { recursive: true, force: true });
  return { seconds: D, states: N };
}
