// Clock, steps, slider and names of the stair assembly.
import { clamp, lerp } from '../printcell/pack.js';
import { dipper, names, reserve, run } from './figure.js';
import { filmClock } from '../filmclock.js';

const ORDER = ['tenons', 'stringer', 'panel_1', 'panel_2', 'steps', 'flight_2', 'done'], TURN = 12, OPEN = 2.4, ease = (u) => u * u * u * (u * (6 * u - 15) + 10);
const ramp = (u, a = 0.09) => (u < a ? (u * u) / (2 * a * (1 - a)) : u > 1 - a ? 1 - (1 - u) ** 2 / (2 * a * (1 - a)) : (u - a / 2) / (1 - a)); // even speed with a soft start and stop
// how far the assembly is after so many seconds of the film: tenons 4 s, stringer 3.4, the two panels 2.6 and 2.9, treads and risers 3.1, next flight 2.7
const FILM = [[0, 0], [0.3, 0.95], [1.8, 3.45], [2.5, 5.2], [4, 7.4], [5.4, 10.3], [5.9, 11.5], [7.4, 13.5], [9.1, 16.4], [10, 17.5], [11.6, 20.4], [12.9, 22.4], [14.3, 25.2], [16, 32.2], [18.7]];
// name -> [part it belongs to, point on that part in its final place (cm), side, shown from (s after the part sets off), until (s after the step starts), shift down (share of the height)]
const TAGS = {
  tenons: { layers: ['', [-8, 180, 38], -1, -99, 3.4], hole: ['', [0, 236, 50], 1, -99, 3], tenon: ['tenon_1', [12, 180, 15], 1, 0.3, 3.4], wall_tenon: ['tenon_3', [12, 288, 87], -1, 0.6], beam_tenon: ['tenon_beam_r', [236, 360, 109], 1, 0.1, 99, 0.1] },
  stringer: { stringer: ['stringer_wall', [12, 240, 72], -1, 0.3], tenon: ['tenon_3', [12, 293, 82], 1, -99, 3.1], beam: ['landing_beam', [150, 358, 116], 1, 0.4, 99, 0.13], inner: ['stringer_inner', [112, 234, 58], 1, 0.1] },
  panel_1: { panel_1: ['panel_1', [36, 352, 147], -1, 0.3], slot: ['', [150, 478, 159], 1], tongue: ['panel_1', [133, 392, 144], 1, 0.6] },
  panel_2: { panel_2: ['panel_2', [205, 352, 147], 1, 0.3], section: ['', [222, 481, 160], 1] },
  steps: { tread: ['tread_1', [112, 146, 15], 1, 0.2, 4.6], riser: ['riser_2', [6, 158, 24], -1, 0.2, 5.8], notch: ['tread_2', [84, 188, 34], 1, 0.3, 6.4] },
  flight_2: { first: ['tread_3', [100, 200, 51], 1, 99], landing: ['panel_1', [40, 352, 147], -1], next: ['stringer_inner_up', [138, 292, 216], 1, 0.4] }, // the same names as in the last step, so that they stay when it begins
  done: { first: ['tread_3', [100, 200, 51], 1], landing: ['panel_1', [30, 352, 147], -1], next: ['stringer_inner_up', [138, 292, 216], 1] },
};
const STILL = { tenons: 2.25, stringer: 9.15, panel_1: 15, panel_2: 19.15, steps: 26, flight_2: 36.2 }; // the moment that explains a step when the figure does not play

