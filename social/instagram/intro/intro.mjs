/**
 * The account's first post: a 4-slide intro carousel (1080x1350) in the dark logo's colours.
 * Verse text is read from the poem file, never typed here.
 *   node social/instagram/intro/intro.mjs   ->  $POST_OUT (default /tmp/pn-post-intro)/slide-1.jpg … slide-4.jpg, caption.txt; delete after posting
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..', '..');
const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? '/home/azureuser/.local/tools/node_modules/playwright-core/index.mjs');
const font = (f) => `url(data:font/woff2;base64,${readFileSync(join(ROOT, 'public/fonts', f)).toString('base64')})`;
// Post files are temporary (owner rule 2026-12-11): written outside the repo, deleted once posted.
const OUT = process.env.POST_OUT ?? join(tmpdir(), 'pn-post-intro'); mkdirSync(OUT, { recursive: true });

// verse: Bulleh Shah, "علموں بس کریں او یار", first verse, third line-half pair
const poem = parse(readFileSync(join(ROOT, 'src/content/poems/almon-bs-krin-ao-iar.md'), 'utf8').split(/^---$/m)[1]);
const line = poem.verses[0].text.split('\n')[1].replace(/\s*۔\s*$/, '');   // جاندی عمر نہیں اعتبار، علموں بسّ کریں او یار
const [h1, h2] = line.split('،').map((s) => s.trim());
const poems = readdirSync(join(ROOT, 'src/content/poems')).filter((f) => f.endsWith('.md')).length;
const poets = readdirSync(join(ROOT, 'src/content/poets')).filter((f) => f.endsWith('.md')).length;

const logo = readFileSync(join(HERE, '..', 'profile/logo/logo-dark.svg'), 'utf8');
const C = { ink: '#1d1b18', cream: '#f4ecdc', sarson: '#e0a72e', dim: 'rgba(244,236,220,.62)' };
const CSS = `
@font-face{font-family:N;src:${font('nastaliq-core.woff2')}}@font-face{font-family:N;src:${font('nastaliq-ext.woff2')}}
@font-face{font-family:S;src:${font('serif-core.woff2')};font-weight:400 700}@font-face{font-family:S;src:${font('serif-ext.woff2')};font-weight:400 700}
*{margin:0;box-sizing:border-box}
body{width:1080px;height:1350px;overflow:hidden;background:${C.ink};color:${C.cream};font-family:S;position:relative}
.glow{position:absolute;inset:0;background:radial-gradient(70% 45% at 50% 42%,rgba(244,236,220,.06),transparent 70%)}
.frame{position:absolute;inset:44px;border:1.5px solid rgba(224,167,46,.35)}
.wrap{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 120px}
.ur{font-family:N;direction:rtl}
.mini{position:absolute;top:92px;left:0;right:0;display:flex;justify-content:center}
.mini svg{width:112px;height:112px;border-radius:50%}
.count{text-align:center;position:absolute;bottom:86px;left:0;right:0;font:600 22px S;letter-spacing:.3em;color:rgba(224,167,46,.7)}
.rule{width:120px;height:2px;background:${C.sarson};margin:44px auto}
.small{font-size:34px;line-height:1.5;color:${C.dim}}
.en{font-size:40px;line-height:1.45}
.gold{color:${C.sarson}}`;
const mini = `<div class="mini">${logo}</div>`;
const n = (i) => `<div class="count">${i} / 4</div>`;
const slide = (inner, i, withMini = true) => `<div class="glow"></div><div class="frame"></div>${withMini ? mini : ''}<div class="wrap">${inner}</div>${n(i)}`;

const slides = [
  slide(`<div style="width:300px;height:300px;border-radius:50%;overflow:hidden;box-shadow:0 0 0 2px rgba(224,167,46,.45)">${logo}</div>
    <div class="ur" style="font-size:150px;line-height:1.9;margin-top:40px">پنجابی شاعری</div>
    <div style="font-size:40px;letter-spacing:.32em;margin-top:48px">PUNJABI POETRY</div>
    <div class="rule"></div>
    <div class="small">Punjabi poetry in its own script,<br>with its meaning in English.</div>`, 1, false),
  slide(`<div class="ur" style="font-size:96px;line-height:2.1">${h1}،</div>
    <div class="ur" style="font-size:96px;line-height:2.1">${h2}</div>
    <div class="rule"></div>
    <div class="en">“Life slips away and cannot be trusted;<br>enough of book-learning, my friend.”</div>
    <div class="ur gold" style="font-size:54px;line-height:2;margin-top:40px">بلھے شاہ</div>
    <div class="small" style="font-size:28px;letter-spacing:.2em">BULLEH SHAH</div>`, 2),
  slide(`<div class="small" style="letter-spacing:.2em;font-size:28px">WHAT YOU WILL FIND HERE</div>
    <div class="ur" style="font-size:66px;line-height:2.2;margin-top:30px">بلھے شاہ · سلطان باہو · بابا فرید<br>وارث شاہ · شاہ حسین</div>
    <div class="rule"></div>
    <div class="en">Kafis, shaloks and qisse of the Sufi poets,<br>in Shahmukhi, with simple English meanings.</div>
    <div class="en gold" style="margin-top:36px">A new poem every two days.</div>`, 3),
  slide(`<div class="small" style="letter-spacing:.2em;font-size:28px">READ THEM ALL, FREE</div>
    <div style="font-size:112px;font-weight:700;margin-top:34px;letter-spacing:.01em">punjabii.net</div>
    <div class="rule"></div>
    <div class="en">${poems.toLocaleString('en')} poems · ${poets} poets</div>
    <div class="small" style="margin-top:14px">The full text of every poem, in Shahmukhi.</div>
    <div class="en gold" style="margin-top:56px">Link in bio</div>`, 4),
];

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1080, height: 1350 } });
for (const [i, html] of slides.entries()) {
  await p.setContent(`<!doctype html><meta charset="utf-8"><style>${CSS}</style><body>${html}</body>`);
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: join(OUT, `slide-${i + 1}.jpg`), type: 'jpeg', quality: 93 });
}
await b.close();
writeFileSync(join(OUT, 'caption.txt'), `Salaam 🌾 This is پنجابی شاعری: the poetry of Bulleh Shah, Sultan Bahu, Baba Farid, Waris Shah and Shah Hussain, in its own script, with the meaning in English.

A new poem here every two days. Read all ${poems.toLocaleString('en')} poems free at punjabii.net (link in bio).

#punjabipoetry #پنجابی_شاعری #bullehshah
`);
console.log('ok', poems, poets, '|', h1, '|', h2);
