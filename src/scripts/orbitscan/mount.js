// Clock, slider, buttons and words of the second print, which a stereo camera saw from 30 places. One round of two shots, 13 s: the surface that one view sees grows until
// all 30 are in; then the camera goes close to the print and a blue edge crosses it: behind it the colors are gone, only the measured heights are left. It comes back as far as
// the middle. The round runs once, while most of the figure is in view, and rests there. "join" plays only when it is chosen, in three shots, 12 s: every view moves to its place and eight find none; the
// eight are put in all the same; the photographs give the places of all. A click on a small picture: the viewer stands in the place of that camera.
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { reserve, run } from '../stairbuild/figure.js';
import { stand } from '../firstpicture.js';
import { inView } from '../inview.js';

const RAD = Math.PI / 180, HALF = 150; // mm: half the side of the close-up (PATCH in scene.js)
const GO = 1, ACROSS = 4, BARE = 1.6, BACK = 2.4; // s, second shot: the edge sets off, it crosses the print, only the heights are left, it comes back to the middle
const VIEWS = 3.6, NEAR = GO + ACROSS + BARE + BACK + 0.6, JOIN = [5, 3, 4], STEP = 6; // s per shot; slider steps in one second of "join", so that every view has one of its own
const LAST = { views: VIEWS, heights: NEAR, join: JOIN[0] + JOIN[1] + JOIN[2] };
const FROM = 0.02, EVERY = 0.065, CAST = 0.55, SINK = 0.3; // s, first shot: the first of the other views, one after the next, its dots go down, they become part of the surface
const FLY = 1.2, BLEND = 0.4; // s: a flight of the camera; one picture gives way to the next
const LOOK = { // wide and narrow stage; at: the point looked at, mm; fit: in a window narrower than this (width by height) the camera steps back; pivot: dragging turns round this place on the center line of the print, not round the empty point between table and cameras
  views: [{ at: [-20, -220, 314], az: -88, el: 22, dist: 1195, fit: 1.3 }, { at: [40, -260, 356], az: -100, el: 21, dist: 1510 }],
  join: [{ at: [18, -300, 324], az: -73, el: 17, dist: 1255, fit: 1.3 }, { at: [20, -260, 360], az: -97, el: 14, dist: 1545 }],
  heights: [{ at: [0, 4, 0], az: -90, el: 48, dist: 505, fit: 1.4, pivot: 0 }, { at: [0, 2, 0], az: -90, el: 57, dist: 800, pivot: 0 }],
};
const CORNER = [115.5, 110, 0]; // mm, the corner of the print that lies on the right when a view is turned by 45 degrees: the name of that view stands beside it

