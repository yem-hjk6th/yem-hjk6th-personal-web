// Clock, words and the two sliders of "How far can the robot print?". One rule moves the arm: it stretches along the last layer toward the far corner of the wall, as far as the lit part goes.
// Three steps, 13 s: the carriage stands still, it runs along the rail, the nozzle leans to all sides. Then the picture goes through black. From the first picture on the wall is split:
// gold where the nozzle reaches it from floor to top, dark elsewhere, with the dimension above.
import { clamp, lerp, loadPack, smooth } from '../printcell/pack.js';
import { dipper, reserve, run, speaker } from '../stairbuild/figure.js';
import { D, RAIL, WALL, edge, wallAt } from './kin.js';

const H = WALL.high, START = RAIL[1], FROM = START - 500, CORNER = WALL.right + WALL.thick / 2, FT = 304.8; // first place of the carriage; the nozzle begins here; end of the last layer
const SPOT = 0.15; // where the number stands over the dimension at first, a share of it from the left: there the arm leaves room
const STOP = 2.1, RUN = 3.4, THERE = 6.8, LEAN = 7.8, LEANT = 9.1, ROUND = 12, OVER = 12.9; // s: the arm is stretched, the nozzle at its limit; the carriage goes, arrives; the nozzle leans, has leant, has leant to every side; end
const inches = (n) => `${Math.floor(n / 12)}\u00a0ft${n % 12 ? ` ${n % 12}\u00a0in` : ''}`, inch = (mm) => inches(Math.floor(mm / 25.4 + 1e-6)), feet = (mm) => `${Math.round(mm / FT)}\u00a0ft`;

