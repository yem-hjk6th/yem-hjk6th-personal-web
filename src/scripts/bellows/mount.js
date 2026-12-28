// Steps, fold slider, table of the measured states and labels of the bellows figure.
import { clamp } from '../printcell/pack.js';

const GOLD = '#F2C14E', INK = '#F2F2F2', MUTED = '#C8C8C8', BLUE = '#A3C8FF', MAX = 60, LOCK = 43; // the paper puts the start of self-locking near 43 degrees
const one = (x) => (Math.round(x * 10 + 1e-3) / 10).toFixed(1); // one decimal, 55.15 becomes 55.2
// The demonstration opens with the result, the picture of the poster, and goes through the steps to it, 20 s a round. The load test puts three of the six measured states side by side (the row); each of the six can be loaded alone.
const TOUR = ['pattern', 'fold', 'join', 'compress', 'row'], HOLD = { first: 0.45, pattern: 1.6, fold: 0.35, join: 0.1, compress: 0.8, row: 0 }, NS = 'http://www.w3.org/2000/svg';

export function mountBellows(fig) {
  const $ = (s) => fig.querySelector(s), all = (s) => [...fig.querySelectorAll(s)], rm = matchMedia('(prefers-reduced-motion: reduce)'), ac = new AbortController(), { signal } = ac, on = (el, ev, f, o) => el.addEventListener(ev, f, { signal, ...o });
  const W = JSON.parse(fig.dataset.words), T = JSON.parse(fig.dataset.states), TRIO = JSON.parse(fig.dataset.trio), box = $('.stage'), canvas = $('.stage canvas'), svg = $('.tags svg'), tagBox = $('.tags'), play = $('[data-act="play"]'), note = $('[data-out="note"]'), plot = $('.chart canvas'), slide = $('.chart input'), steps = all('[data-step]'), cells = all('[data-state]'), out = Object.fromEntries(['fold', 'base', 'load'].map((k) => [k, $(`[data-out="${k}"]`)]));
  let S = null, tour = !rm.matches, run = !rm.matches, still = rm.matches, raf = 0, last = 0, vis = false, dead = false, slow = 0, wait = 0, since = 0, begun = false, pressed = false, shown = '', said = note.textContent, gone = 0, want = '', lit = '', dip = null, frozen = false, ready = false;

  // labels: a leader line and a name, or a drawn measure, each fixed to a place on the model
  const el = (n, a = {}, cls) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (cls) e.setAttribute('class', cls); svg.append(e); return e; }, tag = (text, cls) => { const e = document.createElement('span'); e.textContent = text; e.className = cls; tagBox.append(e); return e; };
  const names = [['mountain', W.mountain, 0.27], ['valley', W.valley, 0.42]].map(([k, text, y]) => ({ k, y, line: el('polyline', {}, 'lead-line'), dot: el('circle', { r: 3 }, 'lead-dot'), el: tag(text, 'name') }));
  const arc = { base: el('polyline', {}, 'arc-base'), leg: el('polyline', {}, 'arc'), arc: el('polyline', {}, 'arc'), el: tag('', 'angle') }, dim = { line: el('path', {}, 'dim'), el: tag('', 'dim-name') }, kg = tag('', 'kg');
  const trio = TRIO.map((i) => ({ i, base: el('polyline', {}, 'arc-base'), leg: el('polyline', {}, 'arc'), arc: el('polyline', {}, 'arc'), el: tag(`${one(T[i].fold)}\u00b0`, 'angle'), kg: tag(`${T[i].load.toFixed(1)}\u00a0kg`, 'kg') })), axis = tag(W.fold, 'axis');
  const show2 = (els, a) => els.forEach((e) => { e.style.opacity = a; }), move = (e, x, y, ax = -50, ay = -50) => { e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(${ax}%,${ay}%)`; }, line = (e, p) => e.setAttribute('points', p.map((q) => q.map((v) => v.toFixed(1)).join()).join(' ')), fade = {};
  const soft = (k, to, dt) => { const v = fade[k] ?? 0; return (fade[k] = still && !run ? to : v + clamp(to - v, -dt * 5, dt * 3)); };
  let big = 0; // the arc is larger in the folding step, where the camera is far away
  const bend = (a, P, x, y, z0, f, r, arm) => { const A = []; for (let i = 0; i <= 16; i++) A.push(P(x + r * Math.cos(f * i / 16), y, z0 + r * Math.sin(f * i / 16))); line(a.arc, A); line(a.base, [P(x, y, z0), P(x + arm, y, z0)]); line(a.leg, [P(x, y, z0), P(x + arm * Math.cos(f), y, z0 + arm * Math.sin(f))]); }; // the fold angle drawn at the last strip, which rises from the mat
  function labels(dt) {
    const [w, h] = S.stage.size, M = S.measures(), P = (x, y, z) => S.project({ x, y, z }), st = S.step, small = w < 540, eye = S.stage.camera.position;
    const facing = (o) => (o.y - eye.y) / Math.hypot(eye.x - o.x, eye.y - o.y, eye.z); // the drawn measures stand in front of the tube: 1 seen square on, 0 edge on, below 0 from behind
    const a1 = soft('names', st === 'pattern' && S.draw > 0.72 && S.fold < 2 ? 1 : 0, dt); names.forEach((n, i) => { show2([n.line, n.dot, n.el], a1); if (!a1) return; const p = S.project(S.at[small && !i ? 'mountain2' : n.k]()), x = small ? w * (i ? 0.75 : 0.25) : Math.min(w * 0.87, w - 100), y = small ? 20 : h * n.y; line(n.line, small ? [[x, y + 14], [p[0], p[1]]] : [[x - 8, y], [x - 26, y], [p[0], p[1]]]); n.dot.setAttribute('cx', p[0]); n.dot.setAttribute('cy', p[1]); move(n.el, x, y, small ? -50 : 0); });
    const arcOn = (st === 'fold' && S.fold > 7) || (st === 'compress' && S.join >= 1) || (st === 'load' && !small && S.join >= 1 && !(S.test?.down > 0.02)), a2 = soft('arc', arcOn && facing(S.at.arc()) > 0.2 ? 1 : 0, dt); show2([arc.base, arc.leg, arc.arc, arc.el], a2);
    if (a2) { const o = S.at.arc(), y = o.y - 1, f = S.fold * Math.PI / 180, z = 1 + 0.75 * (big += ((st === 'fold' ? 1 : 0) - big) * (still && !run ? 1 : 1 - Math.exp(-dt * 4))); bend(arc, P, o.x, y, o.z, f, 21 * z, 36 * z); const q = P(o.x + (24 * z + 23) * Math.cos(f * 0.32), y, o.z + (24 * z + 23) * Math.sin(f * 0.32)); arc.el.textContent = `${one(state()?.fold ?? S.fold)}°`; move(arc.el, q[0], q[1], 0); }
    const a3 = soft('dim', st === 'compress' && S.ruled >= 1 && facing(S.at.base()) > 0.05 ? 1 : 0, dt); show2([dim.line, dim.el], a3);
    if (a3) { const b = S.at.base(), l = P(-b.x, b.y, 0), r = P(b.x, b.y, 0), t = (s, d) => P(s * b.x, b.y + d, 1.2).map((v) => v.toFixed(1)).join(); dim.line.setAttribute('d', `M${l} L${r} M${t(-1, 30)} L${t(-1, -10)} M${t(1, 30)} L${t(1, -10)}`); dim.el.textContent = `${W.base} ${M.base.toFixed(0)} mm`; const c = P(0, b.below, 0); move(dim.el, c[0], c[1] + (small ? 9 : 0), -50, 0); }
    const row = st === 'row' && S.here >= 1 && S.fits, a6 = soft('row', row ? 1 : 0, dt), a7 = soft('arcs', row && Math.abs(S.stage.user.az) < 0.5 ? 1 : 0, dt); axis.style.opacity = a7;
    trio.forEach((g, n) => { // the row: angle below each bellows; its load above, when the last book lies there
      const s = st === 'row' && S.loads[n]; show2([g.base, g.leg, g.arc], a7); g.el.style.opacity = a6; g.kg.style.opacity = soft(`kg${n}`, row && s.full ? 1 : 0, dt); if (!s) return;
      const a = P(s.x, -s.M.side, 0), b = P(s.x, 0, s.top); bend(g, P, s.x + 3 * s.M.h, -43.7, 0, T[s.i].fold * Math.PI / 180, small ? 32 : 21, small ? 48 : 34); move(g.el, a[0], a[1] + 10, -50, 0); move(g.kg, b[0], b[1] - (small ? 6 : 10), -50, -100); if (n === 1) move(axis, w / 2, a[1] + (small ? 30 : 34), -50, 0);
    });
    const a5 = S.X.gold; kg.style.opacity = a5; if (a5 > 0.01) { const t = S.at.top(), p = P(0, 0, t.z + 40), k = Math.abs(P(12, 0, t.z)[0] - P(0, 0, t.z)[0]); if (S.test?.full) kg.textContent = `${S.test.kg.toFixed(1)} kg`; move(kg, p[0] + k + 10, p[1], 0); }
  }

  const state = () => { const t = S.test; return t?.set && !(t.down > 0) && Math.abs(S.fold - T[t.i].fold) < 0.05 ? T[t.i] : null; }; // the measured state while it stands; a bellows that goes down takes the numbers with it
  // chart: measured load against fold angle; its axis is the slider
  const cx = plot.getContext('2d'); let PW = 0, PH = 0, px0 = 40, px1 = 0; const PX = (a) => px0 + (a / MAX) * (px1 - px0);
  function chart() {
    if (!PW || !S) return; const c = cx, d = plot.width / PW, y0 = PH - 45, rail = PH - 29, top = 30, PY = (k) => y0 - (k / 9) * (y0 - top), f = (w, s = 13) => `${w} ${s}px "Archivo Variable", system-ui, sans-serif`, row = !ready || S.step === 'row', at = clamp(ready ? state()?.fold ?? S.fold : T[TRIO[1]].fold, 0, MAX), loads = ready ? S.loads : TRIO.map((i) => ({ i, kg: T[i].load, full: true })), narrow = PW < 460; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, PW, PH);
    const gr = c.createLinearGradient(PX(LOCK), 0, PX(MAX), 0); gr.addColorStop(0, 'rgba(242,242,242,.15)'); gr.addColorStop(0.72, 'rgba(242,242,242,.09)'); gr.addColorStop(1, 'rgba(242,242,242,0)'); c.fillStyle = gr; c.fillRect(PX(LOCK), top - 10, PX(MAX) - PX(LOCK), y0 - top + 10);
    c.font = f(400); c.textBaseline = 'middle'; c.lineWidth = 1; for (const k of [0, 4, 8]) { c.textAlign = 'right'; c.fillStyle = MUTED; c.fillText(k, px0 - 10, PY(k)); c.strokeStyle = `rgba(242,242,242,${k ? 0.12 : 0.34})`; c.beginPath(); c.moveTo(px0, Math.round(PY(k)) + 0.5); c.lineTo(px1, Math.round(PY(k)) + 0.5); c.stroke(); }
    c.textAlign = 'left'; c.fillStyle = MUTED; c.fillText(narrow ? W.axis_load_short : W.axis_load, 0, 9); c.fillStyle = INK; c.fillText(W.locking, PX(LOCK), 9);
    if (!row) { c.strokeStyle = BLUE; c.lineWidth = 1.2; c.globalAlpha = 0.8; c.beginPath(); c.moveTo(PX(at), top - 10); c.lineTo(PX(at), rail); c.stroke(); c.globalAlpha = 1; } // in the row three angles stand side by side
    T.forEach((s, i) => { const now = loads.find((l) => l.i === i), x = PX(s.fold), y = PY(s.load), stem = (to, w, a) => { c.globalAlpha = a; c.lineWidth = w; c.beginPath(); c.moveTo(x, y0); c.lineTo(x, to); c.stroke(); c.globalAlpha = 1; }; c.lineCap = 'butt'; c.strokeStyle = GOLD; stem(y, 1.5, 0.5); if (now?.kg > 0) stem(PY(now.kg), 4, 1); c.beginPath(); c.arc(x, y, now ? 6 : 4.5, 0, 7); c.fillStyle = GOLD; c.fill(); if (now) { c.lineWidth = 2; c.strokeStyle = INK; c.stroke(); } });
    c.lineCap = 'round'; c.lineWidth = 4; c.strokeStyle = 'rgba(242,242,242,.26)'; c.beginPath(); c.moveTo(px0, rail); c.lineTo(px1, rail); c.stroke(); c.strokeStyle = BLUE; c.beginPath(); c.moveTo(px0, rail); c.lineTo(PX(at), rail); c.stroke();
    c.beginPath(); c.arc(PX(at), rail, 9, 0, 7); c.fillStyle = BLUE; c.fill(); c.lineWidth = 3; c.strokeStyle = '#000'; c.stroke();
    c.textAlign = 'center'; c.fillStyle = MUTED; for (let a = 0; a <= MAX; a += narrow ? 20 : 10) c.fillText(`${a}°`, PX(a), rail + 20);
  }

  const label = () => { play.textContent = run && (tour || !S?.done) ? W.pause : W.play; };
  /** the words that are true for the picture at this moment, or none while it is still on its way. While the figure plays by itself they are short, so that there is time to read them */
  function words() {
    const st = S.step, t = S.test, short = tour && run; if (dip?.go || !S.fits || (short && begun && since < OUT)) return '';
    if (t) return t.full ? (T[t.i].fold < LOCK ? W.flat : t.i < T.length - 1 ? W.carries.replace('%', one(T[t.i].fold)) : W.holds).replace('% ', `${T[t.i].load.toFixed(1)}\u00a0`) : '';
    if (st === 'row') { const [, b, c] = S.loads; return !b.full ? W.tour.row : short || !c.full ? W.tour.jump : W.steps.load.text; }
    if (st === 'compress' && short) return S.fold < LOCK ? W.tour.push : W.tour.lock;
    return short ? W.tour[st] : W.steps[st === 'load' ? 'compress' : st].text;
  }
  function mark(dt = 0) { // the buttons answer at once; the text waits for the picture it belongs to
    if (want !== lit) { lit = want; const [st, j] = want.split('|'); steps.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.step === (st === 'row' ? 'load' : st)))); cells.forEach((b, n) => b.setAttribute('aria-pressed', String(st === 'row' ? TRIO.includes(n) : n === +j))); }
    const text = words(); gone = text === said ? 0 : gone + dt; if (text && (gone > OUT || (still && !run))) { note.textContent = said = text; gone = 0; } note.style.opacity = text && text === said ? 1 : 0;
    fig.classList.toggle('is-load', !!S.test); fig.classList.toggle('is-row', S.step === 'row');
  }
  function show(k, i = 0, quick = false) {
    wait = since = 0; want = `${k}|${k === 'load' ? i : -1}`; if (still) S.place(k, i, true); else run = true;
    if (!still) { // move on from the present picture, or fade to the start of the step
      if (!dip?.go && S.leadsTo(k) && !(k === S.step && k !== 'load' && S.done)) S.go(k, i, quick);
      else { canvas.style.transition = 'none'; dip = { go: [k, i, false, quick], t: dip ? (dip.go ? dip.t : (1 - dip.a) * OUT) : 0, a: 1 }; }
    }
    mark(); label(); kick();
  }
  const OUT = 0.16, IN = 0.34;
  function fader(dt) { dip.t += dt; const { go } = dip, a = (dip.a = go ? Math.max(0, 1 - dip.t / OUT) : Math.min(1, dip.t / IN)); canvas.style.opacity = tagBox.style.opacity = a; if (go && !a) { dip.go = null; dip.t = 0; S.place(...go); for (const k in fade) fade[k] = 0; } else if (!go && a === 1) dip = null; }
  const next = () => { begun = true; show(TOUR[(TOUR.indexOf(S.step) + 1) % TOUR.length]); }; // after a bellows that was loaded alone: from the start
  function read() {
    const s = state(), a = s ? s.fold : S.fold, k = [one(a), (s ? s.base : S.measures().base).toFixed(0), S.test ? S.test.kg.toFixed(1) : '–'], key = k.join(); if (key === shown) return; shown = key; out.fold.textContent = `${k[0]}°`; out.base.textContent = `${k[1]} mm`; out.load.textContent = S.test ? `${k[2]} kg` : '–';
    const v = S.hand ?? a; if (!pressed) slide.value = v; slide.setAttribute('aria-valuetext', `${v.toFixed(1)} ${W.degrees}`); // the chosen value, not the paper on its way there: quick key presses add up
  }
  function frame(now) {
    raf = 0; if (!vis || dead || !S) { last = 0; return; } const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; if (last && now - last > 30) slow += 1; else slow = Math.max(0, slow - 0.5); last = now;
    tick(dt); if (slow > 40) { slow = 0; S.stage.calmer(); } kick();
  }
  function tick(dt) {
    const was = S.done; since += dt; if (dip) fader(dt); else if (tour && run && was && (wait += dt) > (HOLD[S.step] ?? 1)) next();
    S.frame(dt, { moving: run, drift: run ? 1 : 0 }); mark(dt); labels(dt); read(); chart(); if (was !== S.done) label();
  }
  const kick = () => { if (!raf && vis && !dead && !frozen) raf = requestAnimationFrame(frame); };
  function size() {
    const b = box.getBoundingClientRect(), p = plot.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); if (S) { S.stage.resize(b.width, b.height); const over = getComputedStyle($('.steps')).position === 'absolute'; S.offset.x = over ? -b.width * 0.112 : 0; S.offset.y = over ? 0 : b.height * 0.045; } // words stand left of the bellows or below it: the picture gives way; the row takes the whole width svg.setAttribute('viewBox', `0 0 ${b.width} ${b.height}`);
    if (p.width) { PW = p.width; PH = p.height; plot.width = Math.round(PW * d); plot.height = Math.round(PH * d); px0 = 26; px1 = PW - 14; slide.style.left = `${px0 - 8}px`; slide.style.width = `${px1 - px0 + 16}px`; chart(); }
  }
  async function load() {
    try {
      const { createBellows } = await import('./scene.js'); if (dead) return; const phone = matchMedia('(max-width: 40rem)').matches;
      S = await createBellows(canvas, { dpr: phone ? 1.75 : 2, shadow: phone ? 1024 : 2048 }, T, TRIO); if (dead) return S.dispose(); fig.classList.add('is-live'); size(); await S.warm(); if (dead) return S.dispose(); S.place('row', 0, true); for (const k of ['row', 'arcs', 'kg0', 'kg1', 'kg2']) fade[k] = 1; ready = true; wait = HOLD.row - HOLD.first; want = 'row|-1'; fig.classList.add('is-ready'); mark(); label(); kick();
      fig.bellows = { scene: S, show, pause() { tour = run = false; label(); }, quiet() { tour = false; label(); }, get done() { return S.done; }, get step() { return S.step; },
        advance(seconds) { frozen = true; cancelAnimationFrame(raf); raf = 0; for (let t = 0; t < seconds; t += 1 / 30) tick(1 / 30); } }; // pictures at an exact time
    } catch (e) { if (!dead) { console.warn('bellows:', e); fig.classList.remove('is-live'); fig.classList.add('is-still'); } }
  }

  on(play, 'click', () => { if (!S) return; still = false; if (run && (tour || !S.done)) { run = tour = false; } else { run = tour = true; if (S.done) next(); } label(); kick(); });
  steps.forEach((b) => on(b, 'click', () => { tour = false; if (S) show(b.dataset.step === 'load' ? 'row' : b.dataset.step, 0, true); }));
  cells.forEach((b, i) => on(b, 'click', () => { tour = false; if (S) show('load', i); }));
  on(slide, 'pointerdown', () => { pressed = true; }); on(slide, 'input', () => { if (!S) return; tour = false; run = true; wait = 0; if (dip?.go) dip = { go: null, t: dip.a * IN, a: dip.a }; S.drag(+slide.value); want = `${S.step}|-1`; mark(); label(); kick(); });
  const release = () => { if (!pressed) return; pressed = false; if (!S || S.step !== 'load' || S.test) return; const v = +slide.value, i = T.findIndex((s) => Math.abs(s.fold - v) < 1); if (i >= 0) show('load', i); }; on(slide, 'pointerup', release); on(slide, 'pointercancel', release);
  let held = null; on(canvas, 'pointerdown', (e) => { if (!S || e.button) return; canvas.setPointerCapture(e.pointerId); held = [e.clientX, e.clientY]; S.stage.user.held = true; });
  on(canvas, 'pointermove', (e) => { if (!held) return; const dx = e.clientX - held[0], dy = e.clientY - held[1], u = S.stage.user; held = [e.clientX, e.clientY]; if (Math.abs(dx) + Math.abs(dy) > 1 && tour) { tour = false; label(); } u.az -= dx * 0.007; u.el = clamp(u.el + dy * 0.004, 0.06 - S.el, 1.45 - S.el); u.vaz = -dx * 0.12; u.vel = dy * 0.07; kick(); });
  const up = () => { held = null; if (S) S.stage.user.held = false; }; on(canvas, 'pointerup', up); on(canvas, 'pointercancel', up);
  const near = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { near.disconnect(); load(); } }, { rootMargin: '600px 0px' }); near.observe(fig);
  const eye = new IntersectionObserver((l) => { const e = l[l.length - 1]; vis = e.isIntersecting; last = 0; kick(); }, { rootMargin: '40px 0px' }); eye.observe(box);
  const ro = new ResizeObserver(() => { size(); kick(); }); ro.observe(box); ro.observe(plot);
  return () => { dead = true; ac.abort(); near.disconnect(); eye.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); S?.dispose(); };
}
