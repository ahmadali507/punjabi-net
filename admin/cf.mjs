/** Small Cloudflare API client. The token is read from SECRETS and never logged. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SECRETS, ZONE } from './config.mjs';

const API = 'https://api.cloudflare.com/client/v4';
const token = () => readFileSync(join(SECRETS, 'cloudflare-token'), 'utf8').trim();

export class CfError extends Error {}

export async function cf(path, { method = 'GET', body } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { Authorization: `Bearer ${token()}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  const json = await res.json().catch(() => ({}));
  if (!json.success) throw new CfError((json.errors ?? []).map((e) => e.message).join('; ') || `HTTP ${res.status}`);
  return json.result;
}

export async function gql(query) {
  const res = await fetch(`${API}/graphql`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
    signal: AbortSignal.timeout(30_000),
  });
  const json = await res.json().catch(() => ({}));
  if (json.errors?.length) throw new CfError(json.errors.map((e) => e.message).join('; '));
  if (!json.data) throw new CfError(`HTTP ${res.status}`);
  return json.data;
}

let ids;
/** { zone, account } ids for the site's zone. */
export async function zoneIds() {
  if (!ids) {
    const [z] = await cf(`/zones?name=${ZONE}`);
    if (!z) throw new CfError(`The token cannot see the zone ${ZONE}.`);
    ids = { zone: z.id, account: z.account.id };
  }
  return ids;
}
