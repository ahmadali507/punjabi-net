/** Background jobs for the posting queue, started by the dashboard: node postwork.mjs render|publish <id> [force] */
import { now } from './db.mjs';
import { get, update, makeSymphony } from './posts.mjs';
import { renderPost } from './postrender.mjs';
import { publishPost } from './postpublish.mjs';

const [action, id, flag] = process.argv.slice(2);
const p = get(id);
if (!p) process.exit(1);
try {
  if (action === 'symphony') {
    update(id, { status: 'rendering', busy_since: now(), error: null, video: null });
    makeSymphony(id);
    await renderPost(id);
    update(id, { status: 'draft', busy_since: null });
  } else if (action === 'render') {
    update(id, { status: 'rendering', busy_since: now(), error: null, video: null });
    await renderPost(id);
    update(id, { status: 'draft', busy_since: null });
  } else if (action === 'publish') {
    update(id, { status: 'publishing', busy_since: now(), error: null });
    await publishPost(id, { force: flag === 'force' });
    update(id, { busy_since: null });
  }
} catch (e) {
  update(id, { status: 'failed', error: String(e.message).slice(0, 400), busy_since: null });
  console.error(e);
}
process.exit(0);
