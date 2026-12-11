// Builds the pen-nib logo: SVG sources + PNG exports.  node build.mjs [--sheet]
import { writeFileSync, readFileSync } from 'node:fs';
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || '/home/azureuser/.local/tools/node_modules/playwright-core/index.mjs');
const C = { ink: '#1d1b18', cream: '#f4ecdc', sarson: '#e0a72e' };

// Nib drawn upright (tip at 100,152), then tilted. Drop sits under the tip.
const nib = (body, cut) => `
<g transform="translate(10 -12) rotate(40 100 100)">
  <path d="M80 26 H120 V40 C121 60 126 76 124 92 C121 114 110 132 100 152 C90 132 79 114 76 92 C74 76 79 60 80 40 Z" fill="${body}"/>
  <rect x="80" y="40" width="40" height="3.2" fill="${cut}"/>
  <path d="M100 98 V150" stroke="${cut}" stroke-width="3.2" stroke-linecap="round"/>
  <circle cx="100" cy="94" r="6.5" fill="${cut}"/>
</g>`;
// tip after transform ~ (78,126); the drop hangs a little below it
const drop = (c) => `<path d="M76 140 C82 151 88 158 88 166 A12 12 0 0 1 64 166 C64 158 70 151 76 140 Z" fill="${c}"/>`;
let FIT = '';
const mark = (bg, body, cut, d, round) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">${round ? `<circle cx="100" cy="100" r="100" fill="${bg}"/>` : `<rect width="200" height="200" fill="${bg}"/>`}<g id="m" transform="${FIT}">${nib(body, cut)}${drop(d)}</g></svg>`;

const b = await chromium.launch();
const p = await b.newPage();
await p.setContent(mark('#fff','#000','#fff','#000',false));
const bb = await p.evaluate(() => { const r = document.getElementById('m').getBBox(); return [r.x, r.y, r.width, r.height]; });
const k = 124 / Math.max(bb[2], bb[3]);
FIT = `translate(${100 - k*(bb[0]+bb[2]/2)} ${100 - k*(bb[1]+bb[3]/2)}) scale(${k})`;
console.log('bbox', bb, 'scale', k.toFixed(3));
const light = mark(C.cream, C.ink, C.cream, C.sarson, false);
const dark = mark(C.ink, C.cream, C.ink, C.sarson, false);
writeFileSync('logo-light.svg', light);
writeFileSync('logo-dark.svg', dark);

const font = (f) => readFileSync(`/home/azureuser/.t3/projects/punjabi-net/public/fonts/${f}`).toString('base64');
const css = `@font-face{font-family:Nas;src:url(data:font/woff2;base64,${font('nastaliq-core.woff2')})}
@font-face{font-family:Ser;src:url(data:font/woff2;base64,${font('serif-core.woff2')})}
*{margin:0}body{background:transparent}`;
const lockup = (bg, fg, svg) => `<div style="display:flex;align-items:center;gap:56px;padding:70px 90px;background:${bg};width:max-content">
  <div style="width:300px;height:300px;border-radius:50%;overflow:hidden">${svg}</div>
  <div style="color:${fg}"><div style="font-family:Nas;font-size:118px;line-height:1.9;direction:rtl">پنجابی شاعری</div>
  <div style="font-family:Ser;font-size:40px;letter-spacing:.32em;margin-top:18px;text-align:center">PUNJABI POETRY</div></div></div>`;

const shot = async (html, file, w, h) => {
  await p.setViewportSize({ width: w, height: h });
  await p.setContent(`<style>${css}</style>${html}`);
  await p.evaluate(() => document.fonts.ready);
  const el = await p.$('body > *');
  await el.screenshot({ path: file, omitBackground: true });
};
await shot(`<div style="width:1080px;height:1080px">${light}</div>`, 'avatar-1080.png', 1080, 1080);
await shot(`<div style="width:1080px;height:1080px">${dark}</div>`, 'avatar-dark-1080.png', 1080, 1080);
await shot(lockup(C.cream, C.ink, light), 'lockup-light.png', 1400, 500);
await shot(lockup(C.ink, C.cream, mark(C.ink, C.cream, C.ink, C.sarson, true)), 'lockup-dark.png', 1400, 500);
// review sheet: how it looks as an IG profile picture (circle) at several sizes
const circ = (s, svg) => `<div style="width:${s}px;height:${s}px;border-radius:50%;overflow:hidden;flex:none">${svg}</div>`;
await shot(`<div style="background:#121212;padding:40px;width:1100px;font-family:Ser;color:#ddd">
  <div style="display:flex;gap:40px;align-items:flex-end">${circ(320, light)}${circ(150, light)}${circ(77, light)}${circ(36, light)}
  <div style="width:30px"></div>${circ(150, dark)}${circ(56, dark)}</div>
  <div style="margin-top:36px;display:flex;flex-direction:column;gap:24px">${lockup(C.cream, C.ink, light)}</div></div>`, 'sheet.png', 1200, 1000);
await b.close();
console.log('ok');
