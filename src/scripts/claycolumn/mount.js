// Views, layer slider, plan from above and readouts of the clay column figure.
import { clamp, loadPack } from '../printcell/pack.js';
import { stand } from '../firstpicture.js';

const FEED = 50, LAPSE = 15, FIRST = 138, CLOSE = 136; // mm/s in the program; speed of the time-lapse; layers (0-based) where the two views start
// The tour: whole column, one loop at the nozzle, growth in the case; 13 s in all. It starts at this place of the path, so that the camera arrives at the nozzle when the largest free loop of these layers begins (layer 147): 80 mm long, it sinks 10 mm within the next 90 mm. whole, nozzle, grow, rest: seconds
const TOUR = { layer: 141, mm: 362, whole: 3.57, flight: 1.5, nozzle: 4.4, grow: 3.4, rest: 0.9 };
export function mountColumn(fig) {
  const $ = (s) => fig.querySelector(s), all = (s) => [...fig.querySelectorAll(s)], rm = matchMedia('(prefers-reduced-motion: reduce)'), ac = new AbortController(), { signal } = ac, on = (el, ev, f, o) => el.addEventListener(ev, f, { signal, ...o });
  const W = JSON.parse(fig.dataset.words), box = $('.stage'), canvas = $('.stage > canvas'), planBox = $('.plan'), planC = $('.plan canvas'), play = $('[data-act="play"]'), slide = $('input[type=range]'), note = $('[data-out="note"]'), pills = all('[data-view]'), out = Object.fromEntries(['layer', 'height', 'path', 'speed'].map((k) => [k, $(`[data-out="${k}"]`)]));
  const first = stand(450); if (rm.matches) note.textContent = W.note_whole;
  let S = null, P = null, run = !rm.matches, tour = !rm.matches, still = rm.matches, raf = 0, last = 0, vis = false, dead = false, slow = 0, frozen = false, wait = 0, wide = true, aside = -1, v = 0, park = 0, show = 0, grow = 0, jump = 1, seen = '', settled = 0, cut = null, keep = null, later = 0, lead = 0; // lead: in the case the camera starts near and moves out once while the growth runs; with the slider it follows the slider
  const view = () => S?.S.view ?? 'whole', begin = () => S.C.begins[TOUR.layer] + TOUR.mm, rate = () => (view() === 'nozzle' ? 1 : LAPSE), end = () => S.C.length - 1;

  function mark() { // readouts, slider and note; while the tour plays the note is a short one
    const k = view(), n = S.S.layer, say = `${tour ? 'tour' : 'note'}_${k}`, on = `${say}|${n}|${Math.round(grow * 100)}|${run}|${Math.round(v / 100)}`; if (on === seen) return; const was = seen.split('|')[0]; seen = on;
    if (was !== say) { if (fig.dataset.at !== k) { fig.dataset.from = fig.dataset.at; fig.dataset.at = k; } pills.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === k))); note.textContent = W[say]; slide.min = k === 'piece' ? 0 : 1; slide.max = k === 'piece' ? 100 : S.C.L; slide.setAttribute('aria-label', k === 'piece' ? W.slider_growth : W.slider_layer); }
    const val = k === 'piece' ? grow * 100 : n + 1; if (document.activeElement !== slide || run) slide.value = Math.round(val); fig.style.setProperty('--at', `${(((k === 'piece' ? grow * 100 : n) / (k === 'piece' ? 100 : S.C.L - 1)) * 100).toFixed(2)}%`);
    slide.setAttribute('aria-valuetext', k === 'piece' ? `${Math.round(grow * 100)} %` : `${W.layer} ${n + 1} ${W.of} ${S.C.L}`);
    out.layer.textContent = `${n + 1} ${W.of} ${S.C.L}`; out.height.textContent = `${(n + 1) * S.C.height} mm`; out.path.textContent = `${(v / 1000).toFixed(1)} m`; out.speed.textContent = `${rate()} ×`;
    play.textContent = run ? W.pause : W.play;
  }
  const fade = (apply) => { cut = { t: 0, apply }; fig.classList.add('is-cut'); };
  // change of view: the camera travels when the print goes on from where it is, else the picture fades out and in
  function go(k, seconds = 1.8, start = false) { // start: the tour begins again
    if (!S) return; wait = 0; const from = view(), full = v >= end() - 5; if (k === from && !cut) return; let to = v, g = 0;
    if (k === 'piece') { keep = full ? null : v; to = end(); g = still ? 1 : 0; } else if (start) to = begin(); else if (from === 'piece' || full) to = keep ?? S.C.begins[k === 'nozzle' ? CLOSE : FIRST] + 40;
    const apply = () => { v = to; grow = g; if (k !== 'piece') show = park = 0; else if (still) show = park = 1; S.set(v); };
    if (still || (to === v && from !== 'piece')) { apply(); S.setView(k, still ? 0.001 : seconds); if (still) jump = 1; mark(); return; }
    fade(() => { apply(); if (k === 'piece') show = park = lead = 1; S.setView(k, 0.001); jump = 1; mark(); });
  }
  function step(dt) {
    if (cut) { cut.t += dt; if (cut.apply && cut.t > 0.32) { cut.apply(); cut.apply = null; fig.classList.remove('is-cut'); } else if (cut.t > 0.45) cut = null; return; }
    const k = view(), piece = k === 'piece', soft = (x, to, s) => x + clamp(to - x, -dt / s, dt / s); park = soft(park, piece || v >= end() ? 1 : 0, piece ? 1.1 : 0.7); show = piece ? (park > 0.45 ? soft(show, 1, 2.6) : show) : soft(show, 0, 0.5);
    if (run) {
      if (piece) { if (show > 0.96) { grow = Math.min(1, grow + dt / TOUR.grow); if (grow >= 1 && (wait += dt) > TOUR.rest) { if (tour) go('whole', 0, true); else run = false; } } }
      else if (v < end()) { if (park < 0.5) v = Math.min(end(), v + dt * FEED * rate()); if (tour && (wait += dt) > TOUR[k]) go(...(k === 'whole' ? ['nozzle', TOUR.flight] : ['piece'])); }
      else if (tour) { if ((wait += dt) > 0.4) go('piece'); } else run = false;
    }
    S.set(v);
  }
  function shift(dt) { // the picture stands left of the side panel; the close view uses the whole width
    const to = wide ? (view() === 'nozzle' ? 0.03 : 0.16) : 0, [w, h] = S.stage.size; if (aside < 0 || jump) aside = to; else aside += (to - aside) * (1 - Math.exp(-dt * 3)); S.stage.camera.setViewOffset(w, h, w * aside, 0, w, h);
  }
  function tick(dt) {
    step(dt); shift(dt); S.frame(dt, { park, show, grow, lead, drift: still ? 0 : 1, follow: jump ? 99 : 1 }); jump = 0; if (view() === 'whole' || (view() === 'nozzle' && !wide)) P.draw(S.S.layer, S.S.node, [S.S.tip.x, S.S.tip.y], turnOf()); mark();
  }
  const turnOf = () => S.turn + Math.PI / 2; // the plan is turned so that its lower side faces the viewer
  function frame(now) {
    raf = 0; if (!vis || dead || !S) { last = 0; return; } const dt = first(last ? Math.min(0.05, (now - last) / 1000) : 0.016); if (last && now - last > 30) slow++; else slow = Math.max(0, slow - 0.5); last = now;
    tick(dt); if (slow > 40) { slow = 0; S.stage.calmer(); S.S.sharp = false; } const u = S.stage.user, k = view() === 'piece'; settled = run || cut || S.stage.blending || u.held || Math.abs(u.vaz) + Math.abs(u.vel) > 0.002 || (k ? show < 1 || park < 1 : show > 0 || (park > 0 && v < end())) ? 0 : settled + dt; if (settled < 1.2) kick(); else last = 0;
  }
  const kick = () => { if (!raf && vis && !dead && !frozen) raf = requestAnimationFrame(frame); }, wake = () => { settled = 0; kick(); };
  function size() {
    const b = box.getBoundingClientRect(), q = planC.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); if (!S) return; S.stage.resize(b.width, b.height); wide = getComputedStyle(planBox).position === 'absolute'; aside = -1; S.views.whole.fit = wide ? 1.05 : 0.72; S.views.piece.fit = wide ? 1.02 : 0.66; P.size(q.width, q.height, d);
  }
  async function load() {
    try {
      const [{ createColumn }, { createPlan }, pack] = await Promise.all([import('./scene.js'), import('./plan.js'), loadPack(fig.dataset.path, signal)]); if (dead) return; const phone = matchMedia('(max-width: 40rem)').matches;
      S = createColumn(canvas, { dpr: phone ? 1.75 : 2, shadow: 2048, light: phone }, pack); P = createPlan(planC, S.C); fig.classList.add('is-live'); size(); await S.warm(); if (dead) return S.dispose(); v = begin(); S.set(v); jump = 1; tick(1e-3); fig.classList.add('is-ready'); mark(); wake(); later = setTimeout(() => { if (!dead) S.prepare(); }, 1200);
      fig.column = { S, go, get v() { return v; }, get grow() { return grow; }, get run() { return run; }, quiet() { tour = false; }, tour() { tour = run = true; wait = 0; mark(); }, pause() { tour = run = false; mark(); },
        at(o) { frozen = true; cancelAnimationFrame(raf); raf = 0; tour = run = false; if (o.view) S.setView(o.view, 0.001); if (o.layer) v = S.C.begins[o.layer - 1] + (o.mm ?? 0); if (o.v) v = o.v; const p = o.view === 'piece' || view() === 'piece'; if (p) v = end(); park = p ? 1 : 0; show = p ? (o.show ?? 1) : 0; grow = o.grow ?? 0; lead = 0; jump = 1; tick(1e-3); jump = 1; tick(0.02); },
        step(dt) { frozen = true; cancelAnimationFrame(raf); raf = 0; run = true; tick(dt); },
        advance(seconds) { frozen = true; cancelAnimationFrame(raf); raf = 0; for (let t = 0; t < seconds; t += 1 / 30) tick(1 / 30); } }; // pictures at an exact state
    } catch (e) { if (!dead) { console.warn('column:', e); fig.classList.remove('is-live'); fig.classList.add('is-still'); } }
  }

  on(play, 'click', () => { if (!S) return; still = false; run = !run; if (run) { tour = true; wait = 0; if (view() === 'piece') { if (grow >= 1) fade(() => { grow = 0; lead = jump = 1; mark(); }); else lead = 1; } else if (view() !== 'piece' && v >= end()) { v = S.C.begins[0]; } } else tour = false; mark(); wake(); });
  pills.forEach((b) => on(b, 'click', () => { tour = false; if (!S) return; if (!still) run = true; go(b.dataset.view); wake(); }));
  on(slide, 'input', () => { if (!S) return; tour = run = false; if (view() === 'piece') { lead = 0; grow = +slide.value / 100; show = Math.max(show, 0.97); park = 1; } else { const n = +slide.value - 1; v = n === S.C.L - 1 ? end() : S.C.ends[n] - 0.01; park = v >= end() ? park : 0; if (still) jump = 1; } wake(); });
  let held = null; on(canvas, 'pointerdown', (e) => { if (!S || e.button) return; canvas.setPointerCapture(e.pointerId); held = [e.clientX, e.clientY]; S.stage.user.held = true; });
  on(canvas, 'pointermove', (e) => { if (!held) return; const dx = e.clientX - held[0], dy = e.clientY - held[1], u = S.stage.user, el = S.views[view()].el; held = [e.clientX, e.clientY]; if (Math.abs(dx) + Math.abs(dy) > 1) tour = false; u.az -= dx * 0.007; u.el = clamp(u.el + dy * 0.004, 0.06 - el, 1.45 - el); u.vaz = -dx * 0.12; u.vel = dy * 0.07; wake(); });
  const up = () => { held = null; if (S) S.stage.user.held = false; }; on(canvas, 'pointerup', up); on(canvas, 'pointercancel', up);
  const near = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { near.disconnect(); load(); } }, { rootMargin: '600px 0px' }); near.observe(fig);
  const eye = new IntersectionObserver((l) => { vis = l[l.length - 1].isIntersecting; last = 0; wake(); }, { rootMargin: '40px 0px' }); eye.observe(box);
  const ro = new ResizeObserver(() => { size(); wake(); }); ro.observe(box); ro.observe(planC);
  return () => { dead = true; clearTimeout(later); ac.abort(); near.disconnect(); eye.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); S?.dispose(); };
}
