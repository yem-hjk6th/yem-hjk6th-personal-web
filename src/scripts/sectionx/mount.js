// Clock, steps, slider, names, near views of the unit and rooms of the house. The scene (geometry, motion, light) comes with the first look at the figure.
import { clamp, lerp } from '../printcell/pack.js';
import { names, run } from '../stairbuild/figure.js';

const STAY = 0.6, REST = 0.45, DOWN = 0.22, UP = 0.28, LOOP = 0.15, NEXT = 0.8, SLIDE = 1.7, /* s: the picture stands at the end of the way along the house, the closed unit stands before it opens, fade out, fade in, both when the film starts again, shortest jump, way into a near view */ ease = (u) => u * u * u * (u * (6 * u - 15) + 10), LAST = 'house';
// name -> [point (m) or name of a moving point, side, shown from, until (s after the step starts), shift down (share of the height)]; the names of the first two steps: unit/labels.js
const TAGS = {
  unit: {}, cast: {},
  base: { posts: [[0.15, -0.2, -0.7], 1, 0.45, 1.9, 0.14], beams: [[4.1, 1.2, 0.62], 1, 0.7, 1.9, 0.12], strip: [[8.6, 4, 0.66], 1, 0.9, 1.9, -0.1] },
  hoist: { frame: ['frame', -1, 0, 2.7], gap: [[-2.4, -1.5, 3.9], 1, 0.2, 2.7], pads: [[6.78, 4.03, 4.07], -1, 3.0, 4.6, 0.06] },
  walls: { front: [[-2.03, 1.2, 4.4], -1, 0.8], yard: [[13.6, -0.25, 3.4], 1, 0.9, 1.7], light: [[12.5, 2.9, 8.3], 1, 1.45] },
  tubes: { tubes: ['tube', -1, 0.35, 1.8] },
  room: { layers: [[5, 1.2, 6.8], -1, 0.7, 1.65, -0.1], terrace: [[6.4, 3.95, 7.6], -1, 1.75, 2.65, -0.04] }, house: {},
};
const STILL = { unit: 3, cast: 2.05, base: 1.8, hoist: 2.35, walls: 2.1, tubes: 0.7, room: 2.35 }; // the moment that explains a step when the figure does not play
// where the name of a room stands: on a wide picture; on a tall one at rest and while the camera walks: on the edge of its roof or on bare wall, so that it covers nothing
const SPOTS = { studio: [[5.3, 3.8, 5.1], [2, 0, 6.65], [6, 0, 6.65]], court: [[12.1, 3.8, 7.45], [11.8, 3.8, 7.45], [11.45, 3.8, 5.6]], room: [[17.2, 3.8, 7.35], [17.4, 0, 8.28], [17.4, 0, 8.28]] };

