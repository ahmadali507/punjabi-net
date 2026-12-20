/**
 * Small things that bring readers back, all in the browser (no accounts, nothing sent anywhere):
 *  - a reading list ("Save" on a poem, the bookmark in the bar, the /saved page), kept in localStorage;
 *  - "Random poem" buttons ([data-random]), which pick from /random.json;
 *  - the home page's poem of the day ([data-potd]), which changes at local midnight.
 */
const KEY = 'pn-saved';

export interface Saved { url: string; title: string; roman?: string; poet: string; at: number }

export function readSaved(): Saved[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => x && typeof x.url === 'string') : [];
  } catch { return []; }
}
function writeSaved(list: Saved[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, 500))); } catch { /* storage full or blocked */ }
  syncCount();
}
const samePath = (a: string, b: string) => new URL(a, location.origin).pathname.replace(/^\/pa(?=\/)/, '') === new URL(b, location.origin).pathname.replace(/^\/pa(?=\/)/, '');

/** The bookmark in the bar shows how many poems are saved. */
function syncCount() {
  const n = readSaved().length;
  for (const el of document.querySelectorAll<HTMLElement>('[data-saved-count]')) {
    el.textContent = n ? String(n) : '';
    el.hidden = !n;
  }
}

/** The Save button in a poem's reading tools. */
function initSaveButton() {
  const btn = document.querySelector<HTMLButtonElement>('[data-save]');
  if (!btn) return;
  const url = location.pathname;
  const label = btn.querySelector<HTMLElement>('[data-save-label]');
  const sync = () => {
    const on = readSaved().some((s) => samePath(s.url, url));
    btn.setAttribute('aria-pressed', String(on));
    if (label) label.textContent = (on ? btn.dataset.on : btn.dataset.off) ?? '';
  };
  btn.addEventListener('click', () => {
    const list = readSaved();
    const i = list.findIndex((s) => samePath(s.url, url));
    if (i >= 0) list.splice(i, 1);
    else list.unshift({ url, title: btn.dataset.title ?? document.title, roman: btn.dataset.roman || undefined, poet: btn.dataset.poet ?? '', at: Date.now() });
    writeSaved(list);
    sync();
  });
  sync();
}

/** The /saved page: the list, newest first, each with a remove button. */
function initSavedPage() {
  const box = document.querySelector<HTMLElement>('[data-saved-list]');
  if (!box) return;
  const empty = document.querySelector<HTMLElement>('[data-saved-empty]');
  const pa = document.documentElement.lang !== 'en';
  const render = () => {
    const list = readSaved();
    box.replaceChildren(...list.map((s) => {
      const li = document.createElement('li');
      li.className = 'saved-row';
      const a = document.createElement('a');
      a.href = pa ? `/pa${new URL(s.url, location.origin).pathname.replace(/^\/pa(?=\/)/, '')}` : new URL(s.url, location.origin).pathname.replace(/^\/pa(?=\/)/, '');
      a.className = 'saved-row__title';
      a.lang = 'pnb';
      a.dir = 'rtl';
      a.textContent = s.title;
      const meta = document.createElement('span');
      meta.className = 'saved-row__meta muted';
      meta.textContent = [s.poet, !pa && s.roman].filter(Boolean).join(' · ');
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'tool';
      rm.textContent = box.dataset.remove ?? '×';
      rm.addEventListener('click', () => { writeSaved(readSaved().filter((x) => !samePath(x.url, s.url))); render(); });
      li.append(a, meta, rm);
      return li;
    }));
    if (empty) empty.hidden = list.length > 0;
  };
  render();
}

/** "Random poem": fetch the list once, then go to any poem but this one. */
function initRandom() {
  let pool: Promise<string[]> | undefined;
  document.addEventListener('click', async (e) => {
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('[data-random]');
    if (!a) return;
    e.preventDefault();
    pool ??= fetch('/random.json').then((r) => r.json()).catch(() => []);
    const slugs = (await pool).filter((s) => !location.pathname.endsWith(`/${s}`));
    if (!slugs.length) { location.href = a.href; return; }
    const pick = slugs[Math.floor(Math.random() * slugs.length)];
    location.href = `${document.documentElement.lang === 'en' ? '' : '/pa'}/poems/${pick}`;
  });
}

/** The home page's poem of the day: the build picks one, the browser re-picks for the reader's own date. */
function initPoemOfDay() {
  const box = document.querySelector<HTMLElement>('[data-potd]');
  const data = document.getElementById('potd-data');
  if (!box || !data) return;
  const list: { html: string }[] = JSON.parse(data.textContent ?? '[]');
  if (!list.length) return;
  const d = new Date();
  const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
  box.innerHTML = list[day % list.length].html;
}

export function initEngage() {
  syncCount();
  initSaveButton();
  initSavedPage();
  initRandom();
  initPoemOfDay();
  addEventListener('storage', (e) => { if (e.key === KEY) syncCount(); });
}
