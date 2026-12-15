/**
 * Bing Webmaster Tools, read-only, through the API key in SECRETS/bing-key.
 * Docs: https://learn.microsoft.com/en-us/dotnet/api/microsoft.bing.webmaster.api.interfaces.iwebmasterapi
 */
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { SECRETS } from './config.mjs';

const KEY = join(SECRETS, 'bing-key');
const API = 'https://ssl.bing.com/webmaster/api.svc/json';
export const SITE_URL = 'https://punjabii.net/';
export const hasKey = () => existsSync(KEY);
const key = () => readFileSync(KEY, 'utf8').trim();

/** Bing answers dates as "/Date(1797329305390)/" or "/Date(1797329305390-0800)/". Returns YYYY-MM-DD or null. */
export function bingDay(s) {
  const ms = Number(/\/Date\((-?\d+)/.exec(s ?? '')?.[1]);
  return Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString().slice(0, 10) : null;
}

export async function get(method, params = {}) {
  const q = new URLSearchParams({ apikey: key(), siteUrl: SITE_URL, ...params });
  const res = await fetch(`${API}/${method}?${q}`, { signal: AbortSignal.timeout(30_000) });
  const text = await res.text();
  if (!res.ok) throw new Error(`Bing ${method}: ${res.status} ${text.slice(0, 160)}`);
  return JSON.parse(text).d;
}
