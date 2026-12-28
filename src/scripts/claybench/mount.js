// Page side of the clay bench: map, speed bars, buttons and the demonstration. The 3D part is loaded when the figure comes near. On a page with
// several figures (scripts/onelive.ts) only the 3D part sleeps; map, numbers and buttons go on working, and the demonstration waits for the picture.
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { createMap } from './map.js';
import { LENGTH, speed } from './model.js';

const PAD = 14, LEAD = 24, SNAP = 10; // px: room for marks on the edge of the map, and above it for the lead to the name of the white line (as in ClayBench.astro); how near a tested setting catches the ring
// Demonstration, 17.5 s a round: a gap between the two speeds, the robot closes it, a setting between the tests, a tested setting.
// at: where the ring goes; way, stand: seconds it moves and stands there; robot: its speed waits, catches up with the prediction, or keeps up with it on the way.
const STEPS = [
  { at: [5, 400], way: 1.2, stand: 3, robot: 'waits', say: 'tour_gap' },
  { at: [5, 400], way: 1.7, stand: 3, robot: 'catches up', say: 'tour_match' },
  { at: [4.75, 350], way: 1.2, stand: 2.6, robot: 'keeps up', say: 'tour_between', tests: true },
  { at: [4.5, 400], way: 1.2, stand: 3.6, robot: 'keeps up', say: 'tested', tests: true },
];
const ROUND = STEPS.reduce((s, q) => s + q.way + q.stand, 0), START = STEPS[0].way, MIDDLE = START + STEPS[0].stand / 2, LAID = 1.8; // it opens as the gap begins, with LAID seconds of it on the board

