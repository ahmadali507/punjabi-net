/**
 * YouTube channel banner, dark theme. 2560x1440 (YouTube's recommended size, < 6 MB).
 * Logo and text stay inside the 1546x423 centre area that every device shows; outside it only decoration (seen on TV/desktop).
 *   node social/youtube/brand/banner.mjs  ->  banner-2560x1440.png (+ $GUIDE=1: banner-guide.png with the safe areas drawn, for checking)
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..', '..');
const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? '/home/azureuser/.local/tools/node_modules/playwright-core/index.mjs');
const font = (f) => `url(data:font/woff2;base64,${readFileSync(join(ROOT, 'public/fonts', f)).toString('base64')})`;
const logo = readFileSync(join(ROOT, 'social/instagram/profile/logo/logo-dark.svg'), 'utf8');
const C = { ink: '#1d1b18', cream: '#f4ecdc', sarson: '#e0a72e' };
const W = 2560, H = 1440, SW = 1546, SH = 423;           // safe area, centred
const sx = (W - SW) / 2, sy = (H - SH) / 2;

// faint calligraphy rows behind everything (poet names), visible mainly on wide screens
const names = ['بلھے شاہ', 'سلطان باہو', 'بابا فرید', 'وارث شاہ', 'شاہ حسین', 'میاں محمد بخش', 'خواجہ غلام فرید'];
const row = (i) => Array.from({ length: 9 }, (_, k) => names[(i * 3 + k) % names.length]).join('   ·   ');
const rows = Array.from({ length: 7 }, (_, i) => `<div class="row" style="top:${i * 210 - 40}px;left:${i % 2 ? -260 : -60}px">${row(i)}</div>`).join('');

const html = (guide) => `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:N;src:${font('nastaliq-core.woff2')}}@font-face{font-family:N;src:${font('nastaliq-ext.woff2')}}
@font-face{font-family:S;src:${font('serif-core.woff2')};font-weight:400 700}@font-face{font-family:S;src:${font('serif-ext.woff2')};font-weight:400 700}
*{margin:0;box-sizing:border-box}
body{width:${W}px;height:${H}px;overflow:hidden;background:${C.ink};color:${C.cream};font-family:S;position:relative}
.row{position:absolute;white-space:nowrap;font-family:N;direction:rtl;font-size:84px;line-height:1;color:rgba(244,236,220,.045)}
.fade{position:absolute;inset:0;background:radial-gradient(48% 38% at 50% 50%,${C.ink} 55%,rgba(29,27,24,.55) 80%,rgba(29,27,24,0) 100%)}
.band{position:absolute;left:0;right:0;height:2px;background:linear-gradient(90deg,transparent,rgba(224,167,46,.55) 25%,rgba(224,167,46,.55) 75%,transparent)}
.safe{position:absolute;left:${sx}px;top:${sy}px;width:${SW}px;height:${SH}px;display:flex;align-items:center;justify-content:center;gap:64px}
.mark{width:300px;height:300px;flex:none;border-radius:50%;overflow:hidden;box-shadow:0 0 0 3px rgba(224,167,46,.5)}
.mark svg{width:100%;height:100%;display:block}
.txt{display:flex;flex-direction:column;align-items:flex-start}
.ur{font-family:N;direction:rtl;font-size:120px;line-height:1.5;margin-top:-30px}
.en{font-size:42px;letter-spacing:.34em;margin-top:52px}
.tag{font-size:31px;color:rgba(244,236,220,.66);margin-top:26px;letter-spacing:.04em}
.tag b{color:${C.sarson};font-weight:600}
.g{position:absolute;border:4px dashed}
</style><body>
${rows}<div class="fade"></div>
<div class="band" style="top:${sy - 70}px"></div><div class="band" style="top:${sy + SH + 68}px"></div>
<div class="safe">
  <div class="mark">${logo}</div>
  <div class="txt">
    <div class="ur">پنجابی شاعری</div>
    <div class="en">PUNJABI POETRY</div>
    <div class="tag">Sufi poetry of Punjab, one verse at a time &nbsp;·&nbsp; <b>punjabii.net</b></div>
  </div>
</div>
${guide ? `<div class="g" style="left:${sx}px;top:${sy}px;width:${SW}px;height:${SH}px;border-color:#3ae374"></div>
<div class="g" style="left:${(W - 2560) / 2}px;top:${(H - 423) / 2}px;width:2560px;height:423px;border-color:#18dcff"></div>` : ''}
</body>`;

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: W, height: H } });
for (const guide of [false, ...(process.env.GUIDE ? [true] : [])]) {
  await p.setContent(html(guide));
  await p.evaluate(() => document.fonts.ready);
  // check the text block really sits inside the safe area
  const r = await p.evaluate(() => { const a = document.querySelector('.safe').getBoundingClientRect(), u = [...document.querySelectorAll('.mark,.ur,.en,.tag')].map((e) => e.getBoundingClientRect());
    return { l: Math.min(...u.map((x) => x.left)) - a.left, r: a.right - Math.max(...u.map((x) => x.right)), t: Math.min(...u.map((x) => x.top)) - a.top, b: a.bottom - Math.max(...u.map((x) => x.bottom)) }; });
  if (!guide) console.log('margins inside safe area (px):', JSON.stringify(r));
  await p.screenshot({ path: join(process.env.OUT ?? HERE, guide ? 'banner-guide.png' : 'banner-2560x1440.png') });
}
await b.close();
