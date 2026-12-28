// Steps, time, models, labels and the two charts of the wood-bending figure.
import { createGhost } from '../printcell/ghost.js';
import { clamp, smooth } from '../printcell/pack.js';
import { curvature, HOURS, MEASURED, MODELS, PARTS } from './data.js';

const BLUE = '#A3C8FF', INK = '#F2F2F2', MUTED = '#C8C8C8', RULE = '#3A3A3A', NAMES = Object.keys(MODELS);
const SPAN = 42, RUN = 5, REST = 3, EACH = 3.1; // seconds: humidity chart; after a click: 3.6 hours of bending, pause at its end, one model
// The tour, 19 s in all: chamber with one short sentence and one label, the bending seen from the front, three models (the closest one stands for 4 s, one too stiff, one that fails). Full text, all labels, the look past the webcam and all ten models come with a click.
const TOUR = { chamber: 3.2, run: 2.9, rest: 1.1, first: 5, each: 2.9, models: ['catboost', 'forest', 'mlp'] }, FADE = 0.45;
// label -> side (-1 left, 1 right) and the point it names, mm
const AT = {
  chamber: { sensors: [-1, () => [-143, -112, 74]], inside: [-1, () => [-84, -70, 122]], tanks: [-1, () => [-136, 106, 34]], boards: [1, () => [276, 16, 12]], display: [1, () => [348, -112, 32]], relay: [1, () => [212, -122, 20]] },
  bending: { maple: [-1, (S) => S.edge(5, 90, 2.6)], glass: [1, (S) => S.edge(5, 101, 0)], webcam: [1, () => [22, -640, 138]] },
};
// the held-out strip: measured radius inside the bend, predicted one outside; that of a ring beside the clamp, in an upright picture above it. mm from the clamp, mm above the bench
const SPOT = { measured: [-53, 84], predicted: [12, 105], ring: [24, 62], ringUp: [12, 98] };
const LATE = { maple: (S) => S.edge(5, 50, 2.6), glass: (S) => S.edge(5, 50, 0) }; // phones, once the detail of the layers is gone: at the last strip itself

