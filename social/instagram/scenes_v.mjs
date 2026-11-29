/**
 * Full-screen (1080×1920) illustrated scenes for long-form reels (longreel.mjs). Hand-drawn SVG in layers:
 * each <g class="px" data-d="…"> is a depth layer the renderer drifts for parallax (0 = sky, 1 = foreground).
 * Moving parts carry classes the renderer animates:
 *   .tw twinkle · .fl lamp flicker · .mote float up · .petal fall · .sway rock · .bob float · .drift slide
 *   .rays slow turn · .orbit move along its offset-path · .twirl skirt folds sliding
 * The text sits over the lower part (y > ~1150), so focal content stays between y 150 and 1150.
 */
const INK = '#14110e', GOLD = '#d8a640', DEEP = '#8a5d10';
const W = 1080, H = 1920;

let s = 7;
const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
const f = (n) => n.toFixed(1);
const lin = (id, stops, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</linearGradient>`;
const rad = (id, c, a = 0.9) => `<radialGradient id="${id}"><stop offset="0" stop-color="${c}" stop-opacity="${a}"/><stop offset=".45" stop-color="${c}" stop-opacity="${a * 0.35}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;
const px = (d, body) => `<g class="px" data-d="${d}">${body}</g>`;
const stars = (n, y0, y1, c = '#fbeccb') => Array.from({ length: n }, () => `<circle class="tw" cx="${f(r() * W)}" cy="${f(y0 + r() * (y1 - y0))}" r="${f(0.8 + r() * r() * 3.2)}" fill="${c}" style="--d:${f(1.6 + r() * 3)}s;--k:${f(r() * 3)}s"/>`).join('');
const motes = (n, x0, x1, y0, y1, c, rmax = 3.5, cls = 'mote') => Array.from({ length: n }, () => `<circle class="${cls}" cx="${f(x0 + r() * (x1 - x0))}" cy="${f(y0 + r() * (y1 - y0))}" r="${f(1 + r() * rmax)}" fill="${c}" opacity="${f(0.25 + r() * 0.6)}" style="--d:${f(6 + r() * 8)}s;--k:${f(r() * 10)}s;--dx:${f(r() * 80 - 40)}px;--dy:${f(-(120 + r() * 220))}px"/>`).join('');
const petals = (n, c) => Array.from({ length: n }, () => `<ellipse class="petal" cx="${f(r() * W)}" cy="${f(-60 - r() * 400)}" rx="${f(5 + r() * 5)}" ry="${f(3 + r() * 3)}" fill="${c}" opacity="${f(0.6 + r() * 0.4)}" style="--d:${f(7 + r() * 6)}s;--k:${f(r() * 12)}s;--dx:${f(r() * 160 - 80)}px;--dy:${f(1300 + r() * 300)}px"/>`).join('');
const rays = (cx, cy, n, c, op, len = 1600, w = 0.09) => `<g class="rays" style="transform-origin:${cx}px ${cy}px" opacity="${op}">${Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, b = a + w; return `<path d="M${cx} ${cy} L${f(cx + len * Math.cos(a))} ${f(cy + len * Math.sin(a))} L${f(cx + len * Math.cos(b))} ${f(cy + len * Math.sin(b))} Z" fill="${c}"/>`; }).join('')}</g>`;
const beam = (x, y, w1, w2, len, ang, c, op) => `<path d="M${x - w1 / 2} ${y} L${x + w1 / 2} ${y} L${f(x + w2 / 2 + len * Math.sin(ang))} ${f(y + len)} L${f(x - w2 / 2 + len * Math.sin(ang))} ${f(y + len)} Z" fill="${c}" opacity="${op}"/>`;
// a rolling ridge line from x=0 to W at base y, filled down to the bottom
const ridge = (y, amp, c, seed, step = 60, op = 1) => {
  s = seed;
  let d = `M0 ${H} L0 ${y}`;
  for (let x = 0; x <= W + step; x += step) d += ` Q${x - step / 2} ${f(y - amp * (r() - 0.3))} ${x} ${f(y - amp * 0.5 * (r() - 0.2))}`;
  return `<path d="${d} L${W} ${H} Z" fill="${c}" opacity="${op}"/>`;
};
const bird = (x, y, k = 1, c = INK) => `<path d="M${x} ${y} q${8 * k} ${-8 * k} ${16 * k} 0 q${8 * k} ${-8 * k} ${16 * k} 0" fill="none" stroke="${c}" stroke-width="${f(2.6 * k)}" stroke-linecap="round"/>`;
const flock = (x, y, n, k = 1, c = INK) => `<g class="drift" style="--x:140px">${Array.from({ length: n }, (_, i) => `<g class="bob" style="--k:${f(i * 0.4)}s">${bird(f(x + (i % 4) * 46 * k + r() * 30), f(y + Math.floor(i / 4) * 30 * k + r() * 26), (0.6 + r() * 0.6) * k, c)}</g>`).join('')}</g>`;
const diya = (x, y, k = 1, u = '') => `<g transform="translate(${x} ${y}) scale(${k})"><circle class="fl" r="46" cy="-18" fill="url(#lampglow${u})" style="--d:${f(0.9 + r() * 0.8)}s;--k:${f(r())}s"/><path d="M-20 0 Q0 16 20 0 Q14 -8 0 -9 Q-14 -8 -20 0 Z" fill="${DEEP}"/><g class="sway" style="--d:${f(0.8 + r() * 0.6)}s;transform-origin:0 -8px"><path d="M0 -8 C-7 -16 -4 -27 0 -36 C4 -27 7 -16 0 -8 Z" fill="#ffd27a"/><path d="M0 -10 C-3 -15 -2 -22 0 -27 C2 -22 3 -15 0 -10 Z" fill="#fff4d0"/></g></g>`;
// people: simple elegant silhouettes; x,y = feet centre, k = scale
const person = (x, y, k = 1, c = INK, pose = 'stand') => {
  const P = {
    stand: 'M-14 0 L-12 -70 Q-22 -118 -14 -150 Q0 -162 14 -150 Q22 -118 12 -70 L14 0 Z',
    point: 'M-14 0 L-12 -70 Q-22 -118 -14 -150 Q0 -162 14 -150 Q22 -118 12 -70 L14 0 Z M10 -140 L66 -160 L68 -152 L14 -128 Z',
    laugh: 'M-14 0 L-12 -70 Q-24 -118 -18 -148 Q-2 -160 12 -150 Q20 -118 12 -70 L14 0 Z M-12 -140 L-44 -110 L-38 -104 L-6 -128 Z',
  }[pose];
  return `<g transform="translate(${x} ${y}) scale(${k})" fill="${c}"><path d="${P}"/><circle cy="-172" r="17"/><path d="M-18 -176 Q0 -200 18 -176 Q0 -184 -18 -176 Z"/></g>`;
};


// a perched crow, feet at (x,y), facing right (k < 0 faces left)
const crow = (x, y, k = 1, c = INK) => `<g transform="translate(${x} ${y}) scale(${k} ${Math.abs(k)})" fill="${c}"><path d="M-62 -18 L-30 -30 Q-14 -58 22 -56 Q34 -56 40 -66 Q46 -80 60 -78 Q72 -76 74 -66 L96 -62 L74 -57 Q72 -44 58 -34 Q42 -18 12 -16 L-22 -14 Z"/><path d="M-4 -16 L-8 0 M10 -16 L12 0" stroke="${c}" stroke-width="4" stroke-linecap="round"/><path d="M-16 0 h16 M4 0 h16" stroke="${c}" stroke-width="3" stroke-linecap="round"/></g>`;
// a crow in flight (wings spread), centre (x,y)
const crowFly = (x, y, k = 1, c = INK) => `<g transform="translate(${x} ${y}) scale(${k})" fill="${c}"><path d="M-70 -10 Q-40 -40 -6 -8 Q0 -14 8 -8 Q40 -44 76 -14 Q44 -18 18 4 Q22 12 30 14 L10 12 Q0 22 -8 12 L-28 16 Q-20 10 -16 4 Q-40 -16 -70 -10 Z"/></g>`;
// a bare, twisted jand tree rooted at (x,y)
const deadTree = (x, y, k = 1, c = INK) => `<g transform="translate(${x} ${y}) scale(${k})" stroke="${c}" fill="none" stroke-linecap="round"><path d="M0 0 Q-10 -120 10 -230 Q24 -300 0 -380" stroke-width="30"/><path d="M6 -220 Q80 -270 160 -280 Q210 -284 250 -330" stroke-width="16"/><path d="M4 -300 Q-70 -330 -140 -320 Q-190 -318 -230 -360" stroke-width="14"/><path d="M0 -370 Q30 -430 20 -500" stroke-width="12"/><path d="M150 -280 Q170 -330 160 -380 M-120 -322 Q-140 -380 -120 -420 M200 -300 Q240 -290 280 -300 M-190 -335 Q-230 -320 -270 -330 M20 -470 Q60 -490 80 -520 M18 -440 Q-20 -470 -30 -510" stroke-width="7"/></g>`;

const SCENES = {
  // Kasur at first light: Bulleh Shah's shrine on the river bank, sun rising behind its dome
  kasur: (u) => `<defs>${lin(`s${u}`, [[0, '#141a30'], [0.35, '#40345a'], [0.62, '#b0687a'], [0.8, '#eaa56a'], [1, '#f6d7a0']])}${rad(`g${u}`, '#ffe2a8')}${lin(`w${u}`, [[0, '#d99a6a'], [1, '#3a2a36']])}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(70, 40, 520)}<circle cx="540" cy="900" r="520" fill="url(#g${u})"/>${rays(540, 900, 36, '#ffe7b4', 0.035, 1600, 0.05)}<circle cx="540" cy="900" r="96" fill="#fff0c8"/>`)}
${px(0.15, `${ridge(930, 70, '#7a5470', 11, 90, 0.8)}`)}
${px(0.35, `<g fill="#2a1c26"><rect x="300" y="800" width="480" height="180"/><rect x="330" y="760" width="420" height="44"/>
<path d="M400 762 Q400 600 540 560 Q680 600 680 762 Z"/><rect x="535" y="500" width="10" height="64"/><circle cx="540" cy="496" r="11"/><path d="M528 496 Q540 470 552 496" fill="none" stroke="#2a1c26" stroke-width="4"/>
<path d="M318 762 Q318 700 362 684 Q406 700 406 762 Z"/><path d="M674 762 Q674 700 718 684 Q762 700 762 762 Z"/>
<rect x="232" y="560" width="30" height="420"/><path d="M226 562 Q247 500 268 562 Z"/><rect x="224" y="640" width="46" height="10"/><rect x="818" y="560" width="30" height="420"/><path d="M812 562 Q833 500 854 562 Z"/><rect x="810" y="640" width="46" height="10"/></g>
<path d="M505 980 V860 Q540 822 575 860 V980 Z" fill="#f2bf68" opacity=".95"/>${[370, 440, 640, 710].map((x) => `<path d="M${x - 14} 940 V890 Q${x} 870 ${x + 14} 890 V940 Z" fill="#f2bf68" opacity=".6"/>`).join('')}`)}
${px(0.5, `<rect y="975" width="${W}" height="260" fill="url(#w${u})"/>${Array.from({ length: 16 }, (_, i) => `<path class="shim" style="--k:${f(i * 0.3)}s" d="M${f(380 + r() * 320)} ${f(1000 + i * 13)} h${f(40 + r() * 90)}" stroke="#ffe0a8" stroke-width="3" stroke-linecap="round" opacity=".5"/>`).join('')}`)}
${px(0.8, `<g transform="translate(90 1240) scale(1 1)"><path d="M0 0 Q6 -120 -8 -240 Q-20 -300 -60 -340 M-6 -220 Q40 -280 110 -300 M-12 -270 Q-80 -300 -140 -290" stroke="${INK}" stroke-width="16" fill="none" stroke-linecap="round"/><g fill="${INK}"><ellipse cx="-70" cy="-350" rx="110" ry="34"/><ellipse cx="90" cy="-312" rx="120" ry="30"/><ellipse cx="-150" cy="-300" rx="80" ry="24"/><ellipse cx="10" cy="-380" rx="90" ry="26"/></g></g><g transform="translate(990 1240) scale(-1 1)"><path d="M0 0 Q6 -120 -8 -240 Q-20 -300 -60 -340 M-6 -220 Q40 -280 110 -300 M-12 -270 Q-80 -300 -140 -290" stroke="${INK}" stroke-width="16" fill="none" stroke-linecap="round"/><g fill="${INK}"><ellipse cx="-70" cy="-350" rx="110" ry="34"/><ellipse cx="90" cy="-312" rx="120" ry="30"/><ellipse cx="-150" cy="-300" rx="80" ry="24"/><ellipse cx="10" cy="-380" rx="90" ry="26"/></g></g><path d="M0 1240 V1200 Q540 1180 1080 1200 V1240 Z" fill="${INK}"/>`)}
${flock(620, 560, 9, 1.1)}${motes(40, 100, 980, 700, 1150, '#ffe0a0', 3)}`,

  // the qazi's court: a high hall, light falling through lattice windows on the judge, his books and his scales
  qazi: (u) => `<defs>${lin(`s${u}`, [[0, '#1d140f'], [0.6, '#3e2a1e'], [1, '#5a3c26']])}${rad(`g${u}`, '#f6c870')}${rad(`lampglow${u}`, '#ffcf70')}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>`)}
${px(0.15, `<g fill="#2a1d15">${[90, 400, 710].map((x) => `<path d="M${x} 1200 V420 Q${x} 250 ${x + 140} 200 Q${x + 280} 250 ${x + 280} 420 V1200 Z" fill="#4a3322"/><path d="M${x + 30} 1200 V440 Q${x + 30} 290 ${x + 140} 248 Q${x + 250} 290 ${x + 250} 440 V1200 Z" fill="#2a1d15"/>`).join('')}</g>
${[230, 850].map((x) => `<g opacity=".9"><rect x="${x - 50}" y="330" width="100" height="160" rx="50" fill="#e9c27a" opacity=".55"/>${Array.from({ length: 5 }, (_, i) => `<path d="M${x - 50} ${350 + i * 30} h100 M${x - 40 + i * 20} 330 v160" stroke="#2a1d15" stroke-width="5"/>`).join('')}</g>`).join('')}
${beam(230, 400, 90, 360, 900, 0.35, '#f6d08a', 0.13)}${beam(850, 400, 90, 360, 900, -0.35, '#f6d08a', 0.13)}`)}
${px(0.3, `${[300, 780].map((x, i) => `<g class="sway" style="--d:${5 + i}s;transform-origin:${x}px 0px"><path d="M${x} 0 V250" stroke="#8a6a3a" stroke-width="2"/>${diya(x, 300, 1.3, u)}</g>`).join('')}`)}
${px(0.45, `<circle cx="540" cy="760" r="420" fill="url(#g${u})" opacity=".35"/>
<g transform="translate(540 470)"><g class="sway" style="--d:6s;transform-origin:0 0"><path d="M0 0 V40 M-120 40 H120" stroke="${GOLD}" stroke-width="6"/><path d="M-120 40 L-150 120 M-120 40 L-90 120 M120 40 L90 120 M120 40 L150 120" stroke="${GOLD}" stroke-width="2.4"/><path d="M-160 120 Q-120 150 -80 120 Z M80 120 Q120 150 160 120 Z" fill="${GOLD}"/></g><circle r="10" fill="${GOLD}"/></g>
<g fill="${INK}"><rect x="330" y="880" width="420" height="40" rx="6"/><rect x="350" y="920" width="380" height="240" fill="#1d140f"/><path d="M350 1160 H730" stroke="${GOLD}" stroke-width="3" opacity=".6"/>
<path d="M440 880 Q430 760 540 740 Q650 760 640 880 Z"/><circle cx="540" cy="700" r="40"/><path d="M494 690 Q540 620 586 690 Q540 672 494 690 Z" fill="#efe3c8"/><path d="M520 724 Q540 780 560 724 Z" fill="#d9ccb0"/>
<path d="M600 840 l70 -40 l40 34 l-70 40 Z" fill="#6a2f22"/><path d="M604 840 l66 -38 M640 820 l36 30" stroke="${GOLD}" stroke-width="2"/></g>
${[[200, 1000], [860, 1000]].map(([x, y]) => `<g fill="#2a1d15">${Array.from({ length: 6 }, (_, i) => `<rect x="${x - 70 + (i % 2) * 6}" y="${y - i * 26}" width="140" height="22" rx="3" fill="${['#5a2a1e', '#3a3a5a', '#6a4a1e', '#2a4a3a', '#5a2a1e', '#4a3a2a'][i]}"/><path d="M${x - 64} ${y - i * 26 + 11} h128" stroke="${GOLD}" stroke-width="1.4" opacity=".6"/>`).join('')}</g>`).join('')}`)}
${px(0.8, `<g fill="${INK}"><path d="M120 1230 Q130 1150 200 1130 Q260 1140 290 1190 L310 1230 Z"/><circle cx="300" cy="1160" r="24"/><path d="M960 1230 Q950 1150 880 1130 Q820 1140 790 1190 L770 1230 Z"/><circle cx="780" cy="1160" r="24"/></g>`)}
${motes(60, 150, 950, 380, 1150, '#ffe2a0', 2.6)}`,

  // the Kaaba by night: the arcades lit around it, pilgrims in white circling
  kaaba: (u) => `<defs>${lin(`s${u}`, [[0, '#070b18'], [0.55, '#1a2340'], [1, '#3a3a58']])}${rad(`g${u}`, '#f8e6b8')}${lin(`fl${u}`, [[0, '#6a6676'], [1, '#c8c2b4']])}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(90, 30, 600)}<circle cx="540" cy="760" r="620" fill="url(#g${u})" opacity=".35"/>`)}
