/**
 * Full-screen illustrated scenes for story reels (owner, 2026-12-21: "use the illustrated scenes, like before",
 * after AI pictures came out with broken faces and hands). Hand-drawn SVG in the manner of
 * social/instagram/scenes.mjs: flat silhouettes, no faces or fingers, layered skies, water and reeds.
 * 1080×1920, the lower third kept quiet for subtitles.
 * Moving parts carry a class that storyreel.mjs animates (Web Animations, seeked frame by frame):
 * .tw twinkle · .bob float · .sway rock (from the base) · .shim water shimmer · .drift slow move (--x)
 * .ring ripple outwards · .flick flame flicker · .flash lightning · .rain falling · .wave roll · .drip clay running.
 */
const W = 1080, H = 1920;
const NIGHT_INK = '#070a12', RED = '#a32a2b', RED_D = '#6e1b1d', FIRED = '#b4612f', FIRED_D = '#7a3a1a', RAW = '#9b958a', RAW_D = '#6d685f', GOLD = '#e0a72e';

let seed = 7;
const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const sky = (id, stops) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;
const glow = (id, c, o = 0.9) => `<radialGradient id="${id}"><stop offset="0" stop-color="${c}" stop-opacity="${o}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;
const stars = (n, y0, y1) => Array.from({ length: n }, () => `<circle class="tw" cx="${(r() * W).toFixed(0)}" cy="${(y0 + r() * (y1 - y0)).toFixed(0)}" r="${(1 + r() * 2.4).toFixed(1)}" fill="#f6ecd0" style="--d:${(1.6 + r() * 2.6).toFixed(1)}s;--k:${(r() * 2).toFixed(1)}s"/>`).join('');
const moon = (x, y, rad, u, c = '#f4e6bd') => `<circle cx="${x}" cy="${y}" r="${rad * 4.5}" fill="url(#mg${u})" opacity=".55"/><circle cx="${x}" cy="${y}" r="${rad}" fill="${c}"/><circle cx="${x - rad * 0.3}" cy="${y - rad * 0.2}" r="${rad * 0.18}" fill="#000" opacity=".05"/><circle cx="${x + rad * 0.25}" cy="${y + rad * 0.3}" r="${rad * 0.12}" fill="#000" opacity=".05"/>`;
/** A shimmering light path on water under (x), from y0 down to y1, widening. */
const lightPath = (x, y0, y1, c, n = 26) => Array.from({ length: n }, (_, i) => { const t = i / n, y = y0 + (y1 - y0) * t * t, w = 30 + 260 * t * (0.6 + r() * 0.6); return `<path class="shim" style="--k:${(r() * 3).toFixed(2)}s" d="M${(x - w / 2 + (r() - 0.5) * 60).toFixed(0)} ${y.toFixed(0)} h${w.toFixed(0)}" stroke="${c}" stroke-width="${(2 + t * 6).toFixed(1)}" stroke-linecap="round" opacity=".6"/>`; }).join('');
const reeds = (x0, x1, y, c, hMin = 90, hMax = 220, n = 24) => Array.from({ length: n }, () => { const x = x0 + r() * (x1 - x0), h = hMin + r() * (hMax - hMin), b = (r() * 40 - 20).toFixed(0); return `<path class="sway" style="--k:${(r() * 3).toFixed(1)}s;--d:${(3 + r() * 2).toFixed(1)}s" d="M${x.toFixed(0)} ${y} q${b / 2} ${-h / 2} ${b} ${-h}" stroke="${c}" stroke-width="${(3 + r() * 3).toFixed(1)}" fill="none" stroke-linecap="round"/>`; }).join('');
const treeline = (y, c, amp = 60) => { let d = `M0 ${y}`; for (let x = 0; x <= W; x += 30) d += ` L${x} ${(y - r() * amp - (x % 90 === 0 ? amp * 0.6 : 0)).toFixed(0)}`; return `<path d="${d} L${W} ${y + 40} L0 ${y + 40} Z" fill="${c}"/>`; };
const fog = (y, h, o, x = '120px') => `<g class="drift" style="--x:${x}"><ellipse cx="300" cy="${y}" rx="520" ry="${h}" fill="#c9d3e6" opacity="${o}"/><ellipse cx="900" cy="${y + h * 0.4}" rx="480" ry="${h * 0.8}" fill="#c9d3e6" opacity="${o * 0.8}"/></g>`;
const bird = (x, y, k = 1, c = '#111') => `<path d="M${x} ${y} q${10 * k} ${-10 * k} ${20 * k} 0 q${10 * k} ${-10 * k} ${20 * k} 0" fill="none" stroke="${c}" stroke-width="${3.4 * k}" stroke-linecap="round"/>`;
const rings = (x, y, n, rx, c) => Array.from({ length: n }, (_, i) => `<ellipse class="ring" style="--k:${(i * 1.1).toFixed(1)}s" cx="${x}" cy="${y}" rx="${rx}" ry="${rx * 0.22}" fill="none" stroke="${c}" stroke-width="3"/>`).join('');

/** A clay pot (matka): round body, short neck, lip. kind 'fired' or 'raw'. Centre of the body at 0,0, radius 50. */
const pot = (kind = 'fired', crack = false) => {
  const [a, b] = kind === 'raw' ? [RAW, RAW_D] : [FIRED, FIRED_D];
  return `<g><ellipse cx="0" cy="4" rx="52" ry="48" fill="${b}"/><ellipse cx="-6" cy="0" rx="48" ry="46" fill="${a}"/>