export function mountWoodBend(fig) {
  const $ = (s) => fig.querySelector(s), rm = matchMedia('(prefers-reduced-motion: reduce)'), ac = new AbortController(), { signal } = ac, on = (el, ev, f, o) => el.addEventListener(ev, f, { signal, ...o }), W = JSON.parse(fig.dataset.words);
  const box = $('.stage'), canvas = $('.stage canvas'), tagBox = $('.tags'), svg = $('.tags svg'), note = $('[data-out="note"]'), play = $('[data-act="play"]'), slider = $('input'), eye = $('.live'), lens = $('.lens'), pills = [...fig.querySelectorAll('[data-step]')], picks = [...fig.querySelectorAll('[data-model]')], out = Object.fromEntries([...fig.querySelectorAll('[data-out]')].map((e) => [e.dataset.out, e]));
  const charts = Object.fromEntries(['chamber', 'bending'].map((k) => { const c = $(`[data-panel="${k}"] canvas`); return [k, { c, g: c.getContext('2d'), W: 0, H: 0, D: 1 }]; }));
  let S = null, step = 'chamber', shown = step, model = 'catboost', playing = !rm.matches, tour = playing, ghost = null, stay = 0, rest = 0, back = false, raf = 0, last = 0, vis = false, dead = false, tags = [], slow = 0, small = false, idle = 0, tick = 0, t = 0, frozen = false, hole = [0, 0, 0, 0], ring = false, fresh = 0; const log = [], duo = ['measured', 'predicted'].map((n) => $(`[data-duo="${n}"]`));
  const mark = ['polyline', 'circle'].map((n) => { const e = document.createElementNS(svg.namespaceURI, n); e.setAttribute('class', 'mark'); if (n === 'circle') e.setAttribute('r', 7); e.style.opacity = 0; svg.append(e); return e; }); // where the detail is taken from; not seen before the first picture has placed it
  const rads = Array.from({ length: 6 }, () => { const e = document.createElement('b'); tagBox.append(e); return e; });

  async function load() {
    try {
      const { createWoodScene } = await import('./scene.js'); if (dead) return; const phone = matchMedia('(max-width: 40rem)').matches;
      S = await createWoodScene(canvas, { dpr: phone ? 1.75 : 2, shadow: phone ? 1024 : 2048 }); if (dead) return S.dispose(); ghost = createGhost(canvas); for (let i = 0, off = false; i < SPAN * 10 || !(off && S.S.on); i++) { off = !S.S.on; reading(0.1); } size(); // starts as the mist comes on
      await S.warm(); if (dead) return S.dispose(); show('chamber', true); S.frame(0, { instant: true }); fig.classList.add('is-live'); size(); place(0); paint(); kick();
      fig.woodBend = { scene: S, show, pick, still(k, h = HOURS, m = 'catboost') { playing = tour = false; show(k, true); if (k === 'bending') S.S.hours = h; pick(m); for (let i = 0; i < 3; i++) S.frame(0, { instant: true, drift: 0, moving: false }); place(0); paint(); label(); }, get hours() { return S.S.hours; }, set hours(h) { S.S.hours = h; }, get step() { return step; }, pause() { playing = tour = false; label(); }, run() { playing = true; label(); wake(); }, advance(seconds) { frozen = true; cancelAnimationFrame(raf); raf = 0; for (let s = 0; s < seconds; s += 1 / 30) picture(1 / 30); } }; // advance: pictures at an exact time
    } catch (e) { if (!dead) { console.warn('wood bending:', e); fig.querySelector('.still').append(fig.querySelector('template').content.cloneNode(true)); fig.classList.add('is-off'); } }
  }
  const brief = () => tour && playing; // the figure plays by itself: short text
  const say = () => { const q = W.steps[shown], s = shown === 'prediction' && MODELS[model] === null ? W.none_text : (brief() && q.start) || q.text; if (note.textContent !== s) note.textContent = s; }, label = () => { play.textContent = playing ? W.pause : W.play; say(); }; say();
  const reading = (dt) => { S.humidity(dt); t += dt; log.push([t, S.S.rh, S.S.on]); while (log[0][0] < t - SPAN - 1) log.shift(); };
  const still = () => { if (rm.matches && !playing && S) { for (let i = 0; i < 3; i++) S.frame(0, { instant: true, drift: 0, moving: false }); texts(true); place(0); paint(); } };
  // The button answers at once; text, numbers and chart fade out and come back with the picture they belong to.
  const there = () => (step === 'chamber' ? S.S.out < 0.45 : S.S.out > 0.4);
  function texts(now) { const ok = now || shown === step || there(); fig.classList.toggle('is-turning', !ok); if (!ok || shown === step) return; shown = fig.dataset.now = step; say(); paint(); }
  function show(k, first) {
    const was = step, cut = !first && was !== k && (k === 'prediction' || was === 'prediction'), soft = cut && !rm.matches; if (soft) { S.frame(0, { moving: false }); ghost.take(); } // chamber and bending are one movement; the held-out strip is another one: a dissolve
    step = k; stay = rest = 0; back = false; pills.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.step === k))); if (k === 'bending' && was !== k) S.S.hours = playing ? 0 : HOURS; if (k === 'prediction' && (was !== k || first)) { ring = false; pick('catboost'); }
    S.go(k, first || cut ? 0.01 : 1.4, tour); if (cut && k === 'chamber') S.mist(); if (first || cut) S.frame(0, { instant: true }); if (soft) { S.fresh(); ghost.fade(FADE); } texts(first || cut); label(); tags.forEach((q) => { q.el.remove(); q.line.remove(); q.dot.remove(); });
    tags = PARTS[k].map((n, i) => {
      const [side, at] = AT[k][n], el = document.createElement('span'), num = document.createElement('i'), line = document.createElementNS(svg.namespaceURI, 'polyline'), dot = document.createElementNS(svg.namespaceURI, 'circle'); num.textContent = i + 1; el.append(num, W.parts[n]); el.dataset.part = line.dataset.part = dot.dataset.part = n; dot.setAttribute('r', 2.5); svg.append(line, dot); tagBox.append(el);
      return { n, at, side, el, line, dot, y: null, u: 0 };
    });
    idle = 0; still();
  }
  function pick(m) { model = m; stay = 0; S.S.model = MODELS[m]; picks.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.model === m))); say(); idle = 0; still(); }

  // the two radii of the held-out strip stand at the strips; where the second one changes its place it fades out first
  function pair(dt) {
    const q = S.S.told, far = S.rolls, [w, h] = S.stage.size; if (far !== ring) { fresh = dt ? Math.max(0, fresh - dt / 0.12) : 0; if (!fresh) { ring = far; paint(); } } else fresh = dt ? Math.min(1, fresh + dt / 0.2) : 1;
    const put = (el, [x, z], mid, a) => { const [u, v] = S.project(S.beside(x, z)), l = clamp(u - mid * el.offsetWidth, 8, w - el.offsetWidth - 8); el.style.opacity = a.toFixed(2); el.style.transform = `translate(${l.toFixed(1)}px,${v.toFixed(1)}px) translate(0,-50%)`; }; put(duo[0], SPOT.measured, 0.5, smooth(q / 0.5)); put(duo[1], ring ? (h > w ? SPOT.ringUp : SPOT.ring) : SPOT.predicted, 0, fresh * smooth((q - 0.3) / 0.4));
  }
  function place(dt) {
    const [w, h] = S.stage.size; if (!w) return; if (step === 'prediction') pair(dt); const Q = S.S, flying = S.flying, k = dt ? 1 - Math.exp(-dt * 7) : 1, late = step === 'bending' ? smooth((Q.hours - (Q.direct ? 1.9 : 0.95)) / 0.25) : 0, settled = step === 'chamber' ? Q.out < 0.05 : Q.out > 0.9;
    // radii of the six strips, above each tip
    rads.forEach((e, i) => { const r = 1 / Math.max(S.strip(i).k, 1e-6), a = r < 995 ? late * clamp(Q.row ?? 1) : 0; e.style.opacity = a.toFixed(2); if (a < 0.02) return; const [x, y] = S.project(S.tip(i)), s = `${Math.round(r / 10) * 10}${small ? '' : '\u00a0mm'}`; if (e.textContent !== s) e.textContent = s; e.style.transform = `translate(${x.toFixed(1)}px,${(y - (small ? 12 : 16)).toFixed(1)}px) translate(-50%,-50%)`; });
    eye.style.opacity = (Q.eye ?? 0).toFixed(2); const a0 = Q.lens ?? 0, [lx, ly, lw, lh] = S.lens.rect, inLens = (q) => q.n === 'maple' || q.n === 'glass'; lens.style.opacity = mark[0].style.opacity = mark[1].style.opacity = a0.toFixed(2);
    if (a0) { const [x, y] = S.project(S.lens.spot()), under = Q.direct && x > lx, bx = under ? clamp(x, lx + 10, lx + lw - 10) : lx, by = under ? ly + lh : clamp(y, ly + 10, ly + lh - 10), d = Math.hypot(bx - x, by - y); mark[1].setAttribute('cx', x.toFixed(1)); mark[1].setAttribute('cy', y.toFixed(1)); mark[0].setAttribute('points', d > 9 ? `${(x + ((bx - x) * 7) / d).toFixed(1)},${(y + ((by - y) * 7) / d).toFixed(1)} ${bx},${by.toFixed(1)}` : ''); }
    // phones: the names stand in a list below the picture, so their numbers stay too: 1 and 2 move from the detail to the last strip, 3 from the webcam to its picture
    tags.forEach((q) => { q.to = small && step === 'bending' && (inLens(q) ? a0 < 0.1 && Q.hours > 0.5 : Q.direct || Q.hours > 0.5); if (!dt || q.u < 0.03) q.late = q.to; });
    const pts = tags.map((q) => (q.late ? (inLens(q) ? S.project(LATE[q.n](S)) : [hole[0], hole[1] + 11]) : inLens(q) && S.lens.rect ? S.lens.project(q.at(S)) : S.project(q.at(S)))), show1 = (q) => (q.late !== q.to ? 0 : q.late ? (settled && !flying ? 1 : 0) : inLens(q) ? (a0 > 0.9 ? 1 : 0) : !settled || flying || (!small && (step === 'chamber' ? brief() && q.n !== 'inside' : step === 'bending' && Q.direct)) ? 0 : step === 'bending' ? (small ? 1 : 1 - smooth((Q.hours - 0.3) / 0.4)) : 1);
    tags.forEach((q) => { q.u += (show1(q) - q.u) * k; const o = q.u < 0.01 ? 0 : inLens(q) && !q.late ? Math.min(q.u, a0) : q.u; q.el.style.opacity = q.line.style.opacity = q.dot.style.opacity = o.toFixed(2); });
    if (small) { // phones: a number beside each part, the names stand below the picture
      const spots = tags.map((q, i) => q.late ? [clamp(pts[i][0] + (q.n === 'glass' ? 24 : -24), 13, w - 13), pts[i][1]] : inLens(q) ? [q.side < 0 ? lx + 16 : lx + lw - 16, ly + lh * (q.side < 0 ? 0.74 : 0.3)] : [clamp(pts[i][0] + q.side * 24, 13, w - 13), clamp(pts[i][1] - 8, 60, h - 13)]); if (a0) spots.forEach((p, i) => { if (!inLens(tags[i]) && p[0] > lx - 14 && p[1] < ly + lh + 14) p[1] = ly + lh + 16; });
      for (let r = 0; r < 3; r++) spots.forEach((p, i) => spots.forEach((q, j) => { if (j <= i) return; const dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy); if (d < 25) { const f = (25 - d) / 2, uy = Math.abs(dy) < 1 ? 1 : Math.sign(dy); p[1] = clamp(p[1] - uy * f, 13, h - 13); q[1] = clamp(q[1] + uy * f, 13, h - 13); } }));
      tags.forEach((q, i) => { const [x, y] = spots[i], [ax, ay] = pts[i]; q.el.style.maxWidth = ''; q.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`; draw(q, `${x.toFixed(1)},${y.toFixed(1)} ${ax.toFixed(1)},${ay.toFixed(1)}`, ax, ay); }); return;
    }
    tags.forEach((q, i) => { if (!inLens(q)) return; const left = q.side < 0, x = left ? lx + 9 : lx + lw - 9, y = ly + lh * (left ? 0.8 : 0.2), [ax, ay] = pts[i], e = x - q.side * (q.el.offsetWidth + 3); q.el.style.maxWidth = ''; q.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(${left ? 0 : -100}%,-50%)`; draw(q, `${e.toFixed(1)},${y.toFixed(1)} ${ax.toFixed(1)},${ay.toFixed(1)}`, ax, ay); });
    const colL = w * 0.2, colR = w * (step === 'chamber' ? 0.85 : 0.82), top = { '-1': note.offsetTop + note.offsetHeight + 14, 1: step === 'bending' && lw ? ly + lh + 12 : 20 }, low = { '-1': h - 92, 1: h - 16 };
    for (const s of [-1, 1]) {
      const col = tags.map((q, i) => [q, pts[i]]).filter(([q]) => q.side === s && !inLens(q)).sort((a, b) => a[1][1] - b[1][1]), hs = col.map(([q]) => q.el.offsetHeight + 10), ys = []; let y = top[s];
      col.forEach(([, p], i) => { ys[i] = Math.max(y, p[1] - hs[i] / 2 - 18); y = ys[i] + hs[i]; }); let floor = low[s]; for (let i = col.length - 1; i >= 0; i--) { ys[i] = Math.min(ys[i], floor - hs[i]); floor = ys[i]; }
      col.forEach(([q, p], i) => { const to = ys[i] + hs[i] / 2 - 5; q.y = q.y === null || !dt ? to : q.y + (to - q.y) * (1 - Math.exp(-dt * 9)); const x = s < 0 ? colL : colR; q.el.style.maxWidth = `${s < 0 ? colL - 16 : w - colR - 14}px`; q.el.style.textAlign = s < 0 ? 'right' : 'left'; q.el.style.transform = `translate(${x}px,${q.y.toFixed(1)}px) translate(${s < 0 ? '-100%' : '0'},-50%)`; const a = x - s * 7, b = a - s * 16; draw(q, `${a},${q.y.toFixed(1)} ${s * (p[0] - b) < 0 ? b : a},${q.y.toFixed(1)} ${p[0].toFixed(1)},${p[1].toFixed(1)}`, p[0], p[1]); });
    }
  }
  const draw = (q, pts, x, y) => { q.line.setAttribute('points', pts); q.dot.setAttribute('cx', x.toFixed(1)); q.dot.setAttribute('cy', y.toFixed(1)); };

  const put = (k, s) => { if (out[k].textContent !== s) out[k].textContent = s; };
  function paint() { // numbers and the chart of the current step
    const Q = S.S;
    if (step === 'chamber') { put('rh', `${Q.read.toFixed(1)}%`); put('mist', Q.on ? W.on : W.off); trace(); }
    else if (step === 'bending') { const r = [0, 1, 2, 3, 4, 5].map((i) => 1 / Math.max(1e-6, curvature(i, Q.hours))), hi = Math.max(...r), lo = Math.min(...r), ten = (x) => Math.round(x / 10) * 10; put('time', `${Q.hours.toFixed(1)}\u00a0h`); put('radii', hi > 995 ? `>\u00a0${ten(lo)}\u00a0mm` : `${ten(lo)}–${ten(hi)}\u00a0mm`); slider.value = Q.hours; slider.setAttribute('aria-valuetext', `${out.time.textContent}, ${W.radii} ${out.radii.textContent}`); curves(); }
    else if (ring === S.rolls) { const p = MODELS[model]; put('model', (small && W.short[model]) || W.models[model]); put('pred', p ? `${p}\u00a0mm` : W.none); out.fails.hidden = !ring; put('diff', p ? `${p > MEASURED ? '+' : '−'}${Math.abs(Math.round((p / MEASURED - 1) * 100))}%` : '–'); }
  }
  const clean = (q) => { q.g.setTransform(q.D, 0, 0, q.D, 0, 0); q.g.clearRect(0, 0, q.W, q.H); q.g.lineJoin = 'round'; q.g.font = '500 13px "Archivo Variable", Archivo, sans-serif'; q.g.textBaseline = 'middle'; };
  function trace() {
    const q = charts.chamber, { g, W: w, H: h } = q; if (!w) return; clean(q); const L = 44, lo = 88.6, hi = 91.4, b = h - 26, y = (v) => 20 + (b - 20) * (1 - (v - lo) / (hi - lo)), x = (s) => w - 5 - ((t - s) / SPAN) * (w - L - 5);
    g.fillStyle = MUTED; g.textAlign = 'right'; for (const v of [89, 90, 91]) g.fillText(`${v}%`, L - 8, y(v)); g.strokeStyle = INK; g.globalAlpha = 0.55; g.setLineDash([2, 5]); g.lineWidth = 1; g.beginPath(); g.moveTo(L, y(90)); g.lineTo(w, y(90)); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
    g.fillStyle = INK; let on = null; const bar = (a, z) => { g.globalAlpha = 0.9; g.fillRect(Math.max(L, x(a)), h - 8, Math.max(1, x(z) - Math.max(L, x(a))), 4); g.globalAlpha = 1; }; for (const [s, , m] of log) { if (m && on === null) on = s; if (!m && on !== null) { if (x(s) > L) bar(on, s); on = null; } } if (on !== null) bar(on, t);
    g.save(); g.beginPath(); g.rect(L, 0, w - L, h); g.clip(); g.strokeStyle = BLUE; g.lineWidth = 2.2; g.beginPath(); log.forEach(([s, v], i) => (i ? g.lineTo(x(s), y(v)) : g.moveTo(x(s), y(v)))); g.stroke(); g.restore(); g.fillStyle = BLUE; g.beginPath(); g.arc(w - 5, y(S.S.rh), 4, 0, 7); g.fill(); g.textAlign = 'left'; g.fillStyle = MUTED; g.fillText(W.mist_axis, L, h - 18); g.fillText(W.humidity_axis, L, 8); g.textAlign = 'right'; g.fillStyle = INK; g.fillText(W.drawn, w - 1, 8);
  }
  function curves() {
    const q = charts.bending, { g, W: w, H: h } = q; if (!w) return; clean(q); const L = 30, R = 8, b = h - 20, y = (v) => b - ((v + 1) / 6.5) * (b - 18), x = (s) => L + (s / HOURS) * (w - L - R), now = S.S.hours;
    g.fillStyle = MUTED; g.textAlign = 'right'; g.strokeStyle = RULE; g.lineWidth = 1; for (const v of [0, 2, 4]) { g.fillText(v, L - 8, y(v)); g.beginPath(); g.moveTo(L, y(v)); g.lineTo(w - R, y(v)); g.stroke(); } g.textAlign = 'left'; g.fillText(W.curvature, L, 8); g.textAlign = 'center'; for (const s of [0, 1, 2, 3]) g.fillText(`${s}\u00a0h`, x(s) + (s ? 0 : 8), h - 8);
    for (const past of [false, true]) { g.save(); g.beginPath(); g.rect(past ? 0 : x(now), 0, past ? x(now) : w, h); g.clip(); g.strokeStyle = BLUE; g.globalAlpha = past ? 1 : 0.3; g.lineWidth = past ? 2 : 1.3; for (let i = 0; i < 6; i++) { g.beginPath(); for (let n = 0; n <= 120; n++) { const s = (n / 120) * HOURS, v = y(curvature(i, s) * 1000); n ? g.lineTo(x(s), v) : g.moveTo(x(s), v); } g.stroke(); } g.restore(); }
    g.strokeStyle = INK; g.globalAlpha = 0.8; g.beginPath(); g.moveTo(x(now), 16); g.lineTo(x(now), b - 2); g.stroke(); g.globalAlpha = 1; g.fillStyle = INK; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(x(now), y(curvature(i, now) * 1000), 3, 0, 7); g.fill(); }
  }

  function advance(dt) {
    const Q = S.S; stay += dt;
    if (step === 'chamber') { reading(dt); if (Q.out < 0.05 && Q.hours) Q.hours = 0; if (tour && stay > TOUR.chamber) show('bending'); }
    else if (step === 'bending') {
      if (back) { Q.hours = Math.max(0, Q.hours - dt * HOURS / 1.4); if (!Q.hours) back = false; } else if (Q.direct ? Q.out > 0.8 : Q.out > 0.97 && !(S.flying && !Q.hours)) Q.hours = Math.min(HOURS, Q.hours + (dt * HOURS) / (Q.direct ? TOUR.run : RUN));
      if (!back && Q.hours >= HOURS && (rest += dt) > (tour ? TOUR.rest : REST)) { rest = 0; if (tour) show('prediction'); else back = true; }
    } else if (tour) { const i = TOUR.models.indexOf(model); if (stay > (i ? TOUR.each : TOUR.first)) { if (i < TOUR.models.length - 1) pick(TOUR.models[i + 1]); else show('chamber'); }
    } else if (stay > EACH + (NAMES.indexOf(model) ? 0 : 1.6)) pick(NAMES[(NAMES.indexOf(model) + 1) % NAMES.length]);
  }
  function frame(now) {
    raf = 0; if (!vis || dead || !S) { last = 0; return; } const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; if (last && now - last > 30) slow += 1; else slow = Math.max(0, slow - 0.5); last = now;
    picture(dt); if (slow > 40) { slow = 0; S.stage.calmer(); }
    idle = playing || S.flying || S.stage.user.held ? 0 : idle + dt; if (idle < 2.5) kick(); else last = 0; // nothing moves any more: rest until the next input
  }
  function picture(dt) { ghost.step(dt); if (playing) advance(dt); S.frame(dt, { moving: playing, drift: playing ? 1 : 0 }); texts(); place(dt); if (tick++ % 3 === 0 || !playing) paint(); }
  const kick = () => { if (!raf && vis && !dead && !frozen) raf = requestAnimationFrame(frame); }, wake = () => { idle = 0; kick(); };
  function size() {
    if (!S) return; const b = box.getBoundingClientRect(); small = b.width < 520; fig.classList.toggle('is-small', small); S.stage.resize(b.width, b.height); S.stage.camera.clearViewOffset(); S.thin(small); const r = eye.getBoundingClientRect(); S.inset = hole = [r.left - b.left, r.top - b.top, r.width, r.height]; const l = lens.getBoundingClientRect(); S.detail = [l.left - b.left, l.top - b.top, l.width, l.height]; svg.setAttribute('viewBox', `0 0 ${b.width} ${b.height}`);
    for (const q of Object.values(charts)) { const r = q.c.parentElement.getBoundingClientRect(); q.D = Math.min(devicePixelRatio || 1, 2); q.W = r.width; q.H = r.height; q.c.width = Math.round(q.W * q.D); q.c.height = Math.round(q.H * q.D); }
  }
  on(play, 'click', () => { playing = !playing; if (playing && step === 'bending' && S?.S.hours >= HOURS) back = true; label(); wake(); });
  pills.forEach((b) => on(b, 'click', () => { tour = false; if (S) { show(b.dataset.step); wake(); } })); picks.forEach((b) => on(b, 'click', () => { tour = false; playing = false; label(); if (S) { pick(b.dataset.model); wake(); } }));
  on(slider, 'input', () => { if (!S) return; tour = playing = back = false; label(); S.S.hours = Number(slider.value); if (S.S.direct) S.go('bending', 1.2); still(); wake(); }); // from the front view of the tour to the place that belongs to this hour
  let held = null; on(canvas, 'pointerdown', (e) => { if (!S || e.button) return; canvas.setPointerCapture(e.pointerId); held = [e.clientX, e.clientY]; S.stage.user.held = true; });
  on(canvas, 'pointermove', (e) => { if (!held) return; const dx = e.clientX - held[0], dy = e.clientY - held[1], u = S.stage.user; held = [e.clientX, e.clientY]; if (Math.abs(dx) + Math.abs(dy) > 1) { tour = false; say(); } u.az -= dx * 0.007; u.el += dy * 0.004; u.vaz = -dx * 0.12; u.vel = dy * 0.07; wake(); });
  const up = () => { held = null; if (S) S.stage.user.held = false; }; on(canvas, 'pointerup', up); on(canvas, 'pointercancel', up);
  const near = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { near.disconnect(); load(); } }, { rootMargin: '600px 0px' }); near.observe(fig);
  const seen = new IntersectionObserver((l) => { const e = l[l.length - 1]; vis = e.isIntersecting; last = 0; wake(); }, { rootMargin: '40px 0px' }); seen.observe(box);
  const ro = new ResizeObserver(() => { size(); wake(); }); ro.observe(box);
  return () => { dead = true; ac.abort(); near.disconnect(); seen.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); S?.dispose(); };
}
