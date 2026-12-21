/**
 * Makes the reels the owner picked on the Post tab, one at a time (pn-reelmaker.service, started by
 * requests.mjs when a pick comes in). For each pick it opens a fresh working folder, gives a headless Claude
 * session the runbook (admin/REELMAKER.md) and the pick, and waits for WORK/result.json. The finished reel is left
 * on the Post tab waiting for the owner's approval. The working folder — downloaded song, narration, video copies —
 * is deleted afterwards (posts-not-stored rule); only the post's own video stays until it is posted.
 */
import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { DATA, REPO } from './config.mjs';
import { db, now, addEvent } from './db.mjs';
import { run } from './repo.mjs';
import { get, hasVideo } from './posts.mjs';
import { pick, setPick } from './picks.mjs';

const CLAUDE = process.env.PN_CLAUDE ?? join(homedir(), '.local/bin/claude');
const TOOLS = join(homedir(), '.local/tools/bin');
const PY = join(homedir(), '.local/tts-venv/bin/python');
const ALLOWED = [
  'Read', 'Write', 'Edit', 'Glob', 'Grep', 'WebSearch', 'WebFetch',
  'Bash(node:*)', 'Bash(FFMPEG=*)', `Bash(${TOOLS}/ffmpeg:*)`, `Bash(${TOOLS}/ffprobe:*)`, `Bash(${TOOLS}/yt-dlp:*)`,
  'Bash(~/.local/tools/bin/ffmpeg:*)', 'Bash(~/.local/tools/bin/ffprobe:*)', 'Bash(~/.local/tools/bin/yt-dlp:*)',
  `Bash(${PY}:*)`, 'Bash(~/.local/tts-venv/bin/python:*)', 'Bash(timeout:*)',
  'Bash(ls:*)', 'Bash(cat:*)', 'Bash(head:*)', 'Bash(tail:*)', 'Bash(mkdir:*)', 'Bash(cp:*)', 'Bash(mv:*)', 'Bash(wc:*)', 'Bash(grep:*)', 'Bash(cd:*)',
];

async function make(p) {
  const WORK = join(DATA, 'make', String(p.id));
  rmSync(WORK, { recursive: true, force: true });
  mkdirSync(join(WORK, 'dl'), { recursive: true });
  writeFileSync(join(WORK, 'brief.json'), JSON.stringify({
    WORK, kind: p.kind, slug: p.slug, title: p.title, title_pa: p.title_pa, poet: p.poet, singer: p.singer,
    source_hint: p.source || null, link: p.link, why_it_was_picked: p.pitch, owner_note: p.note || null,
    tools: { ffmpeg: `${TOOLS}/ffmpeg`, ffprobe: `${TOOLS}/ffprobe`, ytdlp: `${TOOLS}/yt-dlp`, python: PY },
  }, null, 1));
  const prompt = `${readFileSync(join(REPO, 'admin/REELMAKER.md'), 'utf8')}\n\n---\nYour working folder (WORK) is ${WORK}. The pick:\n${readFileSync(join(WORK, 'brief.json'), 'utf8')}\nThe repository is ${REPO}; run node scripts from there. Make the reel now.`;
  const r = await run(CLAUDE, ['-p', prompt, '--output-format', 'json', '--permission-mode', 'acceptEdits', '--add-dir', WORK,
    '--allowedTools', ...ALLOWED, '--disallowedTools', 'Bash(git:*)', 'Bash(curl:*)', '--no-session-persistence', '--max-budget-usd', '15'],
  { cwd: REPO, timeoutMs: 150 * 60_000, env: { FFMPEG: `${TOOLS}/ffmpeg`, FFPROBE: `${TOOLS}/ffprobe` } });
  let out = {};
  try { out = JSON.parse(r.out.slice(r.out.indexOf('{'))); } catch { /* reported below */ }
  let res = {};
  try { res = JSON.parse(readFileSync(join(WORK, 'result.json'), 'utf8')); } catch { /* none written */ }
  rmSync(WORK, { recursive: true, force: true });
  const cost = out.total_cost_usd != null ? ` ($${out.total_cost_usd.toFixed(2)})` : '';
  const post = res.post_id ? get(res.post_id) : null;
  if (post && hasVideo(post.id)) {
    setPick(p.id, { status: 'made', post_id: post.id, note: String(res.summary ?? '').slice(0, 600) });
    addEvent('post', `Reel ready to watch and approve: “${p.title}”${cost}`);
  } else {
    const why = res.error ?? (out.result ? String(out.result).slice(-400) : r.out.slice(-400));
    setPick(p.id, { status: 'failed', note: String(why).slice(0, 600) });
    addEvent('post', `Could not make the reel “${p.title}”${cost}`);
  }
}

// One maker at a time: picks waiting in the order the owner chose them.
const lock = join(DATA, 'reelmaker.lock');
if (existsSync(lock) && Date.now() - Number(readFileSync(lock, 'utf8')) < 3 * 3600e3) { console.log('already running'); process.exit(0); }
writeFileSync(lock, String(Date.now()));
try {
  for (;;) {
    const next = db.prepare("select id from reel_pick where status = 'chosen' order by chosen_at, id limit 1").get();
    if (!next) break;
    const p = pick(next.id);
    setPick(p.id, { status: 'making' });
    try { await make(p); } catch (e) { setPick(p.id, { status: 'failed', note: String(e.message).slice(0, 600) }); }
    console.log(p.id, pick(p.id).status, now());
  }
} finally { rmSync(lock, { force: true }); }
process.exit(0);
