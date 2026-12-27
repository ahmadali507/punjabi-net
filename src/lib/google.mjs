// @ts-check
/**
 * Which pages are offered to Google (owner, 2026-12-27). Google had read about 5,500 of our addresses and listed
 * about 108, so for now it is asked to skip (a "googlebot" noindex, and left out of the sitemap):
 *  - poems under MIN_WORDS words with no reader's note and no word meanings of their own, unless Google has already
 *    listed them or sent a reader (src/data/google-listed.json);
 *  - /pa/works pages: the same text as /works with Punjabi menus.
 * Readers and other search engines still get every page: the skipped ones are in /sitemap-bing.xml.
 * To offer a poem again, give it a note or word meanings, or add it to google-listed.json.
 * Plain Node, because astro.config.mjs needs it too.
 */
import { readFileSync, readdirSync } from 'node:fs';

export const MIN_WORDS = 60;

const dir = (/** @type {string} */ d, /** @type {string} */ ext) => readdirSync(`src/content/${d}`).filter((f) => f.endsWith(ext));
const split = (/** @type {string} */ f) => {
  const [, front = '', ...body] = readFileSync(f, 'utf8').split(/^---$/m);
  return { front, notes: body.join('---').trim() !== '' };
};

/** Works told in order (qissa, var, jangnama, baran maah): their stanza pages are noindex for every search engine. */
const narrativeWorks = new Set(dir('works', '.md').filter((f) => {
  const { front } = split(`src/content/works/${f}`);
  return /^kind: qissa$/m.test(front) || /^form: (var|jangnama|baran-maah)$/m.test(front);
}).map((f) => f.slice(0, -3)));

const listed = new Set(JSON.parse(readFileSync('src/data/google-listed.json', 'utf8')));
const glossed = new Set(dir('glosses', '.json').map((f) => JSON.parse(readFileSync(`src/content/glosses/${f}`, 'utf8')).poem));

/** @type {Set<string>} */
export const narrativeParts = new Set();
/** Poem ids Google is asked to skip. @type {Set<string>} */
export const googleSkips = new Set();
for (const f of dir('poems', '.md')) {
  const id = f.slice(0, -3);
  const { front, notes } = split(`src/content/poems/${f}`);
  const work = /^work:\s*\n\s+id: ([\w-]+)/m.exec(front)?.[1];
  if (work && narrativeWorks.has(work)) { narrativeParts.add(id); continue; }
  if (notes || glossed.has(id) || listed.has(id)) continue;
  const words = [...front.matchAll(/^\s*- text: "(.*)"$/gm)].flatMap((m) => m[1].replace(/\\n/g, ' ').split(/\s+/)).filter(Boolean).length;
  if (words < MIN_WORDS) googleSkips.add(id);
}

/** Every path left out of Google's sitemap but still offered to other search engines. */
export const bingOnlyPaths = () => [
  ...[...googleSkips].map((id) => `/poems/${id}`),
  ...dir('works', '.md').map((f) => `/pa/works/${f.slice(0, -3)}`),
];
