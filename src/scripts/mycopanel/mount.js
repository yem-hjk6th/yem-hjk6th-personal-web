// Steps, slider and labels of the panel figure: three toolpaths compared, the chosen one printed, growth over four weeks.
import { clamp, loadPack, smooth } from '../printcell/pack.js';

// s, mm of strand. bars: the shares fill; pick: the two other samples go dark; leave, push: the camera goes to the chosen one, then flies to the large panel while the arm comes in.
// out: the weeks in which the camera moves back. Each step takes 4 to 5 s, the round 14
const TOUR = { bars: 0.8, pick: 2.4, leave: 3, push: 0.8, fly: 1.2, first: 160, last: 270, lift: 1.3, weeks: 3.8, out: [1.5, 3.9], rest: { space: 0, print: 0.25, growth: 0.9 } };
export function mountPanel(fig) {
  const $ = (s) => fig.querySelector(s), all = (s) => [...fig.querySelectorAll(s)], rm = matchMedia('(prefers-reduced-motion: reduce)'), ac = new AbortController(), { signal } = ac, on = (el, ev, f, o) => el.addEventListener(ev, f, { signal, ...o });
  const W = JSON.parse(fig.dataset.words), box = $('.stage'), canvas = $('.stage canvas'), play = $('[data-act="play"]'), zoom = $('[data-act="zoom"]'), note = $('[data-out="note"]'), head = $('.head'), slide = $('.dial input'), ghost = $('.ghost'), steps = all('[data-step]'), tags = all('[data-tag]'), dt_ = $('[data-out="name"]'), dd = $('[data-out="value"]'), scales = all('[data-scale]');
  let P = null, tour = !rm.matches, run = !rm.matches, raf = 0, last = 0, vis = false, dead = false, awake = false, slow = 0, clock = 0, frozen = false, manual = null, shown = '', seen = '', farNow = 0, way = [0, 1, 0], bars = 0;
  const still = () => !run;

  // ---- the print lasts too long to be shown in full: first strand on the mesh, end of layer 4; a short dissolve joins the pieces
  let plan = []; const pieces = (s) => { const n = P.S.len, end = [n - TOUR.last, n]; return s === undefined ? [[0, TOUR.first], end] : s < n - TOUR.last - 180 ? [[s, s + 180], end] : [[s, n]]; };
  function melt(duration) { P.stage.render(); ghost.width = canvas.width; ghost.height = canvas.height; ghost.getContext('2d').drawImage(canvas, 0, 0); ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration, easing: 'ease-in-out' }); } // the last picture fades out over the new one
  function skip() { melt(400); plan.shift(); P.S.s = plan[0][0]; P.cut(); farNow = manual ?? auto(); }

  // ---- one step of the story at a given time after its start; the camera distance follows the story unless the visitor chose it. way: the camera moves back once, from this millimeter or week to that one; at its start it stands so far out already
  const auto = () => { const S = P.S, x = S.step === 'print' ? S.s : S.week, [a, b, f] = way; return S.step === 'space' || x < a ? 0 : f + (1 - f) * smooth((x - a) / (b - a)); };
  const done = () => { const S = P.S; return S.step === 'print' ? S.s >= S.len && S.park >= 1 : S.step === 'space' ? bars >= 1 : S.week >= 4; };
  const over = () => { const S = P.S; return S.step === 'print' ? S.s >= S.len : S.step === 'space' ? S.push >= 1 : done(); }; // the tour may go on
  function move(dt) {
    const S = P.S; clock += dt;
    if (S.step === 'print') {
      if (S.s >= S.len) S.park = Math.min(1, S.park + dt / TOUR.lift); // the strand is laid: the arm leaves
      else if (S.fly < 1) { S.fly = Math.min(1, S.fly + dt / TOUR.fly); S.park = 1 - S.fly; const u = P.stage.user, k = Math.exp(-dt * 5); u.az *= k; u.el *= k; } // the camera flies to the large panel while the arm comes in
      else { S.s = Math.min(plan[0][1], S.s + S.SPEED * dt); if (plan.length > 1 && S.s >= plan[0][1]) skip(); }
    } else if (S.step === 'space') { bars = smooth(clock / TOUR.bars); if (tour) { S.pick = smooth((clock - TOUR.pick) / 0.5); S.push = smooth((clock - TOUR.leave) / TOUR.push); } else { S.pick = Math.max(0, S.pick - dt / 0.5); S.push = Math.max(0, S.push - dt / 0.6); } } // a visitor who takes hold of the picture sees all three again
    else if (P.ready) S.week = Math.min(4, S.week + (4 / TOUR.weeks) * dt);
  }
  function go(step, settle = false) {
    const S = P.S, was = S.step, fly = !settle && was === 'space' && step === 'print'; if (!settle && was !== step && !fly) melt(450); S.step = step; clock = 0; manual = null; S.fly = fly ? 0 : 1; if (!fly) { P.cut(); P.stage.user.az = P.stage.user.el = 0; } // from the samples to the panel behind them the camera flies, all other steps dissolve
    S.week = 0; S.park = step !== 'print' || fly ? 1 : 0;
    if (step === 'space') { S.s = 0; S.pick = S.push = 0; bars = settle ? 1 : 0; } else if (step === 'print') { plan = pieces(); S.s = 0; way = [S.len - TOUR.last, S.len, 0.35]; } else { S.s = S.len; way = [...TOUR.out, 0]; S.sink = settle ? null : 0; }
    if (settle) { if (step === 'growth') { S.week = 3; way = [3, 3.9, 0.16865]; } if (step === 'print') { S.s = S.len - 630; plan = pieces(S.s); way = [S.s, S.len, 0.1713]; } }
    farNow = auto();
  }

  // ---- words, numbers, slider
  function words() {
    const S = P.S, st = S.step, wk = Math.min(4, Math.floor(S.week + 0.02)), live = run && (tour || !done()), k = `${st}|${wk}|${live}`; if (k !== seen) { seen = k; steps.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.step === st))); note.textContent = live ? W.steps[st].start ?? W.steps[st].text : st === 'growth' ? W.weeks[wk] : W.steps[st].text; /* a short sentence while the figure plays; the full text, and the note on each week, once it stops */ fig.dataset.at = st; scales.forEach((e) => { e.hidden = e.dataset.scale !== (st === 'growth' ? st : 'print'); }); slide.disabled = st === 'space'; slide.setAttribute('aria-label', st === 'growth' ? W.week : W.layer); }
    const v = st === 'growth' ? S.week / 4 : st === 'print' ? S.s / S.len : 0; if (document.activeElement !== slide || tour || !pressed) slide.value = Math.round(v * 1000); fig.style.setProperty('--at', v.toFixed(4));
    const text = st === 'growth' ? `${W.drawn}|${W.week} ${wk}` : st === 'print' ? `${W.layer}|${S.layer + 1} ${W.of} 4` : '|'; if (text !== shown) { shown = text; const [a, b] = text.split('|'); dt_.textContent = a; dd.textContent = b; slide.setAttribute('aria-valuetext', `${a}${st === 'growth' ? ',' : ''} ${b}`); } // whole weeks: the growth is drawn, not measured
    if (zoom) zoom.textContent = farNow > 0.5 ? W.close : W.whole;
  }
  // The share of each sample as a bar and a number: below it, the bar as wide as the print area; in an upright picture to its right, all bars from one line.
  const put = (el, a, x, y, shift) => { el.style.opacity = a.toFixed(2); if (a) el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(${shift})`; };
  function labels() {
    const S = P.S, on_ = S.step === 'space' ? 1 - smooth(S.push / 0.6) : 0, go_ = S.step === 'space' ? 1 : S.fly < 1 ? 1 - smooth(S.fly / 0.3) : 0, up = P.stacked, h = P.side / 2; fig.classList.toggle('is-stacked', up); fig.classList.toggle('is-flying', S.step === 'print' && S.fly < 0.8); // go_: the number of the chosen sample stays until the camera leaves it
    P.samples.forEach((t, i) => {
      const el = tags[i], q = t.group.position, at = (x, y) => P.project({ x: q.x + x, y: q.y + y, z: q.z }), a = i === P.CHOSEN ? go_ : on_ * (1 - 0.65 * S.pick); if (!a) return put(el, 0);
      const [x, y] = up ? [at(0, h)[0] + 14, at(0, 0)[1]] : at(h + 5, 0), long = up ? P.stage.size[0] - 14 - x : at(0, P.area / 2)[0] - at(0, -P.area / 2)[0]; put(el, a, x, y, up ? '0,-50%' : '-50%,0'); el.style.setProperty('--long', `${long.toFixed(1)}px`); el.style.setProperty('--share', (el.dataset.tag * bars).toFixed(2));
    });
    const m = P.samples[up ? 0 : 1].group.position, [x, y] = P.project({ x: m.x - h, y: up ? m.y - h : m.y, z: m.z }); put(head, on_, x, y - 12, up ? '0,-100%' : '-50%,-100%');
  }
  const label = () => { play.textContent = run && (tour || !done()) ? W.pause : W.play; };

  function tick(dt) {
    const S = P.S, wait = run && hold > 0; if (wait) hold -= dt; if (run && !wait) { move(dt); if (tour && over()) { rest += dt; if (rest > TOUR.rest[S.step]) { rest = 0; const o = P.STEPS; go(o[(o.indexOf(S.step) + 1) % o.length]); } } else rest = 0; }
    const goal = manual ?? auto(); farNow += (goal - farNow) * (still() ? 1 : 1 - Math.exp(-dt * (manual === null ? 9 : 2.4))); P.far = farNow; P.frame(dt, { drift: run ? 1 : 0 }); words(); labels(); label();
  }
  let rest = 0, pressed = false, hold = 0.35; // nothing moves while the still picture fades out
  function frame(now) {
    raf = 0; if (!vis || dead || !awake) { last = 0; return; } const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; if (last && now - last > 30) slow += 1; else slow = Math.max(0, slow - 0.5); last = now;
    tick(dt); if (slow > 40) { slow = 0; P.stage.calmer(); } if (run || P.busy || !P.ready || Math.abs((manual ?? auto()) - farNow) > 1e-3 || Math.abs(P.stage.user.vaz) + Math.abs(P.stage.user.vel) > 0.002) kick();
  }
  const kick = () => { if (!raf && vis && !dead && !frozen && awake) raf = requestAnimationFrame(frame); };
  function size() { const b = box.getBoundingClientRect(); if (!P || !b.width) return; P.resize(b.width, b.height, getComputedStyle($('.steps')).position === 'absolute'); }
  async function load() {
    try {
      const [{ createPanel }, model] = await Promise.all([import('./scene.js'), loadPack(fig.dataset.model, signal)]); if (dead) return; const phone = matchMedia('(max-width: 40rem)').matches;
      P = await createPanel({ canvas, model, quality: { dpr: phone ? 1.75 : 1.85, least: 1.4, shadow: phone ? 1024 : 2048 }, threads: phone ? 20000 : 34000 }); if (dead) return P.dispose(); fig.classList.add('is-live'); size(); await P.warm(); if (dead) return P.dispose(); awake = true; go('space', rm.matches); fig.classList.add('is-ready'); label(); words(); kick();
      fig.panel = { scene: P, go, pause() { tour = run = false; label(); }, set(o) { Object.assign(P.S, o); }, view(v) { manual = v; farNow = v ?? auto(); }, get step() { return P.S.step; }, ready() { P.grow(1e9); }, advance(seconds, fps = 30) { frozen = true; cancelAnimationFrame(raf); raf = 0; for (let t = 0; t < seconds - 1e-6; t += 1 / fps) tick(1 / fps); }, draw() { frozen = true; cancelAnimationFrame(raf); raf = 0; const r = run; run = false; P.far = farNow = manual ?? auto(); P.stage.look(P.view, 9); P.frame(9, { drift: 0 }); words(); labels(); run = r; } };
    } catch (e) { if (!dead) { console.warn('panel:', e); fig.classList.remove('is-live'); fig.classList.add('is-still'); } }
  }

  on(play, 'click', () => { if (!P) return; if (run && (tour || !done())) run = tour = false; else { run = tour = true; if (done()) { const o = P.STEPS; go(o[(o.indexOf(P.S.step) + 1) % o.length]); } } label(); kick(); });
  if (zoom) on(zoom, 'click', () => { if (!P) return; tour = false; if (P.S.fly < 1) { P.S.fly = 1; P.S.park = 0; P.stage.leave(1); } manual = farNow > 0.5 ? 0 : 1; if (still()) farNow = manual; label(); kick(); });
  steps.forEach((b) => on(b, 'click', () => { if (!P) return; tour = false; go(b.dataset.step, rm.matches && !run); if (!rm.matches) run = true; label(); kick(); }));
  on(slide, 'pointerdown', () => { pressed = true; }); for (const e of ['pointerup', 'pointercancel', 'blur']) on(slide, e, () => { pressed = false; });
  on(slide, 'input', () => { if (!P) return; const v = +slide.value / 1000, S = P.S; tour = run = false; if (S.step === 'growth') { if (manual === null) manual = farNow > 0.5 ? 1 : 0; S.week = v * 4; S.sink = null; } else if (S.step === 'print') { S.s = Math.max(1, v * S.len); plan = pieces(S.s); S.park = 0; S.fly = 1; if (manual === null) manual = 0.55; } label(); kick(); });
  let held = null; on(canvas, 'pointerdown', (e) => { if (!P || e.button) return; canvas.setPointerCapture(e.pointerId); held = [e.clientX, e.clientY]; P.stage.user.held = true; });
  on(canvas, 'pointermove', (e) => { if (!held) return; const dx = e.clientX - held[0], dy = e.clientY - held[1], u = P.stage.user, el = P.view.el; held = [e.clientX, e.clientY]; if (Math.abs(dx) + Math.abs(dy) > 1 && tour) { tour = false; label(); } u.az = clamp(u.az - dx * 0.006, -1.5, 1.5); u.el = clamp(u.el + dy * 0.004, 0.14 - el, 1.45 - el); u.vaz = -dx * 0.1; u.vel = dy * 0.06; kick(); });
  const up = () => { held = null; if (P) P.stage.user.held = false; }; on(canvas, 'pointerup', up); on(canvas, 'pointercancel', up);
  // a busy browser reports several changes in one message: the last one counts
  const near = new IntersectionObserver((e) => { if (e.at(-1).isIntersecting) { near.disconnect(); load(); } }, { rootMargin: '600px 0px' }); near.observe(fig);
  const eye = new IntersectionObserver((e) => { vis = e.at(-1).isIntersecting; last = 0; kick(); }, { rootMargin: '40px 0px' }); eye.observe(box);
  const ro = new ResizeObserver(() => { size(); kick(); }); ro.observe(box);
  return () => { dead = true; ac.abort(); near.disconnect(); eye.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); P?.dispose(); };
}
