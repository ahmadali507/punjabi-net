#!/usr/bin/env node
// Writes short English glosses for the batches made by gloss-jobs.mjs, with the Claude CLI
// (headless), then merges them into src/data/glosses.json. These glosses are machine-written
// and unverified; the meaning card labels them so (see src/lib/meanings.ts).
//
//   node scripts/lexicon/gloss.mjs [--jobs 8] [--model claude-opus-5-5] [--only 000,001]
//   node scripts/lexicon/gloss.mjs --merge        # only merge .cache/gloss-out into glosses.json
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const JOBS = Number(opt('--jobs', 8));
const MODEL = opt('--model', 'claude-opus-5-5');
const only = opt('--only', '')?.split(',').filter(Boolean);
const inDir = path.join(root, 'scripts/lexicon/.cache/gloss-jobs');
const outDir = path.join(root, 'scripts/lexicon/.cache/gloss-out');
mkdirSync(outDir, { recursive: true });

const PROMPT = `You are glossing words from classical and folk Punjabi poetry written in Shahmukhi (Baba Farid, Shah Hussain, Bulleh Shah, Sultan Bahu, Waris Shah, Hashim Shah, Mian Muhammad Bakhsh, Khwaja Ghulam Farid, Damodar, Guru Granth Sahib texts, and others). Many texts were transliterated from Gurmukhi, so spellings can be phonetic: ز for ذ/ض/ظ, س for ص/ث, ت for ط, ہ for ح, ؤ for و, ن alone for "na" (not), words run together or split. Western Punjabi (Saraiki/Multani, Lahnda) and Old Punjabi forms are common.

For EVERY item in the JSON list below, give the meaning of the word as used in its example lines. Reply with ONLY a JSON array, one object per input item, same order, no commentary:
{"key": <copy the input key exactly>, "pos": <noun|verb|adjective|adverb|pronoun|postposition|conjunction|interjection|particle|numeral|name|phrase>, "senses": [1 to 3 short English senses, the sense in the example line first, each under 60 characters], "base": <the dictionary (base) form in Shahmukhi if this word is an inflected form or a variant spelling, else "">, "form": <short grammatical note such as "oblique plural of X", "Western Punjabi future of X", "variant spelling of X", or "">, "sure": <true if you know this word well, false if it is a best guess>}

Rules: be accurate and plain; give the meaning, not a translation of the whole line. For proper names give who or what it is ("Hashim, the poet's pen name", "Chuchak, Heer's father", "Saif-ul-Malook, the prince of the qissa"). For fragments of a split word, single letters, or typos, say what the intended word most likely is (in "form") and gloss that. Never leave an item out.

Items:
`;

function run(batchFile) {
  const items = JSON.parse(readFileSync(batchFile, 'utf8'));
  const input = PROMPT + JSON.stringify(items.map(({ key, word, examples }) => ({ key, word, examples: examples.map((e) => `${e.line}  (${e.poet})`) })));
  return new Promise((resolve) => {
    const p = spawn('claude', ['-p', '--model', MODEL, '--no-session-persistence', '--output-format', 'text', '--disallowedTools', 'Bash,Edit,Write,Read,WebFetch,WebSearch,Agent,Glob,Grep'], { stdio: ['pipe', 'pipe', 'pipe'], cwd: '/tmp' });
    let out = '', err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => resolve({ items, out, err, code }));
    p.stdin.end(input);
  });
}

function parse(out) {
  const s = out.indexOf('['), e = out.lastIndexOf(']');
  if (s < 0 || e < s) return null;
  try { return JSON.parse(out.slice(s, e + 1)); } catch { return null; }
}

const POS = new Set(['noun', 'verb', 'adjective', 'adverb', 'pronoun', 'postposition', 'conjunction', 'interjection', 'particle', 'numeral', 'name', 'phrase']);
function valid(g) {
  return g && typeof g.key === 'string' && Array.isArray(g.senses) && g.senses.length && g.senses.every((x) => typeof x === 'string' && x.trim());
}

async function batch(name) {
  const outFile = path.join(outDir, name);
  const have = existsSync(outFile) ? JSON.parse(readFileSync(outFile, 'utf8')) : {};
  const all = JSON.parse(readFileSync(path.join(inDir, name), 'utf8'));
  const todo = all.filter((i) => !have[i.key]);
  if (!todo.length) return;
  const tmp = path.join(outDir, name + '.todo');
  writeFileSync(tmp, JSON.stringify(todo));
  for (let attempt = 0; attempt < 3; attempt++) {
    const left = todo.filter((i) => !have[i.key]);
    if (!left.length) break;
    writeFileSync(tmp, JSON.stringify(left));
    const { out, err, code } = await run(tmp);
    const got = parse(out);
    if (!got) { console.error(`${name}: no JSON (exit ${code}) ${err.slice(0, 200)} ${out.slice(0, 200)}`); continue; }
    for (const g of got) if (valid(g) && left.some((i) => i.key === g.key)) {
      have[g.key] = { pos: POS.has(g.pos) ? g.pos : '', senses: g.senses.map((x) => x.trim().slice(0, 90)).slice(0, 3), base: g.base || '', form: g.form || '', sure: g.sure !== false };
    }
    writeFileSync(outFile, JSON.stringify(have, null, 1));
  }
  const missing = all.filter((i) => !have[i.key]).length;
  console.log(`${name}: ${all.length - missing}/${all.length}`);
}

function merge() {
  const words = {};
  for (const f of readdirSync(outDir).filter((f) => f.endsWith('.json')).sort()) Object.assign(words, JSON.parse(readFileSync(path.join(outDir, f), 'utf8')));
  const file = path.join(root, 'src/data/glosses.json');
  const prev = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).words : {};
  const merged = { ...prev, ...words };
  const sorted = Object.fromEntries(Object.keys(merged).sort().map((k) => [k, merged[k]]));
  writeFileSync(file, JSON.stringify({
    source: { title: 'punjabi.net glosses', note: `Machine-written with ${MODEL} from each word's lines in the poems; not checked by an editor.`, date: new Date().toISOString().slice(0, 10) },
    words: sorted,
  }) + '\n');
  console.log(`glosses.json: ${Object.keys(sorted).length} words`);
}

if (!args.includes('--merge')) {
  const names = readdirSync(inDir).filter((f) => f.endsWith('.json') && (!only?.length || only.includes(f.replace('.json', '')))).sort();
  let i = 0;
  await Promise.all(Array.from({ length: JOBS }, async () => { while (i < names.length) await batch(names[i++]); }));
}
merge();
