/**
 * Frees what the autopilot leaves on the disk: its throwaway worktree (about 1 GB with the build) and old
 * build output in the main checkout. Runs after every autopilot run through ExecStopPost, so it also
 * covers runs that were stopped, timed out or crashed. Leaves everything alone while a job holds the lock.
 *   node admin/cleanup.mjs
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA } from './config.mjs';
import { cleanWorktree, cleanBuildOutputs, WORK } from './repo.mjs';
import { addEvent } from './db.mjs';

const lock = join(DATA, 'autopilot.lock');
let busy = false;
if (existsSync(lock)) {
  try { process.kill(Number(readFileSync(lock, 'utf8')) || 0, 0); busy = true; } catch { /* stale lock */ }
}
if (busy) {
  console.log('An autopilot job is running; nothing cleaned.');
} else {
  const had = existsSync(WORK);
  cleanWorktree();
  const mb = cleanBuildOutputs();
  const msg = [had && 'the leftover autopilot worktree', mb && `${mb} MB of old local build output`].filter(Boolean).join(' and ');
  if (msg) addEvent('cleanup', `Removed ${msg}`);
  console.log(msg ? `Removed ${msg}.` : 'Nothing to clean.');
}
