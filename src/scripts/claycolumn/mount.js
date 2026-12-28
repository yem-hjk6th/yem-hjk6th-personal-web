// Views, layer slider, plan from above and readouts of the clay column figure.
import { clamp, lerp, loadPack, smooth } from '../printcell/pack.js';
import { stand } from '../firstpicture.js';

const FEED = 50, LAPSE = 15, FIRST = 138, CLOSE = 136; // mm/s in the program; speed of the time-lapse; layers (0-based) where the two views start
// The tour, about 18 s: whole column, one loop at the nozzle, growth between the loops, the same place beside the photograph. It starts at this place of the path, so that the camera arrives at the nozzle when the largest free loop of these layers begins (layer 147): 80 mm long, it sinks 10 mm within the next 90 mm. All others: seconds.
// In the case: the whole piece with its two labels (far), the way in to the photographed bay (way), the growth from second `from` on (grow), a rest, and the way back to the place of the photograph's camera (back).
const TOUR = { layer: 141, mm: 362, whole: 3.57, flight: 1.5, nozzle: 4.4, far: 1.2, way: 1.5, from: 1.8, grow: 2.6, rest: 0.2, back: 1.2, photo: 4.4 };
const cased = (k) => k === 'piece' || k === 'photo', FULL = TOUR.from + TOUR.grow;
// The figure sleeps while another one of the page is alive (scripts/onelive.ts). kept: what the visitor had chosen, for the time it wakes up again;
// plain: its parts where the 3D view cannot run: there the clip stands for good, with its buttons.
const kept = new WeakMap(), plain = new WeakMap(), clip = (fig) => { fig.replaceChildren(...plain.get(fig)); fig.classList.add('is-still'); };
export function mountColumn(fig) {
  if (plain.has(fig)) { clip(fig); return () => clip(fig); }
  const $ = (s) => fig.querySelector(s), all = (s) => [...fig.querySelectorAll(s)], rm = matchMedia('(prefers-reduced-motion: reduce)'), ac = new AbortController(), { signal } = ac, on = (el, ev, f, o) => el.addEventListener(ev, f, { signal, ...o });
  const W = JSON.parse(fig.dataset.words), box = $('.stage'), canvas = $('.stage > canvas'), planBox = $('.plan'), planC = $('.plan canvas'), play = $('[data-act="play"]'), slide = $('input[type=range]'), note = $('[data-out="note"]'), split = ['.hole', '.pic', '.pic img'].map($), tags = all('[data-tag]').map((el) => ({ el, line: $(`[data-line="${el.dataset.tag}"]`) })), pills = all('[data-view]'), out = Object.fromEntries(['layer', 'height', 'path', 'speed'].map((k) => [k, $(`[data-out="${k}"]`)]));
  const first = stand(450); if (rm.matches) note.textContent = W.note_whole;
  let S = null, P = null, run = !rm.matches, tour = !rm.matches, still = rm.matches, raf = 0, last = 0, vis = false, dead = false, slow = 0, frozen = false, wait = 0, wide = true, v = 0, park = 0, show = 0, grow = 0, jump = 1, seen = '', settled = 0, cut = null, keep = null, later = 0, T = 0, slid = rm.matches, tagged = -1; // T: seconds in the case; slid: there the camera follows the growth slider, not the time
  const off = { x: 0, y: 0, x0: 0, y0: 0, t: 1, s: 1 }; // where the middle of the picture stands, in pixels from the middle of the stage
  const view = () => S?.S.view ?? 'whole', begin = () => S.C.begins[TOUR.layer] + TOUR.mm, rate = () => (view() === 'nozzle' ? 1 : LAPSE), end = () => S.C.length - 1;

  function mark() { // readouts, slider and note; while the tour plays the note is a short one
    const k = view(), n = S.S.layer, say = `${tour ? 'tour' : 'note'}_${k}`, on = `${say}|${n}|${Math.round(grow * 100)}|${run}|${Math.round(v / 100)}`; if (on === seen) return; const was = seen.split('|')[0]; seen = on;
    if (was !== say) { if (fig.dataset.at !== k) { fig.dataset.from = fig.dataset.at; fig.dataset.at = k; } pills.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === k))); note.textContent = W[say]; slide.min = cased(k) ? 0 : 1; slide.max = cased(k) ? 100 : S.C.L; slide.setAttribute('aria-label', cased(k) ? W.slider_growth : W.slider_layer); }
    const val = cased(k) ? grow * 100 : n + 1; if (document.activeElement !== slide || run) slide.value = Math.round(val); fig.style.setProperty('--at', `${(((cased(k) ? grow * 100 : n) / (cased(k) ? 100 : S.C.L - 1)) * 100).toFixed(2)}%`);
    slide.setAttribute('aria-valuetext', cased(k) ? `${Math.round(grow * 100)} %` : `${W.layer} ${n + 1} ${W.of} ${S.C.L}`);
    out.layer.textContent = `${n + 1} ${W.of} ${S.C.L}`; out.height.textContent = `${(n + 1) * S.C.height} mm`; out.path.textContent = `${((v + S.C.lift[n]) / 1000).toFixed(1)} m`; out.speed.textContent = `${rate()}×`;
    play.textContent = run ? W.pause : W.play;
  }
  const fade = (apply) => { cut = { t: 0, apply }; fig.classList.add('is-cut'); }, uncut = () => { if (cut) { cut = null; fig.classList.remove('is-cut'); } }; // uncut: a newer choice takes the place of one that is still behind the fade
  // change of view: the camera travels when the print goes on from where it is, else the picture fades out and in
  function go(k, seconds = 1.8, start = false) { // start: the tour begins again
    if (!S) return; wait = 0; const from = view(), full = v >= end() - 5; if (k === from && !cut) return;
    if (k === 'photo' && from === 'piece' && !still && !cut) { S.setView(k, TOUR.back); move(TOUR.back); mark(); return; } // from the bay straight back to where the photograph was taken
    uncut(); let to = v, g = 0; if (cased(k)) { if (!cased(from)) keep = full ? null : v; to = end(); g = still || k === 'photo' ? 1 : 0; } else if (start) to = begin(); else if (cased(from) || full) to = keep ?? S.C.begins[k === 'nozzle' ? CLOSE : FIRST] + 40;
    const apply = () => { v = to; grow = g; T = 0; slid = still; show = park = cased(k) ? 1 : 0; S.set(v); };
    if (still || (to === v && !cased(from))) { apply(); S.setView(k, still ? 0.001 : seconds); move(seconds); if (still) jump = 1; mark(); return; }
    fade(() => { apply(); S.setView(k, 0.001); jump = 1; mark(); });
  }
  function step(dt) {
    if (cut) { cut.t += dt; if (cut.apply && cut.t > 0.32) { cut.apply(); cut.apply = null; fig.classList.remove('is-cut'); } else if (cut.t > 0.45) cut = null; return; }
    const k = view(), piece = cased(k), soft = (x, to, s) => x + clamp(to - x, -dt / s, dt / s); park = soft(park, piece || v >= end() ? 1 : 0, piece ? 1.1 : 0.7); show = piece ? (park > 0.45 ? soft(show, 1, 2.6) : show) : soft(show, 0, 0.5);
    if (run) {
      if (k === 'photo') { grow = Math.min(1, grow + dt); if ((wait += dt) > TOUR.photo) { if (tour) go('whole', 0, true); else run = false; } }
      else if (piece) { if (show > 0.96) { T += dt; grow = clamp((T - TOUR.from) / TOUR.grow); if (T > FULL + TOUR.rest) { if (tour) go('photo'); else if (T > FULL + 4) run = false; } } }
      else if (v < end()) { if (park < 0.5) v = Math.min(end(), v + dt * FEED * rate()); if (tour && (wait += dt) > TOUR[k]) go(...(k === 'whole' ? ['nozzle', TOUR.flight] : ['piece'])); }
      else if (tour) { if ((wait += dt) > 0.4) go('piece'); } else run = false;
    }
    S.set(v);
  }
  // from the whole piece in its case to the bay of the photograph; a visitor's round ends with the whole piece again
  const nearness = () => (slid ? smooth((grow - 0.04) / 0.38) * (1 - smooth((grow - 0.76) / 0.24)) : smooth((T - TOUR.far) / TOUR.way) * (tour ? 1 : 1 - smooth((T - FULL - 0.8) / 1.6)));
  const move = (seconds) => Object.assign(off, { x0: off.x, y0: off.y, t: 0, s: seconds });
  function shift(dt) { // the picture stands left of the side panel; the close views use the whole width; beside the photograph the axis of the column stands where it stands in the photograph
    const k = view(), [w, h] = S.stage.size, p = S.views.photo; if (jump) off.t = 1; off.t = Math.min(1, off.t + dt / off.s); const u = smooth(off.t), x = k === 'photo' ? p.x : w * (k === 'nozzle' ? 0.03 : k === 'piece' ? lerp(0.07, 0, S.near) : wide ? 0.16 : 0) * (wide || k === 'piece' ? 1 : 0), y = k === 'photo' ? p.y : 0;
    off.x = lerp(off.x0, x, u); off.y = lerp(off.y0, y, u); S.stage.camera.setViewOffset(w, h, off.x, off.y, w, h);
  }
  function name() { // the two parts of the piece, named while the whole piece is seen
    const close = view() === 'piece' && S.near > 0.3; if (close !== fig.classList.contains('is-close')) fig.classList.toggle('is-close', close);
    const on = view() === 'piece' && S.near < 0.12 && show > 0.9 && !cut ? 1 : 0; if (on !== tagged) { tagged = on; fig.classList.toggle('is-named', !!on); } if (!on) return;
    const [w, h] = S.stage.size, x = S.edge(190, 500, w, h)[0] + (wide ? 26 : 8); for (const { el, line } of tags) { const [px, py] = S.edge(...(el.dataset.tag === 'core' ? [66, 770] : [88, 330]), w, h); el.style.transform = `translate(${x.toFixed(1)}px, ${py.toFixed(1)}px) translateY(-50%)`; line.setAttribute('d', `M${px.toFixed(1)} ${py.toFixed(1)}H${(x - 6).toFixed(1)}`); }
  }
  function tick(dt) {
    step(dt); shift(dt); S.frame(dt, { park, show, grow, to: view() === 'photo' ? S.near : nearness(), drift: still ? 0 : 1, follow: jump ? 99 : 1 }); jump = 0; name(); if (view() === 'whole' || (view() === 'nozzle' && !wide)) P.draw(S.S.layer, S.S.node, [S.S.tip.x, S.S.tip.y], turnOf()); mark();
  }
  const turnOf = () => S.turn + Math.PI / 2; // the plan is turned so that its lower side faces the viewer
  function frame(now) {
    raf = 0; if (!vis || dead || !S) { last = 0; return; } const dt = first(last ? Math.min(0.05, (now - last) / 1000) : 0.016); if (last && now - last > 30) slow++; else slow = Math.max(0, slow - 0.5); last = now;
    tick(dt); if (slow > 40) { slow = 0; S.stage.calmer(); S.S.sharp = false; } const u = S.stage.user, k = cased(view()); settled = run || cut || S.stage.blending || u.held || Math.abs(u.vaz) + Math.abs(u.vel) > 0.002 || (k ? show < 1 || park < 1 : show > 0 || (park > 0 && v < end())) ? 0 : settled + dt; if (settled < 1.2) kick(); else last = 0;
  }
  const kick = () => { if (!raf && vis && !dead && !frozen) raf = requestAnimationFrame(frame); }, wake = () => { settled = 0; kick(); };
  function size() {
    const b = box.getBoundingClientRect(), q = planC.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); if (!S) return; S.stage.resize(b.width, b.height); wide = getComputedStyle(planBox).position === 'absolute'; off.t = 1; S.views.whole.fit = wide ? 1.05 : 0.72; S.views.piece.far = wide ? 1.02 : 0.66; P.size(q.width, q.height, d);
    const [m, p, i] = split.map((e) => e.getBoundingClientRect()), { SHOT } = S, n = i.width / SHOT.width; if (!n) return; // the size and place of the photograph on the page give the lens and the middle of the drawn picture
    fig.style.setProperty('--cut-top', `${((p.top - i.top) / i.height) * 100}%`); fig.style.setProperty('--cut-high', `${(p.height / i.height) * 100}%`);
    Object.assign(S.views.photo, { fov: (2 * Math.atan(b.height / 2 / (SHOT.px * SHOT.dist * n)) * 180) / Math.PI, x: b.width / 2 - (m.left - b.left + i.left - p.left + SHOT.x * n), y: b.height / 2 - (m.top - b.top + i.top - p.top + SHOT.y * n) });
  }
  async function load() {
    try {
      const [{ createColumn }, { createPlan }, pack] = await Promise.all([import('./scene.js'), import('./plan.js'), loadPack(fig.dataset.path, signal)]); if (dead) return; const phone = matchMedia('(max-width: 40rem)').matches;
      S = await createColumn(canvas, { dpr: phone ? 1.75 : 2, shadow: 2048, light: phone }, pack); if (dead) return S.dispose(); P = createPlan(planC, S.C); v = begin(); fig.classList.add('is-live'); size(); await S.warm(); if (dead) return; const was = kept.get(fig); if (was && !asked && cased(was.k)) { await S.prepare(() => dead); if (dead) return; } if (was && !asked) { ({ v, grow, T, slid, run, keep } = was); tour = false; park = show = cased(was.k) ? 1 : 0; S.setView(was.k, 0.001); } S.set(v); jump = 1; tick(1e-3); fig.classList.add('is-ready'); mark(); wake(); later = setTimeout(() => { if (!dead) S.prepare(() => dead); }, 1200);
      fig.column = { S, go, get v() { return v; }, get grow() { return grow; }, get run() { return run; }, quiet() { tour = false; }, tour() { tour = run = true; wait = 0; mark(); }, pause() { tour = run = false; mark(); },
        at(o) { frozen = true; cancelAnimationFrame(raf); raf = 0; tour = run = false; if (o.view) S.setView(o.view, 0.001); if (o.layer) v = S.C.begins[o.layer - 1] + (o.mm ?? 0); if (o.v) v = o.v; const p = cased(o.view ?? view()); if (p) v = end(); park = p ? 1 : 0; show = p ? (o.show ?? 1) : 0; grow = o.grow ?? (view() === 'photo' ? 1 : 0); T = o.T ?? 0; slid = o.T == null; jump = 1; tick(1e-3); jump = 1; tick(0.02); },
        step(dt) { frozen = true; cancelAnimationFrame(raf); raf = 0; run = true; tick(dt); },
        advance(seconds) { frozen = true; cancelAnimationFrame(raf); raf = 0; for (let t = 0; t < seconds; t += 1 / 30) tick(1 / 30); } }; // pictures at an exact state
    } catch (e) { if (!dead) { console.warn('column:', e); fig.classList.remove('is-live'); plain.set(fig, [...fig.childNodes]); fig.classList.add('is-still'); } }
  }

  let asked = false; // the visitor has pressed something while the scene warmed up: that counts more than the view that was kept
  on(play, 'click', () => { if (!S) return; asked = true; still = false; run = !run; if (run) { tour = true; wait = 0; if (view() === 'piece') { if (grow >= 1) fade(() => { grow = T = 0; slid = false; jump = 1; mark(); }); else if (slid) { T = grow ? TOUR.from + grow * TOUR.grow : 0; slid = false; } } else if (view() !== 'photo' && v >= end()) { v = S.C.begins[0]; } } else tour = false; mark(); wake(); });
  pills.forEach((b) => on(b, 'click', () => { tour = false; if (!S) return; asked = true; if (!still) run = true; go(b.dataset.view); wake(); }));
  on(slide, 'input', () => { if (!S) return; asked = true; uncut(); tour = run = false; if (cased(view())) { slid = true; grow = +slide.value / 100; show = Math.max(show, 0.97); park = 1; } else { const n = +slide.value - 1; v = n === S.C.L - 1 ? end() : S.C.ends[n] - 0.01; park = v >= end() ? park : 0; if (still) jump = 1; } wake(); });
  let held = null; on(canvas, 'pointerdown', (e) => { if (!S || e.button) return; canvas.setPointerCapture(e.pointerId); held = [e.clientX, e.clientY]; S.stage.user.held = true; });
  on(canvas, 'pointermove', (e) => { if (!held) return; const dx = e.clientX - held[0], dy = e.clientY - held[1], u = S.stage.user, { el, low = 0.06 } = S.views[view()]; held = [e.clientX, e.clientY]; if (Math.abs(dx) + Math.abs(dy) > 1) tour = false; u.az -= dx * 0.007; u.el = clamp(u.el + dy * 0.004, low - el, 1.45 - el); u.vaz = -dx * 0.12; u.vel = dy * 0.07; wake(); });
  const up = () => { held = null; if (S) S.stage.user.held = false; }; on(canvas, 'pointerup', up); on(canvas, 'pointercancel', up);
  const near = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { near.disconnect(); load(); } }, { rootMargin: '600px 0px' }); near.observe(fig);
  const eye = new IntersectionObserver((l) => { vis = l[l.length - 1].isIntersecting; last = 0; wake(); }, { rootMargin: '40px 0px' }); eye.observe(box);
  const ro = new ResizeObserver(() => { size(); wake(); }); ro.observe(box); ro.observe(planC); ro.observe(split[0]);
  return Object.assign(() => {
    if (!tour && v) kept.set(fig, { k: view(), v, grow, T, slid, run, keep }); else kept.delete(fig);
    dead = true; clearTimeout(later); ac.abort(); near.disconnect(); eye.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); S?.dispose(); if (plain.has(fig)) clip(fig);
  }, { still() { if (!S || !fig.classList.contains('is-ready')) return null; tick(1e-3); return canvas; } });
}
