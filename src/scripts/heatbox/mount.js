// Two views, labels that stay with their parts, pause. The 3D part is loaded when the figure comes near; until then the still picture stands with the same labels.
import { LABELS } from './places.js';

const STAY = { box: 4.6, stack: 4.8 }, NEXT = { box: 'stack', stack: 'box' }; // seconds per view until the visitor chooses
export function mountHeatBox(fig) {
  const $ = (s) => fig.querySelector(s), rm = matchMedia('(prefers-reduced-motion: reduce)'), ac = new AbortController(), { signal } = ac, on = (el, ev, f) => el.addEventListener(ev, f, { signal }), W = JSON.parse(fig.dataset.words);
  const box = $('.stage'), canvas = $('.stage canvas'), play = $('[data-act="play"]'), note = $('[data-out="note"]'), pills = [...fig.querySelectorAll('[data-view][aria-pressed]')], tags = Object.fromEntries([...fig.querySelectorAll('.tags')].map((e) => [`${e.dataset.for} ${e.dataset.at}`, [e, [...e.querySelectorAll('line')], [...e.querySelectorAll('circle')]]])), p = [0, 0];
  let S = null, run = !rm.matches, tour = !rm.matches, still = rm.matches, raf = 0, last = 0, vis = false, dead = false, slow = 0, wait = 0, tall = false, jump = true, frozen = false, settled = 0, shown = 'box';

  function place() { // the lines follow their parts; labels rest while the camera travels
    const v = S.view, ready = !S.stage.blending, [w, h] = S.stage.size; shown = ready ? v : '';
    for (const k in tags) { const [e, lines, dots] = tags[k], mine = k === `${v} ${tall ? 'tall' : 'wide'}`; e.classList.toggle('is-on', mine && ready); if (mine) LABELS[v].forEach(([, at], i) => { S.project(at, p); const x = `${((100 * p[0]) / w).toFixed(2)}%`, y = `${((100 * p[1]) / h).toFixed(2)}%`; lines[i].setAttribute('x2', x); lines[i].setAttribute('y2', y); dots[i].setAttribute('cx', x); dots[i].setAttribute('cy', y); }); }
  }
  function mark() { const v = S?.view ?? 'box'; play.textContent = run ? W.pause : W.play; pills.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === v))); if (note.textContent !== W[`note_${v}`]) { note.textContent = W[`note_${v}`]; } }
  function go(v) { if (!S) return; wait = 0; S.setView(v, still ? 0.001 : 1.2); if (still) jump = true; mark(); wake(); }
  function tick(dt) { if (run && tour && (wait += dt) > STAY[S.view]) go(NEXT[S.view]); S.frame(run || jump ? dt : 0, { drift: still ? 0 : 1, jump }); if (!run && S.stage.blending) S.stage.look({ ...S.views[S.view] }, dt); jump = false; place(); }
  function frame(now) {
    raf = 0; if (!vis || dead || !S) { last = 0; return; } const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; if (last && now - last > 30) slow++; else slow = Math.max(0, slow - 0.5); last = now;
    tick(dt); if (slow > 40) { slow = 0; S.stage.calmer(); } const u = S.stage.user; settled = run || S.stage.blending || u.held || Math.abs(u.vaz) + Math.abs(u.vel) > 0.002 ? 0 : settled + dt; if (settled < 0.8) kick(); else last = 0;
  }
  const kick = () => { if (!raf && vis && !dead && !frozen) raf = requestAnimationFrame(frame); }, wake = () => { settled = 0; kick(); };
  function size() { if (!S) return; const b = box.getBoundingClientRect(); if (!b.width) return; S.stage.resize(b.width, b.height); S.stage.camera.clearViewOffset(); tall = b.width < 1.2 * b.height; for (const k in S.views) { const v = S.views[k]; v.fit = tall ? v.tall : 1.6; } }
  async function load() {
    try {
      const { createBox } = await import('./scene.js'); if (dead) return; const phone = matchMedia('(max-width: 40rem)').matches; S = await createBox(canvas, { dpr: phone ? 1.75 : 2, shadow: 2048 }); if (dead) return S.dispose(); size(); await S.warm(); if (dead) return S.dispose();
      jump = true; tick(0); fig.classList.add('is-live'); mark(); wake();
      fig.heatBox = { S, go(v) { tour = false; go(v); }, pause() { tour = run = false; mark(); }, get view() { return S.view; }, get run() { return run; }, get shown() { return shown; }, at(v, t = 0) { frozen = true; cancelAnimationFrame(raf); raf = 0; tour = run = false; S.setView(v, 0.001); mark(); jump = true; tick(t); jump = true; tick(0); }, advance(s, hz = 30) { frozen = true; cancelAnimationFrame(raf); raf = 0; run = true; for (let t = 0; t < s; t += 1 / hz) tick(1 / hz); }, thaw() { frozen = false; run = true; wake(); } }; // for the tests
    } catch (e) { if (!dead) { console.warn('heat box:', e); fig.classList.add('is-off'); } }
  }
  on(play, 'click', () => { run = !run; if (run) still = false; tour = run; wait = 0; mark(); wake(); }); pills.forEach((b) => on(b, 'click', () => { tour = false; go(b.dataset.view); }));
  let held = null; on(canvas, 'pointerdown', (e) => { if (!S || e.button) return; canvas.setPointerCapture(e.pointerId); held = [e.clientX, e.clientY]; S.stage.user.held = true; });
  on(canvas, 'pointermove', (e) => { if (!held) return; const dx = e.clientX - held[0], dy = e.clientY - held[1], u = S.stage.user, v = S.views[S.view]; held = [e.clientX, e.clientY]; if (Math.abs(dx) + Math.abs(dy) > 1) tour = false; u.az = Math.max(-0.9, Math.min(0.9, u.az - dx * 0.005)); u.el = Math.max(0.05 - v.el, Math.min(1.3 - v.el, u.el + dy * 0.004)); wake(); });
  const up = () => { held = null; if (S) S.stage.user.held = false; }; on(canvas, 'pointerup', up); on(canvas, 'pointercancel', up);
  const near = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { near.disconnect(); load(); } }, { rootMargin: '600px 0px' }); near.observe(fig);
  const eye = new IntersectionObserver((l) => { vis = l[l.length - 1].isIntersecting; last = 0; wake(); }, { rootMargin: '40px 0px' }); eye.observe(box);
  const ro = new ResizeObserver(() => { size(); jump = jump || !run; wake(); }); ro.observe(box);
  return () => { dead = true; ac.abort(); near.disconnect(); eye.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); S?.dispose(); };
}