${px(0.2, `<g fill="#1c1a24">${Array.from({ length: 13 }, (_, i) => `<path d="M${-20 + i * 86} 860 V760 Q${23 + i * 86} 720 ${66 + i * 86} 760 V860 Z" fill="#2a2834"/><path d="M${2 + i * 86} 860 V772 Q${23 + i * 86} 748 ${44 + i * 86} 772 V860 Z" fill="#f6d796" opacity=".55"/>`).join('')}
${[120, 960].map((x) => `<rect x="${x - 16}" y="380" width="32" height="480" fill="#2a2834"/><path d="M${x - 22} 382 Q${x} 300 ${x + 22} 382 Z" fill="#2a2834"/>${[470, 600, 730].map((y) => `<rect x="${x - 26}" y="${y}" width="52" height="10" fill="#2a2834"/><circle class="tw" cx="${x}" cy="${y - 10}" r="4" fill="#ffe7a8" style="--d:2.4s"/>`).join('')}`).join('')}</g>`)}
${px(0.4, `<ellipse cx="540" cy="1000" rx="620" ry="170" fill="url(#fl${u})" opacity=".45"/>
${Array.from({ length: 60 }, (_, i) => { const rx = 330 + (i % 4) * 55, ry = 72 + (i % 4) * 16; return `<g class="orbit" style="offset-path:path('M${540 + rx} 990 A${rx} ${ry} 0 1 1 ${540 - rx} 990 A${rx} ${ry} 0 1 1 ${540 + rx} 990');offset-rotate:0deg;--o:${f((i * 37) % 100)}%;--d:${f(40 + (i % 4) * 12)}s"><path d="M-5 -2 h10 l3 22 h-16 Z M0 -12 a6 6 0 1 0 0.1 0 Z" fill="#fbf8f0" transform="translate(0 -18)"/></g>`; }).join('')}
<g><path d="M370 640 L560 600 L720 636 L720 960 L560 1000 L370 958 Z" fill="#080707"/><path d="M560 600 V1000" stroke="#1e1b19" stroke-width="3"/><path d="M370 700 L560 664 L720 696 L720 724 L560 692 L370 728 Z" fill="${GOLD}"/>${Array.from({ length: 10 }, (_, i) => `<path d="M${380 + i * 18} ${f(704 - i * 3.6)} q6 8 12 0" stroke="#7a5212" stroke-width="2" fill="none"/>`).join('')}<path d="M610 1000 V880 Q635 864 660 880 V990" fill="#a0782a"/></g>`)}
${motes(40, 200, 880, 600, 1150, '#fff3d0', 2.2)}`,

  // the ghazi: a rider rearing on a ridge at sunset, sword raised, banner flying, dust and embers in the air
  ghazi: (u) => `<defs>${lin(`s${u}`, [[0, '#2a1218'], [0.4, '#7a2a22'], [0.7, '#d0602e'], [1, '#f2a65a']])}${rad(`g${u}`, '#ffcf80')}${rad(`d${u}`, '#c88a5a', 0.6)}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/><circle cx="640" cy="820" r="560" fill="url(#g${u})"/><circle cx="640" cy="820" r="150" fill="#ffd98a"/>${rays(640, 820, 30, '#ffd59a', 0.035, 1600, 0.05)}`)}
${px(0.15, `${ridge(900, 80, '#5a2428', 21, 100, 0.9)}<g fill="#4a1c20">${Array.from({ length: 22 }, (_, i) => `<path d="M${60 + i * 46} ${880 + (i % 3) * 6} v-${60 + (i % 4) * 14}" stroke="#4a1c20" stroke-width="4"/><path d="M${60 + i * 46} ${820 + (i % 3) * 6 - (i % 4) * 14} l18 8 l-18 8 Z"/>`).join('')}</g>
<g fill="#3a1418"><rect x="820" y="700" width="200" height="200"/>${Array.from({ length: 6 }, (_, i) => `<rect x="${820 + i * 36}" y="680" width="22" height="24"/>`).join('')}<rect x="780" y="660" width="60" height="240"/><rect x="1000" y="640" width="60" height="260"/></g>`)}
${px(0.4, `${ridge(1040, 60, '#2a0e10', 33, 120)}${Array.from({ length: 6 }, (_, i) => `<circle class="drift" style="--x:${120 + i * 20}px" cx="${f(150 + i * 90)}" cy="${f(1010 - (i % 3) * 30)}" r="${f(70 + r() * 60)}" fill="url(#d${u})" opacity=".55"/>`).join('')}`)}
${px(0.6, `<g fill="${INK}" transform="translate(520 1030)">
<path d="M-150 0 L-128 -80 Q-150 -150 -120 -190 Q-60 -220 20 -210 Q60 -260 110 -300 L140 -330 Q170 -330 166 -300 L150 -276 Q174 -250 160 -220 Q130 -226 116 -210 Q100 -150 70 -120 L84 0 H66 L40 -100 H-60 L-90 0 H-108 L-100 -110 Q-120 -100 -134 -80 L-130 0 Z"/>
<path d="M-136 -170 Q-200 -150 -230 -90 Q-210 -120 -180 -130" stroke="${INK}" stroke-width="12" fill="none" stroke-linecap="round"/>
<path d="M-40 -205 Q-50 -270 -24 -300 Q0 -316 22 -298 Q40 -268 24 -210 Z"/><circle cx="-2" cy="-330" r="22"/><path d="M-28 -338 Q-2 -380 24 -338 Z" fill="${DEEP}"/><path d="M-2 -356 L-2 -384" stroke="${GOLD}" stroke-width="3"/>
<path d="M18 -290 L90 -380" stroke="${INK}" stroke-width="12" stroke-linecap="round"/><path d="M86 -376 L168 -500" stroke="#efe6d2" stroke-width="8" stroke-linecap="round"/><path d="M76 -392 l26 16" stroke="${GOLD}" stroke-width="6"/>
<path d="M-30 -286 L-90 -480" stroke="${INK}" stroke-width="6"/><path class="sway" style="--d:1.4s;transform-origin:-90px -476px" d="M-90 -476 Q-30 -500 10 -470 Q-40 -440 -86 -446 Z" fill="${GOLD}"/></g>`)}
${px(0.9, `${ridge(1200, 40, INK, 41, 140)}`)}${motes(60, 0, W, 700, 1200, '#ffb070', 3, 'mote')}`,

  // ecstasy: Bulleh whirling before his murshid's door, musicians on either side, petals falling in the lamplight
  dervish: (u) => `<defs>${lin(`s${u}`, [[0, '#120e1c'], [0.6, '#2e2236'], [1, '#4a3030']])}${rad(`g${u}`, '#f4c770')}${rad(`lampglow${u}`, '#ffcf70')}${lin(`sk${u}`, [[0, '#f2e4c4'], [1, '#c9a46a']], 1, 0)}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(40, 30, 380)}`)}
${px(0.15, `<path d="M180 1200 V520 Q180 300 540 220 Q900 300 900 520 V1200 Z" fill="#3a2a2e"/><path d="M240 1200 V540 Q240 350 540 285 Q840 350 840 540 V1200 Z" fill="#1c1418"/>${rays(540, 700, 36, GOLD, 0.04, 1600, 0.05)}<circle cx="540" cy="760" r="430" fill="url(#g${u})" opacity=".45"/>`)}
${px(0.3, `${[300, 780].map((x) => diya(x, 1090, 1.4, u)).join('')}${[350, 730].map((x, i) => `<g class="sway" style="--d:${4 + i}s;transform-origin:${x}px 280px"><path d="M${x} 280 V380" stroke="#8a6a3a" stroke-width="2"/>${diya(x, 420, 1.1, u)}</g>`).join('')}`)}
${px(0.5, `<g transform="translate(540 1120)"><g class="sway" style="--d:3.2s;transform-origin:0 0">
<path d="M-180 0 Q-120 -260 -26 -320 L26 -320 Q120 -260 180 0 Q0 40 -180 0 Z" fill="url(#sk${u})"/>
<clipPath id="cl${u}"><path d="M-180 0 Q-120 -260 -26 -320 L26 -320 Q120 -260 180 0 Q0 40 -180 0 Z"/></clipPath>
<g clip-path="url(#cl${u})"><g class="twirl">${Array.from({ length: 18 }, (_, i) => `<path d="M${-360 + i * 40} 20 Q${-340 + i * 40} -150 ${-300 + i * 40} -330" stroke="#a07a40" stroke-width="3" fill="none" opacity=".6"/>`).join('')}</g></g>
<path d="M-180 0 Q0 40 180 0" stroke="${GOLD}" stroke-width="5" fill="none"/>
<path d="M-30 -320 Q-40 -420 0 -440 Q40 -420 30 -320 Z" fill="#e6d4ae"/><circle cy="-470" r="28" fill="#e6d4ae"/><path d="M-30 -480 Q0 -540 30 -480 Q0 -470 -30 -480 Z" fill="#f4ead2"/><rect x="-14" y="-560" width="28" height="70" rx="12" fill="#a07a40"/>
<path d="M-24 -410 Q-120 -470 -150 -560" stroke="#e6d4ae" stroke-width="18" stroke-linecap="round" fill="none"/><path d="M24 -410 Q110 -420 160 -480" stroke="#e6d4ae" stroke-width="18" stroke-linecap="round" fill="none"/></g></g>`)}
${px(0.75, `<g fill="${INK}"><path d="M60 1240 Q60 1140 130 1110 Q190 1120 210 1170 L230 1240 Z"/><circle cx="150" cy="1070" r="28"/><ellipse cx="230" cy="1180" rx="44" ry="36" fill="#2a1a16"/><path d="M190 1180 h80" stroke="${GOLD}" stroke-width="2"/>
<path d="M1020 1240 Q1020 1140 950 1110 Q890 1120 870 1170 L850 1240 Z"/><circle cx="930" cy="1070" r="28"/><rect x="770" y="1150" width="110" height="60" rx="6" fill="#2a1a16"/>${Array.from({ length: 8 }, (_, i) => `<rect x="${778 + i * 12}" y="1158" width="8" height="18" fill="#efe3c8" opacity=".8"/>`).join('')}</g>`)}
${petals(50, '#e0566a')}${petals(30, '#f2b84a')}`,

  // "my Beloved has come home": a village door thrown open, lamps on the wall, garlands, a figure in the light
  home: (u) => `<defs>${lin(`s${u}`, [[0, '#0e1426'], [0.6, '#262a48'], [1, '#4a3a48']])}${rad(`g${u}`, '#ffd48a')}${rad(`lampglow${u}`, '#ffcf70')}${rad(`m${u}`, '#f8ecc8', 0.7)}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(110, 30, 640)}<circle cx="820" cy="260" r="200" fill="url(#m${u})"/><circle cx="820" cy="260" r="70" fill="#f8ecc8"/>`)}
${px(0.2, `<g fill="#0c0a10"><path d="M60 1000 Q70 820 50 640" stroke="#0c0a10" stroke-width="24" fill="none"/><ellipse cx="60" cy="600" rx="130" ry="90"/><ellipse cx="0" cy="660" rx="90" ry="60"/><ellipse cx="120" cy="530" rx="80" ry="60"/></g><g fill="#0c0a10"><path d="M1040 1000 Q1030 840 1050 700" stroke="#0c0a10" stroke-width="22" fill="none"/><ellipse cx="1050" cy="650" rx="110" ry="80"/><ellipse cx="990" cy="600" rx="70" ry="50"/></g>`)}
${px(0.4, `<rect x="140" y="560" width="800" height="640" fill="#7a5638"/><rect x="140" y="560" width="800" height="640" fill="#2a1a14" opacity=".55"/><path d="M120 560 H960 L940 530 H140 Z" fill="#4a2e1e"/>
<path d="M420 1200 V760 Q540 680 660 760 V1200 Z" fill="#ffd690"/><circle cx="540" cy="980" r="380" fill="url(#g${u})" opacity=".8"/>
<path d="M420 1200 V760 Q440 744 460 736 V1200 Z" fill="#5a3a22"/><path d="M660 1200 V760 Q640 744 620 736 V1200 Z" fill="#5a3a22"/>
${Array.from({ length: 13 }, (_, i) => { const t = i / 12, x = 400 + t * 280, y = 760 - Math.sin(t * Math.PI) * 70 + 20; return `<circle cx="${f(x)}" cy="${f(y)}" r="16" fill="${i % 2 ? '#f08a1c' : '#f6c02a'}"/>`; }).join('')}
${[400, 680].map((x) => Array.from({ length: 6 }, (_, i) => `<circle cx="${x}" cy="${790 + i * 30}" r="12" fill="${i % 2 ? '#f08a1c' : '#f6c02a'}"/>`).join('')).join('')}
<g fill="#3a2414"><path d="M510 1200 L516 1040 Q500 980 512 940 Q540 920 568 940 Q580 980 564 1040 L570 1200 Z"/><circle cx="540" cy="908" r="24"/><path d="M512 900 Q540 860 568 900 Q580 960 572 1000 L508 1000 Q500 960 512 900 Z" opacity=".85"/></g>
${[200, 280, 800, 880].map((x) => diya(x, 760, 1.1, u)).join('')}<rect x="140" y="760" width="800" height="10" fill="#3a2414"/>`)}
${px(0.8, `<path d="M0 1240 V1180 Q540 1150 1080 1180 V1240 Z" fill="${INK}"/>${[60, 120, 960, 1020].map((x) => diya(x, 1190, 1, u)).join('')}`)}
${motes(36, 300, 800, 700, 1180, '#ffe0a0', 2.4)}`,

  // the lovers mock Majnu: a knot of people on the left pointing and laughing at a lone figure on the dune
  lovers: (u) => `<defs>${lin(`s${u}`, [[0, '#251c36'], [0.5, '#7a3e58'], [0.8, '#d2765a'], [1, '#f0b276']])}${rad(`g${u}`, '#ffd8a0')}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(40, 30, 380)}<circle cx="300" cy="860" r="480" fill="url(#g${u})"/><circle cx="300" cy="860" r="110" fill="#ffe2a8"/>`)}
${px(0.2, `${ridge(900, 90, '#8a4a50', 51, 120, 0.85)}`)}
${px(0.4, `${ridge(1010, 70, '#5a2c34', 61, 140)}`)}
${px(0.6, `<path d="M0 1240 V1090 Q260 1040 520 1080 Q760 1120 1080 1030 V1240 Z" fill="#2a1418"/>
${person(150, 1100, 1.3, INK, 'point')}${person(260, 1090, 1.2, INK, 'laugh')}${person(350, 1100, 1.25, INK, 'point')}${person(90, 1110, 1.1, INK, 'stand')}
<g fill="${INK}" transform="translate(850 1062)"><path d="M-40 0 Q-50 -90 -20 -140 Q0 -160 20 -140 Q40 -90 40 0 Z"/><circle cy="-166" r="22"/>${Array.from({ length: 9 }, (_, i) => `<path d="M${-14 + i * 4} -180 q${(i - 4) * 6} -30 ${(i - 4) * 12} -40" stroke="${INK}" stroke-width="3" fill="none"/>`).join('')}<path d="M-60 2 H70" stroke="${INK}" stroke-width="8"/></g>`)}
${flock(540, 520, 6, 1)}${motes(30, 0, W, 800, 1200, '#ffd0a0', 2)}`,

  // Laila's caravan crossing the dunes under a huge moon, her litter lit from inside, Majnu reaching after it
  laila: (u) => `<defs>${lin(`s${u}`, [[0, '#060918'], [0.6, '#1c2244'], [1, '#4a3a50']])}${rad(`m${u}`, '#f8ecc8', 0.8)}${rad(`lampglow${u}`, '#ffcf70')}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(150, 20, 900)}<circle cx="560" cy="720" r="460" fill="url(#m${u})"/><circle cx="560" cy="720" r="250" fill="#f6e8c4"/><circle cx="500" cy="680" r="40" fill="#e8d8b0" opacity=".5"/><circle cx="640" cy="800" r="26" fill="#e8d8b0" opacity=".5"/>`)}
${px(0.3, `<path d="M0 1240 V900 Q300 830 560 880 Q820 930 1080 860 V1240 Z" fill="#1a1424"/>
<g class="drift" style="--x:-160px">${[[300, 900, 0.9], [560, 886, 1.15], [820, 900, 0.9]].map(([x, y, k], i) => `<g transform="translate(${x} ${y}) scale(${k})" fill="#0a0810"><path d="M-80 -60 L-86 0 M-50 -60 L-48 0 M40 -60 L44 0 M70 -62 L78 0" stroke="#0a0810" stroke-width="10" stroke-linecap="round"/><ellipse cx="0" cy="-86" rx="100" ry="40"/><ellipse cx="-8" cy="-118" rx="56" ry="36"/><path d="M84 -96 Q130 -120 124 -190" stroke="#0a0810" stroke-width="22" fill="none" stroke-linecap="round"/><ellipse cx="138" cy="-196" rx="26" ry="13"/><path d="M-98 -90 q-20 16 -16 44" stroke="#0a0810" stroke-width="6" fill="none"/>
${i === 1 ? `<g transform="translate(-8 -150)"><path d="M-76 0 Q-76 -120 0 -150 Q76 -120 76 0 Z" fill="#7a2a28"/><path d="M-76 0 H76" stroke="${GOLD}" stroke-width="6"/><path d="M-50 -2 Q-50 -90 0 -112 Q50 -90 50 -2" fill="none" stroke="${GOLD}" stroke-width="2.5"/><path d="M0 -150 V-176" stroke="${GOLD}" stroke-width="4"/><circle cy="-180" r="8" fill="${GOLD}"/><path d="M-74 0 q-8 40 4 60 M74 0 q8 40 -4 60" stroke="#7a2a28" stroke-width="10" fill="none"/><circle class="fl" cy="-50" r="70" fill="url(#lampglow${u})" style="--d:1.6s"/></g>` : `<path d="M-50 -150 h80 v20 h-80 Z" fill="#2a1a20"/>`}</g>`).join('')}</g>`)}
${px(0.7, `<path d="M0 1240 V1080 Q300 1040 600 1090 Q860 1130 1080 1080 V1240 Z" fill="#0a0810"/>
<g fill="#000" transform="translate(150 1090)"><path d="M-26 0 Q-34 -90 -8 -130 Q10 -146 26 -128 Q40 -80 28 0 Z"/><circle cx="6" cy="-150" r="20"/><path d="M20 -110 Q90 -150 150 -200" stroke="#000" stroke-width="12" stroke-linecap="round" fill="none"/>${Array.from({ length: 7 }, (_, i) => `<path d="M${-4 + i * 4} -164 q${(i - 3) * 8} -26 ${(i - 3) * 14} -30" stroke="#000" stroke-width="3" fill="none"/>`).join('')}</g>`)}
${motes(20, 0, W, 900, 1200, '#f6e8c4', 1.6)}`,

  // Majnu in the wilderness: gaunt under a bare tree in moonlight, deer resting beside him, a bird nesting in his hair
  majnu: (u) => `<defs>${lin(`s${u}`, [[0, '#0a1020'], [0.6, '#22304a'], [1, '#4a5060']])}${rad(`m${u}`, '#eef0dc', 0.75)}${rad(`ff${u}`, '#e8f08a', 0.9)}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(120, 20, 800)}<circle cx="760" cy="520" r="380" fill="url(#m${u})"/><circle cx="760" cy="520" r="120" fill="#f2f0dc"/>`)}
