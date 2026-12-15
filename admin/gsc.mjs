/**
 * Google Search Console, read-only, through a service account (key in SECRETS/gsc-key.json).
 * No dependency: the sign-in token is a JWT signed with node:crypto.
 */
import { createSign } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { SECRETS, ZONE } from './config.mjs';

const KEY = join(SECRETS, 'gsc-key.json');
const API = 'https://www.googleapis.com/webmasters/v3';
export const hasKey = () => existsSync(KEY);

let cached = null;
async function accessToken() {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const key = JSON.parse(readFileSync(KEY, 'utf8'));
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const iat = Math.floor(Date.now() / 1000);
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
    iss: key.client_email, scope: 'https://www.googleapis.com/auth/webmasters.readonly',
    aud: key.token_uri ?? 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600,
  })}`;
  const sig = createSign('RSA-SHA256').update(unsigned).sign(key.private_key).toString('base64url');
  const res = await fetch(key.token_uri ?? 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${sig}` }),
    signal: AbortSignal.timeout(20_000),
  });
  const json = await res.json();
  if (!json.access_token) throw new Error(`Google sign-in failed: ${json.error_description ?? json.error ?? res.status}`);
  cached = { token: json.access_token, exp: Date.now() + json.expires_in * 1000 };
  return cached.token;
}

export const serviceEmail = () => (hasKey() ? JSON.parse(readFileSync(KEY, 'utf8')).client_email : null);

async function call(path, body) {
  const res = await fetch(path.startsWith('https://') ? path : API + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${await accessToken()}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error?.message ?? `HTTP ${res.status}`);
  return json;
}

/** The property for the site: the domain property if the account can see it, else the URL-prefix one. */
export async function property() {
  const { siteEntry = [] } = await call('/sites');
  const ok = siteEntry.filter((s) => s.permissionLevel !== 'siteUnverifiedUser');
  const pick = ok.find((s) => s.siteUrl === `sc-domain:${ZONE}`) ?? ok.find((s) => s.siteUrl.replace(/\/$/, '') === `https://${ZONE}`);
  if (!pick) {
    const seen = siteEntry.map((s) => s.siteUrl).join(', ') || 'none';
    throw new Error(`The service account cannot see the ${ZONE} property yet (it sees: ${seen}). Add it as a user in Search Console.`);
  }
  return pick.siteUrl;
}

export async function query(site, body) {
  const out = await call(`/sites/${encodeURIComponent(site)}/searchAnalytics/query`, { dataState: 'all', ...body });
  return out.rows ?? [];
}

export async function sitemaps(site) {
  return (await call(`/sites/${encodeURIComponent(site)}/sitemaps`)).sitemap ?? [];
}

/** Google's index status for one page (URL Inspection API: about 2,000 a day per property). */
export async function inspect(site, url) {
  const r = await call('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', { inspectionUrl: url, siteUrl: site, languageCode: 'en' });
  return r.inspectionResult ?? {};
}

/** Every row of a Search Analytics query, page by page (25,000 rows a page). */
export async function queryAll(site, body) {
  const out = [];
  for (let start = 0; ; start += 25_000) {
    const rows = await query(site, { ...body, rowLimit: 25_000, startRow: start });
    out.push(...rows);
    if (rows.length < 25_000) return out;
  }
}
