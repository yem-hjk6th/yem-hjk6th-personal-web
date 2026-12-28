// Slider, words and labels of the hand-eye figure. First picture: all 18 views with the size from the file. Two shots, each under 5 s: the arm goes through some of
// its poses, and with this size the views disagree; then the size goes to the printed one, the places meet, and the arm goes on through other poses. The picture goes through black to the first shot.
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { dipper, reserve, run, speaker } from '../stairbuild/figure.js';
import data from './poses.json';

const FILE = data.from, REAL = data.printed, LEAST = FILE - (data.cams.length - 1) * data.step, N = data.poses.length, LAST = N - 1, BEST = 87; // mm; BEST: here the places lie closest together (computed)
// cell: the point the view turns round (mm), what must fit (mm), where it stands from the middle (parts of the picture); close: the enlarged marker, high: mm from top to bottom of the picture
const LOOK = {
  wide: { cell: { at: [590, -300, 418], az: -1.66, el: 0.18, wide: 2540, high: 1330, shift: [-0.172, 0.004] }, close: { az: -1.66, el: 0.95, dist: 700, high: 304, at: [0.822, 0.462] } },
  small: { cell: { at: [600, -300, 430], az: -1.66, el: 0.18, wide: 1500, high: 2300, shift: [0.01, -0.19] }, close: { az: -1.66, el: 0.95, dist: 700, high: 440, at: [0.5, 0.785] } },
}, DIST = 2700;
const HOLD = { first: 0.25, move: 0.56, stay: 0.2, size: 1.4, rest: 0.4 }, MOVES = 4; // s; size: the one calm move from 100 to 88 mm; MOVES: how many poses the arm goes on in each shot
const TURN = HOLD.first + MOVES * (HOLD.move + HOLD.stay) + 0.25, ON = TURN + HOLD.size + 0.1, END = ON + MOVES * (HOLD.move + HOLD.stay) + HOLD.rest; // s: the size begins to change, the arm goes on, the round ends

