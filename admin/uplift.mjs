/**
 * Urdu narration with Uplift AI's "Qissa Khawan" voice (the owner's choice, 2026-12-21).
 *   node admin/uplift.mjs beats.json outdir
 * beats.json: [{ id, ur, head }] — writes outdir/<id>.wav for each beat and adds its length (ms) to beats.json.
 * The key lives in ~/.config/punjabii-admin/uplift-key (never in git, never printed).
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { SECRETS } from './config.mjs';

export const VOICE = 'qissa-khawan';
const KEY = () => readFileSync(join(SECRETS, 'uplift-key'), 'utf8').trim();

/** One line of narration to a WAV file; returns its length in ms. */
export async function speak(text, file, voiceId = VOICE) {
  if (text.length > 2400) throw new Error('a beat must stay under 2,400 characters');
  for (let attempt = 1; ; attempt++) {
    const r = await fetch('https://api.upliftai.org/v1/synthesis/text-to-speech', {
      method: 'POST',
      headers: { Authorization: `Bearer ${KEY()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ voiceId, text, outputFormat: 'WAV_22050_16' }),
    });
    if (r.ok) {
      writeFileSync(file, Buffer.from(await r.arrayBuffer()));
      return Number(r.headers.get('x-uplift-ai-audio-duration')) || null;
    }
    if (attempt >= 4 || ![429, 500, 502, 503, 504].includes(r.status)) throw new Error(`Uplift ${r.status}: ${(await r.text()).slice(0, 200)}`);
    await new Promise((res) => setTimeout(res, attempt * 3000));
  }
}

if (process.argv[1]?.endsWith('uplift.mjs')) {
  const [file, dir] = process.argv.slice(2);
  const beats = JSON.parse(readFileSync(file, 'utf8'));
  mkdirSync(dir, { recursive: true });
  for (const b of beats) { b.audio = join(dir, `${b.id}.wav`); b.ms = await speak(b.ur, b.audio); console.log(b.id, b.ms); }
  writeFileSync(file, JSON.stringify(beats, null, 1));
}
