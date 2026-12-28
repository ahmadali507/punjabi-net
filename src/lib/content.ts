/**
 * Content helpers shared by the poem and poet pages.
 * All matching and lookups happen at build time; the browser gets plain HTML
 * plus a small JSON blob for word meanings.
 */
import { getCollection, getEntry, type CollectionEntry } from 'astro:content';
import { dictionaryIndex, fold, fromDictionary, meaningsFor, wordsOf, type DictMeaning } from './meanings';

export type Poet = CollectionEntry<'poets'>;
export type Poem = CollectionEntry<'poems'>;
export type Entry = CollectionEntry<'dictionary'>;
export type Form = CollectionEntry<'forms'>;
export type Proverb = CollectionEntry<'proverbs'>;

let checked: Promise<Poem[]> | undefined;

/**
 * All poems, after an integrity check: poets marked in_copyright must have no
 * poems in the archive (bio and bibliography only). The build fails otherwise.
 */
export function getPoems(): Promise<Poem[]> {
  checked ??= (async () => {
    const [poems, poets] = await Promise.all([getCollection('poems'), getCollection('poets')]);
    const byId = new Map(poets.map((p) => [p.id, p]));
    const bad = poems.filter((p) => byId.get(p.data.poet.id)?.data.copyright_status === 'in_copyright');
    if (bad.length) {
      throw new Error(
        `In-copyright poets may not have poems in the archive. Remove: ${bad.map((p) => `${p.id} (${p.data.poet.id})`).join(', ')}`,
      );
    }
    return poems.sort(byTitle);
  })();
  return checked;
}

/** Approximate year for sorting: "c. 1680" -> 1680, "early 17th century" -> 1620, unknown -> 9999. */
export function sortYear(date: string | undefined): number {
  if (!date) return 9999;
  const c = date.match(/(early|mid|late)? ?(\d{1,2})(?:st|nd|rd|th) century/);
  if (c) return (Number(c[2]) - 1) * 100 + ({ early: 20, mid: 50, late: 80 }[c[1] ?? 'mid'] ?? 50);
  return Number(date.match(/\d{3,4}/)?.[0] ?? 9999);
}

/** Poets in chronological order of birth. */
export async function getPoets(): Promise<Poet[]> {
  return (await getCollection('poets')).sort(
    (a, b) => sortYear(a.data.born ?? a.data.died) - sortYear(b.data.born ?? b.data.died) || a.data.name.en.localeCompare(b.data.name.en),
  );
}

export async function poemsByPoet(poetId: string): Promise<Poem[]> {
  return (await getPoems()).filter((p) => p.data.poet.id === poetId);
}

export async function getForms(): Promise<Form[]> {
  return (await getCollection('forms')).sort((a, b) => a.data.order - b.data.order || a.data.name.en.localeCompare(b.data.name.en));
}

/** Proverbs in a stable order (Shahmukhi alphabetical), so numbers and prev/next stay put. */
export async function getProverbs(): Promise<Proverb[]> {
  return (await getCollection('proverbs')).sort((a, b) => a.data.text.localeCompare(b.data.text, 'pnb') || a.id.localeCompare(b.id));
}

/* ---------- Dictionary ---------- */

