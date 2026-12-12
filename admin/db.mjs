/** The dashboard's database: one SQLite file on the VPS (node:sqlite, no dependency). */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DATA } from './config.mjs';

mkdirSync(DATA, { recursive: true, mode: 0o700 });
export const db = new DatabaseSync(join(DATA, 'admin.db'));
db.exec(`
pragma journal_mode = wal;
pragma busy_timeout = 4000;
create table if not exists metric (source text, day text, key text, value real, primary key (source, day, key)) without rowid;
create table if not exists toplist (source text, kind text, name text, value real, primary key (source, kind, name)) without rowid;
create table if not exists fact (key text primary key, value text, updated_at text) without rowid;
create table if not exists connection (name text primary key, label text, status text, detail text, checked_at text, sort integer) without rowid;
create table if not exists event (id integer primary key, ts text, kind text, text text);
create table if not exists run (id integer primary key, started_at text, finished_at text, status text, summary text);
create table if not exists change (
  id integer primary key, title text, kind text, size text, status text, why text, what text,
  commit_sha text, shipped_at text, undone_at text, shots text, result text, verdict text);
create table if not exists request (id integer primary key, ts text, action text, arg text, status text default 'new', done_at text, note text);
create table if not exists session (token_hash text primary key, created_at text, expires_at text) without rowid;
create table if not exists login_fail (ip text, ts integer);
create table if not exists autorun (id integer primary key, started_at text, finished_at text, status text, summary text, change_id integer, cost_usd real);
`);
// Columns added after the first version.
for (const col of ['pages text', 'files text', 'revert_sha text', 'measure text', 'live_checked_at text']) {
  try { db.exec(`alter table change add column ${col}`); } catch { /* already there */ }
}

export const now = () => new Date().toISOString();

export function setMetric(source, day, key, value) {
  db.prepare('insert into metric values (?,?,?,?) on conflict do update set value = excluded.value').run(source, day, key, value);
}
/** Values of one metric for the last n complete days, oldest first: [{day, value}] with gaps filled as null. */
export function series(source, key, days) {
  const rows = db.prepare('select day, value from metric where source = ? and key = ? and day >= ? order by day').all(source, key, days[0]);
  const m = new Map(rows.map((r) => [r.day, r.value]));
  return days.map((d) => (m.has(d) ? m.get(d) : null));
}
export function setFact(key, value) {
  db.prepare('insert into fact values (?,?,?) on conflict do update set value = excluded.value, updated_at = excluded.updated_at')
    .run(key, typeof value === 'string' ? value : JSON.stringify(value), now());
}
export function fact(key, fallback = null) {
  const r = db.prepare('select value from fact where key = ?').get(key);
  if (!r) return fallback;
  try { return JSON.parse(r.value); } catch { return r.value; }
}
export function setConnection(name, label, status, detail, sort = 50) {
  db.prepare(`insert into connection values (?,?,?,?,?,?) on conflict do update set
    label = excluded.label, status = excluded.status, detail = excluded.detail, checked_at = excluded.checked_at, sort = excluded.sort`)
    .run(name, label, status, detail, now(), sort);
}
export const connections = () => db.prepare('select * from connection order by sort, label').all();
export const connection = (name) => db.prepare('select * from connection where name = ?').get(name);
export function addEvent(kind, text) {
  db.prepare('insert into event (ts, kind, text) values (?,?,?)').run(now(), kind, text);
}
export function setToplist(source, kind, rows) {
  db.prepare('delete from toplist where source = ? and kind = ?').run(source, kind);
  const ins = db.prepare('insert or replace into toplist values (?,?,?,?)');
  for (const [name, value] of rows) ins.run(source, kind, name, value);
}
export const toplist = (source, kind, limit = 8) =>
  db.prepare('select name, value from toplist where source = ? and kind = ? order by value desc limit ?').all(source, kind, limit);

/** The last n complete UTC days, oldest first, as YYYY-MM-DD. */
export function lastDays(n, end = new Date()) {
  const out = [];
  for (let i = n; i >= 1; i--) out.push(new Date(end.getTime() - i * 864e5).toISOString().slice(0, 10));
  return out;
}
