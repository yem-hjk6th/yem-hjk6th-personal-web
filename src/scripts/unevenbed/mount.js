// Clock, buttons, sliders, numbers and words of the uneven bed. The 3D scene comes with the first look at the figure.
// The story goes on by itself; a step that the visitor chose plays once and rests. A jump goes through black and nothing runs backward.
import { clamp, smooth } from '../printcell/pack.js';
import { dipper, reserve, run, speaker } from '../stairbuild/figure.js';
import { CORNERS, COURSE as C, GAPS, HIGH, LENGTH, LOW, PINS, STEPS, swing, TIMES, TOUCH, TOUCHES, touching } from './course.js';

const FLIGHT = 1.1, SWING = 0.9; // s: a flight of the view, the path bends to the other program

export function mountUnevenBed(fig) {
  const $ = (s) => fig.querySelector(s), out = (k) => $(`[data-out="${k}"]`), rm = matchMedia('(prefers-reduced-motion: reduce)'), W = JSON.parse(fig.dataset.words), canvas = $('.stage canvas'), dip = dipper(canvas), play = $('[data-act="play"]'), bars = Object.fromEntries(['times', 'touch', 'path'].map((k) => [k, $(`[data-act="${k}"]`)])), chart = $('.chart');
  const views = [...fig.querySelectorAll('[data-view]')], tags = [...fig.querySelectorAll('.tag')], tell = speaker([out('name'), out('what'), out('note')]), seen = tags.map(() => 0);
  let S = null, T = 0, playing = !rm.matches, goal = null, stopped = false, own = { times: null, s: null }, B = null, shown = '', wanted = ['', '', ''], said = '', w = 0, h = 0, last = '', rest = 0, first = null, mouse = null, picked = -1, tap = null, now = null, least = 0; // least: the visitor went to this touch, so the pins up to it stand already
  const busy = () => playing || goal !== null || dip.step !== '', label = () => { play.textContent = busy() ? W.pause : W.play; }, dim = () => (canvas.style.opacity === '' ? 1 : Number(canvas.style.opacity));
  const mm = (v) => `${v.toFixed(2)}\u00a0mm`, pair = (id) => id === 'flat' || id === 'follow', fill = (t, ...v) => v.reduce((s, x) => s.replace('%', x), t);

  function moment() { // the picture by the clock, and what the visitor set by hand
    const o = C.at(T); if (own.times !== null && o.id === 'bed') { o.times = own.times; o.tool = 1; } if (pair(o.id)) { if (own.s !== null) { o.s = own.s; o.path = 1; o.pins = 0; } if (B !== null) o.follow = smooth(B); } if (o.id !== 'touch') least = 0; o.least = least; return o;
  }

  // ---- words: what they say is true for the picture above them
  function say() {
    const id = dip.step || now.id, to = dip.step !== '', n = now.touch >= 0 && !to ? touching(now.touch).count : 0, big = to ? TIMES : now.times, g = S.at.gap, v = W.steps[id], flat = big < 1.5;
    const story = playing || to, run = busy(), what = id === 'bed' ? (flat ? W.true_size : fill(W.enlarged, Math.round(big))) : id === 'touch' ? (run ? W.paper : n ? fill(W.above, mm(TOUCH[n - 1].z - LOW)) : W.none) : fill(W.swing, mm(swing(to ? (id === 'follow' ? 1 : 0) : now.follow)));
    wanted = [id === 'touch' && (n || run) ? fill(W.touch, n || 1, TOUCH.length) : v.name, what, story ? W.playing : id === 'bed' ? (flat ? W.true_text : fill(v.text, Math.round(big))) : v.text]; // while the story goes on, one sentence stands below it; the whole text comes with a pause or a choice
    const mark = `${id} ${story} ${run} ${n} ${Math.round(big)} ${now.s.toFixed(0)} ${g.toFixed(2)}`; if (mark === said) return; said = mark; if (fig.dataset.now !== id) { fig.dataset.now = id; views.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === id))); }
    if (id === 'bed') { bars.times.value = String(Math.round(big)); bars.times.setAttribute('aria-valuetext', flat ? W.true_size : fill(W.enlarged, Math.round(big))); }
    if (id === 'touch') { if (Number(bars.touch.value) !== n) bars.touch.value = String(n); bars.touch.setAttribute('aria-valuetext', fill(W.touch, n, TOUCH.length)); }
    if (pair(id)) { const u = to ? 0 : now.s / LENGTH; bars.path.value = String(Math.round(u * LENGTH)); bars.path.setAttribute('aria-valuetext', `${(now.s / 1000).toFixed(2)} m, ${W.gap} ${mm(g)}`); chart.style.setProperty('--u', (u * 100).toFixed(2)); const G = (k) => ((GAPS[k].at(now.s) - GAPS.low) / (GAPS.high - GAPS.low)) * 100; chart.style.setProperty('--a', G('flat').toFixed(2)); chart.style.setProperty('--b', G('bed').toFixed(2)); }
  }
  const words = (dt, all = rm.matches) => tell(wanted, all ? Infinity : dt);

  // ---- numbers in the picture
  const boxes = tags.map(() => [0, 0, 0, 0]), meet = (a, b) => Math.abs(2 * (a[0] - b[0]) + a[2] - b[2]) < a[2] + b[2] + 16 && Math.abs(2 * (a[1] - b[1]) + a[3] - b[3]) < a[3] + b[3] + 14;
  function tag(i, p, text, on, [dx, dy], dt, clear = -1) { // clear: number of the tag that comes first where both would stand on one spot
    const e = tags[i], q = p && S.project(p), inside = q && q[2] && q[0] > 4 && q[0] < w - 4 && q[1] > 4 && q[1] < h - 4; if (inside) { const a = e.offsetWidth, b = e.offsetHeight; boxes[i] = [clamp(q[0] + dx * a, 6, w - a - 6), clamp(q[1] + dy * b, 6, h - b - 6), a, b]; }
    const to = on && inside && !(clear >= 0 && seen[clear] > 0 && meet(boxes[i], boxes[clear])) ? 1 : 0; if (text && e.textContent !== text && (to || !seen[i])) e.textContent = text;
    seen[i] = dt ? seen[i] + clamp(to - seen[i], -dt / 0.2, dt / 0.25) : to; e.style.opacity = (seen[i] * dim()).toFixed(2); if (inside && seen[i] >= 0.01) e.style.transform = `translate(${boxes[i][0].toFixed(1)}px,${boxes[i][1].toFixed(1)}px)`;
  }
  const PLACE = [[-1.1, -0.5], [0.1, -0.5], [0.1, -0.5]]; // beside the edges at the first three corners of the path: left, front, right
  const top = PINS.findIndex((p) => p.z === HIGH), low = PINS.findIndex((p) => p.z === LOW);
  function numbers(dt) {
    const o = now, still = o.id === 'bed' && o.times > 1.5 && !dip.step, i = picked >= 0 && !pair(o.id) ? picked : -1, name = (k) => (k === low ? '0\u00a0mm' : mm(S.reading(k) - LOW)) + (PINS[k].tape ? `, ${W.tape}` : k === top ? `, ${W.highest}` : k === low ? `, ${W.lowest}` : '');
    const on = pair(o.id) && !dip.step; if (on) tag(0, S.at.tip.clone().lerp(S.at.foot, 0.62), mm(S.at.gap), o.path > 0.9, [0.14, -0.5], dt);
    PLACE.forEach((d, k) => { const c = S.corner[k]; tag(3 + k, on ? c.tip.clone().lerp(c.foot, 0.62) : null, on ? mm(c.gap) : '', on && c.on > 0.9, d, dt, 0); }); if (pair(o.id)) { for (const k of on ? [1, 2] : [0, 1, 2]) tag(k, null, '', false, [0, 0], dt); return; }
    tag(0, S.head(top).clone(), name(top), still && i !== top, [0.09, -0.62], dt); tag(1, S.head(low).clone(), name(low), still && i !== low, [-1.1, -0.5], dt); tag(2, i >= 0 ? S.head(i).clone() : null, i >= 0 ? name(i) : '', i >= 0, [0.09, -0.62], dt); S.mark(i);
  }

  // ---- picture
  function draw(dt) { now = moment(); now.quiet = !busy(); const view = now.id; if (view !== shown) { const u = S.stage.user, near = pair(view) && pair(shown); if (!near) { if (shown && dt) S.stage.leave(FLIGHT); u.az = u.el = u.vaz = u.vel = 0; } shown = view; } S.frame(dt, now, view, pair(view) ? 0 : -0.07 + 0.24 * (Math.min(T, C.from.flat) / C.from.flat)); say(); numbers(dt); }
  const put = () => { shown = ''; S.settle(); S.stage.leave(1e-4); draw(1e-3); draw(1e-3); numbers(0); };
  function cut(change, step) { const set = () => { change(); put(); label(); rest = 0; }; if (rm.matches) set(); else dip.go(set, step); label(); live.kick(); } // through black
  function tick(dt) {
    dip.tick(dt); const u = S.stage.user;
    if ((playing || goal !== null) && !dip.busy) { T += dt; if (goal !== null && T >= goal) { T = goal; goal = null; label(); } else if (T >= C.total) { T = C.total; if (!u.held) cut(() => { T = 0; own = { times: null, s: null }; B = null; }, 'bed'); } }
    if (B !== null) { const to = C.step(T) === 'follow' ? 1 : 0; if (!stopped) B = rm.matches ? to : B + clamp(to - B, -dt / SWING, dt / SWING); }
    if (mouse) { const n = pair(C.step(T)) ? -1 : S.nearest(...mouse, 22); mouse = null; canvas.style.cursor = n < 0 ? '' : 'pointer'; if (n !== picked) picked = n; }
    const fly = S.stage.blending, k = [T.toFixed(4), own.times, own.s, B, picked, seen.map((v) => v.toFixed(2)), dim(), dip.step, w, h, u.az.toFixed(5), u.el.toFixed(5)].join(); rest = k === last && !(fly && !stopped) ? rest + dt : 0; last = k; if (rest < 0.3) draw(stopped && fly ? 1e-6 : dt); words(dt); // a picture that rests is not drawn again
  }

  // ---- choices of the visitor
  const calm = () => { playing = stopped = false; goal = null; dip.stop(); };
  function step(id) {
    const was = C.step(T); calm(); picked = -1;
    if (pair(id) && pair(was) && id !== was) { // the same place under the other program, once the numbers at the corners stand
      const o = moment(); if (own.s === null && id === 'follow' && T >= C.rest.flat - 0.05 && !rm.matches) { T = C.from.follow; goal = C.rest.follow; label(); live.kick(); return; }
      if (own.s !== null || (o.path === 1 && o.s > CORNERS[2] + 30)) { own.s = o.s; B ??= clamp(o.follow); T = C.rest[id]; label(); rest = 0; live.kick(); return; }
    }
    if (id === 'flat' && was === 'touch' && T >= C.rest.touch - 0.05 && !rm.matches) { T = C.from.flat; goal = C.rest.flat; own = { times: null, s: null }; B = null; label(); live.kick(); return; }
    cut(() => { own = { times: null, s: null }; B = null; least = 0; T = rm.matches ? C.rest[id] : C.from[id]; if (!rm.matches) goal = C.rest[id]; }, id);
  }

  const live = run(fig, {
    patient: true,
    make: async (phone) => { const { createBedScene } = await import('./scene.js'); return createBedScene(canvas, { dpr: phone ? 1.75 : 2, least: 1.6, shadow: phone ? 1536 : 2048 }); },
    ready(s) {
      S = s; S.resize(...S.stage.size); label(); put(); words(0, true);
      fig.unevenBed = {
        get scene() { return S; }, course: C, get T() { return T; }, get step() { return C.step(T); }, get playing() { return busy(); }, get gap() { return S.at.gap; }, play() { calm(); playing = true; label(); live.kick(); }, pause() { calm(); stopped = true; label(); }, advance(dt) { rest = 0; for (let t = dt; t > 1e-6; t -= 0.05) tick(Math.min(0.05, t)); },
        at({ view = 'bed', times = null, touch, s: place = null, time, az = 0, el = 0, pin = -1 } = {}) { calm(); dip.off(); own = { times, s: place }; B = null; least = 0; T = time ?? (view === 'bed' ? 0 : view === 'touch' && touch !== undefined ? C.from.touch + C.lead + TOUCHES.down[Math.max(0, touch - 1)] + 0.05 : C.rest[view]); picked = pin; put(); Object.assign(S.stage.user, { az, el, vaz: 0, vel: 0 }); draw(1e-3); numbers(0); words(0, true); label(); rest = 0; live.kick(); return T; },
      };
      if (first) { const f = first; first = null; f(); }
    },
    tick, size(a, b) { w = a; h = b; S?.resize(a, b); rest = 0; reserve(out('note'), [W.playing, ...STEPS.map((k) => fill(W.steps[k].text, TIMES)), W.true_text]); }, grab() { rest = 0; stopped = false; dip.stop(); label(); },
  });
  const act = (f) => (...a) => { if (S) f(...a); else first = () => f(...a); };
  live.on(play, 'click', act(() => {
    if (busy()) { calm(); stopped = true; } else { const id = C.step(T), mine = own.s !== null || own.times !== null, was = stopped; calm(); playing = true; own = { times: null, s: null }; if (mine) { cut(() => { B = null; T = C.from[id]; }, id); } else { B = null; if (!was && Math.abs(T - C.rest[id]) < 0.02) T = id === 'follow' ? C.total : T; } } label(); rest = 0; live.kick();
  }));
  views.forEach((b) => live.on(b, 'click', act(() => step(b.dataset.view))));
  live.on(bars.times, 'input', act(() => { calm(); T = Math.min(T, C.rest.bed); own.times = Math.max(1, Number(bars.times.value)); label(); rest = 0; live.kick(); }));
  live.on(bars.touch, 'input', act(() => { const n = Number(bars.touch.value); calm(); least = n; T = C.from.touch + (n ? C.lead + TOUCHES.down[n - 1] + 0.19 * TOUCHES.beat[n - 1] /* the nozzle stands on the paper: later than 0.78, before 0.8 of its time */ + (n === TOUCH.length ? 9 : 0) : 0); T = Math.min(T, C.rest.touch); label(); rest = 0; live.kick(); }));
  live.on(bars.path, 'input', act(() => { const o = moment(); calm(); const id = C.step(T); if (!pair(id)) return; B ??= o.follow > 0.5 ? 1 : 0; T = C.rest[id]; own.s = Number(bars.path.value); label(); rest = 0; live.kick(); }));
  const spot = (e) => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  live.on(canvas, 'pointermove', (e) => { if (!S || e.pointerType !== 'mouse' || e.buttons) return; mouse = spot(e); rest = 0; live.kick(); });
  live.on(canvas, 'pointerleave', () => { if (picked >= 0) { picked = -1; rest = 0; live.kick(); } });
  live.on(canvas, 'pointerdown', (e) => { tap = [e.clientX, e.clientY]; });
  live.on(canvas, 'pointerup', (e) => { if (!S || !tap || e.pointerType === 'mouse' || Math.hypot(e.clientX - tap[0], e.clientY - tap[1]) > 6) return; picked = pair(C.step(T)) ? -1 : S.nearest(...spot(e), 34); rest = 0; live.kick(); });
  live.on(document, 'visibilitychange', () => { rest = 0; live.kick(); });
  return live.stop;
}
