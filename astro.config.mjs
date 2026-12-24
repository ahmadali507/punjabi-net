// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { readFileSync, readdirSync } from 'node:fs';
import { execSync } from 'node:child_process';

// SEO audit 2026-12-20 (Google crawled ~3,000 pages and indexed under 100). The sitemap lists only pages with
// content of their own: a /pa poem repeats its English twin's Shahmukhi text (it points there as canonical),
// and a stanza of a qissa, var, jangnama or baran maah is read on its work's page (it is noindex).
const front = (/** @type {string} */ f) => readFileSync(f, 'utf8').split(/^---$/m)[1] ?? '';
const narrativeWorks = new Set(readdirSync('src/content/works').filter((f) => f.endsWith('.md')).filter((f) => {
  const fm = front(`src/content/works/${f}`);
  return /^kind: qissa$/m.test(fm) || /^form: (var|jangnama|baran-maah)$/m.test(fm);
}).map((f) => f.slice(0, -3)));
const narrativeParts = new Set(readdirSync('src/content/poems').filter((f) => f.endsWith('.md')).filter((f) => {
  const m = /^work:\s*\n\s+id: ([\w-]+)/m.exec(front(`src/content/poems/${f}`));
  return m && narrativeWorks.has(m[1]);
}).map((f) => f.slice(0, -3)));

// When each content file last changed (git), for <lastmod>: Google uses it to decide what to recrawl.
const lastmod = new Map();
try {
  // Cloudflare clones only the latest commit, which would date every page today: get the history first.
  const shallow = () => execSync('git rev-parse --is-shallow-repository', { encoding: 'utf8' }).trim() === 'true';
  if (shallow()) { try { execSync('git fetch --unshallow --quiet', { stdio: 'ignore', timeout: 120_000 }); } catch { /* checked next */ } }
  if (shallow()) throw new Error('no history'); // no date is better than a wrong one
  let date = '';
  for (const line of execSync('git log --format=%%%cI --name-only -- src/content', { encoding: 'utf8', maxBuffer: 1 << 28 }).split('\n')) {
    if (line.startsWith('%')) date = line.slice(1);
    else if (line && !lastmod.has(line)) lastmod.set(line, date);
  }
} catch { /* no git: no lastmod */ }
const fileOf = (/** @type {string} */ path) => {
  const m = /^\/(?:pa\/)?(poets|works|poems|dictionary|proverbs|forms)\/([^/]+)$/.exec(path);
  if (!m) return null;
  const dir = `src/content/${m[1]}`;
  for (const ext of ['md', 'json']) if (lastmod.has(`${dir}/${m[2]}.${ext}`)) return `${dir}/${m[2]}.${ext}`;
  return null;
};

// The production domain. Canonical URLs, hreflang, the sitemap, robots.txt, llms.txt, OG images and JSON-LD all follow it.
export default defineConfig({
  site: 'https://punjabii.net',
  output: 'static',
  // The preview server builds into dist-preview (with layout fixtures); production uses dist.
  outDir: process.env.PN_OUT || './dist',
  trailingSlash: 'never',
  // Inline CSS: the stylesheets are small, and this removes render-blocking requests.
  build: { format: 'file', inlineStylesheets: 'always' },
  i18n: {
    locales: ['en', 'pa'],
    defaultLocale: 'en',
    routing: { prefixDefaultLocale: false },
  },
  integrations: [
    sitemap({
      i18n: { defaultLocale: 'en', locales: { en: 'en', pa: 'pnb' } },
      // Only pages meant to rank: not search results, the 404 page or the form's thank-you/error pages (all noindex).
      filter: (page) => {
        const p = new URL(page).pathname;
        if (/\/(search|saved|404|contribute\/(thanks|error))$/.test(p) || p.startsWith('/pa/poems/')) return false;
        const m = /^\/poems\/([^/]+)$/.exec(p);
        return !(m && narrativeParts.has(m[1]));
      },
      serialize: (item) => {
        const p = new URL(item.url).pathname;
        // Poems have no translated twin in the sitemap (see above): no hreflang pair for them.
        if (/^\/poems\//.test(p)) delete item.links;
        const f = fileOf(p);
        if (f) item.lastmod = lastmod.get(f);
        return item;
      },
      // One sitemap per section (sitemap-poets-0.xml, …), so Search Console reports indexing per section.
      // Pages in no section (home, lists, about, forms) go to sitemap-pages-0.xml.
      chunks: Object.fromEntries(['poets', 'works', 'poems', 'dictionary', 'proverbs'].map((s) => [s,
        (item) => (new RegExp(`^/(pa/)?${s}/`).test(new URL(item.url).pathname) ? item : undefined)])),
    }),
  ],
  devToolbar: { enabled: false },
  // Lets the dev/preview server answer through a Cloudflare quick tunnel (preview only).
  vite: {
    server: { allowedHosts: ['.trycloudflare.com'] },
    preview: { allowedHosts: ['.trycloudflare.com'] },
  },
});