${px(0.2, `${ridge(920, 100, '#2a3448', 71, 120)}`)}
${px(0.4, `${ridge(1020, 60, '#1a2030', 81, 140)}<g fill="#0a0c12"><path d="M250 1100 Q270 860 240 640" stroke="#0a0c12" stroke-width="34" fill="none" stroke-linecap="round"/><path d="M246 760 Q160 700 100 700 M250 690 Q330 600 420 590 M242 650 Q220 560 160 520 M330 610 Q370 560 370 500 M140 700 Q100 660 60 668" stroke="#0a0c12" stroke-width="12" fill="none" stroke-linecap="round"/></g>`)}
${px(0.6, `<path d="M0 1240 V1120 Q540 1080 1080 1120 V1240 Z" fill="#06080c"/>
<g fill="#06080c" transform="translate(480 1110)"><path d="M-60 0 Q-70 -120 -30 -180 Q0 -204 30 -180 Q66 -120 56 0 Z"/><circle cy="-214" r="30"/>${Array.from({ length: 12 }, (_, i) => `<path d="M${-22 + i * 4} -236 q${(i - 6) * 7} -30 ${(i - 6) * 12} -44" stroke="#06080c" stroke-width="4" fill="none"/>`).join('')}
<path d="M-50 -100 Q-90 -40 -70 0 M50 -100 Q100 -60 110 -20" stroke="#06080c" stroke-width="14" fill="none" stroke-linecap="round"/><path d="M-90 2 H130" stroke="#06080c" stroke-width="10"/>
<g class="bob"><path d="M-6 -262 q14 -14 28 -2 q-6 8 -2 14 l-12 -2 Z" fill="#2a2a22"/></g></g>
${[[700, 1110, 1], [300, 1120, -0.8]].map(([x, y, k]) => `<g transform="translate(${x} ${y}) scale(${k} ${Math.abs(k)})" fill="#06080c"><path d="M0 -10 q6 -34 50 -36 h70 q18 0 24 -20 l10 -24 q6 -10 14 0 l-4 24 q14 4 6 18 l-16 6 q-6 18 -18 24 v36 h-10 l-4 -32 h-62 l-6 32 h-10 v-36 q-24 -4 -26 -24 Z"/><path d="M166 -82 l10 -30 M166 -82 l-6 -32" stroke="#06080c" stroke-width="4"/></g>`).join('')}`)}
${Array.from({ length: 26 }, () => `<circle class="mote" cx="${f(r() * W)}" cy="${f(800 + r() * 400)}" r="${f(3 + r() * 3)}" fill="url(#ff${u})" style="--d:${f(5 + r() * 6)}s;--k:${f(r() * 8)}s;--dx:${f(r() * 120 - 60)}px;--dy:${f(-(60 + r() * 120))}px"/>`).join('')}`,

  // the Quran open on its stand: white pages, black ink, an illuminated border, lamplight and floating dust
  quran: (u) => `<defs>${lin(`s${u}`, [[0, '#120c08'], [0.6, '#2a1c12'], [1, '#3a2616']])}${rad(`g${u}`, '#f6c870')}${rad(`lampglow${u}`, '#ffcf70')}${lin(`pg${u}`, [[0, '#fffbf0'], [1, '#efe4cc']])}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/><g opacity=".12" stroke="${GOLD}" fill="none" stroke-width="2">${Array.from({ length: 7 }, (_, i) => Array.from({ length: 6 }, (_, j) => `<path d="M${90 + j * 180} ${120 + i * 170} l40 -40 l40 40 l-40 40 Z M${90 + j * 180} ${120 + i * 170} h80 M${130 + j * 180} ${80 + i * 170} v80"/>`).join('')).join('')}</g>`)}
${px(0.2, `<circle cx="540" cy="760" r="560" fill="url(#g${u})" opacity=".6"/>${rays(540, 300, 30, '#ffe2a0', 0.035, 1600, 0.05)}`)}
${px(0.5, `<path d="M330 1200 L540 1020 L750 1200 M370 1200 L540 1056 L710 1200" stroke="#6a4214" stroke-width="22" fill="none" stroke-linejoin="round"/><path d="M330 1200 L540 1020 L750 1200" stroke="${GOLD}" stroke-width="3" fill="none" opacity=".5"/>
<path d="M150 1010 Q340 950 536 990 L536 640 Q340 600 150 660 Z" fill="url(#pg${u})"/><path d="M930 1010 Q740 950 544 990 L544 640 Q740 600 930 660 Z" fill="url(#pg${u})"/>
<path d="M150 1010 Q340 950 536 990 L536 1012 Q340 972 150 1032 Z M930 1010 Q740 950 544 990 L544 1012 Q740 972 930 1032 Z" fill="${DEEP}"/>
<path d="M180 680 Q340 630 512 666 L512 966 Q340 930 180 984 Z M900 680 Q740 630 568 666 L568 966 Q740 930 900 984 Z" fill="none" stroke="${GOLD}" stroke-width="5"/>
<path d="M196 694 Q340 648 498 680 L498 952 Q340 918 196 968 Z M884 694 Q740 648 582 680 L582 952 Q740 918 884 968 Z" fill="none" stroke="#3a6a5a" stroke-width="2"/>
${Array.from({ length: 11 }, (_, i) => { const y = 720 + i * 22; s = 300 + i; return `<path d="M${220} ${y + 6} ${Array.from({ length: 9 }, (_, j) => `q${f(10 + r() * 8)} ${f(-6 - r() * 10)} ${f(26)} ${f(-1)}`).join(' ')}" stroke="#16110c" stroke-width="3.2" fill="none" stroke-linecap="round"/><path d="M${600} ${y - 2} ${Array.from({ length: 9 }, () => `q${f(10 + r() * 8)} ${f(-6 - r() * 10)} ${f(26)} ${f(1)}`).join(' ')}" stroke="#16110c" stroke-width="3.2" fill="none" stroke-linecap="round"/>`; }).join('')}
<circle cx="356" cy="700" r="12" fill="${GOLD}"/><circle cx="724" cy="700" r="12" fill="${GOLD}"/>`)}
${px(0.75, `${diya(900, 1160, 1.8, u)}${diya(170, 1170, 1.3, u)}`)}
${motes(80, 150, 950, 500, 1150, '#ffe8b0', 2)}`,

  // where the heart is caught: Majnu kneeling before veiled Laila on a dune under a vast moon
  heart: (u) => `<defs>${lin(`s${u}`, [[0, '#0a0a1c'], [0.5, '#2a2244'], [0.85, '#6a4a5a'], [1, '#9a6a5a']])}${rad(`m${u}`, '#fbeed0', 0.85)}${rad(`h${u}`, '#ffb0a0', 0.6)}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(160, 20, 760)}<circle cx="540" cy="720" r="520" fill="url(#m${u})"/><circle cx="540" cy="720" r="300" fill="#f8ecd0"/>`)}
${px(0.25, `${ridge(1000, 70, '#3a2a40', 91, 140)}`)}
${px(0.5, `<path d="M0 1240 V1060 Q280 980 540 1000 Q800 1020 1080 1070 V1240 Z" fill="#0c0a12"/>
<circle class="fl" cx="540" cy="880" r="150" fill="url(#h${u})" style="--d:3s"/>
<g fill="#0c0a12" transform="translate(640 1004)"><path d="M-46 0 Q-56 -110 -40 -200 Q-30 -260 0 -284 Q34 -260 44 -200 Q60 -110 52 0 Z"/><path d="M-30 -250 Q0 -330 30 -250 Q60 -170 70 -60 Q40 -100 30 -200 Z"/><path d="M0 -284 Q-40 -300 -30 -330 Q0 -360 30 -330 Q40 -300 0 -284 Z"/>
<path d="M-40 -170 Q-80 -160 -100 -140" stroke="#0c0a12" stroke-width="12" stroke-linecap="round" fill="none"/></g>
<g fill="#0c0a12" transform="translate(440 1010)"><path d="M-60 0 Q-70 -50 -40 -86 Q-20 -130 10 -136 Q36 -120 30 -80 Q24 -40 40 0 Z"/><circle cx="14" cy="-160" r="22"/>${Array.from({ length: 8 }, (_, i) => `<path d="M${2 + i * 4} -176 q${(i - 4) * 6} -24 ${(i - 4) * 10} -30" stroke="#0c0a12" stroke-width="3" fill="none"/>`).join('')}
<path d="M20 -110 Q70 -130 96 -150 M10 -96 Q60 -100 92 -120" stroke="#0c0a12" stroke-width="10" stroke-linecap="round" fill="none"/></g>`)}
${px(0.8, `<path d="M0 1240 V1150 Q540 1120 1080 1150 V1240 Z" fill="#040308"/>`)}
${motes(30, 300, 780, 760, 1060, '#ffd8c8', 2.2)}${flock(200, 420, 5, 0.9, '#2a2440')}`,
  // Farid: at dusk, crows on a dead jand tree in the wasteland, more circling against a blood-red sun
  crow: (u) => `<defs>${lin(`s${u}`, [[0, '#120a14'], [0.4, '#3a1626'], [0.68, '#8a2e26'], [0.84, '#d0662e'], [1, '#eea258']])}${rad(`g${u}`, '#ffb070')}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(40, 30, 360)}<circle cx="640" cy="880" r="520" fill="url(#g${u})"/><circle cx="640" cy="880" r="130" fill="#f6b468"/>${rays(640, 880, 30, '#ffc890', 0.03, 1600, 0.05)}`)}
${px(0.15, `${ridge(920, 60, '#5a2026', 101, 140, 0.9)}`)}
${px(0.35, `${ridge(1010, 40, '#2a0e14', 111, 160)}`)}
${px(0.55, `${deadTree(420, 1080, 1.35)}${crow(185, 616, 0.9)}${crow(330, 552, -0.85)}${crow(640, 694, -0.95)}${crow(752, 643, 0.8)}<g class="bob" style="--k:1s">${crow(476, 412, -0.75)}</g>
<path d="M0 1240 V1080 Q300 1050 600 1074 Q860 1094 1080 1060 V1240 Z" fill="${INK}"/>`)}
<g class="drift" style="--x:180px">${[[140, 300, 0.7], [300, 230, 0.55], [800, 330, 0.8], [900, 220, 0.5], [600, 180, 0.45], [980, 420, 0.6]].map(([x, y, k], i) => `<g class="bob" style="--k:${f(i * 0.7)}s">${crowFly(x, y, k)}</g>`).join('')}</g>
${motes(30, 0, W, 900, 1200, '#ffb070', 2)}`,

  // the skeleton: bleached ribs half-buried in the sand, a crow standing on them, another landing
  bones: (u) => `<defs>${lin(`s${u}`, [[0, '#1a0e18'], [0.45, '#5a2230'], [0.75, '#b45436'], [1, '#e8a060']])}${rad(`g${u}`, '#ffc080')}${lin(`b${u}`, [[0, '#f2e6cc'], [1, '#b8a07a']])}${lin(`sa${u}`, [[0, '#7a3a2a'], [1, '#2a120e']])}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(30, 30, 300)}<circle cx="300" cy="820" r="460" fill="url(#g${u})"/><circle cx="300" cy="820" r="90" fill="#ffd08a"/>`)}
${px(0.2, `${ridge(860, 70, '#6a2a2c', 121, 150, 0.85)}`)}
${px(0.45, `<path d="M0 1240 V900 Q260 860 540 880 Q820 900 1080 870 V1240 Z" fill="url(#sa${u})"/>${Array.from({ length: 14 }, (_, i) => `<path d="M${f(r() * W)} ${f(930 + r() * 260)} q40 -10 80 0" stroke="#a85a3a" stroke-width="3" fill="none" opacity=".45"/>`).join('')}`)}
${px(0.6, `<g transform="translate(540 1040)"><path d="M-300 30 Q0 -10 300 20" stroke="url(#b${u})" stroke-width="16" fill="none" stroke-linecap="round"/>
${Array.from({ length: 9 }, (_, i) => { const x = -240 + i * 60, h = 200 - Math.abs(i - 4) * 22; return `<path d="M${x} 18 Q${x - 70} ${-h * 0.7} ${x - 10} ${-h} Q${x + 40} ${-h - 10} ${x + 70} ${-h * 0.75}" stroke="url(#b${u})" stroke-width="11" fill="none" stroke-linecap="round"/>`; }).join('')}
<g transform="translate(372 -8) rotate(-12)"><path d="M-46 10 Q-60 -40 -10 -58 Q40 -66 56 -24 Q62 0 46 16 L40 34 L-30 34 Q-40 24 -46 10 Z" fill="url(#b${u})"/><ellipse cx="-12" cy="-6" rx="13" ry="15" fill="#2a120e"/><ellipse cx="26" cy="-4" rx="12" ry="14" fill="#2a120e"/><path d="M6 10 l-6 12 h12 Z" fill="#2a120e"/><path d="M-24 34 v-8 M-10 34 v-8 M4 34 v-8 M18 34 v-8 M32 34 v-8" stroke="#6a4a30" stroke-width="3"/></g></g>
${crow(560, 868, 1.3)}<g class="bob">${crow(300, 900, -1.05)}</g>
<path d="M0 1240 V1150 Q540 1110 1080 1150 V1240 Z" fill="${INK}"/>`)}
<g class="drift" style="--x:-140px">${[[820, 360, 0.9], [700, 260, 0.6], [940, 250, 0.55]].map(([x, y, k], i) => `<g class="bob" style="--k:${f(i)}s">${crowFly(x, y, k)}</g>`).join('')}</g>
${motes(40, 0, W, 850, 1200, '#ffc890', 2.2)}`,

  // the cage: an ornate cage hung in the night, a lamp burning inside it (where the Lord dwells), a crow on its ring
  cage: (u) => `<defs>${lin(`s${u}`, [[0, '#060a18'], [0.6, '#16203e'], [1, '#2e2a44']])}${rad(`g${u}`, '#ffd27a')}${rad(`lampglow${u}`, '#ffcf70')}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(150, 20, 1100)}`)}
${px(0.2, `<circle cx="540" cy="720" r="520" fill="url(#g${u})" opacity=".55"/>${rays(540, 760, 40, '#ffe2a0', 0.05, 1600, 0.04)}`)}
${px(0.5, `<g class="sway" style="--d:7s;transform-origin:540px 60px"><path d="M540 60 V260" stroke="#7a5a2a" stroke-width="5" stroke-dasharray="14 6"/>
<circle cx="540" cy="282" r="22" fill="none" stroke="${GOLD}" stroke-width="7"/>
<path d="M330 560 Q330 330 540 304 Q750 330 750 560" fill="none" stroke="${GOLD}" stroke-width="9"/>
${Array.from({ length: 11 }, (_, i) => { const x = 340 + i * 40, top = 560 - Math.sqrt(Math.max(0, 1 - ((x - 540) / 210) ** 2)) * 250; return `<path d="M${x} 1040 V560 Q${x} ${f(top + 20)} 540 304" stroke="${GOLD}" stroke-width="4" fill="none" opacity=".9"/>`; }).join('')}
<rect x="320" y="550" width="440" height="16" rx="6" fill="${DEEP}"/><rect x="320" y="1030" width="440" height="26" rx="8" fill="${DEEP}"/><rect x="320" y="790" width="440" height="8" fill="${DEEP}" opacity=".8"/>
<circle class="fl" cx="540" cy="900" r="260" fill="url(#lampglow${u})" style="--d:2.2s"/>${diya(540, 1024, 2.4, u)}
${crow(540, 262, 0.95)}</g>`)}
${px(0.8, `<path d="M0 1240 V1200 Q540 1170 1080 1200 V1240 Z" fill="${INK}"/>`)}
${motes(50, 300, 780, 600, 1080, '#ffe0a0', 2.4)}`,

  // the Lord within: a gaunt fakir sitting on the hill at night, a lamp-light burning in his chest
  within: (u) => `<defs>${lin(`s${u}`, [[0, '#070816'], [0.6, '#1c1a3a'], [1, '#3a2a40']])}${rad(`g${u}`, '#ffd890', 0.95)}${rad(`m${u}`, '#f0ecd8', 0.6)}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(170, 20, 1000)}<circle cx="830" cy="300" r="220" fill="url(#m${u})"/><circle cx="830" cy="300" r="62" fill="#eeeAd4"/>`)}
${px(0.25, `${ridge(1000, 80, '#1e1a30', 131, 150)}`)}
${px(0.5, `${rays(540, 800, 44, '#ffe2a0', 0.06, 1400, 0.035)}<circle cx="540" cy="800" r="420" fill="url(#g${u})" opacity=".5"/>
<path d="M0 1240 V1110 Q300 1060 540 1070 Q780 1080 1080 1120 V1240 Z" fill="#06060c"/>
<g transform="translate(540 1070)" fill="#06060c"><path d="M-200 0 Q-210 -60 -120 -80 Q-90 -86 -70 -120 Q-80 -220 -52 -300 Q-30 -350 0 -356 Q30 -350 52 -300 Q80 -220 70 -120 Q90 -86 120 -80 Q210 -60 200 0 Z"/>
<circle cy="-396" r="40"/><path d="M-44 -404 Q0 -470 44 -404 Q0 -420 -44 -404 Z"/><path d="M-30 -370 Q0 -330 30 -370 Q20 -330 0 -320 Q-20 -330 -30 -370 Z"/>
<path d="M-60 -230 Q-110 -150 -60 -96 M60 -230 Q110 -150 60 -96" stroke="#06060c" stroke-width="22" fill="none" stroke-linecap="round"/>
<g opacity=".9">${Array.from({ length: 5 }, (_, i) => `<path d="M-40 ${-290 + i * 30} Q0 ${-276 + i * 30} 40 ${-290 + i * 30}" stroke="#3a2a1a" stroke-width="5" fill="none"/>`).join('')}</g>
<circle class="fl" cy="-250" r="110" fill="url(#g${u})" style="--d:2.6s"/><path d="M0 -222 C-14 -238 -8 -258 0 -276 C8 -258 14 -238 0 -222 Z" fill="#fff0c0"/></g>`)}
${motes(50, 340, 740, 700, 1060, '#ffe8b0', 2.2)}`,

  // two eyes that still hope: a worn traveller under a dead tree at dawn, gazing down the long road to a lit doorway
  eyes: (u) => `<defs>${lin(`s${u}`, [[0, '#101a34'], [0.45, '#3a4268'], [0.72, '#c07a6a'], [0.88, '#f0b07a'], [1, '#fbe0aa']])}${rad(`g${u}`, '#ffe4b0')}${rad(`lampglow${u}`, '#ffcf70')}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(50, 20, 420)}<circle cx="760" cy="860" r="420" fill="url(#g${u})"/>${rays(760, 860, 30, '#fff0c8', 0.04, 1500, 0.05)}`)}
${px(0.15, `${ridge(880, 50, '#6a5070', 141, 160, 0.8)}<g transform="translate(760 872)"><rect x="-34" y="-50" width="68" height="50" fill="#3a2a34"/><path d="M-40 -50 L0 -80 L40 -50 Z" fill="#3a2a34"/><path d="M-10 0 V-26 Q0 -36 10 -26 V0 Z" fill="#ffd88a"/><circle class="fl" cy="-14" r="60" fill="url(#lampglow${u})" style="--d:2s"/></g>`)}
${px(0.35, `<path d="M0 1240 V940 Q300 900 560 920 Q800 940 1080 900 V1240 Z" fill="#3a2a3a"/><path d="M748 914 Q700 1000 560 1080 Q420 1160 300 1240 L520 1240 Q620 1160 700 1060 Q760 990 772 914 Z" fill="#c89a7a" opacity=".55"/>`)}
${px(0.6, `${deadTree(220, 1150, 1.15)}${crow(80, 816, 0.75)}${crow(345, 760, -0.7)}
<g fill="${INK}" transform="translate(290 1150)"><path d="M-70 0 Q-80 -40 -50 -60 Q-40 -130 -10 -170 Q14 -186 34 -168 Q52 -130 48 -70 Q90 -50 110 0 Z"/><circle cx="34" cy="-196" r="26"/><path d="M14 -206 Q34 -236 58 -206 Q36 -214 14 -206 Z"/><path d="M40 -140 Q90 -110 120 -70" stroke="${INK}" stroke-width="14" fill="none" stroke-linecap="round"/><path d="M-120 2 L200 2" stroke="${INK}" stroke-width="8"/></g>
<path d="M0 1240 V1150 Q540 1130 1080 1160 V1240 Z" fill="${INK}"/>`)}
${flock(560, 460, 5, 0.9, '#2a2440')}${motes(30, 500, 1000, 800, 1100, '#fff0c8', 2)}`,

  // every creed: a mosque and a temple on the skyline; a man at prayer, a matted jogi with his trident, a silent muni under a tree
  seekers: (u) => `<defs>${lin(`s${u}`, [[0, '#141a34'], [0.45, '#4a3a5e'], [0.75, '#b06a62'], [1, '#eeb076']])}${rad(`g${u}`, '#ffd8a0')}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(70, 20, 520)}<circle cx="540" cy="860" r="460" fill="url(#g${u})"/><circle cx="540" cy="880" r="90" fill="#ffe2b0"/>`)}
