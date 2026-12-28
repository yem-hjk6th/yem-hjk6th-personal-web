// Clock, steps, views, the film at the end and the comparison with the render. The scene comes with the first look at the figure, the film two steps before it plays.
import { clamp, lerp } from '../printcell/pack.js';
import { dipper, reserve, run } from '../stairbuild/figure.js';
import { createFilm } from './film.js';

const LAST = 'river', WHOLE = 'whole', OPEN = 2, TOUR = 38, PASS = [4, 32], ease = (u) => u * u * u * (u * (6 * u - 15) + 10); // LAST: the step that is a film; WHOLE: the finished station, which a visitor chooses. Seconds: the first picture before the story starts, the finished station, and in it the train that crosses
const STILL = { site: 4.2, lines: 3.2, screens: 4.3, shell: 2.6, blocks: 4.2, facade: 4.2 }; // the moment that explains a step while the figure is paused

export function mountStation(fig) {
  const $ = (s) => fig.querySelector(s), all = (s) => [...fig.querySelectorAll(s)], rm = matchMedia('(prefers-reduced-motion: reduce)'), W = JSON.parse(fig.dataset.words), stage = $('.stage'), canvas = $('canvas'), video = $('.film'), veil = $('.veil'), play = $('[data-act="play"]'), pills = all('[data-step]'), eyes = all('[data-view]'), note = $('[data-out="note"]'), range = $('.time input'), both = $('[data-act="render"]'), shot = $('.shot'), img = $('.shot img'), wipe = $('.wipe');
  let S = null, crop = null, T = 0, tour = 0, home = false, view = null, playing = !rm.matches, seek = null, move = null, goal = null, step = null, wait = 0, opening = true, own = false, calm = 0, w = 0, h = 0, first = null, said = '', last = '', rest = 0, on = false, place = 0, ready = false, x = 100, slide = null, hold = null, film = null, reel = null, near = 0; // reel: second of the film, null while the model is shown; near: how far the eye has come to the place where the film sets out
  const stepAt = () => (home ? WHOLE : reel !== null ? LAST : S.byStep(Math.min(T, S.END - 0.01))), at = () => (reel !== null ? S.END + reel : Math.min(T, S.END)), long = () => S.END + film.long, label = () => { play.textContent = playing ? W.pause : W.play; }, live = () => S && fig.classList.contains('is-live'), press = (b, v) => b.setAttribute('aria-pressed', String(v));
  const dip = dipper({ style: { set transition(v) {}, set opacity(v) { veil.style.opacity = v === '' ? '' : String(1 - v); } } }); // over the model and the film alike
  const ask = () => { if (rm.matches && !playing) film.rest(); else film.load(film.bad); }; // for the film, a second time if it did not come; who asked for less motion gets its first picture
  const set = (to, k, v = null) => { home = k === WHOLE; reel = k === LAST ? film.start : null; near = reel === null ? 0 : 1; T = home ? S.TOTAL : reel === null ? to : S.END; view = v; tour = 0; opening = false; seek = move = goal = null; if (reel !== null) ask(); };
  /** back in time, from the first picture to any place, into the film and out of it: through black */ function back(to, k, v = null) { const to_start = () => { set(to, k, v); wait = 0.2; if (!S.stage.user.held) front(); }; if (rm.matches) to_start(); else dip.go(to_start, k); }
  function mark() {
    const k = dip.step || seek?.step || (opening ? '' : stepAt()), text = on ? W.render_note : W.steps[k]?.text ?? (k ? W.whole : W.open); if (text !== said) { said = text; note.textContent = text; } // the first picture belongs to no step
    if (k !== step) { step = k; range.setAttribute('aria-valuetext', W.steps[k]?.name ?? (k ? W.views.whole : W.open)); } pills.forEach((b) => press(b, b.dataset.step === k && !on)); eyes.forEach((b) => press(b, !on && home && !seek && b.dataset.view === (view ?? 'whole'))); press(both, on);
  }
  const glide = (s) => { move = rm.matches ? null : { pose: S.pose(), t: 0, s }; }, front = () => { const u = S.stage.user; u.az = u.el = u.vaz = u.vel = 0; };
  function go(to, seconds, k) { dip.stop(); glide(seconds); home = false; view = null; calm = 0; goal = null; opening = false; seek = { from: T, to, t: 0, s: seconds, step: k }; if (rm.matches) { T = to; seek = null; home = k === WHOLE; tour = 0; } }
  function show(k) { // a step from its start; while the figure is paused, the picture that explains it
    compare(false); wait = 0; goal = null; own = true; if (k === LAST) ask(); if (!playing) { front(); set(k === LAST ? S.END : S.STEPS[k][0] + STILL[k], k); mark(); draw(0); return; }
    const to = k === LAST ? S.END : S.STEPS[k][0] + 0.01; if (opening || k === LAST || reel !== null || to < T - 0.6) back(to, k); else go(to, clamp(0.8 + Math.abs(to - T) * 0.05, 0.9, 1.8), k);
  }
  function look(name) { // the finished station from another place
    compare(false); dip.stop(); goal = null; own = true; if ((opening || reel !== null) && playing) return back(S.TOTAL, WHOLE, name === 'whole' ? null : name); opening = false; reel = null; near = 0; const far = !home; if (playing) glide(1.8); else { move = null; front(); } calm = 0; if (far && playing) seek = { from: T, to: S.TOTAL, t: 0, s: 1.8, step: WHOLE }; else { seek = null; T = S.TOTAL; home = true; } view = name === 'whole' ? null : name; tour = 0; wait = 0; mark(); if (!playing) draw(0);
  }
  // ---- the render over the model, seen from its own place
  function lay() { // the picture lies where the camera of the model sees the same things
    if (!crop || !w) return; const c = crop(w / h), k = w / (c.u1 - c.u0); Object.assign(img.style, { left: `${-c.u0 * k}px`, top: `${-c.v0 * k}px`, width: `${c.w * k}px`, height: `${c.h * k}px` }); shot.classList.toggle('is-inset', c.v0 < -1); split(x);
  }
  const middle = () => { const c = crop(w / h); return clamp((100 * (1060 - c.u0)) / (c.u1 - c.u0), 20, 80); }; // the handle stops on the shell, where its curves run on from the render into the model
  function split(v) { x = clamp(v, 0, 100); shot.style.clipPath = `inset(0 ${(100 - x).toFixed(2)}% 0 0)`; wipe.style.left = `${x}%`; wipe.setAttribute('aria-valuenow', String(Math.round(x))); fig.classList.toggle('is-left', x < 22); fig.classList.toggle('is-right', x > 80); }
  function load() { // the render comes with the figure, so that the comparison does not have to wait for it
    if (!crop || !w) return; const c = crop(w / h), old = img.getAttribute('src'), src = ((w * c.w) / (c.u1 - c.u0)) * Math.min(2, devicePixelRatio || 1) > 1700 ? img.dataset.large : img.dataset.src; if (old === src || old === img.dataset.large) return;
    img.onload = () => { ready = true; arrive(); }; img.onerror = () => { if (!on) return img.removeAttribute('src'); compare(false); both.hidden = true; }; img.src = src;
  }
  function compare(v) {
    if (v === on) return; dip.stop(); on = v; own = true; hold = null; const u = S.stage.user; u.vaz = u.vel = 0;
    if (v) {
      load(); goal = null; if (opening || reel !== null) back(S.TOTAL, WHOLE); else if (T < S.TOTAL && !home) go(S.TOTAL, 1.4, WHOLE); split(100); lay(); if (rm.matches) { place = 1; T = S.TOTAL; home = true; reel = view = null; near = 0; tour = 0; seek = move = null; draw(0); }
    } else { fig.classList.remove('is-shot'); wipe.tabIndex = -1; slide = null; if (rm.matches) { place = 0; draw(0); } wait = 0.6; }
    mark(); arrive();
  }
  function arrive() { if (on && ready && place >= 1 && !fig.classList.contains('is-shot')) { fig.classList.add('is-shot'); wipe.tabIndex = 0; slide = rm.matches || hold !== null ? null : { t: -0.3 }; if (!slide) split(hold ?? middle()); } rest = 0; loop.kick(); }
  const train = () => (home && !on && place <= 0 && tour > PASS[0] && tour < PASS[1] ? (tour - PASS[0]) / (PASS[1] - PASS[0]) : -1);
  function draw(dt) {
    const f = film.show(reel, playing && wait < 0 && !on), left = f ? f.left : 1; canvas.style.transition = f ? 'none' : ''; canvas.style.opacity = f ? left.toFixed(3) : ''; fig.classList.toggle('is-film', left <= 0); // where the film covers the model, the model is not drawn
    if (left > 0) S.frame(dt, T, { open: opening, at: view, drift: home || opening ? tour : 0, fly: move && { from: move.pose, u: ease(move.t) }, place: ease(place), pass: train(), still: !playing, film: f ? { ...f, u: 1 } : near > 0 ? { cut: film.cut, k: 0, u: ease(near), bare: 0 } : null }); if (goal === null) range.value = String((at() / long()) * 1000);
  }
  function tick(dt) {
    dip.tick(dt); const u = S.stage.user; if (move && (move.t += dt / move.s) >= 1) move = null; if (on || place > 0) { const k = Math.exp(-dt / 0.35); u.az *= k; u.el *= k; u.vaz = u.vel = 0; }
    if (seek) { seek.t = Math.min(1, seek.t + dt / seek.s); T = lerp(seek.from, seek.to, ease(seek.t)); if (seek.t >= 1) { const k = seek.step; seek = null; if (k === WHOLE) { T = S.TOTAL; home = true; tour = 0; } } } else if (goal !== null) { T += (goal - T) * (1 - Math.exp(-dt * 12)); if (Math.abs(goal - T) < 0.01) { T = goal; goal = null; } } else if (playing && !on && place <= 0 && (wait -= dt) < 0) {
      if (reel !== null) { const u = film.next(reel, dt); if (u < Infinity) reel = u; else if (!dip.busy) { own = false; back(0); } } // after the film to the empty site
      else if (!home && !opening) { T = Math.min(S.END, T + dt); if (T >= S.STEPS.blocks[0]) film.load(); if (T >= S.END && near >= 1) reel = 0; } else if ((tour += dt) >= (opening ? OPEN : TOUR) && !dip.busy) { own = false; back(0); }
    }
    near = clamp(near + (reel !== null || (playing && !seek && !on && !home && !opening && goal === null && T > S.END - 1) ? dt / 0.9 : -dt / 0.5));
    const to = on ? 1 : 0; if (place !== to) { place = to > place ? Math.min(1, place + dt / 1.6) : Math.max(0, place - dt / 1.6); if (place >= 1) arrive(); }
    if (slide) { slide.t += dt / 0.9; if (slide.t > 0) split(lerp(100, middle(), ease(Math.min(1, slide.t)))); if (slide.t >= 1) slide = null; }
    calm -= dt; if (!u.held && calm < 0 && (playing || seek || move) && !on) { const k = Math.exp(-dt / 0.7); u.az *= k; u.el *= k; } mark();
    const now = [T, tour, home, opening, view, place, reel, near, move?.t, u.az.toFixed(5), u.el.toFixed(5)].join(); rest = now === last ? rest + dt : 0; last = now; if (rest < 1.2) draw(dt); // a picture that rests is not drawn again
  }
  if (rm.matches) $('.spare').replaceChildren($('[data-film-alone]').content.cloneNode(true)); // who asks for less motion finds the film below the figure, with buttons of its own
  const old = () => location.hash.length > 1 && all('.at').some((e) => `#${e.id}` === location.hash); // the address of an earlier section, which is now the last step
  const loop = run(fig, {
    make: async (phone) => { const [{ createStation }, m, v, r] = await Promise.all([import('./scene.js'), import('./model.js'), import('./views.js'), import('./way.js')]); crop = (a) => ({ ...v.window_(a), w: v.RENDER.w, h: v.RENDER.h }); let s; try { s = await createStation(canvas, { dpr: phone ? 1.75 : 2, shadow: phone ? 1536 : 2048 }); } catch (e) { $('.spare').replaceChildren(...all('template').map((t) => t.content.cloneNode(true))); throw e; } film ??= createFilm(r.FILM, video, () => { rest = 0; loop.kick(); }); film.size(w, h); return Object.assign(s, { STEPS: m.STEPS, END: m.END, byStep: m.byStep }); },
    ready(s) {
      S = s; home = on; opening = !on; T = on ? S.TOTAL : 0; tour = 0; view = reel = null; near = 0; label(); mark(); draw(0); lay(); wait = 0.1; // the two white roofs between the two gold lines, before the story starts from the empty site
      fig.skyline = { scene: S, play() { playing = true; label(); loop.kick(); }, pause() { playing = false; label(); }, advance(dt) { rest = 0; tick(dt); }, get T() { return at(); }, get step() { return step; }, get place() { return place; }, film,
        at({ step: k, u = 0, view: v, turn, render, tour: t = 0, open = false } = {}) { playing = false; label(); dip.off(); seek = goal = move = null; opening = open; front(); const a = S.stage.user; if (turn) { a.az = (turn[0] * Math.PI) / 180; a.el = (turn[1] * Math.PI) / 180; } tour = t; view = v && v !== 'whole' ? v : null; home = !open && (!k || !!v); reel = !home && k === LAST ? u * film.long : null; near = reel === null ? 0 : 1; if (reel !== null) film.load(); T = open ? 0 : home ? S.TOTAL : reel !== null ? S.END : lerp(...S.STEPS[k], u); if (render !== undefined) { compare(render !== false); place = on ? 1 : 0; if (on) { hold = render === true ? middle() : render; slide = null; arrive(); split(hold); } } else if (on) { compare(false); place = 0; } mark(); draw(0); return T; } };
      if (first) { const f = first; first = null; f(); } else if (old()) show(LAST); }, // chosen while the figure was loading, or an address that leads to the film
    tick, size(a, b) { w = a; h = b; rest = 0; film?.size(a, b); reserve(note, [...Object.values(W.steps).map((s) => s.text), W.open, W.whole, W.render_note]); lay(); if (!img.getAttribute('src')) load(); }, grab() { calm = 3; rest = 0; own = true; if (opening) wait = 2.5; }, // the first picture waits for the hand
  });
  const then = (f) => { if (live()) { f(); rest = 0; loop.kick(); } else first = f; };
  loop.on(play, 'click', () => { playing = !playing; wait = 0; dip.stop(); if (playing) { if (on) compare(false); if (film.bad) ask(); } else if (!on) { if (seek?.step === WHOLE) { T = S.TOTAL; home = true; tour = 0; } seek = null; } label(); rest = 0; loop.kick(); });
  pills.forEach((b) => loop.on(b, 'click', () => then(() => show(b.dataset.step)))); eyes.forEach((b) => loop.on(b, 'click', () => then(() => look(b.dataset.view)))); loop.on(both, 'click', () => then(() => compare(!on)));
  loop.on(video, 'click', () => play.click()); for (const e of ['pointerenter', 'focus']) loop.on(pills.at(-1), e, () => { if (live()) ask(); }); // the film is asked for as soon as a visitor turns to its button
  loop.on(range, 'input', () => then(() => { if (on) compare(false); dip.stop(); const to = (Number(range.value) / 1000) * long(); wait = 1.2; own = true; if (to > S.END || reel !== null) { const u = to - S.END; dip.off(); set(to, u > 0 ? LAST : ''); if (u > 0) reel = u; return; } if (opening) { goal = to; return back(to); } if (home) { glide(0.9); home = false; view = null; } if (Math.abs(to - (goal ?? T)) > 5 && !rm.matches) go(to, 0.9); else { seek = null; goal = to; } }));
  // the handle: pointer or finger anywhere on the picture (a finger that scrolls the page leaves it alone), arrow keys on the handle
  let drag = false, down = null; const to = (e) => { const b = stage.getBoundingClientRect(); slide = null; split(((e.clientX - b.left) / b.width) * 100); }, area = $('.cover');
  loop.on(area, 'pointerdown', (e) => { if (e.button || !fig.classList.contains('is-shot')) return; down = e.clientX; drag = e.pointerType !== 'touch'; area.setPointerCapture(e.pointerId); if (drag) to(e); }); loop.on(area, 'pointermove', (e) => { if (down === null) return; drag ||= Math.abs(e.clientX - down) > 6; if (drag) to(e); });
  loop.on(area, 'pointerup', (e) => { if (down !== null) to(e); down = null; }); loop.on(area, 'pointercancel', () => { down = null; });
  loop.on(wipe, 'keydown', (e) => { const d = { ArrowRight: 2, ArrowUp: 2, ArrowLeft: -2, ArrowDown: -2, PageUp: 10, PageDown: -10, Home: -100, End: 100 }[e.key]; if (!d) return; e.preventDefault(); slide = null; split(x + d); });
  loop.on(window, 'hashchange', () => { if (old()) then(() => show(LAST)); });
  loop.on(document, 'visibilitychange', () => { rest = 0; loop.kick(); }); loop.on(document, 'keydown', (e) => { if (e.key === 'Escape' && on && !document.fullscreenElement) compare(false); });
  return () => { loop.stop(); film?.stop(); };
}
