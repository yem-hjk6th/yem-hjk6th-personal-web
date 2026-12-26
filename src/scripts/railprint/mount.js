// Views, layer slider, joint bars and readouts of the KR 120 figure. The 3D part is loaded when the figure comes near.
import { clamp, loadPack, smooth } from '../printcell/pack.js';

const FEED = 50, RATE = { whole: 30, nozzle: 1, top: 30, piece: 30 }, STAY = { nozzle: 4.5, top: 4.3, piece: 2.2 }, NEXT = { nozzle: 'top', top: 'piece', piece: 'whole' }, FIRST = [87, 0.5], LOW = [3, 0.5], CLOSE = [187, 0.84], SETOFF = 0.72, D = 180 / Math.PI; // mm/s in the program; playback; seconds per view on tour; [layer (0-based), share of the layer]: first picture, start of the second round, the place where the wall leans; the share at which the camera sets off to it (the head needs the rest to slow down)
export function mountRail(fig) {
  const $ = (s) => fig.querySelector(s), all = (s) => [...fig.querySelectorAll(s)], rm = matchMedia('(prefers-reduced-motion: reduce)'), ac = new AbortController(), { signal } = ac, on = (el, ev, f, o) => el.addEventListener(ev, f, { signal, ...o });
  const W = JSON.parse(fig.dataset.words), box = $('.stage'), canvas = $('.stage canvas'), panel = $('.panel'), play = $('[data-act="play"]'), slide = $('input[type=range]'), note = $('[data-out="note"]'), pills = all('[data-view]'), axes = all('.axes li').slice(0, 6), out = Object.fromEntries(['layer', 'height', 'time', 'lean'].map((k) => [k, $(`[data-out="${k}"]`)]));
  let S = null, run = !rm.matches, tour = !rm.matches, still = rm.matches, raf = 0, last = 0, vis = false, dead = false, slow = 0, frozen = false, wait = 0, wide = true, aside = -1, v = 0, park = 0, turn = 0, jump = true, seen = '', settled = 0, cut = null, keep = null, time = 0, lag = 0, pace = RATE.whole, plan = null;
  const view = () => S?.S.view ?? 'whole', end = () => S.C.length, spot = ([n, u]) => S.C.begins[n] + (S.C.ends[n] - S.C.begins[n]) * u;

  function mark() {
    const k = view(), q = S.S.q, n = S.S.layer, on = `${k}|${n}|${Math.round(turn * 100)}|${run}|${Math.round(v / 20)}|${Math.round(q[0] * 400)}|${Math.round(q[4] * 400)}|${Math.round(park * 200)}`; if (on === seen) return; const was = seen.split('|')[0]; seen = on;
    if (was !== k) { fig.dataset.at = k; pills.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === k))); note.textContent = W[`note_${k}`]; out.lean.previousElementSibling.textContent = k === 'piece' ? W.length : W.lean; slide.min = k === 'piece' ? 0 : 1; slide.max = k === 'piece' ? 100 : S.C.L; slide.setAttribute('aria-label', k === 'piece' ? W.slider_turn : W.slider_layer); }
    if (document.activeElement !== slide || run) slide.value = k === 'piece' ? Math.round(turn * 100) : n + 1; fig.style.setProperty('--at', `${(100 * (k === 'piece' ? turn : n / (S.C.L - 1))).toFixed(2)}%`);
    slide.setAttribute('aria-valuetext', k === 'piece' ? `${Math.round(turn * 100)} %` : `${W.layer} ${n + 1} ${W.of} ${S.C.L}`);
    const min = Math.round(v / FEED / 60); out.layer.textContent = `${n + 1} ${W.of} ${S.C.L}`; out.height.textContent = `${Math.round((n + 1) * 2.85)} mm`; out.time.textContent = `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`; out.lean.textContent = k === 'piece' ? W.length_all : `${Math.round(S.S.lean * D)}°`;
    axes.forEach((li, i) => { const [a, b] = S.LIMITS[i]; li.style.setProperty('--q', `${(100 * clamp((q[i] - a) / (b - a))).toFixed(1)}%`); li.lastElementChild.textContent = `${Math.round(q[i] * D)}°`.replace('-', '−'); });
    play.textContent = run ? W.pause : W.play;
  }
  // the camera travels when the print goes on from where it is; else the picture fades out and in
  function go(k, seconds = 1.7) {
    if (!S) return; wait = 0; plan = null; const from = view(), full = v >= end() - 5; if (k === from && !cut) return; let to = v, lay = 0, cutting = false;
    if (k === 'piece') { keep = full ? keep : v; to = end(); cutting = true; } else if (from === 'piece' || full) { to = tour && k === 'whole' ? spot(LOW) : keep ?? spot(FIRST); cutting = true; }
    if (k === 'nozzle' && (from === 'piece' || S.S.pins < 12)) { to = spot(CLOSE); cutting = true; } // there the wall leans
    if (k === 'piece' && still) lay = 1; const apply = () => { v = to; turn = lay; park = k === 'piece' ? 1 : 0; time = 0; pace = RATE[k]; S.set(v, park); S.upright(turn); };
    if (still || !cutting) { if (still) apply(); S.setView(k, still ? 0.001 : seconds); if (still) jump = true; mark(); return; }
    cut = { t: 0, apply() { apply(); S.setView(k, 0.001); jump = true; mark(); } }; fig.classList.add('is-cut');
  }
  // the lines of the first layer run beside the wall: the share of the next layer that is nearest to the head
  function beside() { const C = S.C, { x, y } = S.S.tip; let least = Infinity, u = 0; for (let i = C.start[1]; i < C.start[2]; i++) { const d = Math.hypot(C.px[i] - x, C.py[i] - y); if (d < least) { least = d; u = (C.s[i] - C.begins[1]) / (C.ends[1] - C.begins[1]); } } return u; }
  // Whole cell: a time-lapse. The head goes round at 30 times the real speed, and layers are left out between two pictures: once round and a part, in about four seconds, takes it to the end of the print; on tour to the place where the wall leans, and there the camera moves in.
  function lapse(way) { // of the head since the last picture, mm
    const C = S.C, long = (n) => C.ends[n] - C.begins[n];
    if (plan?.tour !== tour) { S.set(v, park); const n = S.S.layer, u = n ? clamp((v - C.begins[n]) / long(n)) : beside(), to = tour ? [Math.max(n, CLOSE[0]), SETOFF] : [C.L - 1, 1], all = to[1] - u + (to[1] - u < 0.7 && n < C.L - 1 ? 1 : 0), laps = Math.ceil(u + all) - 1; plan = { tour, n, u, all, laps, skip: Math.max(0, to[0] - n - laps), at: 0 }; }
    plan.at += way / long(Math.max(1, S.S.layer)); const { all } = plan, at = plan.u + plan.at, lap = Math.min(plan.laps, Math.floor(at)), k = Math.min(C.L - 1, plan.n + lap + Math.floor(plan.skip * smooth(plan.at / all) + 1e-6));
    if (all <= 0) v = Math.min(end(), v + way); else if (plan.at < all) v = k ? Math.max(v, spot([k, at - lap])) : v + way; else if (tour) { v = Math.max(v, spot([k, SETOFF])); go('nozzle'); } else v = end();
  }
  function step(dt) {
    if (cut) { cut.t += dt; if (cut.apply && cut.t > 0.32) { cut.apply(); cut.apply = null; fig.classList.remove('is-cut'); } else if (cut.t > 0.45) cut = null; return; }
    const k = view(), piece = k === 'piece'; time += dt; lag = run ? lag + dt : 0.5; // a gentle start: the still picture has faded before the head moves on
    if (run) {
      if (piece) { if (turn < 1) turn = Math.min(1, turn + dt / 1.4); else if ((wait += dt) > (tour ? STAY[k] : 8)) { if (tour) go(NEXT[k]); else run = false; } }
      else if (v < end()) { pace += (RATE[k] - pace) * (1 - Math.exp(-dt * 3.4)); const way = dt * FEED * pace * smooth((lag - 0.2) / 0.55); if (k === 'whole') lapse(way); else { v = Math.min(end(), v + way); wait += dt; if (tour && wait > STAY[k]) go(NEXT[k]); } }
      else if (park < 1) park = Math.min(1, park + dt / 1.6); else if (tour) go('piece'); else run = false;
    }
    S.set(v, park); S.upright(turn);
  }
  function shift(dt) { // wide layout: the picture stands left of the panel
    const to = wide ? { whole: 0.16, nozzle: 0.155, top: 0.19, piece: 0.15 }[view()] : 0, [w, h] = S.stage.size; if (aside < 0 || jump) aside = to; else aside += (to - aside) * (1 - Math.exp(-dt * 3)); S.stage.camera.setViewOffset(w, h, w * aside, wide ? 0 : h * 0.02, w, h);
  }
  function tick(dt) { step(dt); shift(dt); S.frame(dt, { drift: still ? 0 : 1, jump, spin: turn >= 1 && !still ? 0.5 * Math.sin(wait * 0.42) : 0 }); jump = false; mark(); }
  function frame(now) {
    raf = 0; if (!vis || dead || !S) { last = 0; return; } const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; if (last && now - last > 30) slow++; else slow = Math.max(0, slow - 0.5); last = now;
    tick(dt); if (slow > 40) { slow = 0; S.stage.calmer(); } const u = S.stage.user; settled = run || cut || S.stage.blending || u.held || Math.abs(u.vaz) + Math.abs(u.vel) > 0.002 ? 0 : settled + dt; if (settled < 1.2) kick(); else last = 0;
  }
  const kick = () => { if (!raf && vis && !dead && !frozen) raf = requestAnimationFrame(frame); }, wake = () => { settled = 0; kick(); };
  function size() { if (!S) return; const b = box.getBoundingClientRect(); if (!b.width) return; S.stage.resize(b.width, b.height); wide = getComputedStyle(panel).position === 'absolute'; aside = -1; const f = wide ? [1.5, 1.1, 1.3, 1.25] : [1.0, 0.9, 1.0, 0.95]; ['whole', 'nozzle', 'top', 'piece'].forEach((k, i) => { S.views[k].fit = f[i]; }); }
  async function load() {
    try {
      const [{ createRail }, cell, path] = await Promise.all([import('./scene.js'), loadPack(fig.dataset.cell, signal), loadPack(fig.dataset.path, signal)]); if (dead) return; const phone = matchMedia('(max-width: 40rem)').matches;
      S = createRail(canvas, { dpr: phone ? 1.75 : 2, shadow: 2048, sharp: !phone }, cell, path); fig.classList.add('is-live'); size(); v = spot(FIRST); S.set(v); await S.warm(); if (dead) return S.dispose(); jump = true; tick(1e-3); fig.classList.add('is-ready'); mark(); wake();
      fig.rail = { S, go, get v() { return v; }, get run() { return run; }, get turn() { return turn; }, get park() { return park; }, get tour() { return tour; }, quiet() { tour = false; }, pause() { tour = run = false; mark(); }, // for the tests: pictures at an exact state
        at(o) { frozen = true; cancelAnimationFrame(raf); raf = 0; tour = run = false; cut = null; fig.classList.remove('is-cut'); if (o.view) S.setView(o.view, 0.001); if (o.layer) v = spot([o.layer - 1, o.u ?? 0]); if (o.v != null) v = o.v; park = o.park ?? (view() === 'piece' ? 1 : 0); turn = o.turn ?? (view() === 'piece' ? 1 : 0); if (view() === 'piece') v = end(); wait = 0; jump = true; tick(1e-3); jump = true; tick(0.02); },
        get lag() { return lag; }, advance(seconds, hz = 30) { frozen = true; cancelAnimationFrame(raf); raf = 0; run = true; for (let t = 0; t < seconds; t += 1 / hz) tick(1 / hz); }, thaw() { frozen = false; run = true; wake(); } };
    } catch (e) { if (!dead) { console.warn('rail:', e); fig.querySelector('.clip').append(fig.querySelector('template').content.cloneNode(true)); fig.classList.remove('is-live'); fig.classList.add('is-still'); } }
  }

  on(play, 'click', () => { if (!S) return; still = false; run = !run; if (run) { tour = true; wait = 0; plan = null; if (view() === 'piece' && turn >= 1) { turn = 0; time = 0; } else if (view() !== 'piece' && v >= end()) { v = 0; park = 0; } } else tour = false; mark(); wake(); });
  pills.forEach((b) => on(b, 'click', () => { tour = false; if (!S) return; if (!still) run = true; go(b.dataset.view); wake(); }));
  on(slide, 'input', () => { if (!S) return; tour = run = false; if (view() === 'piece') turn = +slide.value / 100; else { const n = +slide.value - 1; park = 0; v = n === S.C.L - 1 ? end() : S.C.ends[n] - 0.01; if (still) jump = true; } wake(); });
  let held = null; on(canvas, 'pointerdown', (e) => { if (!S || e.button) return; canvas.setPointerCapture(e.pointerId); held = [e.clientX, e.clientY]; S.stage.user.held = true; });
  on(canvas, 'pointermove', (e) => { if (!held) return; const dx = e.clientX - held[0], dy = e.clientY - held[1], u = S.stage.user, { el } = S.views[view()]; held = [e.clientX, e.clientY]; if (Math.abs(dx) + Math.abs(dy) > 1) tour = false; u.az -= dx * 0.006; u.el = clamp(u.el + dy * 0.004, 0.06 - el, 1.45 - el); u.vaz = -dx * 0.12; u.vel = dy * 0.07; wake(); });
  const up = () => { held = null; if (S) S.stage.user.held = false; }; on(canvas, 'pointerup', up); on(canvas, 'pointercancel', up);
  const near = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { near.disconnect(); load(); } }, { rootMargin: '600px 0px' }); near.observe(fig);
  const eye = new IntersectionObserver((l) => { vis = l[l.length - 1].isIntersecting; last = 0; wake(); }, { rootMargin: '40px 0px' }); eye.observe(box);
  const ro = new ResizeObserver(() => { size(); wake(); }); ro.observe(box);
  return () => { dead = true; ac.abort(); near.disconnect(); eye.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); S?.dispose(); };
}