export function mountSectionX(fig) {
  const $ = (s) => fig.querySelector(s), $$ = (s) => [...fig.querySelectorAll(s)], rm = matchMedia('(prefers-reduced-motion: reduce)'), W = JSON.parse(fig.dataset.words), canvas = $('.stage canvas'), play = $('[data-act="play"]'), pills = $$('[data-step]'), arms = $$('[data-arm]'), doors = $$('[data-room]'), spots = $$('[data-spot]'), box = $('.spots'), note = $('[data-out="note"]'), count = $('[data-out="count"]'), range = $('input[type="range"]'), words = $('.words'), tags = names(fig, [0.17, 0.83]);
  let S = null, L = null, T = 0, tour = 0, home = false, room = '', arm = '', playing = !rm.matches, seek = null, move = null, goal = null, step = '', wait = 0, calm = 0, w = 0, h = 0, small = false, first = null, said = '', last = '', rest = 0, dip = null, lit = 1, fade = 0, fresh = false;
  const stepAt = () => (home || T >= S.TOTAL ? LAST : S.byStep(T)), held = () => Boolean(dip ? dip.arm || dip.room : arm || room), label = () => { const t = playing && !held() ? W.pause : W.play; if (play.textContent !== t) play.textContent = t; }; // a view that is held waits: 'Play' goes back into the film
  function mark(force) {
    const k = dip?.step ?? seek?.step ?? stepAt(), r = dip ? dip.room : room, a = dip ? dip.arm : arm, to = dip?.step ? dip.to : seek ? seek.to : T, text = a ? W.arms[a].text : r ? W.rooms[r].text : W.steps[k].text; if (text !== said) { said = text; note.textContent = text; } label();
    const n = k === 'hoist' && !r && !a ? S.unitAt(to) : 0, c = n ? W.counter.replace('{n}', n).replace('{all}', S.UNITS) : ''; count.classList.toggle('is-on', Boolean(n)); if (c && count.textContent !== c) count.textContent = c;
    if (k !== step || force) { step = k; range.setAttribute('aria-valuetext', W.steps[k].name); tags.set(Object.keys(TAGS[k]).map((id) => ({ id, text: W.parts[id] }))); follow(k); }
    pills.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.step === k && !r && !a))); doors.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.room === r))); arms.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.arm === a)));
  }
  const rows = $$('.steps, .arms, .rooms'), ends = (r) => { const x = r.scrollLeft, over = r.lastElementChild.getBoundingClientRect().right - r.getBoundingClientRect().right, set = (c, v) => r.classList.toggle(c, v); set('is-long', over + x > 2); set('more-left', x > 2); set('more-right', over > 2); }; let swiped = -1e9; // on a phone a row is longer than the screen: it fades out at the side where buttons are hidden
  function follow(k) { if (performance.now() - swiped < 5000) return; /* a finger looks for a button: the row stays where it is */ const b = pills.find((q) => q.dataset.step === k), row = b?.parentElement; if (row && row.scrollWidth > row.clientWidth + 1) row.scrollTo({ left: b.offsetLeft - (row.clientWidth - b.offsetWidth) / 2, behavior: rm.matches ? 'auto' : 'smooth' }); } // on a phone the row of steps is longer than the screen: the current step stays in view
  const glide = (s, parts = false) => { move = rm.matches ? null : { pose: S.pose(), t: 0, s, parts: parts ? S.unit.hold() : null }; };
  function go(to, seconds, k) { glide(seconds); home = false; room = ''; calm = 0; goal = null; seek = { from: T, to, t: 0, s: seconds, step: k }; if (rm.matches) { T = to; seek = null; home = k === LAST; } }
  /** A jump in time: the picture fades to black, changes there and fades in again. The film itself never runs backward, and never faster than it is meant to. step: what the buttons show at once (none: nobody asked for it) */
  function jump(to, step, { r = '', a = '', hand = false } = {}) { dip = { to, step, room: r, arm: a, hand }; if (rm.matches) { land(); mark(); draw(0, true); } }
  function land() { const u = S.stage.user; T = dip.to; home = T > S.TOTAL - 0.02; if (home) T = S.TOTAL; room = dip.room; arm = dip.arm; wait = dip.hand ? 1.2 : T < 0.05 ? REST : UP / 2; tour = home ? -S.LEAD : 0; calm = 0; seek = move = goal = dip = null; if (!u.held) u.az = u.el = u.vaz = u.vel = 0; }
  function show(k) { // a step from its start; when the figure is paused, the picture that explains it
    wait = 0; const to = k === LAST ? S.TOTAL : S.STEPS[k][0] + (playing ? 0.01 : STILL[k]); if (!arm && (k === LAST && home || playing && to >= T && to - T < NEXT)) { dip = null; go(to, 0.7, k); } else jump(to, k);
  }
  function enter(k) { // fly into a room of the finished house, or back out ('')
    if (!home) { jump(S.TOTAL, LAST, { r: k }); live.kick(); return; } if (k === room && !dip) return; dip = seek = goal = null; glide(1.9); room = k; calm = 0; /* the way along the house stands still meanwhile */ const u = S.stage.user; if (rm.matches) u.az = u.el = 0; mark(); if (rm.matches) draw(0, true); live.kick();
  }
  function part(k) { // take one side of the unit apart, or go back to the open unit ('')
    if (T >= S.STEPS.cast[0]) { jump(S.HOLD, 'unit', { a: k }); live.kick(); return; } if (k === arm && !dip) return; dip = seek = goal = null; glide(SLIDE, true); arm = k; if (!k) T = Math.max(T, S.HOLD); wait = 0.4; tour = calm = 0; const u = S.stage.user; if (rm.matches) u.az = u.el = 0; mark(); if (rm.matches) draw(0, true); live.kick();
  }
  function keep() { // the words under the picture keep the height of the longest sentence, with the names of its step on a phone: nothing below them moves
    const c = words.cloneNode(true), p = c.querySelector('.now'), key = c.querySelector('.key'); let high = 0; c.setAttribute('aria-hidden', 'true'); c.style.cssText = `position:absolute;visibility:hidden;min-height:0;width:${words.offsetWidth}px`; words.after(c);
    const ask = (texts, ids = []) => { key.replaceChildren(...ids.map((id) => { const li = document.createElement('li'); li.textContent = W.parts[id]; return li; })); for (const t of texts) { p.textContent = t; high = Math.max(high, c.getBoundingClientRect().height); } };
    for (const [k, s] of Object.entries(W.steps)) ask([s.text], Object.keys(TAGS[k])); ask([...Object.values(W.arms), ...Object.values(W.rooms)].map((x) => x.text)); c.remove(); words.style.minHeight = `${Math.ceil(high)}px`; spots.forEach((b) => { b.half = b.offsetWidth / 2 + 6; });
  }
  function draw(dt, still) {
    const u = move ? ease(move.t) : 1, pose = arm ? S.nearPose(arm) : room ? S.roomPose(room) : home ? S.tourPose(tour) : null, near = arm || move?.parts ? { to: arm ? S.near(arm) : null, from: move?.parts ?? null, u } : null; S.frame(dt, T, { pose, lit, near, fly: move && { from: move.pose, u } }); if (goal === null && !dip?.hand) range.value = String((T / S.TOTAL) * 1000);
    const pts = {}, t0 = S.STEPS[step][0]; for (const [id, [q, side, after = -99, until = 99, dy = 0]] of Object.entries(TAGS[step])) { const p = S.project(typeof q === 'string' ? S.moving(q) : q); pts[id] = { ...p, side, dy, on: !seek && !dip && lit > 0.5 && !home && T > t0 + after && T < t0 + until && p.x > 0 && p.x < w && p.y > 0 && p.y < h }; } tags.place(pts, still ? 0 : dt, w, h, small, Math.abs(S.stage.user.az) > 0.2);
    L.place(S, T, arm && (!move || move.t > 0.8) ? arm : arm || move?.parts ? '-' : '', dt, w, h, T >= S.END || Boolean(seek || dip) || lit < 0.5, still);
    const on = home && !room && !seek && !move && !dip, tall = w / h < 1.12, off = ease(clamp(1 + tour / S.LEAD)), [at, , up] = S.pose(), here = tour <= 0 ? '' : !tall ? (up > 4.5 ? 'room' : '') : at < 10.2 ? 'studio' : at < 15.3 ? 'court' : 'room'; // a tall picture names only the room that the camera passes, a wide one the top room alone at the end
    const seen = []; box.style.opacity = lit < 1 ? lit.toFixed(2) : ''; for (const b of spots) { // never cut off, never one over the other, never under the button for the full screen
      const k = b.dataset.spot, [q, a, z] = SPOTS[k], p = S.project(tall ? a.map((v, i) => lerp(v, z[i], off)) : q); if (tall && k === here) p.y = Math.max(p.y, 22); b.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%)`;
      const clear = on && (!here || k === here) && p.x > b.half && p.x < w - b.half && p.y > 17 && p.y < h && (p.x < w - 104 || p.y > 74) && seen.every(([x, y, r]) => Math.abs(p.x - x) > r + b.half || Math.abs(p.y - y) > 34); if (clear) seen.push([p.x, p.y, b.half]); b.classList.toggle('is-on', clear);
    }
  }
  function tick(dt) {
    const u = S.stage.user; if (move && (move.t += dt / move.s) >= 1) { move = null; if (arm) T = S.HOLD; /* behind the near view the film moves on to the open unit */ } if (dip) { if ((lit -= dt / (fade || DOWN)) <= 0) { lit = 0; land(); } } else if (lit < 1 && (lit = Math.min(1, lit + dt / (fade || UP))) === 1) fade = 0;
    if (seek) { seek.t = Math.min(1, seek.t + dt / seek.s); T = lerp(seek.from, seek.to, ease(seek.t)); if (seek.t >= 1) { const k = seek.step; seek = null; if (k === LAST) { T = S.TOTAL; home = true; tour = -S.LEAD; } } } else if (goal !== null) { T += (goal - T) * (1 - Math.exp(-dt * 12)); if (Math.abs(goal - T) < 0.01) { T = goal; goal = null; } } else if (playing && !arm && !room && !move?.parts && (wait -= dt) < 0) {
      if (!home) { T += dt; if (T >= S.TOTAL) { T = S.TOTAL; home = true; tour = 0; } } else if ((tour += dt) >= S.TOUR + STAY && !dip) { fade = LOOP; jump(0); } // back to the first step
    }
    calm -= dt; if (!u.held && calm < 0 && (playing && !held() || seek || move)) { const k = Math.exp(-dt / 0.7); u.az *= k; u.el *= k; } mark();
    const now = [T, tour, room, arm, home, lit, move?.t, u.az.toFixed(5), u.el.toFixed(5)].join(); rest = now === last ? rest + dt : 0; last = now; if (rest < 1.2) draw(dt); return Boolean(playing && !held() || seek || move || dip || goal !== null || u.held) || rest < 1.2; // a picture that rests is not drawn again
  }
  const live = run(fig, {
    make: async (phone, signal) => { const [{ createSectionScene }, { labels }] = await Promise.all([import('./scene.js'), import('./unit/labels.js')]); L ??= labels($('.names'), W); return createSectionScene(canvas, { dpr: phone ? 1.75 : 2, shadow: phone ? 1536 : 2560 }, fig.dataset.path, signal); },
    ready(s) { S = s; label(); mark(true); draw(0, true); wait = REST; // the closed unit is the first picture; then it opens. After lost graphics it goes on where it was
      fig.sectionX = { scene: S, play() { playing = true; label(); live.kick(); }, pause() { playing = false; label(); }, advance(dt) { rest = 0; tick(dt); }, get T() { return T; }, get step() { return step; }, get room() { return room; }, get arm() { return arm; },
        at({ step: k, u = 0, view, open, arm: a = '' } = {}) { playing = false; label(); seek = goal = move = dip = null; lit = 1; const v = S.stage.user; v.az = v.el = 0; arm = a; home = !a && Boolean(open || view || !k || k === LAST); tour = home ? -S.LEAD : 0; room = view && view !== LAST ? view : ''; T = a ? S.HOLD : home ? S.TOTAL : lerp(...S.STEPS[k], u); mark(); draw(0, true); return T; } };
      if (first) { const [kind, k] = first; first = null; if (kind === 'step') show(k); else if (kind === 'arm') part(k); else enter(k); } }, // chosen while the figure was loading
    tick, size(a, b, s) { w = a; h = b; small = s; rest = 0; keep(); rows.forEach(ends); }, grab() { calm = 3; },
  });
  document.fonts?.ready.then(() => { if (w) { keep(); rows.forEach(ends); rest = 0; live.kick(); } }); // measured again once the typeface is there
  for (const r of rows) { live.on(r, 'scroll', () => ends(r), { passive: true }); live.on(r, 'touchmove', () => { swiped = performance.now(); }, { passive: true }); }
  live.on(play, 'click', () => { if (S && held()) { playing = true; if (dip) dip.arm = dip.room = ''; else if (arm) part(''); else enter(''); } else playing = !playing; wait = 0; label(); live.kick(); });
  pills.forEach((b) => live.on(b, 'click', () => { if (S) { show(b.dataset.step); live.kick(); } else first = ['step', b.dataset.step]; }));
  arms.forEach((b) => live.on(b, 'click', () => { if (S) part(b.dataset.arm === arm ? '' : b.dataset.arm); else first = ['arm', b.dataset.arm]; }));
  doors.forEach((b) => live.on(b, 'click', () => { if (S) enter(b.dataset.room === room ? '' : b.dataset.room); else first = ['room', b.dataset.room]; })); spots.forEach((b) => live.on(b, 'click', () => S && enter(b.dataset.spot)));
  let down = null; live.on(canvas, 'pointerdown', (e) => { down = [e.clientX, e.clientY, performance.now()]; }); // a tap on a room of the open house flies into it
  live.on(canvas, 'pointerup', (e) => { if (!down || !S || !home || seek || dip || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6 || performance.now() - down[2] > 500) return; const b = canvas.getBoundingClientRect(), q = S.pick(e.clientX - b.left, e.clientY - b.top), k = q && Object.keys(S.ROOMS).find((n) => { const [x0, x1, z0, z1] = S.ROOMS[n].zone; return q[0] > x0 && q[0] < x1 && q[1] > z0 && q[1] < z1; }); if (k) enter(k); });
  live.on(document, 'visibilitychange', () => { rest = 0; live.kick(); });
  live.on(document, 'keydown', (e) => { if (e.key !== 'Escape') return; if (room) enter(''); else if (arm) part(''); });
  for (const e of ['pointerdown', 'keydown']) live.on(range, e, () => { fresh = true; });
  live.on(range, 'input', () => { // a press on the track or a key jumps; a hand that drags the slider takes the film along, also backward
    if (!S) return; const to = (Number(range.value) / 1000) * S.TOTAL, far = fresh && Math.abs(to - (goal ?? T)) > 1; fresh = false; wait = 1.2;
    if (dip?.hand) { dip.to = to; dip.step = S.byStep(to); } else if (far || arm) jump(to, S.byStep(to), { hand: true }); else { if (home || room) { glide(0.9); home = false; room = ''; } seek = dip = null; goal = to; } live.kick();
  });
  return live.stop;
}
