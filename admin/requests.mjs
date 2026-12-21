/**
 * Carries out what was asked from the dashboard (pause, resume, run now, undo a change). Run every few
 * minutes by pn-admin-requests.timer; does nothing when there is nothing to do.
 */
import { spawn } from 'node:child_process';
import { db, now, setFact, addEvent } from './db.mjs';
import { freshWorktree, cleanWorktree, git, buildAndTest, pushToMain, withLock, waitForDeploy } from './repo.mjs';

const pending = () => db.prepare("select * from request where status = 'new' order by id").all();
const done = (id, status, note) => db.prepare('update request set status = ?, done_at = ?, note = coalesce(?, note) where id = ?').run(status, now(), note, id);

async function undo(r) {
  const c = db.prepare('select * from change where id = ?').get(Number(r.arg));
  if (!c || !c.commit_sha || c.status === 'undone') return done(r.id, 'skipped', 'nothing to undo');
  freshWorktree();
  try {
    git(['revert', '--no-edit', c.commit_sha]);
  } catch {
    try { git(['revert', '--abort']); } catch { /* nothing to abort */ }
    return done(r.id, 'failed', 'Later changes touch the same lines, so it cannot be undone on its own.');
  }
  git(['commit', '--amend', '--quiet', '-m', `Undo autopilot #${c.id}: ${c.title}`, '-m', r.note ?? 'Undone from the dashboard.']);
  const check = await buildAndTest();
  if (!check.ok) return done(r.id, 'failed', `The undo did not build: ${check.why}`);
  const sha = pushToMain();
  const live = (await waitForDeploy(sha, 20)) === 'success';
  db.prepare("update change set status = 'undone', undone_at = ?, revert_sha = ? where id = ?").run(now(), sha, c.id);
  addEvent('undo', `Undid #${c.id}: ${c.title}${live ? '' : ' (Cloudflare still rebuilding)'}`);
  done(r.id, 'done');
}

const queue = pending();
if (queue.length) {
  const outcome = await withLock(async () => {
    for (const r of pending()) {
      try {
        if (r.action === 'pause') { setFact('autopilot.state', 'paused'); addEvent('autopilot', 'Paused from the dashboard'); done(r.id, 'done'); }
        else if (r.action === 'resume') { setFact('autopilot.state', 'on'); addEvent('autopilot', 'Switched back on from the dashboard'); done(r.id, 'done'); }
        else if (r.action === 'undo') { db.prepare("update request set status = 'working' where id = ?").run(r.id); await undo(r); }
        else if (r.action === 'run') done(r.id, 'started');
        else done(r.id, 'skipped', 'unknown request');
      } catch (e) {
        done(r.id, 'failed', e.message.slice(0, 300));
      } finally {
        cleanWorktree();
      }
    }
  });
  // "Run now" starts the normal daily run through systemd, so it outlives this short job.
  if (!outcome?.locked && db.prepare("select 1 from request where action = 'run' and status = 'started'").get()) {
    db.prepare("update request set status = 'done' where action = 'run' and status = 'started'").run();
    setFact('autopilot.forceNext', true);
    spawn('systemctl', ['--user', 'start', '--no-block', 'pn-autopilot.service'], { stdio: 'ignore' });
  }
}

// Reels the owner picked on the Post tab: start the reel maker (it makes them one at a time and quits).
import('./picks.mjs').then(({ seedPicks }) => {
  seedPicks();
  if (db.prepare("select 1 from reel_pick where status = 'chosen'").get())
    spawn('systemctl', ['--user', 'start', '--no-block', 'pn-reelmaker.service'], { stdio: 'ignore' });
});
