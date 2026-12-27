/** Pages Google is asked to skip for now (src/lib/google.mjs), for the search engines that do list them. Submitted to Bing only; not in robots.txt. */
import type { APIRoute } from 'astro';
import { bingOnlyPaths } from '~/lib/google.mjs';

export const GET: APIRoute = ({ site }) =>
  new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${bingOnlyPaths().map((p) => `<url><loc>${new URL(p, site).href}</loc></url>`).join('\n')}\n</urlset>\n`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8' } },
  );
