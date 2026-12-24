/* One reel's page: play from a line, caption length, unsaved changes; and, for a reel made by hand, upload audio, mark when each line starts, save settings. No libraries. */
(() => {
  const $ = (q) => document.querySelector(q);
  const say = (el, text) => { if (el) el.textContent = text; };
  const post = (path, body) => fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
  const id = $('#lines')?.dataset.post ?? $('#singer')?.dataset.post;

  $('#save-singer')?.addEventListener('click', async () => { await post('/post/save', { id, singer: $('#singer').value }); location.reload(); });
  $('#save-range')?.addEventListener('click', async () => {
    const r = await post('/post/save', { id, a_from: $('#a-from').value, a_to: $('#a-to').value });
    if (r.error) alert(r.error); else location.reload();
  });
  $('#upload-audio')?.addEventListener('click', async () => {
    const f = $('#audio-file').files[0];
    if (!f) return say($('#upload-state'), 'Choose a file first.');
    say($('#upload-state'), `Uploading ${(f.size / 1048576).toFixed(1)} MB…`);
    try {
      const r = await fetch(`/post/audio?id=${id}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: f }).then((x) => x.json());
      if (r.error) return say($('#upload-state'), r.error);
      location.reload();
    } catch { say($('#upload-state'), 'Upload failed. Try again.'); }
  });

  $('#use-tap')?.addEventListener('click', async () => {
    const r = await post('/post/save', { id, mode: 'tap', length: $('#tap-length').value });
    if (r.error) alert(r.error); else location.reload();
  });

  /* review: press a line to hear it; the line being sung is marked */
  const reel = $('#reel'), seeks = [...document.querySelectorAll('[data-seek]')];
  seeks.forEach((b) => b.addEventListener('click', () => {
    reel.currentTime = Math.max(0, Number(b.dataset.seek) - 1);
    reel.play().catch(() => {});
    const box = reel.getBoundingClientRect();
    if (box.bottom < 120 || box.top > innerHeight - 120) reel.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }));
  if (reel && seeks.length) reel.addEventListener('timeupdate', () => {
    const on = seeks.filter((b) => Number(b.dataset.seek) <= reel.currentTime + 0.05).at(-1);
    seeks.forEach((b) => { if (b === on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  });
  document.querySelectorAll('[data-count]').forEach((n) => {
    const box = document.getElementById(n.dataset.count);
    const show = () => { n.textContent = `${box.value.length} of ${box.maxLength}`; };
    box.addEventListener('input', show); show();
  });
  document.querySelectorAll('form[data-guard]').forEach((f) => {
    const box = f.querySelector('textarea'), first = box.value;
    let sent = false;
    f.addEventListener('submit', () => { sent = true; });
    addEventListener('beforeunload', (e) => { if (!sent && box.value !== first) e.preventDefault(); });
  });

  const list = $('#lines');
  if (!list) return;
  const player = $('#player');
  let t0 = null, stopped = null;
  const now = () => (player ? player.currentTime : t0 == null ? 0 : ((stopped ?? performance.now()) - t0) / 1000);
  $('#clock-start')?.addEventListener('click', () => { t0 = performance.now(); stopped = null; });
  $('#clock-stop')?.addEventListener('click', () => { stopped = performance.now(); });
  if (!player) setInterval(() => { if (t0 != null && stopped == null) say($('#clock'), `${Math.floor(now() / 60)}:${String(Math.floor(now() % 60)).padStart(2, '0')}`); }, 250);
  const start = Number(list.dataset.start) || 0;
  const rows = [...list.querySelectorAll('.tl')];
  const input = (r) => r.querySelector('.tl-t input');
  const val = (r) => input(r).value.trim();
  const next = () => rows.find((r) => !val(r) && !r.dataset.skip);
  const filled = () => rows.filter((r) => val(r));
  const mark = (r) => r.classList.add('marked');
  rows.forEach((r) => { if (val(r)) mark(r); });
  const tap = () => {
    const r = next();
    if (!r || (!player && t0 == null)) return;
    input(r).value = Math.max(0, now() - start).toFixed(2);
    mark(r); r.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };
  $('#tap')?.addEventListener('click', tap);
  $('#undo')?.addEventListener('click', () => { const f = filled().at(-1); if (f) { input(f).value = ''; f.classList.remove('marked'); } });
  $('#clear')?.addEventListener('click', () => rows.forEach((r) => { input(r).value = ''; r.classList.remove('marked'); delete r.dataset.skip; r.classList.remove('skipped'); }));
  list.querySelectorAll('[data-skip]').forEach((b) => b.addEventListener('click', () => {
    const r = b.closest('.tl'); input(r).value = ''; r.dataset.skip = '1'; r.classList.add('skipped'); r.classList.remove('marked');
  }));
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !/INPUT|TEXTAREA|BUTTON/.test(document.activeElement?.tagName ?? '')) { e.preventDefault(); tap(); }
  });
  player?.addEventListener('timeupdate', () => {
    const t = Math.max(0, player.currentTime - start);
    say($('#clock'), `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`);
  });
  $('#save-times')?.addEventListener('click', async () => {
    const timings = rows.map((r) => (val(r) === '' ? null : Number(val(r))));
    const sung = rows.map((r) => { const x = r.querySelector('.tl-x'); const v = x.value.trim(); return v && v !== x.dataset.orig ? v : null; });
    const r = await post('/post/save', { id, timings, sung });
    say($('#times-state'), r.error ?? `Saved ${timings.filter((x) => x != null).length} line times. Now render the video below.`);
    if (!r.error) setTimeout(() => location.reload(), 900);
  });
})();
