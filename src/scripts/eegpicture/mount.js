// Head, three panes, the rows of one electrode, one picture, network: one slider runs through all of it. Runs by itself until touched, about 18 s a round; from the network back to the head it goes through black.
import { onContext } from '../context.js';
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { stand } from '../firstpicture.js';
import { hush } from '../hush.js';

const TOUR = [[0, 2.7, 0], [1, 2.3, 1.6], [2, 1.9, 1.2], [3, 1.7, 2.4], [4, 3, 1.6]], OUT = 0.3, IN = 0.4; // stop, seconds of rest there, seconds of the way to it; fading out at the end of a round and in again
const STOPS = [0, 1, 1.5, 2, 3], TURN = [0.5, 1.2, 1.53, 2.5], place = (v) => { const i = clamp(Math.floor(v), 0, 3); return lerp(STOPS[i], STOPS[i + 1], v - i); }; // the scene's own number at each stop, where the text of the next stop begins, and the scene's number at any place of the slider

export function mountPicture(fig) {
  const $ = (s) => fig.querySelector(s), all = (s) => [...fig.querySelectorAll(s)], W = JSON.parse(fig.dataset.words), rm = matchMedia('(prefers-reduced-motion: reduce)'), ac = new AbortController(), { signal } = ac, on = (el, ev, f, o) => el.addEventListener(ev, f, { signal, ...o });
  const box = $('.stage'), canvas = $('.stage > canvas'), slide = $('.way input'), play = $('[data-act="play"]'), stops = all('[data-stop]'), says = all('.say > p'), tags = all('.tag'), names = all('.band');
  const first = stand(350);
  const quiet = hush(!rm.matches); let S = null, raf = 0, last = 0, vis = false, dead = false, frozen = false, slow = 0, tour = !rm.matches, clock = 0, v = 0, goal = null, step = -1, again = false, wide = [0, 0, 0], drawn = false; // v: place on the slider, 0 to 4; drawn: the visitor holds the slider, so it is not moved for them
  const total = TOUR.reduce((a, [, r, w]) => a + r + w, 0), at = (c) => { let was = 0; for (const [to, rest, way] of TOUR) { if (c < way) return was + (to - was) * smooth(c / way); c -= way; if (c < rest) return to; c -= rest; was = to; } return was; };

  function numbers() { const k = TURN.filter((t) => place(v) >= t).length; if (k !== step) { step = k; says.forEach((e, i) => e.classList.toggle('is-off', i !== k)); stops.forEach((b, i) => b.setAttribute('aria-pressed', String(i === k))); slide.setAttribute('aria-valuetext', stops[k].textContent); } if (!drawn) slide.value = Math.round(v * 100); }
  const write = () => { play.textContent = tour ? W.pause : W.play; };
  function draw(dt) {
    if (tour) { clock += dt; if (clock >= total) { clock -= total; again = true; } v = at(clock); } else if (goal !== null) { const d = goal - v; v += clamp(d * Math.min(1, dt * 6), -dt * 1.8, dt * 1.8); if (Math.abs(goal - v) < 0.002) { v = goal; goal = null; } }
    const lit = tour ? Math.min(1, (total - clock) / OUT, again ? clock / IN : 1) : 1; canvas.style.transition = lit < 1 ? 'none' : ''; canvas.style.opacity = lit < 1 ? lit.toFixed(3) : '';
    const p = place(v); numbers(); S.frame(dt, p, quiet.swing(dt, tour)); const a = clamp((p - 2.72) / 0.25) * lit; tags.forEach((t) => { t.style.opacity = a; }); if (a > 0) S.answers().forEach(([x, y], i) => { tags[i].style.transform = `translate(${(x + 13).toFixed(1)}px, ${(y - 11).toFixed(1)}px)`; });
    S.names(wide).forEach(([x, y, on], i) => { names[i].style.opacity = on * lit; if (on) names[i].style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; });
  }
  function frame(now) { raf = 0; if (!vis || dead || !S) { last = 0; return; } const dt = first(last ? Math.min(0.05, (now - last) / 1000) : 0.016); if (last && now - last > 30) slow += 1; else slow = Math.max(0, slow - 0.5); last = now; draw(dt); if (slow > 40) { slow = 0; S.stage.calmer(); } if (quiet.more(dt, tour || goal !== null)) next(); else last = 0; }
  const next = () => { if (!raf && vis && !dead && !frozen) raf = requestAnimationFrame(frame); }, kick = () => { quiet.wake(); next(); };
  const mine = () => { if (tour) { tour = false; write(); } }, go = (to) => { if (!S) return; mine(); drawn = false; goal = to; if (rm.matches) { v = to; goal = null; draw(0); } kick(); };
  function size() { const b = box.getBoundingClientRect(); if (!S || !b.width) return; S.stage.resize(b.width, b.height); wide = names.map((t) => t.offsetWidth); S.room(b.width, b.height, b.width < 480, Math.max(...tags.map((t) => t.offsetWidth)) + 18); }
  async function load() {
    try {
      const { createPicture } = await import('./scene.js'); if (dead) return; const phone = matchMedia('(max-width: 40rem)').matches; S = await createPicture(canvas, { dpr: 2, shadow: phone ? 1024 : 2048 }); if (dead) return S.dispose(); fig.classList.add('is-live'); size(); await S.warm(); if (dead) return S.dispose(); write(); draw(1e-3); fig.classList.add('is-ready'); kick();
      fig.picture = { scene: S, go, get state() { return { v, p: place(v), tour, step, clock }; }, /** the first picture, held */ first() { frozen = true; cancelAnimationFrame(raf); raf = 0; clock = 0; v = 0; again = false; S.rest(); draw(0); }, advance(s) { frozen = true; cancelAnimationFrame(raf); raf = 0; for (let x = 0; x < s; x += 1 / 30) draw(1 / 30); } };
    } catch (e) { if (!dead) { console.warn('EEG picture:', e); fig.classList.remove('is-live'); fig.classList.add('is-still'); } }
  }

  onContext(canvas, fig, signal, () => { cancelAnimationFrame(raf); raf = 0; step = -1; canvas.style.opacity = ''; const old = S; S = null; old?.dispose(); }, load, '.tag, .band, .say > p');
  on(play, 'click', () => { if (!S) return; tour = !tour; drawn = false; goal = null; if (tour) { let c = 0, best = [9, 0]; for (; c < total - OUT; c += 0.02) { const d = Math.abs(at(c) - v); if (d < best[0] - 1e-3) best = [d, c]; } clock = best[1]; again = false; } write(); kick(); });
  on(slide, 'input', () => { if (!S) return; mine(); drawn = true; goal = null; v = +slide.value / 100; draw(0); kick(); }); on(slide, 'pointerdown', mine); on(slide, 'keydown', (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, Home: -9, End: 9 }[e.key]; if (!d || !S) return; e.preventDefault(); go(clamp((d > 0 ? Math.floor((goal ?? v) + 1e-6) : Math.ceil((goal ?? v) - 1e-6)) + d, 0, 4)); slide.setAttribute('aria-valuetext', stops[Math.round(goal ?? v)].textContent); });
  stops.forEach((b, i) => on(b, 'click', () => go(i)));
  let held = null; on(canvas, 'pointerdown', (e) => { if (!S || e.button) return; canvas.setPointerCapture(e.pointerId); held = [e.clientX, e.clientY]; S.stage.user.held = true; });
  on(canvas, 'pointermove', (e) => { if (!held || !S) return; const dx = e.clientX - held[0], dy = e.clientY - held[1], u = S.stage.user; held = [e.clientX, e.clientY]; u.az = clamp(u.az - dx * 0.004, -0.6, 0.6); u.el = clamp(u.el + dy * 0.003, -0.1, 0.8); kick(); });
  const up = () => { held = null; if (S) S.stage.user.held = false; }; on(canvas, 'pointerup', up); on(canvas, 'pointercancel', up);
  const near = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { near.disconnect(); load(); } }, { rootMargin: '500px 0px' }); near.observe(fig);
  const eye = new IntersectionObserver((l) => { vis = l[l.length - 1].isIntersecting; last = 0; kick(); }, { rootMargin: '40px 0px' }); eye.observe(box);
  const ro = new ResizeObserver(() => { size(); if (S && !frozen && fig.classList.contains('is-ready')) { draw(0); kick(); } }); ro.observe(box);
  return () => { dead = true; ac.abort(); near.disconnect(); eye.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); S?.dispose(); };
}
