/**
 * Git and build helpers for the autopilot. All work happens in a throwaway worktree under DATA, never in
 * the main checkout (other sessions may be editing it). The live site is built by Cloudflare Pages from
 * GitHub main, so "ship" means push to main.
 */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, rmSync, symlinkSync, writeFileSync, readFileSync, mkdirSync, openSync, closeSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { DATA, REPO, SITE } from './config.mjs';

export const WORK = join(DATA, 'work');
const AUTHOR = ['-c', 'user.name=Ahmad Ali', '-c', 'user.email=ahmad.ali.000507@gmail.com'];

export const git = (args, cwd = WORK, opts = {}) =>
  execFileSync('git', [...AUTHOR, ...args], { cwd, encoding: 'utf8', timeout: 180_000, maxBuffer: 64 << 20, ...opts }).trim();

/** Fresh worktree at origin/main, with node_modules borrowed from the main checkout. */
export function freshWorktree() {
  cleanWorktree();
  git(['fetch', '--quiet', 'origin'], REPO);
  git(['worktree', 'add', '--quiet', '--detach', WORK, 'origin/main'], REPO);
  symlinkSync(join(REPO, 'node_modules'), join(WORK, 'node_modules'));
  mkdirSync(join(WORK, '.autopilot'), { recursive: true });
  const exclude = join(REPO, '.git', 'info', 'exclude');
  const ex = existsSync(exclude) ? readFileSync(exclude, 'utf8') : '';
  const add = ['.autopilot/', '/node_modules'].filter((l) => !ex.split('\n').includes(l));
  if (add.length) writeFileSync(exclude, `${ex.trimEnd()}\n${add.join('\n')}\n`);
  return WORK;
}

/** Removes the worktree and its 1 GB build output, so nothing big stays on the disk. */
export function cleanWorktree() {
  if (existsSync(WORK)) {
    try { git(['worktree', 'remove', '--force', WORK], REPO); } catch { rmSync(WORK, { recursive: true, force: true }); }
  }
  try { git(['worktree', 'prune'], REPO); } catch { /* nothing to prune */ }
}

/** Build output that local previews leave in the main checkout; every build makes it again. */
const BUILD_OUTPUTS = ['dist', 'dist-preview'];

/**
 * Deletes the main checkout's build output (about 1 GB) once nobody is using it: no process has a file
 * open in it, no build or preview is running there, and nothing in it changed for `idleMinutes`.
 * Returns the MB freed. The autopilot never needs it: it builds in its own worktree.
 */
export function cleanBuildOutputs({ idleMinutes = 60 } = {}) {
  const sh = (cmd) => { try { return execFileSync('bash', ['-c', cmd], { cwd: REPO, encoding: 'utf8', timeout: 120_000 }).trim(); } catch (e) { return (e.stdout ?? '').trim(); } };
  // A build or preview started from the main checkout (astro, pagefind, npm run build/preview).
  const busy = sh(`for p in /proc/[0-9]*; do [ "$p" = "/proc/$$" ] && continue; [ "$(readlink $p/cwd 2>/dev/null)" = "${REPO}" ] || continue; tr '\\0' ' ' < $p/cmdline 2>/dev/null | grep -qE 'astro|pagefind|run (build|preview)' && echo busy && break; done`);
  let freed = 0;
  for (const name of BUILD_OUTPUTS) {
    const dir = join(REPO, name);
    if (!existsSync(dir) || busy) continue;
    if (sh(`lsof -t +D ${JSON.stringify(dir)} 2>/dev/null | head -1`)) continue;
    if (sh(`find ${JSON.stringify(dir)} -newermt '-${idleMinutes} minutes' -print -quit`)) continue;
    const mb = Number(sh(`du -sm ${JSON.stringify(dir)} | cut -f1`)) || 0;
    rmSync(dir, { recursive: true, force: true });
    freed += mb;
  }
  return freed;
}

/** Runs a command, keeping the last part of its output. Resolves { code, out }. */
export function run(cmd, args, { cwd = WORK, timeoutMs = 20 * 60_000, env = {} } = {}) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd, env: { ...process.env, ...env } });
    let out = '';
    const keep = (d) => { out = (out + d).slice(-60_000); };
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    const timer = setTimeout(() => { keep(`\n[stopped after ${timeoutMs / 60_000} min]`); child.kill('SIGTERM'); }, timeoutMs);
    child.on('close', (code) => { clearTimeout(timer); resolve({ code, out }); });
    child.on('error', (e) => { clearTimeout(timer); resolve({ code: -1, out: String(e) }); });
  });
}

/** Full production build plus tests, and the Cloudflare Free plan's file limit. */
export async function buildAndTest() {
  const b = await run('npm', ['run', 'build']);
  if (b.code !== 0) return { ok: false, why: 'The build failed.', log: b.out.slice(-6000) };
  const files = Number(execFileSync('bash', ['-c', 'find dist -type f | wc -l'], { cwd: WORK, encoding: 'utf8' }).trim());
  if (files >= 19_500) return { ok: false, why: `The build has ${files} files; the limit is 20,000.`, log: '' };
  const t = await run('npm', ['test'], { timeoutMs: 5 * 60_000 });
  if (t.code !== 0) return { ok: false, why: 'The tests failed.', log: t.out.slice(-6000) };
  return { ok: true, files };
}

