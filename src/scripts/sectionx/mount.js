// Clock, steps, slider, names and rooms of the house. The scene (geometry, motion, light) comes with the first look at the figure.
import { clamp, lerp } from '../printcell/pack.js';
import { names, reserve, run } from '../stairbuild/figure.js';

const OPEN = 3.4, TOUR = 34, DOWN = 0.3, UP = 0.4, NEAR = 1.2, /* s: first look, way along the house, fade out, fade in, shortest jump */ ease = (u) => u * u * u * (u * (6 * u - 15) + 10), LAST = 'house';
// name -> [point (m) or name of a moving point, side, shown from, until (s after the step starts), shift down (share of the height)]
const TAGS = {
  unit: { cage: [[-7.05, 4.03, 1.75], -1, 0.3, 1.7], form: [[-5.2, -0.36, 0.9], 1, 1.3, 3.6], holes: [[-5.55, -0.125, 1.9], 1, 3.6, 4.4] },
  base: { posts: [[0.15, -0.2, -0.7], -1, 0.6, 3.4], beams: [[4.1, 1.2, 0.62], 1, 1.6, 3.4, 0.12], strip: [[8.6, 4, 0.66], 1, 2.4, 3.45, -0.1] },
  hoist: { frame: ['frame', -1, 0, 7.4], gap: [[-2.4, -1.5, 3.9], 1, 0.6, 7.4], pads: [[0.35, 4.03, 4.07], -1, 5.7, 10.4, 0.06] },
  walls: { front: [[-2.03, 1.2, 4.4], -1, 2.6], yard: [[13.6, -0.25, 3.4], 1, 2.6, 3.9], light: [[12.5, 2.9, 8.3], 1, 4] },
  tubes: { tubes: [[2.22, -0.125, 7.5], -1, 0.4, 1.6], rail: [[17, -0.125, 8.45], 1, 2.6] },
  room: { layers: [[5, 1.2, 6.8], -1, 2.1, 5, -0.1], slope: [[17.2, 0.4, 8.6], 1, 3.1, 5.4] }, house: {},
};
const STILL = { unit: 2.35, base: 3.1, hoist: 2.75, walls: 4.5, tubes: 1.15, room: 3.4 }; // the moment that explains a step when the figure does not play
const SPOTS = { studio: [[5.3, 3.8, 5.1], [4.6, 3.6, 4.4]], court: [[12.1, 3.8, 7.45], [12.6, 2, 3.2]], room: [[17.2, 3.8, 7.35], [17.4, 2, 7.8]] }; // place on a wide and on a tall picture