${px(0.15, `<g fill="#3a2c44"><path d="M110 900 V760 Q110 690 190 670 Q270 690 270 760 V900 Z"/><rect x="186" y="610" width="8" height="64"/><path d="M182 612 Q190 596 198 612 Z"/><rect x="60" y="640" width="26" height="260"/><path d="M54 642 Q73 590 92 642 Z"/><rect x="296" y="640" width="26" height="260"/><path d="M290 642 Q309 590 328 642 Z"/>
<path d="M800 900 V740 L830 720 L846 600 Q860 520 876 600 L892 720 L922 740 V900 Z"/><path d="M760 900 V800 L790 780 L800 730 L812 780 L840 800 V900 Z"/><path d="M908 900 V800 L936 780 L948 730 L960 780 L986 800 V900 Z"/><path d="M876 520 V470 l24 10 l-24 10" fill="#3a2c44"/></g>`)}
${px(0.3, `${ridge(960, 40, '#2a1e30', 151, 160)}`)}
${px(0.55, `<path d="M0 1240 V1060 Q540 1020 1080 1060 V1240 Z" fill="${INK}"/>
<g fill="${INK}" transform="translate(170 1064)"><path d="M-60 0 Q-70 -40 -40 -60 Q-20 -110 20 -116 Q50 -100 56 -60 Q80 -40 70 0 Z"/><circle cx="34" cy="-126" r="22"/><path d="M14 -134 Q34 -160 56 -134 Q36 -140 14 -134 Z"/><path d="M-90 2 H110" stroke="${INK}" stroke-width="6"/></g>
<g fill="${INK}" transform="translate(420 1050)"><path d="M-16 0 L-14 -70 Q-24 -118 -16 -150 Q0 -162 16 -150 Q24 -118 14 -70 L16 0 Z"/><circle cy="-176" r="19"/><path d="M-22 -180 Q-34 -230 0 -240 Q34 -230 22 -180 Q30 -150 26 -120 Q14 -160 0 -160 Q-14 -160 -26 -120 Q-30 -150 -22 -180 Z"/><path d="M40 0 V-260" stroke="${INK}" stroke-width="7"/><path d="M22 -250 Q22 -284 40 -290 Q58 -284 58 -250 M40 -290 V-300" stroke="${INK}" stroke-width="6" fill="none"/><path d="M14 -120 L40 -140" stroke="${INK}" stroke-width="10" stroke-linecap="round"/></g>
<g transform="translate(800 1062)"><path d="M0 0 Q-10 -140 10 -260" stroke="${INK}" stroke-width="24" fill="none"/><g fill="${INK}"><ellipse cx="-40" cy="-300" rx="140" ry="60"/><ellipse cx="90" cy="-270" rx="110" ry="50"/><ellipse cx="20" cy="-350" rx="100" ry="50"/></g>
<g fill="${INK}" transform="translate(110 0)"><path d="M-70 0 Q-70 -40 -40 -56 Q-40 -120 0 -136 Q40 -120 40 -56 Q70 -40 70 0 Z"/><circle cy="-162" r="24"/><path d="M-26 -170 Q0 -210 26 -170 Q0 -180 -26 -170 Z"/></g></g>`)}
${flock(500, 420, 6, 1, '#2a2240')}${motes(40, 0, W, 800, 1150, '#ffe0a8', 2)}`,

  // "love sets me swaying": a swing under a great banyan at dusk, a girl swinging high, her dupatta streaming, petals falling
  swing: (u) => `<defs>${lin(`s${u}`, [[0, '#1c1430'], [0.45, '#5a2e52'], [0.75, '#c2605a'], [1, '#f4b070']])}${rad(`g${u}`, '#ffd090')}${lin(`d${u}`, [[0, '#e0566a'], [1, '#f2b84a']], 1, 0)}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(40, 20, 360)}<circle cx="760" cy="880" r="420" fill="url(#g${u})"/><circle cx="760" cy="900" r="100" fill="#ffd8a0"/>`)}
${px(0.2, `${ridge(960, 50, '#6a2c48', 161, 150, 0.85)}`)}
${px(0.45, `<path d="M0 1240 V1040 Q540 1000 1080 1050 V1240 Z" fill="#1a0e18"/>
<g fill="${INK}"><path d="M120 1060 Q150 700 110 420" stroke="${INK}" stroke-width="70" fill="none"/><path d="M130 430 Q500 330 1000 300" stroke="${INK}" stroke-width="34" fill="none" stroke-linecap="round"/>${Array.from({ length: 7 }, (_, i) => `<path d="M${200 + i * 110} ${400 - i * 12} q${f(r() * 20 - 10)} 200 ${f(r() * 30 - 15)} 420" stroke="${INK}" stroke-width="4" fill="none" opacity=".8"/>`).join('')}
<ellipse cx="120" cy="300" rx="260" ry="140"/><ellipse cx="420" cy="260" rx="260" ry="110"/><ellipse cx="760" cy="250" rx="300" ry="100"/><ellipse cx="1040" cy="280" rx="160" ry="90"/><ellipse cx="300" cy="180" rx="220" ry="90"/><ellipse cx="640" cy="170" rx="240" ry="80"/></g>
<g class="sway" style="--d:3.4s;transform-origin:560px 360px"><path d="M500 366 L470 900 M620 366 L650 900" stroke="#3a2418" stroke-width="5"/><rect x="450" y="896" width="220" height="16" rx="6" fill="#3a2418"/>
<g fill="${INK}" transform="translate(560 896)"><path d="M-40 0 Q-50 -40 -36 -90 Q-20 -150 0 -156 Q24 -150 36 -90 Q50 -40 40 0 Z"/><circle cy="-180" r="22"/><path d="M-30 -96 L-80 -240 M30 -96 L80 -240" stroke="${INK}" stroke-width="10" stroke-linecap="round"/><path d="M-30 0 L-60 90 M30 0 L50 92" stroke="${INK}" stroke-width="12" stroke-linecap="round"/></g>
<path d="M548 740 Q420 720 300 780 Q200 830 120 800 Q220 760 300 740 Q420 700 548 716 Z" fill="url(#d${u})" opacity=".9"/></g>`)}
${px(0.8, `<path d="M0 1240 V1150 Q540 1120 1080 1150 V1240 Z" fill="${INK}"/>`)}
${petals(50, '#e0566a')}${petals(30, '#f2b84a')}`,

  // "Bulleh came walking from afar": a lone traveller with staff and bundle on the long road at evening, a lit shrine far off
  journey: (u) => `<defs>${lin(`s${u}`, [[0, '#0e1430'], [0.5, '#323a66'], [0.8, '#9a6a78'], [1, '#e4a886']])}${rad(`g${u}`, '#ffe0b0')}${rad(`lampglow${u}`, '#ffcf70')}${rad(`m${u}`, '#f4ecd4', 0.7)}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(120, 20, 700)}<circle cx="220" cy="300" r="180" fill="url(#m${u})"/><circle cx="220" cy="300" r="56" fill="#f4ecd4"/><circle cx="700" cy="880" r="360" fill="url(#g${u})" opacity=".8"/>`)}
${px(0.15, `${ridge(900, 40, '#5a4a6a', 171, 160, 0.8)}<g transform="translate(700 890)" fill="#2a2236"><rect x="-50" y="-60" width="100" height="60"/><path d="M-40 -60 Q-40 -120 0 -132 Q40 -120 40 -60 Z"/><rect x="-2" y="-152" width="4" height="22"/><rect x="-74" y="-110" width="12" height="110"/><rect x="62" y="-110" width="12" height="110"/><path d="M-8 0 V-30 Q0 -40 8 -30 V0 Z" fill="#ffd88a"/><circle class="fl" cy="-20" r="80" fill="url(#lampglow${u})" style="--d:2.4s"/></g>`)}
${px(0.35, `<path d="M0 1240 V930 Q300 900 560 916 Q800 930 1080 900 V1240 Z" fill="#2a2238"/><path d="M690 900 Q640 960 520 1040 Q380 1130 260 1240 L560 1240 Q640 1130 700 1030 Q730 960 712 900 Z" fill="#b09090" opacity=".5"/>
${Array.from({ length: 10 }, (_, i) => `<path d="M${f(40 + r() * 1000)} ${f(960 + r() * 200)} q${f(4 + r() * 6)} -${f(20 + r() * 30)} ${f(10 + r() * 6)} 0" stroke="#14101c" stroke-width="3" fill="none"/>`).join('')}`)}
${px(0.6, `<g class="drift" style="--x:60px"><g fill="${INK}" transform="translate(420 1130) scale(1.25)"><path d="M-14 0 L-10 -60 Q-22 -110 -12 -140 Q0 -150 14 -140 Q24 -110 14 -60 L18 0 L8 0 L2 -50 L-4 0 Z"/><circle cy="-162" r="17"/><path d="M-16 -168 Q0 -192 16 -168 Q0 -176 -16 -168 Z"/><path d="M26 0 L40 -190" stroke="${INK}" stroke-width="6"/><path d="M14 -120 L36 -110" stroke="${INK}" stroke-width="8" stroke-linecap="round"/><path d="M-12 -136 Q-40 -150 -50 -110 Q-46 -84 -18 -96 Z"/></g></g>
<path d="M0 1240 V1160 Q540 1140 1080 1170 V1240 Z" fill="${INK}"/>`)}
${flock(620, 520, 5, 0.9, '#1a1630')}${motes(30, 0, W, 850, 1150, '#ffe8c0', 2)}`,

  // "Rise, Farid, make your ablutions": before dawn on a river bank, the morning star and a thin moon, a small
  // domed khanqah with a lamp in its door, a man crouched at the water's edge washing, his brass lota beside him
  dawn: (u) => `<defs>${lin(`s${u}`, [[0, '#070b1e'], [0.45, '#1c2448'], [0.7, '#5a4a6e'], [0.86, '#c07a6a'], [1, '#f0b880']])}${rad(`g${u}`, '#ffd6a0', 0.8)}${rad(`lampglow${u}`, '#ffcf70')}${rad(`ms${u}`, '#fff6dc', 0.9)}${lin(`w${u}`, [[0, '#c88a74'], [0.5, '#4a3a5a'], [1, '#141026']])}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(140, 20, 760)}<circle cx="820" cy="300" r="70" fill="url(#ms${u})"/><circle class="tw" cx="820" cy="300" r="9" fill="#fffbe8" style="--d:3s;--k:0s"/>
<path d="M232 236 a62 62 0 1 0 40 104 a50 50 0 1 1 -40 -104 Z" fill="#f4ecd4" opacity=".9"/><circle cx="540" cy="960" r="560" fill="url(#g${u})" opacity=".7"/>`)}
${px(0.15, `${ridge(930, 50, '#3a3054', 181, 170, 0.9)}`)}
${px(0.3, `<g fill="#1c1628" transform="translate(760 940)"><rect x="-120" y="-130" width="240" height="130"/><rect x="-136" y="-150" width="272" height="24"/>
<path d="M-84 -150 Q-84 -270 0 -292 Q84 -270 84 -150 Z"/><rect x="-4" y="-336" width="8" height="48"/><path d="M-12 -336 Q0 -360 12 -336 Z"/>
<rect x="-176" y="-240" width="22" height="240"/><path d="M-182 -238 Q-165 -290 -148 -238 Z"/><rect x="154" y="-240" width="22" height="240"/><path d="M148 -238 Q165 -290 182 -238 Z"/></g>
<path d="M738 940 V872 Q760 846 782 872 V940 Z" fill="#f2bf68" opacity=".95"/>${diya(760, 934, 0.7, u)}`)}
${px(0.45, `<path d="M0 1240 V990 Q260 960 540 976 Q820 992 1080 966 V1240 Z" fill="url(#w${u})"/>
${Array.from({ length: 16 }, () => { const x = r() * W, y = 1000 + r() * 200, w = 40 + r() * 120; return `<path class="drift" style="--x:${f(20 + r() * 30)}px" d="M${f(x)} ${f(y)} h${f(w)}" stroke="#f6c89a" stroke-width="2" opacity="${f(0.15 + r() * 0.3)}"/>`; }).join('')}
<path d="M540 976 L500 1240 L580 1240 Z" fill="#ffd8a8" opacity=".12"/>`)}
${px(0.65, `<path d="M0 1240 V1020 Q120 1000 260 1010 Q330 1016 360 1050 L420 1240 Z" fill="${INK}"/>
<g fill="${INK}" transform="translate(300 1012)"><path d="M-60 0 Q-66 -50 -40 -78 Q-14 -112 20 -110 Q44 -100 48 -70 L60 -40 Q90 -30 112 -8 L100 0 Z"/><circle cx="36" cy="-128" r="21"/><path d="M14 -136 Q36 -164 60 -136 Q36 -144 14 -136 Z"/>
<path d="M44 -66 Q90 -40 120 -2" stroke="${INK}" stroke-width="14" fill="none" stroke-linecap="round"/></g>
<g transform="translate(200 1004)"><path d="M-22 0 Q-30 -26 -16 -40 Q-22 -50 -8 -52 L8 -52 Q22 -50 16 -40 Q30 -26 22 0 Z" fill="${DEEP}"/><path d="M14 -36 Q34 -44 40 -60" stroke="${DEEP}" stroke-width="5" fill="none"/><path d="M-12 -30 Q0 -34 12 -30" stroke="${GOLD}" stroke-width="2" fill="none"/></g>
${Array.from({ length: 5 }, (_, i) => `<circle class="mote" cx="${420 + i * 8}" cy="1012" r="${f(2 + r() * 2)}" fill="#ffe8c8" opacity=".6" style="--d:${f(2 + r() * 2)}s;--k:${f(i * 0.5)}s;--dx:${f(r() * 20 - 10)}px;--dy:-30px"/>`).join('')}`)}
${flock(140, 560, 4, 0.7, '#0e1024')}${motes(30, 0, W, 900, 1180, '#ffe0b8', 1.8)}`,

  // "the head that does not bow to the Lord": a worshipper bowed in sajda on a prayer mat in a lamp-lit arch, dawn behind
  bowed: (u) => `<defs>${lin(`s${u}`, [[0, '#0a0c22'], [0.5, '#2a2a52'], [0.8, '#8a5a6a'], [1, '#e8a878']])}${rad(`g${u}`, '#ffd8a0', 0.85)}${rad(`lampglow${u}`, '#ffcf70')}${lin(`m${u}`, [[0, '#8a2a2a'], [1, '#5a1a20']], 1, 0)}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(90, 20, 620)}<circle cx="540" cy="760" r="460" fill="url(#g${u})"/>${rays(540, 760, 30, '#ffe6b0', 0.04, 1500, 0.05)}<circle cx="540" cy="780" r="70" fill="#ffe4b4"/>`)}
${px(0.25, `<path d="M0 0 H1080 V1240 H880 V700 Q880 330 540 250 Q200 330 200 700 V1240 H0 Z" fill="#120e1c"/>
<path d="M200 700 Q200 330 540 250 Q880 330 880 700" fill="none" stroke="${DEEP}" stroke-width="10" opacity=".8"/>
<path d="M236 700 Q236 366 540 290 Q844 366 844 700" fill="none" stroke="${GOLD}" stroke-width="3" opacity=".5"/>
${[140, 940].map((x) => `<g transform="translate(${x} 560)">${diya(0, 0, 0.9, u)}</g>`).join('')}`)}
${px(0.5, `<path d="M200 1240 V1000 H880 V1240 Z" fill="#1a1222"/><path d="M300 1080 L780 1080 L820 1150 L260 1150 Z" fill="url(#m${u})"/><path d="M320 1092 L760 1092 L792 1140 L288 1140 Z" fill="none" stroke="${GOLD}" stroke-width="3" opacity=".7"/>
<path d="M500 1100 Q540 1086 580 1100" stroke="${GOLD}" stroke-width="3" fill="none" opacity=".7"/>
<ellipse cx="540" cy="1112" rx="300" ry="26" fill="#ffd8a0" opacity=".12"/><g fill="#2a1c30" stroke="#f0c46a" stroke-width="2.5" stroke-opacity=".75" transform="translate(560 1112) scale(1.3)"><path d="M150 0 Q160 -50 120 -80 Q60 -120 -10 -96 Q-70 -76 -110 -40 Q-130 -20 -124 0 Z"/><circle cx="-140" cy="-14" r="24"/><path d="M-164 -20 Q-150 -44 -124 -30 Q-140 -24 -164 -20 Z"/>
<path d="M-60 -60 Q-110 -30 -170 4" stroke="#2a1c30" stroke-width="16" fill="none" stroke-linecap="round"/><path d="M150 0 H190 Q200 -6 196 -14 L150 -14" /></g>`)}
${px(0.8, `<path d="M0 1240 V1180 H1080 V1240 Z" fill="${INK}"/>`)}
${motes(40, 200, 880, 700, 1150, '#ffe0a8', 2)}`,

  // "burn it under the pot in place of firewood": a clay handi on a mud chulha, flames and sparks, a heap of sticks
  hearth: (u) => `<defs>${lin(`s${u}`, [[0, '#0a0606'], [0.6, '#1e0e0a'], [1, '#3a1a10']])}${rad(`g${u}`, '#ff8a30', 0.95)}${lin(`p${u}`, [[0, '#b0603a'], [1, '#5a2a18']], 1, 0)}${lin(`fl${u}`, [[0, '#fff0a0'], [0.4, '#ffb030'], [1, '#d8401a', 0]])}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/><circle cx="540" cy="920" r="600" fill="url(#g${u})" opacity=".75"/>`)}
${px(0.2, `<path d="M0 0 H1080 V1240 H0 Z" fill="none"/><g opacity=".5" fill="#2a140c"><rect x="60" y="300" width="200" height="700"/><rect x="820" y="260" width="200" height="740"/></g>
${Array.from({ length: 6 }, (_, i) => `<path d="M${100 + i * 30} ${340 + i * 80} h120" stroke="#3a1e12" stroke-width="3" opacity=".6"/>`).join('')}`)}
${px(0.45, `<path d="M0 1240 V1060 Q540 1030 1080 1060 V1240 Z" fill="#1a0c08"/>
<path d="M330 1070 Q320 940 360 900 H720 Q760 940 750 1070 Z" fill="#4a2414"/><path d="M450 1070 Q450 990 540 980 Q630 990 630 1070 Z" fill="#120604"/>
<g class="fl" style="--d:.7s;--k:0s;transform-origin:540px 1060px"><path d="M470 1066 Q480 990 520 960 Q510 1010 540 1030 Q546 960 580 920 Q590 990 610 1066 Z" fill="url(#fl${u})"/></g>
<g class="fl" style="--d:.9s;--k:.3s;transform-origin:540px 1060px"><path d="M500 1066 Q510 1020 530 1000 Q540 1030 560 1010 Q570 1040 580 1066 Z" fill="#fff4c0" opacity=".85"/></g>
<ellipse cx="540" cy="900" rx="190" ry="20" fill="#2a1208"/><path d="M380 900 Q360 760 440 700 Q500 668 540 668 Q580 668 640 700 Q720 760 700 900 Z" fill="url(#p${u})"/>
<path d="M470 676 Q540 650 610 676 L604 640 Q540 624 476 640 Z" fill="#8a4626"/><path d="M400 800 Q540 830 680 800" stroke="#e0a060" stroke-width="4" fill="none" opacity=".5"/>
<g fill="none" stroke="#d8d0c0" stroke-width="10" stroke-linecap="round" opacity=".18"><path class="mote" style="--d:6s;--k:0s;--dx:30px;--dy:-260px" d="M520 620 q-30 -60 10 -120"/><path class="mote" style="--d:7s;--k:2s;--dx:-30px;--dy:-260px" d="M560 620 q30 -60 -10 -120"/></g>`)}
${px(0.7, `<g stroke="${INK}" stroke-linecap="round">${Array.from({ length: 9 }, (_, i) => `<path d="M${f(60 + i * 26 + r() * 10)} ${f(1150 - (i % 3) * 22)} L${f(250 + i * 18)} ${f(1120 - (i % 3) * 30 - r() * 20)}" stroke-width="${f(14 + r() * 8)}"/>`).join('')}
${Array.from({ length: 7 }, (_, i) => `<path d="M${f(1020 - i * 24)} ${f(1150 - (i % 3) * 20)} L${f(830 - i * 14)} ${f(1124 - (i % 3) * 28)}" stroke-width="${f(14 + r() * 8)}"/>`).join('')}</g>
<path d="M0 1240 V1160 Q540 1140 1080 1160 V1240 Z" fill="${INK}"/>`)}
${motes(70, 420, 660, 880, 1080, '#ffb040', 3, 'mote')}${motes(30, 300, 780, 500, 900, '#ffd070', 2)}`,

  // "the deeds that bring no virtue, let them go": at dusk a man walks on toward a lit khanqah, leaving behind
  // on the path an untied bundle of worldly things, spilled coins glinting, a dropped string of beads for show
  letgo: (u) => `<defs>${lin(`s${u}`, [[0, '#12142e'], [0.45, '#3e3660'], [0.75, '#a46a6e'], [1, '#eeb07c']])}${rad(`g${u}`, '#ffdcaa', 0.85)}${rad(`lampglow${u}`, '#ffcf70')}${rad(`c${u}`, '#ffe08a', 0.9)}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(90, 20, 600)}<circle cx="780" cy="820" r="420" fill="url(#g${u})"/>`)}