/** Serves the worktree's build on a local port while `fn` runs. */
export async function withPreview(fn, port = 4431) {
  const child = spawn(process.execPath, ['node_modules/astro/bin/astro.mjs', 'preview', '--host', '127.0.0.1', '--port', String(port)], { cwd: WORK, stdio: 'ignore' });
  try {
    for (let i = 0; i < 60; i++) {
      try { if ((await fetch(`http://127.0.0.1:${port}/`)).ok) break; } catch { /* starting */ }
      await new Promise((r) => setTimeout(r, 500));
    }
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    child.kill('SIGTERM');
  }
}

/** Pushes HEAD to main; if main moved meanwhile, replays this commit on top and tries again. */
export function pushToMain() {
  try {
    git(['push', '--quiet', 'origin', 'HEAD:main']);
  } catch {
    git(['fetch', '--quiet', 'origin']);
    git(['rebase', '--quiet', 'origin/main']);
    git(['push', '--quiet', 'origin', 'HEAD:main']);
  }
  const sha = git(['rev-parse', 'HEAD']);
  // Keep the main checkout in step when it can be done without touching anyone's uncommitted work.
  try { git(['pull', '--ff-only', '--quiet', 'origin', 'main'], REPO); } catch { /* left for whoever works there */ }
  return sha;
}

const strip = (html) => html.replace(/<script[^>]*cloudflareinsights[^>]*>\s*<\/script>/g, '').replace(/\s+/g, ' ').trim();
/** The HTML file the build wrote for a URL path. */
export function builtHtml(path) {
  const clean = path.replace(/[?#].*$/, '').replace(/\/$/, '');
  for (const f of [`${clean || ''}/index.html`, `${clean}.html`]) {
    const file = join(WORK, 'dist', f.replace(/^\//, ''));
    if (existsSync(file)) return readFileSync(file, 'utf8');
  }
  return null;
}

/**
 * Waits until Cloudflare serves the new build for `path` (its HTML matches the local build), up to
 * `minutes`. Returns true when it does.
 */
export async function waitForLive(path, expected, minutes = 20) {
  if (!expected) return false;
  const want = strip(expected);
  for (let i = 0; i < minutes * 2; i++) {
    try {
      const res = await fetch(new URL(path, SITE).href, { headers: { 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(20_000) });
      if (res.ok && strip(await res.text()) === want) return true;
    } catch { /* try again */ }
    await new Promise((r) => setTimeout(r, 30_000));
  }
  return false;
}

/** One autopilot job at a time (the daily run and the Undo button share this lock). */
export function withLock(fn) {
  const file = join(DATA, 'autopilot.lock');
  let fd;
  try {
    fd = openSync(file, 'wx');
  } catch {
    const pid = Number(readFileSync(file, 'utf8')) || 0;
    let alive = false;
    try { process.kill(pid, 0); alive = true; } catch { /* stale */ }
    if (alive) return Promise.resolve({ locked: true });
    unlinkSync(file);
    fd = openSync(file, 'wx');
  }
  writeFileSync(file, String(process.pid));
  closeSync(fd);
  return Promise.resolve(fn()).finally(() => { try { unlinkSync(file); } catch { /* gone */ } });
}

/** Paths a change must never touch: the poems and other texts, dependencies, secrets, the dashboard itself. */
export const FORBIDDEN = [
  /^src\/content\//, /^held\//, /^package(-lock)?\.json$/, /^\.node-version$/, /^admin\//, /^social\//,
  /^public\/_headers$/, /^\.github\//, /^\.gitignore$/, /^tests\//, /^\.env/,
];

export function changedFiles() {
  // Porcelain lines start with a two-letter status and a space, so the output must not be trimmed.
  const raw = execFileSync('git', ['status', '--porcelain', '-z', '--untracked-files=all'], { cwd: WORK, encoding: 'utf8' });
  const out = [];
  const parts = raw.split('\0');
  for (let i = 0; i < parts.length; i++) {
    const e = parts[i];
    if (e.length < 4) continue;
    out.push(e.slice(3));
    if (e[0] === 'R' || e[0] === 'C') i++; // a rename is followed by its old path
  }
  return out.filter((f) => !f.startsWith('.autopilot/') && f !== 'node_modules');
}

/**
 * Waits until Cloudflare Pages has built and published `sha` (or a later commit), up to `minutes`.
 * Returns 'success', 'failure', or 'timeout'.
 */
export async function waitForDeploy(sha, minutes = 25) {
  const { cf, zoneIds } = await import('./cf.mjs');
  const { account } = await zoneIds();
  const host = new URL(SITE).host;
  for (let i = 0; i < minutes * 2; i++) {
    try {
      const projects = await cf(`/accounts/${account}/pages/projects`);
      const p = projects.find((x) => (x.domains ?? []).includes(host)) ?? projects[0];
      const deps = await cf(`/accounts/${account}/pages/projects/${p.name}/deployments?env=production&per_page=10`);
      const mine = deps.find((d) => d.deployment_trigger?.metadata?.commit_hash === sha);
      const stage = mine?.latest_stage;
      if (stage?.name === 'deploy' && stage.status === 'success') return 'success';
      if (stage?.status === 'failure') return 'failure';
      // A newer commit that already went live also carries this one.
      if (!mine && deps[0]?.latest_stage?.status === 'success') {
        try { git(['merge-base', '--is-ancestor', sha, deps[0].deployment_trigger.metadata.commit_hash], REPO); return 'success'; } catch { /* not yet */ }
      }
    } catch { /* try again */ }
    await new Promise((r) => setTimeout(r, 30_000));
  }
  return 'timeout';
}
