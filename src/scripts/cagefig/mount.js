// Page side of the cage figure: clock, steps, controls and labels. The 3D part is loaded only when the figure comes near.
import { at, LOOP } from './path.js';
import { stand } from '../firstpicture.js';

const SPEED = 82, CHANGE = 1.25, STAY = [2, 2, 0, 3.2], EAR = 8.6; // mm/s; seconds for a change of version; pause after a round; length of the close-up

export function mountCageFig(fig) {
  const $ = (s) => fig.querySelector(s), all = (s) => [...fig.querySelectorAll(s)], words = JSON.parse(fig.dataset.words), rm = matchMedia('(prefers-reduced-motion: reduce)');
  const ac = new AbortController(), { signal } = ac, on = (el, ev, f, o) => el.addEventListener(ev, f, { signal, ...o });
  const box = $('.scene'), canvas = $('.scene canvas'), play = $('[data-act="play"]'), tabs = all('[data-step]'), texts = all('[data-text]'), dots = all('[data-dot]'), status = $('[data-out="status"]'), tags = all('[data-tag]');
  const first = stand();
  let scene = null, step = 0, S = 0, laid = 0, v = 0, t = CHANGE, drain = 0, rest = 0, playing = !rm.matches, tour = playing, raf = 0, last = 0, vis = false, begun = false, dead = false, slow = 0, lead = null, ice = false;

  async function load() {
    try {
      const [{ createCageScene }, { loadPack }] = await Promise.all([import('./scene.js'), import('../printcell/pack.js')]), [head, cages] = await Promise.all([loadPack(fig.dataset.model, signal), loadPack(fig.dataset.cages, signal)]); if (dead) return;
      const phone = matchMedia('(max-width: 40rem)').matches; scene = createCageScene(canvas, { dpr: phone ? 1.75 : 2, shadow: phone ? 1024 : 2048 }, head, cages);
      size(); await scene.warm(); if (dead) return scene.dispose(); if (rm.matches) { S = 74; laid = LOOP; } fig.classList.add('is-live'); label(); draw(0); kick();
      fig.cageFig = { scene, get step() { return step; }, get S() { return S; }, get laid() { return laid; }, get t() { return t; }, show: (k, now) => { tour = false; go(k, now); }, set(o) { tour = false; playing = false; if ('S' in o) S = o.S; if ('laid' in o) laid = o.laid; if ('t' in o) t = o.t; drain = 0; label(); draw(1); }, play() { playing = true; label(); kick(); }, run(s) { ice = true; for (let k = Math.round(s * 60); k > 0; k--) { advance(1 / 60); draw(1 / 60); } } }; // used by the picture tests
    } catch (e) { if (!dead) { console.warn('cage figure:', e); fig.classList.add('is-off'); tabs.forEach((b) => (b.tabIndex = -1)); } }
  }

  // ---- clock: change of version, then one round after another; the close-up of the ear stands still
  function advance(dt) {
    t += dt;
    if (step === 2) { v = 0; if (tour && t > EAR) go(3); return; }
    if (drain) { laid = Math.max(0, laid - drain * dt); if (!laid) drain = 0; v = 0; return; } // the old bead runs back into the nozzle
    if (t < CHANGE) { v = 0; return; }
    const left = tour ? LOOP - laid : Infinity; if (left <= 0.05) { v = 0; rest += dt; if (rest > STAY[step]) go((step + 1) % 4); return; }
    v += (Math.min(SPEED, left * 3 + 4) - v) * (1 - Math.exp(-dt * 7)); const d = Math.min(v * dt, left); S += d; laid += d;
  }
  function go(k, now = false) {
    if (k === step) { if (tour) return; if (k === 2) t = 0; label(); return; }
    const calm = rm.matches && !playing; step = k; t = 0; rest = 0; laid = Math.min(laid, LOOP - 46); if (calm || now) { S = 74; laid = LOOP; t = 99; } else if (k !== 2) drain = Math.max(1, laid) / 0.6;
    scene.show(k, calm || now); label(); if (calm || now) draw(1); kick();
  }
  function label() { play.textContent = playing ? words.pause : words.play; tabs.forEach((b, i) => b.setAttribute('aria-pressed', String(i === step))); texts.forEach((p, i) => { p.classList.toggle('is-on', i === step); p.setAttribute('aria-hidden', String(i !== step)); }); fig.dataset.now = step; }
  function marks() { // labels of the close-up, and the nozzle on the small map
    const o = at(S); dots.forEach((d, i) => { if (i === step) { d.setAttribute('cx', o.x.toFixed(1)); d.setAttribute('cy', (-o.y).toFixed(1)); } });
    for (const e of tags) { const [a, b] = JSON.parse(e.dataset.when), show = step === 2 && t > a && t < b && !scene.stage.blending; e.classList.toggle('is-on', show); if (show) { const [x, y] = scene.project(JSON.parse(e.dataset.at)); e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; } }
  }
  function draw(dt) {
    const now = scene.frame(dt, { S, laid, t, speed: v, calm: rm.matches && !playing }); marks();
    const say = step === 2 || laid < 15 ? '' : rest > 0 ? words.sum.replace('%', $(`[data-step="${step}"] b`).textContent) : now >= 0 ? words.seen : words.blind; if (say !== lead) { lead = say; status.textContent = say; status.classList.toggle('is-seen', now >= 0); status.classList.toggle('is-on', !!say); }
  }
  function frame(now) {
    raf = 0; if (!vis || dead || !scene || ice) { last = 0; return; } const dt = first(last ? Math.min(0.05, (now - last) / 1000) : 0.016); if (last && now - last > 30) slow += 1; else slow = Math.max(0, slow - 0.5); last = now;
    if (playing && begun) advance(dt); draw(dt); if (slow > 40) { slow = 0; scene.stage.calmer(); } if (playing || scene.changing || scene.stage.blending || !rm.matches) kick();
  }
  const kick = () => { if (!raf && vis && !dead) raf = requestAnimationFrame(frame); };
  function size() { if (!scene) return; const b = box.getBoundingClientRect(); scene.stage.resize(b.width, b.height); }

  // ---- controls
  tabs.forEach((b, i) => on(b, 'click', () => { if (!scene) return; tour = false; if (!playing && !rm.matches) playing = true; go(i); }));
  on(play, 'click', () => { playing = !playing; label(); kick(); });
  const pts = new Map();
  on(canvas, 'pointerdown', (e) => { if (!scene || e.button) return; canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); scene.stage.user.held = true; });
  on(canvas, 'pointermove', (e) => {
    if (!pts.has(e.pointerId)) return; const [px, py] = pts.get(e.pointerId), dx = e.clientX - px, dy = e.clientY - py, u = scene.stage.user; if (Math.abs(dx) + Math.abs(dy) > 1) tour = false;
    if (pts.size === 2) { const o = [...pts].find(([id]) => id !== e.pointerId)[1], a = Math.hypot(px - o[0], py - o[1]), c = Math.hypot(e.clientX - o[0], e.clientY - o[1]); u.zoom = Math.max(0.6, Math.min(3, (u.zoom * c) / (a || 1))); }
    else { u.az -= dx * 0.006; u.el += dy * 0.004; u.vaz = rm.matches ? 0 : -dx * 0.12; u.vel = rm.matches ? 0 : dy * 0.08; }
    pts.set(e.pointerId, [e.clientX, e.clientY]); if (rm.matches && !playing) draw(0.016); else kick();
  });
  const up = (e) => { if (pts.delete(e.pointerId) && !pts.size && scene) scene.stage.user.held = false; }; on(canvas, 'pointerup', up); on(canvas, 'pointercancel', up);
  on(canvas, 'wheel', (e) => { if (!scene || !e.ctrlKey) return; e.preventDefault(); const u = scene.stage.user; u.zoom = Math.max(0.6, Math.min(3, u.zoom * Math.exp(-e.deltaY * 0.0016))); kick(); }, { passive: false });
  on(document, 'visibilitychange', () => { last = 0; if (!document.hidden) kick(); });

  const near = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { near.disconnect(); load(); } }, { rootMargin: '500px 0px' }); near.observe(fig);
  const seen = new IntersectionObserver((l) => { const e = l[l.length - 1]; vis = e.isIntersecting; begun ||= e.intersectionRatio > 0.5; last = 0; kick(); }, { threshold: [0, 0.5] }); // the clock starts when half of the scene is in the window
  seen.observe(canvas);
  const ro = new ResizeObserver(() => { size(); if (scene && !playing) draw(rm.matches ? 1 : 0.016); kick(); }); ro.observe(box);
  return () => { dead = true; ac.abort(); near.disconnect(); seen.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); scene?.dispose(); };
}
