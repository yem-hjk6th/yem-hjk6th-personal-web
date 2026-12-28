// Steps, labels and pointer control of the print-head figure.
import { createGhost } from '../printcell/ghost.js';
import { loadPack, clamp } from '../printcell/pack.js';

// label -> point on the head (mm) or the name of a moving place; [x, y, z]
const AT = {
  whole: { motor: [-39, -30, 400], hopper: [101, -6, 430], pipe: [56, -10, 230], camera_b: [-112, -8, 66], camera_a: [107, -8, 66], cage: [-33, -22, 112], nozzle: [3, -7, 9] },
  extruder: { coupling: [-13, -5, 230], pellets: [52, -9, 224], screw: [-8.5, -4, 181], barrel: [11.5, 0, 146], heater: [-20.3, 0, 84], melt: [7, -5, 52], nozzle: [6.5, 0, 10] },
  cage: { ears: [52, -15, 160], posts: [-31, -17, 160], arm: [66, -4, 76], ring: [-30, -26, 94], holder: [49, 12, 27], frame: [124, -19, 87] },
  cameras: { camera_b: [-112, -8, 60], camera_a: [107, -8, 58], strip: 'strip', bead: 'fresh' },
  scopes: { scope_1: [22, 7.5, 11.5], scope_2: [-22, 7.5, 11.5], exit: 'exit', bead: 'fresh' },
};
const COLS = { cage: [0.2, 0.83], cameras: [0.19, 0.81] }, LOWER = { exit: 0.2, bead: 0.14, strip: 0.16 }; // label columns (share of the width); labels that sit below their point (share of the height)
const ORDER = Object.keys(AT), STAY = 4.1;
// The automatic round says one short sentence in each step and names three parts. Who chooses a step, turns the head or pauses gets the full text and every name.
const KEY = { whole: ['hopper', 'cage', 'nozzle'], extruder: ['pellets', 'screw', 'melt'], cage: ['ears', 'arm', 'holder'], cameras: ['camera_b', 'camera_a', 'bead'], scopes: ['scope_1', 'scope_2', 'exit'] };