${px(0.15, `${ridge(860, 46, '#4a3c62', 211, 150, 0.85)}<g transform="translate(800 860)" fill="#231c34"><rect x="-56" y="-66" width="112" height="66"/><path d="M-44 -66 Q-44 -132 0 -146 Q44 -132 44 -66 Z"/><rect x="-2" y="-168" width="4" height="24"/><rect x="-82" y="-120" width="14" height="120"/><rect x="68" y="-120" width="14" height="120"/><path d="M-9 0 V-34 Q0 -46 9 -34 V0 Z" fill="#ffd88a"/><circle class="fl" cy="-22" r="90" fill="url(#lampglow${u})" style="--d:2.2s"/></g>`)}
${px(0.35, `<path d="M0 1240 V900 Q320 870 600 886 Q840 900 1080 880 V1240 Z" fill="#2a2238"/><path d="M800 870 Q740 930 600 1010 Q420 1110 300 1240 L620 1240 Q700 1120 760 1010 Q800 940 816 870 Z" fill="#c09a90" opacity=".42"/>`)}
${px(0.55, `<g class="drift" style="--x:50px"><g fill="${INK}" transform="translate(640 1040) scale(1.05)"><path d="M-14 0 L-10 -60 Q-22 -110 -12 -140 Q0 -150 14 -140 Q24 -110 14 -60 L18 0 L8 0 L2 -50 L-4 0 Z"/><circle cy="-162" r="17"/><path d="M-16 -168 Q0 -192 16 -168 Q0 -176 -16 -168 Z"/><path d="M26 0 L40 -190" stroke="${INK}" stroke-width="6"/></g></g>`)}
${px(0.75, `<path d="M0 1240 V1150 Q540 1120 1080 1150 V1240 Z" fill="${INK}"/>
<g transform="translate(250 1150)"><path d="M-110 0 Q-120 -40 -80 -64 Q-30 -86 30 -78 Q90 -66 104 -26 Q110 -8 100 0 Z" fill="#5a3a2a"/><path d="M-80 -64 Q-60 -110 -20 -96 Q10 -120 40 -84" fill="none" stroke="#7a5236" stroke-width="10" stroke-linecap="round"/>
<path d="M-60 -70 Q0 -92 60 -70" stroke="${GOLD}" stroke-width="3" fill="none" opacity=".6"/>
<circle cx="0" cy="-30" r="90" fill="url(#c${u})" opacity=".35"/>
${Array.from({ length: 14 }, () => `<ellipse class="tw" cx="${f(-20 + r() * 240)}" cy="${f(-6 + r() * 10)}" rx="${f(8 + r() * 4)}" ry="4" fill="${GOLD}" style="--d:${f(1.4 + r() * 2)}s;--k:${f(r() * 2)}s"/>`).join('')}
<path d="M60 -4 Q120 -30 170 -6 Q210 10 250 -8" fill="none" stroke="#c8b48a" stroke-width="5" stroke-dasharray="2 9" stroke-linecap="round"/></g>`)}
${flock(560, 480, 5, 0.8, '#161230')}${motes(36, 0, W, 820, 1150, '#ffe4b8', 2)}`,

  // "lest you stand ashamed in the Lord's court": a vast arched gateway of light at the top of long steps,
  // a lone small figure at the foot of the steps, head lowered, his long shadow behind him
  darbar: (u) => `<defs>${lin(`s${u}`, [[0, '#06081a'], [0.5, '#1a1c3c'], [1, '#3a2c44']])}${rad(`g${u}`, '#fff0c8', 0.95)}${lin(`d${u}`, [[0, '#fffbe8'], [0.5, '#ffe2a0'], [1, '#e8a850']])}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(130, 20, 900)}<circle cx="540" cy="560" r="620" fill="url(#g${u})" opacity=".55"/>${rays(540, 560, 36, '#fff0c8', 0.05, 1500, 0.04)}`)}
${px(0.2, `<g fill="#140f22"><rect x="170" y="180" width="740" height="760"/></g>
<path d="M300 940 V520 Q300 250 540 200 Q780 250 780 520 V940 Z" fill="url(#d${u})"/>
<path d="M300 520 Q300 250 540 200 Q780 250 780 520" fill="none" stroke="${GOLD}" stroke-width="12"/><path d="M262 520 Q262 214 540 160 Q818 214 818 520" fill="none" stroke="${DEEP}" stroke-width="6" opacity=".9"/>
${[210, 870].map((x) => `<rect x="${x - 22}" y="260" width="44" height="680" fill="#1c1530"/><path d="M${x - 30} 262 Q${x} 200 ${x + 30} 262 Z" fill="#1c1530"/>`).join('')}
${Array.from({ length: 9 }, (_, i) => `<circle cx="${f(320 + i * 55)}" cy="${f(520 - Math.sin((i / 8) * Math.PI) * 230)}" r="5" fill="${GOLD}" opacity=".7"/>`).join('')}`)}
${px(0.4, `${Array.from({ length: 8 }, (_, i) => { const y = 940 + i * 30, w = 520 + i * 70; return `<rect x="${f(540 - w / 2)}" y="${y}" width="${w}" height="30" fill="${i % 2 ? '#2a2236' : '#30283e'}"/><rect x="${f(540 - w / 2)}" y="${y}" width="${w}" height="3" fill="#ffe2a8" opacity="${f(0.35 - i * 0.035)}"/>`; }).join('')}
<path d="M300 940 L120 1180 H960 L780 940 Z" fill="#ffe8b0" opacity=".08"/>`)}
${px(0.6, `<path d="M0 1240 V1180 H1080 V1240 Z" fill="${INK}"/><path d="M540 1182 L500 1240 L580 1240 Z" fill="#000" opacity=".5"/>
<g fill="${INK}" transform="translate(540 1182) scale(.82)"><path d="M-16 0 L-13 -70 Q-24 -116 -16 -146 Q0 -152 16 -146 Q24 -116 13 -70 L16 0 Z"/><circle cx="0" cy="-158" r="17"/><path d="M-12 -132 L-22 -70 M12 -132 L22 -70" stroke="${INK}" stroke-width="9" stroke-linecap="round"/></g>`)}
${motes(60, 260, 820, 300, 1100, '#fff0c8', 2.4)}`,

  // "if you are wise, write no black marks (against others)": a scribe at his low desk by lamplight at night,
  // the reed pen laid down beside the inkpot, the page before him left clean, a lattice window with the moon
  scribe: (u) => `<defs>${lin(`s${u}`, [[0, '#120c08'], [0.6, '#2a1c12'], [1, '#3a2616']])}${rad(`g${u}`, '#f6c870')}${rad(`lampglow${u}`, '#ffcf70')}${lin(`pg${u}`, [[0, '#fffbf0'], [1, '#efe4cc']])}${lin(`n${u}`, [[0, '#0c1430'], [1, '#2a3460']])}${rad(`m${u}`, '#f4ecd4', 0.8)}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/><circle cx="560" cy="880" r="520" fill="url(#g${u})" opacity=".55"/>`)}
${px(0.15, `<g transform="translate(760 420)"><clipPath id="wc${u}"><path d="M-150 260 V-20 Q-150 -170 0 -200 Q150 -170 150 -20 V260 Z"/></clipPath><path d="M-150 260 V-20 Q-150 -170 0 -200 Q150 -170 150 -20 V260 Z" fill="url(#n${u})"/>${stars(14, 0, 0, '#fbeccb').replace(/cx="([\d.]+)" cy="([\d.]+)"/g, (m0, x, y) => `cx="${f(-120 + (+x / W) * 240)}" cy="${f(-150 + r() * 380)}"`)}<circle cx="50" cy="-70" r="80" fill="url(#m${u})"/><circle cx="50" cy="-70" r="30" fill="#f4ecd4"/>
<g stroke="#2a1c12" stroke-width="7" fill="none" clip-path="url(#wc${u})">${Array.from({ length: 7 }, (_, i) => `<path d="M${-150 + i * 50} -200 L${-150 + i * 50 + 300} 260 M${150 - i * 50} -200 L${150 - i * 50 - 300} 260"/>`).join('')}</g>
<path d="M-150 260 V-20 Q-150 -170 0 -200 Q150 -170 150 -20 V260" fill="none" stroke="${DEEP}" stroke-width="12"/></g>`)}
${px(0.4, `<path d="M0 1240 V1000 H1080 V1240 Z" fill="#1c120c"/>
<g transform="translate(560 1010)"><rect x="-260" y="-24" width="520" height="24" fill="#5a3420"/><rect x="-240" y="0" width="22" height="90" fill="#3a2214"/><rect x="218" y="0" width="22" height="90" fill="#3a2214"/>
<path d="M-170 -24 L-150 -64 L150 -64 L170 -24 Z" fill="url(#pg${u})"/><path d="M0 -64 V-24" stroke="#d8c8a8" stroke-width="2"/>
<g stroke="#c8b898" stroke-width="2" opacity=".55">${[-54, -44].map((y) => `<path d="M-130 ${y} h110 M20 ${y} h110"/>`).join('')}</g>
<g transform="translate(210 -24)"><path d="M-18 0 Q-22 -30 -12 -40 H12 Q22 -30 18 0 Z" fill="#1a120c"/><ellipse cy="-40" rx="12" ry="4" fill="#0a0604"/></g>
<path d="M150 -30 L240 -46" stroke="#c89a5a" stroke-width="5" stroke-linecap="round"/><path d="M236 -45 L250 -48" stroke="#2a1a10" stroke-width="5" stroke-linecap="round"/>
${diya(-210, -24, 1, u)}</g>`)}
${px(0.6, `<g fill="${INK}" transform="translate(300 1040) scale(1.35)"><path d="M-110 0 Q-120 -40 -70 -50 Q-60 -110 -30 -140 Q0 -160 30 -140 Q46 -120 40 -90 Q70 -70 110 -60 L118 -40 Q60 -40 40 -50 Q50 -20 110 -10 L110 0 Z"/><circle cx="6" cy="-170" r="24"/><path d="M-22 -176 Q4 -210 32 -176 Q4 -186 -22 -176 Z"/></g>
<path d="M0 1240 V1150 Q540 1130 1080 1150 V1240 Z" fill="${INK}"/>`)}
${motes(40, 200, 900, 600, 1100, '#ffe0a8', 2)}`,
  // "the thief is in my shawl": a man sitting alone on a rooftop at night, wrapped in a great shawl with a gold border;
  // from a fold at his chest a warm light leaks out (the Beloved hidden in him), motes rising from it, the village asleep
  shawl: (u) => `<defs>${lin(`s${u}`, [[0, '#060816'], [0.55, '#18183a'], [1, '#3a2a44']])}${rad(`g${u}`, '#ffd890', 0.95)}${rad(`m${u}`, '#f0ecd8', 0.7)}${lin(`sh${u}`, [[0, '#3a1e2a'], [1, '#1a0e16']])}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(160, 20, 900)}<circle cx="250" cy="330" r="210" fill="url(#m${u})"/><circle cx="250" cy="330" r="58" fill="#eee8d2"/>`)}
${px(0.2, `<g fill="#120f24">${[[40, 860, 160, 140], [200, 820, 150, 180], [360, 880, 120, 120], [720, 840, 170, 160], [900, 870, 180, 130]].map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`).join('')}<path d="M760 842 Q760 770 805 756 Q850 770 850 842 Z"/><rect x="801" y="720" width="8" height="40"/></g>
${[[90, 920], [260, 900], [950, 930]].map(([x, y]) => `<rect class="fl" x="${x}" y="${y}" width="16" height="22" fill="#ffcf70" opacity=".7" style="--d:${f(2 + r() * 2)}s"/>`).join('')}`)}
${px(0.45, `<path d="M0 1240 V1000 H1080 V1240 Z" fill="#0c0a18"/><rect y="990" width="${W}" height="14" fill="#1e1a30"/>`)}
${px(0.6, `<g transform="translate(560 1010)"><circle class="fl" cx="-10" cy="-250" r="260" fill="url(#g${u})" opacity=".55" style="--d:3.2s"/>
<path d="M-230 0 Q-250 -120 -170 -200 Q-140 -330 -60 -390 Q0 -420 60 -392 Q140 -330 170 -200 Q250 -120 230 0 Z" fill="url(#sh${u})"/>
<path d="M-230 0 Q-250 -120 -170 -200 Q-140 -330 -60 -390 Q0 -420 60 -392 Q140 -330 170 -200 Q250 -120 230 0" fill="none" stroke="${GOLD}" stroke-width="10" opacity=".85"/>
<path d="M-222 -14 Q-238 -120 -162 -196 Q-132 -322 -56 -380" fill="none" stroke="${DEEP}" stroke-width="4" stroke-dasharray="3 10" opacity=".9"/>
<path d="M-60 -390 Q-20 -300 40 -230 Q120 -150 150 -40" fill="none" stroke="${GOLD}" stroke-width="8" opacity=".8"/>
<path d="M-74 -380 Q-86 -470 -40 -520 Q0 -548 40 -520 Q86 -470 74 -380 Q40 -404 0 -404 Q-40 -404 -74 -380 Z" fill="url(#sh${u})" stroke="${GOLD}" stroke-width="7"/><ellipse cy="-452" rx="34" ry="42" fill="#2a1a22"/><path d="M-34 -470 Q0 -500 34 -470" fill="none" stroke="#120a10" stroke-width="10"/>
<path d="M-30 -270 Q10 -300 40 -230 Q0 -190 -30 -270 Z" fill="#ffe7b0"/><circle class="fl" cx="6" cy="-250" r="90" fill="url(#g${u})" style="--d:1.8s"/>
${rays(6, -250, 24, '#ffe2a0', 0.07, 520, 0.05)}</g>`)}
${motes(46, 470, 660, 640, 820, '#ffe8b0', 2.4)}${motes(30, 0, W, 900, 1150, '#c8b8e8', 1.4)}`,

  // "Muslims fear the cremation fire, Hindus fear the grave": at dusk by the river a funeral pyre burns on the left,
  // its smoke climbing; on the right a grave under a tree with a lamp at its head; two men between them, turned away
  pyre: (u) => `<defs>${lin(`s${u}`, [[0, '#120a16'], [0.45, '#3a1e30'], [0.75, '#8a3e34'], [1, '#d88a52']])}${rad(`g${u}`, '#ff9a40', 0.9)}${rad(`lampglow${u}`, '#ffcf70')}${lin(`sm${u}`, [[0, '#8a7a7a', 0], [0.5, '#8a7a7a', 0.35], [1, '#5a4a4a', 0.55]])}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(60, 20, 480)}<circle cx="700" cy="900" r="160" fill="#f2a060" opacity=".5"/>`)}
${px(0.15, `${ridge(920, 50, '#4a2632', 77, 140, 0.9)}<rect y="930" width="${W}" height="80" fill="#6a3a34" opacity=".6"/>${Array.from({ length: 10 }, (_, i) => `<path class="shim" style="--k:${f(i * 0.4)}s" d="M${f(560 + r() * 280)} ${f(940 + i * 6)} h${f(30 + r() * 70)}" stroke="#ffc080" stroke-width="3" opacity=".45"/>`).join('')}`)}
${px(0.35, `<path d="M0 1240 V1000 Q540 980 1080 1000 V1240 Z" fill="#1c0e12"/>
<g transform="translate(250 1010)"><path class="drift" style="--x:60px" d="M-30 -120 Q-80 -260 -10 -380 Q60 -500 -20 -640 Q-60 -720 10 -820 L60 -820 Q0 -720 40 -640 Q120 -500 50 -380 Q-10 -260 30 -120 Z" fill="url(#sm${u})"/>
<circle class="fl" cy="-90" r="200" fill="url(#g${u})" style="--d:1.4s"/>
${Array.from({ length: 5 }, (_, i) => `<rect x="-120" y="${-20 - i * 18}" width="240" height="14" rx="4" fill="#3a1e12" transform="rotate(${i % 2 ? 4 : -4})"/>`).join('')}
<path d="M-110 -100 Q-90 -170 -60 -130 Q-40 -230 -10 -150 Q10 -260 40 -150 Q70 -210 80 -130 Q100 -160 110 -100 Z" fill="#ff8a2a"/><path d="M-70 -100 Q-50 -150 -30 -120 Q-10 -190 10 -130 Q30 -180 50 -120 Q70 -140 74 -100 Z" fill="#ffd060"/>
${motes(24, -120, 120, -260, -120, '#ffb050', 2.6)}</g>
<g transform="translate(830 1010)"><path d="M120 0 Q110 -160 130 -300" stroke="#0e0608" stroke-width="22" fill="none"/><g fill="#0e0608"><ellipse cx="90" cy="-330" rx="130" ry="56"/><ellipse cx="190" cy="-300" rx="90" ry="44"/><ellipse cx="120" cy="-390" rx="90" ry="44"/></g>
<path d="M-130 0 Q-120 -50 -20 -56 Q80 -50 90 0 Z" fill="#3a2420"/><path d="M-120 -40 L-120 -120 Q-104 -140 -88 -120 V-46 Z" fill="#5a4a46"/>${diya(-60, -54, 0.9, u)}</g>`)}
${px(0.6, `<path d="M0 1240 V1140 Q540 1120 1080 1140 V1240 Z" fill="${INK}"/>
<g transform="translate(470 1140) scale(-1 1)">${person(0, 0, 1.1)}</g><g transform="translate(610 1140)">${person(0, 0, 1.1)}</g>`)}
${flock(520, 520, 5, 0.9, '#1a0c14')}${motes(30, 0, W, 820, 1120, '#ffc890', 2)}`,

  // "the call from heaven's throne was heard in Lahore; Shah Inayat drew the string, hidden, pulling the thread":
  // dawn over Lahore's domes and minarets, rings of the call spreading down from the sky, a kite riding high,
  // its long string curving down to a rooftop where a robed figure holds the reel
  kite: (u) => `<defs>${lin(`s${u}`, [[0, '#0e1430'], [0.4, '#2e3a6a'], [0.7, '#a06a7a'], [0.88, '#eaa870'], [1, '#f8d8a0']])}${rad(`g${u}`, '#ffe4b0', 0.9)}${lin(`k${u}`, [[0, '#f2c050'], [1, '#c0502e']], 1, 1)}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(70, 20, 420)}<circle cx="540" cy="80" r="420" fill="url(#g${u})" opacity=".6"/>
${Array.from({ length: 5 }, (_, i) => `<path class="tw" style="--d:${f(3 + i * 0.4)}s;--k:${f(i * 0.6)}s" d="M${f(540 - 160 - i * 120)} ${f(60 + i * 70)} Q540 ${f(170 + i * 110)} ${f(540 + 160 + i * 120)} ${f(60 + i * 70)}" fill="none" stroke="#fff0c8" stroke-width="3" opacity=".35"/>`).join('')}`)}
${px(0.15, `<g class="bob" style="--d:4s"><g transform="translate(330 360) rotate(-12)"><path d="M0 -90 L70 0 L0 90 L-70 0 Z" fill="url(#k${u})"/><path d="M0 -90 V90 M-70 0 H70" stroke="#5a2a10" stroke-width="3"/><path d="M0 90 l-18 30 h36 Z" fill="#c0502e"/>
</g></g>`)}
${px(0.3, `<g fill="#2a2038"><path d="M260 900 V780 Q260 700 330 680 Q400 700 400 780 V900 Z"/><path d="M420 900 V740 Q420 620 540 590 Q660 620 660 740 V900 Z"/><path d="M680 900 V780 Q680 700 750 680 Q820 700 820 780 V900 Z"/><rect x="536" y="540" width="8" height="56"/><circle cx="540" cy="536" r="9"/><rect x="200" y="860" width="680" height="60"/>
${[150, 930].map((x) => `<rect x="${x - 16}" y="600" width="32" height="320"/><rect x="${x - 26}" y="690" width="52" height="10"/><rect x="${x - 26}" y="790" width="52" height="10"/><path d="M${x - 22} 602 Q${x} 550 ${x + 22} 602 Z"/>`).join('')}</g>`)}
${px(0.5, `${ridge(960, 30, '#1a1426', 91, 120)}<g fill="#120e1c">${[[0, 980, 220, 120], [230, 1000, 160, 100], [840, 990, 240, 110]].map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`).join('')}</g>`)}
${px(0.7, `<path d="M330 452 Q400 640 500 700 Q610 760 644 772" fill="none" stroke="#fff4dc" stroke-width="2.6" opacity=".85"/><path d="M0 1240 V1060 H1080 V1240 Z" fill="${INK}"/><rect x="560" y="1040" width="420" height="24" fill="${INK}"/>
<g transform="translate(690 1040)" fill="${INK}"><path d="M-36 0 Q-46 -70 -26 -120 Q-30 -150 -10 -160 Q14 -164 26 -146 Q44 -110 40 -60 Q48 -20 40 0 Z"/><circle cx="6" cy="-182" r="22"/><path d="M-20 -190 Q6 -226 32 -190 Q6 -200 -20 -190 Z" fill="#f2ecdc"/><path d="M20 -130 L-46 -268" stroke="${INK}" stroke-width="10" stroke-linecap="round"/><circle cx="-50" cy="-272" r="14" fill="#5a3a2a"/></g>`)}
${flock(700, 380, 6, 0.9, '#1a1838')}${motes(30, 0, W, 700, 1100, '#ffe8c0', 2)}`,
  // "Your love has camped inside me; I filled the cup of poison and drank it myself; come quickly, physician":
  // a moonlit room, a woman seated by an arched window lifting a glowing cup, its vapour rising; a lamp at her side;
  // through the doorway on the right the physician hurries along the lane with his lantern
  poison: (u) => `<defs>${lin(`s${u}`, [[0, '#0a0a1a'], [0.6, '#1e1830'], [1, '#2e2030']])}${rad(`g${u}`, '#ffd890', 0.9)}${rad(`lampglow${u}`, '#ffcf70')}${rad(`m${u}`, '#f0ecd8', 0.7)}${rad(`c${u}`, '#a8f0b0', 0.9)}${lin(`n${u}`, [[0, '#0c1430'], [1, '#2a3460']])}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>`)}
