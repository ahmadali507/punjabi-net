/**
 * The admin dashboard server. Listens on 127.0.0.1 only; the public address admin.punjabii.net reaches
 * it through a Cloudflare tunnel. Every page needs a signed-in session.
 */
import { createServer } from 'node:http';
import { spawn, execFile } from 'node:child_process';
import { readFileSync, statSync, createReadStream, createWriteStream, unlinkSync, renameSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { join, extname, normalize } from 'node:path';
import { ADMIN_DIR, ADMIN_HOST, PORT, DATA } from './config.mjs';
import { db, now, fact } from './db.mjs';
import { hasPassword, login, logout, signedIn, lockedFor } from './auth.mjs';
import { layout, esc, toast } from './ui.mjs';
import * as pages from './pages.mjs';
import { postPage, waiting } from './postpage.mjs';
import * as P from './posts.mjs';
import * as PK from './picks.mjs';

const STATIC = join(ADMIN_DIR, 'static');
const TYPES = { '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
const ASSET = String(Math.max(...['admin.css', 'admin.js', 'post.js'].map((f) => statSync(join(STATIC, f)).mtimeMs | 0)));
const ROUTES = {
  '/': ['today', 'Today', pages.today],
  '/search': ['search', 'Search', pages.search],
  '/social': ['social', 'Social', pages.social],
  '/post': ['post', 'Post', postPage],
  '/changes': ['changes', 'Site changes', pages.changes],
  '/autopilot': ['autopilot', 'Autopilot', pages.autopilot],
};
const HEADERS = {
  'Content-Security-Policy': "default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; media-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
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

function readForm(req, limit = 4096) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('too large')); req.destroy(); } else chunks.push(c);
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


/** Serve a file with Range support (browsers seek audio and video with it; Instagram fetches the video this way). */
function serveFile(req, res, file, type, extra = {}) {
  let size;
  try { size = statSync(file).size; } catch { return send(res, 404, 'Not found'); }
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  let [a, b] = [0, size - 1];
  if (m) { a = m[1] === '' ? size - Number(m[2]) : Number(m[1]); b = m[1] !== '' && m[2] !== '' ? Math.min(Number(m[2]), size - 1) : size - 1; }
  if (a > b || a < 0 || a >= size) return send(res, 416, '', { 'Content-Range': `bytes */${size}` });
  res.writeHead(m ? 206 : 200, { 'Content-Type': type, 'Content-Length': b - a + 1, 'Accept-Ranges': 'bytes', ...(m ? { 'Content-Range': `bytes ${a}-${b}/${size}` } : {}), 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', ...extra });
  if (req.method === 'HEAD') return res.end();
  createReadStream(file, { start: a, end: b }).pipe(res);
}
function readJson(req, limit = 65536) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}
const json = (res, code, obj) => send(res, code, JSON.stringify(obj), { 'Content-Type': 'application/json; charset=utf-8' });
const work = (action, id, flag = '') => spawn(process.execPath, [join(ADMIN_DIR, 'postwork.mjs'), action, String(id), flag].filter(Boolean), { detached: true, stdio: 'ignore' }).unref();
const MAX_AUDIO = 120 * 1024 * 1024;

/** A still from the reel (360 px wide), made once and kept beside the video until both are deleted. */
function poster(res, id) {
  const video = P.mediaPath(id, 'video.mp4'), still = P.mediaPath(id, 'poster.jpg');
  const out = () => send(res, 200, readFileSync(still), { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=300' });
  let made = 0, at;
  try { at = statSync(video).mtimeMs; } catch { return send(res, 404, 'Not found'); }
  try { made = statSync(still).mtimeMs; } catch { /* not made yet */ }
  if (made >= at) return out();
  const tmp = P.mediaPath(id, `poster-${process.pid}-${Date.now()}.jpg`);
  execFile(P.FFMPEG, ['-y', '-loglevel', 'error', '-ss', '3', '-i', video, '-frames:v', '1', '-vf', 'scale=360:-2', '-q:v', '4', tmp], { timeout: 20_000 }, (e) => {
    try { if (e) throw e; renameSync(tmp, still); out(); } catch { try { unlinkSync(tmp); } catch { /* never written */ } if (!res.headersSent) send(res, 404, 'Not found'); }
  });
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


    // Instagram fetches the video from a private, short-lived link while a post is going out.
    const pub = /^\/m\/([a-f0-9]{48})\.mp4$/.exec(path);
    if (pub && (req.method === 'GET' || req.method === 'HEAD')) {
      const link = fact(`post.link.${pub[1]}`);
      if (!link || link.exp < Date.now()) return send(res, 404, 'Not found');
      return serveFile(req, res, P.mediaPath(link.id, 'video.mp4'), 'video/mp4');
    }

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
      return redirect(res, `${back && ROUTES[back] ? back : '/autopilot'}?done=${action}`);
    }

    // The owner picks the next reels: "choose" sends a contender to the reel maker (requests.mjs starts it).
    if (path === '/post/pick' && req.method === 'POST') {
      if (!sameOrigin(req)) return send(res, 403, 'Forbidden');
      const form = await readForm(req, 4096);
      const k = PK.pick(form.get('id'));
      const action = form.get('action');
      if (k && action === 'choose' && ['open', 'failed'].includes(k.status)) PK.setPick(k.id, { status: 'chosen', chosen_at: now(), note: (form.get('note') ?? '').trim().slice(0, 400) || null });
      if (k && action === 'cancel' && k.status === 'chosen') PK.setPick(k.id, { status: 'open', chosen_at: null });
      if (k && action === 'drop' && ['open', 'failed'].includes(k.status)) PK.setPick(k.id, { status: 'dropped' });
      if (k && action === 'restore' && k.status === 'dropped') PK.setPick(k.id, { status: 'open' });
      const did = { choose: 'chosen', cancel: 'cancelled', drop: 'dropped', restore: 'restored' }[action];
      return redirect(res, k && did ? `/post?done=${did}&pick=${k.id}&kind=${k.kind}#picks` : '/post#picks');
    }

    const pm = /^\/post\/(\d+)\/(audio|video|ytvideo|poster)$/.exec(path);
    if (pm && req.method === 'GET') {
      const p = P.get(pm[1]);
      if (!p) return send(res, 404, 'Not found');
      if (pm[2] === 'poster') return poster(res, p.id);
      if (pm[2] === 'audio' && (p.tap || !p.audio)) return send(res, 404, 'Not found');
      return serveFile(req, res, pm[2] === 'audio' ? p.audio : P.mediaPath(p.id, pm[2] === 'ytvideo' ? 'video-yt.mp4' : 'video.mp4'), pm[2] === 'audio' ? (p.audio.endsWith('.m4a') ? 'audio/mp4' : 'audio/mpeg') : 'video/mp4', url.searchParams.get('dl') ? { 'Content-Disposition': `attachment; filename="punjabii-${p.id}.mp4"` } : {});
    }
    if (path === '/post/audio' && req.method === 'POST') {
      if (!sameOrigin(req)) return json(res, 403, { error: 'Forbidden' });
      const p = P.get(url.searchParams.get('id'));
      if (!p || p.status === 'posted') return json(res, 404, { error: 'No such post' });
      if (Number(req.headers['content-length'] ?? 0) > MAX_AUDIO) return json(res, 413, { error: 'That file is too big (limit 120 MB).' });
      P.ensureDir(p.id);
      const file = P.mediaPath(p.id, 'audio.bin');
      let got = 0;
      req.on('data', (c) => { got += c.length; if (got > MAX_AUDIO) req.destroy(); });
      try { await pipeline(req, createWriteStream(file, { mode: 0o600 })); } catch { try { unlinkSync(file); } catch {} return json(res, 400, { error: 'Upload stopped.' }); }
      try {
        const secs = P.probeAudio(file);
        P.update(p.id, { note: null, card_at: null, sung: null, tap: 0, audio: file, audio_secs: secs, a_from: 0, a_to: Math.min(secs, P.MAX_SECONDS), video: null, status: 'draft', error: null });
      } catch (e) { try { unlinkSync(file); } catch {} return json(res, 400, { error: e.message }); }
      return json(res, 200, { ok: true });
    }
    if (path === '/post/save' && req.method === 'POST') {
      if (!sameOrigin(req)) return json(res, 403, { error: 'Forbidden' });
      let b; try { b = await readJson(req); } catch { return json(res, 400, { error: 'Bad request' }); }
      const p = P.get(b.id);
      if (!p || p.status === 'posted') return json(res, 404, { error: 'No such post' });
      const f = {};
      if (b.mode === 'tap') {
        const len = Number(b.length);
        if (!(len >= 10 && len <= P.MAX_SECONDS)) return json(res, 400, { error: 'Give the length of the part you will use, between 10 and 180 seconds.' });
        Object.assign(f, { note: null, card_at: null, tap: 1, audio: 'tap-along', audio_secs: len, a_from: 0, a_to: len, video: null, status: 'draft', error: null });
      }
      if ('singer' in b) f.singer = String(b.singer ?? '').trim().slice(0, 80);
      if ('a_from' in b || 'a_to' in b) {
        const from = Number(b.a_from), to = Number(b.a_to);
        if (!(from >= 0) || !(to > from + 5) || to > (p.audio_secs ?? 0) + 0.5) return json(res, 400, { error: 'Check the start and end times: the end must be after the start and inside the audio.' });
        f.a_from = from; f.a_to = Math.min(to, from + P.MAX_SECONDS); f.video = null;
      }
      if (Array.isArray(b.sung)) {
        const n = P.poem(p.poem).lines.length;
        f.sung = JSON.stringify(Array.from({ length: n }, (_, i) => (typeof b.sung[i] === 'string' && b.sung[i].trim() ? b.sung[i].trim().slice(0, 300) : null))); f.video = null;
      }
      if (Array.isArray(b.timings)) {
        const n = P.poem(p.poem).lines.length, dur = Math.min(P.MAX_SECONDS, (p.a_to ?? p.audio_secs) - (p.a_from ?? 0));
        f.timings = JSON.stringify(P.cleanTimings(b.timings, n, dur)); f.video = null;
      }
      P.update(p.id, f);
      return json(res, 200, { ok: true });
    }
    if (path === '/post/act' && req.method === 'POST') {
      if (!sameOrigin(req)) return send(res, 403, 'Forbidden');
      const form = await readForm(req, 16384);
      const p = P.get(form.get('id'));
      const back = `/post?id=${p?.id ?? ''}`;
      if (!p || p.status === 'posted') return redirect(res, '/post');
      const action = form.get('action');
      const busy = ['rendering', 'publishing'].includes(p.status) && p.busy_since && Date.now() - Date.parse(p.busy_since) < 15 * 60_000;
      let did = '';
      if (busy) return redirect(res, `${back}&done=busy`);
      if (action === 'symphony') { P.update(p.id, { status: 'rendering', busy_since: now(), error: null }); work('symphony', p.id); did = 'rendering'; }
      if (action === 'render' && p.audio) { P.update(p.id, { status: 'rendering', busy_since: now(), error: null }); work('render', p.id); did = 'rendering'; }
      if (action === 'handposted' && p.tap && p.video) {
        P.update(p.id, { status: 'posted', posted_at: now(), results: JSON.stringify({ manual: { id: 'by hand', url: null } }), caption: (form.get('caption') ?? p.caption ?? '').trim().slice(0, 2000) });
        P.deleteMedia(p.id);
        return redirect(res, `${back}&done=posted`);
      }
      if (action === 'unschedule' && p.status === 'scheduled') { P.update(p.id, { status: 'draft' }); return redirect(res, `${back}&done=unscheduled`); }
      if (action === 'caption' || action === 'publish' || action === 'schedule') {
        const cap = (form.get('caption') ?? '').replace(/\r/g, '').trim().slice(0, 2000);
        const pf = form.getAll('pf').filter((x) => ['youtube', 'instagram'].includes(x));
        P.update(p.id, { caption: cap, ...(pf.length ? { platforms: JSON.stringify(pf) } : {}) });
        const go = form.get('approve') === '1' && p.video && pf.length;
        did = action === 'caption' ? 'caption' : !go ? 'notapproved' : action === 'schedule' ? 'scheduled' : 'publishing';
        if (action === 'schedule' && go) P.update(p.id, { status: 'scheduled', error: null });
        if (action === 'publish' && go) {
          P.update(p.id, { status: 'publishing', busy_since: now(), error: null });
          work('publish', p.id, form.get('force') === '1' ? 'force' : '');
        }
      }
      return redirect(res, did ? `${back}&done=${did}` : back);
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
      return send(res, 200, layout({ title, active, body: render(url.searchParams), asset: ASSET, synced: pages.lastSync(), autopilot: autoState(), waiting: waiting().length, flash: toast(url.searchParams) }));
    }
    return send(res, 404, layout({ title: 'Not found', active: '', body: '<div class="head"><h1>Page not found</h1><p>That address does not exist here.</p></div><p><a class="btn primary" href="/">Go to Today</a></p>', asset: ASSET, synced: pages.lastSync(), autopilot: autoState() }));
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(res, 500, 'Something went wrong.');
    else res.end();
  }
});

server.listen(PORT, '127.0.0.1', () => console.log(`admin dashboard on http://127.0.0.1:${PORT} (public: https://${ADMIN_HOST})`));