/** Shahmukhi alphabet for browsing. Words starting with آ file under ا. */
export const ALPHABET = ['ا', 'ب', 'پ', 'ت', 'ٹ', 'ث', 'ج', 'چ', 'ح', 'خ', 'د', 'ڈ', 'ذ', 'ر', 'ڑ', 'ز', 'ژ', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ک', 'گ', 'ل', 'م', 'ن', 'ݨ', 'و', 'ہ', 'ی'] as const;
const LETTER_ALIASES: Record<string, string> = { 'آ': 'ا', 'أ': 'ا', 'إ': 'ا', 'ك': 'ک', 'ي': 'ی', 'ى': 'ی', 'ه': 'ہ', 'ۃ': 'ہ', 'ڻ': 'ݨ' };
export function firstLetter(word: string): string {
  const c = [...normalise(word)][0] ?? '';
  return LETTER_ALIASES[c] ?? c;
}

export async function getEntries(): Promise<Entry[]> {
  return (await getCollection('dictionary')).sort((a, b) => a.data.headword.localeCompare(b.data.headword, 'pnb'));
}

/** Poems whose glossary points at this entry (the dictionary → poem half of the two-way link). */
export async function poemsUsingEntry(id: string): Promise<Poem[]> {
  return (await getPoems()).filter((p) => p.data.glossary.some((g) => ('entry' in g ? g.entry.id : g.id) === id));
}

/** One line of a poem, verbatim, that holds a dictionary word. `hit` is the word as written there. */
export interface WordUse { poem: Poem; line: string; hit: string }

const USES_KEPT = 240;
let usesIndex: Promise<Map<string, { uses: WordUse[]; total: number }>> | undefined;
/**
 * Every poem line that holds a dictionary word, by entry id, one line per poem. The match is the poem reader's own
 * (meanings.ts): the word's spelling, vowel marks aside, is the headword or a listed form and no other entry shares
 * it, so each line here is one whose meaning card links back to this entry. Best-loved kalams come first, then
 * poems read on their own pages, then stanzas of long narratives; `total` counts every poem.
 */
function wordUses() {
  usesIndex ??= (async () => {
    const dict = await dictionaryIndex();
    const narrative = new Set((await getWorks()).filter(isNarrativeWork).map((w) => w.id));
    const rank = (p: Poem) => (p.data.featured ? 0 : p.data.work && narrative.has(p.data.work.id.id) ? 2 : 1);
    const poems = [...(await getPoems())].sort((a, b) => rank(a) - rank(b));
    const folded = new Map<string, string>();
    const out = new Map<string, { uses: WordUse[]; total: number }>();
    for (const poem of poems) {
      const seen = new Set<string>();
      for (const v of poem.data.verses) {
        for (const raw of v.text.split('\n')) {
          const line = raw.trim();
          for (const w of wordsOf(line)) {
            let k = folded.get(w);
            if (k === undefined) folded.set(w, (k = fold(w)));
            const e = dict.get(k);
            if (!e || seen.has(e.id)) continue;
            seen.add(e.id);
            let rec = out.get(e.id);
            if (!rec) out.set(e.id, (rec = { uses: [], total: 0 }));
            rec.total++;
            if (rec.uses.length < USES_KEPT) rec.uses.push({ poem, line, hit: w });
          }
        }
      }
    }
    return out;
  })();
  return usesIndex;
}

/**
 * Up to `n` lines that use a dictionary word, for its page: the poems whose glossary names it first (with no line
 * when the glossary matched a spelling the text does not show plainly), then one line per poet in turn, so a common
 * word is shown across poets rather than in one long qissa. `total` counts every poem that uses it.
 */
export async function linesUsingEntry(entry: Entry, n = 8): Promise<{ uses: WordUse[]; total: number }> {
  const rec = (await wordUses()).get(entry.id) ?? { uses: [], total: 0 };
  const glossed = await poemsUsingEntry(entry.id);
  const named = new Set(glossed.map((p) => p.id));
  const picked: WordUse[] = glossed.slice(0, n).map((poem) => {
    const spellings = new Set([entry.data.headword, entry.data.forms.plural, entry.data.forms.feminine, entry.data.forms.oblique,
      ...poem.data.glossary.flatMap((g) => ('entry' in g && g.entry.id === entry.id ? (g.match ?? []) : []))].filter(Boolean).map((s) => fold(s!)));
    for (const v of poem.data.verses) {
      for (const raw of v.text.split('\n')) {
        const hit = wordsOf(raw).find((w) => spellings.has(fold(w)));
        if (hit) return { poem, line: raw.trim(), hit };
      }
    }
    return { poem, line: '', hit: '' };
  });
  const byPoet = new Map<string, WordUse[]>();
  for (const u of rec.uses) {
    if (named.has(u.poem.id)) continue;
    const k = u.poem.data.poet.id;
    if (!byPoet.has(k)) byPoet.set(k, []);
    byPoet.get(k)!.push(u);
  }
  const queues = [...byPoet.values()];
  for (let round = 0; picked.length < n && queues.some((q) => q.length > round); round++) {
    for (const q of queues) if (q[round] && picked.length < n) picked.push(q[round]);
  }
  return { uses: picked, total: Math.max(rec.total, glossed.length) };
}

const GRAMMAR_POS = new Set(['postposition', 'conjunction', 'pronoun', 'particle']);
/**
 * The dictionary words of a poem, in the order they first appear: the entries its meaning cards link to, matched as
 * the reader matches them (the poem's own glossary first, then the unambiguous dictionary spelling). The poem → word
 * half of the two-way link, as plain links at the foot of the page. Glossary words the text does not show plainly
 * come last. Unless the poem's glossary names them, grammar words are left out (they say nothing about the poem),
 * and so are matches on spellings under three letters, which unvowelled are often another word in the line (جو is
 * "barley" in the dictionary but "who" in most poems); the lexicon's base-form guesses stop at three letters too.
 */
export async function entriesInPoem(poem: Poem): Promise<Entry[]> {
  const dict = await dictionaryIndex();
  const explicit = new Map<string, Entry>();
  const glossed: Entry[] = [];
  for (const g of poem.data.glossary) {
    const e = await getEntry('entry' in g ? g.entry : g);
    if (!e) continue;
    glossed.push(e);
    for (const sp of [e.data.headword, e.data.forms.plural, e.data.forms.feminine, e.data.forms.oblique, ...('entry' in g ? (g.match ?? []) : [])]) {
      if (sp) explicit.set(normalise(sp), e);
    }
  }
  const out = new Map<string, Entry>();
  for (const v of poem.data.verses) {
    for (const line of v.text.split('\n')) {
      for (const w of wordsOf(line)) {
        const named = explicit.get(normalise(w));
        const e = named ?? dict.get(fold(w));
        if (!e || out.has(e.id)) continue;
        if (!named && ([...fold(w)].length < 3 || GRAMMAR_POS.has(e.data.pos))) continue;
        out.set(e.id, e);
      }
    }
  }
  for (const e of glossed) if (!out.has(e.id)) out.set(e.id, e);
  return [...out.values()];
}

/** A short English gloss for a title or a word chip: the first sense without its grammar notes ("(p.p. khada)"), cut at a comma. */
export function shortGloss(sense: string, max = 26): string {
  const parts = sense.replace(/\s*\([^)]*\)/g, '').split(/\s*,\s*/).map((s) => s.trim()).filter(Boolean);
  let gloss = parts[0] ?? sense;
  for (const part of parts.slice(1)) {
    if (gloss.length + part.length + 2 > max) break;
    gloss += `, ${part}`;
  }
  return gloss;
}