${px(0.1, `<path d="M120 1000 V420 Q120 230 330 190 Q540 230 540 420 V1000 Z" fill="url(#n${u})"/>${stars(40, 220, 800)}<circle cx="300" cy="380" r="150" fill="url(#m${u})"/><circle cx="300" cy="380" r="46" fill="#eee8d2"/>
<path d="M120 1000 V420 Q120 230 330 190 Q540 230 540 420 V1000" fill="none" stroke="#3a2a3a" stroke-width="26"/><path d="M330 196 V1000 M126 600 H534" stroke="#3a2a3a" stroke-width="10"/>
<path d="M760 1000 V560 Q760 470 860 450 Q960 470 960 560 V1000 Z" fill="#1a2440"/><circle class="fl" cx="880" cy="900" r="60" fill="url(#lampglow${u})" style="--d:1.2s"/><g class="drift" style="--x:-40px">${person(880, 960, 0.6, '#0a0a16')}</g>`)}
${px(0.35, `<path d="M0 1240 V1000 H1080 V1240 Z" fill="#160e16"/><rect y="990" width="${W}" height="12" fill="#2a1a24"/>${diya(620, 1000, 1.3, u)}`)}
${px(0.55, `<g transform="translate(400 1060)" fill="${INK}"><path d="M-170 0 Q-180 -60 -120 -90 Q-90 -100 -70 -150 Q-60 -240 -20 -290 Q20 -320 50 -300 Q90 -260 90 -190 Q96 -120 140 -90 Q190 -60 180 0 Z"/>
<circle cx="20" cy="-330" r="40"/><path d="M-30 -340 Q20 -400 70 -340 Q90 -260 110 -200 Q60 -280 20 -296 Q-20 -280 -30 -340 Z"/>
<path d="M60 -220 Q110 -260 120 -320" stroke="${INK}" stroke-width="26" stroke-linecap="round" fill="none"/>
<g transform="translate(124 -340)"><circle class="fl" r="70" fill="url(#c${u})" style="--d:2.2s"/><path d="M-22 -14 H22 L14 16 H-14 Z" fill="#6a9a6a"/><rect x="-4" y="16" width="8" height="12" fill="#6a9a6a"/></g>
<circle class="fl" cx="30" cy="-200" r="70" fill="url(#g${u})" opacity=".5" style="--d:2.8s"/></g>`)}
${motes(26, 480, 580, 560, 720, '#b8f0c0', 2.6)}${motes(24, 0, W, 900, 1150, '#ffe0a0', 1.4)}`,

  // "The sun has hidden, only its red glow is left; I would give my life if you showed yourself again; O Pir, I forgot to
  // go with you": dusk over the plain, a red band where the sun went down, a woman at the village edge looking down
  // the empty road where a far figure has almost gone from sight
  dusk: (u) => `<defs>${lin(`s${u}`, [[0, '#120e26'], [0.4, '#3a2448'], [0.66, '#8a3040'], [0.82, '#d2503a'], [1, '#f08a4a']])}${rad(`g${u}`, '#ff8a50', 0.9)}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(70, 20, 520)}<circle cx="560" cy="930" r="520" fill="url(#g${u})" opacity=".75"/><rect y="890" width="${W}" height="40" fill="#ff9a5a" opacity=".35"/>`)}
${px(0.15, `${ridge(930, 26, '#3a1a2e', 211, 140, 0.95)}<g class="drift" style="--x:-30px">${person(600, 936, 0.32, '#1a0c18')}</g>`)}
${px(0.35, `<path d="M0 1240 V990 Q540 960 1080 990 V1240 Z" fill="#1e0e18"/><path d="M590 940 Q560 1000 470 1080 Q380 1160 300 1240 L620 1240 Q640 1150 630 1070 Q620 1000 606 940 Z" fill="#c06a5a" opacity=".35"/>
<g fill="#140a12"><rect x="740" y="900" width="200" height="110"/><path d="M730 904 L840 850 L950 904 Z"/><rect x="60" y="930" width="150" height="80"/></g>${[[790, 940], [880, 950]].map(([x, y]) => `<rect class="fl" x="${x}" y="${y}" width="16" height="22" fill="#ffcf70" opacity=".75" style="--d:${f(2 + r())}s"/>`).join('')}`)}
${px(0.6, `<path d="M0 1240 V1120 Q300 1100 540 1110 Q800 1120 1080 1100 V1240 Z" fill="${INK}"/>
<g transform="translate(250 1116)" fill="${INK}"><path d="M-46 0 Q-40 -80 -30 -140 Q-36 -200 -10 -230 Q20 -240 34 -214 Q50 -170 36 -130 Q50 -60 46 0 Z"/><circle cx="12" cy="-256" r="24"/>
<path d="M-12 -266 Q14 -300 40 -264 Q60 -180 80 -40 Q30 -150 20 -230 Z"/><path d="M30 -210 Q80 -230 96 -270" stroke="${INK}" stroke-width="12" stroke-linecap="round" fill="none"/></g>
<path d="M880 1110 Q870 980 900 900" stroke="${INK}" stroke-width="18" fill="none"/><g fill="${INK}"><ellipse cx="880" cy="880" rx="110" ry="50"/><ellipse cx="960" cy="910" rx="80" ry="40"/></g>`)}
${flock(380, 560, 7, 0.9, '#1a0c18')}${motes(30, 0, W, 860, 1100, '#ffb080', 1.8)}`,

  // "Do not stop me from this love, mother; when the boats have gone downstream, who can turn them back? my reason went
  // off with the boatmen": a wide river under a moon, boats with square sails drifting away downstream, a boatman poling
  // each; on the near bank a girl reaching after them and her mother holding her arm
  river: (u) => `<defs>${lin(`s${u}`, [[0, '#081022'], [0.5, '#1c2a4c'], [0.8, '#4a4a6a'], [1, '#8a6a78']])}${rad(`m${u}`, '#f0ecd8', 0.8)}${lin(`w${u}`, [[0, '#4a5a7a'], [1, '#141c30']])}${rad(`lampglow${u}`, '#ffcf70')}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(120, 20, 700)}<circle cx="780" cy="300" r="200" fill="url(#m${u})"/><circle cx="780" cy="300" r="60" fill="#eee8d2"/>`)}
${px(0.12, `${ridge(760, 24, '#20283e', 61, 160, 0.9)}<rect y="770" width="${W}" height="400" fill="url(#w${u})"/>
<path d="M740 780 L820 780 L860 1160 L700 1160 Z" fill="#f0ecd8" opacity=".12"/>${Array.from({ length: 14 }, (_, i) => `<path class="shim" style="--k:${f(i * 0.3)}s" d="M${f(660 + r() * 220)} ${f(790 + i * 26)} h${f(30 + r() * 60)}" stroke="#f0ecd8" stroke-width="3" opacity=".4"/>`).join('')}`)}
${px(0.3, `${[[300, 860, 0.7, 0], [600, 820, 0.45, 2]].map(([x, y, k, d]) => `<g class="drift" style="--x:${f(-90 * k)}px"><g class="bob" style="--d:${3 + d}s"><g transform="translate(${x} ${y}) scale(${k})" fill="#0c1020"><path d="M-160 0 Q-150 40 -100 46 H110 Q160 40 170 -6 Z"/><rect x="-6" y="-300" width="10" height="300"/><path d="M-120 -280 H110 L96 -60 H-108 Z" fill="#2a3048"/><path d="M-120 -280 H110 L96 -60 H-108 Z" fill="none" stroke="#5a6480" stroke-width="5"/>${person(120, 0, 0.6, '#0c1020')}<path d="M150 -90 L210 60" stroke="#0c1020" stroke-width="6"/>${diya(-130, -4, 0.7, u)}</g></g></g>`).join('')}`)}
${px(0.6, `<path d="M0 1240 V1090 Q260 1060 480 1080 Q520 1120 540 1240 Z" fill="${INK}"/><path d="M0 1240 V1150 H1080 V1240 Z" fill="${INK}"/>
<g transform="translate(220 1090)" fill="${INK}"><path d="M-40 0 Q-34 -80 -26 -130 Q-30 -190 -6 -216 Q20 -226 32 -200 Q46 -160 32 -120 Q44 -60 40 0 Z"/><circle cx="12" cy="-240" r="22"/><path d="M-10 -250 Q12 -280 36 -248 Q50 -170 64 -60 Q24 -150 18 -214 Z"/><path d="M28 -190 Q100 -200 160 -230" stroke="${INK}" stroke-width="12" stroke-linecap="round" fill="none"/></g>
<g transform="translate(120 1090)" fill="${INK}"><path d="M-46 0 Q-44 -90 -32 -150 Q-38 -210 -10 -236 Q20 -246 34 -220 Q50 -170 36 -130 Q50 -60 46 0 Z"/><circle cx="10" cy="-260" r="24"/><path d="M-16 -270 Q10 -304 38 -268 Q54 -190 60 -80 Q20 -170 16 -236 Z"/><path d="M30 -200 Q70 -200 100 -180" stroke="${INK}" stroke-width="12" stroke-linecap="round" fill="none"/></g>`)}
${motes(30, 0, W, 800, 1100, '#c8d0f0', 1.6)}`,

  // "In the thicket of this love the peacock calls; to us the beautiful friend is our qibla and Kaaba": a dark grove
  // under a dawn sky, a peacock on a low branch with its tail hanging in a long fall of eyes, and between the trunks
  // far off a glowing figure the eye is drawn to
  peacock: (u) => `<defs>${lin(`s${u}`, [[0, '#0a1424'], [0.5, '#1c3a4a'], [0.8, '#5a7a6a'], [1, '#c0a070']])}${rad(`g${u}`, '#fff0c0', 0.95)}${lin(`pt${u}`, [[0, '#1a6a6a'], [1, '#0c3a3a']], 0, 1)}${lin(`pb${u}`, [[0, '#2a7ab0'], [1, '#1a4a8a']], 1, 0)}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(60, 20, 380)}<circle cx="560" cy="860" r="380" fill="url(#g${u})" opacity=".8"/>`)}
${px(0.15, `<g transform="translate(560 900)"><circle class="fl" cy="-90" r="120" fill="url(#g${u})" style="--d:3s"/>${person(0, 0, 0.55, '#3a4a4a')}</g>${rays(560, 800, 28, '#fff0c0', 0.05, 900, 0.05)}`)}
${px(0.35, `<g fill="#08140f">${[[80, 70], [300, 50], [820, 60], [1000, 80]].map(([x, w]) => `<path d="M${x - w / 2} 1240 Q${x - w / 4} 700 ${x - 10} 120 L${x + 10} 120 Q${x + w / 4} 700 ${x + w / 2} 1240 Z"/>`).join('')}
${[[80, 300], [300, 200], [820, 260], [1000, 320], [180, 520], [920, 500]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="${f(150 + r() * 80)}" ry="${f(70 + r() * 40)}"/>`).join('')}</g>
<path d="M120 640 Q240 610 400 640" stroke="#08140f" stroke-width="22" fill="none" stroke-linecap="round"/>`)}
${px(0.5, `<g transform="translate(270 630)"><g class="sway" style="--d:6s;transform-origin:0 0">${Array.from({ length: 9 }, (_, i) => { const x = -60 + i * 15, y = 60 + i * 50; return `<path d="M${f(-10 + i * 4)} 0 Q${f(x)} ${f(y / 2)} ${f(x - 10)} ${f(y + 160)}" stroke="url(#pt${u})" stroke-width="${f(26 - i)}" fill="none" stroke-linecap="round"/><g transform="translate(${f(x - 10)} ${f(y + 160)})"><ellipse rx="14" ry="18" fill="#c0a040"/><ellipse rx="8" ry="11" fill="#2a6ab0"/><ellipse rx="4" ry="5" fill="#0a1a3a"/></g>`; }).join('')}</g>
<path d="M-40 6 Q-60 -40 -20 -70 Q20 -86 50 -60 Q70 -40 60 0 Q20 20 -40 6 Z" fill="url(#pb${u})"/><path d="M30 -64 Q40 -110 30 -140 Q46 -160 60 -146 Q66 -120 52 -60 Z" fill="url(#pb${u})"/><circle cx="48" cy="-148" r="4" fill="#fff"/>
<path d="M60 -146 L84 -140 L60 -136 Z" fill="#c0a040"/>${[-14, 0, 14].map((d) => `<path d="M48 -160 L${48 + d} -188" stroke="#2a7ab0" stroke-width="3"/><circle cx="${48 + d}" cy="-190" r="5" fill="#2a7ab0"/>`).join('')}</g>`)}
${px(0.7, `<path d="M0 1240 V1110 Q540 1080 1080 1110 V1240 Z" fill="${INK}"/>${Array.from({ length: 30 }, () => { const x = r() * W; return `<path d="M${f(x)} 1120 Q${f(x + 10)} ${f(1050 - r() * 60)} ${f(x + 20 + r() * 20)} ${f(1000 - r() * 80)}" stroke="${INK}" stroke-width="6" fill="none"/>`; }).join('')}`)}
${petals(14, '#e0c070')}${motes(30, 300, 820, 600, 1000, '#fff0c0', 2)}`,
  // "A heron sits on the riverbank, at play": a calm river at golden evening, reeds on the near bank, a white heron
  // standing in the shallows bending to its reflection, ripples spreading, small fish glinting
  heron: (u) => `<defs>${lin(`s${u}`, [[0, '#1a2440'], [0.45, '#4a4a6a'], [0.75, '#c08a6a'], [1, '#f2c88a']])}${rad(`g${u}`, '#ffe0a0', 0.9)}${lin(`w${u}`, [[0, '#d0a07a'], [0.4, '#6a6078'], [1, '#1e2234']])}${lin(`hb${u}`, [[0, '#ffffff'], [1, '#d8d4c8']])}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(40, 20, 300)}<circle cx="760" cy="820" r="420" fill="url(#g${u})" opacity=".8"/><circle cx="760" cy="800" r="70" fill="#ffe6b0" opacity=".9"/>`)}
${px(0.12, `${ridge(820, 30, '#4a3a52', 33, 150, 0.85)}<rect y="830" width="${W}" height="420" fill="url(#w${u})"/>${Array.from({ length: 16 }, (_, i) => `<path class="shim" style="--k:${f(i * 0.3)}s" d="M${f(640 + r() * 240)} ${f(850 + i * 20)} h${f(30 + r() * 60)}" stroke="#ffe0b0" stroke-width="3" opacity=".45"/>`).join('')}`)}
${px(0.4, `<g transform="translate(470 1010)"><ellipse cy="10" rx="150" ry="14" fill="none" stroke="#f0e0c0" stroke-width="3" opacity=".35"/><ellipse cy="10" rx="90" ry="8" fill="none" stroke="#f0e0c0" stroke-width="3" opacity=".5"/>
<g opacity=".35" transform="scale(1 -1) translate(0 -20)"><path d="M-20 -150 Q-80 -170 -110 -140 Q-60 -110 -10 -100 Z" fill="#f0f0ea"/></g>
<path d="M-6 0 L-10 -100 M10 0 L6 -100" stroke="#2a2420" stroke-width="5"/><path d="M-90 -140 Q-120 -170 -60 -190 Q20 -210 60 -170 Q70 -130 20 -110 Q-40 -100 -90 -140 Z" fill="url(#hb${u})"/><path d="M-100 -150 L-170 -140 L-104 -132 Z" fill="#e8e4da"/>
<g class="sway" style="--d:5s;transform-origin:50px -170px"><path d="M50 -170 Q70 -230 40 -270 Q20 -300 50 -320" stroke="url(#hb${u})" stroke-width="20" fill="none" stroke-linecap="round"/><circle cx="56" cy="-326" r="18" fill="#fff"/><path d="M70 -330 L150 -300 L70 -318 Z" fill="#e0a040"/><circle cx="60" cy="-330" r="3" fill="${INK}"/><path d="M44 -338 Q20 -350 6 -340" stroke="#2a2420" stroke-width="4" fill="none"/></g></g>
${[[250, 1060], [700, 1080], [860, 1050]].map(([x, y]) => `<path class="tw" style="--d:${f(1.5 + r())}s" d="M${x} ${y} q12 -6 24 0 q-12 6 -24 0 Z" fill="#ffe8b0"/>`).join('')}`)}
${px(0.65, `<path d="M0 1240 V1130 Q540 1110 1080 1140 V1240 Z" fill="${INK}"/>${Array.from({ length: 40 }, () => { const x = r() * W; const h = 120 + r() * 220; return `<g class="sway" style="--d:${f(3 + r() * 3)}s;transform-origin:${f(x)}px 1140px"><path d="M${f(x)} 1140 Q${f(x + 8)} ${f(1140 - h / 2)} ${f(x + 4 + r() * 20)} ${f(1140 - h)}" stroke="${INK}" stroke-width="5" fill="none"/>${r() > 0.6 ? `<ellipse cx="${f(x + 10)}" cy="${f(1140 - h)}" rx="6" ry="20" fill="${INK}"/>` : ''}</g>`; }).join('')}`)}
${flock(300, 420, 5, 0.8, '#2a2440')}${motes(26, 0, W, 860, 1100, '#ffe8c0', 1.6)}`,

  // "Unawares the hawks fell on it; when God's hawks strike, all play is forgotten": a darkening sky, two hawks
  // diving with wings swept back, the heron startled on the water, its wings flung open, spray rising
  hawk: (u) => `<defs>${lin(`s${u}`, [[0, '#0c0e1e'], [0.4, '#2a2238'], [0.7, '#6a3a3a'], [1, '#b0603e']])}${rad(`g${u}`, '#ff9a60', 0.8)}${lin(`w${u}`, [[0, '#8a4a3a'], [1, '#14121e']])}${lin(`hb${u}`, [[0, '#ffffff'], [1, '#c8c4b8']])}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(50, 20, 500)}<circle cx="300" cy="860" r="360" fill="url(#g${u})" opacity=".7"/>`)}
