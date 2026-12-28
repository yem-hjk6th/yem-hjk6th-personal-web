// What the live figures of the student page share: they load when they come near, only the one most in view draws, the model turns by
// dragging, and the names keep clear of each other.
import { clamp, rest } from '../printcell/pack.js';
import { standIn } from '../standin.js';

export const CORNER = 68; // px at the top right of the picture that belong to the full-screen button (components/FullView.astro)
const views = new Map(); let front = null;
function choose() { // one figure draws at a time: the one that fills the screen, otherwise the one with the most pixels in view, with a margin against flicker
  const full = document.fullscreenElement ?? document.querySelector('figure.is-full'); // the figures behind it still count as in view
  let best = null, most = 1; views.forEach((v, f) => { const px = f === full ? Infinity : v.px * (f === front ? 1.15 : 1); if (px > most) { most = px; best = f; } });
  if (best !== front) { front = best; views.forEach((v) => v.wake()); }
}

/** make(phone, signal) -> scene with { stage, warm(), dispose() }; ready(scene) once; tick(dt) per frame, false: nothing moves, no more frames until kick(); size(w, h, small) on every change.
    patient: below the first window it loads only after the visitor has begun to scroll, so that the page opens with the figure in view alone. */
export function run(fig, { make, ready, tick, size, grab, patient }) {
  const box = fig.querySelector('.stage'), canvas = box.querySelector('canvas'), ac = new AbortController(), { signal } = ac, on = (el, ev, f, o) => el?.addEventListener(ev, f, { signal, ...o });
  let S = null, awake = false, raf = 0, last = 0, slow = 0, dead = false, turn = 0, tries = 0, later = 0, eyes = null, broken = 0; const film = standIn(fig); // eyes: how far the model was turned when the graphics were lost
  canvas.dataset.own = ''; // a lost graphics context is answered here, not in printcell/stage.js
  const kick = () => { if (!raf && awake && !dead && front === fig) raf = requestAnimationFrame(frame); }, me = { px: 0, wake: kick }; views.set(fig, me);
  const fit = () => { // also before the scene is there, so that the figure has its final height from the start
    const b = box.getBoundingClientRect(); if (!b.width || !b.height) return; const small = b.width < 520; fig.classList.toggle('is-small', small); if (S) { S.stage.resize(b.width, b.height); S.stage.camera.clearViewOffset(); } size?.(b.width, b.height, small);
  };
  function frame(now) {
    raf = 0; if (dead || !S || front !== fig) { last = 0; return; }
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; slow = last && now - last > 30 ? slow + 1 : Math.max(0, slow - 0.5); last = now; const rests = tick(dt) === false; if (slow > 40) { slow = 0; S.stage.calmer(); S.stage.camera.clearViewOffset(); } if (rests) last = 0; else kick();
  }
  async function load() {
    let made = null; const mine = ++turn, gone = () => dead || mine !== turn;
    try {
      made = await make(matchMedia('(max-width: 40rem)').matches, signal); await rest(); if (gone()) return made.dispose(); S = made; if (eyes) Object.assign(S.stage.user, eyes); eyes = null; fig.classList.add('is-live'); fit(); await Promise.race([S.warm(), new Promise((r) => { setTimeout(r, 8000); })]); if (gone()) return made.dispose(); if (film.on) return; ready(S); awake = true; tries = 0; fig.classList.remove('is-off'); fig.classList.add('is-ready'); kick();
    } catch (e) { if (gone()) return; console.warn('figure:', e); fig.classList.remove('is-live'); made?.dispose?.(); S = null; awake = false; off(); }
  }
  function off() { // no 3D graphics: the film plays, and a figure without a film or a clip asks again twice, since a full graphics card may have room a little later
    fig.classList.add('is-off'); if (fig.dataset.film) film.start(); else if (tries < 2 && !fig.querySelector('.spare video')) { tries += 1; later = setTimeout(() => { if (!dead && !S) load(); }, tries > 1 ? 20000 : 5000); }
  }
  on(canvas, 'webglcontextlost', () => { if (dead) return; turn += 1; awake = false; cancelAnimationFrame(raf); raf = 0; fig.classList.remove('is-live', 'is-ready'); clearTimeout(later); later = setTimeout(() => { if (!dead && !fig.classList.contains('is-ready')) off(); }, 4000); }); // the still version takes over until the graphics context is back
  let held = null; on(canvas, 'webglcontextrestored', () => { if (dead || film.on) return; clearTimeout(later); film.stop(); /* a film still on its way must not cover the model */ const u = S?.stage.user; if (u) eyes = { az: u.az, el: u.el }; S?.dispose(); S = null; held = null; load(); });
  on(canvas, 'pointerdown', (e) => { if (!S || e.button) return; canvas.setPointerCapture(e.pointerId); held = [e.clientX, e.clientY]; S.stage.user.held = true; grab?.(); });
  on(canvas, 'pointermove', (e) => { if (!held || !S) return; const dx = e.clientX - held[0], dy = e.clientY - held[1], u = S.stage.user; held = [e.clientX, e.clientY]; u.az -= dx * 0.007; u.el += dy * 0.004; u.vaz = -dx * 0.12; u.vel = dy * 0.07; grab?.(true); kick(); });
  const up = () => { held = null; if (S) S.stage.user.held = false; }; on(canvas, 'pointerup', up); on(canvas, 'pointercancel', up);
  let near = null, begun = false; const watch = (rootMargin) => { near?.disconnect(); near = new IntersectionObserver((l) => { if (!begun && l.some((e) => e.isIntersecting)) { begun = true; near.disconnect(); load(); } }, { rootMargin }); near.observe(fig); }; // on a busy page 'not yet' and 'in view' can arrive in one call: any of them counts
  watch(patient && !scrollY ? '0px' : '600px 0px'); if (patient) on(window, 'scroll', () => { if (!begun) watch('600px 0px'); }, { once: true, passive: true });
  const seen = new IntersectionObserver((l) => { me.px = l[l.length - 1].intersectionRect.height; last = 0; choose(); kick(); }, { threshold: Array.from({ length: 21 }, (_, i) => i / 20) }); seen.observe(box);
  const ro = new ResizeObserver(() => { fit(); choose(); kick(); if (S && awake && front !== fig) tick(0); }); ro.observe(box); // a new size clears the canvas: a figure whose turn it is not draws one picture
  return { kick, on, get scene() { return S; }, /** A later part of the scene does not arrive: the film or the still picture takes over; a figure without a film tries again twice. */ fail() { if (dead) return; turn += 1; broken += 1; awake = false; cancelAnimationFrame(raf); raf = 0; S?.dispose(); S = null; fig.classList.remove('is-live', 'is-ready'); if (broken < 3) off(); else fig.classList.add('is-off'); }, stop() { dead = true; clearTimeout(later); film.stop(); ac.abort(); near.disconnect(); seen.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); views.delete(fig); if (front === fig) { front = null; choose(); } S?.dispose(); } };
}

