// Steps, slider and labels of the panel figure: printing, space to grow, growth over four weeks.
import { clamp, loadPack, smooth } from '../printcell/pack.js';

const TOUR = { last: 900, turn: 280, lift: 2.6, fill: 4.6, rest: { print: 0.4, space: 3.4, growth: 4 }, weeks: 19 }; // mm of strand, seconds
export function mountPanel(fig) {
  const $ = (s) => fig.querySelector(s), all = (s) => [...fig.querySelectorAll(s)], rm = matchMedia('(prefers-reduced-motion: reduce)'), ac = new AbortController(), { signal } = ac, on = (el, ev, f, o) => el.addEventListener(ev, f, { signal, ...o });
  const W = JSON.parse(fig.dataset.words), box = $('.stage'), canvas = $('.stage canvas'), play = $('[data-act="play"]'), zoom = $('[data-act="zoom"]'), note = $('[data-out="note"]'), slide = $('.dial input'), ghost = $('.ghost'), steps = all('[data-step]'), tags = all('[data-tag]'), dt_ = $('[data-out="name"]'), dd = $('[data-out="value"]'), scales = all('[data-scale]');
  let P = null, tour = !rm.matches, run = !rm.matches, raf = 0, last = 0, vis = false, dead = false, awake = false, slow = 0, clock = 0, frozen = false, manual = null, shown = '', seen = '', farNow = 0;
  const still = () => !run;

  // ---- the print lasts too long to be shown in full: first strand on the mesh, end of layer 2 and start of layer 3, end of layer 4; a short dissolve joins the pieces
  let plan = []; const pieces = (s) => { const n = P.S.len, half = n / 2, end = [n - TOUR.last, n]; return s === undefined ? [[150, 480], [half - TOUR.turn, half + TOUR.turn], end] : s < n - TOUR.last - 460 ? [[s, s + 460], end] : [[s, n]]; };
  function melt(duration) { P.stage.render(); ghost.width = canvas.width; ghost.height = canvas.height; ghost.getContext('2d').drawImage(canvas, 0, 0); ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration, easing: 'ease-in-out' }); } // the last picture fades out over the new one
  function skip() { melt(500); plan.shift(); P.S.s = plan[0][0]; P.cut(); }

  // ---- one step of the story at a given time after its start; the camera distance follows the story unless the visitor chose it
  const auto = () => { const S = P.S; if (S.step === 'print') return smooth((S.s - (S.len - TOUR.last * 0.95)) / (TOUR.last * 0.95)); if (S.step === 'growth') return smooth((S.week - 2.7) / 1.15); return 0; };
  const done = () => { const S = P.S; return S.step === 'print' ? S.s >= S.len && S.park >= 1 : S.step === 'space' ? S.gold >= 1 : S.week >= 4; };
  function move(dt) {
    const S = P.S; clock += dt;
    if (S.step === 'print') { if (S.s < S.len) { S.s = Math.min(plan[0][1], S.s + S.SPEED * dt); if (plan.length > 1 && S.s >= plan[0][1]) skip(); } else S.park = Math.min(1, S.park + dt / TOUR.lift); }
    else if (S.step === 'space') { if (clock > 1.1) S.gold = Math.min(1, S.gold + dt / TOUR.fill); S.park = 1; }
    else { S.park = 1; if (clock > 1 && P.ready) S.week = Math.min(4, S.week + (4 / TOUR.weeks) * dt); }
  }
  function go(step, settle = false) {
    const S = P.S, was = S.step; if (!settle && was !== step && (step === 'print' || was === 'growth')) melt(400); S.step = step; clock = 0; manual = null; if (was !== step) { P.stage.leave(step === 'growth' ? 2.6 : 2); P.stage.user.az = P.stage.user.el = 0; }
    if (step === 'print') { plan = pieces(); S.s = plan[0][0]; P.cut(); S.park = 0; S.week = 0; S.gold = 0; } else { S.s = S.len; S.park = settle || was !== 'print' ? 1 : S.park; S.week = 0; if (step === 'space') S.gold = 0; }
    if (settle) { if (step === 'space') S.gold = 1; if (step === 'growth') S.week = 3; if (step === 'print') { S.s = S.len - TOUR.last * 0.7; plan = pieces(S.s); } }
    farNow = auto();
  }

  // ---- words, numbers, slider
  const place = (el, p, a) => { el.style.opacity = a; if (a) el.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px) translate(-50%,0)`; };
  function words() {
    const S = P.S, st = S.step, wk = Math.min(4, Math.floor(S.week + 0.02)), k = `${st}|${wk}|${tour}`; if (k !== seen) { seen = k; steps.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.step === st))); note.textContent = st === 'growth' ? W.weeks[wk] : W.steps[st].text; fig.dataset.at = st; scales.forEach((e) => { e.hidden = e.dataset.scale !== (st === 'growth' ? st : 'print'); }); slide.disabled = st === 'space'; slide.setAttribute('aria-label', st === 'growth' ? W.week : W.layer); }
    const v = st === 'growth' ? S.week / 4 : st === 'print' ? S.s / S.len : 0; if (document.activeElement !== slide || tour || !pressed) slide.value = Math.round(v * 1000); fig.style.setProperty('--at', v.toFixed(4));
    const text = st === 'growth' ? `${W.week}|${S.week.toFixed(1).replace('.0', '')}` : st === 'print' ? `${W.layer}|${S.layer + 1} ${W.of} 4` : '|'; if (text !== shown) { shown = text; const [a, b] = text.split('|'); dt_.textContent = a; dd.textContent = b; slide.setAttribute('aria-valuetext', `${a} ${b}`); }
    if (zoom) zoom.textContent = farNow > 0.5 ? W.close : W.whole;
  }
  const v3 = { x: 0, y: 0, z: 0 };
  function labels() {
    const S = P.S, on_ = S.step === 'space' && !P.stage.blending ? 1 : 0;
    P.samples.forEach((t, i) => { const el = tags[i], q = t.group.position; v3.x = q.x + 57; v3.y = q.y; v3.z = q.z - 5; place(el, P.project(v3), on_); el.classList.toggle('is-full', S.gold >= 1); });
  }
  const label = () => { play.textContent = run && (tour || !done()) ? W.pause : W.play; };

  function tick(dt) {
    const S = P.S, wait = run && hold > 0; if (wait) hold -= dt; if (run && !wait) { move(dt); if (tour && done()) { rest += dt; if (rest > TOUR.rest[S.step]) { rest = 0; const o = P.STEPS; go(o[(o.indexOf(S.step) + 1) % o.length]); } } else rest = 0; }
    const u = P.stage.user, goal = manual ?? auto(); u.zoom += (1 - u.zoom) * (still() ? 1 : wait ? 0 : 1 - Math.exp(-dt * 1.4)); // on narrow screens the figure starts as large as the still picture
    farNow += (goal - farNow) * (still() ? 1 : 1 - Math.exp(-dt * (manual === null ? 9 : 2.4))); P.far = farNow; P.frame(dt, { drift: run ? 1 : 0 }); words(); labels(); label();
  }
  let rest = 0, pressed = false, hold = 0.45; // nothing moves while the still picture fades out
  function frame(now) {
    raf = 0; if (!vis || dead || !awake) { last = 0; return; } const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; if (last && now - last > 30) slow += 1; else slow = Math.max(0, slow - 0.5); last = now;
    tick(dt); if (slow > 40) { slow = 0; P.stage.calmer(); } if (run || P.busy || !P.ready || Math.abs((manual ?? auto()) - farNow) > 1e-3 || Math.abs(P.stage.user.vaz) + Math.abs(P.stage.user.vel) > 0.002) kick();
  }
  const kick = () => { if (!raf && vis && !dead && !frozen && awake) raf = requestAnimationFrame(frame); };
  function size() { const b = box.getBoundingClientRect(); if (!P || !b.width) return; P.resize(b.width, b.height, getComputedStyle($('.steps')).position === 'absolute'); }
  async function load() {
    try {
      const [{ createPanel }, model] = await Promise.all([import('./scene.js'), loadPack(fig.dataset.model, signal)]); if (dead) return; const phone = matchMedia('(max-width: 40rem)').matches;
      P = await createPanel({ canvas, model, quality: { dpr: phone ? 1.75 : 1.85, least: 1.4, shadow: phone ? 1024 : 2048 }, threads: phone ? 20000 : 34000 }); if (dead) return P.dispose(); fig.classList.add('is-live'); size(); await P.warm(); if (dead) return P.dispose(); awake = true; go('print', rm.matches); if (run) P.stage.user.zoom = Math.max(1, (P.V.nozzle.fit * P.stage.size[1]) / P.stage.size[0]); fig.classList.add('is-ready'); label(); words(); kick();
      fig.panel = { scene: P, go, pause() { tour = run = false; label(); }, set(o) { Object.assign(P.S, o); }, view(v) { manual = v; farNow = v ?? auto(); }, get step() { return P.S.step; }, ready() { P.grow(1e9); }, advance(seconds, fps = 30) { frozen = true; cancelAnimationFrame(raf); raf = 0; for (let t = 0; t < seconds - 1e-6; t += 1 / fps) tick(1 / fps); }, draw() { frozen = true; cancelAnimationFrame(raf); raf = 0; const r = run; run = false; P.far = farNow = manual ?? auto(); P.stage.look(P.view, 9); P.frame(9, { drift: 0 }); words(); labels(); run = r; } };
    } catch (e) { if (!dead) { console.warn('panel:', e); fig.classList.remove('is-live'); fig.classList.add('is-still'); } }
  }

  on(play, 'click', () => { if (!P) return; if (run && (tour || !done())) run = tour = false; else { run = tour = true; if (done()) { const o = P.STEPS; go(o[(o.indexOf(P.S.step) + 1) % o.length]); } } label(); kick(); });
  if (zoom) on(zoom, 'click', () => { if (!P) return; tour = false; manual = farNow > 0.5 ? 0 : 1; if (still()) farNow = manual; label(); kick(); });
  steps.forEach((b) => on(b, 'click', () => { if (!P) return; tour = false; go(b.dataset.step, rm.matches && !run); if (!rm.matches) run = true; label(); kick(); }));
  on(slide, 'pointerdown', () => { pressed = true; }); for (const e of ['pointerup', 'pointercancel', 'blur']) on(slide, e, () => { pressed = false; });
  on(slide, 'input', () => { if (!P) return; const v = +slide.value / 1000, S = P.S; tour = run = false; if (S.step === 'growth') { if (manual === null) manual = farNow > 0.5 ? 1 : 0; S.week = v * 4; } else if (S.step === 'print') { S.s = Math.max(1, v * S.len); plan = pieces(S.s); S.park = 0; if (manual === null) manual = 0.55; } label(); kick(); });
  let held = null; on(canvas, 'pointerdown', (e) => { if (!P || e.button) return; canvas.setPointerCapture(e.pointerId); held = [e.clientX, e.clientY]; P.stage.user.held = true; });
  on(canvas, 'pointermove', (e) => { if (!held) return; const dx = e.clientX - held[0], dy = e.clientY - held[1], u = P.stage.user, el = P.view.el; held = [e.clientX, e.clientY]; if (Math.abs(dx) + Math.abs(dy) > 1 && tour) { tour = false; label(); } u.az = clamp(u.az - dx * 0.006, -1.5, 1.5); u.el = clamp(u.el + dy * 0.004, 0.14 - el, 1.45 - el); u.vaz = -dx * 0.1; u.vel = dy * 0.06; kick(); });
  const up = () => { held = null; if (P) P.stage.user.held = false; }; on(canvas, 'pointerup', up); on(canvas, 'pointercancel', up);
  // a busy browser reports several changes in one message: the last one counts
  const near = new IntersectionObserver((e) => { if (e.at(-1).isIntersecting) { near.disconnect(); load(); } }, { rootMargin: '600px 0px' }); near.observe(fig);
  const eye = new IntersectionObserver((e) => { vis = e.at(-1).isIntersecting; last = 0; kick(); }, { rootMargin: '40px 0px' }); eye.observe(box);
  const ro = new ResizeObserver(() => { size(); kick(); }); ro.observe(box);
  return () => { dead = true; ac.abort(); near.disconnect(); eye.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); P?.dispose(); };
}
