// Clock, buttons, the ball by hand and the words of the scanned extruder with its mount. The 3D scene and its data come with the first look at the figure.
// The story goes on by itself, with one short sentence per step; a step that the visitor chose plays once and rests, with its full text. A jump goes through black and nothing runs backward.
import { createGhost } from '../printcell/ghost.js';
import { clamp, smooth } from '../printcell/pack.js';
import { dipper, reserve, run } from '../stairbuild/figure.js';
import { createCourse, FIRST, STEPS, sweepAt } from './course.js';

const FLY = 1.2, REACH = 100, HIGH = 185, PLACES = [2, 3, 4]; // s: a flight; mm: how far the ball goes; places of step 4 in MARKS
const deg = (a) => Math.round((((((a * 180) / Math.PI + 180) % 360) + 360) % 360) - 180);

export function mountScanFit(fig) {
  const $ = (s) => fig.querySelector(s), out = (k) => $(`[data-out="${k}"]`), rm = matchMedia('(prefers-reduced-motion: reduce)'), W = JSON.parse(fig.dataset.words), C = createCourse(W), canvas = $('.stage canvas'), dip = dipper(canvas), ghost = createGhost(canvas), grip = $('.grip'), play = $('[data-act="play"]'), sweep = $('[data-act="sweep"]'), turn = $('[data-act="turn"]');
  const views = [...fig.querySelectorAll('[data-view]')], vers = [...fig.querySelectorAll('[data-ver]')], spots = [...fig.querySelectorAll('[data-place]')], leads = [...fig.querySelectorAll('.lead polyline')], tags = [...fig.querySelectorAll('.tag')], lines = [out('name'), out('what'), out('note')], ink = [1, 1, 1], mark = { place: 0, a: 0 };
  let S = null, M = null, T = C.total - FIRST, playing = !rm.matches, goal = null, stopped = false, mine = null, at = [-60, 74], place = null, shown = '', seen = null, w = 0, h = 0, roof = 0, last = '', rest = 0, said = '', wanted = [], blue = false, lean = -1, first = null, pull = null, tap = null, series = false, more = 0, stay = 0, own = ''; // series: the visitor lets all versions run; more: the label that only the visitor gets; stay, own: the visitor turned the view of this step, so it waits (s) and has its full text
  const auto = () => series || (playing && (own !== C.step(T) || (own === 'versions' && T < C.rest.versions))), busy = () => playing || goal !== null || dip.step !== '', label = () => { play.textContent = busy() ? W.pause : W.play; }, dim = () => (canvas.style.opacity === '' ? 1 : Number(canvas.style.opacity));

  // ---- the ball: always outside the machine, pushed along the slice where it would touch
  function settle([r, z]) {
    const low = M.BALL + M.BED; r = clamp(r, -REACH, REACH); z = clamp(z, low, HIGH);
    for (let i = 0; i < 40; i++) { const v = S.free(r, z) - M.BALL - 0.15; if (v >= 0) return [r, z]; const a = S.free(r + 1.5, z) - S.free(r - 1.5, z), b = S.free(r, z + 1.5) - S.free(r, z - 1.5), l = Math.hypot(a, b) || 1; r = clamp(r - (a / l) * (v - 0.1), -REACH, REACH); z = clamp(z - (b / l) * (v - 0.1), low, HIGH); }
    return null;
  }
  const fits = () => S.ballAt.gap >= M.AIR, air = () => { const g = S.ballAt.gap; return Math.abs(g - M.AIR) < 0.05 ? (Math.floor(g * 100) / 100).toFixed(2) : g.toFixed(1); }; // one decimal; next to the limit two, cut off, so that the number and the words agree: 2.96, less than 3

  // ---- numbers in the picture: a short line leads from the place to its number
  function number(i, p, to, text, on, lead = true) {
    const q = on > 0.01 && S.project(p), a = (on * dim()).toFixed(2); leads[i].style.opacity = tags[i].style.opacity = q ? a : '0'; if (!q) return;
    const t = tags[i]; if (t.textContent !== text) { t.textContent = text; t.classList.toggle('lim', !/\d$|mm$/.test(text)); } const W2 = t.offsetWidth / 2, H2 = t.offsetHeight / 2, x = clamp(q[0] + to[0], W2 + 6, w - W2 - 6), y = clamp(q[1] + to[1], Math.max(roof + 4, 6) + H2, h - H2 - 6), dx = q[0] - x, dy = q[1] - y, k = Math.min(1, Math.min(W2 / (Math.abs(dx) || 1e-6), H2 / (Math.abs(dy) || 1e-6))), l = Math.hypot(dx, dy) * (1 - k);
    t.style.transform = `translate(${(x - W2).toFixed(1)}px,${(y - H2).toFixed(1)}px)`; leads[i].setAttribute('points', lead && l > 14 ? `${(x + dx * k).toFixed(1)},${(y + dy * k).toFixed(1)} ${(q[0] - (dx / (l || 1)) * 4 * (1 - k)).toFixed(1)},${(q[1] - (dy / (l || 1)) * 4 * (1 - k)).toFixed(1)}` : '');
  }
  const V = (a, b) => ({ x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2 }), mm = (v) => `${v.toFixed(1)} mm`;

  // ---- the words: what they say is true for the picture above them. A text that changes fades out and in
  function say() {
    const [id, k] = (dip.step || `${C.step(T)}/${C.version(T)}`).split('/'), i = Number(k ?? 0), to = dip.step !== '', open = !to && T >= C.open - 0.3, self = auto(), ok = id === 'free' && open && fits(), spot = !to && place !== null ? W.places[place] : null, key = [id, i, to, open, ok, place, self].join(); if (key === said) return; said = key; fig.dataset.now = id;
    wanted = { scan: () => [W.scan.name, W.scan.what, self ? W.scan.short : W.scan.text], free: () => [open ? (ok ? W.free.fits : W.free.tight) : W.free.name, self || !open ? '' : ok ? W.free.fits_what : W.free.tight_what, self ? W.free.short : W.free.text], versions: () => (self ? [W.run.name, W.run.when, W.run.text] : [`${W.version} ${i + 1}`, W.versions[i].when, W.versions[i].text]), robot: () => [spot?.name ?? W.robot.name, spot || self ? '' : W.robot.what, spot?.text ?? (self ? W.robot.short : W.robot.text)] }[id](); blue = ok;
    views.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === id))); vers.forEach((b, q) => b.setAttribute('aria-pressed', String(id === 'versions' && q === i))); spots.forEach((b, q) => b.setAttribute('aria-pressed', String(q === place && !to)));
  }
  const words = (dt, now = rm.matches) => lines.forEach((e, i) => { if (now) ink[i] = 0; const same = e.textContent === wanted[i]; if (same && ink[i] === 1) return; if (same && now) { ink[i] = 1; e.style.opacity = ''; return; } ink[i] = same ? Math.min(1, ink[i] + dt / 0.25) : Math.max(0, ink[i] - dt / 0.15); if (!same && !ink[i]) { e.textContent = wanted[i]; if (!i) e.classList.toggle('blue', blue); if (now) ink[i] = 1; } e.style.opacity = ink[i] === 1 ? '' : ink[i].toFixed(2); });
  function hands(s) { // slider positions and the grip on the ball follow the picture
    const p = Math.round(s.sweep * 1000) / 10, a = deg(S.stage.user.az); if (Math.abs(Number(sweep.value) - p) > 0.05) sweep.value = String(p); sweep.setAttribute('aria-valuetext', `${Math.round(p)}% ${W.scan.done}`);
    if (s.view === 'free' && Number(turn.value) !== a) turn.value = String(a); turn.setAttribute('aria-valuetext', `${turn.value}°`);
    const on = s.show > 0.5; grip.style.visibility = on ? 'inherit' : 'hidden'; if (!on) return; const [x, y] = S.project(S.ballAt.p); grip.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`;
    const g = air(); if (grip.getAttribute('aria-valuenow') !== g) { grip.setAttribute('aria-valuenow', g); grip.setAttribute('aria-valuetext', `${g} mm, ${fits() ? W.free.fits_what : W.free.tight_what}`); }
  }

  // ---- picture
  function draw(dt, now = false) { // now: everything stands at once
    const s = C.at(T); if (s.show > 0) { const p = settle(mine ?? s.ball); if (p) at = p; s.ball = at; } if (place !== null) { s.place = PLACES[place]; s.view = M.MARKS[s.place].view; } if (auto() && s.view === 'versions') s.mark = 0; // a number needs more time than one version has in the run
    if (!now && seen?.view === 'versions' && (s.ver !== seen.ver || Math.abs(s.tint - seen.tint) > 0.3)) { S.frame(0, seen); ghost.take(); ghost.fade(0.3); } // parts that were new turn gray, or gold again, without a jump
    more = now ? Number(!auto()) : clamp(more + (auto() ? -dt : dt) / 0.3);
    if (now) Object.assign(mark, { place: s.place, a: s.mark }); else if (mark.place !== s.place) { mark.a = Math.max(0, mark.a - dt / 0.25); if (!mark.a) mark.place = s.place; } else mark.a += clamp(s.mark - mark.a, -dt / 0.25, dt / 0.35); s.place = mark.place; s.mark = mark.a; // one place after the other
    if (s.view !== shown) { const u = S.stage.user; if (shown && !now) S.stage.leave(FLY); u.az = u.el = u.vaz = u.vel = 0; shown = s.view; } seen = s;
    S.frame(dt, s); hands(s); const { lines: L } = M.MARKS[s.place];
    if (s.show > 0) { const to = at[0] < 0 ? -1 : 1, up = smooth((at[1] - 95) / 30), wide = clamp(h / 530, 1, 2); lean = now ? to : lean + (to - lean) * (1 - Math.exp(-dt * 9)); number(0, S.ballAt.p, [lean * (54 + 64 * up) * wide, (-44 + 30 * up) * wide], `${air()} mm`, s.show, false); /* beside the side plate, not on it */ number(1, S.inSlice(-66, M.BALL + M.BED), [0, 20], W.low, s.show * more, false); tags[0].classList.toggle('tight', !fits()); }
    else { tags[0].classList.remove('tight'); [0, 1].forEach((i) => { const l = L[i]; if (l) number(i, l.level ? { x: l.line[0][0], y: l.line[0][1], z: 0 } : V(...l.line), [l.to[0] * Math.min(w, h * 1.6), l.to[1] * h], l.mm ? mm(l.mm) : W.level, s.mark, !l.level); else number(i, null, null, '', 0); }); }
  }
  const put = () => { draw(0, true); S.land(seen); draw(0, true); say(); }; // the picture without a way there
  function cut(change, step) { // through black
    const set = () => { change(); shown = ''; put(); label(); rest = 0; }; if (rm.matches) set(); else dip.go(set, step); label(); live.kick();
  }
  function tick(dt) {
    dip.tick(dt); ghost.step(dt); const go = playing || goal !== null, u = S.stage.user;
    if (stay > 0 && !u.held) stay -= dt;
    if (go && !dip.step) { if (!playing || stay <= 0 || T < C.rest[C.step(T)]) T += dt; if (C.step(T) !== own) own = ''; if (goal !== null && T >= goal) { T = goal; goal = null; series = false; label(); } else if (T >= C.total) { T = C.total; own = ''; if (!u.held) cut(() => { T = 0; place = null; }, 'scan'); } if (C.step(T) !== 'free') mine = null; }
    const fly = S.stage.blending, now = [Object.values(C.at(T)), mine, place, mark.place, mark.a, more, dim(), dip.step, w, h, u.az.toFixed(5), u.el.toFixed(5)].join(); rest = now === last && !(fly && !stopped) ? rest + dt : 0; last = now; if (rest < 0.3) draw(stopped && fly ? 0 : dt); say(); words(dt); // a picture that rests is not drawn again; Pause also holds the camera in its flight
  }

  // ---- choices of the visitor
  const calm = () => { playing = stopped = series = false; goal = null; stay = 0; own = ''; dip.stop(); };
  function step(id) { // the next step by its way there, any other one through black; it plays once and rests
    const now = C.step(T), next = STEPS[STEPS.indexOf(now) + 1] === id && T >= C.rest[now] - 0.01 && place === null, back = place !== null && id === 'robot'; calm(); series = id === 'versions' && !rm.matches; if (back && !rm.matches) { place = null; T = C.rest.robot; label(); live.kick(); return; }
    if (next && !rm.matches) { T = C.starts[id]; goal = C.rest[id]; mine = null; label(); live.kick(); return; }
    cut(() => { place = mine = null; T = rm.matches ? C.rest[id] : { scan: 0, free: C.open, versions: C.grow[0], robot: C.starts.robot }[id]; if (!rm.matches) goal = C.rest[id]; }, id);
  }
  function version(i) { // the next one grows, any other one through black
    const now = C.version(T), here = C.step(T) === 'versions', to = C.done[i] + 0.05; calm(); if (here && now === i && T >= C.done[i]) T = to; else if (here && i === now + 1 && !rm.matches) { T = C.grow[i]; goal = to; } else return cut(() => { T = to; }, `versions/${i}`); label(); live.kick();
  }
  function spot(i) { calm(); const set = () => { T = Math.max(T, C.rest.robot); place = i; }; if (rm.matches) cut(set, ''); else { set(); label(); live.kick(); } }
  function move(p) { const q = settle(p); if (!q) return; calm(); T = Math.max(T, C.open); if (T > C.rest.free) T = C.rest.free; mine = q; label(); rest = 0; live.kick(); }

  const live = run(fig, {
    make: async (phone, signal) => {
      const [scene, { load }] = await Promise.all([import('./scene.js'), import('./data.js')]), [scan, mount] = await Promise.all([load(fig.dataset.scan, signal), load(fig.dataset.mount, signal)]); M = scene;
      return scene.createScanScene(canvas, { dpr: phone ? 1.75 : 2, shadow: phone ? 1536 : 2560 }, { scan, mount });
    },
    ready(s) {
      S = s; S.resize(...S.stage.size); label(); shown = ''; put(); words(0, true);
      fig.scanFit = {
        scene: S, course: C, get T() { return T; }, get step() { return C.step(T); }, get playing() { return busy(); }, get ball() { return { at, gap: S.ballAt.gap, fits: fits() }; }, play() { calm(); playing = true; label(); live.kick(); }, pause() { calm(); stopped = true; label(); }, advance(dt) { rest = 0; for (let t = dt; t > 1e-6; t -= 0.05) tick(Math.min(0.05, t)); }, move,
        at({ view = 'scan', sweep: v, ball, ver, grow = 1, place: q = null, time, az = 0, el = 0 } = {}) { calm(); mine = null; place = null; T = time ?? (view === 'scan' ? (v === undefined ? C.rest.scan : v >= 1 ? C.rest.scan : sweepAt(v)) : view === 'versions' && ver !== undefined ? (grow < 1 ? C.grow[ver] + grow * (C.done[ver] - C.grow[ver]) : C.done[ver] + 0.05) : C.rest[view]); if (view === 'free' && ball) mine = ball; if (view === 'robot') place = q; dip.off(); shown = ''; put(); Object.assign(S.stage.user, { az, el }); put(); words(0, true); label(); rest = 0; live.kick(); return T; },
      };
      if (first) { const f = first; first = null; f(); }
    },
    tick, size(a, b) { w = a; h = b; const top = views[0].parentElement.getBoundingClientRect(), pic = canvas.getBoundingClientRect(); roof = top.top < pic.top + 60 ? top.bottom - pic.top : 0; S?.resize(a, b); rest = 0; /* roof: lower edge of the buttons, if they stand in the picture */ reserve(out('note'), [W.scan.text, W.free.text, W.robot.text, ...W.versions.map((v) => v.text), ...W.places.map((v) => v.text)]); }, grab(moved) { rest = 0; stopped = false; dip.stop(); if (moved && playing) { stay = 6; own = C.step(T); } label(); },
  });
  const act = (f) => (...a) => { if (S) f(...a); else first = () => f(...a); };
  live.on(play, 'click', act(() => {
    if (busy()) { calm(); stopped = true; } else { const was = stopped; calm(); playing = true; if (place !== null) T = C.total; else if (mine) T = C.starts.versions; else if (!was) T = C.onward(T); } label(); rest = 0; live.kick();
  }));
  views.forEach((b) => live.on(b, 'click', act(() => step(b.dataset.view)))); vers.forEach((b, i) => live.on(b, 'click', act(() => version(i)))); spots.forEach((b, i) => live.on(b, 'click', act(() => spot(i))));
  live.on(sweep, 'input', act(() => { const v = Number(sweep.value) / 100; calm(); T = v >= 1 ? C.rest.scan : sweepAt(v); label(); rest = 0; live.kick(); }));
  live.on(turn, 'input', act(() => { const u = S.stage.user; calm(); if (T < C.open) T = C.open; u.az = (Number(turn.value) * Math.PI) / 180; u.vaz = 0; label(); rest = 0; live.kick(); }));
  // the ball by mouse, finger or arrow keys; a click into the slice brings it there
  const spotOf = (e) => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  live.on(grip, 'pointerdown', act((e) => { if (e.button) return; e.preventDefault(); grip.focus({ preventScroll: true }); grip.setPointerCapture(e.pointerId); const [x, y] = spotOf(e), p = S.project(S.ballAt.p); pull = [p[0] - x, p[1] - y]; move(at); }));
  live.on(grip, 'pointermove', (e) => { if (!pull || !S) return; const [x, y] = spotOf(e); move(S.under(x + pull[0], y + pull[1])); });
  for (const n of ['pointerup', 'pointercancel']) live.on(grip, n, () => { pull = null; });
  live.on(grip, 'keydown', act((e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!d) return; e.preventDefault(); const k = e.shiftKey ? 10 : 2; const p = mine ?? at; move([p[0] + d[0] * k, p[1] + d[1] * k]); }));
  live.on(canvas, 'pointerdown', (e) => { tap = [e.clientX, e.clientY]; });
  live.on(canvas, 'pointerup', (e) => { if (!S || !tap || shown !== 'free' || T < C.open || Math.hypot(e.clientX - tap[0], e.clientY - tap[1]) > 6) return; const p = S.under(...spotOf(e)); if (Math.abs(p[0]) <= REACH + 6 && p[1] > -8 && p[1] < HIGH + 6) move(p); });
  live.on(document, 'visibilitychange', () => { rest = 0; live.kick(); });
  return live.stop;
}
