// Controls of the point cloud figure: object, kind of removal, share (the chart is the slider), network, answer, and a demonstration that runs until touched.
import { onContext } from '../context.js';
import { clamp } from '../printcell/pack.js';
import { stand } from '../firstpicture.js';

const INK = '#F2F2F2', MUTED = '#C8C8C8', BLUE = '#A3C8FF', SHARE = [0, 10, 20, 30, 50, 70], KEYS = ['random', 'patch', 'plane', 'views'];
// The demonstration, 19 s a round: a plane cuts a part away and the view closes in on the rest (2 s); then points and camera stand still, first for the answer of the released network, then for mine. The buttons and the slider hold everything else.
const FADE = 0.3, TOUR = [['guitar', 2, 5, 3, 4], ['chair', 2, 5, 3, 4]], HOLD = [1.2, 3, 3.7], MINE = 4, RELEASED = 3; // object, kind, level, network, then my fine-tuned one; seconds: the shape forms and stands whole, the released network's answer, mine

export function mountCloud(fig) {
  const $ = (s) => fig.querySelector(s), all = (s) => [...fig.querySelectorAll(s)], rm = matchMedia('(prefers-reduced-motion: reduce)'), ac = new AbortController(), { signal } = ac, on = (el, ev, f, o) => el.addEventListener(ev, f, { signal, ...o });
  const W = JSON.parse(fig.dataset.words), box = $('.stage'), canvas = $('.stage > canvas'), play = $('[data-act="play"]'), plot = $('.chart canvas'), slide = $('.chart input'), kinds = all('[data-kind]'), nets = all('[data-net]'), objects = all('[data-object]');
  const out = Object.fromEntries(['net', 'answer', 'verdict', 'before', 'class', 'class-was', 'class-name', 'left', 'note', 'read'].map((k) => [k, $(`[data-out="${k}"]`)])), totals = all('[data-out="all"]'), totalsWas = all('[data-out="all-was"]'), bars = all('.bars li'), text = $('.answer'), stats = $('.stats'), foot = $('.total');
  const first = stand(350);
  let S = null, D = null, raf = 0, last = 0, vis = false, dead = false, slow = 0, tour = !rm.matches, at = 0, phase = 0, clock = 0, shape = 0, kind = 2, level = 5, net = 3, frozen = false, told = '', counted = -1, named = 3, swap = 0, rest = 0, turn = 0, halt = false, fresh = true; // swap: seconds until the name of the next network appears; rest: seconds for which the view stays after that; turn: speed of the slow turning, 0 to 1
  const q = () => (level ? kind * 5 + level : 0), an = (s) => (/^[aeiou]/.test(s) ? 'an ' : 'a ') + s;

  // chart: share of all test shapes named correctly; its axis is the slider
  const cx = plot.getContext('2d'); let PW = 0, PH = 0, x0 = 36, x1 = 0; const PX = (l) => (kind === 3 ? x0 + (l / 5) * (x1 - x0) : x0 + (SHARE[l] / 70) * (x1 - x0));
  function chart() {
    if (!PW || !D) return; const c = cx, d = plot.width / PW, top = 24, y0 = PH - 46, rail = PH - 30, PY = (v) => y0 - (v / 100) * (y0 - top), f = (w, s = 13) => `${w} ${s}px "Archivo Variable", system-ui, sans-serif`; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, PW, PH);
    c.textBaseline = 'middle'; c.font = f(400); c.textAlign = 'left'; c.fillStyle = MUTED; c.fillText(W.axis, 0, 8); c.lineWidth = 1;
    for (const v of [0, 50, 100]) { c.textAlign = 'right'; c.fillStyle = MUTED; c.fillText(v, x0 - 9, PY(v)); c.strokeStyle = `rgba(242,242,242,${v ? 0.13 : 0.34})`; c.beginPath(); c.moveTo(x0, Math.round(PY(v)) + 0.5); c.lineTo(x1, Math.round(PY(v)) + 0.5); c.stroke(); }
    c.strokeStyle = BLUE; c.globalAlpha = 0.8; c.beginPath(); c.moveTo(PX(level), top - 4); c.lineTo(PX(level), rail); c.stroke(); c.globalAlpha = 1;
    const val = (n, l) => D.all[n][l ? kind * 5 + l : 0], line = (n, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.lineJoin = 'round'; c.beginPath(); for (let l = 0; l < 6; l++) c[l ? 'lineTo' : 'moveTo'](PX(l), PY(val(n, l))); c.stroke(); };
    D.all.forEach((_, n) => { if (n !== net) line(n, 1.5, 'rgba(242,242,242,.32)'); }); line(net, 3, INK);
    c.fillStyle = INK; for (let l = 0; l < 6; l++) { c.beginPath(); c.arc(PX(l), PY(val(net, l)), l === level ? 5.5 : 3, 0, 7); c.fill(); }
    c.lineCap = 'round'; c.lineWidth = 4; c.strokeStyle = 'rgba(242,242,242,.26)'; c.beginPath(); c.moveTo(x0, rail); c.lineTo(x1, rail); c.stroke(); c.strokeStyle = BLUE; c.beginPath(); c.moveTo(x0, rail); c.lineTo(PX(level), rail); c.stroke();
    c.beginPath(); c.arc(PX(level), rail, 9, 0, 7); c.fillStyle = BLUE; c.fill(); c.lineWidth = 3; c.strokeStyle = '#000'; c.stroke();
    c.fillStyle = MUTED; for (let l = 0; l < 6; l++) { c.textAlign = 'center'; c.fillText(kind === 3 ? (l === 1 && PW > 420 ? W.cameras : l ? 6 - l : PW > 420 ? W.complete : W.complete_short) : `${SHARE[l]}%`, PX(l), rail + 21); }
  }
  // the objects as small pictures
  function thumbs() {
    objects.forEach((b, i) => { const c = b.querySelector('canvas'); c.width = 176; c.height = 136;
      const g = c.getContext('2d'), P = S.data[i], [az, el] = P.view, ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el), L = []; for (let j = 0; j < 1024; j++) { const x = P.p[j * 3], y = P.p[j * 3 + 1], z = P.p[j * 3 + 2], d = x * ca + y * sa; L.push([-x * sa + y * ca, -(z * ce - d * se), d * ce + z * se]); }
      const xs = L.map((p) => p[0]), ys = L.map((p) => p[1]), mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2, k = Math.min(156 / (Math.max(...xs) - Math.min(...xs)), 118 / (Math.max(...ys) - Math.min(...ys))); L.sort((a, b2) => a[2] - b2[2]); for (const p of L) { g.globalAlpha = 0.45 + 0.55 * clamp((p[2] + 260) / 520); g.fillStyle = '#F2C14E'; g.beginPath(); g.arc(88 + (p[0] - mx) * k, 68 + (p[1] - my) * k, 1.9, 0, 7); g.fill(); } });
  }
  // the count runs with the points; the answer appears when they have gone, in the demonstration when the view stands still; another network fades in with its name and its answer
  function tell() {
    if (swap <= 0 && named !== net) { named = net; out.net.textContent = W.says.replace('%', W.nets[net]); } text.classList.toggle('is-swap', swap > 0);
    const key = `${shape}|${q()}|${net}`, wait = S.busy || swap > 0 || (tour && phase < 3); if (S.count !== counted) { counted = S.count; out.left.textContent = counted < 1024 ? W.left.replace('%', counted.toLocaleString('en-US')) : W.left_all; }
    for (const e of [text, stats, foot]) e.classList.toggle('is-wait', wait); if (wait || key === told) return; told = key;
    const s = D.shapes[shape], a = s.answers[net][q()], right = a[0][0] === s.id, was = s.answers[RELEASED][q()][0][0], from = (v) => (net === MINE ? `${v}% → ` : ''); out.answer.textContent = D.classes[a[0][0]]; out.verdict.textContent = right ? W.right : W.wrong.replace('%', an(s.name));
    out.before.textContent = net !== MINE ? '' : was === a[0][0] ? W.same : W.released.replace('%', D.classes[was]); // my network next to the released one: its answer, and both shares
    out.class.textContent = `${s.cls[net][q()]}%`; out['class-was'].textContent = from(s.cls[RELEASED][q()]); out['class-name'].textContent = W.class.replace('%', W.plural[s.name] ?? s.name); for (const e of totals) e.textContent = `${D.all[net][q()].toFixed(1)}%`; for (const e of totalsWas) e.textContent = from(D.all[RELEASED][q()].toFixed(1));
    bars.forEach((li, i) => { const [c, p] = a[i]; li.querySelector('.n').textContent = D.classes[c]; li.querySelector('.p').textContent = p < 1 ? '<1%' : `${p}%`; li.style.setProperty('--p', p / 100); li.classList.toggle('is-first', !i); });
    if (!tour) out.read.textContent = `${out.left.textContent}. ${out.net.textContent} ${out.answer.textContent}. ${out.verdict.textContent} ${out.before.textContent}`; // one sentence for screen readers, only after a visitor's choice
  }
  function write() {
    out.note.textContent = level ? W.kinds[KEYS[kind]].text : W.whole_text; tell();
    objects.forEach((b, i) => b.setAttribute('aria-pressed', String(i === shape))); kinds.forEach((b, i) => b.setAttribute('aria-pressed', String(i === kind))); nets.forEach((b, i) => { b.setAttribute('aria-pressed', String(i === net)); b.querySelector('b').textContent = `${D.all[i][q()].toFixed(1)}%`; });
    slide.value = level; slide.setAttribute('aria-valuetext', !level ? W.complete : kind === 3 ? W.value_views.replace('%', 6 - level) : W.value_share.replace('%', `${SHARE[level]}%`)); chart(); play.textContent = tour ? W.pause : W.play;
  }
  /** a visitor's choice: stops the demonstration */
  function pick(o) { if (!S) return; tour = halt = fresh = false; apply(o); }
  function apply(o) {
    const was = q(), sh = shape, wn = net; kind = o.kind ?? kind; level = o.level ?? level; net = o.net ?? net; if (o.kind !== undefined && !level && o.level === undefined) level = 5; if (o.shape !== undefined) shape = o.shape;
    const calm = rm.matches && !tour; if (net !== wn && !calm) { swap = FADE; rest = 3.2; } if (shape !== sh) S.shape(shape, q(), calm); else if (q() !== was) S.set(q(), calm); write(); kick();
  }
  // the demonstration: 0 another shape, 1 it stands whole, 2 the cut and the way to what is left, 3 the released network answers, 4 mine does
  const next = () => { at = (at + 1) % TOUR.length; phase = 0; };
  /** the first picture: the whole guitar, and the sheet stands where the cut begins */
  const start = () => { at = clock = swap = rest = turn = 0; shape = D.shapes.findIndex((s) => s.name === TOUR[0][0]); [, kind, level, net] = TOUR[0]; phase = 2; S.shape(shape, 0, true); S.set(q()); S.begin(); };
  function step(dt) {
    clock += dt; const [name, k, l, n, n2] = TOUR[at], i = D.shapes.findIndex((s) => s.name === name);
    if (phase === 0) { apply({ shape: i, kind: k, level: 0, net: n }); phase = 1; clock = 0; } else if (phase === 1 && clock > HOLD[0]) { apply({ level: l }); phase = 2; clock = 0; } else if (phase === 2 && S.there) { phase = 3; clock = 0; } else if (phase === 3 && clock > HOLD[1]) { apply({ net: n2 }); phase = 4; clock = 0; } else if (phase === 4 && clock > HOLD[2]) next();
  }
  const tick = (dt) => { if (tour) step(dt); swap = Math.max(0, swap - dt); rest = Math.max(0, rest - dt); const goal = tour || rm.matches || halt || rest > 0 ? 0 : 1; turn += (goal - turn) * (1 - Math.exp(-dt * 5)); if (Math.abs(goal - turn) < 0.004) turn = goal; S.frame(dt, { drift: turn, demo: tour }); tell(); };
  function frame(t) { raf = 0; if (!vis || dead || !S) { last = 0; return; } const dt = first(last ? Math.min(0.05, (t - last) / 1000) : 0.016); if (last && t - last > 30) slow += 1; else slow = Math.max(0, slow - 0.5); last = t; tick(dt); if (slow > 40) { slow = 0; S.stage.calmer(); } kick(); }
  const kick = () => { if (!raf && vis && !dead && !frozen) raf = requestAnimationFrame(frame); };
  function size() { // the free part of the picture: beside the text on wide pages, below it on narrow ones
    const b = box.getBoundingClientRect(), p = plot.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2), t = text.getBoundingClientRect(), side = getComputedStyle(box).getPropertyValue('--side').trim() === '1';
    if (S && b.width) { S.stage.resize(b.width, b.height); if (side) S.room(b.width, b.height, t.right - b.left + 8, play.getBoundingClientRect().bottom - b.top + 8, b.width - 38, b.height - 14); else S.room(b.width, b.height, 6, t.bottom - b.top + 4, b.width - 6, b.height - 10 - foot.offsetHeight); }
    if (p.width) { PW = p.width; PH = p.height; plot.width = Math.round(PW * d); plot.height = Math.round(PH * d); x1 = PW - 20; chart(); }
  }
  async function load() {
    try {
      const [{ createCloud }, r] = await Promise.all([import('./scene.js'), fetch(fig.dataset.src, { signal })]); if (!r.ok) throw new Error(`${fig.dataset.src}: ${r.status}`); D = await r.json(); if (dead) return; const phone = matchMedia('(max-width: 40rem)').matches;
      S = await createCloud(canvas, { dpr: phone ? 1.75 : 2, shadow: phone ? 1024 : 2048 }, D.shapes); if (dead) return S.dispose(); thumbs(); fig.classList.add('is-live'); size(); await S.warm(); if (dead) return S.dispose(); if (tour) start(); else { if (fresh) net = MINE; S.shape(shape, q(), true); if (fresh) S.open(); } /* without motion: what is left, what is gone, and both answers */ S.frame(0.001, { demo: tour }); write(); fig.classList.add('is-ready'); kick();
      fig.cloud = { scene: S, pick, still() { tour = false; write(); }, /** the first picture, held */ first() { frozen = true; cancelAnimationFrame(raf); raf = 0; tour = true; start(); S.frame(0.001, { demo: true }); write(); }, get state() { return { shape, kind, level, net, tour, phase }; }, advance(s) { frozen = true; cancelAnimationFrame(raf); raf = 0; for (let t = 0; t < s; t += 1 / 30) tick(1 / 30); } }; // pictures at an exact time
    } catch (e) { if (!dead) { console.warn('cloud test:', e); fig.classList.remove('is-live'); fig.classList.add('is-still'); } }
  }

  onContext(canvas, fig, signal, () => { cancelAnimationFrame(raf); raf = 0; const old = S; S = null; old?.dispose(); }, load);
  objects.forEach((b, i) => on(b, 'click', () => pick({ shape: i }))); on(play, 'click', () => { if (!S) return; tour = !tour; halt = !tour; fresh = false; if (tour) { at = Math.max(0, TOUR.findIndex((t) => t[0] === D.shapes[shape].name)); phase = 0; clock = 0; } write(); kick(); });
  kinds.forEach((b, i) => on(b, 'click', () => pick({ kind: i }))); nets.forEach((b, i) => on(b, 'click', () => pick({ net: i })));
  on(slide, 'input', () => pick({ level: +slide.value })); on(slide, 'keydown', (e) => { if (tour && /^(Arrow|Home|End|Page)/.test(e.key)) { tour = false; if (S) write(); } });
  const area = $('.chart'), nearest = (e) => { const x = e.clientX - plot.getBoundingClientRect().left; let b = 0; for (let l = 1; l < 6; l++) if (Math.abs(PX(l) - x) < Math.abs(PX(b) - x)) b = l; return b; }; let sliding = false;
  on(area, 'pointerdown', (e) => { if (!S || e.button) return; sliding = true; area.setPointerCapture(e.pointerId); const l = nearest(e); if (l !== level || tour) pick({ level: l }); slide.focus({ preventScroll: true }); }); on(area, 'pointermove', (e) => { if (!sliding) return; const l = nearest(e); if (l !== level) pick({ level: l }); }); const stop = () => { sliding = false; }; on(area, 'pointerup', stop); on(area, 'pointercancel', stop);
  let held = null; on(canvas, 'pointerdown', (e) => { if (!S || e.button) return; canvas.setPointerCapture(e.pointerId); held = [e.clientX, e.clientY]; S.stage.user.held = true; });
  on(canvas, 'pointermove', (e) => { if (!held || !S) return; const dx = e.clientX - held[0], dy = e.clientY - held[1], u = S.stage.user; held = [e.clientX, e.clientY]; if (Math.abs(dx) + Math.abs(dy) > 1 && tour) { tour = false; write(); } u.az -= dx * 0.007; u.el = clamp(u.el + dy * 0.004, 0.06 - S.el, 1.45 - S.el); u.vaz = -dx * 0.12; u.vel = dy * 0.07; kick(); });
  const up = () => { held = null; if (S) S.stage.user.held = false; }; on(canvas, 'pointerup', up); on(canvas, 'pointercancel', up);
  const near = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { near.disconnect(); load(); } }, { rootMargin: '600px 0px' }); near.observe(fig);
  const eye = new IntersectionObserver((l) => { const e = l[l.length - 1]; vis = e.isIntersecting; last = 0; kick(); }, { rootMargin: '40px 0px' }); eye.observe(box);
  const ro = new ResizeObserver(() => { size(); kick(); }); ro.observe(box); ro.observe(plot);
  return () => { dead = true; ac.abort(); near.disconnect(); eye.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); S?.dispose(); };
}
