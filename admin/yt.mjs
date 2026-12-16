/**
 * YouTube (Data API + Analytics API) with the channel owner's sign-in (OAuth, refresh token in SECRETS/yt-token.json,
 * client in SECRETS/yt-client.json). The refresh token never leaves the server and is never logged.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { SECRETS } from './config.mjs';

const TOKEN = join(SECRETS, 'yt-token.json'), CLIENT = join(SECRETS, 'yt-client.json');
export const hasKey = () => existsSync(TOKEN) && existsSync(CLIENT);

let cached = null;
export async function accessToken() {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const c = JSON.parse(readFileSync(CLIENT, 'utf8')), t = JSON.parse(readFileSync(TOKEN, 'utf8'));
  const res = await fetch(c.token_uri, {
    method: 'POST',
    body: new URLSearchParams({ client_id: c.client_id, client_secret: c.client_secret, refresh_token: t.refresh_token, grant_type: 'refresh_token' }),
    signal: AbortSignal.timeout(20_000),
  });
  const j = await res.json();
  if (!j.access_token) throw new Error(`YouTube sign-in failed: ${j.error_description ?? j.error ?? res.status}`);
  cached = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return cached.token;
}

export async function get(url, params = {}) {
  const res = await fetch(`${url}?${new URLSearchParams(params)}`, { headers: { Authorization: `Bearer ${await accessToken()}` }, signal: AbortSignal.timeout(30_000) });
  const j = await res.json();
  if (j.error) throw new Error(`YouTube ${url.split('/').slice(-1)[0]}: ${j.error.message}`.slice(0, 220));
  return j;
}
export const data = (path, params) => get(`https://www.googleapis.com/youtube/v3/${path}`, params);
export const analytics = (params) => get('https://youtubeanalytics.googleapis.com/v2/reports', params);
