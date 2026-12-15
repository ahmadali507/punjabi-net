/**
 * The admin dashboard server. Listens on 127.0.0.1 only; the public address admin.punjabii.net reaches
 * it through a Cloudflare tunnel. Every page needs a signed-in session.
 */
import { createServer } from 'node:http';
import { readFileSync, statSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';
import { ADMIN_DIR, ADMIN_HOST, PORT, DATA } from './config.mjs';
import { db, now, fact } from './db.mjs';
import { hasPassword, login, logout, signedIn, lockedFor } from './auth.mjs';
import { layout, esc } from './ui.mjs';
import * as pages from './pages.mjs';

const STATIC = join(ADMIN_DIR, 'static');
const TYPES = { '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
const ASSET = String(Math.max(...['admin.css', 'admin.js'].map((f) => statSync(join(STATIC, f)).mtimeMs | 0)));
const ROUTES = {
  '/': ['today', 'Today', pages.today],
  '/search': ['search', 'Search', pages.search],
  '/social': ['social', 'Social', pages.social],
  '/changes': ['changes', 'Site changes', pages.changes],
  '/autopilot': ['autopilot', 'Autopilot', pages.autopilot],
};
const HEADERS = {
  'Content-Security-Policy': "default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
  'Strict-Transport-Security': 'max-age=31536000',
  'Cache-Control': 'no-store',
};

function send(res, code, body, headers = {}) {
  res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8', ...HEADERS, ...headers });
  res.end(body);
}
const redirect = (res, to, headers = {}) => send(res, 303, '', { Location: to, ...headers });

function readForm(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 4096) { reject(new Error('too large')); req.destroy(); } else chunks.push(c);
    });
    req.on('end', () => resolve(new URLSearchParams(Buffer.concat(chunks).toString('utf8'))));
    req.on('error', reject);
  });
}

/** A form post must come from this dashboard's own pages. */
function sameOrigin(req) {
  // Behind the tunnel the Host header is the local address, so trust the browser's own signal first.
  if (req.headers['sec-fetch-site'] === 'same-origin') return true;
  const origin = req.headers.origin;
  if (!origin) return false;
  let host;
  try { host = new URL(origin).host; } catch { return false; }
  return [req.headers.host, req.headers['x-forwarded-host'], ADMIN_HOST].includes(host);
}

function loginPage(message = '') {
  const body = hasPassword()
    ? `<form method="post" action="/login" class="login">
  <label for="pw">Password</label>
  <input id="pw" name="password" type="password" autocomplete="current-password" required autofocus>
  <button type="submit">Sign in</button>
  ${message ? `<p class="error" role="alert">${esc(message)}</p>` : ''}
</form>`
    : '<p class="login-note">No password has been set yet, so nobody can sign in.</p>';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>Sign in · punjabii.net admin</title>
<link rel="icon" href="/static/favicon.svg"><link rel="stylesheet" href="/static/admin.css?v=${ASSET}"></head>
<body class="login-page"><main><h1><img src="/static/favicon.svg" alt="" width="28" height="28">punjabii.net <span>admin</span></h1>${body}</main></body></html>`;
}

const autoState = () => (fact('autopilot.state', 'on') === 'paused' ? 'paused' : 'on');

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const path = url.pathname;
    const ip = String(req.headers['cf-connecting-ip'] ?? req.socket.remoteAddress ?? '');

    if (req.method === 'GET' && path.startsWith('/static/')) {
      const file = normalize(join(STATIC, path.slice(8)));
      const type = TYPES[extname(file)];
      if (!file.startsWith(STATIC + '/') || !type) return send(res, 404, 'Not found');
      try {
        return send(res, 200, readFileSync(file), { 'Content-Type': type, 'Cache-Control': 'public, max-age=3600' });
      } catch { return send(res, 404, 'Not found'); }
    }
    if (path === '/healthz') return send(res, 200, 'ok', { 'Content-Type': 'text/plain' });

    if (path === '/login') {
      if (req.method === 'GET') return signedIn(req) ? redirect(res, '/') : send(res, 200, loginPage());
      if (req.method === 'POST') {
        if (!sameOrigin(req)) return send(res, 403, loginPage('Please try again from this page.'));
        const wait = lockedFor(ip);
        if (wait) return send(res, 429, loginPage(`Too many wrong tries. Wait ${Math.ceil(wait / 60)} minutes.`), { 'Retry-After': String(wait) });
        const form = await readForm(req);
        const cookie = login(form.get('password'), ip);
        if (!cookie) return send(res, 401, loginPage('Wrong password.'));
        return redirect(res, '/', { 'Set-Cookie': cookie });
      }
      return send(res, 405, 'Method not allowed');
    }

    if (!signedIn(req)) return req.method === 'GET' ? redirect(res, '/login') : send(res, 401, 'Sign in first');

    if (path === '/logout' && req.method === 'POST') {
      if (!sameOrigin(req)) return send(res, 403, 'Forbidden');
      return redirect(res, '/login', { 'Set-Cookie': logout(req) });
    }
    if (path === '/request' && req.method === 'POST') {
      if (!sameOrigin(req)) return send(res, 403, 'Forbidden');
      const form = await readForm(req);
      const action = form.get('action');
      const arg = form.get('arg') ?? '';
      if (!['pause', 'resume', 'run', 'undo'].includes(action) || !/^\d{0,9}$/.test(arg)) return send(res, 400, 'Bad request');
      if (!db.prepare("select 1 from request where action = ? and arg = ? and status in ('new','working')").get(action, arg)) {
        db.prepare('insert into request (ts, action, arg) values (?,?,?)').run(now(), action, arg);
      }
      const back = form.get('back');
      return redirect(res, back && ROUTES[back] ? back : '/autopilot');
    }
    const shot = /^\/shot\/(\d+)\/([a-z]+-\d-(?:desktop|phone)\.jpg)$/.exec(path);
    if (shot && req.method === 'GET') {
      try {
        return send(res, 200, readFileSync(join(DATA, 'shots', shot[1], shot[2])), { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400' });
      } catch { return send(res, 404, 'Not found'); }
    }
    const route = ROUTES[path];
    if (route && req.method === 'GET') {
      const [active, title, render] = route;
      return send(res, 200, layout({ title, active, body: render(url.searchParams), asset: ASSET, synced: pages.lastSync(), autopilot: autoState() }));
    }
    return send(res, 404, layout({ title: 'Not found', active: '', body: '<div class="head"><h1>Page not found</h1></div>', asset: ASSET, synced: pages.lastSync() }));
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(res, 500, 'Something went wrong.');
    else res.end();
  }
});

server.listen(PORT, '127.0.0.1', () => console.log(`admin dashboard on http://127.0.0.1:${PORT} (public: https://${ADMIN_HOST})`));