const beads = new WeakMap(); // figure: what brings its 3D part to life
export const mountBead = (pic) => beads.get(pic.closest('figure'))(pic);
export function mountClayBench(fig) {
  const $ = (s) => fig.querySelector(s), out = (n) => $(`[data-out="${n}"]`), rm = matchMedia('(prefers-reduced-motion: reduce)');
  const { runs, k, bars, motors, top, words } = JSON.parse(fig.dataset.clayBench), v = (P, M) => speed(k, P, M);
  const ac = new AbortController(), { signal } = ac, on = (el, ev, f, o) => el.addEventListener(ev, f, { signal, ...o });
  const field = $('[data-field]'), ring = $('[data-ring]'), viewBox = $('.view'), axes = { bar: $('[data-axis="bar"]'), motor: $('[data-axis="motor"]') };
  const robot = $('[data-robot]'), match = $('[data-act="match"]'), play = $('[data-act="play"]'), lineName = $('[data-line]'), lane = $('[data-lane]'), part = $('[data-part]'), meet = $('[data-meet]'), tag = $('[data-tag]'), spread = $('[data-spread]'), marks = [...fig.querySelectorAll('[data-run]')], bar = { v: $('[data-bar="v"]'), r: $('[data-bar="r"]') };
  const corners = [bars[0], bars.at(-1)].flatMap((P) => [motors[0], motors.at(-1)].map((M) => v(P, M))), lo = Math.min(...corners), hi = Math.max(...corners);
  const map = createMap($('[data-field] canvas'), { k, runs, bars, motors, lo, hi, pad: PAD, lead: LEAD, font: getComputedStyle(fig).fontFamily });

  /** the demonstration at second T */
  function moment(T) {
    let t = T % ROUND, n = 0; while (n < STEPS.length - 1 && t >= STEPS[n].way + STEPS[n].stand) { t -= STEPS[n].way + STEPS[n].stand; n += 1; }
    const step = STEPS[n], a = STEPS.at(n - 1).at, b = step.at, u = smooth(t / step.way), P = lerp(a[0], b[0], u), M = lerp(a[1], b[1], u);
    return { step, there: t >= step.way, P, M, R: step.robot === 'waits' ? v(...a) : step.robot === 'catches up' ? lerp(v(...STEPS.at(n - 2).at), v(...b), u) : v(P, M) };
  }
  let { step, there, P, M, R } = moment(START), aim = { P, M, R }, demo = true, T = START, running = !rm.matches, bench = null, awake = false, raf = 0, last = 0, vis = false, dead = false, slow = 0, swing = null, drag = null, tap = null, ratio = v(P, M) / R, said = 0, half = 0, tagHalf = 0, glow = 0, close = [], wide = null; // awake: the 3D part is there, or cannot be there at all; half, tagHalf: half the width of the name of the white line and of the number at the ring; close: the tested settings around the ring, glow: how far they are lit; wide: where on the board the middle of the wide part lies
  const near = (a, b, e) => Math.abs(a - b) < e, tested = () => (demo && !(step.tests && there) ? undefined : runs.find((r) => near(r.bar, P, 0.012) && near(r.motor, M, 2.4) && (demo || (r.bar === aim.P && r.motor === aim.M))));
  const beside = (list, x, e) => [list.findLast((q) => q <= x + e), list.find((q) => q >= x - e)];
  const around = () => { const p = beside(bars, P, 0.012), m = beside(motors, M, 2.4); return runs.filter((r) => p.includes(r.bar) && m.includes(r.motor)); };

  // ---- the visitor takes over: the demonstration ends for good
  function take() { if (!demo) return; demo = false; aim = { P, M, R }; }
  function pick(p, m, snap = 0) {
    take(); let a = clamp(p, bars[0], bars.at(-1)), b = clamp(m, motors[0], motors.at(-1));
    const r = snap && runs.find((q) => Math.hypot(map.x(q.bar) - map.x(a), map.y(q.motor) - map.y(b)) < snap);
    if (r) { a = r.bar; b = r.motor; } else { a = Math.round(a * 20) / 20; b = Math.round(b / 5) * 5; }
    aim.P = a; aim.M = b; kick();
  }
  function pace(r) { take(); swing = null; aim.R = R = clamp(r, lo, hi); kick(); }
  function meetSpeeds() { take(); const to = v(aim.P, aim.M); if (rm.matches) { aim.R = R = to; } else swing = { from: R, t: 0 }; kick(); }

  // ---- one step of time
  function advance(dt) {
    if (demo) {
      if (running && awake) T += dt; ({ step, there, P, M, R } = moment(T));
    } else {
      const q = rm.matches ? 1 : 1 - Math.exp(-dt * (drag ? 26 : 11)); P += (aim.P - P) * q; M += (aim.M - M) * q; if (near(P, aim.P, 1e-3) && near(M, aim.M, 0.1)) { P = aim.P; M = aim.M; }
      if (swing) { swing.t += dt; const u = smooth(swing.t / 1.1); R = lerp(swing.from, v(aim.P, aim.M), u); if (u >= 1) swing = null; aim.R = R; }
    }
    ratio = v(P, M) / R;
    const lit = !demo || (!!step.tests && there); if (lit) close = around(); glow = rm.matches ? Number(lit) : clamp(glow + (lit ? dt : -dt) / 0.25);
  }
  const busy = () => swing || (glow > 0 && glow < 1) || (!demo && (P !== aim.P || M !== aim.M)) || (bench && (Math.abs(bench.stage.user.vaz) + Math.abs(bench.stage.user.vel) > 0.002));
  const num = (s) => { const q = String(s); return q.includes('.') ? q : `${q}.0`; }, put = (el, s) => { if (el.textContent !== s) el.textContent = s; };

  function show(now) {
    const s = v(P, M), pc = (x) => `${((x / top) * 100).toFixed(3)}%`, r = tested(), unit = (x) => words.unit.replace('%', x.toFixed(1)), times = r ? words.tested.replace('%', num(r.seconds[0])).replace('%', num(r.seconds[1])).replace('%', num(r.seconds[2])) : '';
    const aside = (M < 240 ? 1 : -1) * (tagHalf - 8) * smooth(1 - Math.abs(ratio - 1) / 0.12); // the number at the ring stands below it, near the lower edge above it, and steps aside when the white line comes to the ring
    tag.style.transform = `translate(${clamp(map.x(P) + aside, tagHalf - 6, map.width + 6 - tagHalf).toFixed(2)}px, ${(map.y(M) + (M < 240 ? -42 : 20)).toFixed(2)}px)`;
    map.draw(R, close, glow); ring.style.transform = `translate(${map.x(P).toFixed(2)}px, ${map.y(M).toFixed(2)}px)`; lineName.style.left = `${clamp(map.top(R) * map.width, half, Math.max(half, map.width + PAD - half)).toFixed(1)}px`;
    bar.v.style.width = meet.style.left = pc(s); bar.r.style.width = pc(R); robot.value = R.toFixed(2);
    fig.classList.toggle('is-tested', !!r); if (r) { const q = r.seconds.map((t) => LENGTH / t), a = Math.min(...q); marks.forEach((el, i) => { el.style.left = pc(q[i]); }); spread.style.left = pc(a); spread.style.width = pc(Math.max(...q) - a); }
    if (!now && last - said < 90) return; said = last; // numbers change at most eleven times a second
    put(out('v'), s.toFixed(1)); put(out('r'), R.toFixed(1)); put(out('x'), `${ratio.toFixed(2)}×`); put(tag, s.toFixed(1));
    put(out('say'), !demo ? (s.toFixed(1) === R.toFixed(1) ? words.even /* the two numbers above the picture are the same */ : ratio > 1 ? words.wide : words.thin) : step.say === 'tested' ? times || words.tour_between : words[step.say]); // the times of a test only when the ring stands on it
    put(out('at'), words.setting.replace('%', P.toFixed(2)).replace('%', Math.round(M))); put(out('runs'), demo ? '' : times || words.between);
    for (const [n, x] of [['bar', P.toFixed(2)], ['motor', String(Math.round(M))]]) { const el = axes[n]; if (el.value !== x) el.value = x; el.setAttribute('aria-valuetext', `${out('at').textContent} ${words.v}: ${unit(s)}`); }
    robot.setAttribute('aria-valuetext', `${unit(R)}. ${words.x}: ${out('x').textContent}. ${out('say').textContent}`);
  }
  part.textContent = `${(v(...STEPS[0].at) / v(...STEPS.at(-1).at)).toFixed(2)}×`; // the ratio of the gap
  function pin(el, x, y, on) { const [a, b] = bench.place(x, y); el.style.transform = `translate(${a.toFixed(1)}px, ${b.toFixed(1)}px)`; el.classList.toggle('is-on', on); }
  function names() { // on the board: the lane ahead, and the part that was laid while the speeds differed, which leaves with the board
    pin(lane, 22, -9, ratio < 3); const x = wide === null ? 0 : wide - bench.travel; pin(part, x, -9.5, demo && x < -13 && x > -88);
  }
  const passed = (a, b) => { if (Math.floor((a - MIDDLE) / ROUND) < Math.floor((b - MIDDLE) / ROUND)) wide = bench.travel; }; // from second a to second b
  function frame(now) {
    raf = 0; if (!vis || dead) { last = 0; return; }
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; if (last && now - last > 30) slow += 1; else slow = Math.max(0, slow - 0.5); last = now;
    const from = T, goes = running && awake; advance(dt); const more = goes || busy() || drag; show(!more || !goes);
    if (bench && awake) { if (goes) bench.advance(dt, R, ratio); else if (!demo) bench.fill(ratio); if (demo) passed(from, T); bench.frame(dt); names(); if (slow > 40) { slow = 0; bench.stage.calmer(); } }
    if (more) kick(); else last = 0; // the next frame starts a new count
  }
  const kick = () => { if (!raf && vis && !dead) raf = requestAnimationFrame(frame); };
  const label = () => { play.textContent = running ? words.pause : words.play; };
  function size() { const b = field.getBoundingClientRect(); map.resize(b.width, b.height); half = lineName.offsetWidth / 2; tagHalf = tag.offsetWidth / 2; if (bench) { const s = viewBox.getBoundingClientRect(); bench.stage.resize(s.width, s.height); } show(true); kick(); }

  /** what lies on the board at second T of the demonstration, with `more` seconds of that moment added */
  function lay(T, more = 0) { bench.fill(1); for (let t = Math.max(0, T - 12); t < T; t += 1 / 60) { const q = moment(t); bench.advance(1 / 60, q.R, v(q.P, q.M) / q.R); passed(t, t + 1 / 60); } const q = moment(T); for (let t = 0; t < more; t += 1 / 60) bench.advance(1 / 60, q.R, v(q.P, q.M) / q.R); }
  async function load(pic, off) {
    const canvas = pic.querySelector('canvas'); let b = null;
    try {
      const { createBench } = await import('./scene.js'); if (off.aborted) return;
      const phone = matchMedia('(max-width: 40rem)').matches; b = await createBench(canvas, { dpr: phone ? 1.75 : 2, shadow: phone ? 1024 : 2048 }); if (off.aborted) { b.dispose(); return; } bench = b;
      const s = viewBox.getBoundingClientRect(); b.stage.resize(s.width, s.height); if (demo) lay(T + ROUND, LAID); else b.fill(ratio); await b.warm(); if (off.aborted) { b.dispose(); return; } // stopped while it was being built
      turning(canvas, off); pic.classList.add('is-live');
    } catch (e) { if (off.aborted) return; b?.dispose(); bench = null; fig.classList.add('is-flat'); console.warn('clay bench:', e); } // the map and the bars work without it
    awake = true; kick();
    fig.clayBench ??= { get bench() { return bench; }, get now() { return { P, M, R, ratio, v: v(P, M), T, demo, running }; }, set(p, m, r) { take(); swing = null; aim = { P: p, M: m, R: r }; P = p; M = m; R = r; advance(0); }, run(seconds) { for (let i = 0; i < seconds * 60; i++) { advance(1 / 60); bench.advance(1 / 60, R, ratio); } show(true); kick(); }, stop() { running = false; cancelAnimationFrame(raf); raf = 0; }, at(t, more = 0) { this.stop(); demo = true; T = t; lay(t + ROUND, more); advance(0); glow = Number(!!step.tests && there); this.draw(); }, draw() { show(true); bench.frame(0.016); names(); } }; // used by the screenshot tests
  }

  /** the 3D part, until the function that comes back is called; still(): the canvas with the present picture on it */
  beads.set(fig, (pic) => {
    if (fig.classList.contains('is-flat')) return () => {}; const ac = new AbortController(), near = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { near.disconnect(); load(pic, ac.signal); } }, { rootMargin: '500px 0px' }); near.observe(pic);
    return Object.assign(() => { ac.abort(); near.disconnect(); if (fig.classList.contains('is-flat')) return; if (awake) bench?.dispose(); bench = wide = null; awake = false; },
      { still() { if (!bench || !pic.classList.contains('is-live')) return null; bench.frame(1e-3); return pic.querySelector('canvas'); } });
  });
  on(fig, 'figure:fresh', () => { if (demo && running && !awake) { T = START; glow = 0; advance(0); show(true); } }); // the still picture stands there again: the numbers of its moment

  // ---- map: mouse and pen drag from anywhere, a finger drags the ring or taps a spot (so that the page still scrolls)
  const at = (e) => { const b = field.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  on(field, 'pointerdown', (e) => {
    if (e.button) return; const held = e.target === ring, [x, y] = at(e);
    if (e.pointerType === 'touch' && !held) { tap = { id: e.pointerId, x: e.clientX, y: e.clientY }; return; }
    e.preventDefault(); field.setPointerCapture(e.pointerId); axes.bar.focus({ preventScroll: true, focusVisible: false }); take();
    drag = { id: e.pointerId, dx: held ? map.x(P) - x : 0, dy: held ? map.y(M) - y : 0, reach: e.pointerType === 'touch' ? SNAP * 1.5 : SNAP }; fig.classList.add('is-held'); move(e);
  });
  const move = (e) => { if (drag?.id !== e.pointerId) return; const [x, y] = at(e); pick(map.bar(x + drag.dx), map.motor(y + drag.dy), drag.reach); };
  on(field, 'pointermove', move);
  const drop = (e) => { if (drag?.id === e.pointerId) { drag = null; fig.classList.remove('is-held'); kick(); } if (tap?.id === e.pointerId) { if (e.type === 'pointerup' && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 10) { const [x, y] = at(e); pick(map.bar(x), map.motor(y), SNAP * 2); } tap = null; } };
  on(field, 'pointerup', drop); on(field, 'pointercancel', drop);
  // arrows: 0.1 bar or 20; with Shift, or Page Up / Down: to the next tested setting
  const next = (list, x, d) => (d > 0 ? list.find((q) => q > x + 1e-6) : list.findLast((q) => q < x - 1e-6)) ?? x;
  for (const el of Object.values(axes)) {
    on(el, 'keydown', (e) => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1], PageUp: [0, 2], PageDown: [0, -2], Home: [-9, 0], End: [9, 0] }[e.key]; if (!d) return; e.preventDefault(); take(); let { P: p, M: m } = aim;
      if (Math.abs(d[0]) === 9) p = d[0] < 0 ? bars[0] : bars.at(-1); else if (e.shiftKey || Math.abs(d[1]) === 2) { if (d[0]) p = next(bars, p, d[0]); if (d[1]) m = next(motors, m, d[1]); } else { p += d[0] * 0.1; m += d[1] * 20; }
      pick(p, m);
    });
    on(el, 'input', () => pick(Number(axes.bar.value), Number(axes.motor.value))); on(el, 'focus', take);
  }
  on(robot, 'input', () => pace(Number(robot.value)));
  on(robot, 'pointerdown', take); on(robot, 'focus', take);
  on(match, 'click', meetSpeeds);
  on(play, 'click', () => { running = !running; label(); kick(); });
  // the view can be turned a little
  function turning(canvas, signal) {
    let turn = null; const u = bench.stage.user, hear = (ev, f) => canvas.addEventListener(ev, f, { signal }), rest = () => { if (!turn) return; turn = null; u.held = false; kick(); };
    hear('pointerdown', (e) => { if (e.button) return; canvas.setPointerCapture(e.pointerId); turn = [e.clientX, e.clientY]; u.held = true; });
    hear('pointermove', (e) => { if (!turn) return; const dx = e.clientX - turn[0], dy = e.clientY - turn[1]; u.az -= dx * 0.006; u.el += dy * 0.004; u.vaz = -dx * 0.12; u.vel = dy * 0.08; turn = [e.clientX, e.clientY]; kick(); });
    hear('pointerup', rest); hear('pointercancel', rest);
  }

  const seen = new IntersectionObserver((l) => { const e = l[l.length - 1]; vis = e.isIntersecting; last = 0; kick(); }, { rootMargin: '40px 0px' }); seen.observe(fig);
  const ro = new ResizeObserver(size); ro.observe(field); ro.observe(viewBox); on(document, 'visibilitychange', () => { last = 0; });
  label(); size(); fig.classList.add('is-ready');
  return () => { dead = true; ac.abort(); seen.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); };
}
