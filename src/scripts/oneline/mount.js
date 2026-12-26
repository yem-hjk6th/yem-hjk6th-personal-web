// Clock, buttons, readouts and the point under the hand. The 3D scene comes with the first look at the figure; the route is computed on the spot.
import { lerp } from '../printcell/pack.js';
import { dipper, reserve, run } from '../stairbuild/figure.js';
import { away } from './route.js';
import { camera, headAt, HOLD, lit, OPEN, plan } from './course.js';
import { createNet } from './net.js';
import { createHand } from './hand.js';
import points from './points.json';

const START = 243, TAKE = 26, TAP = 36; // the point that walks by itself; px: how near a mouse and a finger must come to a point
export function mountOneLine(fig) {
  const $ = (s) => fig.querySelector(s), out = (k) => $(`[data-out="${k}"]`), rm = matchMedia('(prefers-reduced-motion: reduce)'), W = JSON.parse(fig.dataset.words), box = $('.stage'), canvas = $('.stage canvas'), grip = $('.grip'), play = $('[data-act="play"]'), slide = $('[data-act="time"]'), back = $('[data-act="back"]'), views = [...fig.querySelectorAll('[data-view]')], dip = dipper(canvas);
  const home = Float64Array.from(points, (v) => v / 1e4), n = home.length / 2, P = home.slice(), net = createNet(P), way = new Float32Array(2 * n), big = new Float32Array(n);
  let C = null, H = null, S = null, mode = 'line', T = -OPEN, playing = !rm.matches, rest = 0, last = '', said = '', compact = false, first = null, pull = null, tap = null, over = -1, slip = [0, 0], moving = false;
  const step = () => (mode === 'move' ? 'move' : T >= 0 && T < C.tangle ? 'untangle' : 'line'), span = () => (step() === 'untangle' ? [0, C.tangle] : [C.tangle, C.total]);
  const label = () => { play.textContent = playing ? W.pause : W.play; };

  // ---- the net at a time of the film
  let shown = -1; // time inside the untangling that the net has now; -1: the finished line
  function walk(order) { let s = 0; const m = new Map(order.map((a, i) => { const b = order[(i + 1) % n], r = [s, s += away(P, a, b)]; return [`${a} ${b}`, r]; })); for (let k = 0; k < n; k++) { const a = net.ends[4 * k], b = net.ends[4 * k + 2], f = m.get(`${a} ${b}`), g = m.get(`${b} ${a}`); way[2 * k] = f ? f[0] : g[1]; way[2 * k + 1] = f ? f[1] : g[0]; } return s; }
  const spot = (s) => { if (s < 0) return null; s = Math.min(s, C.l1 - 1e-6); for (let i = 0; ; i++) { const a = C.last[i], b = C.last[(i + 1) % n], d = away(P, a, b); if (s <= d) { const u = s / d; return [P[2 * a] + (P[2 * b] - P[2 * a]) * u, P[2 * a + 1] + (P[2 * b + 1] - P[2 * a + 1]) * u]; } s -= d; } }; // the place at a distance along the finished line
  function finish() { P.set(home); net.quiet = false; net.set(C.last); walk(C.last); shown = -1; }
  function film() {
    if (step() === 'line') { if (shown !== -1) finish(); return; } if (shown < 0 || T < shown) { P.set(home); net.quiet = false; net.set(C.first); C.moves.forEach((m) => net.push(...m)); } net.run(T); shown = T;
  }
  function say(force) {
    const s = step(), hand = s === 'move', count = hand ? H.count : net.count, note = T < 0 && s === 'line' ? W.steps.line.start : s === 'untangle' ? (T < HOLD ? W.steps.untangle.start : net.count || net.done < C.moves.length ? W.steps.untangle.text : W.steps.untangle.end) : W.steps[s].text, [a, b] = span(), at = Math.max(0, Math.round((1000 * (T - a)) / (b - a)));
    if (!hand && +slide.value !== at) slide.value = at;
    const k = [s, count, Math.round((100 * net.long) / C.l0), H.fresh, note, dip.step].join('|'); if (k === said && !force) return; said = k;
    views.forEach((v) => v.setAttribute('aria-pressed', String(v.dataset.view === (dip.step || s)))); fig.dataset.now = dip.step || s; out('cross').textContent = count; if (s === 'untangle') out('long').textContent = `${Math.round((100 * net.long) / C.l0)}%`; if (hand) out('fresh').textContent = H.fresh; out('note').textContent = note; slide.setAttribute('aria-valuetext', `${count} ${W.crossings.toLowerCase()}`);
  }
  function aim() {
    const v = S.view, el = compact ? [1.02, 1.16, 1.22] : [0.88, 1.06, 1.1], az = -Math.PI / 2 + (compact ? 0.2 : 0.44); if (mode === 'move') { v.el = el[2]; v.az = az; return; } const [up, turn] = camera(C, T); v.el = lerp(el[0], el[1], up); v.az = az + turn;
  }
  function ring(dt) { // the ring around the point that can be moved; it glides to the next one
    moving = false; const hand = mode === 'move'; for (let p = 0; p < n; p++) { const to = !hand ? 0 : p === H.p ? 1 : p === over ? 0.6 : 0; if (big[p] !== to) { big[p] = Math.abs(to - big[p]) < 0.02 || !dt ? to : big[p] + (to - big[p]) * (1 - Math.exp(-dt * 14)); moving = true; } }
    if (!hand) return; const q = dt ? Math.exp(-dt * 13) : 0; slip = slip.map((v) => (Math.abs(v) < 0.3 ? 0 : v * q)); if (slip[0] || slip[1]) moving = true;
  }
  function draw(dt) {
    if (mode !== 'move') film(); const line = step() === 'line', t = Math.max(0, T - C.tangle); ring(dt); S.shine(line ? headAt(t, C.l1) : -1, line ? lit(t) : 0, line && spot(headAt(t, C.l1))); S.put(net, line ? way : null, big, mode === 'move' ? H.tint : null); aim(); S.frame(dt);
    if (mode === 'move') { const [x, y] = S.project(P[2 * H.p], P[2 * H.p + 1]); grip.style.transform = `translate(${(x + slip[0]).toFixed(1)}px,${(y + slip[1]).toFixed(1)}px) translate(-50%,-50%)`; }
  }
  function tick(dt) {
    dip.tick(dt); let busy = false; if (mode === 'move') busy = !dip.step && H.tick(dt, playing);
    else if (playing && !dip.step) { const was = T, end = T < 0 ? 0 : C.total; T += dt; if (T >= end) { T = Math.max(was, end - 1e-4); dip.go(() => { T = 0; }, 'untangle'); } }
    say(); const a = S.stage.user, now = [T, mode, a.az.toFixed(5), a.el.toFixed(5), dip.busy, over].join(); rest = now === last && !busy && !moving ? rest + dt : 0; last = now; if (rest < 1.2) draw(dt);
  }
  const enter = (own) => { mode = 'move'; H.reset(own); slip = [0, 0]; over = -1; };
  function go(k) {
    const jump = () => { if (k === 'move') enter(rm.matches); else { if (mode === 'move') { mode = 'line'; shown = -2; } T = k === 'line' ? C.tangle : rm.matches ? C.tangle - 0.01 : 0; } Object.assign(S.stage.user, { az: 0, el: 0, vaz: 0, vel: 0 }); };
    playing = !rm.matches; label(); if (rm.matches) { jump(); say(true); draw(0); } else dip.go(jump, k); say(true); rest = 0; live.kick();
  }

  // ---- the hand
  const spotOf = (e) => { const b = box.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  const nearest = ([x, y], far) => { let q = -1, best = far; for (let p = 0; p < n; p++) { const [a, b] = S.project(P[2 * p], P[2 * p + 1]), d = Math.hypot(a - x, b - y); if (d < best) { best = d; q = p; } } return q; };
  function pick(p) { if (p !== H.p) { const [a, b] = S.project(P[2 * H.p], P[2 * H.p + 1]), [c, d] = S.project(P[2 * p], P[2 * p + 1]); slip = [slip[0] + a - c, slip[1] + b - d]; } H.take(p); playing = false; label(); rest = 0; live.kick(); }

  const live = run(fig, {
    make: async (phone) => { C ??= plan(home); H ??= createHand(P, net, home, C.last, START); const { createRouteScene } = await import('./scene.js'); return createRouteScene(canvas, { dpr: phone ? 1.75 : 2, shadow: phone ? 1536 : 2560 }, n); },
    ready(s) {
      S = s; if (rm.matches) T = C.tangle; S.layout(compact); finish(); label(); say(true); draw(0);
      fig.route = {
        scene: S, net, plan: C, hand: H, get T() { return T; }, get playing() { return playing; }, play() { playing = true; label(); live.kick(); }, pause() { playing = false; dip.off(); label(); }, advance(dt) { rest = 0; for (let t = dt; t > 1e-6; t -= 1 / 60) tick(Math.min(1 / 60, t)); },
        step(dt) { const was = playing; playing = true; this.advance(dt); playing = was; }, // the film goes on by dt although it is paused
        /** a picture of its own: the film at t seconds of a view, or point p moved to (x, y) */
        at({ view = 'line', t = 0, az = 0, el = 0, p = null, x = null, y = null } = {}) {
          playing = false; dip.off(); if (view === 'move') { if (mode !== 'move') enter(true); if (p !== null) H.take(p); if (x !== null) H.to(x, y); for (let i = 0; i < 150; i++) H.tick(1 / 60, false); H.look(); } else { if (mode === 'move') { mode = 'line'; shown = -2; } T = view === 'start' ? -OPEN : view === 'line' ? C.tangle + t : t; }
          Object.assign(S.stage.user, { az, el, vaz: 0, vel: 0 }); label(); draw(0); say(true); return T;
        },
      };
      if (first) { const f = first; first = null; f(); }
    },
    tick, size() { compact = getComputedStyle(out('note')).position !== 'absolute'; S?.layout(compact); rest = 0; reserve(out('note'), [W.steps.line.start, W.steps.line.text, W.steps.untangle.start, W.steps.untangle.text, W.steps.untangle.end, W.steps.move.text]); }, grab() { rest = 0; },
  });
  const act = (f) => (...a) => { if (S) f(...a); else first = () => f(...a); }, at = (e) => { const [x, y] = spotOf(e), g = S.under(x + pull[0], y + pull[1]); if (g) { H.to(...g); rest = 0; live.kick(); } };
  live.on(play, 'click', act(() => { playing = !playing; if (mode === 'move' && playing) H.walk(); label(); rest = 0; live.kick(); }));
  live.on(slide, 'input', act(() => { if (mode === 'move') return; const [a, b] = span(); playing = false; dip.off(); T = Math.min(a + (slide.value / 1000) * (b - a), b - 1e-3); label(); rest = 0; live.kick(); }));
  live.on(back, 'click', act(() => { const f = () => enter(true); playing = false; label(); if (rm.matches) { f(); draw(0); } else dip.go(f, 'move'); rest = 0; live.kick(); }));
  views.forEach((b) => live.on(b, 'click', act(() => go(b.dataset.view)))); live.on(document, 'visibilitychange', () => { rest = 0; live.kick(); });
  live.on(box, 'pointerdown', (e) => { // before the canvas hears of it: a mouse takes the nearest point, a finger the one in the ring; everything else turns the view
    if (mode !== 'move' || !S || dip.busy || e.button) return; const on = grip.contains(e.target), here = spotOf(e), q = e.pointerType === 'mouse' ? nearest(here, TAKE) : -1; tap = null;
    if (q < 0 && !on) { if (e.pointerType !== 'mouse') tap = here; return; } e.stopPropagation(); e.preventDefault(); pick(q < 0 ? H.p : q); grip.focus({ preventScroll: true, focusVisible: false }); const [x, y] = S.project(P[2 * H.p], P[2 * H.p + 1]); pull = [x - here[0], y - here[1]]; box.setPointerCapture(e.pointerId); fig.classList.add('is-held');
  }, { capture: true });
  live.on(box, 'pointermove', (e) => { if (!S || mode !== 'move') return; if (pull) return at(e); if (e.pointerType !== 'mouse' || e.buttons) return; const q = nearest(spotOf(e), TAKE); if (q !== over) { over = q; box.classList.toggle('is-near', q >= 0); live.kick(); } });
  live.on(box, 'pointerleave', () => { over = -1; box.classList.remove('is-near'); });
  live.on(box, 'pointerup', (e) => { if (tap && S && mode === 'move') { const here = spotOf(e); if (Math.hypot(here[0] - tap[0], here[1] - tap[1]) < 10) { const q = nearest(here, TAP); if (q >= 0) pick(q); } } tap = null; });
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) live.on(box, k, () => { pull = null; fig.classList.remove('is-held'); });
  live.on(grip, 'keydown', act((e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); const p = H.next(); return pick(p); } const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!d) return; e.preventDefault(); // along the edges of the picture
    const k = e.shiftKey ? 1 : 0.25, a = S.view.az + S.stage.user.az, g = H.goal ?? [P[2 * H.p], P[2 * H.p + 1]]; pick(H.p); H.to(g[0] + k * (-Math.sin(a) * d[0] - Math.cos(a) * d[1]), g[1] + k * (Math.cos(a) * d[0] - Math.sin(a) * d[1]));
  }));
  return live.stop;
}