export function mountOrbitScan(fig) {
  const $ = (s) => fig.querySelector(s), all = (s) => [...fig.querySelectorAll(s)], rm = matchMedia('(prefers-reduced-motion: reduce)'), W = JSON.parse(fig.dataset.words), canvas = $('.stage canvas'), old = $('canvas.old'), past = old.getContext('2d'), play = $('[data-act="play"]'), bar = $('[data-act="time"]'), through = $('[data-act="seat"]');
  const note = $('[data-out="note"]'), name = $('[data-out="name"]'), what = $('[data-out="what"]'), ends = all('.ends span'), pills = all('[data-step]'), tray = $('.tray'), strip = $('.tray div'), tag = $('.tag'), tagText = $('.tag p'), lines = all('.tag path'), sides = all('.sides span'), begin = stand(320);
  let S = null, T = null, w = 0, h = 0, small = false, N = 30, info = [], share = [], odd = -1, thumbs = [], pics = '', early = null, marked = '', last = '', still = 0, more = true, room = null;
  let step = rm.matches ? 'heights' : 'views', t = rm.matches ? NEAR : 0, playing = !rm.matches, on = true; // t: seconds in this step; on: the round goes on to the second shot
  let count = 0, hand = false, edge = rm.matches ? 0 : HALF, near = rm.matches ? 1 : 0, ghost = 0; // count: so many views, chosen with the slider, 0: the clock says it; hand: the slider was moved
  let seat = -1, sit = 0, wipe = 1, slide = null, spot = 11, custom = null, hover = -1, turned = 0, grabbed = false;
  const put = (e, s) => { if (e.textContent !== s) e.textContent = s; }, ease = (u, a, b) => smooth(clamp((u - a) / (b - a))), to = (v, goal, s, dt) => (v === goal ? v : rm.matches ? goal : goal > v ? Math.min(goal, v + dt / s) : Math.max(goal, v - dt / s));
  const across = (s) => lerp(HALF - 2 * HALF * smooth(clamp((s - GO) / ACROSS)), 0, smooth(clamp((s - GO - ACROSS - BARE) / BACK))), phrase = () => (step === 'join' ? part() : step === 'heights' && t >= GO + ACROSS ? 1 : 0); // where the edge is after s seconds; which sentence goes with this moment
  const part = () => (t <= JOIN[0] ? 0 : t <= JOIN[0] + JOIN[1] ? 1 : 2), start = (v) => 0.15 + 3.55 * ((v - 1) / (N - 2)) ** 0.85; // when a view begins to look for its place

  // ---- where every view is at the moment
  function moment() {
    let named = false; const frames = [], cover = new Array(N).fill(0), layers = {}, active = { v: -1, on: 0, reach: 1 }, home = (v) => { S.poses[v].copy(S.homes[v]); }, away = (v) => { S.poses[v].copy(S.wrong[v]); };
    const c = step === 'views' ? t : VIEWS; if (step !== 'join') for (let v = 0; v < N; v++) { // all in their own places; the surface shows those that are in
      const s = FROM + (v - 1) * EVERY, u = count ? (v < count ? 1 : 0) : v ? clamp((c - s) / CAST) : 1, out = count ? u : v ? clamp((c - s - CAST + 0.1) / SINK) : 1, k = ease(u, 0, 0.25), first = !count && !v ? 1 - ease(c, 0.1, 0.6) : 0, now = count && v === count - 1 ? 1 : first;
      home(v); cover[v] = smooth(out); frames.push({ on: lerp(0.62, 1, k), gray: 1 - k, hot: Math.max(now, u > 0 && u < 1 ? 1 : 0) }); if (now > 0.01) Object.assign(active, { v, on: now }); if (u > 0 && out < 1) layers[v] = { sweep: smooth(u), r: 0.44, on: 0.85 * (1 - smooth(out)) };
    } else { // the registration: x and q are the time in the shot, 0 .. 1
      const p = part(), x = hand ? (t * N) / JOIN[0] : 0, q = p === 1 ? clamp((t - JOIN[0]) / 2.5) : clamp((t - JOIN[0] - JOIN[1]) / 3.3);
      for (let v = 0; v < N; v++) {
        const { placed, wrong, from } = info[v], lost = !placed, mine = hand && !p && v === clamp(Math.ceil(x) - 1, 0, N - 1); let f = 1, gray = 0, hot = 0; home(v); cover[v] = 1;
        if (!p) {
          const u = !v ? 1 : hand ? (mine && lost ? 0.8 : clamp(x - v)) : clamp((t - start(v)) / 1.05); if (lost || wrong) away(v);
          if (u <= 0) { f = cover[v] = 0; } else if (u < 1) { // this view comes in
            const s = ease(u, 0.03, 0.46), m = ease(u, 0.46, 0.8), out = ease(u, 0.82, 1), ray = ease(u, 0.02, 0.14) * (1 - ease(u, 0.62, 0.82)); f = ease(u, 0, 0.14); hot = 1 - out; if (ray > 0.01) Object.assign(active, { v, on: ray, reach: s });
            if (lost) { gray = ease(u, 0.5, 0.66); f *= 1 - out; cover[v] = 0; layers[v] = { sweep: s, r: lerp(0.45, 0.3, out), gray, on: f * (s > 0 ? 1 : 0) }; }
            else { S.between(v, info[from].wrong ? S.wrong[from] : S.homes[from], wrong ? S.wrong[v] : S.homes[v], m); cover[v] = wrong ? 0 : ease(u, 0.72, 1); layers[v] = { sweep: s, r: lerp(0.47, wrong ? 0.42 : 0.52, out), on: s > 0 ? (wrong ? 1 : 1 - out) : 0, lift: lerp(3, 45, ease(u, 0.46, 0.66)) }; }
          } else if (lost) { f = cover[v] = 0; } else if (wrong) { cover[v] = 0; layers[v] = { sweep: 1, r: 0.42, lift: 45 }; }
          if (mine) { hot = 1; if (!lost) Object.assign(active, { v, on: 1, reach: 1 }); } if (v === odd && hand) named = u > 0.8;
        } else if (lost || wrong) {
          const late = clamp(lost ? v - 13 : 6, 0, 11) * 0.028, u = clamp((q - late) / (1 - 0.31)), back = p === 2, came = back || !lost ? 1 : ease(u, 0, 0.16), s = back || !lost ? 1 : ease(u, 0.1, 0.8), m = back ? ease(u, 0.02, 0.66) : 0, out = back ? ease(u, 0.72, 1) : 0;
          S.between(v, S.wrong[v], S.homes[v], m); if (v === odd) named = m < 0.3 && (back || hand); f = came; hot = came * (1 - out) * 0.6; cover[v] = out; layers[v] = { sweep: s, r: lerp(back ? 0.56 : lerp(0.42, 0.56, lost ? ease(u, 0.7, 1) : ease(u, 0, 0.3)), 0.52, out), on: s > 0.001 ? 1 - out : 0, lift: lost ? lerp(3, 45, ease(m, 0.6, 1)) : 45 };
        }
        frames.push({ on: f, gray, hot });
      }
    }
    return { frames, cover, layers, active, named };
  }

  function draw(dt) {
    const m = moment(), v = { pivot: -70, ...LOOK[step][small ? 1 : 0], ...custom }, k = smooth(sit), there = 1 - smooth(near * 1.7); m.frames.forEach((f, i) => { f.on *= k > 0 && i === spot ? 1 - ease(k, 0.55, 0.95) : 1 - k; if (i === hover) f.hot = 1; });
    S.cover(m.cover); S.layers(near < 1 ? m.layers : {}); S.shade(m.frames, there); S.rays(Math.max(0, m.active.v), m.active.v < 0 ? 0 : m.active.on * there * (1 - k), m.active.reach); S.photo(spot, ease(k, 0.8, 1), wipe); S.close(smooth(near), edge);
    const push = step === 'views' && !custom ? 1 + 0.12 * (1 - smooth(t / VIEWS)) : 1, a = S.stage.user.az, c = Math.cos(a), s = Math.sin(a), dy = v.at[1] - v.pivot; // the first shot ends a little closer than it begins
    let look = { target: S.aim.set(v.at[0] * c - dy * s, v.pivot + v.at[0] * s + dy * c, v.at[2]), az: v.az * RAD, el: v.el * RAD, dist: v.dist * push, fov: 30, fit: v.fit ?? 0 }, shift = v.shift ?? [0, 0]; const chair = seat >= 0 || sit > 0 ? S.seat(spot) : null; if (seat >= 0) look = chair; if (chair) shift = shift.map((q, i) => lerp(q, chair.shift[i], k));
    S.draw(look, dt, shift); old.style.opacity = ghost.toFixed(3); mark(m.named && seat < 0); beside();
  }
  function mark(show) { // the name beside the misplaced view and the line to a corner of its picture
    tag.classList.toggle('on', show); if (odd < 0 || step !== 'join') return; if (!room || room[2] !== w) room = [tagText.offsetWidth, tagText.offsetHeight, w];
    const [a, b] = S.asSeen(odd, CORNER), [tw, th] = room, side = a + 40 + tw < w, left = clamp(side ? a + 34 : a - 8, 8, w - tw - 8), top = clamp(side ? b - th / 2 : b + 26, 8, h - th - 8), end = side ? [left, top + th / 2] : [left + Math.min(28, tw / 2), top];
    tagText.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`; for (const l of lines) l.setAttribute('d', `M${a.toFixed(1)} ${b.toFixed(1)}L${end[0].toFixed(1)} ${end[1].toFixed(1)}`);
  }
  function beside() { // what lies on either side of the edge, above its far end
    const a = smooth(near * 3 - 2) * (1 - smooth(sit * 4)), P = a > 0 ? [HALF, -HALF].map((y) => S.project([edge, y, 0])).sort((p, q) => p[1] - q[1])[0] : [0, 0];
    sides.forEach((e, i) => { const q = a > 0 && (i ? P[0] + 14 + e.offsetWidth < w : P[0] - 14 - e.offsetWidth > 0) ? a * clamp((i ? HALF - 8 - edge : edge + HALF - 8) / 24) : 0; e.style.opacity = q.toFixed(2); if (a > 0) e.style.transform = `translate(${(P[0] + (i ? 10 : -10)).toFixed(1)}px, ${(P[1] - 6).toFixed(1)}px) translate(${i ? 0 : -100}%, -100%)`; });
  }

  // ---- the words
  function facts() {
    if (seat >= 0) return [W.view.replace('%', spot + 1).replace('%', N), W.seated]; if (step === 'heights') return ['', ''];
    if (step === 'views') { let n = count; if (!n) { n = 1; for (let v = 1; v < N; v++) if (t >= FROM + (v - 1) * EVERY + CAST) n = v + 1; } return [n === 1 ? W.one : W.many.replace('%', n), share.length ? W.share.replace('%', Math.floor(share[n - 1] * 100 + 1e-6)) : '']; }
    const p = part(); if (p) return [W.placed.replace('%', p === 2 && t > LAST.join - 0.9 ? N : info.filter((i) => i.placed).length).replace('%', N), '']; if (!hand) return [W.placed.replace('%', info.filter((i, v) => i.placed && (!v || t >= start(v) + 0.84)).length).replace('%', N), ''];
    const v = clamp(Math.ceil((t * N) / JOIN[0]) - 1, 0, N - 1), i = info[v], fill = (s) => s.replace('{gap}', Math.round(i.gap ?? 0)).replace('{mm}', Math.round(i.moved?.[0] ?? 0)).replace('{deg}', Math.round(i.moved?.[1] ?? 0)).replace('{score}', Math.round((i.score ?? 0) * 100));
    return [W.view.replace('%', v + 1).replace('%', N), fill(!v ? W.first : i.wrong && i.placed ? W.fooled : i.placed ? W.moved : W.lost)];
  }
  const label = () => { play.textContent = playing ? W.pause : W.play; };
  function say(force) {
    const sat = seat >= 0, now = sat ? 'seat' : step, key = [now, phrase(), small].join(), [a, b] = facts(); put(name, a); put(what, b);
    if (key !== marked || force) { marked = key; fig.dataset.now = now; pills.forEach((p) => p.setAttribute('aria-pressed', String(!sat && p.dataset.step === step))); through.setAttribute('aria-pressed', String(sat)); put(through, sat ? W.leave : W.seat); put(note, sat ? W.seat_text : W.steps[step].text[phrase()]); ends.forEach((s, i) => put(s, W.ends[now][i])); bar.setAttribute('aria-label', W.slider[now]); bar.min = now === 'views' ? 1 : 0; bar.max = { views: N, join: LAST.join * STEP }[now] ?? 100; }
    const v = String(Math.round(sat ? wipe * 100 : step === 'heights' ? ((edge + HALF) / (2 * HALF)) * 100 : step === 'join' ? t * STEP : Number.parseInt(a, 10) || N)), said = sat || step === 'heights' ? `${W.colors} ${v}%` : `${a}. ${b || note.textContent}`; if (bar.value !== v) bar.value = v; if (bar.getAttribute('aria-valuetext') !== said) bar.setAttribute('aria-valuetext', said);
    let any = false; thumbs.forEach((e) => { const i = Number(e.dataset.v), o = !sat && step === 'join' && !part() && t >= (hand ? ((i + 1) * JOIN[0]) / N - 0.01 : start(i) + 0.8); any ||= o; e.classList.toggle('on', o); }); tray.classList.toggle('on', any);
  }

  // ---- the clock
  function keep() { // the picture as it is now lies over the next one and fades
    if (rm.matches || !S) return; draw(0); old.width = canvas.width; old.height = canvas.height; past.drawImage(canvas, 0, 0); ghost = 1;
  }
  function go(next, at, cut = true) { // to a step, `at` seconds into it; cut: one picture gives way to the other, otherwise the camera flies there
    const was = step; if (cut) keep(); step = next; t = at; count = 0; hand = false; custom = null; seat = -1; if (cut) { sit = 0; near = next === 'heights' ? 1 : 0; } if (next === 'heights') edge = at ? 0 : HALF;
    const u = S.stage.user; if (!u.held) u.az = u.el = u.vaz = u.vel = 0; if (cut || was !== step) S.stage.leave(cut || rm.matches ? 1e-3 : FLY); if (rm.matches) near = next === 'heights' ? 1 : 0; still = 0;
  }
  function tick(real) {
    const dt = begin(real), u = S.stage.user; if (more) more = S.prepare(); // one set of dots per picture, before many of them move at once
    ghost = to(ghost, 0, BLEND, dt); if (!ghost && old.width) old.width = old.height = 0; near = to(near, step === 'heights' && seat < 0 ? 1 : 0, 0.8, dt);
    sit = clamp(sit + (seat >= 0 ? dt : -dt) / FLY); if (sit === 0 && seat < 0) slide = null; if (slide && sit === 1) { slide.t += dt; wipe = 1 - 0.5 * smooth(clamp((slide.t - 0.3) / 1.2)); if (slide.t > 1.6) slide = null; }
    if (playing && view.now && seat < 0 && dt > 0.002) {
      t = Math.min(LAST[step], t + dt); if (step === 'heights') edge = across(t);
      if (t === LAST[step]) { if (step === 'views' && on) go('heights', 0, false); else { playing = false; label(); } }
    }
    say(); const key = [step, t, count, edge, near, ghost, w, h, sit, wipe, hover, seat, u.az.toFixed(5), u.el.toFixed(5), S.stage.blending].join(); still = key === last ? still + dt : 0; last = key; if (still < 0.3) draw(dt); // a picture that rests is not drawn again
  }
  function take(v) { // into the place of camera v, or out of it again
    if (v < 0) { if (seat < 0) return; seat = -1; slide = null; S.stage.leave(rm.matches ? 0.01 : FLY); if (rm.matches) sit = 0; }
    else { playing = false; fetchBig(v); if (step !== 'views') go('views', VIEWS); t = VIEWS; count = 0; spot = seat = v; wipe = 1; slide = { t: 0 }; custom = null; const u = S.stage.user; u.az = u.el = u.vaz = u.vel = 0; S.stage.leave(rm.matches ? 0.01 : FLY); if (rm.matches) { sit = 1; wipe = 0.5; slide = null; } }
    label(); say(); still = 0; live.kick();
  }
  const fetchBig = (v) => { T?.(`${fig.dataset.folder}view_${String(v + 1).padStart(2, '0')}.webp`).then((x) => { if (spot === v && S) { S.use(v, x); still = 0; live.kick(); } else x.dispose(); }).catch(() => {}); };
  const at = (e) => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  const under = (e) => { if (!S || seat >= 0 || step === 'heights' || (step === 'join' && !part())) return -1; const [px, py] = at(e); let best = -1, d = Infinity; for (let v = 0; v < N; v++) { const o = S.outline(v); let c = false; for (let i = 0, j = 3; i < 4; j = i++) if (o[i][1] > py !== o[j][1] > py && px < ((o[j][0] - o[i][0]) * (py - o[i][1])) / (o[j][1] - o[i][1]) + o[i][0]) c = !c; if (c && o[0][2] < d) { d = o[0][2]; best = v; } } return best; };
  const along = (e) => { // how far the pointer is from the edge, px, and how far across it, mm
    const [px, py] = at(e), a = S.project([edge, -HALF, 0]), b = S.project([edge, HALF, 0]), u = clamp(((px - a[0]) * (b[0] - a[0]) + (py - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2)), x = px - lerp(a[0], b[0], u), y = py - lerp(a[1], b[1], u), c = lerp(-HALF, HALF, u), p = S.project([edge, c, 0]), q = S.project([edge + 10, c, 0]), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return { far: Math.hypot(x, y), mm: ((x * (q[0] - p[0]) + y * (q[1] - p[1])) / l / l) * 10 };
  };
  const slideTo = (mm) => { playing = on = false; t = NEAR; edge = clamp(mm, -HALF, HALF); label(); still = 0; live.kick(); };

  const live = run(fig, {
    make: async (phone, signal) => {
      const [{ createOrbitScene, loadTexture }, { loadOrbit }, { Vector3 }] = await Promise.all([import('./scene.js'), import('./data.js'), import('three')]), f = fig.dataset.folder; const [D, atlas, surface, colors, relief] = await Promise.all([loadOrbit(`${f}orbit.bin`, signal), ...[(pics = `${f}${phone ? 'photos_small' : 'photos'}.webp`), `${f}surface.webp`, `${f}print_colors.webp`, `${f}print_heights.webp`].map(loadTexture)]);
      info = D.h.views; N = info.length; odd = info.findIndex((i) => i.wrong && i.placed); tagText.textContent = W.wrong.replace('%', odd + 1); T = loadTexture; const any = new Uint8Array(D.sees[0].length); share = D.sees.map((s) => { let c = 0; for (let i = 0; i < any.length; i++) { any[i] |= s[i]; c += any[i]; } return c; }).map((c, _, l) => c / l[l.length - 1]); // share of the joined surface that the first views see
      const s = await createOrbitScene(canvas, D, { dpr: phone ? 1.75 : 2, atlas, surface, colors, relief }); s.aim = new Vector3(); return s;
    },
    ready(s) {
      S = s; more = true; if (!thumbs.length) thumbs = info.flatMap((i, v) => { if (i.placed) return []; const e = document.createElement('i'); e.dataset.v = v; e.style.backgroundImage = `url(${pics})`; e.style.backgroundPosition = `${(v % 6) * 20}% ${((v / 6) | 0) * 25}%`; strip.append(e); return [e]; }); S.resize(...S.stage.size); label(); say(true); draw(0);
      fig.orbitScan = { get scene() { return S; }, get step() { return step; }, get now() { return step; }, get shot() { return step === 'join' ? part() : step === 'heights' ? 1 : 0; }, get x() { return t; }, get of() { return LAST[step]; }, get seat() { return seat; }, get playing() { return playing; }, get edge() { return edge; }, play() { playing = on = true; label(); live.kick(); }, pause() { playing = false; label(); }, advance(dt) { still = 0; for (let q = dt; q > 1e-6; q -= 0.05) tick(Math.min(0.05, q)); }, take, go,
        at({ step: next = 'views', t: s = LAST[next], views = 0, edge: e = 0, seat: c = -1, wipe: cut = 0.5, look = null } = {}) { playing = false; step = next; t = s; count = views; hand = false; edge = e; near = next === 'heights' ? 1 : 0; ghost = 0; custom = look; seat = c; if (c >= 0) { spot = c; fetchBig(c); } sit = c >= 0 ? 1 : 0; wipe = cut; slide = null; const u = S.stage.user; u.az = u.el = u.vaz = u.vel = 0; still = 0; label(); say(true); draw(5); return t; } };
      if (early) { const f = early; early = null; f(); }
    },
    tick, size(a, b, s) { w = a; h = b; small = s; ghost = 0; S?.resize(a, b); still = 0; reserve(note, [...Object.values(W.steps).flatMap((s2) => s2.text), W.seat_text]); }, grab() { still = 0; },
  }), view = inView($('.stage'), () => live.kick());
  const act = (f) => (...a) => { if (S) f(...a); else early = () => f(...a); };
  live.on(play, 'click', act(() => {
    if (playing) playing = false; else { playing = true; hand = false; count = 0; if (step !== 'join') on = true; if (t >= LAST[step]) go(step === 'join' ? 'join' : 'views', 0); } label(); say(); still = 0; live.kick(); }));
  pills.forEach((b) => live.on(b, 'click', act(() => { const next = b.dataset.step, same = step === next && seat < 0; if (next === 'join') { go('join', rm.matches ? LAST.join : 0); playing = !rm.matches; } else if (next === 'views') { playing = false; if (seat >= 0) take(-1); else if (same) { count = 0; t = VIEWS; } else go('views', VIEWS, step === 'join'); } else if (!same) { on = playing = !rm.matches; go('heights', rm.matches ? NEAR : 0, step === 'join' || seat >= 0 || sit > 0); } label(); say(true); still = 0; live.kick(); })));
  live.on(bar, 'input', act(() => { const q = Number(bar.value); playing = on = false; if (seat >= 0) { slide = null; wipe = q / 100; } else if (step === 'heights') slideTo((q / 100) * 2 * HALF - HALF); else if (step === 'views') { count = q; t = VIEWS; } else { hand = true; t = q / STEP; } label(); say(); still = 0; live.kick(); }));
  live.on(through, 'click', act(() => take(seat >= 0 ? -1 : step === 'views' && count ? count - 1 : spot)));
  // the edge is taken with the mouse where it lies on the print; anything else turns the view
  const free = () => step === 'heights' && near === 1 && seat < 0; let down = null;
  canvas.addEventListener('pointerdown', (e) => { if (!S || e.button) return; turned = 0; down = [e.clientX, e.clientY]; if (e.pointerType === 'mouse' && free() && along(e).far < 13) { e.stopImmediatePropagation(); canvas.setPointerCapture(e.pointerId); grabbed = true; } }, true);
  canvas.addEventListener('pointermove', (e) => {
    if (!S) return; if (grabbed) { e.stopImmediatePropagation(); slideTo(edge + along(e).mm); return; } if (e.buttons) { turned += Math.abs(e.movementX); if (turned > 8 && playing) on = false; return; } if (e.pointerType !== 'mouse') return; // who turns the view keeps this shot: it ends, and the next one does not come
    const v = under(e), c = v >= 0 ? 'pointer' : free() && along(e).far < 13 ? 'ew-resize' : ''; if (canvas.style.cursor !== c) canvas.style.cursor = c; if (v !== hover) { hover = v; still = 0; live.kick(); }
  }, true);
  const drop = (e) => { if (!grabbed && down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) { const v = under(e); if (v >= 0) take(v); } down = null; grabbed = false; }; live.on(canvas, 'pointerup', drop); live.on(canvas, 'pointercancel', () => { down = null; grabbed = false; });
  live.on(canvas, 'pointerleave', () => { if (hover >= 0) { hover = -1; still = 0; live.kick(); } }); live.on(document, 'visibilitychange', () => { still = 0; live.kick(); });
  say(true); return () => { view.stop(); live.stop(); };
}
