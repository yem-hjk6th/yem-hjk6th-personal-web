// Clock, steps, slider of the fins and the comparison with the render. The scene comes with the first look at the figure.
import { clamp, lerp } from '../printcell/pack.js';
import { dipper, reserve, run } from '../stairbuild/figure.js';

const LAST = 'dusk', OPEN = 2.4, REST = 0.7, TOUR = 34, ease = (u) => u * u * u * (u * (6 * u - 15) + 10); // seconds: the finished tower before the story starts, after each round, and where a visitor has chosen, changed or turned it
const STILL = { tower: 0.4, corner: 2.7, surface: 3.3, arch: 3.3, fins: 3.1 }; // the moment that explains a step while the figure is paused

export function mountTower(fig) {
  const $ = (s) => fig.querySelector(s), rm = matchMedia('(prefers-reduced-motion: reduce)'), W = JSON.parse(fig.dataset.words), stage = $('.stage'), canvas = $('canvas'), play = $('[data-act="play"]'), pills = [...fig.querySelectorAll('[data-step]')], note = $('[data-out="note"]'), range = $('.time input'), fin = $('.fins input'), out = $('[data-out="fins"]'), both = $('[data-act="render"]'), shot = $('.shot'), img = $('.shot img'), wipe = $('.wipe');
  let S = null, crop = null, count = null, T = 0, tour = 0, home = true, playing = !rm.matches, seek = null, move = null, goal = null, step = '', wait = 0, opening = false, own = false, calm = 0, w = 0, h = 0, first = null, said = '', last = '', rest = 0, gap = 1.5, on = false, place = 0, ready = false, x = 100, slide = null, hold = null, light = null;
  const stepAt = () => (home || T >= S.TOTAL ? LAST : S.byStep(T)), label = () => { play.textContent = playing ? W.pause : W.play; }, live = () => S && fig.classList.contains('is-live');
  const dip = dipper(canvas); /** back in time: through black */ function back(to, k) { const to_start = () => { T = to; home = false; tour = 0; opening = false; seek = move = goal = null; wait = 0.2; const u = S.stage.user; if (!u.held) u.az = u.el = u.vaz = u.vel = 0; }; if (rm.matches) to_start(); else dip.go(to_start, k); }
  function mark() {
    const k = dip.step || seek?.step || stepAt(), text = on ? W.render_note : W.steps[k].text; if (text !== said) { said = text; note.textContent = text; }
    if (k !== step) { step = k; range.setAttribute('aria-valuetext', W.steps[k].name); } pills.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.step === k && !on))); both.setAttribute('aria-pressed', String(on));
  }
  const glide = (s) => { move = rm.matches ? null : { pose: S.pose(), t: 0, s }; };
  function go(to, seconds, k) { dip.stop(); glide(seconds); home = false; calm = 0; goal = null; opening = false; seek = { from: T, to, t: 0, s: seconds, step: k }; if (rm.matches) { T = to; seek = null; home = k === LAST; tour = 0; } }
  function show(k) { // a step from its start; while the figure is paused, the picture that explains it
    compare(false); wait = 0; goal = null; own = true; if (!playing) { seek = move = null; const u = S.stage.user; u.az = u.el = 0; opening = false; home = k === LAST; T = home ? S.TOTAL : S.STEPS[k][0] + STILL[k]; tour = 0; mark(); draw(0); return; }
    const to = k === LAST ? S.TOTAL : S.STEPS[k][0] + 0.01; if (to < T - 0.6) back(to, k); else go(to, clamp(0.8 + Math.abs(to - T) * 0.05, 0.9, 1.8), k);
  }
  // ---- the render over the model, seen from its own place
  function lay() { // the picture lies where the camera of the model sees the same things
    if (!crop || !w) return; const c = crop(w / h), k = w / (c.u1 - c.u0); Object.assign(img.style, { left: `${-c.u0 * k}px`, top: `${-c.v0 * k}px`, width: `${c.w * k}px`, height: `${c.h * k}px` }); shot.classList.toggle('is-inset', c.v0 < -1); shot.classList.toggle('is-wide', c.u0 < -1); split(x);
  }
  const middle = () => { const c = crop(w / h); return (100 * (1180 - c.u0)) / (c.u1 - c.u0); }; // the handle stops on the face of the tower, where the lines run on from the render into the model
  function split(v) { x = clamp(v, 0, 100); shot.style.clipPath = `inset(0 ${(100 - x).toFixed(2)}% 0 0)`; wipe.style.left = `${x}%`; wipe.setAttribute('aria-valuenow', String(Math.round(x))); fig.classList.toggle('is-left', x < 22); fig.classList.toggle('is-right', x > 80); }
  function load() { // the render comes with the figure, so that the comparison does not have to wait for it
    if (!crop || !w) return; const c = crop(w / h), old = img.getAttribute('src'), src = ((w * c.w) / (c.u1 - c.u0)) * Math.min(2, devicePixelRatio || 1) > 1700 ? img.dataset.large : img.dataset.src; if (old === src || old === img.dataset.large) return;
    img.onload = () => { ready = true; arrive(); }; img.onerror = () => { if (!on) return img.removeAttribute('src'); compare(false); both.hidden = true; }; img.src = src;
  }
  function compare(v) {
    if (v === on) return; dip.stop(); on = v; own = true; hold = null; mark(); const u = S.stage.user; u.vaz = u.vel = 0;
    if (v) { load(); goal = null; opening = false; if (T < S.TOTAL && !home) go(S.TOTAL, 1.4, LAST); split(100); lay(); if (rm.matches) { place = 1; T = S.TOTAL; home = true; tour = 0; seek = move = null; draw(0); } } else { fig.classList.remove('is-shot'); wipe.tabIndex = -1; slide = null; if (rm.matches) { place = 0; draw(0); } wait = 0.6; }
    arrive();
  }
  function arrive() { if (on && ready && place >= 1 && !fig.classList.contains('is-shot')) { fig.classList.add('is-shot'); wipe.tabIndex = 0; slide = rm.matches || hold !== null ? null : { t: -0.3 }; if (!slide) split(hold ?? middle()); } rest = 0; loop.kick(); }
  // ---- fins
  function fins(v) { gap = Math.abs(v - 1.5) < 0.045 ? 1.5 : v; const n = count(gap * 10); out.innerHTML = ''; const b = document.createElement('b'); b.textContent = W.fins_count.replace('%', n); out.append(b, ` ${W.fins_gap.replace('%', gap.toFixed(2).replace(/0$/, ''))}`); fin.setAttribute('aria-valuetext', out.textContent); fig.classList.toggle('is-own', gap === 1.5); }
  function draw(dt) { S.frame(dt, T, { tour: home ? tour : 0, fly: move && { from: move.pose, u: ease(move.t) }, place: ease(place), light }); if (goal === null) range.value = String((T / S.TOTAL) * 1000); }
  function tick(dt) {
    dip.tick(dt); const u = S.stage.user; if (move && (move.t += dt / move.s) >= 1) move = null; if (on || place > 0) { const k = Math.exp(-dt / 0.35); u.az *= k; u.el *= k; u.vaz = u.vel = 0; }
    if (seek) { seek.t = Math.min(1, seek.t + dt / seek.s); T = lerp(seek.from, seek.to, ease(seek.t)); if (seek.t >= 1) { const k = seek.step; seek = null; if (k === LAST) { T = S.TOTAL; home = true; tour = 0; } } } else if (goal !== null) { T += (goal - T) * (1 - Math.exp(-dt * 12)); if (Math.abs(goal - T) < 0.01) { T = goal; goal = null; } } else if (playing && !on && place <= 0 && (wait -= dt) < 0) {
      if (!home) { T += dt; if (T >= S.TOTAL) { T = S.TOTAL; home = true; tour = 0; } } else if ((tour += dt) >= (opening ? OPEN : own ? TOUR : REST) && !dip.busy) { own = false; back(0); } // to the first step
    }
    const to = on ? 1 : 0; if (place !== to) { place = to > place ? Math.min(1, place + dt / 1.6) : Math.max(0, place - dt / 1.6); if (place >= 1) arrive(); }
    if (slide) { slide.t += dt / 0.9; if (slide.t > 0) split(lerp(100, middle(), ease(Math.min(1, slide.t)))); if (slide.t >= 1) slide = null; }
    calm -= dt; if (!u.held && calm < 0 && (playing || seek || move) && !on) { const k = Math.exp(-dt / 0.7); u.az *= k; u.el *= k; } mark();
    const now = [T, tour, home, place, move?.t, gap, u.az.toFixed(5), u.el.toFixed(5)].join(); rest = now === last ? rest + dt : 0; last = now; if (rest < 1.2) draw(dt); // a picture that rests is not drawn again
  }
  const loop = run(fig, {
    make: async (phone) => { const [{ createTower }, m, v] = await Promise.all([import('./scene.js'), import('./model.js'), import('./views.js')]); crop = (a) => ({ ...v.crop(a), w: v.RENDER.w, h: v.RENDER.h }); count = m.finCount; const s = createTower(canvas, { dpr: phone ? 1.75 : 2, shadow: phone ? 1536 : 2048 }); return Object.assign(s, { STEPS: m.STEPS, byStep: m.byStep }); },
    ready(s) {
      S = s; T = S.TOTAL; home = true; label(); fins(gap); S.setGap(gap * 10); mark(); draw(0); lay(); if (playing) { wait = 0.3; opening = true; } // the finished tower stands for a moment before it is taken apart
      fig.tower = { scene: S, play() { playing = true; light = null; label(); loop.kick(); }, pause() { playing = false; label(); }, advance(dt) { rest = 0; tick(dt); }, get T() { return T; }, get step() { return step; }, get place() { return place; }, count: () => count(gap * 10),
        at({ step: k, u = 0, view, fins: f, light: l = null, render } = {}) { playing = false; light = l; label(); dip.off(); seek = goal = move = null; opening = false; const a = S.stage.user; a.az = ((view?.[0] ?? 0) * Math.PI) / 180; a.el = ((view?.[1] ?? 0) * Math.PI) / 180; a.vaz = a.vel = 0; tour = 0; home = !k || (k === LAST && u >= 1); T = home ? S.TOTAL : lerp(...S.STEPS[k], u); if (f) { fin.value = String(f); fins(f); S.setGap(gap * 10); } if (render !== undefined) { compare(render !== false); place = on ? 1 : 0; if (on) { hold = render === true ? middle() : render; slide = null; arrive(); split(hold); } } mark(); draw(0); return T; } };
      if (first) { const f = first; first = null; f(); } }, // chosen while the figure was loading
    tick, size(a, b) { w = a; h = b; rest = 0; reserve(note, [...Object.values(W.steps).map((s) => s.text), W.render_note]); lay(); if (!img.getAttribute('src')) load(); }, grab() { calm = 3; rest = 0; own = true; },
  });
  const then = (f) => { if (live()) { f(); rest = 0; loop.kick(); } else first = f; };
  loop.on(play, 'click', () => { playing = !playing; wait = 0; dip.stop(); if (playing) compare_off(); else if (!on) seek = null; label(); rest = 0; loop.kick(); }); const compare_off = () => { if (on) compare(false); };
  pills.forEach((b) => loop.on(b, 'click', () => then(() => show(b.dataset.step)))); loop.on(both, 'click', () => then(() => compare(!on)));
  loop.on(range, 'input', () => then(() => { compare_off(); const to = (Number(range.value) / 1000) * S.TOTAL; wait = 1.2; own = true; if (home) { glide(0.9); home = opening = false; } if (Math.abs(to - (goal ?? T)) > 5 && !rm.matches) go(to, 0.9); else { seek = null; goal = to; } }));
  loop.on(fin, 'input', () => then(() => { const v = Number(fin.value); fins(v); S.setGap(gap * 10); if (gap === 1.5 && v !== 1.5) fin.value = '1.5'; wait = 6; if (!home && !on && T < S.STEPS.fins[1]) go(S.TOTAL, 1.4, LAST); if (home && tour > 0) tour = Math.min(tour, TOUR - 6); opening = false; own = true; }));
  // the handle: pointer or finger anywhere on the picture (a finger that scrolls the page leaves it alone), arrow keys on the handle
  let drag = false, down = null; const to = (e) => { const b = stage.getBoundingClientRect(); slide = null; split(((e.clientX - b.left) / b.width) * 100); }; const area = $('.cover');
  loop.on(area, 'pointerdown', (e) => { if (e.button || !fig.classList.contains('is-shot')) return; down = e.clientX; drag = e.pointerType !== 'touch'; area.setPointerCapture(e.pointerId); if (drag) to(e); }); loop.on(area, 'pointermove', (e) => { if (down === null) return; drag ||= Math.abs(e.clientX - down) > 6; if (drag) to(e); });
  loop.on(area, 'pointerup', (e) => { if (down !== null) to(e); down = null; }); loop.on(area, 'pointercancel', () => { down = null; });
  loop.on(wipe, 'keydown', (e) => { const d = { ArrowRight: 2, ArrowUp: 2, ArrowLeft: -2, ArrowDown: -2, PageUp: 10, PageDown: -10, Home: -100, End: 100 }[e.key]; if (!d) return; e.preventDefault(); slide = null; split(x + d); });
  loop.on(document, 'visibilitychange', () => { rest = 0; loop.kick(); }); loop.on(document, 'keydown', (e) => { if (e.key === 'Escape' && on && !document.fullscreenElement) compare(false); });
  return loop.stop;
}
