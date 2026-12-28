// Slider, plan, clock, chart and readouts of the nozzle-tilt figure. The 3D part is loaded when the figure comes near.
import { clamp, lerp, loadPack, smooth } from '../printcell/pack.js';
import { stand } from '../firstpicture.js';
import { hush } from '../hush.js';
import { dipper } from '../stairbuild/figure.js';
import { K, N, PART, STEP, clearTilt, course, createLearner, edgeDepth, makeTask, measure, mostTilt, motorTilt, plan, tabulate, turned } from './plan.js';

const D = Math.PI / 180, BLUE = '#A3C8FF', INK = '#F2F2F2', MUTED = '#C8C8C8', SPEED = 48, REST = 1.6; // mm/s on the page (a print runs at 12); s: the finished layer stands, then the picture fades to black and the layer begins again
const weightOf = (x) => (x <= 0 ? 0 : 10 ** (-3.6 + 4.1 * x)); // the slider covers four decades of the weight
const DEMO = [[0, 0], [9.2, 0], [12, 0.35], [18, 0.35], [19.9, 1], [31.5, 1], [34, 0], [39, 0]]; // until the visitor moves the slider: [seconds of the lap, slider]; each line of the layer gets the value at which the tilt shows best
const START = 20; // the lap begins in the state of the poster: slider at 100%, nozzle on the right flank
// The tour, until the visitor takes over, is one piece of the lap in two shots, again and again: near the layer the weight goes to 0% and the upright nozzle cuts in; then the whole robot, the weight comes back and the wrist leans out with the slope.
const TOUR = { robot: 24.4, end: 28.8, weight: [[START, 1], [21.2, 1], [22.1, 0], [25, 0], [26.1, 1], [30, 1]] };

