/* Small behaviours for every page (tabs, show more, confirm, messages), then the charts.
   Draws the line charts at their real width, with a crosshair tooltip. The table under each chart
   carries the same numbers, so nothing depends on this script. */
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const fmt = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
  const short = (v) => (v >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : v >= 1e4 ? `${+(v / 1e3).toFixed(0)}K` : fmt.format(v));
  function niceMax(v) {
    if (v <= 0) return 4;
    const p = 10 ** Math.floor(Math.log10(v));
    for (const m of [1, 1.2, 1.5, 2, 3, 4, 5, 6, 8, 10]) if (v <= m * p) return m * p;
    return 10 * p;
  }
  const el = (tag, attrs, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };

  function draw(fig) {
    const data = JSON.parse(fig.dataset.chart);
    const plot = fig.querySelector('.plot');
    const W = plot.clientWidth, H = plot.clientHeight;
    if (!W) return;
    const n = data.days.length;
    const direct = data.series.length > 1 && data.series.length <= 4 && W >= 480;
    const longest = Math.max(...data.series.map((s) => s.name.length));
    const m = { l: 38, r: direct ? 14 + longest * 6.6 : 12, t: 10, b: 24 };
    let max = niceMax(Math.max(...data.series.flatMap((s) => s.values.map((v) => v ?? 0))));
    if (!data.digits && (max / 2) % 1) max = max < 2 ? 2 : max + 1; // counts get whole-number gridlines
    const lo = data.invert ? 1 : 0;
    const x = (i) => m.l + (n === 1 ? 0 : (i / (n - 1)) * (W - m.l - m.r));
    /* invert: rank charts, where 1 is best and sits at the top */
    const y = (v) => m.t + (data.invert ? (v - lo) / (max - lo) : 1 - v / max) * (H - m.t - m.b);
    const unit = data.unit || '';
    const label = (v) => (data.digits ? `${(+v).toFixed(data.digits)}${unit}` : `${fmt.format(v)}${unit}`);

    plot.textContent = '';
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}` }, plot);
    for (const t of data.invert ? [1, Math.round((1 + max) / 2), max] : [0, max / 2, max]) {
      el('line', { class: 'grid-line', x1: m.l, x2: W - m.r, y1: y(t), y2: y(t) }, svg);
      el('text', { x: m.l - 8, y: y(t) + 4, 'text-anchor': 'end' }, svg).textContent = data.invert ? `#${t}` : short(t) + unit;
    }
    const ticks = n > 2 ? [0, Math.floor((n - 1) / 2), n - 1] : [0, n - 1];
    ticks.forEach((i, k) => {
      el('text', { x: x(i), y: H - 6, 'text-anchor': k === 0 ? 'start' : k === ticks.length - 1 ? 'end' : 'middle' }, svg).textContent = data.days[i];
    });

    const ends = [];
    for (const s of data.series) {
      let d = '', pen = false, last = -1;
      s.values.forEach((v, i) => {
        if (v == null) { pen = false; return; }
        d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
        pen = true;
        last = i;
      });
      if (data.series.length === 1 && !data.invert && s.values.every((v) => v != null) && n > 1) el('path', { class: `area a${s.slot}`, d: `${d}L${x(n - 1).toFixed(1)} ${y(0)}L${x(0).toFixed(1)} ${y(0)}Z` }, svg);
      el('path', { class: `line l${s.slot}`, d }, svg);
      /* a day with no neighbours has no line through it, so it gets a dot */
      s.values.forEach((v, i) => { if (v != null && i !== last && s.values[i - 1] == null && s.values[i + 1] == null) el('circle', { class: `d${s.slot}`, cx: x(i), cy: y(v), r: 3.5 }, svg); });
      if (last >= 0) {
        el('circle', { class: `d${s.slot}`, cx: x(last), cy: y(s.values[last]), r: 4 }, svg);
        ends.push({ name: s.name, y: y(s.values[last]), at: x(last) });
      }
    }
    if (direct) {
      ends.sort((a, b) => a.y - b.y);
      for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 15) ends[i].y = ends[i - 1].y + 15;
      const over = ends.length ? ends.at(-1).y - (H - m.b) : 0;
      if (over > 0) for (const e of ends) e.y -= over;
      for (const e of ends) el('text', { class: 'end', x: e.at + 10, y: e.y + 4 }, svg).textContent = e.name;
    }

    /* hover layer */
    const cross = el('line', { class: 'cross', y1: m.t, y2: H - m.b, visibility: 'hidden' }, svg);
    const dots = data.series.map((s) => el('circle', { class: `d${s.slot}`, r: 4.5, visibility: 'hidden' }, svg));
    const hit = el('rect', { x: m.l, y: 0, width: Math.max(1, W - m.l - m.r), height: H, fill: 'transparent' }, svg);
    let tip = fig.querySelector('.tip');
    if (!tip) {
      tip = document.createElement('div');
      tip.className = 'tip';
      tip.hidden = true;
      fig.appendChild(tip);
    }
    const hide = () => {
      tip.hidden = true;
      cross.setAttribute('visibility', 'hidden');
      dots.forEach((c) => c.setAttribute('visibility', 'hidden'));
    };
    const show = (ev) => {
      const box = svg.getBoundingClientRect();
      const px = ev.clientX - box.left;
      const i = Math.max(0, Math.min(n - 1, Math.round(((px - m.l) / (W - m.l - m.r)) * (n - 1))));
      cross.setAttribute('x1', x(i));
      cross.setAttribute('x2', x(i));
      cross.setAttribute('visibility', 'visible');
      tip.textContent = '';
      const title = document.createElement('strong');
      title.textContent = data.days[i];
      tip.appendChild(title);
      data.series.forEach((s, k) => {
        const v = s.values[i];
        if (v == null) { dots[k].setAttribute('visibility', 'hidden'); } else {
          dots[k].setAttribute('cx', x(i));
          dots[k].setAttribute('cy', y(v));
          dots[k].setAttribute('visibility', 'visible');
        }
        const row = document.createElement('div');
        const dot = document.createElement('i');
        dot.className = `dot s${s.slot}`;
        const name = document.createElement('span');
        name.textContent = s.name;
        const val = document.createElement('span');
        val.textContent = v == null ? '–' : data.invert ? `#${(+v).toFixed(1)}` : label(v);
        row.append(dot, name, val);
        tip.appendChild(row);
      });
      tip.hidden = false;
      const figBox = fig.getBoundingClientRect();
      const left = box.left - figBox.left + x(i);
      const flip = left + tip.offsetWidth + 16 > figBox.width;
      tip.style.left = `${Math.max(0, flip ? left - tip.offsetWidth - 12 : left + 12)}px`;
      tip.style.top = `${box.top - figBox.top + m.t}px`;
    };
    hit.addEventListener('pointermove', show);
    hit.addEventListener('pointerdown', show);
    hit.addEventListener('pointerleave', hide);
  }

  const figs = [...document.querySelectorAll('figure.chart')];
  const ro = new ResizeObserver((entries) => entries.forEach((e) => draw(e.target.closest('figure.chart'))));
  figs.forEach((f) => ro.observe(f.querySelector('.plot')));
})();

