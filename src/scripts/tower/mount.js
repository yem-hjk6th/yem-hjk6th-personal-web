// Clock, steps, slider of the fins, the film at the end and the comparison with the render. The scene comes with the first look at the figure, the film two steps before it plays.
import { clamp, lerp } from '../printcell/pack.js';
import { dipper, reserve, run } from '../stairbuild/figure.js';
import { createFilm } from '../skyline/film.js';

const LAST = 'street', DONE = 'dusk', OPEN = 2.4, TOUR = 34, ease = (u) => u * u * u * (u * (6 * u - 15) + 10); // LAST: the step that is a film; DONE: the last one of the model. Seconds: the finished tower before the story starts, and where a visitor has changed or turned it
const STILL = { tower: 0.4, corner: 2.7, surface: 3.3, arch: 3.3, fins: 3.1, dusk: 3.8 }; // the moment that explains a step while the figure is paused

export function mountTower(fig) {
  const $ = (s) => fig.querySelector(s), rm = matchMedia('(prefers-reduced-motion: reduce)'), W = JSON.parse(fig.dataset.words), stage = $('.stage'), canvas = $('canvas'), video = $('.film'), veil = $('.veil'), play = $('[data-act="play"]'), pills = [...fig.querySelectorAll('[data-step]')], note = $('[data-out="note"]'), range = $('.time input'), fin = $('.fins input'), out = $('[data-out="fins"]'), both = $('[data-act="render"]'), shot = $('.shot'), img = $('.shot img'), wipe = $('.wipe');
  let S = null, crop = null, count = null, T = 0, tour = 0, home = true, playing = !rm.matches, seek = null, move = null, goal = null, step = '', wait = 0, opening = false, own = false, calm = 0, w = 0, h = 0, first = null, said = '', last = '', rest = 0, gap = 1.5, on = false, place = 0, ready = false, x = 100, slide = null, hold = null, light = null, film = null, reel = null, near = 0; // reel: second of the film, null while the model is shown; near: how far the eye has come to the place where the film sets out
  const stepAt = () => (reel !== null ? LAST : home || T >= S.TOTAL ? DONE : S.byStep(T)), at = () => (reel !== null ? S.TOTAL + reel : T), long = () => S.TOTAL + film.long, label = () => { play.textContent = playing ? W.pause : W.play; }, live = () => S && fig.classList.contains('is-live');
  const dip = dipper({ style: { set transition(v) {}, set opacity(v) { veil.style.opacity = v === '' ? '' : String(1 - v); } } }); // over the model and the film alike
  const ask = () => { if (rm.matches && !playing) film.rest(); else film.load(film.bad); }; // for the film, a second time if it did not come; who asked for less motion gets its first picture
  const front = () => { const u = S.stage.user; u.az = u.el = u.vaz = u.vel = 0; }, set = (to, k) => { home = k === DONE && to >= S.TOTAL; reel = k === LAST ? film.start : null; near = reel === null ? 0 : 1; T = reel === null ? to : S.TOTAL; tour = 0; opening = false; seek = move = goal = null; if (reel !== null) ask(); };
  /** back in time, into the film and out of it: through black */ function back(to, k) { const to_start = () => { set(to, k); wait = 0.2; if (!S.stage.user.held) front(); }; if (rm.matches) to_start(); else dip.go(to_start, k); }
  function mark() {
    const k = dip.step || seek?.step || stepAt(), text = on ? W.render_note : W.steps[k].text; if (text !== said) { said = text; note.textContent = text; }
    if (k !== step) { step = k; range.setAttribute('aria-valuetext', W.steps[k].name); } pills.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.step === k && !on))); both.setAttribute('aria-pressed', String(on));
  }
  const glide = (s) => { move = rm.matches ? null : { pose: S.pose(), t: 0, s }; };
  function go(to, seconds, k) { dip.stop(); glide(seconds); home = false; calm = 0; goal = null; opening = false; seek = { from: T, to, t: 0, s: seconds, step: k }; if (rm.matches) { T = to; seek = null; home = k === DONE; tour = 0; } }
  function show(k) { // a step from its start; while the figure is paused, the picture that explains it
    compare(false); wait = 0; goal = null; own = true; if (k === LAST) ask(); if (!playing) { front(); set(k === LAST ? S.TOTAL : S.STEPS[k][0] + STILL[k], k); mark(); draw(0); return; }
    const to = k === LAST ? S.TOTAL : S.STEPS[k][0] + 0.01; if (k === LAST || reel !== null || to < T - 0.6) back(to, k); else go(to, clamp(0.8 + Math.abs(to - T) * 0.05, 0.9, 1.8), k);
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
    if (v) { load(); goal = null; opening = false; if (reel !== null) back(S.TOTAL, DONE); else if (T < S.TOTAL && !home) go(S.TOTAL, 1.4, DONE); split(100); lay(); if (rm.matches) { place = 1; T = S.TOTAL; home = true; reel = null; near = tour = 0; seek = move = null; draw(0); } } else { fig.classList.remove('is-shot'); wipe.tabIndex = -1; slide = null; if (rm.matches) { place = 0; draw(0); } wait = 0.6; }
    arrive();
  }
  function arrive() { if (on && ready && place >= 1 && !fig.classList.contains('is-shot')) { fig.classList.add('is-shot'); wipe.tabIndex = 0; slide = rm.matches || hold !== null ? null : { t: -0.3 }; if (!slide) split(hold ?? middle()); } rest = 0; loop.kick(); }
  // ---- fins
  function fins(v) { gap = Math.abs(v - 1.5) < 0.045 ? 1.5 : v; const n = count(gap * 10); out.innerHTML = ''; const b = document.createElement('b'); b.textContent = W.fins_count.replace('%', n); out.append(b, ` ${W.fins_gap.replace('%', gap.toFixed(2).replace(/0$/, ''))}`); fin.setAttribute('aria-valuetext', out.textContent); fig.classList.toggle('is-own', gap === 1.5); }
  const proposal = () => { fin.value = '1.5'; fins(1.5); S.setGap(15); };
  function draw(dt) {
    const f = film.show(reel, playing && wait < 0 && !on), left = f ? f.left : 1; if (left <= 0 && gap !== 1.5 && !dip.busy) proposal(); // the film shows the fins of 2021: behind it the model goes back to them
    canvas.style.transition = f ? 'none' : ''; canvas.style.opacity = f ? left.toFixed(3) : ''; fig.classList.toggle('is-film', left <= 0); // where the film covers the model, the model is not drawn
    if (left > 0) S.frame(dt, T, { tour: home ? tour : 0, fly: move && { from: move.pose, u: ease(move.t) }, place: ease(place), light, film: f ? { ...f, u: 1 } : near > 0 ? { cut: film.cut, k: 0, u: ease(near) } : null }); if (goal === null) range.value = String((at() / long()) * 1000);
  }
  function tick(dt) {
    dip.tick(dt); const u = S.stage.user; if (move && (move.t += dt / move.s) >= 1) move = null; if (on || place > 0) { const k = Math.exp(-dt / 0.35); u.az *= k; u.el *= k; u.vaz = u.vel = 0; }
    if (seek) { seek.t = Math.min(1, seek.t + dt / seek.s); T = lerp(seek.from, seek.to, ease(seek.t)); if (seek.t >= 1) { const k = seek.step; seek = null; if (k === DONE && T >= S.TOTAL) { T = S.TOTAL; home = true; tour = 0; } } } else if (goal !== null) { T += (goal - T) * (1 - Math.exp(-dt * 12)); if (Math.abs(goal - T) < 0.01) { T = goal; goal = null; } } else if (playing && !on && place <= 0 && (wait -= dt) < 0) {
      if (reel !== null) { const u = film.next(reel, dt); if (u < Infinity) reel = u; else if (!dip.busy) { own = false; back(0); } } // after the film to the first step
      else if (!home) { T = Math.min(S.TOTAL, T + dt); if (T >= S.STEPS.fins[0]) film.load(); if (T >= S.TOTAL && near >= 1) reel = 0; } else if ((tour += dt) >= (opening ? OPEN : TOUR) && !dip.busy) { own = false; back(0); }
    }
    near = clamp(near + (reel !== null || (playing && !seek && !on && !home && goal === null && T > S.TOTAL - 1) ? dt / 0.9 : -dt / 0.5));
    const to = on ? 1 : 0; if (place !== to) { place = to > place ? Math.min(1, place + dt / 1.6) : Math.max(0, place - dt / 1.6); if (place >= 1) arrive(); }
    if (slide) { slide.t += dt / 0.9; if (slide.t > 0) split(lerp(100, middle(), ease(Math.min(1, slide.t)))); if (slide.t >= 1) slide = null; }
    calm -= dt; if (!u.held && calm < 0 && (playing || seek || move) && !on) { const k = Math.exp(-dt / 0.7); u.az *= k; u.el *= k; } mark();
    const now = [T, tour, home, place, reel, near, move?.t, gap, u.az.toFixed(5), u.el.toFixed(5)].join(); rest = now === last ? rest + dt : 0; last = now; if (rest < 1.2) draw(dt); // a picture that rests is not drawn again
  }
  if (rm.matches) $('.spare').replaceChildren($('[data-film-alone]').content.cloneNode(true)); // who asks for less motion finds the film below the figure, with buttons of its own
  const old = () => location.hash.length > 1 && [...fig.querySelectorAll('.at')].some((e) => `#${e.id}` === location.hash); // the address of an earlier section, which is now the last step
  const loop = run(fig, {
    make: async (phone) => { const [{ createTower }, m, v, r] = await Promise.all([import('./scene.js'), import('./model.js'), import('./views.js'), import('./way.js')]); crop = (a) => ({ ...v.crop(a), w: v.RENDER.w, h: v.RENDER.h }); count = m.finCount; film ??= createFilm(r.FILM, video, () => { rest = 0; loop.kick(); }); film.size(w, h); let s; try { s = await createTower(canvas, { dpr: phone ? 1.75 : 2, shadow: phone ? 1536 : 2048 }); } catch (e) { $('.spare').replaceChildren($('[data-film-alone]').content.cloneNode(true)); throw e; } return Object.assign(s, { STEPS: m.STEPS, byStep: m.byStep }); },
    ready(s) {
      S = s; T = S.TOTAL; home = true; reel = null; near = 0; label(); fins(gap); S.setGap(gap * 10); mark(); draw(0); lay(); if (playing) { wait = 0.3; opening = true; } // the finished tower stands for a moment before it is taken apart
      fig.tower = { scene: S, play() { playing = true; light = null; label(); loop.kick(); }, pause() { playing = false; label(); }, advance(dt) { rest = 0; tick(dt); }, get T() { return at(); }, get step() { return step; }, get place() { return place; }, film, count: () => count(gap * 10),
        at({ step: k, u = 0, view, fins: f, light: l = null, render } = {}) { playing = false; light = l; label(); dip.off(); seek = goal = move = null; opening = false; const a = S.stage.user; a.az = ((view?.[0] ?? 0) * Math.PI) / 180; a.el = ((view?.[1] ?? 0) * Math.PI) / 180; a.vaz = a.vel = 0; tour = 0; home = !k || (k === DONE && u >= 1); reel = k === LAST ? u * film.long : null; near = reel === null ? 0 : 1; if (reel !== null) film.load(); T = home || reel !== null ? S.TOTAL : lerp(...S.STEPS[k], u); if (f) { fin.value = String(f); fins(f); S.setGap(gap * 10); } if (render !== undefined) { compare(render !== false); place = on ? 1 : 0; if (on) { hold = render === true ? middle() : render; slide = null; arrive(); split(hold); } } mark(); draw(0); return T; } };
      if (first) { const f = first; first = null; f(); } else if (old()) show(LAST); }, // chosen while the figure was loading, or an address that leads to the film
    tick, size(a, b) { w = a; h = b; rest = 0; film?.size(a, b); reserve(note, [...Object.values(W.steps).map((s) => s.text), W.render_note]); lay(); if (!img.getAttribute('src')) load(); }, grab() { calm = 3; rest = 0; own = true; },
  });
  const then = (f) => { if (live()) { f(); rest = 0; loop.kick(); } else first = f; };
  loop.on(play, 'click', () => { playing = !playing; wait = 0; dip.stop(); if (playing) { compare_off(); if (film.bad) ask(); } else if (!on) seek = null; label(); rest = 0; loop.kick(); }); const compare_off = () => { if (on) compare(false); };
  pills.forEach((b) => loop.on(b, 'click', () => then(() => show(b.dataset.step)))); loop.on(both, 'click', () => then(() => compare(!on)));
  loop.on(video, 'click', () => play.click()); for (const e of ['pointerenter', 'focus']) loop.on(pills.at(-1), e, () => { if (live()) ask(); }); // the film is asked for as soon as a visitor turns to its button
  loop.on(range, 'input', () => then(() => { compare_off(); dip.stop(); const to = (Number(range.value) / 1000) * long(); wait = 1.2; own = true; if (to > S.TOTAL || reel !== null) { const u = to - S.TOTAL; dip.off(); set(to, u > 0 ? LAST : ''); if (u > 0) reel = u; return; } if (home) { glide(0.9); home = opening = false; } if (Math.abs(to - (goal ?? T)) > 5 && !rm.matches) go(to, 0.9); else { seek = null; goal = to; } }));
  loop.on(fin, 'input', () => then(() => { const v = Number(fin.value); fins(v); S.setGap(gap * 10); if (gap === 1.5 && v !== 1.5) fin.value = '1.5'; wait = 6; if (reel !== null) back(S.TOTAL, DONE); else if (!home && !on && T < S.STEPS.fins[1]) go(S.TOTAL, 1.4, DONE); if (home && tour > 0) tour = Math.min(tour, TOUR - 6); opening = false; own = true; }));
  // the handle: pointer or finger anywhere on the picture (a finger that scrolls the page leaves it alone), arrow keys on the handle
  let drag = false, down = null; const to = (e) => { const b = stage.getBoundingClientRect(); slide = null; split(((e.clientX - b.left) / b.width) * 100); }; const area = $('.cover');
  loop.on(area, 'pointerdown', (e) => { if (e.button || !fig.classList.contains('is-shot')) return; down = e.clientX; drag = e.pointerType !== 'touch'; area.setPointerCapture(e.pointerId); if (drag) to(e); }); loop.on(area, 'pointermove', (e) => { if (down === null) return; drag ||= Math.abs(e.clientX - down) > 6; if (drag) to(e); });
  loop.on(area, 'pointerup', (e) => { if (down !== null) to(e); down = null; }); loop.on(area, 'pointercancel', () => { down = null; });
  loop.on(wipe, 'keydown', (e) => { const d = { ArrowRight: 2, ArrowUp: 2, ArrowLeft: -2, ArrowDown: -2, PageUp: 10, PageDown: -10, Home: -100, End: 100 }[e.key]; if (!d) return; e.preventDefault(); slide = null; split(x + d); });
  loop.on(window, 'hashchange', () => { if (old()) then(() => show(LAST)); });
  loop.on(document, 'visibilitychange', () => { rest = 0; loop.kick(); }); loop.on(document, 'keydown', (e) => { if (e.key === 'Escape' && on && !document.fullscreenElement) compare(false); });
  return () => { loop.stop(); film?.stop(); };
}
