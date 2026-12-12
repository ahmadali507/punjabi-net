#!/usr/bin/env node
// Words in the poems that no dictionary source matches (src/lib/meanings.ts logic),
// each with up to two example lines, cut into batches for gloss.mjs.
//
//   node scripts/lexicon/gloss-jobs.mjs   # → scripts/lexicon/.cache/gloss-jobs/NNN.json
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fold, candidates, skeleton } from '../../src/lib/lemma.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BATCH = 150;

const known = new Set();
const lex = JSON.parse(readFileSync(path.join(root, 'src/data/lexicon.json'), 'utf8'));
for (const e of lex.entries) if (e.hw && e.senses?.length) known.add(fold(e.hw));
for (const f of readdirSync(path.join(root, 'src/content/dictionary'))) {
  const d = JSON.parse(readFileSync(path.join(root, 'src/content/dictionary', f), 'utf8'));
  for (const sp of [d.headword, d.forms?.plural, d.forms?.feminine, d.forms?.oblique]) if (sp) known.add(fold(sp));
}
const loose = new Set([...known].map(skeleton));
const glossed = new Set();
const gfile = path.join(root, 'src/data/glosses.json');
if (existsSync(gfile)) for (const k of Object.keys(JSON.parse(readFileSync(gfile, 'utf8')).words)) glossed.add(k);
const matched = (w) => glossed.has(w) || candidates(w).some((c) => known.has(c) || (c.length >= 4 && loose.has(skeleton(c))));

const words = new Map(); // folded -> { n, ex: [{line, poet}] , spell }
const dir = path.join(root, 'src/content/poems');
for (const f of readdirSync(dir).sort()) {
  if (!f.endsWith('.md')) continue;
  const fm = readFileSync(path.join(dir, f), 'utf8').split(/^---$/m)[1] ?? '';
  const poet = fm.match(/^poet: (.*)$/m)?.[1]?.trim() ?? '';
  const texts = [];
  for (const m of fm.matchAll(/^\s*(?:- text|title): (".*")\s*$/gm)) { try { texts.push(JSON.parse(m[1])); } catch {} }
  for (const t of texts) for (const line of t.split('\n')) for (const tok of line.split(/\s+/)) {
    const core = tok.match(/^[^\p{L}\p{M}\p{N}]*(.*?)[^\p{L}\p{M}\p{N}]*$/u)?.[1];
    const k = core && fold(core);
    if (!k || !/[ؠ-ۿ]/.test(k) || matched(k)) continue;
    let w = words.get(k);
    if (!w) words.set(k, (w = { n: 0, ex: [], spell: core }));
    w.n++;
    const l = line.replace(/[۔।]+\s*$/, '').trim();
    if (w.ex.length < 2 && !w.ex.some((x) => x.line === l)) w.ex.push({ line: l, poet });
  }
}
const list = [...words].sort((a, b) => b[1].n - a[1].n);
const out = path.join(root, 'scripts/lexicon/.cache/gloss-jobs');
mkdirSync(out, { recursive: true });
for (let i = 0; i * BATCH < list.length; i++) {
  const batch = list.slice(i * BATCH, (i + 1) * BATCH).map(([k, w]) => ({ key: k, word: w.spell, count: w.n, examples: w.ex }));
  writeFileSync(path.join(out, String(i).padStart(3, '0') + '.json'), JSON.stringify(batch, null, 1));
}
console.log(`${list.length} unmatched words in ${Math.ceil(list.length / BATCH)} batches → ${path.relative(root, out)}`);
