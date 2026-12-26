// Page side of the clay bench: map, speed bars, buttons and the demonstration. The 3D part is loaded when the figure comes near.
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { createMap } from './map.js';
import { LENGTH, speed } from './model.js';

const PAD = 14, LEAD = 24, SNAP = 10; // px: room for marks on the edge of the map, and above it for the lead to the name of the white line (as in ClayBench.astro); how near a tested setting catches the ring
// Demonstration: the ring visits these settings; each time the robot speed follows a little later. Seconds: 4.5 per setting, 18 per round.
const STOPS = [[4.5, 400], [5, 400], [5, 300], [4, 300]], MOVE = 1.2, WAIT = 1.1, FOLLOW = 0.9, REST = 1.3, LEG = MOVE + WAIT + FOLLOW + REST;

export function mountClayBench(fig) {
  const $ = (s) => fig.querySelector(s), out = (n) => $(`[data-out="${n}"]`), rm = matchMedia('(prefers-reduced-motion: reduce)');
  const { runs, k, bars, motors, top, words } = JSON.parse(fig.dataset.clayBench), v = (P, M) => speed(k, P, M);
  const ac = new AbortController(), { signal } = ac, on = (el, ev, f, o) => el.addEventListener(ev, f, { signal, ...o });
  const field = $('[data-field]'), ring = $('[data-ring]'), stageBox = $('.stage'), canvas = $('.stage canvas'), axes = { bar: $('[data-axis="bar"]'), motor: $('[data-axis="motor"]') };
  const robot = $('[data-robot]'), match = $('[data-act="match"]'), play = $('[data-act="play"]'), lineName = $('[data-line]'), lane = $('[data-lane]'), meet = $('[data-meet]'), spread = $('[data-spread]'), marks = [...fig.querySelectorAll('[data-run]')], bar = { v: $('[data-bar="v"]'), r: $('[data-bar="r"]') };
  const corners = [bars[0], bars.at(-1)].flatMap((P) => [motors[0], motors.at(-1)].map((M) => v(P, M))), lo = Math.min(...corners), hi = Math.max(...corners);
  const map = createMap($('[data-field] canvas'), { k, runs, bars, motors, lo, hi, pad: PAD, lead: LEAD });

  let P = STOPS[0][0], M = STOPS[0][1], R = v(P, M), aim = { P, M, R }, demo = true, T = STOPS.length * LEG - 0.45, running = !rm.matches, bench = null, raf = 0, last = 0, vis = false, dead = false, slow = 0, swing = null, drag = null, tap = null, ratio = 1, said = 0, half = 0; // T: the ring sets out after half a second; half: half the width of the name of the white line
  const near = (a, b, e) => Math.abs(a - b) < e, tested = () => (demo && T % LEG < MOVE ? undefined : runs.find((r) => near(r.bar, P, 0.012) && near(r.motor, M, 2.4) && (demo || (r.bar === aim.P && r.motor === aim.M))));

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
      if (running) T += dt; const n = Math.floor(T / LEG), t = T - n * LEG, a = STOPS[n % STOPS.length], b = STOPS[(n + 1) % STOPS.length], u = smooth(t / MOVE);
      P = lerp(a[0], b[0], u); M = lerp(a[1], b[1], u); R = lerp(v(...a), v(...b), smooth((t - MOVE - WAIT) / FOLLOW));
    } else {
      const q = rm.matches ? 1 : 1 - Math.exp(-dt * (drag ? 26 : 11)); P += (aim.P - P) * q; M += (aim.M - M) * q; if (near(P, aim.P, 1e-3) && near(M, aim.M, 0.1)) { P = aim.P; M = aim.M; }
      if (swing) { swing.t += dt; const u = smooth(swing.t / 1.1); R = lerp(swing.from, v(aim.P, aim.M), u); if (u >= 1) swing = null; aim.R = R; }
    }
    ratio = v(P, M) / R;
  }
  const busy = () => swing || (!demo && (P !== aim.P || M !== aim.M)) || (bench && (Math.abs(bench.stage.user.vaz) + Math.abs(bench.stage.user.vel) > 0.002));
  const num = (s) => { const q = String(s); return q.includes('.') ? q : `${q}.0`; }, put = (el, s) => { if (el.textContent !== s) el.textContent = s; };

  function show(now) {
    const s = v(P, M), pc = (x) => `${((x / top) * 100).toFixed(3)}%`, r = tested();
    map.draw(R); ring.style.transform = `translate(${map.x(P).toFixed(2)}px, ${map.y(M).toFixed(2)}px)`; lineName.style.left = `${clamp(map.top(R) * map.width, half, Math.max(half, map.width + PAD - half)).toFixed(1)}px`;
    bar.v.style.width = meet.style.left = pc(s); bar.r.style.width = pc(R); robot.value = R.toFixed(2);
    fig.classList.toggle('is-tested', !!r); if (r) { const q = r.seconds.map((t) => LENGTH / t), a = Math.min(...q); marks.forEach((el, i) => { el.style.left = pc(q[i]); }); spread.style.left = pc(a); spread.style.width = pc(Math.max(...q) - a); }
    if (!now && last - said < 90) return; said = last; // numbers change at most eleven times a second
    put(out('v'), words.unit.replace('%', s.toFixed(1))); put(out('r'), words.unit.replace('%', R.toFixed(1))); put(out('x'), `${ratio.toFixed(2)}×`); put(out('state'), ratio > 1.05 ? words.wide : ratio < 0.95 ? words.thin : words.even);
    const brief = demo && running && T >= STOPS.length * LEG; // a setting stands too short to read its three times as well: they are there when the visitor pauses or takes over
    put(out('at'), words.setting.replace('%', P.toFixed(2)).replace('%', Math.round(M))); put(out('runs'), brief ? '' : r ? words.tested.replace('%', num(r.seconds[0])).replace('%', num(r.seconds[1])).replace('%', num(r.seconds[2])) : demo && T % LEG < MOVE ? '' : words.between); // nothing is claimed while the ring is on its way
    for (const [n, x] of [['bar', P.toFixed(2)], ['motor', String(Math.round(M))]]) { const el = axes[n]; if (el.value !== x) el.value = x; el.setAttribute('aria-valuetext', `${out('at').textContent} ${words.v}: ${out('v').textContent}`); }
    robot.setAttribute('aria-valuetext', `${out('r').textContent}. ${words.x}: ${out('x').textContent}, ${out('state').textContent}`);
  }
  function tagLane() { const [x, y] = bench.place(25, -8); lane.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; lane.classList.toggle('is-on', ratio < 3); } // names the lane beside its near edge
  function frame(now) {
    raf = 0; if (!vis || dead) { last = 0; return; }
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; if (last && now - last > 30) slow += 1; else slow = Math.max(0, slow - 0.5); last = now;
    advance(dt); const more = running || busy() || drag; show(!more || !running);
    if (bench) { if (running) bench.advance(dt, R, ratio); else bench.fill(ratio); bench.frame(dt); tagLane(); if (slow > 40) { slow = 0; bench.stage.calmer(); } }
    if (more) kick(); else last = 0; // the next frame starts a new count
  }
  const kick = () => { if (!raf && vis && !dead) raf = requestAnimationFrame(frame); };
  const label = () => { play.textContent = running ? words.pause : words.play; };
  function size() { const b = field.getBoundingClientRect(); map.resize(b.width, b.height); half = lineName.offsetWidth / 2; if (bench) { const s = stageBox.getBoundingClientRect(); bench.stage.resize(s.width, s.height); } show(true); kick(); }

  async function load() {
    try {
      const { createBench } = await import('./scene.js'); if (dead) return;
      const phone = matchMedia('(max-width: 40rem)').matches; bench = createBench(canvas, { dpr: phone ? 1.75 : 2, shadow: phone ? 1024 : 2048 });
      const s = stageBox.getBoundingClientRect(); bench.stage.resize(s.width, s.height); bench.fill(ratio); await bench.warm(); if (dead) { bench.dispose(); return; }
      fig.classList.add('is-live'); kick();
    } catch (e) { bench = null; fig.classList.add('is-flat'); console.warn('clay bench:', e); } // the map and the bars work without it
    fig.clayBench = { bench, get now() { return { P, M, R, ratio, v: v(P, M), T, demo, running }; }, set(p, m, r) { take(); swing = null; aim = { P: p, M: m, R: r }; P = p; M = m; R = r; advance(0); }, run(seconds) { for (let i = 0; i < seconds * 60; i++) { advance(1 / 60); bench.advance(1 / 60, R, ratio); } show(true); kick(); }, stop() { running = false; cancelAnimationFrame(raf); raf = 0; }, draw() { show(true); bench.frame(0.016); tagLane(); } }; // used by the screenshot tests
  }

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
  let turn = null; on(canvas, 'pointerdown', (e) => { if (!bench || e.button) return; canvas.setPointerCapture(e.pointerId); turn = [e.clientX, e.clientY]; bench.stage.user.held = true; });
  on(canvas, 'pointermove', (e) => { if (!turn) return; const u = bench.stage.user, dx = e.clientX - turn[0], dy = e.clientY - turn[1]; u.az -= dx * 0.006; u.el += dy * 0.004; u.vaz = -dx * 0.12; u.vel = dy * 0.08; turn = [e.clientX, e.clientY]; kick(); });
  const rest = () => { if (!turn) return; turn = null; bench.stage.user.held = false; kick(); }; on(canvas, 'pointerup', rest); on(canvas, 'pointercancel', rest);

  const io = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { io.disconnect(); load(); } }, { rootMargin: '500px 0px' }); io.observe(fig);
  const seen = new IntersectionObserver((l) => { const e = l[l.length - 1]; vis = e.isIntersecting; last = 0; kick(); }, { rootMargin: '40px 0px' }); seen.observe(fig);
  const ro = new ResizeObserver(size); ro.observe(field); ro.observe(stageBox); on(document, 'visibilitychange', () => { last = 0; });
  label(); size(); fig.classList.add('is-ready');
  return () => { dead = true; ac.abort(); io.disconnect(); seen.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); bench?.dispose(); };
}