export function mountHandEye(fig) {
  const $ = (s) => fig.querySelector(s), rm = matchMedia('(prefers-reduced-motion: reduce)'), W = JSON.parse(fig.dataset.words), canvas = $('.stage canvas'), tags = $('.tags'), play = $('[data-act="play"]'), bar = $('[data-act="size"]'), out = { mean: $('[data-out="mean"]'), size: $('[data-out="size"]'), assumed: $('[data-out="assumed"]'), off: $('[data-out="off"]') }, texts = [$('[data-out="name"]'), $('[data-out="note"]')], tell = speaker(texts), lead = $('.lead line'), name = $('[data-tag="camera"]');
  let S = null, size = FILE, at = LAST, clock = 0, playing = !rm.matches, own = false, focus = 0, w = 0, h = 0, small = false, first = null, still = 0, last = '', told = ''; // at: the pose of the arm, 0 … LAST, may lie between two; own: the visitor has set the size; focus: how much the line of the pose stands out, 0..1
  const dip = dipper({ style: { set transition(v) { canvas.style.transition = tags.style.transition = v; }, set opacity(v) { canvas.style.opacity = tags.style.opacity = v; } } });
  const label = () => { play.textContent = playing ? W.pause : W.play; }, set = (e, t) => { if (e && e.textContent !== t) e.textContent = t; }, mm = (v) => v.toFixed(1);

  /** how many poses the arm has gone on after t seconds: it moves, then it looks; with reduced motion it only changes from pose to pose */
  const gone = (t) => { const T = HOLD.move + HOLD.stay, i = Math.floor(clamp(t / T, 0, MOVES)), into = t - i * T; return i >= MOVES || t <= 0 ? i : i + (rm.matches ? 1 : smooth(clamp(into / HOLD.move))); };
  function film() { at = LAST - gone(clock - HOLD.first) - gone(clock - ON); size = lerp(FILE, REAL, smooth(clamp((clock - TURN) / HOLD.size))); }
  const state = () => (playing ? (clock < TURN ? 'file' : 'printed') : size >= FILE - 0.25 ? 'file' : size > REAL + 0.25 ? 'between' : size >= REAL - 0.25 ? 'printed' : size > BEST - 0.75 ? 'best' : 'small');
  function say(dt) {
    const s = S?.state; if (!s) return; set(out.mean, mm(s.now)); set(out.assumed, s.off < 0.5 ? '' : W.assumed.replace('{size}', Number(size.toFixed(1)))); set(out.off, s.off < 0.5 ? W.camera : W.off.replace('{off}', Math.round(s.off))); set(out.size, `${Number(size.toFixed(1))}\u00a0mm`);
    const k = W.states[state()]; tell([k.name, playing ? W.playing : k.text], rm.matches ? Infinity : dt); // while the shots follow each other, one sentence stands below the picture; the whole text comes with a pause or a choice
    const v = String(Math.round(size / data.step) * data.step); if (document.activeElement !== bar || playing) { if (bar.value !== v) bar.value = v; } const read = `${v} mm, ${mm(s.mean)} mm ${W.mean}`; if (read !== told) { told = read; bar.setAttribute('aria-valuetext', read); }
  }
  function tie(p) { // the name of the camera stands to the upper right of it, a fine line leads down to it
    const a = name.offsetWidth, b = name.offsetHeight, x = clamp(p[0] + 0.036 * w, 6, w - a - 6), y = clamp(p[1] - 0.075 * h - b, 4, h - b - 6); name.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    const q = [clamp(p[0] + 8, x + 8, x + a - 8), y + b - 1], d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, k = Math.min(0.9, 8 / d); lead.setAttribute('x1', lerp(p[0], q[0], k).toFixed(1)); lead.setAttribute('y1', lerp(p[1], q[1], k).toFixed(1)); lead.setAttribute('x2', q[0].toFixed(1)); lead.setAttribute('y2', q[1].toFixed(1));
  }
  function draw(dt) {
    const L = LOOK[small ? 'small' : 'wide'], c = L.cell, tall = Math.max(c.high, c.wide / (w / h)); S.set({ size, pose: at, dot: 2.1, lead: at, focus }); S.aim.set(...c.at); S.stage.light(S.aim, 900);
    S.draw(dt, { target: S.aim, az: c.az, el: c.el, dist: DIST, fov: (Math.atan(tall / 2 / DIST) * 360) / Math.PI, fit: 0 }, c.shift, L.close); S.tip.set(60, 0, -17).applyQuaternion(S.rig.quaternion).add(S.rig.position); tie(S.project(S.tip));
  }
  function tick(dt) {
    dip.tick(dt); if (playing && !dip.busy) { clock += dt; if (clock < END) film(); else { clock = END; dip.go(begin); } }
    if (!playing && at % 1) { const g = Math.round(at); at = Math.abs(g - at) < 1e-3 ? g : at + clamp(g - at, -dt / HOLD.move, dt / HOLD.move); } // stopped on the way: the arm goes on to the nearest pose
    const f = playing ? 1 : 0; focus = rm.matches ? f : clamp(focus + clamp(f - focus, -dt / 0.6, dt / 0.35));
    const u = S.stage.user, key = [size, at, w, h, u.az.toFixed(5), u.el.toFixed(5), focus.toFixed(3)].join(); still = key === last ? still + dt : 0; last = key; if (still < 0.4) draw(dt); say(dt); // a picture that rests is not drawn again
  }
  function begin() { clock = 0; own = false; film(); still = 0; }

  const live = run(fig, {
    patient: true,
    make: async (phone, signal) => { const [{ createHandEye }, { loadPack }, { Vector3 }] = await Promise.all([import('./scene.js'), import('../printcell/pack.js'), import('three')]); const s = await createHandEye(canvas, { model: await loadPack(fig.dataset.model, signal), data, quality: { dpr: phone ? 1.75 : 2 } }); s.aim = new Vector3(); s.tip = new Vector3(); return s; },
    ready(s) {
      S = s; S.stage.resize(w, h); label(); draw(0); say(Infinity);
      fig.handEye = { get scene() { return S; }, get size() { return size; }, get pose() { return at; }, get clock() { return clock; }, get playing() { return playing; }, play() { if (!playing) play.click(); }, pause() { dip.stop(); playing = false; label(); }, advance(sec) { still = 0; for (let t = sec; t > 1e-6; t -= 0.05) tick(Math.min(0.05, t)); },
        at({ size: q = FILE, pose = LAST, time } = {}) { playing = false; dip.off(); own = time === undefined; if (own) { size = clamp(q, LEAST, FILE); at = clamp(pose, 0, LAST); clock = 0; } else { clock = clamp(time, 0, END); film(); } const a = S.stage.user; a.az = a.el = a.vaz = a.vel = 0; still = focus = 0; label(); draw(0); say(Infinity); return S.state.mean; } };
      if (first) { const f = first; first = null; f(); }
    },
    tick, size(a, b, s) { w = a; h = b; small = s; still = 0; const all = Object.values(W.states); reserve(texts[0], all.map((v) => v.name)); reserve(texts[1], [W.playing, ...all.map((v) => v.text)]); }, grab() { still = 0; },
  });
  const act = (f) => (...a) => { if (S) f(...a); else first = () => f(...a); }, wake = () => { label(); still = 0; live.kick(); };
  live.on(play, 'click', act(() => { dip.stop(); playing = !playing; if (playing && (own || clock >= END)) dip.go(begin); wake(); }));
  live.on(bar, 'input', act(() => { dip.stop(); playing = false; own = true; size = Number(bar.value); wake(); }));
  live.on(document, 'visibilitychange', () => { still = 0; live.kick(); });
  document.fonts?.ready.then(() => { still = 0; live.kick(); });
  return live.stop;
}