const byTitle = (a: Poem, b: Poem) => a.data.title.localeCompare(b.data.title, 'pnb');

/** "c. 1680 – 1757", "– 1757", "c. 1680 –", or "" */
export function lifespan(p: Poet['data']): string {
  if (!p.born && !p.died) return '';
  return `${p.born ?? ''} – ${p.died ?? ''}`.trim();
}

/**
 * A text's own first lines, verbatim, joined with " / " and cut at a word near `max` letters: the opening
 * of a search-result summary, so a search for a line finds its words there.
 */
export function openingLines(verses: { text: string }[], max = 130): string {
  const lines: string[] = [];
  for (const v of verses) {
    for (const l of v.text.split('\n')) if (l.trim() && lines.length < 8) lines.push(l.trim());
    if (lines.length >= 8) break;
  }
  const s = lines.join(' / ');
  return s.length > max ? `${s.slice(0, max).replace(/\s+\S*$/, '').replace(/[\s/]+$/, '')} …` : s;
}

// The source's own refrain mark, and a stanza number such as ۔1۔ or ۔2۔, at the end of a verse.
const RAHAO_END = /رہاؤ[\s۔]*$/;
const NUMBERED_END = /[0-9٠-٩۰-۹]\s*۔?\s*$/;
/**
 * Which verses are the refrain: those marked `refrain`, and the opening of a text taken from a Gurmukhi edition
 * (Shah Hussain's kafis, the Gurus' and Bhagats' hymns, 135 poems), which closes its opening lines with the mark
 * "رہاؤ" ("pause": the refrain, the tek) and then numbers the stanzas ۔1۔ ۔2۔… Counted as stanza 1, that opening put
 * every number on the page one ahead of the poet's own. Read only where the mark ends a verse, no verse before it is
 * numbered and a numbered stanza follows it. The text itself is shown unchanged.
 */
