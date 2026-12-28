// Views, slider, play button, words and labels of the stereo print. The points come with the first look at the figure.
// The steps play in turn, in the order of their buttons, four to five seconds each, with one short sentence; a step that the visitor chose stays longer and has its full text. Camera and robot: all pictures in the axes of the camera, then each one moved by the robot's position at that moment.
// The print: one step per layer, always the picture with the nozzle at the back. Picture to points: one picture, its pixels travel to their measured distance.
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { dipper, reserve, run } from '../stairbuild/figure.js';

// at: the point the view turns round (mm); az, el: from where; wide, high: size of the picture (mm); shift: where that point stands, in parts of the picture from its middle; turn: how far the slow turn goes, toward the front and back again. keep() steps back where this would cut the camera
const LOOK = { // wide and narrow stage
  print: [{ at: [0, 0, 100], az: -0.42, el: 0.6, wide: 420, high: 272, shift: [-0.17, -0.03], turn: 0.14 }, { at: [0, 0, 100], az: -0.2, el: 0.5, wide: 250, high: 285, shift: [-0.17, -0.05], turn: 0.1 }], // a narrow picture looks over the camera, so that both lenses fit beside each other
  shot: [{ at: [0, 0, 130], az: -0.6, el: 0.44, wide: 480, high: 340, shift: [-0.15, -0.05] }, { at: [0, 0, 130], az: -0.42, el: 0.44, wide: 320, high: 370, shift: [-0.3, -0.04] }],
}, DIST = 2400, NEAR = 105, FAR = 640; // mm; NEAR, FAR: the picture in front of the lens, and the farthest point
LOOK.robot = LOOK.print;
const ROOM = { print: [[104, 66, 44, 44], [84, 8, 40, 14]], shot: [[60, 66, 34, 44], [34, 8, 40, 30]] }, EDGE = 8; // px that stay free: left of the print (names), right (full-screen button), top (name of the camera), bottom; wide and narrow stage. EDGE: left of the camera
const TIME = { print: { hold: 0.2, go: 3.6, rest: 0.6 }, shot: { hold: 0.7, go: 3.1, rest: 0.7 }, robot: { hold: 0.7, go: 2.2, rest: 1.4 } }, FIRST = 3.2, READ = 10, STAY = 6; // s; FIRST: the finished print at the start, with one slow turn; READ: a step that the visitor chose; STAY: after the visitor has turned the view

