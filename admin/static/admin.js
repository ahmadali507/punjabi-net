/* Draws the line charts at their real width, with a crosshair tooltip. The table under each chart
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
    const max = niceMax(Math.max(...data.series.flatMap((s) => s.values.map((v) => v ?? 0))));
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
      el('path', { class: `line l${s.slot}`, d }, svg);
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