/** A jump back in time: the picture fades to black, change() runs there, and it fades in again. No film runs backward to its start. step: what the buttons show meanwhile. */
export function dipper(canvas) {
  let lit = 1, change = null, step = ''; const show = () => { canvas.style.transition = lit < 1 ? 'none' : ''; canvas.style.opacity = lit < 1 ? lit.toFixed(3) : ''; };
  return {
    get step() { return change ? step : ''; }, get busy() { return change !== null || lit < 1; }, go(f, k = '') { change = f; step = k; }, stop() { change = null; }, off() { change = null; lit = 1; show(); },
    tick(dt) { if (change) { lit = Math.max(0, lit - dt / 0.3); if (!lit) { const f = change; change = null; f(); } } else if (lit < 1) lit = Math.min(1, lit + dt / 0.45); else return; show(); },
  };
}

/** Sentences that change while a figure plays: the old one fades out, then the new one in; where only a number changes, the sentence stays. -> say(texts, seconds since the last call; Infinity: at once) */
export function speaker(els) {
  const ink = els.map(() => 1), bare = (t) => t.replace(/[\d.]+/g, '');
  return (texts, dt) => els.forEach((e, i) => {
    const t = texts[i]; if (dt === Infinity || bare(e.textContent) === bare(t)) { if (e.textContent !== t) e.textContent = t; ink[i] = Math.min(1, ink[i] + dt / 0.25); } else { ink[i] = Math.max(0, ink[i] - dt / 0.15); if (!ink[i]) e.textContent = t; }
    e.style.opacity = ink[i] < 1 ? ink[i].toFixed(2) : '';
  });
}

