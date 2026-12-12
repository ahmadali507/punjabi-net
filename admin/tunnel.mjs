/**
 * One-time setup of the public address: a Cloudflare tunnel from admin.punjabii.net to the dashboard
 * on 127.0.0.1, plus its DNS record. Safe to run again; it reuses what exists.
 *   node admin/tunnel.mjs
 * Writes the tunnel's run token to SECRETS/tunnel-token (read by the pn-admin-tunnel service).
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cf, zoneIds } from './cf.mjs';
import { ADMIN_HOST, PORT, SECRETS, TUNNEL_NAME } from './config.mjs';

const { zone, account } = await zoneIds();

let [tunnel] = await cf(`/accounts/${account}/cfd_tunnel?name=${TUNNEL_NAME}&is_deleted=false`);
if (!tunnel) {
  tunnel = await cf(`/accounts/${account}/cfd_tunnel`, { method: 'POST', body: { name: TUNNEL_NAME, config_src: 'cloudflare' } });
  console.log('created tunnel', tunnel.id);
} else console.log('tunnel exists', tunnel.id);

await cf(`/accounts/${account}/cfd_tunnel/${tunnel.id}/configurations`, {
  method: 'PUT',
  body: { config: { ingress: [{ hostname: ADMIN_HOST, service: `http://127.0.0.1:${PORT}` }, { service: 'http_status:404' }] } },
});
console.log('routing', ADMIN_HOST, '->', `127.0.0.1:${PORT}`);

const token = await cf(`/accounts/${account}/cfd_tunnel/${tunnel.id}/token`);
writeFileSync(join(SECRETS, 'tunnel-token'), token, { mode: 0o600 });

const target = `${tunnel.id}.cfargotunnel.com`;
const [rec] = await cf(`/zones/${zone}/dns_records?name=${ADMIN_HOST}`);
const body = { type: 'CNAME', name: ADMIN_HOST, content: target, proxied: true, comment: 'admin dashboard (tunnel to the VPS)' };
if (!rec) {
  await cf(`/zones/${zone}/dns_records`, { method: 'POST', body });
  console.log('created DNS record', ADMIN_HOST);
} else if (rec.type !== 'CNAME' || rec.content !== target || !rec.proxied) {
  await cf(`/zones/${zone}/dns_records/${rec.id}`, { method: 'PUT', body });
  console.log('updated DNS record', ADMIN_HOST);
} else console.log('DNS record already right');