export function mountHeadTour(fig) {
  const $ = (s) => fig.querySelector(s), rm = matchMedia('(prefers-reduced-motion: reduce)'), ac = new AbortController(), { signal } = ac, on = (el, ev, f, o) => el.addEventListener(ev, f, { signal, ...o });
  const box = $('.stage'), canvas = $('canvas'), svg = $('.tags svg'), tagBox = $('.tags'), play = $('[data-act="play"]'), steps = [...fig.querySelectorAll('[data-step]')], note = $('[data-out="note"]'), key = $('.key'), W = JSON.parse(fig.dataset.words);
  let S = null, playing = !rm.matches, tour = !rm.matches, stay = 0, raf = 0, last = 0, vis = false, dead = false, step = 'whole', tags = [], slow = 0, small = false, ghost = null, cut = false;

  async function load() {
    try {
      const [{ createHeadScene }, pack] = await Promise.all([import('./scene.js'), loadPack(fig.dataset.model, signal)]); if (dead) return; const phone = matchMedia('(max-width: 40rem)').matches;
      S = await createHeadScene(canvas, { dpr: phone ? 1.75 : 2, shadow: phone ? 1024 : 2048 }, pack); if (dead) return S.dispose(); ghost = createGhost(canvas); fig.classList.add('is-live'); size(); await S.warm(); if (dead) return S.dispose(); S.settle(); fig.classList.add('is-ready'); show('whole', true); kick();
      fig.headTour = { scene: S, show, pause() { playing = tour = false; label(); name(); }, get step() { return step; } };
    } catch (e) { if (!dead) { console.warn('print head:', e); fig.classList.remove('is-live'); fig.classList.add('is-off'); } }
  }
  const label = () => { play.textContent = playing ? W.pause : W.play; };
  function show(k, still) {
    cut = !still && !(rm.matches && !playing) && S.turn(k) > 1.2; step = k; stay = 0; if (!cut) S.go(k, still ? 0.01 : 1.2); steps.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.step === k))); label(); name(true); // to the other side of the head the picture cross-fades: the way round it would be long
    tagBox.classList.remove('is-in'); if (rm.matches && !playing) { S.frame(0, { instant: true, drift: 0, moving: false }); place(0); }
  }
  function name(fresh) { // the sentence and the labels of this step
    const all = !tour || !playing, old = fresh ? {} : Object.fromEntries(tags.map((t) => [t.n, t])); note.textContent = W.steps[step][all ? 'text' : 'short']; tags.forEach((t) => { t.el.remove(); t.line.remove(); t.dot.remove(); }); key.replaceChildren();
    tags = Object.entries(AT[step]).filter(([n]) => all || KEY[step].includes(n)).map(([n, at], i) => {
      const el = document.createElement('span'), num = document.createElement('i'), line = document.createElementNS(svg.namespaceURI, 'polyline'), dot = document.createElementNS(svg.namespaceURI, 'circle'); num.textContent = i + 1; el.append(num, W.parts[n]); dot.setAttribute('r', 2.5); svg.append(line, dot); tagBox.append(el); if (!fresh && !old[n] && !rm.matches) for (const e of [el, line, dot]) e.animate({ opacity: [0, e === line ? 0.85 : 1] }, 300);
      const li = document.createElement('li'); li.textContent = W.parts[n]; key.append(li); return { n, at, el, line, dot, y: old[n]?.y ?? null, side: old[n]?.side ?? 0 };
    });
  }
  const mine = () => { if (!tour) return; tour = false; if (S) name(); };
  function place(dt) { // labels keep to two columns, in the order of the points they name, never closer than a line
    const [w, h] = S.stage.size; if (!w) return; const pts = tags.map((t) => S.project(typeof t.at === 'string' ? S.anchors[t.at]() : t.at)), [cl, cr] = COLS[step] ?? [0.245, 0.755], xl = w * cl, xr = w * cr;
    tags.forEach((t, i) => { const x = pts[i][0]; if (!t.side) t.side = x < w / 2 ? -1 : 1; else if (t.side < 0 && x > w * 0.56) t.side = 1; else if (t.side > 0 && x < w * 0.44) t.side = -1; });
    const ex = tags.findIndex((t) => t.n === 'exit'), fr = tags.findIndex((t) => t.n === 'bead'); if (ex >= 0 && fr >= 0) { const side = Math.sign(pts[ex][0] - pts[fr][0]) || 1; if (tags[ex].side !== side) { tags[ex].side = side; tags[fr].side = -side; tags[ex].y = tags[fr].y = null; } } // the bead trails on one side, the die exit is named on the other
    if (small) { // phones: a number beside each part, the names stand below the picture
      const spots = tags.map((t, i) => [clamp(pts[i][0] + t.side * 24, 13, w - 13), clamp(pts[i][1] + (LOWER[t.n] && step !== 'whole' && step !== 'extruder' ? 26 : 0), 13, h - 13)]);
      for (let k = 0; k < 3; k++) spots.forEach((p, i) => spots.forEach((q, j) => { if (j <= i) return; const dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy); if (d < 25) { const f = (25 - d) / 2, uy = Math.abs(dy) < 1 ? 1 : Math.sign(dy); p[1] = clamp(p[1] - uy * f, 13, h - 13); q[1] = clamp(q[1] + uy * f, 13, h - 13); } }));
      tags.forEach((t, i) => { const [x, y] = spots[i], [ax, ay] = pts[i]; t.el.style.maxWidth = ''; t.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`; t.line.setAttribute('points', `${x.toFixed(1)},${y.toFixed(1)} ${ax.toFixed(1)},${ay.toFixed(1)}`); t.dot.setAttribute('cx', ax.toFixed(1)); t.dot.setAttribute('cy', ay.toFixed(1)); }); return;
    }
    for (const s of [-1, 1]) {
      const col = tags.map((t, i) => [t, pts[i]]).filter(([t]) => t.side === s).sort((a, b) => a[1][1] - b[1][1]), hs = col.map(([t]) => t.el.offsetHeight + 8), ys = []; let y = 6;
      col.forEach(([t, p], i) => { ys[i] = Math.max(y, p[1] + (step === 'whole' || step === 'extruder' ? 0 : (LOWER[t.n] ?? 0) * h) - hs[i] / 2); y = ys[i] + hs[i]; }); let floor = h - 6; for (let i = col.length - 1; i >= 0; i--) { ys[i] = Math.min(ys[i], floor - hs[i]); floor = ys[i]; }
      col.forEach(([t, p], i) => {
        const to = ys[i] + hs[i] / 2 - 4; t.y = t.y === null || !dt ? to : t.y + (to - t.y) * (1 - Math.exp(-dt * 9)); const x = s < 0 ? xl : xr; t.el.style.transform = `translate(${x}px,${t.y.toFixed(1)}px) translate(${s < 0 ? '-100%' : '0'},-50%)`; t.el.style.textAlign = s < 0 ? 'right' : 'left'; t.el.style.maxWidth = `${s < 0 ? xl - 2 : w - xr - 2}px`;
        const a = x - s * 8, b = a - s * 14; t.line.setAttribute('points', `${a},${t.y} ${s * (p[0] - b) < 0 ? b : a},${t.y} ${p[0].toFixed(1)},${p[1].toFixed(1)}`); t.dot.setAttribute('cx', p[0].toFixed(1)); t.dot.setAttribute('cy', p[1].toFixed(1));
      });
    }
  }
  function frame(now) {
    raf = 0; if (!vis || dead || !S) { last = 0; return; } const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; if (last && now - last > 30) slow += 1; else slow = Math.max(0, slow - 0.5); last = now;
    if (playing && tour && (stay += dt) > STAY) show(ORDER[(ORDER.indexOf(step) + 1) % ORDER.length]);
    S.frame(dt, { moving: playing, drift: playing ? 1 : 0 }); ghost.step(dt); if (cut) { cut = false; ghost.take(); ghost.fade(0.5); S.go(step, 1.1, true); }
    place(dt); tagBox.classList.toggle('is-in', S.near); if (slow > 40) { slow = 0; S.stage.calmer(); }
    kick();
  }
  const kick = () => { if (!raf && vis && !dead) raf = requestAnimationFrame(frame); };
  function size() { const b = box.getBoundingClientRect(); small = b.width < 520; fig.classList.toggle('is-small', small); if (!S) return; S.stage.resize(b.width, b.height); S.stage.camera.clearViewOffset(); svg.setAttribute('viewBox', `0 0 ${b.width} ${b.height}`); }
  on(play, 'click', () => { playing = !playing; label(); if (S && tour) name(); kick(); });
  steps.forEach((b) => on(b, 'click', () => { tour = false; if (S) { show(b.dataset.step); kick(); } }));
  let held = null; on(canvas, 'pointerdown', (e) => { if (!S || e.button) return; canvas.setPointerCapture(e.pointerId); held = [e.clientX, e.clientY]; S.stage.user.held = true; });
  on(canvas, 'pointermove', (e) => { if (!held) return; const dx = e.clientX - held[0], dy = e.clientY - held[1], u = S.stage.user; held = [e.clientX, e.clientY]; if (Math.abs(dx) + Math.abs(dy) > 1) mine(); u.az -= dx * 0.007; u.el += dy * 0.004; u.vaz = -dx * 0.12; u.vel = dy * 0.07; kick(); });
  const up = () => { held = null; if (S) S.stage.user.held = false; }; on(canvas, 'pointerup', up); on(canvas, 'pointercancel', up);
  const near = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { near.disconnect(); load(); } }, { rootMargin: '600px 0px' }); near.observe(fig);
  const seen = new IntersectionObserver((l) => { const e = l[l.length - 1]; vis = e.isIntersecting; last = 0; kick(); }, { rootMargin: '40px 0px' }); seen.observe(box);
  const ro = new ResizeObserver(() => { size(); kick(); }); ro.observe(box);
  return () => { dead = true; ac.abort(); near.disconnect(); seen.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); S?.dispose(); };
}