<rect x="-17" y="-58" width="34" height="16" fill="${b}"/><ellipse cx="0" cy="-58" rx="23" ry="7" fill="${a}"/><ellipse cx="0" cy="-58" rx="14" ry="4" fill="#1a120c"/>
${kind === 'fired' ? `<path d="M-40 -6 Q0 6 40 -6" stroke="#e6b27a" stroke-width="3" fill="none" opacity=".6"/><path d="M-36 12 Q0 22 36 12" stroke="#5a2a12" stroke-width="3" fill="none" opacity=".5"/>` : `<ellipse cx="-22" cy="-18" rx="10" ry="6" fill="#bfb9ad" opacity=".5"/>`}
${crack ? `<path d="M6 -42 l-8 18 l10 10 l-12 20 l8 14 l-6 18" stroke="#3a352e" stroke-width="3" fill="none" stroke-linejoin="round"/>` : ''}</g>`;
};

/** Sohni seen from behind: red dupatta over the head and down the back, dark kameez, shalwar. Feet at 0,0, about 420 tall. */
const sohni = ({ potKind = 'fired', ink = NIGHT_INK, crack = false } = {}) => `<g>
<path d="M-40 -96 Q-34 -40 -22 -6 L-6 -6 L-2 -96 Z M40 -96 Q34 -40 22 -6 L6 -6 L2 -96 Z" fill="${ink}"/>
<path d="M-24 -4 h20 v6 h-22 Z M4 -4 h20 l2 6 h-22 Z" fill="${ink}"/>
<path d="M-24 -332 L24 -332 Q44 -250 50 -150 L58 -92 L-58 -92 L-50 -150 Q-44 -250 -24 -332 Z" fill="${ink}"/>
${potKind === 'none' ? '' : `<g transform="translate(64 -214) scale(.86)">${pot(potKind, crack)}</g>`}
<path d="M18 -318 Q46 -290 52 -250 Q50 -228 70 -214" stroke="${ink}" stroke-width="16" fill="none" stroke-linecap="round"/>
<ellipse cx="0" cy="-360" rx="22" ry="26" fill="${ink}"/>
<path d="M-26 -374 Q0 -404 26 -374 Q40 -344 44 -300 Q50 -250 36 -206 Q0 -190 -36 -206 Q-50 -250 -44 -300 Q-40 -344 -26 -374 Z" fill="${RED}"/>
<path d="M-36 -206 Q0 -190 36 -206" stroke="${GOLD}" stroke-width="3" fill="none" opacity=".75"/>
${[[-18, -340], [14, -330], [-26, -290], [2, -296], [28, -282], [-14, -252], [18, -246], [-30, -232], [4, -222]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6" fill="${GOLD}" opacity=".7"/>`).join('')}
<path class="sway" style="--d:5s;--a:2deg" d="M-44 -296 Q-66 -220 -56 -130 Q-46 -112 -36 -128 Q-40 -214 -30 -286 Z" fill="${RED}"/>
<path d="M-56 -130 Q-46 -112 -36 -128" stroke="${GOLD}" stroke-width="3" fill="none" opacity=".75"/>
<path d="M-20 -384 Q0 -398 20 -384" stroke="${RED_D}" stroke-width="4" fill="none"/></g>`;

/** Mahiwal: turban with a tail, long kurta, staff in the right hand. Feet at 0,0, about 440 tall. */
const mahiwal = ({ ink = NIGHT_INK, turban = '#e9e1cf', staff = true } = {}) => `<g>
${staff ? `<path d="M64 -336 L92 0" stroke="${ink}" stroke-width="9" stroke-linecap="round"/>` : ''}
<path d="M-14 -40 L-16 -2 L-2 -2 L-2 -40 Z M14 -40 L16 -2 L2 -2 L2 -40 Z" fill="${ink}"/>
<path d="M-40 -180 L40 -180 L46 -40 L-46 -40 Z" fill="${ink}"/><path d="M-46 -40 L46 -40" stroke="${turban}" stroke-width="3" opacity=".35"/>
<path d="M-38 -344 L38 -344 Q52 -270 50 -170 L-50 -170 Q-52 -270 -38 -344 Z" fill="${ink}"/>
<path d="M-34 -338 Q-54 -280 -50 -200" stroke="${ink}" stroke-width="20" fill="none" stroke-linecap="round"/>
<path d="M34 -338 Q58 -300 68 -256" stroke="${ink}" stroke-width="20" fill="none" stroke-linecap="round"/>
<rect x="-10" y="-356" width="20" height="16" fill="${ink}"/><ellipse cx="0" cy="-374" rx="21" ry="25" fill="${ink}"/>
<path d="M-27 -382 Q-30 -416 0 -422 Q30 -416 27 -382 Q0 -394 -27 -382 Z" fill="${turban}"/><path d="M-24 -392 Q0 -404 24 -392" stroke="#000" stroke-width="2" opacity=".25" fill="none"/>
<path class="sway" style="--d:4s;--a:3deg" d="M-22 -396 Q-50 -380 -52 -330 Q-40 -342 -30 -366 Z" fill="${turban}"/></g>`;

/** A water buffalo in silhouette, facing left. Body centre at 0,0, about 240 long. */
const buffalo = (ink = NIGHT_INK) => `<g fill="${ink}"><ellipse cx="0" cy="0" rx="110" ry="54"/><path d="M-90 -30 Q-140 -40 -150 0 Q-150 30 -120 30 Z"/>
<path d="M-140 -20 Q-190 -50 -170 -80 Q-160 -50 -128 -38 Z M-112 -34 Q-80 -80 -60 -70 Q-90 -56 -104 -26 Z"/>
<path d="M-70 40 v50 h16 v-46 Z M70 40 v50 h16 v-50 Z M-30 44 v46 h14 v-44 Z M34 44 v46 h14 v-46 Z"/><path d="M108 -10 q24 20 14 70" stroke="${ink}" stroke-width="6" fill="none"/></g>`;

const water = (y, top, bottom, u) => `<defs>${sky(`w${u}`, [[0, top], [1, bottom]])}</defs><rect x="0" y="${y}" width="${W}" height="${H - y}" fill="url(#w${u})"/>`;
const nightSky = (u, stops = [[0, '#05070f'], [0.45, '#121a33'], [1, '#2c3150']]) => `<defs>${sky(`k${u}`, stops)}${glow(`mg${u}`, '#dfe6ff', 0.55)}</defs><rect width="${W}" height="${H}" fill="url(#k${u})"/>`;

const SCENES = {
  // The hook: Sohni at the water's edge at night, the pot held to her, the moon on the Chenab.
  bank: (u) => `${nightSky(u)}${stars(90, 40, 820)}${moon(800, 770, 66, u)}
${treeline(930, '#0b1020', 70)}${fog(930, 50, 0.10)}${water(940, '#1a2440', '#060912', u)}${lightPath(800, 950, 1750, '#e9eefc')}
<path d="M0 1500 Q300 1470 560 1580 T1080 1700 V1920 H0 Z" fill="#05070c"/>${reeds(10, 260, 1530, '#05070c', 100, 260, 26)}
<g transform="translate(470 1590) scale(1.55)">${sohni()}</g>${rings(470, 1600, 2, 90, '#9fb0d8')}`,

  // A promise: the pot floating on black water under the moon, a lamp burning on the bank.
  pot: (u) => `${nightSky(u)}${stars(50, 40, 520)}${moon(300, 330, 54, u)}
${treeline(640, '#0b1020', 50)}${water(650, '#141d36', '#05070d', u)}${lightPath(300, 660, 1500, '#e9eefc', 18)}
${rings(560, 1130, 3, 230, '#8fa3cf')}<g class="bob"><g transform="translate(560 1080) scale(2.6)">${pot('fired')}</g></g>
<path d="M600 1580 Q840 1520 1080 1560 V1920 H600 Z" fill="#05070c"/>${reeds(860, 1080, 1560, '#05070c', 80, 200, 14)}
<defs>${glow(`lg${u}`, '#ffb54a', 0.85)}</defs><circle class="flick" cx="760" cy="1520" r="110" fill="url(#lg${u})"/>
<path d="M730 1540 q30 18 60 0 l-8 14 h-44 Z" fill="${FIRED_D}"/><path class="flick" d="M760 1536 q-12 -20 0 -44 q12 24 0 44 Z" fill="#ffd27a"/>`,

  // Gujrat: the potter's workshop at golden hour, shelves of pots, Sohni painting one.
  workshop: (u) => `<defs>${sky(`k${u}`, [[0, '#2a170e'], [0.6, '#5a3219'], [1, '#2a170e']])}${glow(`sg${u}`, '#ffcf7a', 0.7)}</defs><rect width="${W}" height="${H}" fill="url(#k${u})"/>
<path d="M120 260 V620 H380 V260 Q250 150 120 260 Z" fill="#f2c477"/><path d="M120 620 L380 620 L900 1500 L240 1500 Z" fill="#ffd894" opacity=".10"/>
<path d="M180 620 L320 620 L700 1500 L420 1500 Z" fill="#ffe2a8" opacity=".09"/><path d="M250 260 V620 M120 440 H380" stroke="#2a170e" stroke-width="10"/>
${[760, 980].map((y) => `<rect x="520" y="${y}" width="560" height="16" fill="#1c0f08"/>${Array.from({ length: 5 }, (_, i) => `<g transform="translate(${580 + i * 108} ${y - 52}) scale(${0.8 + (i % 2) * 0.2})">${pot(i % 3 === 1 ? 'raw' : 'fired')}</g>`).join('')}`).join('')}
${Array.from({ length: 22 }, () => `<circle class="tw" cx="${(200 + r() * 600).toFixed(0)}" cy="${(700 + r() * 700).toFixed(0)}" r="${(1.5 + r() * 2).toFixed(1)}" fill="#ffe6b0" style="--d:${(2 + r() * 2).toFixed(1)}s"/>`).join('')}
<rect x="0" y="1500" width="${W}" height="420" fill="#160b06"/>
<ellipse cx="760" cy="1470" rx="130" ry="26" fill="#120804"/><rect x="745" y="1470" width="30" height="40" fill="#120804"/>
<g transform="translate(760 1380) scale(1.7)">${pot('fired')}</g><path class="sway" style="--d:2.4s;--a:6deg" d="M700 1330 L650 1300" stroke="${GOLD}" stroke-width="5" stroke-linecap="round"/>
<g transform="translate(560 1500) scale(1.45)">${sohni({ potKind: 'none', ink: '#120804' })}</g>`,

  // The man who gave up Bukhara: Mahiwal at dusk among the buffaloes in the river.
  herder: (u) => `<defs>${sky(`k${u}`, [[0, '#2c2540'], [0.45, '#a65a45'], [0.75, '#efa257'], [1, '#f6c77a']])}${glow(`sg${u}`, '#ffe2a0', 0.9)}</defs><rect width="${W}" height="${H}" fill="url(#k${u})"/>
<circle cx="560" cy="880" r="320" fill="url(#sg${u})" opacity=".8"/><circle cx="560" cy="880" r="90" fill="#ffe7b0"/>
${treeline(930, '#3a2230', 50)}${water(940, '#c77b45', '#3a2018', u)}${lightPath(560, 950, 1600, '#ffe2a0', 20)}
<g class="bob" style="--k:.4s"><g transform="translate(700 1180) scale(.9)">${buffalo('#1a0f10')}</g></g><g class="bob" style="--k:1.3s"><g transform="translate(900 1260) scale(-.75 .75)">${buffalo('#1a0f10')}</g></g>
<rect x="560" y="1200" width="520" height="140" fill="#9a5a34" opacity=".55"/>
<path d="M0 1480 Q320 1430 600 1520 T1080 1580 V1920 H0 Z" fill="#140b0a"/>${reeds(620, 1060, 1560, '#140b0a', 80, 200, 18)}
<g transform="translate(300 1560) scale(1.6)">${mahiwal({ ink: '#140b0a', turban: '#f3e6cc' })}</g>
${bird(300, 600, 1.4)}${bird(370, 640, 1.1)}${bird(250, 660, 0.9)}`,

  // Every night: the sleeping village, Sohni wading out with the pot held to her chest.
  village: (u) => `${nightSky(u)}${stars(100, 40, 760)}${moon(260, 360, 62, u)}
${Array.from({ length: 9 }, (_, i) => { const x = 40 + i * 118, h = 60 + (i * 37) % 60; return `<rect x="${x}" y="${960 - h}" width="${100}" height="${h}" fill="#0a0e19"/><rect x="${x - 6}" y="${954 - h}" width="112" height="10" fill="#0a0e19"/>${i % 3 === 1 ? `<rect class="tw" style="--d:4s" x="${x + 40}" y="${978 - h}" width="16" height="22" fill="#e8a94a" opacity=".8"/>` : ''}`; }).join('')}
<rect x="0" y="955" width="${W}" height="30" fill="#0a0e19"/>${water(985, '#18213c', '#05070e', u)}${lightPath(260, 995, 1600, '#e9eefc', 22)}${fog(1000, 40, 0.10, '-100px')}
<g transform="translate(640 1530) scale(1.45)">${sohni()}</g>
<rect x="0" y="1330" width="${W}" height="590" fill="#0c1222" opacity=".93"/>${lightPath(260, 1340, 1700, '#9fb0d8', 10)}${rings(640, 1336, 3, 120, '#a8b8e0')}`,

  // The swap: a shawled figure in the reeds by lantern light, a fired pot lifted, a raw one set down.
  swap: (u) => `<defs>${sky(`k${u}`, [[0, '#03080a'], [0.6, '#0b1a1a'], [1, '#050a0a']])}${glow(`lg${u}`, '#f0a548', 0.8)}</defs><rect width="${W}" height="${H}" fill="url(#k${u})"/>
${reeds(0, 1080, 1180, '#0e2422', 200, 520, 60)}
<circle class="flick" cx="300" cy="1180" r="380" fill="url(#lg${u})" opacity=".55"/>
<rect x="0" y="1300" width="${W}" height="620" fill="#05090a"/>${reeds(0, 1080, 1320, '#071312', 120, 300, 40)}
<path d="M260 1160 h80 l-10 70 h-60 Z" fill="#2a1d10"/><path d="M262 1160 q38 -40 76 0" fill="none" stroke="#2a1d10" stroke-width="6"/><path class="flick" d="M300 1218 q-14 -24 0 -50 q14 26 0 50 Z" fill="#ffd27a"/>
<g fill="#081614"><path d="M520 1300 Q500 1120 600 1060 Q690 1030 740 1120 Q790 1220 760 1300 Z"/><ellipse cx="640" cy="1040" rx="44" ry="50"/>
<path d="M600 1010 Q640 960 690 1010 Q720 1080 760 1140 Q700 1100 660 1090 Z"/></g>
<path d="M700 1150 Q780 1170 820 1230" stroke="#081614" stroke-width="26" fill="none" stroke-linecap="round"/>
<g class="bob"><g transform="translate(850 1200) scale(1.5)">${pot('fired')}</g></g>
<path d="M560 1170 Q500 1230 470 1260" stroke="#081614" stroke-width="26" fill="none" stroke-linecap="round"/>
<g transform="translate(430 1290) scale(1.5)">${pot('raw')}</g>`,

  // The clay was raw: the grey pot on the mud under the moon, cracked, its clay running.
  rawpot: (u) => `${nightSky(u, [[0, '#05070f'], [0.6, '#151c33'], [1, '#232a44']])}${stars(40, 40, 600)}${moon(760, 380, 60, u)}
${treeline(820, '#0b1020', 40)}${water(830, '#141d36', '#070a14', u)}${lightPath(760, 840, 1200, '#e9eefc', 14)}
<path d="M0 1180 Q540 1120 1080 1180 V1920 H0 Z" fill="#14110d"/><path d="M0 1240 Q540 1200 1080 1240" stroke="#2a241c" stroke-width="4" fill="none"/>
<g transform="translate(540 1220) scale(4)">${pot('raw', true)}</g>
${[480, 560, 610].map((x, i) => `<path class="drip" style="--k:${i * 0.9}s" d="M${x} ${1260 + i * 20} q4 30 0 60" stroke="#8a857b" stroke-width="10" stroke-linecap="round" fill="none"/>`).join('')}
<ellipse cx="540" cy="1430" rx="230" ry="26" fill="#000" opacity=".45"/>`,

  // Waiting: across the dark river, a small fire and Mahiwal with his buffaloes on the far bank.
  farbank: (u) => `${nightSky(u)}${stars(110, 40, 700)}${moon(320, 640, 120, u, '#f3dfae')}
<path d="M0 820 Q300 790 600 812 T1080 800 V860 H0 Z" fill="#090d18"/>
<defs>${glow(`fg${u}`, '#ff9a3a', 0.9)}</defs><circle class="flick" cx="700" cy="805" r="80" fill="url(#fg${u})"/><path class="flick" d="M700 812 q-10 -22 0 -40 q10 18 0 40 Z" fill="#ffcf6a"/>
<g transform="translate(780 818) scale(.36)">${mahiwal({ ink: '#090d18', turban: '#c9c1b0' })}</g><g transform="translate(560 800) scale(.22)">${buffalo('#090d18')}</g><g transform="translate(470 806) scale(-.2 .2)">${buffalo('#090d18')}</g>
${water(850, '#151e38', '#04060c', u)}${lightPath(320, 860, 1500, '#f3dfae', 22)}${lightPath(700, 860, 1100, '#ff9a3a', 8)}${fog(880, 50, 0.12)}
<path d="M0 1600 Q400 1560 1080 1640 V1920 H0 Z" fill="#04060b"/>${reeds(0, 1080, 1630, '#04060b', 120, 300, 40)}`,

  // She stepped in: Sohni at the edge, the raw pot held to her, the first ripples at her feet.
  step: (u) => `${nightSky(u)}${stars(80, 40, 640)}${moon(540, 330, 64, u)}
${treeline(820, '#0b1020', 50)}${fog(820, 50, 0.12)}${water(830, '#18213c', '#05070e', u)}${lightPath(540, 840, 1700, '#e9eefc', 24)}
${rings(540, 1640, 3, 160, '#a8b8e0')}<g transform="translate(540 1650) scale(2.05)">${sohni({ potKind: 'raw', crack: true })}</g>
<rect x="0" y="1630" width="${W}" height="290" fill="#0c1222" opacity=".85"/>
<path d="M0 1760 Q200 1720 380 1790 V1920 H0 Z" fill="#05070c"/>${reeds(0, 300, 1780, '#05070c', 100, 240, 14)}`,

  // The river took them: a storm on the Chenab, the dupatta and the broken pot in the waves.
  storm: (u) => `<defs>${sky(`k${u}`, [[0, '#020308'], [0.5, '#0d1424'], [1, '#1a2438']])}</defs><rect width="${W}" height="${H}" fill="url(#k${u})"/>
${[[200, 300, 420], [700, 260, 480], [420, 520, 520], [900, 560, 400]].map(([x, y, rx]) => `<ellipse class="drift" style="--x:60px" cx="${x}" cy="${y}" rx="${rx}" ry="${rx * 0.32}" fill="#1c2538" opacity=".9"/>`).join('')}
<rect class="flash" width="${W}" height="${H}" fill="#cfd8ff" opacity="0"/>
<path class="flash" d="M640 180 L590 420 L650 420 L560 720 L700 380 L640 380 L700 180 Z" fill="#eef2ff" opacity="0"/>
${water(900, '#16233a', '#03050a', u)}
${Array.from({ length: 7 }, (_, i) => { const y = 950 + i * 140, A = 40 + (i * 23) % 70, L = 160 + (i * 37) % 90; return `<path class="wave" style="--k:${(i * 0.5).toFixed(1)}s" d="M-200 ${y} ${Array.from({ length: 12 }, (_, k) => `Q${-200 + L / 2 + k * L} ${y - A - ((k * 7) % 3) * 14} ${-200 + L + k * L} ${y} `).join('')} V${y + 200} H-200 Z" fill="${i % 2 ? '#0d1828' : '#122036'}"/><path class="wave" style="--k:${(i * 0.5).toFixed(1)}s" d="M-200 ${y} ${Array.from({ length: 12 }, (_, k) => `Q${-200 + L / 2 + k * L} ${y - A - ((k * 7) % 3) * 14} ${-200 + L + k * L} ${y} `).join('')}" stroke="#8aa0c8" stroke-width="4" fill="none" opacity=".5"/>`; }).join('')}
<g class="bob"><path class="drift" style="--x:140px" d="M380 1180 Q470 1120 560 1170 Q640 1210 720 1150 Q690 1230 600 1240 Q500 1250 420 1220 Z" fill="${RED}"/></g>
${[[260, 1320, 20], [760, 1400, -30], [560, 1480, 60]].map(([x, y, a]) => `<g class="bob" style="--k:${(x / 300).toFixed(1)}s"><path transform="translate(${x} ${y}) rotate(${a})" d="M-60 0 Q0 -48 60 -8 L44 26 L-12 12 Z" fill="${RAW}"/></g>`).join('')}
${Array.from({ length: 70 }, () => `<path class="rain" style="--k:${(r() * 1).toFixed(2)}s" d="M${(r() * 1200).toFixed(0)} ${(r() * 1920 - 200).toFixed(0)} l-24 70" stroke="#9fb0d8" stroke-width="2.4" opacity=".45"/>`).join('')}`,

  // Dawn: the calm river, the red dupatta caught in the reeds, shards of the pot on the bank.
  dawn: (u) => `<defs>${sky(`k${u}`, [[0, '#4a5a86'], [0.45, '#c78aa0'], [0.75, '#f3c3a0'], [1, '#f8dcc0']])}${glow(`sg${u}`, '#fff0d8', 0.9)}</defs><rect width="${W}" height="${H}" fill="url(#k${u})"/>
<circle cx="540" cy="900" r="300" fill="url(#sg${u})" opacity=".8"/><circle cx="540" cy="900" r="70" fill="#fff1dc"/>
${treeline(930, '#6a5a78', 40)}${fog(930, 60, 0.35, '80px')}${water(950, '#e6b3a8', '#5a5a80', u)}${lightPath(540, 960, 1500, '#fff4e4', 18)}
<path d="M0 1440 Q400 1400 760 1470 T1080 1500 V1920 H0 Z" fill="#2a2433"/>${reeds(40, 520, 1460, '#2a2433', 140, 360, 30)}
<path class="sway" style="--d:6s;--a:2deg" d="M200 1240 Q260 1200 330 1250 Q380 1290 360 1380 Q330 1440 380 1500 Q300 1480 290 1400 Q280 1320 200 1240 Z" fill="${RED}"/>
${[[620, 1500, 10], [700, 1520, -20], [760, 1490, 40], [660, 1540, 70]].map(([x, y, a]) => `<path transform="translate(${x} ${y}) rotate(${a})" d="M-44 0 Q0 -34 44 -6 L32 18 L-8 8 Z" fill="${RAW_D}"/>`).join('')}
<g class="drift" style="--x:-260px">${bird(820, 700, 1.6, '#3a3048')}</g>`,
};

export const STORY_SCENES = Object.keys(SCENES);
export function storyScene(name, u = 0) {
  if (!SCENES[name]) throw new Error(`unknown story scene "${name}" (have: ${STORY_SCENES.join(', ')})`);
  seed = 7 + u * 101;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" width="100%" height="100%">${SCENES[name](u)}</svg>`;
}

/** CSS for the moving parts, and a script that sets them up as paused Web Animations to be seeked. */
export const SCENE_ANIM_CSS = `.ring,.flick{transform-box:fill-box;transform-origin:center}.sway{transform-box:fill-box;transform-origin:50% 100%}`;
export const SCENE_ANIM_JS = `
(() => {
  const v = (el, k, d) => parseFloat(getComputedStyle(el).getPropertyValue(k)) || d;
  const loop = (el, kf, dur, o = {}) => el.animate(kf, { duration: dur * 1000, iterations: Infinity, delay: -v(el, '--k', 0) * 1000, ...o });
  const q = (s) => document.querySelectorAll(s);
  q('.tw').forEach((el) => loop(el, [{ opacity: 1 }, { opacity: 0.2 }, { opacity: 1 }], v(el, '--d', 2.5)));
  q('.bob').forEach((el) => loop(el, [{ transform: 'translateY(0)' }, { transform: 'translateY(-14px)' }, { transform: 'translateY(0)' }], 3.4, { easing: 'ease-in-out' }));
  q('.sway').forEach((el) => { const a = getComputedStyle(el).getPropertyValue('--a').trim() || '3deg'; loop(el, [{ transform: 'rotate(-' + a + ')' }, { transform: 'rotate(' + a + ')' }, { transform: 'rotate(-' + a + ')' }], v(el, '--d', 3.6), { easing: 'ease-in-out' }); });
  q('.shim').forEach((el) => loop(el, [{ opacity: 0.15, transform: 'translateX(0)' }, { opacity: 0.75, transform: 'translateX(16px)' }, { opacity: 0.15, transform: 'translateX(32px)' }], 3));
  q('.drift').forEach((el) => el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(' + (getComputedStyle(el).getPropertyValue('--x').trim() || '80px') + ')' }], { duration: 30000, fill: 'both', easing: 'linear' }));
  q('.ring').forEach((el) => loop(el, [{ transform: 'scale(.4)', opacity: 0.7 }, { transform: 'scale(1.5)', opacity: 0 }], 3.3));
  q('.flick').forEach((el) => loop(el, [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.06)', opacity: 0.85 }, { transform: 'scale(.97)', opacity: 1 }, { transform: 'scale(1)', opacity: 0.9 }], 0.9));
  q('.flash').forEach((el) => loop(el, [{ opacity: 0 }, { opacity: 0, offset: 0.55 }, { opacity: 0.9, offset: 0.57 }, { opacity: 0.1, offset: 0.6 }, { opacity: 0.7, offset: 0.62 }, { opacity: 0, offset: 0.7 }, { opacity: 0 }], 3.6));
  q('.rain').forEach((el) => loop(el, [{ transform: 'translate(0,0)' }, { transform: 'translate(-90px,260px)' }], 0.6));
  q('.wave').forEach((el) => loop(el, [{ transform: 'translateX(0)' }, { transform: 'translateX(-90px)' }, { transform: 'translateX(0)' }], 4.2, { easing: 'ease-in-out' }));
  q('.drip').forEach((el) => loop(el, [{ transform: 'translateY(0)', opacity: 0.9 }, { transform: 'translateY(60px)', opacity: 0 }], 2.6));
  document.getAnimations().forEach((a) => a.pause());
  window.seekScenes = (t) => document.getAnimations().forEach((a) => { a.currentTime = t * 1000; });
})();`;
