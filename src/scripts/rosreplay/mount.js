// Time zoom, playhead, demonstration and controls of the recorded print.
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { stand } from '../firstpicture.js';
import { loadPrint } from './print.js';
import { createFigure, VIEWS, STOP } from './figure.js';

const DEMO = [9, 10, 9, 9, 9.5]; // seconds on each view; the first runs to the end of the print and waits there
const span = (v) => v.b - v.a;
const zoom = (p, q, u) => { // from window p to window q: about the one time that keeps its place, or a plain shift when both are equally wide
  const s0 = span(p), s1 = span(q), s = s0 * (s1 / s0) ** u, fix = (p.a * s1 - q.a * s0) / (s1 - s0), a = Math.abs(Math.log(s1 / s0)) < 1e-3 ? lerp(p.a, q.a, u) : fix - (fix - p.a) * (s / s0);
  return { a, b: a + s, rows: p.rows.map((h, i) => lerp(h, q.rows[i], smooth(u))), sweep: lerp(p.sweep, q.sweep, u) };
};

export function mountRosReplay(fig) {
  const $ = (s) => fig.querySelector(s), words = JSON.parse(fig.dataset.words), rm = matchMedia('(prefers-reduced-motion: reduce)'), ac = new AbortController(), { signal } = ac;
  const canvas = $('.scene canvas'), box = $('.scene'), pills = [...fig.querySelectorAll('[data-view]')], play = $('[data-act="play"]'), slider = $('input'), name = $('[data-out="name"]'), value = $('[data-out="value"]'), says = $('[data-out="text"]'), pace = $('[data-out="pace"]');
  const first = stand();
  let P = null, F = null, view = 0, z = 0, at = VIEWS[0], from = null, u = 1, need = 1.6, now = VIEWS[0].a, playing = !rm.matches, demo = true, since = 0, raf = 0, last = 0, vis = false, dead = false, silent = 5, cut = [], cutAt = [], drag = null, rest = 0;

  async function load() {
    try {
      const pic = new Image(); pic.src = fig.dataset.pictures;
      const [p] = await Promise.all([loadPrint(fig.dataset.model, signal), pic.decode(), document.fonts.ready]); if (dead) return;
      P = p; F = createFigure(canvas, P, pic, words, getComputedStyle(fig).fontFamily); calc(); fig.classList.add('is-live'); size(); now = lerp(at.a, at.b, rm.matches ? 1 : 0.04); label(); draw(); kick();
      fig.rosReplay = { P, get view() { return view; }, set view(i) { go(i, true); }, still(i, t) { demo = playing = false; view = i; z = Math.min(i, 3); u = 1; from = null; at = VIEWS[i]; now = t ?? lerp(at.a, at.b, 0.6); label(); draw(); }, set silent(s) { silent = s; calc(); draw(); }, stop() { playing = demo = false; label(); }, get state() { return { at, now, view, z, silent, cut }; } };
    } catch (e) { if (!dead) { console.warn('recorded print:', e); fig.classList.add('is-off'); } }
  }
  const calc = () => { cut = P.silence(VIEWS[4].a - 0.5, VIEWS[4].b + 0.1, STOP, silent); cutAt = cut.map((c) => c[0]); };
  const draw = () => F.draw({ ...at, now, calc: at.calc ?? (view === 4 ? 1 : 0), silent, cut, cutAt });
  function label() {
    play.textContent = playing ? words.pause : words.play; pills.forEach((b, i) => b.setAttribute('aria-pressed', String(i === view))); says.textContent = words.texts[VIEWS[view].id];
    if (view === 4) { name.textContent = words.gap; slider.min = 0; slider.max = 6; slider.step = 0.1; slider.value = silent; value.textContent = `${silent.toFixed(1)} s`; } else { name.textContent = words.zoom; slider.min = 0; slider.max = 3; slider.step = 0.05; slider.value = z; value.textContent = wide(span(at)); }
    slider.setAttribute('aria-valuetext', value.textContent); const k = span(at) / at.sweep, n = k > 1 ? Math.round(k) : 1 / k < 20 ? Math.round(1 / k) : Math.round(1 / k / 10) * 10; pace.textContent = n === 1 ? words.real : (k > 1 ? words.faster : words.slower).replace('%', n);
  }
  const wide = (s) => (s >= 90 ? `${Math.round(s / 60)} min` : s >= 9.5 ? `${Math.round(s)} s` : s >= 0.95 ? `${s.toFixed(1)} s` : `${Math.round(s * 1000)} ms`);
  const place = (v) => { const i = Math.min(2, Math.floor(v)); return zoom(VIEWS[i], VIEWS[i + 1], v - i); };
  function go(i, hold) { // to another view; to and from the last one the way leads over the whole print
    if (hold) demo = false; const far = (view === 4) !== (i === 4); from = { at, far, to: VIEWS[i], calc: view === 4 ? 1 : 0, goal: i === 4 ? 1 : 0 }; need = far ? 2.6 : 0.9 + 0.75 * Math.abs(Math.log10(span(at) / span(VIEWS[i]))); u = 0; view = i; z = Math.min(i, 3); since = 0; label(); if (rm.matches) { u = 1; at = VIEWS[i]; from = null; now = lerp(at.a, at.b, i ? 0.6 : 1); label(); draw(); } kick();
  }
  function move(dt) {
    if (from) {
      u = Math.min(1, u + dt / need); const e = smooth(u), f = from;
      if (f.far) { const over = VIEWS[0]; at = e < 0.5 ? zoom(f.at, { ...over, a: over.a + 1e-3 }, e * 2) : zoom({ ...over, a: over.a + 1e-3 }, f.to, e * 2 - 1); at.calc = lerp(f.calc, f.goal, smooth((e - 0.3) / 0.4)); } else at = zoom(f.at, f.to, e);
      const k = lerp(0.35, 0.1, e); now = clamp(now, at.a, at.b); if (e > 0.5 || f.far) now = lerp(now, lerp(at.a, at.b, k), 0.2); if (u >= 1) { at = f.to; from = null; since = 0; } label(); return;
    }
    if (!playing) return; since += dt; now += (dt * span(at)) / at.sweep; if (now > at.b) { rest += dt; if (view === 0 && rest < 1.8) now = at.b; else { now = at.a; rest = 0; } }
    if (demo && since > DEMO[view]) go((view + 1) % 5);
  }
  function frame(t) { raf = 0; if (!vis || dead || !F) { last = 0; return; } const dt = first(last ? Math.min(0.05, (t - last) / 1000) : 0.016); last = t; move(dt); draw(); if (playing || from) kick(); else last = 0; }
  const kick = () => { if (!raf && vis && !dead) raf = requestAnimationFrame(frame); };
  const size = () => { if (!F) return; const r = box.getBoundingClientRect(); F.resize(r.width, r.height); };
  const hold = () => { demo = false; from = null; };

  pills.forEach((b, i) => b.addEventListener('click', () => go(i, true), { signal }));
  play.addEventListener('click', () => { playing = !playing; label(); kick(); }, { signal });
  slider.addEventListener('input', () => { const v = Number(slider.value); hold(); if (view === 4) { silent = v; at = VIEWS[4]; calc(); value.textContent = `${v.toFixed(1)} s`; } else { z = v; at = place(v); view = Math.round(v); now = clamp(now, at.a, at.b); label(); } slider.setAttribute('aria-valuetext', value.textContent); draw(); kick(); }, { signal });
  canvas.addEventListener('pointerdown', (e) => { if (e.button) return; hold(); drag = { x: e.clientX, y: e.clientY, at, on: false }; }, { signal });
  canvas.addEventListener('pointermove', (e) => { if (!drag) return; const dx = e.clientX - drag.x; if (!drag.on) { if (Math.abs(dx) < 6) return; drag.on = true; canvas.setPointerCapture(e.pointerId); } const s = span(drag.at), a = clamp(drag.at.a - (dx * s) / (F.right - F.left), Math.min(17, drag.at.a), Math.max(431 - s, drag.at.a)); at = { ...drag.at, a, b: a + s }; now = clamp(now, at.a, at.b); draw(); }, { signal });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, (e) => { if (drag && !drag.on && n === 'pointerup') { const r = canvas.getBoundingClientRect(), t = at.a + ((e.clientX - r.left - F.left) / (F.right - F.left)) * span(at); if (t >= at.a) { now = t; draw(); } } drag = null; kick(); }, { signal });
  const near = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { near.disconnect(); load(); } }, { rootMargin: '500px 0px' }); near.observe(fig);
  const seen = new IntersectionObserver((l) => { const e = l[l.length - 1]; vis = e.isIntersecting; last = 0; kick(); }, { rootMargin: '20px 0px' }); seen.observe(canvas);
  const ro = new ResizeObserver(() => { size(); if (F) draw(); }); ro.observe(box);
  return () => { dead = true; ac.abort(); near.disconnect(); seen.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); };
}