export function mountTiltPlan(fig) {
  const $ = (s) => fig.querySelector(s), rm = matchMedia('(prefers-reduced-motion: reduce)'), ac = new AbortController(), { signal } = ac, on = (el, ev, f, o) => el.addEventListener(ev, f, { signal, ...o }), W = JSON.parse(fig.dataset.words);
  const box = $('.stage'), canvas = $('.stage canvas'), play = $('[data-act="play"]'), slider = $('.weight input'), share = $('[data-out="weight"]'), views = [...fig.querySelectorAll('[data-view]')], chart = $('.trace canvas'), scrub = $('.trace input'), g = chart.getContext('2d'), out = Object.fromEntries([...fig.querySelectorAll('[data-out]')].map((e) => [e.dataset.out, e]));
  const task = makeTask(), T = tabulate(task), limit = Uint8Array.from({ length: N }, (_, i) => { let k = 0; while (k < K && T.node[i * K + k] < Infinity) k++; return k; }), [clear, most] = [clearTilt, mostTilt].map((f) => Float64Array.from(task.u, (u, i) => f(Math.hypot(u, task.v[i])))), motor = Float64Array.from(limit, (k, i) => (k < K ? motorTilt(task, i, k) : 0)), tilts = new Uint8Array(N), line = new Float64Array(N) /* the plan as it is run and drawn */, END = task.length / SPEED, total = END + REST;
  const first = stand(420), dip = dipper(canvas), cut = $('.cut'), cutLine = $('.cut line'), cutDot = $('.cut circle'), cutText = $('.cut span'); let cuts = false, foot = [0, 0, 0];
  let S = null, playing = !rm.matches, demo = !rm.matches, x = 1, t = START, raf = 0, last = 0, vis = false, dead = false, slow = 0, w = 0, h = 0, dpr = 1, shown = 0, stats = null, tour = !rm.matches;
  const learnBtn = $('[data-act="learn"]'), learnOut = $('[data-out="learn"]'), ENOUGH = 8000, pupil = { L: null, on: false, due: 0, pick: new Uint8Array(N), shown: new Float64Array(N), line: new Float64Array(N) };

  const percent = (v) => Math.round(clamp(v) * 100) / 100; // the plan is made for the whole per cent that is shown, never for a value in between
  function solve(v, at) { x = percent(v); plan(T, weightOf(x), tilts); course(Float64Array.from(tilts, (k) => k * STEP), line); stats = { ...measure(T, tilts), turn: turned(task, line) }; S?.setPlan(tilts, at); if (pupil.L) teach(); write(true); }
  function teach() { pupil.L = createLearner(T, weightOf(x), (Math.random() * 1e9) | 0); pupil.on = true; pupil.due = 0; pupil.pick.fill(0); fig.classList.add('is-learning'); label(); report(); }
  function lesson(dt) { // simulated layers per second: 40 at first, then faster and faster
    if (pupil.on) { pupil.due += dt * Math.min(1500, 40 + 0.6 * pupil.L.trials); while (pupil.due >= 1) { pupil.due -= 1; pupil.L.trial(); } pupil.L.choice(pupil.pick); if (pupil.L.trials >= ENOUGH || (pupil.L.trials && excess() < 5e-4)) { pupil.on = false; label(); shown = 9; } }
    const k = 1 - Math.exp(-dt * 9); let far = 0; for (let i = 0; i < N; i++) { const d = pupil.pick[i] * STEP - pupil.shown[i]; pupil.shown[i] += d * k; far = Math.max(far, Math.abs(d)); } return pupil.on || far > 0.003;
  }
  const excess = () => { const g = weightOf(x), m = measure(T, pupil.pick); return (m.motion + g * m.off) / (stats.motion + g * stats.off) - 1; }; // cost of the learned tilts over that of the plan
  async function load() {
    try {
      const [{ createTiltScene }, pack] = await Promise.all([import('./scene.js'), loadPack(fig.dataset.model, signal)]); if (dead) return; const phone = matchMedia('(max-width: 40rem)').matches;
      S = await createTiltScene(canvas, { dpr: phone ? 1.75 : 2, shadow: phone ? 1024 : 2048 }, pack, task); if (dead) return S.dispose(); solve(x, true); size(); step(); await S.warm(); if (dead) return S.dispose(); S.frame(0); // settled at once: axis and surface normal are there in the first picture
      fig.classList.add('is-live'); size();
      label(); write(true); draw(); kick();
      fig.tiltPlan = { scene: S, task, T, tilts, get t() { return t; }, set t(v) { leave(); dip.off(); t = v; step(); kick(); }, set weight(v) { leave(); demo = false; solve(v, true); kick(); }, get weight() { return x; }, view(v) { leave(); view(v); }, pause() { playing = demo = tour = false; dip.off(); label(); }, get stats() { return stats; }, learn() { leave(); demo = false; teach(); kick(); }, pupil, solve }; // for the tests
    } catch (e) { if (!dead) { console.warn('tilt plan:', e); fig.classList.add('is-off'); } }
  }
  const label = () => { play.textContent = playing ? W.pause : W.play; learnBtn.textContent = pupil.on ? W.learn_stop : pupil.L ? W.learn_again : W.learn; views.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === S?.view))); };
  const view = (v) => { S.setView(v, 1.4); label(); kick(); }, leave = () => { if (tour) dip.stop(); tour = false; };
  const s = () => Math.min(task.length, t * SPEED), step = () => S.place(s());
  const again = () => { if (rm.matches) t = 0; else dip.go(() => { t = tour ? START : 0; if (tour) { S.setView('dome', 0.001); label(); step(); S.frame(0); } }, 'again'); }; // the plan holds one layer: no way back is drawn, the same layer begins again behind the black

  function write(now) {
    if (!now && ++shown < 7) return; shown = 0; if (!stats) return; const i = Math.min(N - 1, Math.round(s() / task.ds)), deg = (v) => `${Math.round(v)}°`;
    share.textContent = `${Math.round(x * 100)}%`; slider.value = Math.round(x * 100); out.tilt.textContent = deg((S ? S.S.tilt : 0) / D); out.slope.textContent = deg(task.slope[i] / D);
    let off = 0; for (let j = 0; j < N; j++) off += Math.abs(line[j] - task.slope[j]) / D / N; out.off.textContent = deg(off); out.turn.textContent = `${(Math.round(stats.turn / 10) * 10).toLocaleString('en-US')}°`;
    slider.setAttribute('aria-valuetext', `${share.textContent}. ${W.off}: ${out.off.textContent}. ${W.turn}: ${out.turn.textContent}`); scrub.value = s(); scrub.setAttribute('aria-valuetext', `${Math.round(s())} mm. ${W.now_tilt}: ${out.tilt.textContent}. ${W.now_slope}: ${out.slope.textContent}${cuts ? `. ${W.cuts_here}` : ''}`);
  }
  function report() { if (!pupil.L || !stats) return; if (!pupil.L.trials) { learnOut.textContent = ''; return; } const e = 100 * excess(); learnOut.textContent = (e < 0.05 ? W.learn_same : W.learn_state).replace('%n', pupil.L.trials.toLocaleString('en-US')).replace('%c', `${e > 999 ? 'over 999' : e < 9.95 ? e.toFixed(1) : Math.round(e)}%`); }
  function touch() { // the label at the nozzle: on while its edge stands more than 0.1 mm in the layer below, off when it is out again
    const { tip, tilt } = S.S, u = tip.x - PART.x, v = tip.y - PART.y, deep = S.view === 'dome' && !S.stage.blending && !dip.busy ? edgeDepth(Math.hypot(u, v), tilt) : -1, was = cuts; cuts = deep > (was ? 0.03 : 0.1); if (cuts !== was) cut.classList.toggle('is-on', cuts); if (S.view !== 'dome') return;
    const [x, y] = S.project([tip.x, tip.y, tip.z]); for (const [k, q] of Object.entries({ x1: clamp(x, foot[0], foot[1]), y1: foot[2], x2: x, y2: y })) cutLine.setAttribute(k, q.toFixed(1)); cutDot.setAttribute('cx', x.toFixed(1)); cutDot.setAttribute('cy', y.toFixed(1));
  }
  let hatch = null;
  function draw() { // tilt over distance: what the motor and the nozzle edge rule out, the slope, the plan
    if (!w) return; const L = 34, X = (d) => L + (d / task.length) * (w - L - 1), y0 = h - 24, y1 = 8, Y = (a) => y0 - (a / (46 * D)) * (y0 - y1); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    g.font = '500 12px "Archivo Variable", system-ui, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'right'; g.lineWidth = 1; for (const a of [0, 20, 40]) { g.fillStyle = MUTED; g.fillText(`${a}°`, L - 8, Y(a * D)); g.strokeStyle = 'rgba(242,242,242,.14)'; g.beginPath(); g.moveTo(L, Math.round(Y(a * D)) + 0.5); g.lineTo(w, Math.round(Y(a * D)) + 0.5); g.stroke(); }
    g.fillStyle = MUTED; g.fillText(`${Math.round(task.length).toLocaleString('en-US')} mm`, w, h - 8); g.textAlign = 'left'; g.fillText(W.axis, L, h - 8);
    if (!hatch) hatch = [0, 1].map((down) => { const c = document.createElement('canvas'), n = Math.round(6 * dpr); c.width = c.height = n; const q = c.getContext('2d'); q.strokeStyle = 'rgba(242,242,242,.30)'; q.lineWidth = dpr; q.beginPath(); for (const o of [-n, 0, n]) { q.moveTo(o, down ? 0 : n); q.lineTo(o + n, down ? n : 0); } q.stroke(); const p = g.createPattern(c, 'repeat'); p.setTransform(new DOMMatrix().scale(1 / dpr)); return p; });
    g.fillStyle = hatch[1]; g.beginPath(); for (const [edge, a] of [[clear, 0], [most, 46 * D]]) { g.moveTo(L, Y(a)); edge.forEach((b, i) => g.lineTo(X(task.s[i]), Y(Math.min(b, 46 * D)))); g.lineTo(X(task.length), Y(a)); g.closePath(); } g.fill();
    g.fillStyle = hatch[0]; for (let i = 0; i < N; ) { if (limit[i] >= K) { i++; continue; } let j = i; g.beginPath(); g.moveTo(X(task.s[i] - task.ds / 2), Y(46 * D)); g.lineTo(X(task.s[i] - task.ds / 2), Y(motor[i])); while (j < N && limit[j] < K) { g.lineTo(X(task.s[j]), Y(motor[j])); j++; } for (const a of [motor[j - 1], 46 * D]) g.lineTo(X(task.s[j - 1] + task.ds / 2), Y(a)); g.closePath(); g.fill(); i = j; }
    g.lineJoin = 'round'; g.strokeStyle = INK; g.setLineDash([1.5, 3.5]); g.lineWidth = 1.5; g.beginPath(); task.slope.forEach((a, i) => (i ? g.lineTo(X(task.s[i]), Y(a)) : g.moveTo(X(0), Y(a)))); g.stroke(); g.setLineDash([]);
    g.strokeStyle = BLUE; g.lineWidth = 2.2; g.beginPath(); for (let i = 0; i < N; i++) { const y = Y(S ? S.shown[i] : line[i]); if (i) g.lineTo(X(task.s[i]), y); else g.moveTo(X(0), y); } g.stroke();
    if (pupil.L) { course(pupil.shown, pupil.line); g.strokeStyle = INK; g.lineWidth = 1.4; g.beginPath(); for (let i = 0; i < N; i++) { const y = Y(pupil.line[i]); if (i) g.lineTo(X(task.s[i]), y); else g.moveTo(X(0), y); } g.stroke(); }
    const at = X(s()); g.fillStyle = INK; g.fillRect(at - 0.75, 0, 1.5, h - 18); g.beginPath(); g.arc(at, Y(S ? S.S.tilt : 0), 4.5, 0, 7); g.fillStyle = BLUE; g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1.5; g.stroke();
  }

  function frame(now) {
    raf = 0; if (!vis || dead || !S) { last = 0; return; } const dt = first(last ? Math.min(0.05, (now - last) / 1000) : 0.016); if (last && now - last > 30) slow += 1; else slow = Math.max(0, slow - 0.5); last = now;
    dip.tick(dt); if (playing) { if (!dip.step) { t += dt; const end = tour ? TOUR.end : total; if (t >= end) { t = end; again(); } } if (demo) { const way = tour ? TOUR.weight : DEMO; let i = 0; while (i < way.length - 2 && way[i + 1][0] <= t) i++; const v = lerp(way[i][1], way[i + 1][1], smooth((t - way[i][0]) / (way[i + 1][0] - way[i][0]))), to = clamp(v, x - 2 * dt, x + 2 * dt); if (percent(to) !== x) solve(to); } if (tour) { const v = t >= TOUR.robot ? 'robot' : 'dome'; if (v !== S.view) view(v); } }
    const busy = pupil.L ? lesson(dt) : false, u = S.stage.user; u.zoom = u.zoom > 1.0005 ? lerp(u.zoom, 1, 1 - Math.exp(-dt * 1.2)) : 1; step(); S.frame(dt, { turning: playing && t < END, drift: quiet.swing(dt, playing && !rm.matches) }); touch(); draw(); if (shown === 0) report(); write(); if (slow > 40) { slow = 0; S.stage.calmer(); }
    if (quiet.more(dt, playing || busy || dip.busy || S.stage.user.held || S.stage.blending || !S.settled || Math.abs(S.stage.user.vaz) > 0.002)) next(); else last = 0;
  }
  const quiet = hush(!rm.matches), next = () => { if (!raf && vis && !dead) raf = requestAnimationFrame(frame); }, kick = () => { quiet.wake(); next(); };
  function size() { if (!S) return; const b = box.getBoundingClientRect(), c = chart.getBoundingClientRect(); if (!b.width) return; S.stage.resize(b.width, b.height); const wide = b.width > 1.3 * b.height; if (wide) S.stage.camera.setViewOffset(b.width, b.height, b.width * 0.12, 0, b.width, b.height); else S.stage.camera.clearViewOffset(); // wide: the picture stands left of the numbers
    foot = [cutText.offsetLeft + 8, cutText.offsetLeft + cutText.offsetWidth - 8, cutText.offsetTop - 3];
    const d = Math.min(devicePixelRatio || 1, 2); if (d !== dpr) hatch = null; dpr = d; w = c.width; h = c.height; chart.width = Math.round(w * dpr); chart.height = Math.round(h * dpr); }

  scrub.max = Math.floor(task.length); for (const ev of ['pointerdown', 'focus']) on(slider, ev, () => { leave(); demo = false; }); on(slider, 'input', () => { leave(); demo = false; solve(Number(slider.value) / 100); kick(); }); on(scrub, 'input', () => { tour = false; dip.stop(); t = Number(scrub.value) / SPEED; kick(); });
  on(scrub, 'keydown', (e) => { const d = { ArrowRight: 12, ArrowUp: 12, ArrowLeft: -12, ArrowDown: -12, PageUp: 120, PageDown: -120 }[e.key]; if (!d) return; e.preventDefault(); tour = false; dip.stop(); t = clamp(s() + d, 0, task.length) / SPEED; kick(); });
  on(learnBtn, 'click', () => { if (pupil.on) pupil.on = false; else { leave(); demo = false; teach(); } label(); kick(); });
  on(play, 'click', () => { playing = !playing; dip.stop(); label(); kick(); }); views.forEach((b) => on(b, 'click', () => { leave(); if (S) view(b.dataset.view); }));
  let held = null; on(canvas, 'pointerdown', (e) => { if (!S || e.button) return; canvas.setPointerCapture(e.pointerId); held = [e.clientX, e.clientY]; S.stage.user.held = true; });
  on(canvas, 'pointermove', (e) => { if (!held) return; const dx = e.clientX - held[0], dy = e.clientY - held[1], u = S.stage.user; held = [e.clientX, e.clientY]; if (Math.abs(dx) + Math.abs(dy) > 1) leave(); u.az -= dx * 0.006; u.el += dy * 0.004; u.vaz = -dx * 0.12; u.vel = dy * 0.07; kick(); });
  const up = () => { held = null; if (S) S.stage.user.held = false; }; on(canvas, 'pointerup', up); on(canvas, 'pointercancel', up);
  const near = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { near.disconnect(); load(); } }, { rootMargin: '600px 0px' }); near.observe(fig);
  const seen = new IntersectionObserver((l) => { const e = l[l.length - 1]; vis = e.isIntersecting; last = 0; kick(); }, { rootMargin: '40px 0px' }); seen.observe(box);
  const ro = new ResizeObserver(() => { size(); kick(); }); ro.observe(box);
  return () => { dead = true; ac.abort(); near.disconnect(); seen.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); S?.dispose(); };
}
