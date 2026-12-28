// Two sketches in their nets, the slider that pulls the nets straight, and the score on the way. Runs by itself until touched.
import { onContext } from '../context.js';
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { stand } from '../firstpicture.js';
import { hush } from '../hush.js';

const HOLD = [0.7, 2, 1.7, 0.8], START = 0.6; // seconds: bent net, pulling, result, going back; START: where the first round begins, since the first picture has shown the bent net already

export function mountNets(fig) {
  const $ = (s) => fig.querySelector(s), all = (s) => [...fig.querySelectorAll(s)], W = JSON.parse(fig.dataset.words), rm = matchMedia('(prefers-reduced-motion: reduce)'), ac = new AbortController(), { signal } = ac, on = (el, ev, f, o) => el.addEventListener(ev, f, { signal, ...o });
  const box = $('.stage'), canvas = $('.stage > canvas'), slide = $('.pull input'), play = $('[data-act="play"]'), picks = all('[data-pair]'), cells = all('.cell');
  const first = stand(350);
  const quiet = hush(!rm.matches); let S = null, D = null, raf = 0, last = 0, vis = false, dead = false, frozen = false, slow = 0, tour = !rm.matches, clock = START, t = 0, goal = null, pair = 0, single = false;
  const cycle = HOLD.reduce((a, b) => a + b, 0), at = (c) => { const [a, b, d] = HOLD; return c < a ? 0 : c < a + b ? smooth((c - a) / b) : c < a + b + d ? 1 : 1 - smooth((c - a - b - d) / HOLD[3]); };
  const dice = (p, v = t) => { const L = p.dice, x = v * (L.length - 1), i = Math.min(L.length - 2, Math.floor(x)); return lerp(L[i], L[i + 1], x - i); };

  function numbers() { cells.forEach((c, k) => { const s = dice(D.pairs[k]).toFixed(2), e = c.querySelector('b'); if (e.textContent !== s) e.textContent = s; }); if (document.activeElement !== slide || tour) slide.value = Math.round(t * 100); slide.style.setProperty('--p', `${t * 100}%`); }
  function write() { play.textContent = tour ? W.pause : W.play; picks.forEach((b, i) => b.setAttribute('aria-pressed', String(i === pair))); cells.forEach((c, i) => c.classList.toggle('is-off', i !== pair)); const v = goal ?? t; slide.setAttribute('aria-valuetext', `${Math.round(v * 100)}%. ${cells.map((c, k) => `${c.dataset.name}: ${W.score} ${dice(D.pairs[k], v).toFixed(2)}`).join(', ')}`); }
  function draw(dt) {
    if (tour) { const was = clock; clock += dt; if (clock >= cycle) { clock -= cycle; if (single) { pair = (pair + 1) % D.pairs.length; write(); } } t = at(clock); if (was === clock) return; } else if (goal !== null) { t += clamp(goal - t, -dt * 2.4, dt * 2.4); if (Math.abs(goal - t) < 1e-4) { t = goal; goal = null; } }
    numbers(); S.frame(dt, t, pair, quiet.swing(dt, tour));
  }
  function frame(now) { raf = 0; if (!vis || dead || !S) { last = 0; return; } const dt = first(last ? Math.min(0.05, (now - last) / 1000) : 0.016); if (last && now - last > 30) slow += 1; else slow = Math.max(0, slow - 0.5); last = now; draw(dt); if (slow > 40) { slow = 0; S.stage.calmer(); } if (quiet.more(dt, tour || S.moving || goal !== null)) next(); else last = 0; }
  const next = () => { if (!raf && vis && !dead && !frozen) raf = requestAnimationFrame(frame); }, kick = () => { quiet.wake(); next(); };
  const mine = () => { if (tour) { tour = false; if (S) write(); } };
  function size() { const b = box.getBoundingClientRect(); if (!S || !b.width) return; const one = getComputedStyle(box).getPropertyValue('--boards').trim() === '1'; if (one !== single) S.now(); single = one; S.stage.resize(b.width, b.height); S.room(b.width, b.height, single, b.width * 0.012, b.height * 0.025); }
  async function load() {
    try {
      const [{ createBoards }, r] = await Promise.all([import('./scene.js'), fetch(fig.dataset.src, { signal })]); if (!r.ok) throw new Error(`${fig.dataset.src}: ${r.status}`); D = await r.json(); if (dead) return; const phone = matchMedia('(max-width: 40rem)').matches;
      S = await createBoards(canvas, { dpr: 2, shadow: phone ? 1024 : 2048, fine: !phone }, D); if (dead) return S.dispose(); fig.classList.add('is-live'); size(); await S.warm(); if (dead) return S.dispose(); numbers(); write(); S.now(); S.frame(0.001, t, pair, 0); fig.classList.add('is-ready'); kick();
      fig.nets = { scene: S, get state() { return { t, tour, pair, single, clock }; }, /** the first picture, held */ first() { frozen = true; cancelAnimationFrame(raf); raf = 0; clock = START; pair = 0; t = 0; S.rest(); S.now(); write(); numbers(); S.frame(0, 0, 0, 0); }, advance(s) { frozen = true; cancelAnimationFrame(raf); raf = 0; for (let x = 0; x < s; x += 1 / 30) draw(1 / 30); } };
    } catch (e) { if (!dead) { console.warn('sketch nets:', e); fig.classList.remove('is-live'); fig.classList.add('is-still'); } }
  }

  onContext(canvas, fig, signal, () => { cancelAnimationFrame(raf); raf = 0; const old = S; S = null; old?.dispose(); }, load, '.cell');
  on(play, 'click', () => { if (!S) return; tour = !tour; goal = null; if (tour) { const [a, b, d] = HOLD; clock = t >= 0.999 ? a + b + d : t <= 0.001 ? a : a + b * inverse(t); } write(); kick(); });
  const inverse = (v) => { let a = 0, b = 1; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (smooth(m) < v) a = m; else b = m; } return a; };
  const go = (v) => { if (!S) return; tour = false; goal = clamp(v, 0, 1); if (rm.matches) { t = goal; goal = null; } write(); draw(0.016); kick(); };
  on(slide, 'input', () => go(+slide.value / 100)); on(slide, 'pointerdown', mine);
  on(slide, 'keydown', (e) => { const v = Math.round((goal ?? t) * 10) / 10, to = { ArrowRight: v + 0.1, ArrowUp: v + 0.1, ArrowLeft: v - 0.1, ArrowDown: v - 0.1, Home: 0, End: 1 }[e.key]; if (to === undefined || !S) return; e.preventDefault(); go(to); slide.value = Math.round(goal === null ? t * 100 : goal * 100); });
  picks.forEach((b, i) => on(b, 'click', () => { if (!S) return; pair = i; if (tour) clock = 0; write(); kick(); }));
  let held = null; on(canvas, 'pointerdown', (e) => { if (!S || e.button) return; canvas.setPointerCapture(e.pointerId); held = [e.clientX, e.clientY]; S.stage.user.held = true; });
  on(canvas, 'pointermove', (e) => { if (!held || !S) return; const dx = e.clientX - held[0], dy = e.clientY - held[1], u = S.stage.user; held = [e.clientX, e.clientY]; u.az = clamp(u.az - dx * 0.004, -0.5, 0.5); u.el = clamp(u.el + dy * 0.003, 0.45 - S.el, 1.45 - S.el); kick(); });
  const up = () => { held = null; if (S) S.stage.user.held = false; }; on(canvas, 'pointerup', up); on(canvas, 'pointercancel', up);
  const near = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { near.disconnect(); load(); } }, { rootMargin: '500px 0px' }); near.observe(fig);
  const eye = new IntersectionObserver((l) => { vis = l[l.length - 1].isIntersecting; last = 0; kick(); }, { rootMargin: '40px 0px' }); eye.observe(box);
  const ro = new ResizeObserver(() => { size(); if (S && !frozen) { S.frame(0, t, pair, 0); kick(); } }); ro.observe(box);
  return () => { dead = true; ac.abort(); near.disconnect(); eye.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); S?.dispose(); };
}
