// Clock, steps, views and the comparison with the render, operated like the figure of Xiayan Road Station on the same page (../skyline/mount.js). The scene comes with the first look at the figure.
import { clamp, lerp } from '../printcell/pack.js';
import { dipper, reserve, run } from '../stairbuild/figure.js';

const END = 4, LAST = 'lattice', OPEN = 4.6, LEAVE = 1.8, REST = 2.8, TOUR = 37, MEET = 1.3, NEAR = 0.35, WIDE = 9, ease = (u) => { u = clamp(u); return Math.min(1, u * u * u * (u * (6 * u - 15) + 10)); }; // seconds: finished station before the story starts (long enough to read that the gold cups are not part of the building), the way from it to the two cups, before the story starts again (one slow swing), until the cups touch; half the distance of the cups at rest and when they are raised

export function mountLanling(fig) {
  const $ = (q) => fig.querySelector(q), all = (q) => [...fig.querySelectorAll(q)], rm = matchMedia('(prefers-reduced-motion: reduce)'), W = JSON.parse(fig.dataset.words), names = Object.keys(W.steps);
  const stage = $('.stage'), canvas = $('canvas'), play = $('[data-act="play"]'), range = $('.time input'), pills = all('[data-step]'), eyes = all('[data-view]'), note = $('[data-out="note"]'), both = $('[data-act="render"]'), shot = $('.shot'), img = $('.shot img'), wipe = $('.wipe');
  let S = null, M = null, crop = null, T = 0, tour = 0, home = true, view = 'station', playing = !rm.matches, frozen = false, opening = false, leaving = false, own = false, gone = 0, seek = null, goal = null, fly = null, wait = 0, calm = 0, place = 0, bare = 0, gilt = 1, sway = 0, night = 1, step = '';
  let on = false, ready = false, x = 100, slide = null, hold = null, w = 0, h = 0, first = null, said = '', last = '', rest = 0; // gilt: how much of the cups is there above the station; gone: how far the station has left before the story; frozen: stopped by the button, everything keeps its place
  const dip = dipper(canvas), live = () => S && fig.classList.contains('is-live'), press = (b, v) => b.setAttribute('aria-pressed', String(v)), user = () => S.stage.user, placed = () => (home ? END : M.placeAt(T)), label = () => { play.textContent = playing ? W.pause : W.play; };
  const front = () => { const u = user(); u.az = u.el = u.vaz = u.vel = 0; }, glide = (s) => { fly = rm.matches ? null : { pose: S.pose(), t: 0, s }; if (rm.matches) front(); };
  function mark() {
    const k = dip.step || seek?.step || (leaving ? names[0] : home ? LAST : M.byStep(T)), text = on ? W.render_note : home && !leaving && !seek && !dip.step ? (view === 'square' ? W.square : view === 'cups' ? W.cups : W.done) : W.steps[k].text; if (text !== said) { said = text; note.textContent = text; }
    if (k !== step) { step = k; range.setAttribute('aria-valuetext', W.steps[k].name); } pills.forEach((b) => press(b, b.dataset.step === k && !on)); eyes.forEach((b) => press(b, !on && !leaving && !dip.step && (seek ? seek.step === LAST : home) && b.dataset.view === view)); press(both, on);
  }
  function halt() { dip.stop(); frozen = opening = leaving = false; goal = seek = null; wait = 0; }
  function arriveHome() { T = M.TOTAL; home = true; tour = 0; if (rm.matches && playing) { playing = false; label(); } }
  // ---- steps: forward the story hurries on, to an earlier step it goes through black
  function back(to, k) { const f = () => { T = to; home = false; view = 'station'; fly = null; place = bare = gone = sway = 0; leaving = false; gild(); if (!user().held) front(); wait = 0.2; }; if (rm.matches) f(); else dip.go(f, k); }
  function go(to, seconds, k) { glide(seconds); home = false; view = 'station'; calm = 0; seek = { from: T, to, t: 0, s: seconds, step: k }; if (rm.matches) { T = to; seek = null; place = bare = 0; if (k === LAST) arriveHome(); gild(); } }
  function show(k) { // a step from its start; while the figure is paused, the picture that explains it
    own = true; if (on) compare(false); const was = leaving || gone > 0; halt(); if (k === LAST && home) { if (view !== 'station') look('station'); else if (was) glide(0.9); return; }
    const to = k === LAST ? M.TOTAL : playing ? M.STEPS[k][0] + 0.01 : M.STEPS[k][1] - 0.02; if (to < T - 0.6) back(to, k); else if (Math.abs(to - T) > 0.02 || home) go(to, clamp(0.8 + Math.abs(to - T) * 0.12, 0.9, 2.4), k);
  }
  function start() { // from the finished station the cups stay and the station fades
    opening = own = false; if (rm.matches) return back(0, names[0]); leaving = true; gone = 0; glide(LEAVE); view = 'station';
  }
  function look(name) { // the finished station from another place
    own = true; if (on) compare(false); const far = !home; halt(); glide(2.2); calm = 0; if (far) { if (rm.matches) arriveHome(); else seek = { from: T, to: M.TOTAL, t: 0, s: 1.8, step: LAST }; } view = name; tour = 0; if (rm.matches) { place = name === 'square' ? 1 : 0; bare = name === 'cups' ? 1 : 0; gild(); }
  }
  // ---- the render over the model, seen from its own place
  function lay() { if (!crop || !w) return; const c = crop(w / h), k = w / (c.u1 - c.u0); Object.assign(img.style, { left: `${-c.u0 * k}px`, top: `${-c.v0 * k}px`, width: `${c.w * k}px`, height: `${c.h * k}px` }); shot.classList.toggle('is-inset', c.v0 < -1 || c.v1 > c.h + 1); split(x); }
  function split(v) { x = clamp(v, 0, 100); shot.style.clipPath = `inset(0 ${(100 - x).toFixed(2)}% 0 0)`; wipe.style.left = `${x}%`; wipe.setAttribute('aria-valuenow', String(Math.round(x))); fig.classList.toggle('is-left', x < 22); fig.classList.toggle('is-right', x > 80); }
  function load() { // the render comes with the figure, so that the comparison does not have to wait for it
    if (!crop || !w) return; const c = crop(w / h), old = img.getAttribute('src'), src = ((w * c.w) / (c.u1 - c.u0)) * Math.min(2, devicePixelRatio || 1) > 1700 ? img.dataset.large : img.dataset.src; if (old === src || old === img.dataset.large) return;
    img.onload = () => { ready = true; arrive(); }; img.onerror = () => { if (!on) return img.removeAttribute('src'); compare(false); both.hidden = true; }; img.src = src;
  }
  function compare(v) {
    if (v === on) return; if (v && (view !== 'square' || !home)) look('square'); halt(); if (v && !home) { if (rm.matches) arriveHome(); else seek = { from: T, to: M.TOTAL, t: 0, s: 1.6, step: LAST }; } on = v; hold = null;
    if (v) { load(); split(100); lay(); if (rm.matches) sway = 0; }
    else { if (document.activeElement === wipe) both.focus({ preventScroll: true }); fig.classList.remove('is-shot'); wipe.tabIndex = -1; slide = null; tour = 0; wait = 1; } mark(); arrive();
  }
  const settled = () => place >= 1 && Math.abs(sway) < 0.002;
  function arrive() { if (on && ready && settled() && !fig.classList.contains('is-shot')) { sway = 0; fig.classList.add('is-shot'); wipe.tabIndex = 0; slide = rm.matches || hold !== null ? null : { t: -0.7 }; if (!slide) split(hold ?? 50); } rest = 0; loop.kick(); }
  function draw(dt) {
    const s = placed(), a = ease(gone), story = !home, apart = gone > 0 ? lerp(NEAR, WIDE, a) : story && T < MEET ? WIDE * (1 - (T / MEET) ** 2) : gilt > 0 || s >= 3.86 ? NEAR : 0;
    S.frame(dt, s, { at: leaving ? 'start' : view === 'cups' ? 'cups' : null, fly: fly && { from: fly.pose, u: ease(fly.t) }, place: ease(place), apart, sway, fade: 1 - ease(gone * 1.3), touch: story && T > MEET && T < 5 ? Math.min(1, (T - MEET) / 0.08) * Math.exp(-(T - MEET) * 3) : 0, bare: ease(bare), night, cups: M.soft(gilt) });
    if (goal === null) range.value = String(1000 * (leaving ? 1 - ease(gone * 1.3) : T / M.TOTAL));
  }
  const gild = (dt = 9) => { const s = placed(), to = clamp((s - 3.86) / 0.14), k = rm.matches ? 1 : dt / 0.45; gilt = Math.min(gilt + clamp(to - gilt, -k, k), clamp((s - 3) / 0.4)); }; // the cups come and go in half a second at least, however fast the slider is pulled
  function tick(dt) {
    dip.tick(dt); const u = user(); if (!frozen) {
      if (fly && (fly.t += dt / fly.s) >= 1) fly = null;
      if (seek) { seek.t = Math.min(1, seek.t + dt / seek.s); T = lerp(seek.from, seek.to, ease(seek.t)); if (seek.t >= 1) { const k = seek.step; seek = null; if (k === LAST) arriveHome(); } }
      else if (goal !== null) { T += (goal - T) * (1 - Math.exp(-dt * 12)); if (Math.abs(goal - T) < 0.01) { T = goal; goal = null; if (T >= M.TOTAL) arriveHome(); } }
      else if (playing && !on && !dip.busy && (wait -= dt) < 0) {
        if (leaving) { if ((gone += dt / LEAVE) >= 1) { leaving = false; gone = 0; home = false; T = tour = 0; fly = null; gild(); } }
        else if (!home) { T += dt; if (T >= M.TOTAL) arriveHome(); } else if ((tour += dt) >= (opening ? OPEN : own ? TOUR : REST)) start(); // the long stay only where a visitor has chosen or turned the station
      }
      if (!leaving && gone > 0) gone = Math.max(0, gone - dt / 0.8);
      const to = view === 'square' ? 1 : 0; if (place !== to) place = to ? Math.min(1, place + dt / 2.4) : Math.max(0, place - dt / 1.8); const b = view === 'cups' ? 1 : 0; if (bare !== b) bare = b ? Math.min(1, bare + dt / 1.6) : Math.max(0, bare - dt / 1.2);
      if (playing || on || fly || !home) { const aim = home && playing && !leaving && !on ? Math.sin(tour * 0.17) * M.soft(tour / 4) : 0; sway += (aim - sway) * (1 - Math.exp(-dt * (on ? 5 : 2.6))); if (!aim && Math.abs(sway) < 0.002) sway = 0; } // the finished station turns very slowly to both sides
      if (on && !fig.classList.contains('is-shot') && settled()) arrive();
      gild(dt);
    }
    if (slide) { slide.t += dt / 1.1; if (slide.t > 0) split(lerp(100, 50, ease(slide.t))); if (slide.t >= 1) slide = null; }
    if (u.held) own = true; calm -= dt; if (!u.held && (place > 0 || on || (calm < 0 && !frozen && (playing || seek || fly)))) { const k = Math.exp(-dt / (place > 0 ? 0.3 : 0.7)); u.az = (u.az - 2 * Math.PI * Math.round(u.az / (2 * Math.PI))) * k; u.el *= k; if (place > 0) u.vaz = u.vel = 0; if (Math.abs(u.az) + Math.abs(u.el) < 1e-4) u.az = u.el = 0; } mark();
    const now = [T, home, gone, view, place, bare, gilt, sway.toFixed(5), fly?.t, u.az.toFixed(5), u.el.toFixed(5), w, h].join(); rest = now === last ? rest + dt : 0; last = now; if (rest < 0.6) draw(dt); // a picture that rests is not drawn again
  }
  const loop = run(fig, {
    make: async () => { const [{ createLanling }, m, v] = await Promise.all([import('./scene.js'), import('./model.js'), import('./views.js')]); M = m; crop = (a) => ({ ...v.crop(a), w: v.RENDER.w, h: v.RENDER.h }); try { return await createLanling(canvas, { dpr: 2, shadow: 16 }); } catch (e) { $('.spare').replaceChildren($('template').content.cloneNode(true)); throw e; } },
    ready(scene) {
      S = scene; dip.off(); halt(); T = M.TOTAL; tour = 0; home = true; view = 'station'; fly = null; place = bare = gone = sway = 0; gild(); label(); mark(); draw(0); lay(); if (playing) opening = true; // the finished station stands for a moment before the story starts from the two cups
      fig.lanling = { scene: S, play() { if (!playing) play.click(); }, pause() { if (playing) play.click(); }, advance(dt) { rest = 0; tick(dt); }, get s() { return placed(); }, get T() { return T; }, get step() { return step; }, get view() { return view; }, get place() { return place; }, get x() { return x; }, get home() { return home; },
        /** step: 0 to 4 or a name; view: station, square, cups; night: 1 dusk, 0 day; render: true or the share of the render; turn: [degrees around, degrees up]; sway: -1 to 1 */
        at({ step: k = END, view: v = 'station', night: n = 1, render = false, turn = null, sway: q = 0 } = {}) { playing = false; label(); halt(); dip.off(); fly = null; if (on) compare(false); front(); const s = typeof k === 'string' ? names.indexOf(k) : clamp(k, 0, END); home = s >= END; T = home ? M.TOTAL : M.timeAt(s); tour = gone = 0; gild(); view = v; night = n; sway = q; place = v === 'square' ? 1 : 0; bare = v === 'cups' ? 1 : 0; calm = 0; if (turn) { user().az = (turn[0] * Math.PI) / 180; user().el = (turn[1] * Math.PI) / 180; } if (render !== false) { compare(true); hold = render === true ? 50 : render; fly = null; place = 1; sway = 0; slide = null; arrive(); split(hold); } mark(); draw(0); return s; } };
      if (first) { const f = first; first = null; f(); } }, // chosen while the figure was loading
    tick, size(a, b) { w = a; h = b; rest = 0; reserve(note, [...Object.values(W.steps).map((q) => q.text), W.done, W.square, W.cups, W.render_note]); lay(); if (!img.getAttribute('src')) load(); }, grab(moved) { calm = 3; rest = 0; if (moved && view === 'square' && !on) { frozen = false; glide(1.2); view = 'station'; } },
  });
  const then = (f) => { if (live()) { f(); rest = 0; mark(); loop.kick(); } else first = f; };
  loop.on(play, 'click', () => { playing = !playing; wait = 0; if (playing) { frozen = false; if (on) compare(false); if (rm.matches && home) start(); } else if (!on) frozen = true; label(); rest = 0; loop.kick(); });
  pills.forEach((b) => loop.on(b, 'click', () => then(() => show(b.dataset.step)))); eyes.forEach((b) => loop.on(b, 'click', () => then(() => look(b.dataset.view)))); loop.on(both, 'click', () => then(() => compare(!on)));
  loop.on(range, 'input', () => then(() => { const to = (Number(range.value) / 1000) * M.TOTAL; own = true; if (on) compare(false); const was = home; halt(); wait = 1.2; if (was) { glide(0.9); home = false; view = 'station'; } if (rm.matches) { T = to; place = bare = 0; gild(); if (T >= M.TOTAL) arriveHome(); } else goal = to; }));
  // the handle: pointer or finger anywhere on the picture (a finger that scrolls the page leaves it alone), arrow keys on the handle
  let drag = false, down = null; const to = (e) => { const b = stage.getBoundingClientRect(); slide = null; split(((e.clientX - b.left) / b.width) * 100); }, area = $('.cover');
  loop.on(area, 'pointerdown', (e) => { if (e.button || !fig.classList.contains('is-shot')) return; down = e.clientX; drag = e.pointerType !== 'touch'; area.setPointerCapture(e.pointerId); if (drag) to(e); }); loop.on(area, 'pointermove', (e) => { if (down === null) return; drag ||= Math.abs(e.clientX - down) > 6; if (drag) to(e); });
  loop.on(area, 'pointerup', (e) => { if (down !== null) to(e); down = null; }); loop.on(area, 'pointercancel', () => { down = null; });
  loop.on(wipe, 'keydown', (e) => { const d = { ArrowRight: 2, ArrowUp: 2, ArrowLeft: -2, ArrowDown: -2, PageUp: 10, PageDown: -10, Home: -100, End: 100 }[e.key]; if (!d) return; e.preventDefault(); slide = null; split(x + d); });
  loop.on(document, 'visibilitychange', () => { rest = 0; loop.kick(); }); loop.on(document, 'keydown', (e) => { if (e.key === 'Escape' && on && !document.fullscreenElement) then(() => compare(false)); });
  return loop.stop;
}