export function mountStereoPrint(fig) {
  const $ = (s) => fig.querySelector(s), rm = matchMedia('(prefers-reduced-motion: reduce)'), W = JSON.parse(fig.dataset.words), canvas = $('.stage canvas'), layers = [canvas, $('.tags')], play = $('[data-act="play"]'), bar = $('[data-act="time"]'), note = $('[data-out="note"]'), now = $('[data-out="now"]'), ends = [...fig.querySelectorAll('.ends span')], views = [...fig.querySelectorAll('[data-view]')], names = views.map((b) => b.dataset.view), tags = Object.fromEntries([...fig.querySelectorAll('.tags span')].map((e) => [e.dataset.tag, { e, w: 0, h: 0, a: 0 }]));
  let S = null, D = null, view = names[0], x = 1, opening = true, wait = 0, playing = !rm.matches, J = 0, G = 0, sight = 1, spot = null, sway = 0, phase = 0, group = null, w = 0, h = 0, small = false, marked = '', snap = true, last = '', still = 0, first = null, custom = null, mine = false; // x: 0..1 along the slider; opening: the first step stands at its end; mine: the visitor chose this step or turned its view; J: pictures shown, G: their points have grown to full size
  const dip = dipper({ style: { set transition(v) { for (const e of layers) e.style.transition = v; }, set opacity(v) { for (const e of layers) e.style.opacity = v; } } }); // picture and labels go dark together
  const steps = () => D.h.steps.length - 1, shown = () => dip.step || view, rest = () => (mine ? READ - TIME[view].hold - TIME[view].go : TIME[view].rest), label = () => { play.textContent = playing ? W.pause : W.play; };

  // ---- where everything is at the moment x
  function moment() {
    const n = D.h.steps, s = view === 'print' ? x * steps() : steps(), i = Math.min(steps(), Math.floor(s + 1e-6)), i1 = Math.min(steps(), i + 1), u = clamp(s - i), mix = (a, b) => a.map((v, c) => lerp(v, b[c], u)), f = D.front[i], shot = view === 'shot', robot = view === 'robot';
    return { mode: view, tip: mix(D.tip(n[i]), D.tip(n[i1])), row: D.row[n[u < 0.5 ? i : i1]] /* the path ends at the nozzle: the trip round the vase between two pictures is skipped */, j: robot ? D.count : lerp(n[i], n[i1], u), plane: shot ? lerp(NEAR, FAR, smooth(clamp((x - 0.04) / 0.9))) : FAR, spot: f && !shot ? mix(f, D.front[i1]) : null, fresh: view === 'print' ? clamp((1 - x) * 12) * 0.85 : 0, alone: robot ? 1 - smooth(x) : 0, top: small && !shot ? 118 : 196 };
  }
  function settle(dt) { // points come and go in about a third of a second; none is shown before its picture was taken
    const m = moment(), k = (r) => 1 - Math.exp(-dt * r); if (dt === Infinity || rm.matches) { J = G = m.j; sight = m.spot ? 1 : 0; snap = true; } else { J = J > m.j + 0.5 ? lerp(J, m.j, k(11)) : m.j; G = Math.min(J, J - G < 0.05 ? J : lerp(G, J, k(4))); sight += clamp((m.spot ? 1 : 0) - sight, -dt / 0.3, dt / 0.3); } if (m.spot) spot = m.spot;
  }
  function place(m, dt) {
    const R = S.right, shot = view === 'shot', by = (p, d) => p.map((q, i) => q + R[i] * d);
    const put = (k, p, sx, sy, on = 1) => { const t = tags[k]; t.w ||= t.e.offsetWidth; t.h ||= t.e.offsetHeight; const [a, b] = S.project(p), out = a < -12 || a > w + 12 || b < -12 || b > h + 12; const to = out ? 0 : on; t.a = snap ? to : t.a + clamp(to - t.a, -dt / 0.25, dt / 0.25); t.e.style.opacity = t.a.toFixed(2); if (t.a > 0.01) t.e.style.transform = `translate(${clamp(a + (sx * t.w) / 100, 6, w - t.w - 6).toFixed(1)}px,${clamp(b + (sy * t.h) / 100, 6, h - t.h - 6).toFixed(1)}px)`; };
    const under = shot && !small; put('camera', S.fromCamera([60, under ? 26 : -26, -17]), -50, under ? 0 : -100, m.rig ?? 1); put('tool', by([m.tip[0], m.tip[1] + 4, m.tip[2] + 60], -27), -104, -50, shot ? 0 : 1); put('path', by([0, 0, m.tip[2]], -32), -104, -50, shot ? 0 : 1 - m.alone); put('picture', S.fromCamera([-28.5, -33, NEAR]), 3, lerp(25, -140, clamp((m.turn ?? 0) * 2 - 1)), shot ? 1 : 0); snap = false;
  }
  // The whole camera and the print stay in the picture, beside the names and the full-screen button, at every layer and also when the visitor turns the view: where they would be cut the view steps back and moves over.
  function keep(turns, el, dist, tall, shift, on) {
    const [L, R, T, B] = ROOM[view === 'shot' ? 'shot' : 'print'][small ? 1 : 0], c = Math.cos(el), s = Math.sin(el); let l = 0, l1 = 0, r = 0, b = 0, t = 0; // l: left end of the print, l1: of the camera
    for (const a of turns) for (const p of group[view === 'shot' ? 'shot' : 'print']) { const x = p[0] - S.aim.x, y = p[1] - S.aim.y, z = p[2] - S.aim.z, near = x * Math.cos(a) + y * Math.sin(a), k = dist / (dist - c * near - s * z), X = k * (y * Math.cos(a) - x * Math.sin(a)), Y = k * (c * z - s * near); if (p[3]) l1 = Math.min(l1, X); else l = Math.min(l, X); r = Math.max(r, X); b = Math.min(b, Y); t = Math.max(t, Y); }
    const k = Math.min(h / tall, (w - L - R) / (r - l), (w - EDGE - R) / (r - l1), (h - T - B) / (t - b)), X = clamp(w * (0.5 + shift[0]), Math.max(L - l * k, EDGE - l1 * k), w - R - r * k), Y = clamp(h * (0.5 - shift[1]), T + t * k, h - B + b * k);
    return [lerp(tall, h / k, on), [lerp(shift[0], X / w - 0.5, on), lerp(shift[1], 0.5 - Y / h, on)]];
  }
  function draw(dt) {
    const m = moment(), u = S.stage.user, v = { ...LOOK[view][small ? 1 : 0], ...custom }, aspect = w / h; let { az, el, shift } = v, dist = DIST, tall = Math.max(v.high, v.wide / aspect); S.aim.set(...v.at); shift = [(shift[0] * v.wide) / (tall * aspect), shift[1]]; // on a wider stage the group stays in the middle
    if (view === 'shot') { // the view starts in the place of the lens, where a picture does not tell the distances, then it swings to the side and follows the pixels
      const d = Math.min(m.plane, 480), c = S.fromCamera([0.092 * d, 0.006 * d, d]), o = S.fromCamera([0, 0, 0]).map((q, i) => q - c[i]), near = Math.hypot(...o), e = smooth(clamp((x - 0.04) / 0.76)), late = smooth(clamp((x - 0.3) / 0.6));
      S.aim.set(...c.map((q, i) => lerp(q, v.at[i], late))); az = lerp(Math.atan2(o[1], o[0]), az, e); el = lerp(Math.asin(o[2] / near), el, e); dist = near * (DIST / near) ** e; tall = lerp(Math.max(0.72, 0.84 / aspect) * d, tall, late); shift = shift.map((q) => q * late); m.turn = clamp(e * 8); m.rig = clamp((e - 0.4) * 4);
    }
    [tall, shift] = keep([az + u.az, az + u.az + (v.turn ?? 0)], clamp(el + u.el, 0.06, 1.45), dist, tall, shift, view === 'shot' ? smooth(m.rig) : 1);
    S.frame(dt, { ...m, j: J, grown: G, spot: view === 'shot' ? null : spot, sight, shift, look: { target: S.aim, az: az + sway, el, dist, fov: (Math.atan(tall / 2 / dist) * 360) / Math.PI, fit: 0 } }); place(m, dt);
  }

  // ---- the words
  function say() {
    const k = shown(), v = W.steps[k], print = k === 'print', q = k === view ? x : rm.matches ? 1 : 0, most = print ? steps() : 100, text = print ? W.layer.replace('%', Math.floor(q * steps() + 1e-6) + 1).replace('%', steps() + 1) : q < 0.02 ? v.from : q > 0.98 ? v.to : v.way, set = (e, t) => { if (e.textContent !== t) e.textContent = t; };
    if (k !== marked) { marked = fig.dataset.now = k; views.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === k))); bar.max = most; bar.setAttribute('aria-label', v.slider); set(ends[0], v.from); set(ends[1], v.to); } set(note, playing && !mine ? v.short : v.text);
    set(now, print ? text : ''); if (bar.getAttribute('aria-valuetext') !== text) bar.setAttribute('aria-valuetext', text); const at = String(Math.round(q * most)); if (bar.value !== at) bar.value = at;
  }

  function tick(dt) {
    dip.tick(dt); const T = TIME[view], u = S.stage.user;
    if (playing && !dip.step) { if (view !== 'shot') { phase += dt * (opening ? 1 : 0.42); sway = (LOOK[view][small ? 1 : 0].turn * (1 - Math.cos(phase))) / 2; } if (wait > 0) wait -= dt; else if (x < 1) { x = Math.min(1, x + dt / T.go); if (x === 1) wait = rest(); } else if (!dip.busy && !u.held) { mine = false; start(names[(names.indexOf(view) + 1) % names.length], 0); } }
    settle(dt); say(); const key = [view, x, w, h, J.toFixed(2), G.toFixed(2), sight.toFixed(2), sway, u.az.toFixed(5), u.el.toFixed(5)].join(); still = key === last ? still + dt : 0; last = key; if (still < 0.3) draw(dt); // a picture that rests is not drawn again
  }
  function start(v, to) { // another view, or the same one from its beginning: through black
    const change = () => { view = v; x = to; opening = false; wait = to === 1 ? FIRST : TIME[v].hold; phase = sway = 0; const u = S.stage.user; if (!u.held) u.az = u.el = u.vaz = u.vel = 0; settle(Infinity); say(); draw(0); }; if (rm.matches) change(); else dip.go(change, v);
  }

  const live = run(fig, {
    make: async (phone, signal) => { const [{ createStereoScene }, { loadPrint }, { Vector3 }] = await Promise.all([import('./scene.js'), import('./data.js'), import('three')]); D = await loadPrint(fig.dataset.file, signal); const s = await createStereoScene(canvas, D, { dpr: phone ? 1.75 : 2, near: NEAR, far: FAR }); s.aim = new Vector3(); return s; },
    ready(s) {
      S = s; const n = D.h.steps, foot = [0, 1, 2, 3].flatMap((i) => [[28 * Math.cos(i * 1.571), 28 * Math.sin(i * 1.571), 0]]), tips = (list) => [...foot, ...list.flatMap((i) => { const p = D.tip(n[i]); return [...S.corners(p).map((q) => [...q, 1]), [p[0], p[1], p[2] + 90]]; })]; group = { print: tips([0, 20, 40, 60, steps()]), shot: tips([steps()]) }; // what must be seen: foot of the print, hot end and camera
      S.resize(...S.stage.size); x = 1; wait = FIRST; label(); settle(Infinity); say(); draw(0); // the finished print first, then how it came about
      fig.stereo = { get scene() { return S; }, get x() { return x; }, get view() { return view; }, get playing() { return playing; }, play() { dip.stop(); playing = true; label(); live.kick(); }, pause() { dip.stop(); playing = false; label(); }, advance(dt) { still = 0; for (let t = dt; t > 1e-6; t -= 0.05) tick(Math.min(0.05, t)); },
        at({ view: v = 'print', x: q = 1, layer, look = null } = {}) { playing = false; dip.off(); wait = 0; view = v; x = layer === undefined ? q : (layer - 1) / steps(); custom = look; const a = S.stage.user; a.az = a.el = a.vaz = a.vel = sway = phase = 0; still = 0; label(); settle(Infinity); say(); draw(0); return x; } };
      if (first) { const f = first; first = null; f(); }
    },
    tick, size(a, b, s) { w = a; h = b; small = s; for (const t of Object.values(tags)) t.w = t.h = 0; S?.resize(a, b); still = 0; reserve(note, names.map((n) => W.steps[n].text)); }, grab(moved) { dip.stop(); still = 0; if (moved && playing) { mine = true; if (x === 1) wait = Math.max(wait, STAY); } },
  });
  const act = (f) => (...a) => { if (S) f(...a); else first = () => f(...a); };
  live.on(play, 'click', act(() => { dip.stop(); playing = !playing; mine = false; if (playing) { if (x === 1) start(view, 0); else wait = 0; } label(); say(); still = 0; live.kick(); }));
  views.forEach((b) => live.on(b, 'click', act(() => { const v = b.dataset.view; dip.stop(); mine = true; if (v !== view) { start(v, rm.matches ? 1 : 0); playing = !rm.matches; } else if (x === 1) wait = rest(); label(); say(); still = 0; live.kick(); })));
  live.on(bar, 'input', act(() => { const q = Number(bar.value) / Number(bar.max); dip.stop(); playing = opening = false; wait = 0; x = q; label(); say(); still = 0; live.kick(); }));
  live.on(document, 'visibilitychange', () => { still = 0; live.kick(); });
  document.fonts?.ready.then(() => { for (const t of Object.values(tags)) t.w = t.h = 0; still = 0; live.kick(); });
  return live.stop;
}
