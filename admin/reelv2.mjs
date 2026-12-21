/**
 * The reel format of 2026-12-21 (owner: "rebuild the reel format"), made for reach:
 *  - hook first: the clip opens on a sung line at second 0, no title card; about 60 s, 4–5 couplets sung at a
 *    normal pace (chooseClip skips stretches with long held notes or gaps);
 *  - each line on its own screen, in three layers: Shahmukhi (large, the whole line lit while it is
 *    sung), Roman Punjabi, and a short English meaning;
 *  - motion all through: a slow zoom and a slowly turning rosette behind the text, lines sliding in;
 *  - a hook line at the top for the first seconds ("Bulleh Shah wrote this over 250 years ago"), then the poet;
 *  - the follow & subscribe card at the end.
 * Every frame is drawn in a headless browser at 25 fps and piped straight into ffmpeg.
 *
 * lines: [{ t, text, roman?, en?, refrain? }] with t in seconds from the start of the clip.
 */
import { createRequire } from 'node:module';
import { spawn, execSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { FFMPEG } from './posts.mjs';
import { PAPER_CSS, PAPER_HTML, SCENE_CSS, END_CSS, endCard, LOGO, esc } from './postrender.mjs';

const require = createRequire(join(homedir(), '.local/tools/'));
const { chromium } = require('playwright-core');
export const FPS = 25;
// The pen nib on dark ink: the nib turns cream, its slit and breather hole take the background.
const DARK = (svg) => svg.replaceAll('#1d1b18', '#f3ead8').replaceAll('fill="#f6f3ec"', 'fill="#171512"').replaceAll('stroke="#f6f3ec"', 'stroke="#171512"').replaceAll('#855c00', '#e0a72e');
export const CLIP_TARGET = 60;   // seconds (owner, 2026-12-21: 4–5 couplets in about a minute)
export const CLIP_MAX = 68;
const LONG = 14;                 // a line held longer than this (seconds to the next line) is a long pause: avoid it
const MAX_UNITS = 5;             // couplets (screens) per reel
const CARD = 3;                  // seconds of follow card at the end
const ROSETTE = (() => {
  // An eight-fold rosette in thin gold lines: a quiet geometric ornament in the manner of a manuscript border.
  let d = '';
  for (let k = 0; k < 16; k++) {
    const a = (k * Math.PI) / 8;
    const x = (r, b) => (500 + r * Math.cos(a + b)).toFixed(1), y = (r, b) => (500 + r * Math.sin(a + b)).toFixed(1);
    d += `<path d="M${x(120, 0)} ${y(120, 0)} Q${x(330, 0.32)} ${y(330, 0.32)} ${x(470, 0)} ${y(470, 0)} Q${x(330, -0.32)} ${y(330, -0.32)} ${x(120, 0)} ${y(120, 0)}Z"/>`;
  }
  return `<svg viewBox="0 0 1000 1000" width="1500" height="1500"><g fill="none" stroke="#e0a72e" stroke-width="1.6">${d}<circle cx="500" cy="500" r="120"/><circle cx="500" cy="500" r="470"/><circle cx="500" cy="500" r="485" stroke-width="0.8"/></g></svg>`;
})();

/** "Bulleh Shah wrote this over 250 years ago" from the poet's year of death. */
export function defaultHook(src, year = new Date().getUTCFullYear()) {
  const died = Number(/\d{3,4}/.exec(src.died ?? '')?.[0]);
  if (!died) return `A kalam by ${src.poetEn}`;
  const age = year - died;
  const round = age >= 100 ? Math.floor(age / 50) * 50 : Math.floor(age / 10) * 10;
  return `${src.poetEn} wrote this ${age - round >= 5 ? 'over ' : ''}${round} years ago`;
}

/**
 * Pick the stretch of the recording to use: about a minute, 4–5 couplets, sung at a normal pace.
 * Every start line is tried; a stretch scores one point per couplet it holds and loses heavily for each
 * couplet held longer than LONG seconds (long melismas and instrumental gaps lose viewers). Ties go to
 * the earlier stretch, so the opening couplet wins when it is sung normally. `start` forces the first couplet.
 * lines: [{t}] in source seconds. Returns { from, to, cardAt, lines } in source seconds.
 */
export function chooseClip(lines, { total, start, max = CLIP_MAX, target = CLIP_TARGET, lastEnd } = {}) {
  const endOf = (j) => (j + 1 < lines.length ? lines[j + 1].t - 0.3 : (lastEnd ?? total - CARD));
  let best = null;
  for (const i of start != null ? [start] : lines.map((_, k) => k)) {
    const from = Math.max(0, lines[i].t - 0.15);
    let j = i;
    while (j + 1 < lines.length && j + 1 - i < MAX_UNITS && endOf(j + 1) - from <= target + 4) j++;
    const n = j - i + 1;
    const slow = lines.slice(i, j + 1).filter((_, k) => endOf(i + k) - lines[i + k].t > LONG).length;
    const len = Math.min(endOf(j), from + max - CARD) - from;
    const score = n - 3 * slow - (len < 40 ? 2 : 0) - (len < 25 ? 4 : 0); // short reels only when nothing better exists
    if (!best || score > best.score) best = { score, i, j, from };
  }
  const { i, j, from } = best;
  const cardAt = Math.min(endOf(j), from + max - CARD);
  return { from, to: Math.min(total, cardAt + CARD), cardAt, lines: lines.slice(i, j + 1) };
}

export async function renderReel({ src, lines, D, cardAt, audio, from = 0, hook, out, stills }) {
  // Each line is lit from its start to the next line's start (or the card).
  const timeline = lines.map((l, i) => ({ ...l, end: Math.min(i + 1 < lines.length ? lines[i + 1].t : cardAt, cardAt) }));
  const halves = (s) => s.split(/(?<=،)\s*/).filter(Boolean);
  const lineHtml = timeline.map((l, i) => `<div class="ln${l.refrain ? ' r' : ''}" data-i="${i}">
<p class="sh">${halves(l.text).map((h) => `<span class="h"><span class="b">${esc(h)}</span><span class="w">${esc(h)}</span></span>`).join('')}</p>
${l.roman ? `<p class="ro">${esc(l.roman)}</p>` : ''}${l.en ? `<p class="en">${esc(l.en)}</p>` : ''}</div>`).join('');

  const html = `<!doctype html><html lang="pnb" dir="rtl"><head><meta charset="utf-8"><style>${PAPER_CSS()}${SCENE_CSS}${END_CSS}
html,body{overflow:hidden}
body{background:#171512;color:#f3ead8}
.paper{background:radial-gradient(80% 50% at 50% 40%,#25211b,transparent 75%),radial-gradient(120% 60% at 50% 110%,rgba(224,167,46,.10),transparent 60%)}
.grain{opacity:.18;mix-blend-mode:screen}
.border{border-color:rgba(224,167,46,.30)}.border::after{border-color:rgba(224,167,46,.14)}
#bg{position:absolute;inset:0;overflow:hidden;transform-origin:50% 45%}
#ros{position:absolute;left:50%;top:44%;width:1500px;height:1500px;margin:-750px 0 0 -750px;opacity:.16}
#glow{position:absolute;inset:0;background:radial-gradient(42% 26% at 50% 46%,rgba(224,167,46,.13),transparent 70%)}
#head{position:absolute;top:120px;left:0;right:0;display:flex;flex-direction:column;align-items:center}
#poet{display:flex;flex-direction:column;align-items:center}
#poet .pp{font-size:56px;line-height:1.5;color:#e0a72e}
#poet .pe{direction:ltr;font:600 26px S;letter-spacing:.24em;text-transform:uppercase;color:#a89f8f}
#hook{position:absolute;top:150px;left:90px;right:90px;text-align:center;direction:ltr;font:600 58px/1.3 S;color:#f3ead8;text-wrap:balance}
#stage{position:absolute;left:70px;right:70px;top:470px;height:900px}
.ln{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;opacity:0}
.sh{font-size:var(--fs,92px);line-height:1.9}
.h{display:block;position:relative}
.h .b{color:rgba(243,234,216,.30)}
.h .w{position:absolute;inset:0;color:#f6efe0;text-shadow:0 0 28px rgba(224,167,46,.35)}
.r .h .w{color:#e0a72e}
.ro{direction:ltr;font:500 44px/1.35 S;color:#e0a72e;margin-top:26px;text-wrap:balance}
.en{direction:ltr;font:400 36px/1.4 S;color:#c9bfae;margin-top:18px;font-style:italic;text-wrap:balance}
#site{position:absolute;bottom:430px;left:0;right:0;text-align:center;direction:ltr;font:600 30px S;letter-spacing:.12em;color:#e0a72e;opacity:.85}
#end{z-index:5;background:#171512}
.end .name{color:#f3ead8}.end .hen{color:#a89f8f}.end .cta{color:#e0a72e}.end .cen{color:#f3ead8}
.end .acc{background:rgba(255,255,255,.05);border-color:rgba(224,167,46,.4)}.end .acc div{color:#f3ead8}.end .acc small{color:#a89f8f}
</style></head><body>
<div id="bg">${PAPER_HTML}<div id="glow"></div><div id="ros">${ROSETTE}</div></div>
<div class="border"></div>
<div id="head"><div id="poet">${DARK(LOGO(96))}<div class="pp">${esc(src.poetPa)}</div><div class="pe">${esc(src.poetEn)}</div></div></div>
<div id="hook">${esc(hook)}</div>
<div id="stage">${lineHtml}</div>
<div id="site">punjabii.net</div>
${DARK(endCard())}
<script>
const T = ${JSON.stringify(timeline.map((l) => ({ t: l.t, end: l.end })))}, D = ${D}, CARD_AT = ${cardAt};
const $ = (q) => document.querySelector(q), ease = (x) => x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3);
const lines = [...document.querySelectorAll('.ln')];
// Fit each line once (after the fonts load): the biggest size at which every half sits on one row and the block fits.
window.fit = () => lines.forEach((ln) => {
  ln.style.opacity = 1;
  for (let fs = 104; fs >= 48; fs -= 2) {
    ln.style.setProperty('--fs', fs + 'px');
    const row = fs * 1.9;
    const tall = [...ln.querySelectorAll('.h')].some((h) => h.getBoundingClientRect().height > row * 1.3);
    if (!tall && ln.scrollHeight <= ln.clientHeight) break;
  }
  ln.style.opacity = 0;
  // Each half is lit in turn, for a share of the line's time that follows its length.
  const hs = [...ln.querySelectorAll('.h')], lens = hs.map((h) => h.textContent.length / 2), sum = lens.reduce((a, b) => a + b, 0);
  let acc = 0; ln._parts = hs.map((h, k) => { const a = acc / sum; acc += lens[k]; return { w: h.querySelector('.w'), a, b: acc / sum }; });
});
window.frame = (t) => {
  $('#bg').style.transform = 'scale(' + (1 + 0.06 * t / D).toFixed(4) + ')';
  $('#ros').style.transform = 'rotate(' + (t * 2.2).toFixed(2) + 'deg)';
  $('#glow').style.opacity = (0.75 + 0.25 * Math.sin(t * 0.8)).toFixed(3);
  const hk = t < 3.2 ? 1 : 1 - ease((t - 3.2) / 0.6);
  $('#hook').style.opacity = hk; $('#hook').style.transform = 'translateY(' + (-20 * (1 - hk)) + 'px)';
  $('#poet').style.opacity = 1 - hk;
  let cur = -1; for (let i = 0; i < T.length; i++) if (t >= T[i].t - 0.25) cur = i;
  lines.forEach((ln, i) => {
    const inT = ease((t - (T[i].t - 0.25)) / 0.35), outT = i < T.length - 1 ? ease((t - (T[i + 1].t - 0.25)) / 0.25) : 0;
    const op = i === cur ? inT : (i === cur - 1 ? 1 - outT : 0);
    ln.style.opacity = op.toFixed(3);
    ln.style.transform = 'translateY(' + (i === cur ? 40 * (1 - inT) : -40 * outT).toFixed(1) + 'px)';
    // The line being sung is lit as a whole (owner, 2026-12-21: no left-to-right fill).
    const lit = ease((t - T[i].t) / 0.3).toFixed(3);
    ln._parts.forEach(({ w }) => { w.style.opacity = lit; });
  });
  const e = ease((t - CARD_AT) / 0.5);
  $('#end').style.display = e > 0 ? 'flex' : 'none'; $('#end').style.opacity = e;
};
</script></body></html>`;

  const shell = execSync('ls -d ~/.cache/ms-playwright/chromium_headless_shell-*/chrome-*/headless_shell 2>/dev/null | tail -1', { shell: '/bin/bash', encoding: 'utf8' }).trim();
  const browser = await chromium.launch(shell ? { executablePath: shell } : {});
  if (stills) { // a contact sheet for checking the look: { times: [s, ...], dir }
    try {
      const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
      await page.setContent(html, { waitUntil: 'load' });
      await page.evaluate(async () => { await document.fonts.ready; window.fit(); });
      for (const t of stills.times) { await page.evaluate((x) => window.frame(x), t); await page.screenshot({ path: join(stills.dir, `still-${t}.jpg`), type: 'jpeg', quality: 85 }); }
    } finally { await browser.close(); }
    return { stills: stills.times.length };
  }
  const N = Math.round(D * FPS);
  const ff = spawn(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    ...(audio ? ['-ss', String(from), '-t', D.toFixed(3), '-i', audio] : ['-f', 'lavfi', '-t', D.toFixed(3), '-i', 'anullsrc=r=44100:cl=stereo']),
    '-map', '0:v', '-map', '1:a', '-af', `afade=t=in:d=0.06,afade=t=out:st=${Math.max(0, D - 1.4).toFixed(2)}:d=1.4`,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', String(FPS),
    '-c:a', 'aac', '-b:a', '192k', '-ar', '44100', '-ac', '2', '-movflags', '+faststart', '-t', D.toFixed(3), out], { stdio: ['pipe', 'ignore', 'inherit'] });
  const done = new Promise((res, rej) => ff.on('close', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c}`)))));
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluate(async () => { await document.fonts.ready; window.fit(); });
    for (let f = 0; f < N; f++) {
      await page.evaluate((t) => window.frame(t), f / FPS);
      const buf = await page.screenshot({ type: 'jpeg', quality: 90 });
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    }
  } finally {
    ff.stdin.end();
    await browser.close();
  }
  await done;
  return { seconds: D, frames: N };
}