export function mountReach(fig) {
  const $ = (s) => fig.querySelector(s), out = (k) => $(`[data-out="${k}"]`), rm = matchMedia('(prefers-reduced-motion: reduce)'), W = JSON.parse(fig.dataset.words), canvas = $('.stage canvas'), dip = dipper(canvas), play = $('[data-act="play"]'), car = $('[data-act="carriage"]'), tilt = $('[data-act="lean"]'), tell = speaker([out('name'), out('what')]), tag = out('long'), deg = out('deg'), mark = $('.mark'), [ring, plumb, arc, axis] = mark.children;
  let S = null, clock = rm.matches ? 2.7 : 0, playing = !rm.matches, mine = null, now = { s: START, lean: 0, a: START, b: START, go: 0, to: 0 }, w = 0, h = 0, first = null, last = '', rest = 0, spot = SPOT, kept = null; // kept: the moment or the setting, while the graphics are away
  const put = (el, text) => { if (el.textContent !== text) el.textContent = text; }, read = (bar, text) => { if (bar.getAttribute('aria-valuetext') !== text) bar.setAttribute('aria-valuetext', text); }, busy = () => playing || dip.step !== '', label = () => put(play, busy() ? W.pause : W.play);
  const near = (a, b, r = 240) => Math.max(a, b) + Math.max(0, r - Math.abs(a - b)) ** 2 / (4 * r); // the greater one, with a soft change from one to the other
  const part = (a, b, lean) => { const far = S.far(lean); return [edge(Math.min(a, b), far, -1), edge(Math.max(a, b), far, 1)]; }, nozzle = (s, lean) => near(CORNER, edge(s, S.far(lean), -1)); // the part in reach while the carriage goes from a to b; where the nozzle stands

  /** the film at a time t */
  function film(t) {
    const go = smooth((t - RUN) / (THERE - RUN)), s = lerp(START, RAIL[0], go), lean = 30 * smooth((t - LEAN) / (LEANT - LEAN)), k = clamp(t / STOP), y = t < STOP ? lerp(FROM, nozzle(START, 0), 1.5 * k - 0.5 * k ** 3) : t < LEAN ? nozzle(s, 0) : lerp(CORNER, nozzle(RAIL[0], 30), smooth((1.35 * (t - LEAN)) / (LEANT - LEAN))); // as the nozzle leans it draws back a little ahead of the light
    return { s, lean, y, lift: 34 * smooth((t - LEAN + 0.3) / 0.4), to: 2 * Math.PI * smooth((t - LEANT + 0.3) / (ROUND - LEANT + 0.3)), end: t < LEAN ? y : CORNER, hot: t < LEAN ? (1 - 0.86 * smooth((t - STOP) / 0.5) * (1 - smooth((t - RUN + 0.1) / 0.3))) * smooth((y - CORNER) / 250) : 0, edge: part(s, START, lean), go };
  }
  /** the state that the visitor has set: the light shows what the nozzle reaches from this place of the carriage */
  const own = () => { const { s, lean, a, b, go, to } = now; return { s, lean, y: nozzle(s, lean), lift: 34 * smooth(lean / 4), to, end: CORNER, hot: 0, edge: part(a, b, lean), go }; };
  const step = (t) => (t < RUN - 0.1 ? 'fixed' : t < LEAN - 0.1 ? 'moving' : 'tilted');

  /** the angle beside the nozzle: upright line, axis of the nozzle, the angle between them, and the ring that the axis draws when it leans to every side */
  function angle(f) {
    const on = smooth((f.lean - 1.5) / 6) * (canvas.style.opacity === '' ? 1 : Number(canvas.style.opacity)); mark.style.opacity = deg.style.opacity = on.toFixed(2); if (!on) return;
    const x = wallAt(f.y), z = H + f.lift, th = f.lean * D, az = Math.atan2(f.y - f.s, x) + f.to, R = 820, at = (a, b, r = R) => { const p = S.seen([x + r * Math.sin(b) * Math.cos(a), f.y + r * Math.sin(b) * Math.sin(a), z + r * Math.cos(b)]); return [p[0], p[1]]; }, line = (l) => `M${l.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}`, all = Array.from({ length: 41 }, (_, i) => at((i * Math.PI) / 20, th));
    ring.setAttribute('d', line(all)); plumb.setAttribute('d', line([at(0, 0, 0), at(0, 0, R * 1.12)])); axis.setAttribute('d', line([at(0, 0, 0), at(az, th, R * 1.12)])); arc.setAttribute('d', line(Array.from({ length: 9 }, (_, i) => at(az, (th * i) / 8))));
    put(deg, `${Math.round(f.lean)}\u00b0`); const right = Math.max(...all.map((p) => p[0])), c = at(0, 0, R * Math.cos(th)); deg.style.transform = `translate(${Math.min(right + 7, w - deg.offsetWidth - 2).toFixed(1)}px,${(c[1] - deg.offsetHeight / 2).toFixed(1)}px)`;
  }
  function draw(dt) {
    const f = mine ? own() : film(clock); f.a = Math.max(WALL.right, f.edge[0]); f.b = Math.min(WALL.left, f.edge[1]); Object.assign(now, { s: f.s, lean: f.lean, go: f.go, to: f.to }); if (!mine) { now.a = f.s; now.b = START; }
    S.set(f); S.frame(dt, { drift: playing && !rm.matches ? 1 : 0, go: f.go }); angle(f);
    // the number stands over the dimension, beside the arm
    const long = f.b - f.a, whole = long > WALL.long - 1, want = mine ? 0.38 : lerp(SPOT, 0.46, f.go); spot += (want - spot) * (dt > 1 ? 1 : 1 - Math.exp(-dt * 6)); const told = mine ? inch(long) : whole ? W.all.replace('%', feet(long)) : feet(long); put(tag, told); const p = S.mark(spot), left = S.mark(0), right = S.mark(1), wide = tag.offsetWidth / 2, up = Math.min(14, (wide * Math.abs(right[1] - left[1])) / Math.max(1, Math.abs(right[0] - left[0]))); // the dimension runs at a slant: the number keeps clear of its higher side
    tag.style.opacity = canvas.style.opacity; tag.style.transform = `translate(${clamp(p[0] - wide, 4, w - 2 * wide - 4).toFixed(1)}px,${(p[1] - tag.offsetHeight - up).toFixed(1)}px)`;
    const v = Math.round(START - f.s), g = Math.round(f.lean); if (document.activeElement !== car || !mine) car.value = String(START - f.s); if (document.activeElement !== tilt || !mine) tilt.value = String(g); car.style.setProperty('--at', `${((100 * v) / (RAIL[1] - RAIL[0])).toFixed(2)}%`); tilt.style.setProperty('--at', `${((100 * f.lean) / 30).toFixed(2)}%`);
    const at = inches(Math.round(v / 25.4)); put(out('carriage'), at); put(out('lean'), `${g}\u00b0`); const said = W.said.replace('%', told); read(car, `${at}. ${said}`); read(tilt, `${g}\u00b0. ${said}`); // in step also while the film plays
  }
  const say = (dt) => { const t = W.steps[mine ? 'mine' : step(clock)]; tell([t.name, t.text], rm.matches ? Infinity : dt); }, start = () => { mine = null; clock = 0; spot = SPOT; };

  function tick(dt) {
    dip.tick(dt); if (playing && !dip.busy) { clock += dt; if (clock >= OVER) { clock = OVER; dip.go(start, 'run'); } }
    if (mine) { const k = rm.matches ? 1 : 1 - Math.exp(-dt * 9), to = (a, b, near = 0.02) => (Math.abs(b - a) < near ? b : a + (b - a) * k); now.s = to(now.s, mine.s); now.lean = to(now.lean, mine.lean); now.a = to(now.a, mine.s); now.b = to(now.b, mine.s); now.go = to(now.go, (START - mine.s) / (START - RAIL[0]), 1e-4); now.to = to(now.to, now.to > Math.PI ? 2 * Math.PI : 0, 1e-3); }
    const c = S.stage.user, key = [clock, now.s, now.lean, now.a, now.b, now.go, now.to, canvas.style.opacity, w, h, c.az.toFixed(5), c.el.toFixed(5), playing, !!mine].join(); rest = key === last ? rest + dt : 0; last = key; if (rest < 1) draw(dt); say(dt);
  }

  const live = run(fig, {
    patient: true,
    make: async (phone, signal) => {
      const [{ createReach }, data, cell] = await Promise.all([import('./scene.js'), fetch(fig.dataset.reach, { signal }).then((r) => r.json()), loadPack(fig.dataset.cell, signal)]);
      return createReach(canvas, { dpr: phone ? 1.75 : 2, shadow: phone ? 1536 : 2048, layers: canvas.clientWidth < 1.4 * canvas.clientHeight ? 40 : 64 }, cell, data); // in the narrow picture fewer and thicker layers: 64 would be two pixels each on a phone
    },
    ready(s) {
      S = s; if (kept) ({ clock, mine } = kept); kept = null; if (w && h) S.shape(w / h); label(); say(Infinity); draw(9); draw(1e-3);
      fig.reach = {
        scene: S, get clock() { return clock; }, get playing() { return busy(); }, get step() { return mine ? 'mine' : step(clock); }, get now() { return now; }, play() { playing = true; label(); live.kick(); }, pause() { dip.stop(); playing = false; label(); }, advance(sec) { rest = 0; for (let t = sec; t > 1e-6; t -= 0.05) tick(Math.min(0.05, t)); },
        at({ t, s: place, lean = 0, az = 0, el = 0 } = {}) { playing = false; dip.off(); if (t !== undefined) { mine = null; clock = t; } else { mine = { s: place, lean }; Object.assign(now, { s: place, lean, a: place, b: place, to: 0, go: (START - place) / (START - RAIL[0]) }); } Object.assign(S.stage.user, { az, el, vaz: 0, vel: 0 }); say(Infinity); label(); draw(9); draw(9); rest = 0; live.kick(); }, // a state at rest, for pictures
      };
      if (first) { const f = first; first = null; f(); }
    },
    tick, size(a, b) { w = a; h = b; rest = 0; S?.shape(a / b); const all = Object.values(W.steps); reserve(out('name'), all.map((t) => t.name)); reserve(out('what'), all.map((t) => t.text)); }, grab() { rest = 0; },
  });
  const act = (f) => (...a) => { if (S) f(...a); else first = () => f(...a); };
  live.on(play, 'click', act(() => { if (busy()) { dip.stop(); playing = false; } else { playing = true; if (mine || clock >= OVER - 1e-3) dip.go(start, 'run'); } label(); rest = 0; live.kick(); }));
  const hold = (what) => act(() => { dip.stop(); playing = false; mine ??= { s: now.s, lean: now.lean }; if (what === 's') mine.s = START - Number(car.value); else mine.lean = Number(tilt.value); label(); rest = 0; live.kick(); });
  live.on(canvas, 'webglcontextlost', () => { kept ??= { clock, mine }; start(); say(Infinity); }); // the still picture is back, so the words are those of the first moment; with the graphics the figure goes on where it was
  live.on(car, 'input', hold('s')); live.on(tilt, 'input', hold('lean')); live.on(document, 'visibilitychange', () => { rest = 0; live.kick(); });
  return live.stop;
}
