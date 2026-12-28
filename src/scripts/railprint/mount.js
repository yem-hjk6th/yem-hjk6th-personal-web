// Views, layer slider, joint bars and readouts of the KR 120 figure. The 3D part is loaded when the figure comes near.
import { clamp, loadPack, smooth } from '../printcell/pack.js';

// The round is one movement without a cut: the finished chair stands upright, lies down as it was printed (view 'side': the whole cell from a little higher, so that the edge of the wall can be seen), the head lays the last two layers, and the chair turns upright again.
const FEED = 50, RATE = { whole: 30, side: 30, nozzle: 1, top: 30, piece: 30 }, STAY = { nozzle: 4.5, top: 4.3, piece: 2 }, NEXT = { nozzle: 'top', top: 'piece' }, TURN = 3, FIRST = [87, 0.5], CLOSE = [187, 0.84], LAST = [209, 0.13], D = 180 / Math.PI; // mm/s in the program; playback; seconds per view on tour; seconds in which the chair turns over; [layer (0-based), share of the layer]: where a visitor's look at the print begins, the place where the wall leans, the last two layers
export function mountRail(fig) {
  const $ = (s) => fig.querySelector(s), all = (s) => [...fig.querySelectorAll(s)], rm = matchMedia('(prefers-reduced-motion: reduce)'), ac = new AbortController(), { signal } = ac, on = (el, ev, f, o) => el.addEventListener(ev, f, { signal, ...o });
  const W = JSON.parse(fig.dataset.words), box = $('.stage'), canvas = $('.stage canvas'), panel = $('.panel'), play = $('[data-act="play"]'), slide = $('input[type=range]'), note = $('[data-out="note"]'), pills = all('[data-view]'), axes = all('.axes li').slice(0, 6), out = Object.fromEntries(['layer', 'height', 'time', 'lean'].map((k) => [k, $(`[data-out="${k}"]`)]));
  let S = null, run = !rm.matches, tour = !rm.matches, still = rm.matches, raf = 0, last = 0, vis = false, dead = false, slow = 0, frozen = false, wait = 0, wide = true, aside = -1, v = 0, park = 1, turn = 1, yaw = 0, jump = true, seen = '', settled = 0, cut = null, keep = null, time = 0, lag = 0, pace = RATE.whole, plan = null, hold = false; // hold: Pause also stops a flight of the camera
  const view = () => S?.S.view ?? 'piece', end = () => S.C.length, spot = ([n, u]) => S.C.begins[n] + (S.C.ends[n] - S.C.begins[n]) * u;
  const lies = () => view() !== 'piece' && (turn > 0 || (park > 0 && v < end())); // the chair is on its way down, or the head on its way back

  function mark() {
    const k = view() === 'side' ? 'whole' : view(), q = S.S.q, n = S.S.layer, on = `${k}|${n}|${Math.round(turn * 100)}|${run}|${Math.round(v / 20)}|${Math.round(q[0] * 400)}|${Math.round(q[4] * 400)}|${Math.round(park * 200)}`; if (on === seen) return; const was = seen.split('|')[0], over = lies(); seen = on;
    const say = W[`note_${over && k === 'whole' ? 'side' : k === 'whole' && v >= spot(LAST) && (view() === 'side' || (run && !plan)) ? 'last' : k}`]; if (note.textContent !== say) note.textContent = say; fig.classList.toggle('is-over', over); // meanwhile the numbers of the print are away: they change unseen
    if (was !== k) { fig.dataset.at = k; pills.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === k))); slide.min = k === 'piece' ? 0 : 1; slide.max = k === 'piece' ? 100 : S.C.L; slide.setAttribute('aria-label', k === 'piece' ? W.slider_turn : W.slider_layer); }
    if (document.activeElement !== slide || run) slide.value = k === 'piece' ? Math.round(turn * 100) : n + 1; fig.style.setProperty('--at', `${(100 * (k === 'piece' ? turn : n / (S.C.L - 1))).toFixed(2)}%`);
    slide.setAttribute('aria-valuetext', k === 'piece' ? `${Math.round(turn * 100)} %` : `${W.layer} ${n + 1} ${W.of} ${S.C.L}`);
    const min = Math.round(v / FEED / 60); if (!over || turn < 0.88) { out.lean.previousElementSibling.textContent = k === 'piece' ? W.length : W.lean; out.layer.textContent = `${n + 1} ${W.of} ${S.C.L}`; out.height.textContent = `${Math.round((n + 1) * 2.85)} mm`; out.time.textContent = `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`; out.lean.textContent = k === 'piece' ? W.length_all : `${Math.round(S.S.lean * D)}°`; }
    axes.forEach((li, i) => { const [a, b] = S.LIMITS[i]; li.style.setProperty('--q', `${(100 * clamp((q[i] - a) / (b - a))).toFixed(1)}%`); li.lastElementChild.textContent = `${Math.round(q[i] * D)}°`.replace('-', '−'); });
    play.textContent = run ? W.pause : W.play;
  }
  const uncut = () => { if (cut) { cut = null; fig.classList.remove('is-cut'); } }; // a newer choice takes the place of one that is still behind the fade
  // the camera travels when the print goes on from where it is; else the picture fades out and in
  function go(k, seconds = 1.7) {
    if (!S) return; wait = 0; plan = null; const from = view(), full = v >= end() - 5; if (k === from && !cut) return; uncut(); let to = v, lay = 0, cutting = false;
    if (k === 'piece' && turn > 0) { v = end(); S.setView(k, seconds); mark(); return; } // still on its way down: it turns back
    if (k === 'piece') { keep = v < spot(LAST) ? v : keep; to = end(); cutting = true; } else if (from === 'piece' || full) { to = keep ?? spot(FIRST); cutting = true; }
    if (k === 'nozzle' && (from === 'piece' || S.S.pins < 12)) { to = spot(CLOSE); cutting = true; } // there the wall leans
    if (k === 'piece' && still) lay = 1; const apply = () => { v = to; turn = lay; yaw = 0; park = k === 'piece' ? 1 : 0; time = 0; pace = RATE[k]; S.set(v, park); S.upright(turn); };
    if (still || !cutting) { if (still) apply(); S.setView(k, still ? 0.001 : seconds); if (still) jump = true; mark(); return; }
    cut = { t: 0, apply() { apply(); S.setView(k, 0.001); jump = true; mark(); } }; fig.classList.add('is-cut');
  }
  function roll(k) { wait = 0; if (k === 'piece') yaw = 0; plan = null; S.setView(k, TURN); } // on tour from the chair to the print and back: no cut, and what the chair has turned about its own axis runs out while it lies down
  // the lines of the first layer run beside the wall: the share of the next layer that is nearest to the head
  function beside() { const C = S.C, { x, y } = S.S.tip; let least = Infinity, u = 0; for (let i = C.start[1]; i < C.start[2]; i++) { const d = Math.hypot(C.px[i] - x, C.py[i] - y); if (d < least) { least = d; u = (C.s[i] - C.begins[1]) / (C.ends[1] - C.begins[1]); } } return u; }
  // Whole cell: a time-lapse. The head goes round at 30 times the real speed, and layers are left out between two pictures: once round and a part, in about four seconds, takes it to the end of the print.
  function lapse(way) { // of the head since the last picture, mm
    const C = S.C, long = (n) => C.ends[n] - C.begins[n];
    if (!plan) { S.set(v, park); const n = S.S.layer, u = n ? clamp((v - C.begins[n]) / long(n)) : beside(), all = 1 - u + (u > 0.3 && n < C.L - 1 ? 1 : 0), laps = Math.ceil(u + all) - 1; plan = { n, u, all, laps, skip: Math.max(0, C.L - 1 - n - laps), at: 0 }; }
    plan.at += way / long(Math.max(1, S.S.layer)); const { all } = plan, at = plan.u + plan.at, lap = Math.min(plan.laps, Math.floor(at)), k = Math.min(C.L - 1, plan.n + lap + Math.floor(plan.skip * smooth(plan.at / all) + 1e-6));
    if (plan.at < all) v = k ? Math.max(v, spot([k, at - lap])) : v + way; else v = end();
  }
  function step(dt) {
    if (cut) { cut.t += dt; if (cut.apply && cut.t > 0.32) { cut.apply(); cut.apply = null; fig.classList.remove('is-cut'); } else if (cut.t > 0.45) cut = null; return; }
    const k = view(); time += dt; lag = run ? lag + dt : 0.5; // a gentle start: the still picture has faded before the head moves on
    if (run) {
      if (k === 'piece') { // the head leaves, then the chair turns upright
        park = Math.min(1, park + dt / 1.6); if (turn < 1) { if (park > 0.4) turn = Math.min(1, turn + dt / (tour ? TURN : 1.25)); } else if ((wait += dt) > (tour ? STAY[k] : 8)) { if (tour) roll('side'); else run = false; }
      } else if (lies()) { // the chair lies down, then the head comes back to the edge of the wall
        turn = Math.max(0, turn - dt / TURN); if (turn < 0.86) v = Math.min(v, spot(LAST)); if (turn < 0.4) park = Math.max(0, park - dt / 1.5); lag = 0.1;
      } else if (v < end()) {
        pace += (RATE[k] - pace) * (1 - Math.exp(-dt * 3.4)); const way = dt * FEED * pace * smooth((lag - 0.2) / 0.55); if (k === 'whole' && (plan || S.S.layer < LAST[0])) lapse(way); else { v = Math.min(end(), v + way); wait += dt; if (tour && wait > STAY[k]) go(NEXT[k]); }
      } else if (tour) roll('piece'); else if (park < 1) park = Math.min(1, park + dt / 1.6); else run = false;
    }
    S.set(v, park); S.upright(turn);
  }
  function shift(dt) { // wide layout: the picture stands left of the panel
    const to = wide ? { whole: 0.16, side: 0.16, nozzle: 0.155, top: 0.19, piece: 0.15 }[view()] : 0, [w, h] = S.stage.size; if (aside < 0 || jump) aside = to; else aside += (to - aside) * (1 - Math.exp(-dt * 3)); S.stage.camera.setViewOffset(w, h, w * aside, wide ? 0 : h * 0.02, w, h);
  }
  function tick(sec) { step(sec); const dt = hold ? 0 : sec; shift(dt); if (view() === 'piece' && turn >= 1) yaw = still ? 0 : yaw + (0.5 * Math.sin(wait * 0.42) - yaw) * (1 - Math.exp(-dt * 4)); S.frame(dt, { drift: still ? 0 : 1, jump, spin: yaw * smooth(turn) }); jump = false; mark(); }
  function frame(now) {
    raf = 0; if (!vis || dead || !S) { last = 0; return; } const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; if (last && now - last > 30) slow++; else slow = Math.max(0, slow - 0.5); last = now;
    tick(dt); if (slow > 40) { slow = 0; S.stage.calmer(); } const u = S.stage.user; settled = run || cut || (S.stage.blending && !hold) || u.held || Math.abs(u.vaz) + Math.abs(u.vel) > 0.002 ? 0 : settled + dt; if (settled < 1.2) kick(); else last = 0;
  }
  const kick = () => { if (!raf && vis && !dead && !frozen) raf = requestAnimationFrame(frame); }, wake = () => { settled = 0; kick(); };
  function size() { if (!S) return; const b = box.getBoundingClientRect(); if (!b.width) return; S.stage.resize(b.width, b.height); wide = getComputedStyle(panel).position === 'absolute'; aside = -1; const f = wide ? [1.5, 1.1, 1.3, 1.25] : [1.0, 0.9, 1.0, 0.95]; ['whole', 'nozzle', 'top', 'piece'].forEach((k, i) => { S.views[k].fit = f[i]; }); S.views.side.fit = f[0]; }
  async function load() {
    try {
      const [{ createRail }, cell, path] = await Promise.all([import('./scene.js'), loadPack(fig.dataset.cell, signal), loadPack(fig.dataset.path, signal)]); if (dead) return; const phone = matchMedia('(max-width: 40rem)').matches;
      S = await createRail(canvas, { dpr: phone ? 1.75 : 2, shadow: 2048, sharp: !phone }, cell, path); if (dead) return S.dispose(); fig.classList.add('is-live'); size(); v = end(); S.set(v, park); S.upright(turn); S.setView('piece', 0.001); await S.warm(); if (dead) return S.dispose(); jump = true; tick(1e-3); fig.classList.add('is-ready'); mark(); wake();
      fig.rail = { S, go, get v() { return v; }, get run() { return run; }, get turn() { return turn; }, get park() { return park; }, get tour() { return tour; }, quiet() { tour = false; }, pause() { tour = run = false; mark(); }, // for the tests: pictures at an exact state
        at(o) { frozen = true; cancelAnimationFrame(raf); raf = 0; run = false; tour = Boolean(o.tour); cut = null; yaw = 0; fig.classList.remove('is-cut'); if (o.view) S.setView(o.view, 0.001); if (o.layer) v = spot([o.layer - 1, o.u ?? 0]); if (o.v != null) v = o.v; park = o.park ?? (view() === 'piece' ? 1 : 0); turn = o.turn ?? (view() === 'piece' ? 1 : 0); if (view() === 'piece') v = end(); wait = 0; jump = true; tick(1e-3); jump = true; tick(0.02); },
        get lag() { return lag; }, advance(seconds, hz = 30) { frozen = true; cancelAnimationFrame(raf); raf = 0; run = true; for (let t = 0; t < seconds; t += 1 / hz) tick(1 / hz); }, thaw() { frozen = false; run = true; wake(); } };
    } catch (e) { if (!dead) { console.warn('rail:', e); fig.querySelector('.clip').append(fig.querySelector('template').content.cloneNode(true)); fig.classList.remove('is-live'); fig.classList.add('is-still'); } }
  }

  on(play, 'click', () => { if (!S) return; still = false; run = !run; hold = !run; if (run) { tour = true; plan = null; if (view() !== 'piece') wait = 0; if (view() !== 'piece' && turn <= 0 && v >= end()) { v = 0; park = 0; } } else tour = false; mark(); wake(); });
  pills.forEach((b) => on(b, 'click', () => { tour = hold = false; if (!S) return; if (!still) run = true; go(b.dataset.view); wake(); }));
  on(slide, 'input', () => { if (!S) return; uncut(); tour = run = hold = false; if (view() === 'piece') { turn = +slide.value / 100; park = 1; } else { const n = +slide.value - 1; park = turn = 0; v = n === S.C.L - 1 ? end() : S.C.ends[n] - 0.01; if (still) jump = true; } wake(); });
  let held = null; on(canvas, 'pointerdown', (e) => { if (!S || e.button) return; canvas.setPointerCapture(e.pointerId); held = [e.clientX, e.clientY]; hold = false; S.stage.user.held = true; });
  on(canvas, 'pointermove', (e) => { if (!held) return; const dx = e.clientX - held[0], dy = e.clientY - held[1], u = S.stage.user, { el } = S.views[view()]; held = [e.clientX, e.clientY]; if (Math.abs(dx) + Math.abs(dy) > 1) tour = false; u.az -= dx * 0.006; u.el = clamp(u.el + dy * 0.004, 0.06 - el, 1.45 - el); u.vaz = -dx * 0.12; u.vel = dy * 0.07; wake(); });
  const up = () => { held = null; if (S) S.stage.user.held = false; }; on(canvas, 'pointerup', up); on(canvas, 'pointercancel', up);
  const near = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { near.disconnect(); load(); } }, { rootMargin: '600px 0px' }); near.observe(fig);
  const eye = new IntersectionObserver((l) => { vis = l[l.length - 1].isIntersecting; last = 0; wake(); }, { rootMargin: '40px 0px' }); eye.observe(box);
  const ro = new ResizeObserver(() => { size(); wake(); }); ro.observe(box);
  return () => { dead = true; ac.abort(); near.disconnect(); eye.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); S?.dispose(); };
}