${px(0.12, `${ridge(860, 34, '#2a1a26', 55, 150, 0.9)}<rect y="870" width="${W}" height="380" fill="url(#w${u})"/>`)}
${px(0.3, `${[[330, 470, 1.3, 150], [800, 360, 0.95, -145]].map(([x, y, k, a]) => `<g class="bob" style="--d:2.4s"><g transform="translate(${x} ${y}) rotate(${a}) scale(${k})" fill="#0a0810"><path d="M0 -60 Q14 -20 12 30 Q8 60 0 80 Q-8 60 -12 30 Q-14 -20 0 -60 Z"/><path d="M8 -10 Q90 -60 150 -150 Q110 -40 14 20 Z"/><path d="M-8 -10 Q-90 -60 -150 -150 Q-110 -40 -14 20 Z"/><path d="M0 80 L-20 120 L20 120 Z"/><path d="M-6 -60 L0 -80 L6 -60 Z" fill="#c09040"/></g></g>`).join('')}
${[[200, 260], [900, 200]].map(([x, y]) => `<path d="M${x} ${y} L${x + (x < 540 ? 70 : -70)} ${y + 200}" stroke="#ffd8b0" stroke-width="2" opacity=".25"/>`).join('')}`)}
${px(0.45, `<g transform="translate(560 1020)"><path d="M-6 0 L-10 -80 M10 0 L6 -80" stroke="#1a1418" stroke-width="5"/><path d="M-70 -110 Q-40 -150 30 -150 Q70 -120 40 -90 Q-20 -80 -70 -110 Z" fill="url(#hb${u})"/>
<path d="M-20 -130 Q-140 -260 -260 -250 Q-170 -200 -100 -110 Z" fill="url(#hb${u})"/><path d="M10 -130 Q120 -280 240 -290 Q170 -220 60 -110 Z" fill="url(#hb${u})"/><path d="M30 -150 Q50 -200 30 -240" stroke="url(#hb${u})" stroke-width="18" fill="none" stroke-linecap="round"/><circle cx="30" cy="-246" r="16" fill="#fff"/><path d="M42 -250 L110 -270 L44 -238 Z" fill="#e0a040"/>
${motes(30, -160, 160, -60, 20, '#f0e8e0', 3)}<ellipse cy="6" rx="180" ry="16" fill="none" stroke="#f0d0b0" stroke-width="3" opacity=".4"/></g>`)}
${px(0.65, `<path d="M0 1240 V1140 Q540 1120 1080 1150 V1240 Z" fill="${INK}"/>${Array.from({ length: 30 }, () => { const x = r() * W; const h = 100 + r() * 180; return `<path d="M${f(x)} 1150 Q${f(x + 8)} ${f(1150 - h / 2)} ${f(x + 4 + r() * 20)} ${f(1150 - h)}" stroke="${INK}" stroke-width="5" fill="none"/>`; }).join('')}`)}
${petals(10, '#e0d8d0')}`,
  // "Saying Ranjha, Ranjha, I have become Ranjha myself": the Chenab at dusk; across the water Ranjha sits under a tree
  // playing his flute among the buffaloes; on the near bank Heer stands listening, and in the river between them their
  // two reflections run together into one band of light
  heer: (u) => `<defs>${lin(`s${u}`, [[0, '#14102a'], [0.45, '#3e2a52'], [0.72, '#a0506a'], [0.88, '#e48a6a'], [1, '#f6c08a']])}${rad(`g${u}`, '#ffd8a0', 0.9)}${lin(`w${u}`, [[0, '#c87a74'], [0.5, '#4a3456'], [1, '#160e22']])}${rad(`m${u}`, '#f4ecd4', 0.75)}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(90, 20, 560)}<circle cx="820" cy="240" r="150" fill="url(#m${u})"/><path d="M800 190 a52 52 0 1 0 34 92 a42 42 0 1 1 -34 -92 Z" fill="#f4ecd4"/><circle cx="540" cy="760" r="420" fill="url(#g${u})" opacity=".6"/>`)}
${px(0.15, `${ridge(740, 28, '#2a1a34', 121, 150, 0.9)}<g transform="translate(760 760)"><path d="M0 0 Q-6 -120 10 -220" stroke="#120a18" stroke-width="24" fill="none"/><g fill="#120a18"><ellipse cx="0" cy="-250" rx="170" ry="70"/><ellipse cx="-90" cy="-210" rx="90" ry="44"/><ellipse cx="100" cy="-205" rx="100" ry="46"/></g>
<g transform="translate(-60 0)" fill="#120a18"><path d="M-30 0 Q-40 -40 -24 -70 Q-30 -100 -10 -110 Q10 -112 18 -96 Q30 -70 26 -40 Q40 -20 34 0 Z"/><circle cx="4" cy="-124" r="15"/><path d="M14 -92 L70 -104" stroke="#120a18" stroke-width="6" stroke-linecap="round"/></g>
${[[-240, 0, 1], [150, 4, -1], [240, -2, 1]].map(([x, y, k]) => `<g transform="translate(${x} ${y}) scale(${k} 1)" fill="#120a18"><path d="M-50 0 V-30 Q-56 -62 -20 -66 H40 Q60 -70 70 -50 L86 -54 Q92 -40 80 -34 Q70 -30 60 -32 V0 H50 V-22 H-36 V0 Z"/><path d="M68 -56 Q60 -74 44 -70 M80 -58 Q90 -76 104 -70" stroke="#120a18" stroke-width="5" fill="none"/></g>`).join('')}</g>
<g class="sway" style="--d:4s;transform-origin:700px 650px">${Array.from({ length: 4 }, (_, i) => `<path class="tw" style="--d:${f(2 + i * 0.5)}s;--k:${f(i * 0.7)}s" d="M${720 + i * 30} ${650 - i * 34} q14 -10 28 0" stroke="#ffe8c0" stroke-width="3" fill="none" opacity=".6"/>`).join('')}</g>`)}
${px(0.3, `<rect y="770" width="${W}" height="420" fill="url(#w${u})"/><path d="M280 780 L740 780 L620 1180 L400 1180 Z" fill="#ffd8a0" opacity=".14"/>${Array.from({ length: 16 }, (_, i) => `<path class="shim" style="--k:${f(i * 0.3)}s" d="M${f(380 + r() * 300)} ${f(800 + i * 22)} h${f(30 + r() * 60)}" stroke="#ffe0b0" stroke-width="3" opacity=".45"/>`).join('')}
<g opacity=".28" transform="translate(700 790) scale(1 -1)" fill="#120a18"><circle cx="4" cy="-124" r="15"/><path d="M-30 0 Q-40 -40 -24 -70 Q-30 -100 -10 -110 Q10 -112 18 -96 Q30 -70 26 -40 Q40 -20 34 0 Z"/></g>`)}
${px(0.6, `<path d="M0 1240 V1150 Q260 1120 520 1140 Q800 1160 1080 1130 V1240 Z" fill="${INK}"/>
<g transform="translate(300 1146)" fill="${INK}"><path d="M-50 0 Q-44 -90 -32 -160 Q-40 -230 -10 -262 Q22 -272 38 -244 Q54 -196 40 -150 Q56 -70 50 0 Z"/><circle cx="12" cy="-288" r="26"/><path d="M-16 -296 Q12 -334 42 -294 Q70 -220 96 -60 Q40 -190 24 -262 Z"/><path d="M36 -236 Q60 -270 46 -300" stroke="${INK}" stroke-width="12" stroke-linecap="round" fill="none"/></g>
${Array.from({ length: 24 }, () => { const x = r() * W; const h = 60 + r() * 120; return `<path d="M${f(x)} 1150 Q${f(x + 6)} ${f(1150 - h / 2)} ${f(x + 4 + r() * 16)} ${f(1150 - h)}" stroke="${INK}" stroke-width="5" fill="none"/>`; }).join('')}`)}
${flock(260, 420, 6, 0.8, '#1a1030')}${motes(30, 0, W, 760, 1120, '#ffe0b0', 1.8)}`,

  // "Call me Dheedo Ranjha now, let no one call me Heer": morning in the bela by the river; Heer walks among the grazing
  // buffaloes dressed as Ranjha, his crooked staff in her hand and his brown blanket over her shoulder; two girls of
  // the village watch from under a tree, one calling out to her
  dheedo: (u) => `<defs>${lin(`s${u}`, [[0, '#1a2a48'], [0.45, '#4a5a7a'], [0.75, '#c09a7a'], [1, '#f2d4a0']])}${rad(`g${u}`, '#fff0c8', 0.9)}${lin(`lo${u}`, [[0, '#8a5a3a'], [1, '#4a2a1a']])}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(30, 20, 300)}<circle cx="300" cy="820" r="440" fill="url(#g${u})" opacity=".7"/><circle cx="300" cy="800" r="64" fill="#fff4d8" opacity=".9"/>`)}
${px(0.15, `${ridge(820, 26, '#5a5a70', 141, 150, 0.8)}<rect y="830" width="${W}" height="60" fill="#c8b0a0" opacity=".35"/>${[[120, 0.8], [930, 1]].map(([x, k]) => `<g transform="translate(${x} 880) scale(${k})" fill="#2a2a3a"><path d="M0 0 Q-6 -100 8 -190" stroke="#2a2a3a" stroke-width="18" fill="none"/><ellipse cy="-210" rx="120" ry="60"/><ellipse cx="-60" cy="-170" rx="70" ry="38"/><ellipse cx="70" cy="-170" rx="80" ry="40"/></g>`).join('')}`)}
${px(0.35, `<path d="M0 1240 V900 Q540 880 1080 900 V1240 Z" fill="#2a2228"/>${[[180, 960, 0.9, 1], [430, 940, 0.7, -1], [820, 980, 1.0, -1], [660, 930, 0.6, 1]].map(([x, y, k, d]) => `<g transform="translate(${x} ${y}) scale(${f(k * d)} ${k})" fill="#16121a"><path d="M-70 0 V-40 Q-80 -86 -30 -92 H50 Q80 -98 94 -70 L118 -76 Q126 -56 110 -46 Q96 -40 84 -44 V0 H70 V-30 H-52 V0 Z"/><path d="M92 -78 Q80 -102 58 -96 M110 -80 Q124 -104 144 -96" stroke="#16121a" stroke-width="6" fill="none"/></g>`).join('')}`)}
${px(0.55, `<g transform="translate(960 1060)" fill="#100c12">${[0, 70].map((dx) => `<g transform="translate(${-dx} ${dx / 4})"><path d="M-30 0 Q-28 -70 -20 -110 Q-26 -150 -4 -170 Q18 -176 28 -156 Q38 -120 28 -94 Q38 -40 34 0 Z"/><circle cx="8" cy="-190" r="18"/><path d="M-10 -196 Q10 -224 30 -194 Q44 -130 54 -40 Q20 -120 16 -170 Z"/></g>`).join('')}<path d="M-60 -150 Q-110 -180 -140 -200" stroke="#100c12" stroke-width="9" stroke-linecap="round" fill="none"/></g>`)}
${px(0.7, `<path d="M0 1240 V1150 Q540 1120 1080 1150 V1240 Z" fill="${INK}"/>
<g transform="translate(470 1150)"><path d="M-44 0 Q-40 -90 -30 -150 Q-36 -220 -8 -250 Q22 -260 36 -232 Q52 -186 38 -140 Q52 -60 46 0 Z" fill="${INK}"/><circle cx="10" cy="-276" r="24" fill="${INK}"/><path d="M-12 -284 Q10 -318 38 -282 Q50 -230 40 -200 Z" fill="${INK}"/>
<path d="M-40 -240 Q20 -270 50 -230 Q70 -150 60 -90 Q20 -120 -10 -110 Q-50 -150 -40 -240 Z" fill="url(#lo${u})"/><path d="M-40 -240 Q20 -270 50 -230" stroke="${GOLD}" stroke-width="4" fill="none" opacity=".7"/>
<path d="M-70 10 L-90 -300 Q-92 -330 -70 -336 Q-50 -338 -52 -316" stroke="#6a4a2a" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M-36 -170 L-82 -190" stroke="${INK}" stroke-width="14" stroke-linecap="round"/></g>`)}
${petals(12, '#f0d8a0')}${motes(26, 0, W, 860, 1120, '#fff0c8', 1.6)}`,
  // "Bulleh's sisters and sisters-in-law came to make him see sense": a lamp-lit courtyard at dusk; Bulleh sits apart on a
  // charpai under a neem, his face turned to the far doorway where a gardener's shrine glows; three veiled women stand
  // before him, one pointing, one with her hands spread in appeal, one turned to the others
  sisters: (u) => `<defs>${lin(`s${u}`, [[0, '#141030'], [0.5, '#3e2a50'], [0.82, '#9a5a5e'], [1, '#e0986a']])}${rad(`g${u}`, '#ffd090', 0.9)}${rad(`lampglow${u}`, '#ffcf70')}${lin(`wl${u}`, [[0, '#6a4a3a'], [1, '#2a1a1a']])}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(70, 20, 480)}<circle cx="840" cy="760" r="360" fill="url(#g${u})" opacity=".55"/>`)}
${px(0.15, `<rect x="0" y="620" width="${W}" height="560" fill="url(#wl${u})"/><path d="M0 620 H1080 V600 H0 Z" fill="#2a1a1a"/>
<path d="M760 1180 V780 Q840 700 920 780 V1180 Z" fill="#ffd690"/><circle cx="840" cy="900" r="240" fill="url(#g${u})" opacity=".9"/>
<g fill="#c08a4a" opacity=".9"><path d="M800 900 V860 Q840 820 880 860 V900 Z"/><circle cx="840" cy="830" r="8"/></g>
${[700, 980].map((x) => diya(x, 760, 1, u)).join('')}`)}
${px(0.35, `<g transform="translate(250 1160)"><path d="M0 0 Q-10 -260 20 -520" stroke="#0e0a12" stroke-width="34" fill="none"/><g fill="#0e0a12"><ellipse cx="10" cy="-560" rx="230" ry="110"/><ellipse cx="-150" cy="-480" rx="130" ry="70"/><ellipse cx="170" cy="-490" rx="150" ry="70"/></g></g>
${Array.from({ length: 14 }, () => `<ellipse class="petal" cx="${f(r() * 520)}" cy="${f(380 + r() * 200)}" rx="6" ry="3" fill="#a0b070" opacity=".6" style="--d:${f(8 + r() * 6)}s;--k:${f(r() * 10)}s;--dx:${f(r() * 120 - 60)}px;--dy:${f(600 + r() * 200)}px"/>`).join('')}`)}
${px(0.55, `<path d="M0 1240 V1150 Q540 1130 1080 1150 V1240 Z" fill="${INK}"/>
<g transform="translate(560 1150)" fill="${INK}"><path d="M-110 -70 H110 V-56 H-110 Z"/><path d="M-100 -56 V0 M100 -56 V0" stroke="${INK}" stroke-width="10"/>
<path d="M-40 -70 Q-50 -120 -30 -170 Q-10 -190 14 -180 Q40 -150 34 -110 Q60 -100 70 -70 Z"/><circle cx="2" cy="-200" r="22"/><path d="M-22 -206 Q2 -236 26 -206 Q2 -214 -22 -206 Z"/>
<path d="M30 -150 Q60 -130 80 -150" stroke="${INK}" stroke-width="10" fill="none" stroke-linecap="round"/>${Array.from({ length: 9 }, (_, i) => `<circle cx="${f(70 + Math.sin(i / 8 * 3) * 10)}" cy="${f(-150 + i * 8)}" r="3.5" fill="${GOLD}" opacity=".8"/>`).join('')}</g>
${[[120, 1, 'point'], [230, 0.95, 'appeal'], [340, 1.02, 'turn']].map(([x, k, pose]) => `<g transform="translate(${x} 1152) scale(${k})" fill="${INK}"><path d="M-46 0 Q-40 -90 -30 -150 Q-38 -220 -10 -250 Q20 -262 36 -236 Q52 -190 40 -146 Q54 -70 48 0 Z"/><circle cx="8" cy="-276" r="24"/><path d="M-20 -282 Q8 -322 40 -282 Q62 -200 80 -40 Q30 -170 22 -250 Z"/>${pose === 'point' ? `<path d="M30 -200 L110 -214" stroke="${INK}" stroke-width="12" stroke-linecap="round"/>` : pose === 'appeal' ? `<path d="M26 -190 L78 -170 M-26 -190 L-70 -168" stroke="${INK}" stroke-width="12" stroke-linecap="round"/>` : `<path d="M-24 -196 L-70 -150" stroke="${INK}" stroke-width="12" stroke-linecap="round"/>`}</g>`).join('')}`)}
${motes(26, 600, 1080, 700, 1150, '#ffe0a0', 2)}`,

  // "If you long for gardens in bloom, become the Arain's servant": morning in Shah Inayat's garden; the gardener bends
  // to the earth with his spade among beds of roses and marigolds, a Persian well-wheel turning behind, water running in
  // the channel, a seeker kneeling at the bed's end with his hands open, petals drifting down in the low gold sun
  garden: (u) => `<defs>${lin(`s${u}`, [[0, '#1e2c50'], [0.45, '#5a6a8a'], [0.75, '#d0a07a'], [1, '#f6d6a0']])}${rad(`g${u}`, '#fff0c0', 0.95)}${lin(`wt${u}`, [[0, '#d8e8f0'], [1, '#6a8aa8']])}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(24, 20, 260)}<circle cx="300" cy="760" r="440" fill="url(#g${u})" opacity=".8"/><circle cx="300" cy="740" r="70" fill="#fff4d8"/>`)}
