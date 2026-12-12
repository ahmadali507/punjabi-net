/**
 * Login for the dashboard: one password (scrypt hash kept outside the repo), a session cookie, and a
 * lockout after wrong tries. With no password set, nobody can sign in.
 */
import { scryptSync, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { SECRETS } from './config.mjs';
import { db, now } from './db.mjs';

const FILE = join(SECRETS, 'password.json');
const COOKIE = 'pn_admin';
const SESSION_DAYS = 30;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS_IP = 5;
const MAX_FAILS_ALL = 30;
const SCRYPT = { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export const MIN_PASSWORD = 10;
export const hasPassword = () => existsSync(FILE);

export function setPassword(password) {
  if (password.length < MIN_PASSWORD) throw new Error(`Password must be at least ${MIN_PASSWORD} characters.`);
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 32, SCRYPT);
  mkdirSync(SECRETS, { recursive: true, mode: 0o700 });
  writeFileSync(FILE, JSON.stringify({ salt: salt.toString('base64'), hash: hash.toString('base64') }), { mode: 0o600 });
  db.exec('delete from session');
}

function checkPassword(password) {
  if (!hasPassword()) return false;
  const { salt, hash } = JSON.parse(readFileSync(FILE, 'utf8'));
  const want = Buffer.from(hash, 'base64');
  const got = scryptSync(password, Buffer.from(salt, 'base64'), want.length, SCRYPT);
  return timingSafeEqual(want, got);
}

const sha = (s) => createHash('sha256').update(s).digest('hex');

/** How many seconds this address must wait before another try, or 0. */
export function lockedFor(ip) {
  const since = Date.now() - WINDOW_MS;
  db.prepare('delete from login_fail where ts < ?').run(since);
  const mine = db.prepare('select count(*) n, min(ts) first from login_fail where ip = ?').get(ip);
  const all = db.prepare('select count(*) n, min(ts) first from login_fail').get();
  const hit = mine.n >= MAX_FAILS_IP ? mine : all.n >= MAX_FAILS_ALL ? all : null;
  return hit ? Math.max(1, Math.ceil((hit.first + WINDOW_MS - Date.now()) / 1000)) : 0;
}

/** Returns a Set-Cookie value on success, null on a wrong password. */
export function login(password, ip) {
  if (lockedFor(ip)) return null;
  if (!checkPassword(String(password ?? ''))) {
    db.prepare('insert into login_fail values (?,?)').run(ip, Date.now());
    return null;
  }
  db.prepare('delete from login_fail where ip = ?').run(ip);
  const token = randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5);
  db.prepare('delete from session where expires_at < ?').run(now());
  db.prepare('insert into session values (?,?,?)').run(sha(token), now(), expires.toISOString());
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_DAYS * 86400}`;
}

function tokenFrom(req) {
  const m = /(?:^|;\s*)pn_admin=([A-Za-z0-9_-]{20,})/.exec(req.headers.cookie ?? '');
  return m ? m[1] : null;
}
export function signedIn(req) {
  const t = tokenFrom(req);
  if (!t) return false;
  return Boolean(db.prepare('select 1 from session where token_hash = ? and expires_at > ?').get(sha(t), now()));
}
export function logout(req) {
  const t = tokenFrom(req);
  if (t) db.prepare('delete from session where token_hash = ?').run(sha(t));
  return `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
}