export function mountStairBuild(fig) {
  const $ = (s) => fig.querySelector(s), rm = matchMedia('(prefers-reduced-motion: reduce)'), W = JSON.parse(fig.dataset.words), play = $('[data-act="play"]'), pills = [...fig.querySelectorAll('[data-step]')], note = $('[data-out="note"]'), range = $('input[type="range"]'), tags = names(fig, [0.19, 0.81]);
  let S = null, film = null, T = 0, spin = 0, mode = 'turn', playing = !rm.matches, seek = null, goal = null, step = '', ids = '', wait = 0, opening = false, calm = 0, w = 0, h = 0, small = false, first = null;
  const orbit = () => (mode === 'turn' ? (opening ? -0.38 : -2 * Math.PI) * ramp(clamp(spin / (opening ? OPEN : TURN))) : 0), stepAt = () => (mode === 'turn' || T >= S.total ? 'done' : ORDER.find((k) => k !== 'done' && T < S.steps[k][1]) ?? 'done');
  const label = () => { play.textContent = playing ? W.pause : W.play; };
  const dip = dipper(fig.querySelector('.stage canvas')); /** back in time: through black */ function back(to, k) { dip.go(() => { T = to; mode = 'run'; spin = 0; opening = false; seek = goal = null; wait = 0; const u = S.stage.user; if (!u.held) u.az = u.el = u.vaz = u.vel = 0; }, k); }
  function mark(force) {
    const k = dip.step || seek?.step || stepAt(); if (k === step && !force) return; step = k; pills.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.step === k))); note.textContent = W.steps[k].text; range.setAttribute('aria-valuetext', W.steps[k].name); const l = Object.keys(TAGS[k]); if (l.join() === ids) return; ids = l.join(); tags.set(l.map((id) => ({ id, text: W.parts[id] })));
  }
  function leave() { if (mode !== 'turn') return; const a = orbit(); S.stage.user.az += Math.atan2(Math.sin(a), Math.cos(a)); mode = 'run'; spin = 0; opening = false; } // the turn so far becomes the visitor's angle and runs out from there
  function go(to, seconds, k) { dip.stop(); leave(); calm = 0; goal = null; seek = { from: T, to, t: 0, s: seconds, step: k, pose: S.pose() }; }
  function show(k) { // a step from its start; when the figure is paused, the picture that explains it
    wait = 0; goal = null; if (!playing) { leave(); seek = null; const u = S.stage.user; u.az = u.el = 0; T = k === 'done' ? S.total : STILL[k]; mode = k === 'done' ? 'turn' : 'run'; spin = 0; mark(); draw(0, true); return; }
    const to = k === 'done' ? S.total : S.steps[k][0] + 1e-6; if (to < T - 0.6) back(to, k); else go(to, clamp(0.7 + Math.abs(to - T) * 0.05, 0.8, 1.7), k);
  }
  function draw(dt, still) {
    S.frame(dt, T, { orbit: orbit(), still, fly: seek && { from: seek.pose, to: seek.to, u: ease(seek.t) } }); if (goal === null) range.value = String((T / S.total) * 1000);
    const pts = {}, { az, el } = S.stage.user, turned = Math.abs(az) > 0.2 || Math.abs(el) > 0.15; const t1 = S.steps[step]?.[0] ?? 0; for (const [id, [part, q, side, after = -99, until = 99, dy = 0]] of Object.entries(TAGS[step] ?? {})) { const p = S.project(part, q, T), t0 = part ? S.parts[part].at : -99; pts[id] = { ...p, side, dy, on: !seek && !dip.busy && (step !== 'done' || S.front) && T > t0 + after && T < t1 + until && !(turned && S.covered(part, q, T)) && p.x > 0 && p.x < w && p.y > 0 && p.y < h }; } tags.place(pts, still ? 0 : dt, w, h, small, Math.abs(S.stage.user.az) > 0.2 || mode === 'turn');
  }
  function tick(dt) {
    dip.tick(dt); const u = S.stage.user;
    if (seek) { seek.t = Math.min(1, seek.t + dt / seek.s); T = lerp(seek.from, seek.to, ease(seek.t)); if (seek.t >= 1) { const k = seek.step; seek = null; if (k === 'done') { T = S.total; mode = 'turn'; spin = 0; } } } else if (goal !== null) { T += (goal - T) * (1 - Math.exp(-dt * 12)); if (Math.abs(goal - T) < 0.01) { T = goal; goal = null; } } else if (playing && (wait -= dt) < 0) {
      if (mode === 'run') { T = film.go(T, dt); if (T >= S.total - 1e-3) { T = S.total; mode = 'turn'; spin = 0; opening = true; } } else if ((spin += dt) >= (opening ? OPEN : TURN) && !dip.busy) back(0); // to the first step
    }
    calm -= dt; if (!u.held && calm < 0 && (playing || seek)) { const k = Math.exp(-dt / 0.7); u.az *= k; u.el *= k; } mark(); draw(dt);
  }
  const live = run(fig, {
    make: async (phone) => { const { createStairScene } = await import('./scene.js'); return createStairScene(fig.querySelector('.stage canvas'), { dpr: phone ? 1.75 : 2, shadow: phone ? 1536 : 3072 }); },
    ready(s) { S = s; film = filmClock(FILM.map(([x, t = S.total]) => [x, t])); T = S.total; mode = 'turn'; label(); mark(true); draw(0, true); if (playing) opening = true; /* the finished stair turns a little before the build starts */ fig.stairBuild = { scene: S, show, pause() { playing = false; label(); }, set(t) { dip.off(); leave(); seek = goal = null; T = clamp(t, 0, S.total); mark(); draw(0, true); }, turn(x) { dip.off(); seek = goal = null; mode = 'turn'; T = S.total; spin = x * TURN; mark(); draw(0, true); }, get T() { return T; }, get step() { return step; } }; if (first) show(first); }, // a step chosen while the figure was loading
    tick, size(a, b, s) { w = a; h = b; small = s; reserve(note, Object.values(W.steps).map((x) => x.text)); tags.room(Object.keys(TAGS).map((k) => Object.keys(TAGS[k]).map((id) => ({ text: W.parts[id] })))); }, grab() { calm = 3; },
  });
  live.on(play, 'click', () => { playing = !playing; wait = 0; dip.stop(); label(); live.kick(); });
  pills.forEach((b) => live.on(b, 'click', () => { if (S) { show(b.dataset.step); live.kick(); } else first = b.dataset.step; }));
  live.on(range, 'input', () => { if (!S) return; const to = (Number(range.value) / 1000) * S.total; wait = 1.2; if (Math.abs(to - (goal ?? T)) > 5 && !rm.matches) go(to, 0.9); else { leave(); seek = null; goal = to; } live.kick(); });
  return live.stop;
}