${px(0.12, `${ridge(800, 24, '#5a6070', 171, 150, 0.8)}${[[880, 0.9], [120, 0.7]].map(([x, k]) => `<g transform="translate(${x} 820) scale(${k})" fill="#2e3440"><path d="M0 0 Q-6 -120 8 -220" stroke="#2e3440" stroke-width="20" fill="none"/><ellipse cy="-250" rx="130" ry="70"/><ellipse cx="-70" cy="-200" rx="80" ry="44"/><ellipse cx="80" cy="-205" rx="90" ry="46"/></g>`).join('')}
<g transform="translate(820 860)"><g class="rays" style="transform-origin:0px -90px">${Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2; return `<path d="M0 -90 L${f(Math.cos(a) * 80)} ${f(-90 + Math.sin(a) * 80)}" stroke="#3a3238" stroke-width="7"/>`; }).join('')}<circle cy="-90" r="80" fill="none" stroke="#3a3238" stroke-width="9"/></g><path d="M-100 0 H100 V-20 H-100 Z" fill="#3a3238"/></g>`)}
${px(0.3, `<path d="M0 1240 V880 Q540 860 1080 880 V1240 Z" fill="#2a3a22"/><path d="M820 880 Q700 960 520 1000 Q300 1050 0 1060 V1080 Q320 1070 540 1020 Q720 980 840 890 Z" fill="url(#wt${u})" opacity=".75"/>
${Array.from({ length: 8 }, (_, i) => `<path class="shim" style="--k:${f(i * 0.4)}s" d="M${f(120 + i * 90)} ${f(1060 - i * 10)} h40" stroke="#ffffff" stroke-width="3" opacity=".5"/>`).join('')}
${Array.from({ length: 46 }, () => { const x = r() * W, y = 900 + r() * 220, c = r() > 0.5 ? '#e0405a' : '#f2a020', k = 0.7 + r() * 0.6; return `<g class="sway" style="--d:${f(3 + r() * 3)}s;transform-origin:${f(x)}px ${f(y + 30)}px"><path d="M${f(x)} ${f(y + 30)} V${f(y)}" stroke="#1a2a14" stroke-width="3"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(10 * k)}" fill="${c}"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(4 * k)}" fill="#fff0c0" opacity=".7"/></g>`; }).join('')}`)}
${px(0.6, `<path d="M0 1240 V1150 Q540 1125 1080 1150 V1240 Z" fill="${INK}"/>
<g transform="translate(600 1150)" fill="${INK}"><path d="M-50 0 L-40 -80 Q-80 -120 -60 -170 Q-20 -200 20 -170 Q30 -120 20 -80 L40 0 Z"/><circle cx="-80" cy="-176" r="22"/><path d="M-104 -182 Q-80 -212 -56 -182 Q-80 -190 -104 -182 Z"/><path d="M-50 -150 L-150 -40" stroke="${INK}" stroke-width="12" stroke-linecap="round"/><path d="M-160 -60 L-180 10 L-140 0 Z"/></g>
<g transform="translate(250 1150)" fill="${INK}"><path d="M-50 0 Q-60 -40 -36 -60 Q-20 -110 14 -116 Q44 -100 48 -60 Q66 -40 60 0 Z"/><circle cx="20" cy="-136" r="21"/><path d="M40 -90 Q80 -80 96 -96 M40 -76 Q80 -60 96 -72" stroke="${INK}" stroke-width="9" fill="none" stroke-linecap="round"/></g>`)}
${petals(24, '#e0405a')}${petals(14, '#f2a020')}${motes(24, 0, W, 860, 1120, '#fff0c8', 1.6)}`,
  // Bahu, "Alif Allah, a jasmine sapling, my murshid planted in my heart; he watered it with 'no god but God' into every
  // vein": a shrine courtyard before dawn; the robed murshid kneels and pours water from a lota on a young champa sapling
  // set in a heart-shaped bed of earth; under the ground its roots run out as glowing golden veins
  champa: (u) => `<defs>${lin(`s${u}`, [[0, '#0a0c22'], [0.5, '#22264a'], [0.82, '#5a4a62'], [1, '#a07a6a']])}${rad(`g${u}`, '#ffe6a8', 0.9)}${rad(`lampglow${u}`, '#ffcf70')}${lin(`wt${u}`, [[0, '#e8f4ff'], [1, '#8ab0d0']])}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(120, 20, 640)}<path d="M820 210 a70 70 0 1 0 40 128 a56 56 0 1 1 -40 -128 Z" fill="#f4ecd4" opacity=".9"/>`)}
${px(0.12, `<path d="M120 1000 V560 Q120 380 300 330 Q480 380 480 560 V1000 Z" fill="#241c30"/><path d="M600 1000 V560 Q600 380 780 330 Q960 380 960 560 V1000 Z" fill="#241c30"/>
<path d="M170 1000 V580 Q170 420 300 380 Q430 420 430 580 V1000 Z" fill="#120e1a"/><path d="M650 1000 V580 Q650 420 780 380 Q910 420 910 580 V1000 Z" fill="#120e1a"/>
<path d="M440 330 Q540 220 640 330 Z" fill="#2c2238"/><rect x="535" y="200" width="10" height="40" fill="#2c2238"/>${diya(300, 990, 1.2, u)}${diya(780, 990, 1.2, u)}`)}
${px(0.35, `<path d="M0 1240 V1000 Q540 970 1080 1000 V1240 Z" fill="#1e1610"/>
${Array.from({ length: 9 }, (_, i) => { const a = -0.3 + i * 0.075, len = 260 + r() * 200; const x2 = 560 + Math.sin(a * 6) * len, y2 = 1060 + Math.abs(Math.cos(a * 6)) * len * 0.35; return `<path class="fl" style="--d:${f(2 + r() * 2)}s;--k:${f(r() * 2)}s" d="M560 1030 Q${f((560 + x2) / 2 + (r() * 80 - 40))} ${f(1060 + r() * 50)} ${f(x2)} ${f(y2)}" stroke="${GOLD}" stroke-width="${f(2 + r() * 3)}" fill="none" opacity=".75"/>`; }).join('')}
<circle class="fl" cx="560" cy="960" r="200" fill="url(#g${u})" opacity=".55" style="--d:3.4s"/>
<path d="M560 1050 C470 990 430 940 470 905 C500 880 540 900 560 930 C580 900 620 880 650 905 C690 940 650 990 560 1050 Z" fill="#3a2414" stroke="${DEEP}" stroke-width="4"/>
<g class="sway" style="--d:5s;transform-origin:560px 960px"><path d="M560 960 Q556 900 566 840 Q572 800 562 770" stroke="#3a5a2a" stroke-width="7" fill="none"/>
${[[566, 860, -1], [562, 820, 1], [564, 790, -1], [560, 900, 1]].map(([x, y, d]) => `<path d="M${x} ${y} q${d * 36} -14 ${d * 52} -40 q${d * -30} 6 ${d * -52} 40 Z" fill="#5a8a3a"/>`).join('')}<circle cx="562" cy="764" r="9" fill="#fff6dc"/><circle cx="562" cy="764" r="4" fill="${GOLD}"/></g>`)}
${px(0.55, `<path d="M0 1240 V1140 Q540 1120 1080 1140 V1240 Z" fill="${INK}"/>
<g transform="translate(860 1150) scale(1.4)" fill="${INK}"><path d="M-70 0 Q-80 -60 -50 -96 Q-40 -170 0 -186 Q40 -176 50 -130 Q66 -80 80 0 Z"/><circle cx="-14" cy="-206" r="26"/><path d="M-44 -214 Q-14 -260 18 -214 Q-14 -226 -44 -214 Z"/><path d="M-30 -196 Q-14 -160 4 -196" fill="${INK}"/>
<path d="M-30 -150 Q-90 -150 -120 -176" stroke="${INK}" stroke-width="14" stroke-linecap="round" fill="none"/><path d="M-150 -196 Q-130 -214 -104 -200 Q-96 -176 -120 -162 Q-150 -164 -156 -184 Z"/><path d="M-152 -190 L-176 -200" stroke="${INK}" stroke-width="6"/></g>`)}
<path d="M612 872 Q596 910 580 940" stroke="url(#wt${u})" stroke-width="5" fill="none" opacity=".8"/>${Array.from({ length: 14 }, (_, i) => `<circle class="mote" cx="${f(610 - r() * 8)}" cy="874" r="${f(2 + r() * 2)}" fill="#dceeff" style="--d:${f(1.2 + r() * 0.6)}s;--k:${f(i * 0.1)}s;--dx:${f(-24 - r() * 10)}px;--dy:${f(60 + r() * 20)}px" opacity=".85"/>`).join('')}
${motes(30, 300, 820, 760, 1100, '#ffe6a8', 2.2)}`,

  // "Inside, the sapling filled me with musk when it came into flower; long live the perfect murshid, Bahu, who planted
  // it": the champa grown into a tree in full flower, cream-white blossoms with gold hearts glowing in the dark, scent
  // rising as motes, petals drifting down on a seeker who sits beneath it with eyes closed
  bloom: (u) => `<defs>${lin(`s${u}`, [[0, '#0c0e26'], [0.5, '#2a2a52'], [0.8, '#6a5070'], [1, '#c08a70']])}${rad(`g${u}`, '#fff4d0', 0.95)}${rad(`fl${u}`, '#ffffff', 0.9)}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(110, 20, 700)}<circle cx="540" cy="560" r="560" fill="url(#g${u})" opacity=".55"/>`)}
${px(0.15, `${ridge(960, 40, '#2a2238', 301, 150, 0.9)}`)}
${px(0.35, `<path d="M0 1240 V1040 Q540 1010 1080 1040 V1240 Z" fill="#140e14"/>
<g stroke="#1a1014" fill="none" stroke-linecap="round"><path d="M540 1060 Q520 900 548 760 Q570 640 540 520" stroke-width="44"/><path d="M546 780 Q660 700 780 680 Q860 660 900 600" stroke-width="22"/><path d="M540 700 Q420 640 320 640 Q240 630 190 580" stroke-width="20"/><path d="M542 560 Q600 470 640 380" stroke-width="16"/><path d="M540 600 Q470 500 420 420" stroke-width="15"/></g>
<g fill="#1e2a1c">${Array.from({ length: 22 }, () => { const a = r() * Math.PI * 2, d = 120 + r() * 300; return `<ellipse cx="${f(540 + Math.cos(a) * d * 1.2)}" cy="${f(560 + Math.sin(a) * d * 0.55)}" rx="${f(60 + r() * 60)}" ry="${f(34 + r() * 30)}" opacity=".95"/>`; }).join('')}</g>
${Array.from({ length: 70 }, () => { const a = r() * Math.PI * 2, d = 40 + r() * 400, x = 540 + Math.cos(a) * d * 1.15, y = 560 + Math.sin(a) * d * 0.55, k = 0.7 + r() * 0.6; return `<g class="tw" style="--d:${f(2 + r() * 3)}s;--k:${f(r() * 3)}s"><circle cx="${f(x)}" cy="${f(y)}" r="${f(22 * k)}" fill="url(#fl${u})" opacity=".35"/>${[0, 1, 2, 3, 4].map((j) => { const b = j / 5 * Math.PI * 2 + a; return `<ellipse cx="${f(x + Math.cos(b) * 8 * k)}" cy="${f(y + Math.sin(b) * 8 * k)}" rx="${f(8 * k)}" ry="${f(4.5 * k)}" transform="rotate(${f(b * 57.3)} ${f(x + Math.cos(b) * 8 * k)} ${f(y + Math.sin(b) * 8 * k)})" fill="#fff8e6"/>`; }).join('')}<circle cx="${f(x)}" cy="${f(y)}" r="${f(3.5 * k)}" fill="${GOLD}"/></g>`; }).join('')}`)}
${px(0.6, `<path d="M0 1240 V1150 Q540 1130 1080 1150 V1240 Z" fill="${INK}"/>
<g transform="translate(400 1150)" fill="${INK}"><path d="M-80 0 Q-90 -40 -56 -60 Q-50 -130 -10 -150 Q30 -144 40 -100 Q52 -56 80 -50 Q100 -30 90 0 Z"/><circle cx="-8" cy="-172" r="24"/><path d="M-36 -178 Q-8 -214 22 -178 Q-8 -190 -36 -178 Z"/></g>`)}
${petals(30, '#fff6e0')}${motes(40, 200, 880, 400, 1100, '#fff0c8', 2.4)}`,

  // "What sign is there of Baghdad? Tall, long strips of cloth": Baghdad at night under a crescent, the green-domed
  // shrine of the saint among domes and minarets, long torn pennants streaming from the minarets; a faqir in rags
  // with a begging bowl walks toward it on the road
  baghdad: (u) => `<defs>${lin(`s${u}`, [[0, '#070a1c'], [0.5, '#1a2044'], [0.8, '#4a3a5a'], [1, '#9a6a62']])}${rad(`g${u}`, '#ffe2a0', 0.9)}${rad(`lampglow${u}`, '#ffcf70')}${lin(`dm${u}`, [[0, '#4a9a6a'], [1, '#1e4a34']])}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/>${stars(130, 20, 620)}<path d="M790 170 a64 64 0 1 0 36 118 a52 52 0 1 1 -36 -118 Z" fill="#f4ecd4" opacity=".92"/><circle cx="540" cy="820" r="520" fill="url(#g${u})" opacity=".45"/>`)}
${px(0.12, `<g fill="#241c30">${[[60, 820, 60], [200, 790, 70], [880, 800, 64], [990, 830, 50]].map(([x, y, rr]) => `<path d="M${x - rr} 960 V${y} Q${x - rr} ${y - rr * 1.3} ${x} ${y - rr * 1.6} Q${x + rr} ${y - rr * 1.3} ${x + rr} ${y} V960 Z"/>`).join('')}<rect x="0" y="900" width="${W}" height="80"/></g>`)}
${px(0.25, `<g fill="#140f1c"><rect x="250" y="440" width="34" height="520"/><path d="M240 450 h54 l-8 -24 h-38 Z"/><path d="M256 426 Q267 360 278 426 Z"/><rect x="796" y="420" width="34" height="540"/><path d="M786 430 h54 l-8 -24 h-38 Z"/><path d="M802 406 Q813 340 824 406 Z"/>
<path d="M330 960 V700 H750 V960 Z"/><path d="M380 700 Q380 560 540 500 Q700 560 700 700 Z" fill="url(#dm${u})"/><rect x="536" y="440" width="8" height="64"/><path d="M528 444 a14 14 0 1 0 10 -22 a11 11 0 1 1 -10 22 Z" fill="${GOLD}"/>
${[410, 480, 550, 620].map((x) => `<path d="M${x} 960 V840 Q${x} 800 ${x + 25} 790 Q${x + 50} 800 ${x + 50} 840 V960 Z" fill="#2a1e18"/><path class="fl" style="--d:${f(1.4 + r())}s;--k:${f(r())}s" d="M${x + 8} 950 V846 Q${x + 8} 812 ${x + 25} 804 Q${x + 42} 812 ${x + 42} 846 V950 Z" fill="#ffcf70" opacity=".55"/>`).join('')}</g>
${[[267, 470, -1], [813, 450, 1]].map(([x, y, d]) => Array.from({ length: 4 }, (_, i) => `<g class="sway" style="--d:${f(3 + r() * 2)}s;--k:${f(r() * 3)}s;transform-origin:${x}px ${y + i * 8}px"><path d="M${x} ${y + i * 8} q${d * (40 + i * 22)} ${60 + i * 20} ${d * (60 + i * 34)} ${240 + i * 60} l${d * -10} 2 q${d * -14} ${-150 - i * 40} ${d * -50} ${-242 - i * 60} Z" fill="${['#e8d8b8', '#c8a46a', '#e0c890', '#b08a60', '#f2e6cc'][i]}" opacity=".8"/></g>`).join('')).join('')}`)}
${px(0.45, `<path d="M0 1240 V1020 Q540 990 1080 1020 V1240 Z" fill="#1a1210"/><path d="M470 1240 L520 1000 L560 1000 L640 1240 Z" fill="#2a1e16"/>`)}
${px(0.6, `<path d="M0 1240 V1160 Q540 1140 1080 1160 V1240 Z" fill="${INK}"/>
<g transform="translate(250 1160) scale(1.3)" fill="${INK}"><path d="M-30 0 L-22 -80 Q-34 -130 -20 -160 Q0 -172 20 -160 Q30 -130 22 -80 L30 0 Z"/>${Array.from({ length: 7 }, (_, i) => `<path d="M${-26 + i * 8} ${-20 - (i % 3) * 14} l${(i % 2 ? 6 : -6)} 22 l4 -2 Z"/>`).join('')}<circle cy="-184" r="19"/><path d="M-22 -188 Q0 -214 22 -188 Q0 -196 -22 -188 Z"/><path d="M16 -130 L52 -112" stroke="${INK}" stroke-width="9" stroke-linecap="round"/><path d="M40 -114 Q56 -96 72 -114 Z"/><path d="M-26 -150 L-60 0" stroke="${INK}" stroke-width="6"/></g>`)}
${motes(36, 300, 800, 700, 1100, '#ffe2a0', 2.2)}`,

  // "My body and soul are torn to pieces, like the scraps a tailor cuts": a lamp-lit tailor's room, bolts of cloth on
  // a shelf, open shears on the floor, and torn strips of every colour falling around a seeker who sits with bowed head
  rags: (u) => `<defs>${lin(`s${u}`, [[0, '#120c0a'], [0.6, '#2a1a14'], [1, '#3e2618']])}${rad(`g${u}`, '#f6c870', 0.9)}${rad(`lampglow${u}`, '#ffcf70')}</defs>
${px(0, `<rect width="${W}" height="${H}" fill="url(#s${u})"/><circle cx="760" cy="520" r="520" fill="url(#g${u})" opacity=".6"/>`)}
${px(0.15, `<path d="M120 300 H560 V320 H120 Z M120 520 H560 V540 H120 Z" fill="#1a100c"/>${[['#8a2a2a', 150], ['#c08a3a', 230], ['#2a4a6a', 310], ['#5a6a3a', 390], ['#7a3a5a', 470]].map(([c, x]) => `<rect x="${x}" y="200" width="70" height="100" rx="12" fill="${c}" opacity=".8"/><rect x="${x + 10}" y="430" width="60" height="90" rx="12" fill="${c}" opacity=".6"/>`).join('')}
<path d="M640 120 V260" stroke="#1a100c" stroke-width="4"/>${diya(760, 600, 1.6, u)}<path d="M640 260 Q700 300 760 560" stroke="#1a100c" stroke-width="3" fill="none" opacity=".0"/>`)}
${px(0.4, `<path d="M0 1240 V1020 Q540 1000 1080 1020 V1240 Z" fill="#1e140e"/>
<g transform="translate(760 1040) rotate(-14)" fill="none" stroke="#c8b08a" stroke-width="7"><path d="M0 0 L140 -30 M0 0 L136 34"/><circle cx="-26" cy="-14" r="18"/><circle cx="-26" cy="22" r="18"/></g>`)}
${px(0.6, `<path d="M0 1240 V1150 Q540 1130 1080 1150 V1240 Z" fill="${INK}"/>
<g transform="translate(430 1150) scale(1.4)" fill="${INK}"><path d="M-80 0 Q-90 -40 -56 -60 Q-46 -120 -6 -136 Q34 -132 44 -96 Q56 -56 84 -50 Q100 -30 92 0 Z"/><circle cx="20" cy="-130" r="23"/><path d="M-4 -138 Q20 -168 46 -138 Q20 -148 -4 -138 Z"/></g>`)}
${Array.from({ length: 34 }, () => `<rect class="petal" x="${f(r() * W)}" y="${f(-80 - r() * 400)}" width="${f(8 + r() * 10)}" height="${f(36 + r() * 60)}" rx="3" fill="${['#c03a3a', '#e0a040', '#3a6a9a', '#7a9a4a', '#a04a7a', '#e8dcc0'][Math.floor(r() * 6)]}" opacity="${f(0.6 + r() * 0.4)}" style="--d:${f(8 + r() * 6)}s;--k:${f(r() * 12)}s;--dx:${f(r() * 160 - 80)}px;--dy:${f(1300 + r() * 300)}px"/>`).join('')}${motes(24, 500, 1000, 400, 900, '#ffe0a0', 2)}`,

};

export const SCENE_NAMES = Object.keys(SCENES);
export const scene = (name, u) => {
  if (!SCENES[name]) throw new Error(`unknown scene "${name}" (have: ${SCENE_NAMES.join(', ')})`);
  s = 7 + u * 101;
  return SCENES[name](u);
};
export const SIZE = { W, H };
