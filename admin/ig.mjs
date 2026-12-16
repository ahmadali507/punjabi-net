/**
 * Instagram through Meta's official API (token in SECRETS/ig-token, made by the app's "Unified login").
 * Read-only here; posting is a separate, approved step. The token is never logged.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { SECRETS } from './config.mjs';

const KEY = join(SECRETS, 'ig-token');
const API = 'https://graph.facebook.com/v23.0';
export const hasKey = () => existsSync(KEY);
const token = () => readFileSync(KEY, 'utf8').trim();

export async function get(path, params = {}) {
  const q = new URLSearchParams({ ...params, access_token: token() });
  const res = await fetch(`${API}/${path}?${q}`, { signal: AbortSignal.timeout(30_000) });
  const json = await res.json();
  if (json.error) throw new Error(`Instagram ${path.split('/').pop()}: ${json.error.message}`.slice(0, 200));
  return json;
}

/** The Instagram account the token belongs to: its id comes from the media owner, so ask by the saved id. */
export async function account(id) {
  return get(id, { fields: 'id,username,name,followers_count,follows_count,media_count,profile_picture_url' });
}

export async function post(path, params = {}) {
  const res = await fetch(`${API}/${path}`, { method: 'POST', body: new URLSearchParams({ ...params, access_token: token() }), signal: AbortSignal.timeout(60_000) });
  const json = await res.json();
  if (json.error) throw new Error(`Instagram ${path.split('/').pop()}: ${json.error.message}`.slice(0, 240));
  return json;
}
