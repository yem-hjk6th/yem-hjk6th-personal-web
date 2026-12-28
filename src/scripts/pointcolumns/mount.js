// Three columns of accuracy with one test shape on each, and the three curves below, whose axis is the slider. Runs through the levels, then through the training, until touched.
import { onContext } from '../context.js';
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { stand } from '../firstpicture.js';
import { hush } from '../hush.js';

const INK = '#F2F2F2', MUTED = '#C8C8C8', BLUE = '#A3C8FF', SHARE = [0, 10, 20, 30, 50, 70], NETS = [3, 4];
const TOUR = [[5, 0, 2.4], [0, 0, 3], [5, 0, 4], [5, 1, 4.4]]; // level, network, seconds. The first entry is the first picture, the round is the other three: complete shapes, 70% of the points gone, the fine-tuned network. The slider holds the levels between

export function mountColumns(fig) {
  const $ = (s) => fig.querySelector(s), all = (s) => [...fig.querySelectorAll(s)], W = JSON.parse(fig.dataset.words), rm = matchMedia('(prefers-reduced-motion: reduce)'), ac = new AbortController(), { signal } = ac, on = (el, ev, f, o) => el.addEventListener(ev, f, { signal, ...o });
  const box = $('.stage'), canvas = $('.stage > canvas'), plot = $('.chart canvas'), slide = $('.chart input'), play = $('[data-act="play"]'), nets = all('[data-net]'), cells = all('.cell'), read = $('.read');
  const first = stand(350);
  const quiet = hush(!rm.matches); let S = null, D = null, shape = null, raf = 0, last = 0, vis = false, dead = false, frozen = false, slow = 0, tour = !rm.matches, at = 0, clock = 0, level = 5, net = 0, PW = 0, PH = 0, mix = 0; const shown = [0, 0, 0];
  const q = (k, l) => (l ? k * 5 + l : 0), acc = (n, k, l) => D.all[NETS[n]][q(k, l)], an = (s) => (/^[aeiou]/.test(s) ? 'an ' : 'a ') + s;

  function chart() {
    if (!PW || !D) return; const c = plot.getContext('2d'), d = plot.width / PW, x0 = 34, x1 = PW - 96, top = 28, y0 = PH - 46, rail = PH - 30, PX = (l) => x0 + (SHARE[l] / 70) * (x1 - x0), PY = (v) => y0 - (v / 100) * (y0 - top); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, PW, PH); c.font = '400 14px "Archivo Variable", system-ui, sans-serif'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.textAlign = 'left'; c.fillStyle = MUTED; c.fillText(W.axis, 0, 9); for (const v of [0, 50, 100]) { c.textAlign = 'right'; c.fillText(v, x0 - 8, PY(v)); c.lineWidth = 1; c.strokeStyle = `rgba(242,242,242,${v ? 0.13 : 0.34})`; c.beginPath(); c.moveTo(x0, Math.round(PY(v)) + 0.5); c.lineTo(x1, Math.round(PY(v)) + 0.5); c.stroke(); }
    c.strokeStyle = BLUE; c.globalAlpha = 0.8; c.beginPath(); c.moveTo(PX(level), top - 4); c.lineTo(PX(level), rail); c.stroke(); c.globalAlpha = 1;
    const u = smooth(mix), line = (k, f, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (let l = 0; l < 6; l++) c[l ? 'lineTo' : 'moveTo'](PX(l), PY(f(k, l))); c.stroke(); }, val = (k, l) => lerp(acc(0, k, l), acc(1, k, l), u); if (u > 0) for (let k = 0; k < 3; k++) line(k, (a, l) => acc(0, a, l), 1.5, `rgba(242,242,242,${0.32 * u})`);
    const ends = [0, 1, 2].map((k) => ({ k, y: PY(val(k, 5)) })).sort((a, b) => a.y - b.y || a.k - b.k); ends.forEach((e, i) => { e.t = i ? Math.max(e.y, ends[i - 1].t + 17) : e.y - 4; }); for (const { k, t } of ends) { line(k, val, 2.5, INK); c.fillStyle = INK; for (let l = 0; l < 6; l++) { c.beginPath(); c.arc(PX(l), PY(val(k, l)), l === level ? 4.5 : 2.6, 0, 7); c.fill(); } c.textAlign = 'left'; c.fillText(W.kinds[k], x1 + 12, t); }
    c.lineCap = 'round'; c.lineWidth = 4; c.strokeStyle = 'rgba(242,242,242,.26)'; c.beginPath(); c.moveTo(x0, rail); c.lineTo(x1, rail); c.stroke(); c.strokeStyle = BLUE; c.beginPath(); c.moveTo(x0, rail); c.lineTo(PX(level), rail); c.stroke(); c.lineCap = 'butt';
    c.beginPath(); c.arc(PX(level), rail, 9, 0, 7); c.fillStyle = BLUE; c.fill(); c.lineWidth = 3; c.strokeStyle = '#000'; c.stroke(); c.textAlign = 'center'; c.fillStyle = MUTED; const put = []; for (const l of [level, 0, 5, 4, 3, 2, 1]) if (put.every((x) => Math.abs(x - PX(l)) > 33)) { put.push(PX(l)); c.fillText(`${SHARE[l]}%`, PX(l), rail + 21); } // the level on show first, the others where there is room
  }
  const place = (e) => { const r = plot.getBoundingClientRect(), x = e.clientX - r.left, x0 = 34, x1 = PW - 96; let b = 0; for (let l = 1; l < 6; l++) if (Math.abs(x0 + (SHARE[l] / 70) * (x1 - x0) - x) < Math.abs(x0 + (SHARE[b] / 70) * (x1 - x0) - x)) b = l; return b; };
  function write() {
    nets.forEach((b, i) => b.setAttribute('aria-pressed', String(i === net))); slide.value = level; slide.setAttribute('aria-valuetext', W.share.replace('%', `${SHARE[level]}%`)); play.textContent = tour ? W.pause : W.play;
    cells.forEach((c, k) => { c.querySelector('.calls').textContent = W.calls.replace('%', an(D.classes[shape.answers[NETS[net]][q(k, level)][0][0]])); });
    if (!tour) read.textContent = `${nets[net].textContent}, ${W.share.replace('%', `${SHARE[level]}%`)}: ${W.kinds.map((n, k) => `${n} ${acc(net, k, level).toFixed(1)}%`).join(', ')}`;
  }
  function apply(o, instant = false) { level = o.level ?? level; net = o.net ?? net; S.set(level, [0, 1, 2].map((k) => acc(net, k, level)), net ? [0, 1, 2].map((k) => acc(0, k, level)) : null, acc(net, 0, 0), instant); if (instant) { mix = net; shown.forEach((_, k) => { shown[k] = acc(net, k, level); }); } write(); chart(); kick(); }
  const pick = (o) => { if (!S) return; tour = false; apply(o, rm.matches); };
  function draw(dt) {
    if (tour) { clock += dt; if (clock > TOUR[at][2]) { at = at % (TOUR.length - 1) + 1; clock = 0; apply({ level: TOUR[at][0], net: TOUR[at][1] }); } }
    if (mix !== net) { mix = clamp(mix + Math.sign(net - mix) * dt * 1.4, 0, 1); chart(); }
    S.frame(dt, { drift: quiet.swing(dt, tour) }); cells.forEach((c, k) => { const v = acc(net, k, level); shown[k] = Math.abs(v - shown[k]) < 0.05 ? v : shown[k] + (v - shown[k]) * (1 - Math.exp(-dt * 6)); const t = `${shown[k].toFixed(1)}%`, e = c.querySelector('output'); if (e.textContent !== t) e.textContent = t; });
  }
  function frame(t) { raf = 0; if (!vis || dead || !S) { last = 0; return; } const dt = first(last ? Math.min(0.05, (t - last) / 1000) : 0.016); if (last && t - last > 30) slow += 1; else slow = Math.max(0, slow - 0.5); last = t; draw(dt); if (slow > 40) { slow = 0; S.stage.calmer(); } if (quiet.more(dt, tour || S.moving)) next(); else last = 0; }
  const next = () => { if (!raf && vis && !dead && !frozen) raf = requestAnimationFrame(frame); }, kick = () => { quiet.wake(); next(); };
  function size() {
    const b = box.getBoundingClientRect(), p = plot.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); if (S && b.width) { S.stage.resize(b.width, b.height); S.room(b.width, b.height, b.height * 0.0235, b.height * 0.9765); } if (p.width) { PW = p.width; PH = p.height; plot.width = Math.round(PW * d); plot.height = Math.round(PH * d); chart(); }
  }
  async function load() {
    try {
      const [{ createColumns }, r] = await Promise.all([import('./scene.js'), fetch(fig.dataset.src, { signal })]); if (!r.ok) throw new Error(`${fig.dataset.src}: ${r.status}`); D = await r.json(); if (dead) return; shape = D.shapes.find((s) => s.name === fig.dataset.object); const phone = matchMedia('(max-width: 40rem)').matches;
      S = await createColumns(canvas, { dpr: phone ? 1.75 : 2, shadow: phone ? 1024 : 2048, fine: !phone }, shape); if (dead) return S.dispose(); fig.classList.add('is-live'); size(); await S.warm(); if (dead) return S.dispose(); apply({}, true); draw(0.001); fig.classList.add('is-ready'); kick();
      fig.columns = { scene: S, pick, get state() { return { level, net, tour, at }; }, /** the first picture, held */ first() { frozen = true; cancelAnimationFrame(raf); raf = 0; at = clock = 0; S.rest(); apply({ level: 5, net: 0 }, true); draw(0); }, advance(s) { frozen = true; cancelAnimationFrame(raf); raf = 0; for (let t = 0; t < s; t += 1 / 30) draw(1 / 30); } };
    } catch (e) { if (!dead) { console.warn('point columns:', e); fig.classList.remove('is-live'); fig.classList.add('is-still'); } }
  }

  onContext(canvas, fig, signal, () => { cancelAnimationFrame(raf); raf = 0; const old = S; S = null; old?.dispose(); }, load, '.cell, .read');
  on(play, 'click', () => { if (!S) return; tour = !tour; if (tour) { at = 0; clock = 9; } write(); kick(); }); nets.forEach((b, i) => on(b, 'click', () => pick({ net: i })));
  on(slide, 'input', () => pick({ level: +slide.value })); on(slide, 'keydown', (e) => { if (tour && /^(Arrow|Home|End|Page)/.test(e.key)) { tour = false; if (S) write(); } });
  const area = $('.chart'); let sliding = false; on(area, 'pointerdown', (e) => { if (!S || e.button) return; sliding = true; area.setPointerCapture(e.pointerId); const l = place(e); if (l !== level || tour) pick({ level: l }); slide.focus({ preventScroll: true }); }); on(area, 'pointermove', (e) => { if (!sliding) return; const l = place(e); if (l !== level) pick({ level: l }); }); const stop = () => { sliding = false; }; on(area, 'pointerup', stop); on(area, 'pointercancel', stop);
  let held = null; on(canvas, 'pointerdown', (e) => { if (!S || e.button) return; canvas.setPointerCapture(e.pointerId); held = [e.clientX, e.clientY]; S.stage.user.held = true; });
  on(canvas, 'pointermove', (e) => { if (!held || !S) return; const dx = e.clientX - held[0], dy = e.clientY - held[1], u = S.stage.user; held = [e.clientX, e.clientY]; u.az = clamp(u.az - dx * 0.004, -0.6, 0.6); u.el = clamp(u.el + dy * 0.003, 0.08 - S.el, 1.1 - S.el); kick(); });
  const up = () => { held = null; if (S) S.stage.user.held = false; }; on(canvas, 'pointerup', up); on(canvas, 'pointercancel', up);
  const near = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { near.disconnect(); load(); } }, { rootMargin: '500px 0px' }); near.observe(fig);
  const eye = new IntersectionObserver((l) => { vis = l[l.length - 1].isIntersecting; last = 0; kick(); }, { rootMargin: '40px 0px' }); eye.observe(box);
  const ro = new ResizeObserver(() => { size(); kick(); }); ro.observe(box); ro.observe(plot);
  return () => { dead = true; ac.abort(); near.disconnect(); eye.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); S?.dispose(); };
}
