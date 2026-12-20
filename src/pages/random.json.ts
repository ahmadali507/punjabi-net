/** /random.json: the poems a "Random poem" button may open (indexed poems with text), as slugs. */
import type { APIRoute } from 'astro';
import { getPoems, isNarrativePart } from '~/lib/content';

export const GET: APIRoute = async () => {
  const poems = (await getPoems()).filter((p) => p.data.verses.length > 0);
  const keep = [];
  for (const p of poems) if (!(await isNarrativePart(p))) keep.push(p.id);
  return new Response(JSON.stringify(keep), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
