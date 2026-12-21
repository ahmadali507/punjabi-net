/**
 * The "decoded" illustration kit (owner's model reel, 2026-12-21): flat textured scenes in warm purple and amber,
 * faceless figures seen from behind in coloured clothes, glowing lattice arches, light rays, lanterns, mosque
 * silhouettes, falling petals. 1080×1920. Same animation classes as storyscenes.mjs (.tw .bob .sway .shim .drift .flick),
 * plus .ray (light ray breathing) and .petal (falling).
 */
const W = 1080, H = 1920;
let seed = 7;
const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const lg = (id, stops, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</linearGradient>`;
const rg = (id, c, a = 0.9) => `<radialGradient id="${id}"><stop offset="0" stop-color="${c}" stop-opacity="${a}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;

const DUSK = [[0, '#1c0f24'], [0.5, '#3a1f3c'], [0.8, '#6a3a48'], [1, '#8a5548']];
const NIGHT = [[0, '#0d0816'], [0.6, '#1f1430'], [1, '#2e1d36']];

/** A skyline of domes and minarets (Kasur / a shrine) along y. */
const skyline = (y, c) => {
  let s = '';
  const dome = (x, w, h) => `<path d="M${x - w / 2} ${y} Q${x - w / 2} ${y - h} ${x} ${y - h * 1.18} Q${x + w / 2} ${y - h} ${x + w / 2} ${y} Z"/><rect x="${x - 3}" y="${y - h * 1.18 - 26}" width="6" height="26"/>`;
  const minaret = (x, h) => `<rect x="${x - 11}" y="${y - h}" width="22" height="${h}"/><path d="M${x - 16} ${y - h} h32 l-6 -14 h-20 Z"/><path d="M${x - 9} ${y - h - 14} q9 -26 18 0 Z"/>`;
  s += dome(540, 300, 170) + dome(330, 170, 110) + dome(750, 170, 110) + minaret(150, 330) + minaret(930, 330) + minaret(420, 240) + minaret(660, 240);
  s += `<rect x="120" y="${y - 70}" width="840" height="70"/>`;
  return `<g fill="${c}">${s}</g><rect x="0" y="${y}" width="${W}" height="${H - y}" fill="${c}"/>`;
};
/** Little lit windows / lanterns scattered over a band (bokeh). */
const lights = (n, y0, y1, c = '#f2b24a') => Array.from({ length: n }, () => { const s = 8 + r() * 10; return `<rect class="tw" style="--d:${(2 + r() * 3).toFixed(1)}s;--k:${(r() * 3).toFixed(1)}s" x="${(r() * W).toFixed(0)}" y="${(y0 + r() * (y1 - y0)).toFixed(0)}" width="${s.toFixed(0)}" height="${(s * 1.2).toFixed(0)}" rx="2" fill="${c}" opacity=".8"/>`; }).join('');
const lampRow = (y, n = 30) => Array.from({ length: n }, (_, i) => `<circle class="tw" style="--d:${(1.5 + (i % 5) * 0.4).toFixed(1)}s;--k:${(i * 0.3).toFixed(1)}s" cx="${18 + i * (W / n)}" cy="${y}" r="7" fill="#ffd07a"/><circle cx="${18 + i * (W / n)}" cy="${y}" r="22" fill="#ffb54a" opacity=".18"/>`).join('');
/** A tall arched lattice window glowing from behind (jali). */
const jali = (cx, top, w, h, u, glow = '#f6d9a0') => {
  const x0 = cx - w / 2, path = `M${x0} ${top + h} V${top + w * 0.5} Q${x0} ${top} ${cx} ${top - w * 0.12} Q${x0 + w} ${top} ${x0 + w} ${top + w * 0.5} V${top + h} Z`;
  let grid = '';
  for (let k = -h; k < w + h; k += 34) grid += `M${x0 + k} ${top - w * 0.12} l${h * 0.6} ${h * 1.1} M${x0 + k} ${top - w * 0.12} l${-h * 0.6} ${h * 1.1} `;
  return `<defs>${lg(`jg${u}`, [[0, '#fff1cf'], [0.6, glow], [1, '#d89a52']])}<clipPath id="jc${u}"><path d="${path}"/></clipPath></defs>
<path d="${path}" fill="url(#jg${u})"/><g clip-path="url(#jc${u})"><path d="${grid}" stroke="#7a4a2a" stroke-width="2.4" opacity=".55" fill="none"/></g>
<path d="${path}" fill="none" stroke="#2a1520" stroke-width="26"/>`;
};
/** Light rays fanning down from (x,y). */
const rays = (x, y, n, len, c = '#ffe3a8', o = 0.10) => Array.from({ length: n }, (_, i) => { const a = (-0.5 + i / (n - 1)) * 1.0, w = 0.05 + r() * 0.05; return `<path class="ray" style="--k:${(r() * 4).toFixed(1)}s" d="M${x} ${y} L${(x + Math.sin(a - w) * len).toFixed(0)} ${(y + Math.cos(a - w) * len).toFixed(0)} L${(x + Math.sin(a + w) * len).toFixed(0)} ${(y + Math.cos(a + w) * len).toFixed(0)} Z" fill="${c}" opacity="${o}"/>`; }).join('');
const petals = (n) => Array.from({ length: n }, () => { const x = r() * W, y = -100 - r() * 1800; return `<ellipse class="petal" style="--k:${(r() * 9).toFixed(1)}s;--d:${(7 + r() * 5).toFixed(1)}s" cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" rx="${(5 + r() * 4).toFixed(1)}" ry="${(3 + r() * 2).toFixed(1)}" fill="${r() < 0.7 ? '#b3263a' : '#e8a0a8'}" opacity=".85"/>`; }).join('');
const floor = (y, c1, c2, u) => `<defs>${lg(`fl${u}`, [[0, c1], [1, c2]])}</defs><rect x="0" y="${y}" width="${W}" height="${H - y}" fill="url(#fl${u})"/>`;
const shadow = (x, y, w) => `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${w * 0.16}" fill="#000" opacity=".35"/>`;

/**
 * A person seen from behind, faceless. Feet at 0,0, about 470 tall.
 * o: { kurta, trouser, vest, chadar, cap: 'topi'|'turban'|'none', capC, hair, skin, arms: 'down'|'up'|'dance'|'pray'|'reach'|'bow',
 *      female, dupatta, skirt (flared ghagra for the dancing Bulleh), sit }
 */
export function person(o = {}) {
  const k = { kurta: '#efe6d4', trouser: '#e6dcc6', hair: '#17110d', skin: '#9a6a48', cap: 'none', capC: '#f2ece0', arms: 'down', ...o };
  const shade = 'rgba(0,0,0,.18)';
  const arm = (side) => {
    const sx = side * 46, y = -330;
    const P = {
      down: `M${sx} ${y} Q${side * 64} -250 ${side * 58} -170`,
      up: `M${sx} ${y} Q${side * 80} -400 ${side * 70} -470`,
      dance: side < 0 ? `M${sx} ${y} Q${side * 110} -380 ${side * 120} -450` : `M${sx} ${y} Q${side * 110} -300 ${side * 150} -330`,
      pray: `M${sx} ${y} Q${side * 90} -330 ${side * 62} -400`,
      reach: side > 0 ? `M${sx} ${y} Q${side * 100} -320 ${side * 150} -300` : `M${sx} ${y} Q${side * 64} -250 ${side * 58} -170`,
      bow: `M${sx} ${y} Q${side * 50} -250 ${side * 30} -190`,
    }[k.arms];
    const end = P.split(' ').slice(-2).map(Number);
    return `<path d="${P}" stroke="${k.kurta}" stroke-width="30" fill="none" stroke-linecap="round"/><path d="${P}" stroke="${shade}" stroke-width="10" fill="none" stroke-linecap="round" transform="translate(${side * 6} 0)"/><circle cx="${end[0]}" cy="${end[1]}" r="13" fill="${k.skin}"/>`;
  };
  const legs = k.sit ? '' : k.skirt
    ? `<path d="M-40 -230 Q-120 -80 -150 -8 Q0 20 150 -8 Q120 -80 40 -230 Z" fill="${k.skirt}"/><path d="M-150 -8 Q0 20 150 -8" stroke="#e0a72e" stroke-width="6" fill="none"/>${[-26, 26].map((x) => `<rect x="${x - 10}" y="-14" width="20" height="14" fill="${k.skin}"/><circle cx="${x}" cy="-14" r="5" fill="#e0a72e"/><circle cx="${x + 8}" cy="-12" r="4" fill="#e0a72e"/>`).join('')}`
    : `<path d="M-42 -170 L-36 -8 L-10 -8 L-4 -170 Z M42 -170 L36 -8 L10 -8 L4 -170 Z" fill="${k.trouser}"/><path d="M-40 -170 L-36 -8 L-26 -8 L-30 -170 Z" fill="${shade}"/><path d="M-40 -6 h30 v8 h-34 Z M10 -6 h30 l4 8 h-34 Z" fill="#2a1a12"/>`;
  const kurtaBottom = k.sit ? -150 : k.female ? -110 : -150;
  const body = `<path d="M-48 -340 Q-56 -250 -62 ${kurtaBottom} L62 ${kurtaBottom} Q56 -250 48 -340 Q0 -352 -48 -340 Z" fill="${k.kurta}"/><path d="M-48 -340 Q-56 -250 -62 ${kurtaBottom} L-30 ${kurtaBottom} Q-34 -260 -26 -344 Z" fill="${shade}"/>`;
  const sit = k.sit ? `<ellipse cx="0" cy="-34" rx="104" ry="38" fill="${k.trouser}"/><ellipse cx="0" cy="-30" rx="104" ry="30" fill="${shade}" opacity=".5"/><ellipse cx="-70" cy="-16" rx="24" ry="12" fill="${k.skin}"/><ellipse cx="70" cy="-16" rx="24" ry="12" fill="${k.skin}"/>` : '';
  const vest = k.vest ? `<path d="M-46 -338 Q-52 -280 -54 -200 L54 -200 Q52 -280 46 -338 Q0 -348 -46 -338 Z" fill="${k.vest}"/>` : '';
  const chadar = k.chadar ? `<path class="sway" style="--d:5s;--a:1.5deg" d="M-50 -342 Q0 -360 50 -342 Q66 -280 70 -180 Q20 -150 -20 -170 Q-60 -250 -50 -342 Z" fill="${k.chadar}"/><path d="M-50 -342 Q0 -360 50 -342" stroke="rgba(255,255,255,.25)" stroke-width="4" fill="none"/>` : '';
  const head = `<rect x="-12" y="-366" width="24" height="26" fill="${k.skin}"/><ellipse cx="0" cy="-392" rx="34" ry="38" fill="${k.hair}"/><ellipse cx="-33" cy="-386" rx="5" ry="10" fill="${k.skin}"/><ellipse cx="33" cy="-386" rx="5" ry="10" fill="${k.skin}"/>`;
  const cap = k.cap === 'topi' ? `<path d="M-32 -404 Q0 -440 32 -404 Q0 -414 -32 -404 Z" fill="${k.capC}"/><path d="M-30 -408 Q0 -420 30 -408" stroke="rgba(0,0,0,.15)" stroke-width="3" fill="none"/>`
    : k.cap === 'turban' ? `<path d="M-38 -392 Q-44 -440 0 -446 Q44 -440 38 -392 Q0 -408 -38 -392 Z" fill="${k.capC}"/><path d="M-34 -414 Q0 -430 34 -414 M-36 -402 Q0 -418 36 -402" stroke="rgba(0,0,0,.14)" stroke-width="3" fill="none"/>` : '';
  const dup = k.dupatta ? `<path class="sway" style="--d:5s;--a:1.5deg" d="M-38 -420 Q0 -448 38 -420 Q58 -340 64 -220 Q0 -196 -64 -220 Q-58 -340 -38 -420 Z" fill="${k.dupatta}"/><path d="M-64 -220 Q0 -196 64 -220" stroke="#e0a72e" stroke-width="5" fill="none"/>` : '';
  const upper = `${arm(-1)}${arm(1)}${body}${vest}${head}${cap}${chadar}${dup}`;
  return `<g>${legs}${sit}${k.sit ? `<g transform="translate(0 110)">${upper}</g>` : upper}</g>`;
}
const BULLEH = { kurta: '#ece4d2', trouser: '#e2d7c0', vest: '#3a2a22', cap: 'none' };
const INAYAT = { kurta: '#2f5a3e', trouser: '#e6dcc6', cap: 'turban', capC: '#f1ebdc', chadar: '#e8dcc0' };
const crowd = (y, n, c = '#120a12', up = true) => Array.from({ length: n }, (_, i) => { const x = 60 + i * (960 / (n - 1)) + (r() - 0.5) * 30, s = 0.7 + r() * 0.35, armsUp = up && r() < 0.6; return `<g transform="translate(${x.toFixed(0)} ${y + (i % 2) * 40}) scale(${s.toFixed(2)})">${person({ kurta: c, trouser: c, hair: c, skin: c, arms: armsUp ? 'up' : 'down' })}</g>`; }).join('');

const SCENES = {
  // Kasur at dusk: a Sayyid dancing in the lane, onlookers turned away.
  gali: (u) => `<defs>${lg(`k${u}`, DUSK)}</defs><rect width="${W}" height="${H}" fill="url(#k${u})"/>${lights(26, 300, 900, '#f4c46a')}
${skyline(1060, '#1a0e1c')}${lampRow(1080)}${floor(1100, '#2a1622', '#120a10', u)}
<path d="M0 500 L260 560 L260 1200 L0 1300 Z" fill="#160b14"/><path d="M1080 500 L820 560 L820 1200 L1080 1300 Z" fill="#160b14"/>
${[[90, 700], [170, 760], [920, 720], [990, 820]].map(([x, y]) => `<rect class="tw" style="--d:3s" x="${x}" y="${y}" width="40" height="60" rx="20" fill="#e8a54a" opacity=".7"/>`).join('')}
${shadow(540, 1560, 150)}<g transform="translate(540 1560) scale(1.5)">${person({ ...BULLEH, arms: 'dance' })}</g>
<g transform="translate(170 1700) scale(1.3)">${person({ kurta: '#2a1a24', trouser: '#2a1a24', hair: '#0e0a0c', skin: '#5a3a2a' })}</g>
<g transform="translate(910 1690) scale(1.25)">${person({ kurta: '#3a2430', trouser: '#3a2430', hair: '#0e0a0c', skin: '#5a3a2a', cap: 'topi', capC: '#cfc6b6' })}</g>
${petals(24)}`,

  // Bulleh Shah before a glowing jali, rays falling on him.
  bulleh: (u) => `<defs>${lg(`k${u}`, [[0, '#1a0d18'], [1, '#2e1724']])}</defs><rect width="${W}" height="${H}" fill="url(#k${u})"/>
${jali(540, 300, 600, 1000, u)}${rays(540, 260, 9, 1500)}${floor(1300, '#3a2026', '#140a0e', u)}${lampRow(1310, 24)}
${shadow(540, 1640, 140)}<g transform="translate(540 1640) scale(1.6)">${person({ ...BULLEH, arms: 'down' })}</g>${petals(20)}`,

  // The urs crowd, arms raised before the glowing arch (the song comes up).
  urs: (u) => `<defs>${lg(`k${u}`, [[0, '#1a0d18'], [1, '#2a1420']])}</defs><rect width="${W}" height="${H}" fill="url(#k${u})"/>
${jali(540, 260, 760, 1100, u)}${rays(540, 220, 11, 1600, '#ffe3a8', 0.08)}${lampRow(1330, 26)}
${crowd(1560, 7, '#140a12')}${crowd(1760, 6, '#0c060a')}${petals(40)}`,

  // Shah Inayat, the Arain gardener, among his plants; Bulleh standing by with folded hands.
  garden: (u) => `<defs>${lg(`k${u}`, [[0, '#f3d8a0'], [0.55, '#d99a5a'], [1, '#7a4a32']])}${rg(`s${u}`, '#fff4d8')}</defs><rect width="${W}" height="${H}" fill="url(#k${u})"/>
<circle cx="760" cy="520" r="360" fill="url(#s${u})"/>${rays(760, 300, 9, 1600, '#fff4d8', 0.12)}
${Array.from({ length: 6 }, (_, i) => { const x = 60 + i * 190; return `<path class="sway" style="--d:${4 + i % 3}s;--a:1.5deg" d="M${x} 1180 q-10 -260 20 -420 q40 120 30 420 Z" fill="#3a4a26"/><circle cx="${x + 10}" cy="${760 - (i % 2) * 60}" r="${110 + (i % 3) * 20}" fill="#4a5e2e"/><circle cx="${x - 40}" cy="${820 - (i % 2) * 60}" r="80" fill="#3c5026"/>`; }).join('')}
${floor(1180, '#6a4a2a', '#2a1a12', u)}${Array.from({ length: 5 }, (_, i) => `<path d="M0 ${1250 + i * 90} Q540 ${1220 + i * 90} 1080 ${1250 + i * 90}" stroke="#4a6a2a" stroke-width="18" stroke-dasharray="30 22" fill="none"/>`).join('')}
${shadow(620, 1600, 150)}<g transform="translate(640 1600) scale(1.5)">${person({ ...INAYAT, sit: true, arms: 'reach' })}</g>
<g transform="translate(850 1530) scale(.55)"><path d="M-50 0 Q-60 -80 0 -90 Q60 -80 50 0 Z" fill="#9a5a2e"/><path d="M40 -60 L110 -110" stroke="#9a5a2e" stroke-width="14"/></g>
${shadow(280, 1700, 120)}<g transform="translate(280 1700) scale(1.35)">${person({ ...BULLEH, arms: 'bow' })}</g>${petals(10)}`,

  // The door shut: a carved wooden door, light only at its edges; Bulleh seated outside in the rain.
  door: (u) => `<defs>${lg(`k${u}`, NIGHT)}</defs><rect width="${W}" height="${H}" fill="url(#k${u})"/>
<rect x="160" y="300" width="760" height="1140" fill="#24141a"/><path d="M260 1440 V600 Q260 420 540 380 Q820 420 820 600 V1440 Z" fill="#ffcf86"/>
<path d="M276 1440 V604 Q276 436 540 398 Q804 436 804 604 V1440 Z" fill="#5a3220"/><path d="M540 398 V1440" stroke="#2a160e" stroke-width="10"/>
${[0, 1].map((s) => [700, 950, 1200].map((y) => `<rect x="${s ? 580 : 320}" y="${y}" width="180" height="200" rx="10" fill="none" stroke="#3a1e12" stroke-width="10"/><circle cx="${s ? 670 : 410}" cy="${y + 100}" r="14" fill="#c08a3a"/>`).join('')).join('')}
<circle cx="510" cy="1000" r="12" fill="#e0a72e"/><circle cx="570" cy="1000" r="12" fill="#e0a72e"/>
${floor(1440, '#1e1218', '#0a0608', u)}${shadow(540, 1700, 140)}<g transform="translate(540 1700) scale(1.45)">${person({ ...BULLEH, sit: true, arms: 'bow' })}</g>
${Array.from({ length: 60 }, () => `<path class="rain" style="--k:${(r()).toFixed(2)}s" d="M${(r() * 1200).toFixed(0)} ${(r() * 1920 - 200).toFixed(0)} l-14 60" stroke="#b9a8c8" stroke-width="2" opacity=".35"/>`).join('')}`,

  // The lesson: a lamp-lit courtyard, a dancer in a red dupatta, Bulleh beside her learning the steps.
  lesson: (u) => `<defs>${lg(`k${u}`, [[0, '#1c0c16'], [1, '#3a1a20']])}${rg(`l${u}`, '#ffb54a', 0.7)}</defs><rect width="${W}" height="${H}" fill="url(#k${u})"/>
${[200, 540, 880].map((x) => jali(x, 520, 240, 520, `${u}${x}`, '#f0c27a')).join('')}${lampRow(1060, 20)}
${floor(1080, '#4a2a26', '#1a0c0c', u)}<circle class="flick" cx="540" cy="1250" r="420" fill="url(#l${u})"/>
<path d="M520 1280 q20 14 40 0 l-6 12 h-28 Z" fill="#7a3a1a"/><path class="flick" d="M540 1276 q-10 -18 0 -36 q10 18 0 36 Z" fill="#ffd27a"/>
${shadow(360, 1640, 130)}<g transform="translate(360 1640) scale(1.45)">${person({ kurta: '#7a1f2a', trouser: '#5a1620', skin: '#9a6a48', female: true, dupatta: '#b3263a', arms: 'dance', skirt: '#7a1f2a' })}</g>
${shadow(760, 1660, 130)}<g transform="translate(760 1660) scale(1.4)">${person({ ...BULLEH, arms: 'dance' })}</g>${petals(16)}`,

  // The urs night: Bulleh in a woman's red dupatta and ghungroos, whirling at the centre of the crowd.
  whirl: (u) => `<defs>${lg(`k${u}`, [[0, '#14080f'], [1, '#2c121c']])}${rg(`l${u}`, '#ffcf86', 0.55)}</defs><rect width="${W}" height="${H}" fill="url(#k${u})"/>
${jali(540, 240, 700, 1040, u)}${rays(540, 200, 11, 1700, '#ffe3a8', 0.09)}<circle cx="540" cy="1300" r="520" fill="url(#l${u})"/>
${crowd(1500, 6, '#120810', true)}
${shadow(540, 1640, 180)}<g class="sway" style="--d:1.6s;--a:4deg"><g transform="translate(540 1640) scale(1.55)">${person({ ...BULLEH, dupatta: '#b3263a', skirt: '#9a1f30', arms: 'dance' })}</g></g>
${crowd(1820, 5, '#080406', false)}${petals(46)}`,

  // Recognition: the murshid standing in the light, Bulleh fallen at his feet.
  meet: (u) => `<defs>${lg(`k${u}`, [[0, '#1a0d18'], [1, '#3a1d24']])}</defs><rect width="${W}" height="${H}" fill="url(#k${u})"/>
${jali(540, 260, 640, 1060, u, '#fff0d0')}${rays(540, 220, 13, 1700, '#fff3d6', 0.12)}${floor(1320, '#4a2a2a', '#160a0c', u)}${lampRow(1330, 24)}
${shadow(560, 1600, 150)}<g transform="translate(560 1600) scale(1.55)">${person({ ...INAYAT, arms: 'reach' })}</g>
<g transform="translate(760 1690) scale(1.3)"><g transform="rotate(-8)">${person({ ...BULLEH, dupatta: '#b3263a', sit: true, arms: 'bow' })}</g></g>${petals(30)}`,

  // Kasur today: the shrine at dusk, lamps lit, birds over the domes.
  kasur: (u) => `<defs>${lg(`k${u}`, [[0, '#2a1838'], [0.5, '#7a3e4a'], [0.8, '#d4824e'], [1, '#e9a65a']])}${rg(`s${u}`, '#ffe2a0')}</defs><rect width="${W}" height="${H}" fill="url(#k${u})"/>
<circle cx="540" cy="980" r="380" fill="url(#s${u})" opacity=".7"/><circle cx="540" cy="980" r="90" fill="#ffe7b0"/>
${skyline(1180, '#1a0e1c')}${lampRow(1200, 34)}${lights(18, 1240, 1500)}
${Array.from({ length: 5 }, (_, i) => `<g class="drift" style="--x:-${120 + i * 30}px"><path d="M${620 + i * 70} ${560 + (i % 3) * 40} q14 -14 28 0 q14 -14 28 0" fill="none" stroke="#1a0e1c" stroke-width="4" stroke-linecap="round"/></g>`).join('')}${petals(14)}`,
};

export const ART_SCENES = Object.keys(SCENES);
/** The drawing kit, for a tale's own scene module (admin/stories/<tale>.mjs): see admin/stories/README.md. */
export const kit = { W, H, rnd: () => r(), lg, rg, DUSK, NIGHT, skyline, lights, lampRow, jali, rays, petals, floor, shadow, person, crowd, BULLEH, INAYAT };
/** Add a tale's scenes, e.g. registerScenes({ 'heer-river': (u) => '…svg…' }). Names must not clash with others. */
export function registerScenes(more) {
  for (const [k, f] of Object.entries(more)) { if (SCENES[k]) throw new Error(`scene "${k}" already exists`); SCENES[k] = f; ART_SCENES.push(k); }
}
export function artScene(name, u = 0) {
  if (!SCENES[name]) throw new Error(`unknown art scene "${name}" (have: ${ART_SCENES.join(', ')})`);
  seed = 11 + u * 97;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" width="100%" height="100%">${SCENES[name](u)}</svg>`;
}
/** A paper-grain overlay for the whole frame (the reference's textured look). */
export const GRAIN = `<svg class="grainfx" width="1080" height="1920"><filter id="gfx"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .5  0 0 0 0 .42  0 0 0 0 .36  0 0 0 .55 0"/></filter><rect width="100%" height="100%" filter="url(#gfx)"/></svg>`;
export const ART_ANIM_JS = `
(() => {
  const v = (el, k, d) => parseFloat(getComputedStyle(el).getPropertyValue(k)) || d;
  document.querySelectorAll('.ray').forEach((el) => el.animate([{ opacity: 0.04 }, { opacity: 0.16 }, { opacity: 0.04 }], { duration: 5000, iterations: Infinity, delay: -v(el, '--k', 0) * 1000 }));
  document.querySelectorAll('.petal').forEach((el) => el.animate([{ transform: 'translate(0,0) rotate(0deg)' }, { transform: 'translate(-140px,2200px) rotate(540deg)' }], { duration: v(el, '--d', 9) * 1000, iterations: Infinity, delay: -v(el, '--k', 0) * 1000 }));
  document.getAnimations().forEach((a) => a.pause());
})();`;