export function mountSectionX(fig) {
  const $ = (s) => fig.querySelector(s), rm = matchMedia('(prefers-reduced-motion: reduce)'), W = JSON.parse(fig.dataset.words), canvas = $('.stage canvas'), play = $('[data-act="play"]'), pills = [...fig.querySelectorAll('[data-step]')], doors = [...fig.querySelectorAll('[data-room]')], spots = [...fig.querySelectorAll('[data-spot]')], note = $('[data-out="note"]'), range = $('input[type="range"]'), tags = names(fig, [0.17, 0.83]);
  let S = null, T = 0, tour = 0, home = true, room = '', playing = !rm.matches, seek = null, move = null, goal = null, step = '', wait = 0, opening = false, calm = 0, w = 0, h = 0, small = false, first = null, said = '', last = '', rest = 0, dip = null, lit = 1, fresh = false;
  const stepAt = () => (home || T >= S.TOTAL ? LAST : S.byStep(T)), label = () => { play.textContent = playing ? W.pause : W.play; };
  function mark(force) {
    const k = dip?.step ?? seek?.step ?? stepAt(), r = dip?.room ?? room, text = r ? W.rooms[r].text : (!dip && T >= S.QUICK && W.steps[k].later) || W.steps[k].text; if (text !== said) { said = text; note.textContent = text; }
    if (k !== step || force) { step = k; range.setAttribute('aria-valuetext', W.steps[k].name); tags.set(Object.keys(TAGS[k]).map((id) => ({ id, text: W.parts[id] }))); }
    pills.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.step === k && !r))); doors.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.room === r)));
  }
  const glide = (s) => { move = rm.matches ? null : { pose: S.pose(), t: 0, s }; };
  function go(to, seconds, k) { glide(seconds); home = false; room = ''; calm = 0; goal = null; opening = false; seek = { from: T, to, t: 0, s: seconds, step: k }; if (rm.matches) { T = to; seek = null; home = k === LAST; } }
  /** A jump in time: the picture fades to black, changes there and fades in again. The film itself never runs backward, and never faster than it is meant to. step: what the buttons show at once (none: nobody asked for it) */
  function jump(to, step, r = '', hand = false) { dip = { to, step, room: r, hand }; if (rm.matches) { land(); mark(); draw(0, true); } }
  function land() { const u = S.stage.user; T = dip.to; home = T > S.TOTAL - 0.02; if (home) T = S.TOTAL; room = dip.room; wait = dip.hand ? 1.2 : UP / 2; tour = calm = 0; opening = false; seek = move = goal = dip = null; if (!u.held) u.az = u.el = u.vaz = u.vel = 0; }
  function show(k) { // a step from its start; when the figure is paused, the picture that explains it
    wait = 0; const to = k === LAST ? S.TOTAL : S.STEPS[k][0] + (playing ? 0.01 : STILL[k]); if (k === LAST && home || playing && to >= T && to - T < NEAR) { dip = null; go(to, 0.9, k); } else jump(to, k);
  }
  function enter(k) { // fly into a room of the finished house, or back out ('')
    if (!home) { jump(S.TOTAL, LAST, k); live.kick(); return; } if (k === room && !dip) return; dip = seek = goal = null; glide(1.9); opening = false; room = k; tour = calm = 0; const u = S.stage.user; if (rm.matches) u.az = u.el = 0; mark(); if (rm.matches) draw(0, true); live.kick();
  }
  function draw(dt, still) {
    const pose = room ? S.roomPose(room, tour) : home ? S.tourPose(tour / TOUR) : null; S.frame(dt, T, { pose, lit, fly: move && { from: move.pose, u: ease(move.t) } }); if (goal === null && !dip?.hand) range.value = String((T / S.TOTAL) * 1000);
    const pts = {}, t0 = S.STEPS[step][0]; for (const [id, [q, side, after = -99, until = 99, dy = 0]] of Object.entries(TAGS[step])) { const p = S.project(typeof q === 'string' ? S.moving(q) : q); pts[id] = { ...p, side, dy, on: !seek && !dip && lit > 0.5 && !home && T > t0 + after && T < t0 + until && p.x > 0 && p.x < w && p.y > 0 && p.y < h }; } tags.place(pts, still ? 0 : dt, w, h, small, Math.abs(S.stage.user.az) > 0.2);
    const on = home && !room && !seek && !move && !opening && !dip; for (const b of spots) { const p = S.project(SPOTS[b.dataset.spot][w / h < 1.12 ? 1 : 0]); b.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%)`; b.classList.toggle('is-on', on && p.x > 30 && p.x < w - 30); }
  }
  function tick(dt) {
    const u = S.stage.user; if (move && (move.t += dt / move.s) >= 1) move = null; if (dip) { if ((lit -= dt / DOWN) <= 0) { lit = 0; land(); } } else if (lit < 1) lit = Math.min(1, lit + dt / UP);
    if (seek) { seek.t = Math.min(1, seek.t + dt / seek.s); T = lerp(seek.from, seek.to, ease(seek.t)); if (seek.t >= 1) { const k = seek.step; seek = null; if (k === LAST) { T = S.TOTAL; home = true; tour = 0; } } } else if (goal !== null) { T += (goal - T) * (1 - Math.exp(-dt * 12)); if (Math.abs(goal - T) < 0.01) { T = goal; goal = null; } } else if (playing && (wait -= dt) < 0) {
      if (!home) { T += dt; if (T >= S.TOTAL) { T = S.TOTAL; home = true; tour = 0; } } else if ((tour += dt) >= (opening ? OPEN : TOUR) && !room && !dip) jump(0); // back to the first step
    }
    calm -= dt; if (!u.held && calm < 0 && (playing || seek || move)) { const k = Math.exp(-dt / 0.7); u.az *= k; u.el *= k; } mark();
    const now = [T, tour, room, home, lit, move?.t, u.az.toFixed(5), u.el.toFixed(5)].join(); rest = now === last ? rest + dt : 0; last = now; if (rest < 1.5) draw(dt); // a picture that rests is not drawn again
  }
  const live = run(fig, {
    make: async (phone, signal) => { const { createSectionScene } = await import('./scene.js'); return createSectionScene(canvas, { dpr: phone ? 1.75 : 2, shadow: phone ? 1536 : 2560 }, fig.dataset.path, signal); },
    ready(s) { S = s; T = S.TOTAL; home = true; label(); mark(true); draw(0, true); if (playing) { wait = 0.7; opening = true; } /* the finished house stands for a moment, then its construction begins */
      fig.sectionX = { scene: S, play() { playing = true; label(); live.kick(); }, pause() { playing = false; label(); }, advance(dt) { rest = 0; tick(dt); }, get T() { return T; }, get step() { return step; }, get room() { return room; },
        at({ step: k, u = 0, view, open } = {}) { playing = false; label(); seek = goal = move = dip = null; lit = 1; opening = false; const a = S.stage.user; a.az = a.el = 0; tour = 0; home = Boolean(open || view || !k || k === LAST); room = view && view !== LAST ? view : ''; T = home ? S.TOTAL : lerp(...S.STEPS[k], u); mark(); draw(0, true); return T; } };
      if (first) { const [kind, k] = first; first = null; if (kind === 'step') show(k); else enter(k); } }, // chosen while the figure was loading
    tick, size(a, b, s) { w = a; h = b; small = s; rest = 0; reserve(note, [...Object.values(W.steps), ...Object.values(W.rooms)].flatMap((x) => [x.text, x.later ?? ''])); tags.room(Object.keys(TAGS).map((k) => Object.keys(TAGS[k]).map((id) => ({ text: W.parts[id] })))); }, grab() { calm = 3; },
  });
  live.on(play, 'click', () => { playing = !playing; wait = 0; label(); live.kick(); });
  pills.forEach((b) => live.on(b, 'click', () => { if (S) { show(b.dataset.step); live.kick(); } else first = ['step', b.dataset.step]; }));
  doors.forEach((b) => live.on(b, 'click', () => { if (S) enter(b.dataset.room === room ? '' : b.dataset.room); else first = ['room', b.dataset.room]; })); spots.forEach((b) => live.on(b, 'click', () => S && enter(b.dataset.spot)));
  let down = null; live.on(canvas, 'pointerdown', (e) => { down = [e.clientX, e.clientY, performance.now()]; }); // a tap on a room of the open house flies into it
  live.on(canvas, 'pointerup', (e) => { if (!down || !S || !home || seek || dip || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6 || performance.now() - down[2] > 500) return; const b = canvas.getBoundingClientRect(), q = S.pick(e.clientX - b.left, e.clientY - b.top), k = q && Object.keys(S.ROOMS).find((n) => { const [x0, x1, z0, z1] = S.ROOMS[n].zone; return q[0] > x0 && q[0] < x1 && q[1] > z0 && q[1] < z1; }); if (k) enter(k); });
  live.on(document, 'visibilitychange', () => { rest = 0; live.kick(); });
  live.on(document, 'keydown', (e) => { if (e.key === 'Escape' && room) enter(''); });
  for (const e of ['pointerdown', 'keydown']) live.on(range, e, () => { fresh = true; });
  live.on(range, 'input', () => { // a press on the track or a key jumps; a hand that drags the slider takes the film along, also backward
    if (!S) return; const to = (Number(range.value) / 1000) * S.TOTAL, far = fresh && Math.abs(to - (goal ?? T)) > 2.5; fresh = false; wait = 1.2;
    if (dip?.hand) { dip.to = to; dip.step = S.byStep(to); } else if (far) jump(to, S.byStep(to), '', true); else { if (home || room) { glide(0.9); home = opening = false; room = ''; } seek = dip = null; goal = to; } live.kick();
  });
  return live.stop;
}