/** Room for the longest of the texts, so that the page below does not move while they change. */
export function reserve(el, texts) {
  const c = document.createElement('p'); c.className = el.className; for (const { name, value } of el.attributes) if (name.startsWith('data-astro')) c.setAttribute(name, value); c.setAttribute('aria-hidden', 'true'); c.style.cssText = `position:absolute;visibility:hidden;min-height:0;width:${el.offsetWidth}px`; el.after(c);
  let h = 0; for (const t of new Set(texts)) { c.textContent = t; h = Math.max(h, c.offsetHeight); } c.remove(); el.style.minHeight = `${h}px`;
}

/** Gives a name the width of its longest line; a box around wrapped text would otherwise stay as wide as the room it had. */
function fit(t, room) {
  if (t.room === room) return; t.room = room; const e = t.el, r = document.createRange(); e.style.width = ''; e.style.maxWidth = `${room}px`; r.selectNodeContents(t.txt);
  const c = getComputedStyle(e), pad = c.boxSizing === 'border-box' ? parseFloat(c.paddingLeft) + parseFloat(c.paddingRight) : 0; e.style.width = `${Math.ceil(Math.max(r.getBoundingClientRect().width, t.bars[0]?.offsetWidth ?? 0) + pad + 0.5)}px`;
}

/** Names with leader lines: two columns on a wide figure; numbers in the picture and a list below it on a small one. */
export function names(fig, columns = [0.2, 0.8]) {
  const box = fig.querySelector('.tags'), svg = box.querySelector('svg'), key = fig.querySelector('.key'); let tags = [], cols = columns;
  document.fonts?.ready.then(() => tags.forEach((t) => { t.room = 0; })); // measured again once the typeface is there
  return {
    room(lists) { // the list below a small figure keeps the height of its longest version
      if (!key) return; key.style.minHeight = ''; if (!key.offsetParent) return; const c = key.cloneNode(false); let h = 0; c.setAttribute('aria-hidden', 'true'); c.style.cssText = `position:absolute;visibility:hidden;min-height:0;width:${key.offsetWidth}px`; key.after(c);
      for (const list of lists) { c.replaceChildren(...list.map(({ text, bar }) => { const li = document.createElement('li'); li.textContent = text; if (bar) li.append(document.createElement('b')); return li; })); h = Math.max(h, c.offsetHeight); } c.remove(); key.style.minHeight = `${h}px`;
    },
    set(list, c = columns) { // [{ id, text, bar }]; bar: colour of a small level bar
      cols = c; tags.forEach((t) => { t.el.remove(); t.line.remove(); t.dot.remove(); }); key?.replaceChildren();
      tags = list.map(({ id, text, bar }, i) => {
        const el = document.createElement('span'), num = document.createElement('i'), line = document.createElementNS(svg.namespaceURI, 'polyline'), dot = document.createElementNS(svg.namespaceURI, 'circle'), li = document.createElement('li'); num.textContent = i + 1; const txt = document.createTextNode(text); el.append(num, txt); li.textContent = text; dot.setAttribute('r', 2.5); svg.append(line, dot); box.append(el); key?.append(li); const bars = bar ? [el, li].map((o) => { const b = document.createElement('b'); b.style.color = bar; o.append(b); return b; }) : [];
        for (const o of [el, line, dot]) o.style.opacity = 0; return { id, el, txt, line, dot, li, bars, a: 0, y: null, side: 0, over: false, room: 0 };
      });
    },
    place(points, dt, w, h, small, free) { // points: id -> { x, y, on, side, dy }; free: a name may change its side when the model is turned
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`); const P = tags.map((t) => points[t.id]);
      tags.forEach((t, i) => { const p = P[i], to = p?.on && (small || !t.over) ? 1 : 0; for (const b of t.bars) b.style.setProperty('--v', (p.level ?? 0).toFixed(3)); t.a = dt ? t.a + clamp(to - t.a, -dt * 4, dt * 3) : to; const o = t.a.toFixed(2); t.el.style.opacity = t.dot.style.opacity = o; t.line.style.opacity = (t.a * 0.85).toFixed(2); t.li.style.opacity = (0.5 + 0.5 * t.a).toFixed(2); if (!free || !t.side) t.side = p.side ?? (p.x < w / 2 ? -1 : 1); else if (t.side < 0 && p.x > w * 0.62) t.side = 1; else if (t.side > 0 && p.x < w * 0.38) t.side = -1; });
      if (small) {
        const spots = tags.map((t, i) => [clamp(P[i].x + t.side * 26, 14, w - 14), clamp(P[i].y - 12, 14, h - 14)]);
        for (let k = 0; k < 3; k++) spots.forEach((p, i) => spots.forEach((q, j) => { if (j <= i || !P[i].on || !P[j].on) return; const dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy); if (d < 26) { const f = (26 - d) / 2, uy = Math.abs(dy) < 1 ? 1 : Math.sign(dy); p[1] = clamp(p[1] - uy * f, 14, h - 14); q[1] = clamp(q[1] + uy * f, 14, h - 14); } }));
        tags.forEach((t, i) => { const [x, y] = spots[i], p = P[i]; if (t.room) { t.room = 0; t.el.style.maxWidth = t.el.style.width = ''; } t.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`; t.line.setAttribute('points', `${x.toFixed(1)},${y.toFixed(1)} ${p.x.toFixed(1)},${p.y.toFixed(1)}`); t.dot.setAttribute('cx', p.x.toFixed(1)); t.dot.setAttribute('cy', p.y.toFixed(1)); }); return;
      }
      for (const s of [-1, 1]) {
        const x = w * cols[s < 0 ? 0 : 1], room = Math.round(s < 0 ? x - 12 : w - x - 12), col = tags.map((t, i) => [t, P[i]]).filter(([t]) => t.side === s).sort((a, b) => a[1].y - b[1].y); col.forEach(([t]) => fit(t, room)); const hs = col.map(([t]) => t.el.offsetHeight + 8), ys = []; let y = 10;
        col.forEach(([t, p], i) => { ys[i] = Math.max(y, p.y - hs[i] / 2 + (p.dy ?? 0) * h, s > 0 && x + t.el.offsetWidth > w - CORNER ? CORNER : 0); y = ys[i] + hs[i]; }); let floor = h - 10; for (let i = col.length - 1; i >= 0; i--) { ys[i] = Math.min(ys[i], floor - hs[i]); floor = ys[i]; }
        col.forEach(([t, p], i) => {
          const to = ys[i] + hs[i] / 2 - 4; t.y = t.y === null || !dt ? to : t.y + (to - t.y) * (1 - Math.exp(-dt * 7)); t.el.style.transform = `translate(${x}px,${t.y.toFixed(1)}px) translate(${s < 0 ? '-100%' : '0'},-50%)`; t.over = s * (p.x - x) > -4 && Math.abs(p.y - to) < hs[i] / 2; t.el.style.textAlign = s < 0 ? 'right' : 'left';
          const a = x - s * 8, b = a - s * 16; t.line.setAttribute('points', `${a},${t.y.toFixed(1)} ${s * (p.x - b) < 0 ? b : a},${t.y.toFixed(1)} ${p.x.toFixed(1)},${p.y.toFixed(1)}`); t.dot.setAttribute('cx', p.x.toFixed(1)); t.dot.setAttribute('cy', p.y.toFixed(1));
        });
      }
    },
  };
}