export function refrainVerses(verses: { text: string; refrain?: boolean }[]): boolean[] {
  const r = verses.findIndex((v) => RAHAO_END.test(v.text));
  const opening = r >= 0 && NUMBERED_END.test(verses[r + 1]?.text ?? '') && !verses.slice(0, r).some((v) => NUMBERED_END.test(v.text)) ? r : -1;
  return verses.map((v, i) => v.refrain === true || i <= opening);
}

/* ---------- Word meanings ---------- */

export interface GlossData {
  hw: string;
  romanized: string;
  ipa?: string;
  pos: string;
  gender?: string;
  /** Poem-specific gloss first, then the entry's senses */
  senses: string[];
  href: string;
}

/** Strip punctuation and vowel marks (zer, zabar, pesh…) so a token can be compared with a headword. */
const PUNCT = /[\s.,;:!?،؛؟۔"'“”‘’()[\]{}«»\-–—…]+/g;
const HARAKAT = /[ً-ٰٟۖ-ۭ]/g;
export const normalise = (token: string) => token.replace(PUNCT, '').replace(HARAKAT, '');

/** Resolve a poem's glossary: data for the meaning panel, and normalised spelling -> glossary index. */
export async function resolveGlossary(poem: Poem, dictionaryHref: (id: string) => string) {
  const items: GlossData[] = [];
  const lookup = new Map<string, number>();

  for (const g of poem.data.glossary) {
    const ref = 'entry' in g ? g.entry : g;
    const entry = await getEntry(ref);
    if (!entry) throw new Error(`Poem ${poem.id}: glossary entry "${ref.id}" is not in the dictionary`);
    const d = entry.data;
    const custom = 'entry' in g ? g : undefined;
    const index = items.length;
    items.push({
      hw: d.headword,
      romanized: d.romanized,
      ipa: d.ipa,
      pos: d.pos,
      gender: d.gender,
      senses: custom?.gloss ? [custom.gloss, ...d.senses.filter((s) => s !== custom.gloss)] : d.senses,
      href: dictionaryHref(entry.id),
    });
    const spellings = [d.headword, d.forms.plural, d.forms.feminine, d.forms.oblique, ...(custom?.match ?? [])];
    for (const sp of spellings) if (sp) lookup.set(normalise(sp), index);
  }
  return { items, lookup };
}

/** What the reader's meaning card shows for one word of a poem. */
export interface WordMeaning {
  /** Contextual meaning in this poem (editorial gloss). */
  en?: string;
  pos?: string;
  roman?: string;
  base?: string;
  note?: string;
  /** true while the gloss is an unreviewed editorial draft. */
  draft?: boolean;
  /** A sourced dictionary or lexicon meaning for the same word, when one exists. */
  dict?: DictMeaning;
}

/**
 * Meanings for every word of a poem: the poem's gloss file (contextual,
 * editorial) merged with sourced dictionary entries (explicit glossary links
 * first), then every other word some dictionary or lexicon knows. Returns card
 * data and a lookup from normalised spelling to card index, for segmentLine().
 */
export async function wordMeanings(poem: Poem, dictionaryHref: (id: string) => string, locale: 'en' | 'pa' = 'en') {
  const pa = locale === 'pa';
  const gloss = await getEntry('glosses', poem.id);
  const entries = await getCollection('dictionary');
  const byWord = await dictionaryIndex();
  const explicit = new Map<string, Entry>();
  for (const g of poem.data.glossary) {
    const ref = 'entry' in g ? g.entry : g;
    const e = entries.find((x) => x.id === ref.id);
    if (!e) continue;
    const spellings = [e.data.headword, e.data.forms.plural, e.data.forms.feminine, e.data.forms.oblique, ...('entry' in g ? (g.match ?? []) : [])];
    for (const sp of spellings) if (sp) explicit.set(normalise(sp), e);
  }
  const dictFor = (k: string): DictMeaning | undefined => {
    const e = explicit.get(k) ?? byWord.get(fold(k)) ?? undefined;
    return e ? fromDictionary(e, locale, dictionaryHref) : undefined;
  };

  const items: WordMeaning[] = [];
  const lookup = new Map<string, number>();
  const words = gloss?.data.words ?? {};
  for (const [k, w] of Object.entries(words)) {
    lookup.set(k, items.length);
    const draft = gloss!.data.status === 'draft';
    items.push(
      pa
        ? { en: w.pa, pos: w.pos, base: w.base, note: w.note_pa, draft, dict: dictFor(k) }
        : { en: w.en, pos: w.pos, roman: w.roman, base: w.base, note: w.note, draft, dict: dictFor(k) },
    );
  }
  for (const k of explicit.keys()) {
    if (lookup.has(k)) continue;
    const dict = dictFor(k);
    if (dict) { lookup.set(k, items.length); items.push({ dict }); }
  }
  // Every other word: the dictionary, then the reading lexicon.
  const lines = poem.data.verses.flatMap((v) => v.text.split('\n'));
  return meaningsFor(lines, locale, dictionaryHref, normalise, { items, lookup }) as Promise<{ items: WordMeaning[]; lookup: Map<string, number> }>;
}

export type Segment = { text: string; g?: number };

/** Split one line into plain text and glossed words. Whitespace and punctuation stay outside the buttons. */
export function segmentLine(line: string, lookup: Map<string, number>): Segment[] {
  if (lookup.size === 0) return [{ text: line }];
  const out: Segment[] = [];
  for (const part of line.split(/(\s+)/)) {
    if (!part) continue;
    const m = part.match(/^([^\p{L}\p{M}\p{N}]*)(.*?)([^\p{L}\p{M}\p{N}]*)$/u);
    const [, pre = '', core = '', post = ''] = m ?? [];
    const g = core ? lookup.get(normalise(core)) : undefined;
    if (g === undefined) push(out, part);
    else {
      if (pre) push(out, pre);
      out.push({ text: core, g });
      if (post) push(out, post);
    }
  }
  return out;
}
function push(out: Segment[], text: string) {
  const last = out[out.length - 1];
  if (last && last.g === undefined) last.text += text;
  else out.push({ text });
}

/** Extended Arabic-Indic digits, for numbers on /pa. */
export const paDigits = (n: number | string) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[+d]);

