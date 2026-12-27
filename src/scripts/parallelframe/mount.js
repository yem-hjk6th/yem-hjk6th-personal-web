// Clock, steps, slider and names of the building that puts itself together.
import { clamp, lerp } from '../printcell/pack.js';
import { dipper, names, reserve, run } from '../stairbuild/figure.js';
import { START, STEPS, TOTAL } from './steps.js';

const ORDER = Object.keys(STEPS), ease = (u) => u * u * u * (u * (6 * u - 15) + 10);
// name -> [point on the part in its place (feet), side, shown from (s after the step begins), shift down as a share of the height, true: only while the figure stands still, since a step is too short to read it]
const TAGS = {
  cores: { core: [[26, -29.2, 66], 1, 1.6, -0.06, true], lift: [[16.5, -74.3, 60], 1, 1.6, -0.16, true], column: [[-45, -30, 40], -1, 1.6, 0.1, true] },
  floors: { beam: [[-46.5, -44, 27], -1, 0.9, 0.12, true], floor: [[38, -72, 52], 1, 1.5, -0.2, true] },
  bar: { bar: [[-47.8, -50, 43], -1, 0.3, 0.14, true], tourists: [[30, -52, 66], 1, 0.3, -0.16], commuters: [[30, 0, 77], 1, 0.6, -0.18], residents: [[44, 72, 88], 1, 0.9, -0.02] },
  stairs: { show: [[-26, -72, 20], -1, 0.3, 0.05], egress: [[32.8, -23.6, 58.2], 1, 0.7, -0.12] },
  facade: { bamboo: [[-45.8, -45, 44], -1, 1.1, -0.05, true], attic: [[-30, -75, 66], -1, 0.8, 0.06, true] },
};
const STILL = { cores: STEPS.floors - 0.02, floors: STEPS.bar - 0.05, bar: START, stairs: STEPS.facade - 0.02, facade: TOTAL }; // the moment that explains a step when the figure does not play

export function mountParallelFrame(fig) {
  const $ = (s) => fig.querySelector(s), rm = matchMedia('(prefers-reduced-motion: reduce)'), W = JSON.parse(fig.dataset.words), play = $('[data-act="play"]'), pills = [...fig.querySelectorAll('[data-step]')], note = $('[data-out="note"]'), range = $('input[type="range"]'), tags = names(fig, [0.2, 0.83]), dip = dipper($('.stage canvas'));
  let S = null, T = START, playing = !rm.matches, wait = 0.1, seek = null, goal = null, step = '', ids = '', calm = 0, w = 0, h = 0, small = false, first = null;
  const stepAt = () => ORDER.findLast((k) => T >= STEPS[k]), label = () => { play.textContent = playing ? W.pause : W.play; };
  const back = (to, k) => dip.go(() => { T = to; seek = goal = null; wait = 0; const u = S.stage.user; if (!u.held) u.az = u.el = u.vaz = u.vel = 0; }, k); // back in time: through black
  function mark(force) { const k = dip.step || seek?.step || stepAt(), l = Object.keys(TAGS[k]).filter((id) => !playing || !TAGS[k][id][4]); if (ids !== k + l) { ids = k + l; tags.set(l.map((id) => ({ id, text: W.parts[id] }))); } if (k === step && !force) return; step = k; pills.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.step === k))); note.textContent = W.steps[k].text; range.setAttribute('aria-valuetext', W.steps[k].name); }
  function show(k) { // a step from its start; when the figure is paused, the picture that explains it
    goal = null; dip.off(); if (!playing) { seek = null; T = STILL[k]; const u = S.stage.user; u.az = u.el = 0; mark(); draw(0, true); return; }
    const to = STEPS[k]; if (to < T - 0.6 || rm.matches) back(to, k); else { wait = 0; seek = { from: T, to, t: 0, s: clamp(0.4 + (to - T) * 0.1, 0.5, 1.2), step: k }; }
  }
  function draw(dt, still) {
    S.draw(dt, T, !playing && T === STILL.cores); if (goal === null) range.value = String((T / TOTAL) * 1000);
    const pts = {}, t = T - STEPS[step]; for (const [id, [q, side, after, dy]] of Object.entries(TAGS[step])) { const p = S.project(q); pts[id] = { ...p, side, dy, on: !seek && !dip.busy && t > after && p.x > 0 && p.x < w && p.y > 0 && p.y < h }; } tags.place(pts, still ? 0 : dt, w, h, small, Math.abs(S.stage.user.az) > 0.2);
  }
  function tick(dt) {
    dip.tick(dt); const u = S.stage.user;
    if (seek) { seek.t = Math.min(1, seek.t + dt / seek.s); T = lerp(seek.from, seek.to, ease(seek.t)); if (seek.t >= 1) seek = null; } else if (goal !== null) { T += (goal - T) * (1 - Math.exp(-dt * 11)); if (Math.abs(goal - T) < 0.01) { T = goal; goal = null; } } else if (playing && !dip.step && (wait -= dt) < 0) { T = Math.min(TOTAL, T + dt); if (T >= TOTAL) { back(0, ORDER[0]); } }
    calm -= dt; if (!u.held && calm < 0 && playing) { const k = Math.exp(-dt / 0.8); u.az *= k; u.el *= k; } mark(); draw(dt);
  }
  const live = run(fig, {
    make: async (phone) => { const { createFrame } = await import('./scene.js'); return createFrame($('.stage canvas'), { dpr: phone ? 1.75 : 2, shadow: phone ? 1536 : 3072 }); },
    ready(s) { S = s; label(); mark(true); draw(0, true); if (first) show(first); fig.parallelFrame = { scene: S, show, get T() { return T; }, get step() { return step; }, set(t) { playing = false; label(); dip.off(); seek = goal = null; T = clamp(t, 0, TOTAL); mark(); draw(0, true); }, view(az, el) { const u = S.stage.user; u.az = az * Math.PI / 180; u.el = el * Math.PI / 180; draw(0, true); }, advance(dt = 1 / 60) { for (let t = dt; t > 1e-6; t -= 1 / 60) tick(Math.min(t, 1 / 60)); }, play() { playing = true; wait = 0; label(); live.kick(); }, pause() { playing = false; label(); } }; },
    tick, size(a, b, s) { w = a; h = b; small = s; reserve(note, Object.values(W.steps).map((x) => x.text)); tags.room(Object.keys(TAGS).map((k) => Object.keys(TAGS[k]).map((id) => ({ text: W.parts[id] })))); }, grab() { calm = 3.5; },
  });
  live.on(play, 'click', () => { playing = !playing; wait = 0; dip.stop(); label(); live.kick(); });
  pills.forEach((b) => live.on(b, 'click', () => { if (S) { show(b.dataset.step); live.kick(); } else first = b.dataset.step; }));
  live.on(range, 'input', () => { if (!S) return; if (playing) { playing = false; label(); } dip.off(); seek = null; const to = (Number(range.value) / 1000) * TOTAL; if (rm.matches) { T = to; goal = null; } else goal = to; live.kick(); });
  live.on(range, 'keydown', (e) => { const d = { ArrowRight: 20, ArrowUp: 20, ArrowLeft: -20, ArrowDown: -20, PageUp: 120, PageDown: -120 }[e.key]; if (!d) return; e.preventDefault(); range.value = String(((goal ?? T) / TOTAL) * 1000 + d); range.dispatchEvent(new Event('input')); });
  return live.stop;
}