(() => {
  /* Tabs: arrow keys move, only the chosen panel shows. */
  document.querySelectorAll('[data-tabs]').forEach((box) => {
    const tabs = [...box.querySelectorAll('[role=tab]')];
    const pick = (t, focus) => {
      tabs.forEach((x) => {
        const on = x === t;
        x.setAttribute('aria-selected', on);
        x.tabIndex = on ? 0 : -1;
        document.getElementById(x.getAttribute('aria-controls')).hidden = !on;
      });
      if (focus) t.focus();
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => pick(t));
      t.addEventListener('keydown', (e) => {
        const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (to == null) return;
        e.preventDefault();
        pick(tabs[(to + tabs.length) % tabs.length], true);
      });
    });
  });

  document.querySelectorAll('[data-more]').forEach((b) => b.addEventListener('click', () => {
    const rows = b.closest('.panel').querySelectorAll('tr.extra[hidden]');
    const scope = b.closest('p').previousElementSibling;
    [...rows].filter((r) => scope.contains(r)).forEach((r) => { r.hidden = false; });
    b.closest('p').remove();
  }));

  /* Actions that cannot simply be pressed again ask first. */
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-confirm]');
    if (!b || b.dataset.sure) return;
    if (b.form && !b.formNoValidate && !b.form.reportValidity()) { e.preventDefault(); return; }
    e.preventDefault();
    const d = document.createElement('dialog');
    d.className = 'ask';
    d.setAttribute('aria-label', b.textContent);
    const p = document.createElement('p');
    p.textContent = b.dataset.confirm;
    const row = document.createElement('div');
    row.className = 'row';
    const no = Object.assign(document.createElement('button'), { type: 'button', className: 'btn', textContent: 'Cancel' });
    const yes = Object.assign(document.createElement('button'), { type: 'button', className: 'btn primary', textContent: b.textContent });
    no.addEventListener('click', () => d.close());
    yes.addEventListener('click', () => { d.close(); b.dataset.sure = '1'; b.click(); delete b.dataset.sure; });
    d.addEventListener('close', () => { d.remove(); b.focus(); });
    row.append(no, yes);
    d.append(p, row);
    document.body.append(d);
    d.showModal();
  });

  /* One press, one request: the pressed button shows it is working. */
  document.addEventListener('submit', (e) => {
    const b = e.submitter;
    if (e.defaultPrevented || !b) return;
    if (e.target.dataset.sent) { e.preventDefault(); return; }
    e.target.dataset.sent = '1';
    b.classList.add('busy');
    b.setAttribute('aria-busy', 'true');
  });
  window.addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    document.querySelectorAll('form[data-sent]').forEach((f) => { delete f.dataset.sent; });
    document.querySelectorAll('.busy').forEach((b) => { b.classList.remove('busy'); b.removeAttribute('aria-busy'); });
  });

  const toast = document.querySelector('.toast');
  if (toast) {
    const url = new URL(location.href);
    url.searchParams.delete('done'); url.searchParams.delete('pick');
    history.replaceState(null, '', url);
    let left = setTimeout(() => toast.remove(), toast.querySelector('form') ? 12000 : 6000);
    const hold = () => clearTimeout(left);
    toast.addEventListener('pointerenter', hold);
    toast.addEventListener('focusin', hold);
    toast.addEventListener('pointerleave', () => { left = setTimeout(() => toast.remove(), 3000); });
  }

  /* On a phone the second row of links scrolls sideways: bring the current one into view. */
  document.querySelectorAll('.subnav [aria-current]').forEach((a) => {
    const row = a.parentElement;
    row.scrollLeft = a.offsetLeft - (row.clientWidth - a.offsetWidth) / 2;
  });

  /* A link to one change (#c12) opens its card. */
  const openCard = () => { const c = /^#c\d+$/.test(location.hash) && document.querySelector(location.hash); if (c) { c.open = true; c.scrollIntoView(); } };
  openCard();
  window.addEventListener('hashchange', openCard);
})();