/* ---------- Works (a qissa, book or collection read as one text) ---------- */

export type Work = CollectionEntry<'works'>;

/** All works, by poet then `order` then English title. */
export async function getWorks(): Promise<Work[]> {
  return (await getCollection('works')).sort(
    (a, b) => a.data.poet.id.localeCompare(b.data.poet.id) || a.data.order - b.data.order || a.data.title_en.localeCompare(b.data.title_en),
  );
}

export async function worksByPoet(poetId: string): Promise<Work[]> {
  return (await getWorks()).filter((w) => w.data.poet.id === poetId);
}

let byWork: Promise<Map<string, Poem[]>> | undefined;
/** The poems of a work, in the work's order (work.n). */
export async function poemsOfWork(workId: string): Promise<Poem[]> {
  byWork ??= (async () => {
    const m = new Map<string, Poem[]>();
    for (const p of await getPoems()) {
      const w = p.data.work;
      if (!w) continue;
      if (!m.has(w.id.id)) m.set(w.id.id, []);
      m.get(w.id.id)!.push(p);
    }
    for (const list of m.values()) list.sort((a, b) => a.data.work!.n - b.data.work!.n);
    return m;
  })();
  return (await byWork).get(workId) ?? [];
}

/** Chapters of a work: consecutive runs of the same `work.chapter`, with their first and last part numbers. */
export function chaptersOf(parts: Poem[]): { title: string; from: number; to: number; id: string }[] {
  const out: { title: string; from: number; to: number; id: string }[] = [];
  for (const p of parts) {
    const w = p.data.work!;
    const last = out.at(-1);
    if (w.chapter && (!last || last.title !== w.chapter)) out.push({ title: w.chapter, from: w.n, to: w.n, id: `ch-${out.length + 1}` });
    else if (last) last.to = w.n;
  }
  return out;
}

/**
 * A stanza of a continuous narrative (a qissa, var, jangnama or baran maah): read on its work's page, which holds
 * the whole text, so the stanza page is not indexed (SEO audit 2026-12-20). Poems in collections are indexed.
 */
export async function isNarrativePart(poem: Poem): Promise<boolean> {
  if (!poem.data.work) return false;
  const works = await getWorks();
  const w = works.find((x) => x.id === poem.data.work!.id.id);
  return Boolean(w && isNarrativeWork(w));
}
function isNarrativeWork(w: Work): boolean {
  return w.data.kind === 'qissa' || ['var', 'jangnama', 'baran-maah'].includes(w.data.form?.id ?? '');
}
