// Page side of the big sheet: it is drawn in a plain canvas from tiles, and only the tiles that are looked at are loaded.
// Mouse: drag, double click, Ctrl + wheel (the wheel alone scrolls the page; in full screen it zooms). Finger: sideways moves the sheet, up and down scrolls the
// page; in full screen every direction moves the sheet and two fingers zoom. Keys: arrows, + and -, Home for the whole sheet. Nothing moves by itself.
import { SHEET, W, H, TILE, SIZES, keep, flight } from './view.js';

export function mountSheetWalk(fig) {
  const $ = (s) => fig.querySelector(s), base = fig.dataset.base, words = JSON.parse(fig.dataset.words), rm = matchMedia('(prefers-reduced-motion: reduce)');
  const ac = new AbortController(), { signal } = ac, on = (el, ev, f, o) => el.addEventListener(ev, f, { signal, ...o });
  const box = $('.stage'), canvas = $('.stage > canvas'), g = canvas.getContext('2d', { alpha: false }), strip = $('.strip'), mark = $('.strip i'), full = $('[data-act="full"]'), places = [...fig.querySelectorAll('[data-place]')], voice = $('[data-out="read"]');
  let w = 0, h = 0, dpr = 1, view = null, fly = null, glide = null, raf = 0, dead = false, live = false, ground = null, order = 0;
  const tiles = new Map(), KEEP = matchMedia('(max-width: 42.5rem)').matches ? 26 : 48; // pictures held at a time

  const aspect = () => w / h, near = () => Math.max(w / 120, 3.2), k = () => w / view[2]; // px per metre
  const X = (x) => (x - view[0]) * k() + w / 2, Y = (v) => (view[1] - v) * k() + h / 2;
  const put = (v) => { view = keep(v, aspect(), near()); };
  const picture = (src) => { const p = new Image(); p.decoding = 'async'; p.src = src; return p.decode().then(() => p); };

  function size() {
    const r = box.getBoundingClientRect(); if (!r.width || !r.height) return false; const was = w ? aspect() : 0;
    w = r.width; h = r.height; dpr = Math.min(devicePixelRatio || 1, 2.5); canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    if (!view) put(first()); else { if (was && Math.abs(view[2] / was - H) < 0.6 && view[2] < W * 0.98) view[2] = H * aspect(); put(view); } // a sheet that filled the height keeps doing so
    return true;
  }
  // The first view stands on the still picture: the sheet over its full height, from its left end (a phone begins at the tree before the first lit house).
  const first = () => { const wide = H * aspect(), from = aspect() < 1.2 ? Number(fig.dataset.from) : SHEET.x0; return [from + wide / 2, (SHEET.v0 + SHEET.v1) / 2, wide]; };
  const goal = (at) => keep([at[0], at[1], at[2] * (aspect() < 1.2 && at[2] < 100 ? 0.6 : 1)], aspect(), near());

  // ---- tiles
  const seen = (q, s, more = 0) => { const a = q[2] / 2 + more, b = q[2] / aspect() / 2 + more, tw = TILE[0] / s.ppm, th = TILE[1] / s.ppm, c = (x, n) => Math.min(Math.max(Math.floor(x), 0), n - 1), l = []; for (let j = c((SHEET.v1 - q[1] - b) / th, s.rows); j <= c((SHEET.v1 - q[1] + b) / th, s.rows); j++) for (let i = c((q[0] - a - SHEET.x0) / tw, s.cols); i <= c((q[0] + a - SHEET.x0) / tw, s.cols); i++) l.push([i, j]); return l; };
  const sizeFor = (q) => { const want = (w / q[2]) * dpr * 0.8, n = SIZES.findIndex((s) => s.ppm >= want); return n < 0 ? SIZES.length - 1 : n; };
  function call(q, more = 0) {
    const n = sizeFor(q), s = SIZES[n], jobs = [];
    for (const [i, j] of seen(q, s, more)) { const id = `${n}/${i}_${j}`; let t = tiles.get(id); if (!t) { t = { n, i, j, img: null, used: ++order }; tiles.set(id, t); t.job = picture(`${base}${id}.webp`).then((p) => { t.img = p; kick(); }).catch(() => { tiles.delete(id); }); } t.used = ++order; jobs.push(t.job); }
    if (tiles.size > KEEP) [...tiles].filter(([, t]) => t.img).sort((a, b) => a[1].used - b[1].used).slice(0, tiles.size - KEEP).forEach(([id]) => tiles.delete(id));
    return Promise.all(jobs);
  }

  function draw() {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; const q = 1 / dpr, snap = (x) => Math.round(x / q) * q;
    const lay = (img, x0, v1, mw, mh) => { const a = snap(X(x0)), b = snap(X(x0 + mw)), c = snap(Y(v1)), d = snap(Y(v1 - mh)); if (b > 0 && a < w && d > 0 && c < h) g.drawImage(img, a, c, b - a, d - c); };
    if (ground) lay(ground, SHEET.x0, SHEET.v1, W, H); const top = sizeFor(view);
    for (let n = 0; n <= top; n++) { const s = SIZES[n]; for (const [i, j] of seen(view, s)) { const t = tiles.get(`${n}/${i}_${j}`); if (t?.img) lay(t.img, SHEET.x0 + (i * TILE[0]) / s.ppm, SHEET.v1 - (j * TILE[1]) / s.ppm, TILE[0] / s.ppm, TILE[1] / s.ppm); } }
    const vh = view[2] / aspect(), pc = (x) => `${Math.min(Math.max(x, 0), 1) * 100}%`; mark.style.left = pc((view[0] - view[2] / 2 - SHEET.x0) / W); mark.style.right = pc((SHEET.x1 - view[0] - view[2] / 2) / W); mark.style.top = pc((SHEET.v1 - view[1] - vh / 2) / H); mark.style.bottom = pc((view[1] - vh / 2 - SHEET.v0) / H);
  }
  function tick(now) {
    raf = 0; if (dead || !live) return;
    if (fly) { const t = Math.min((now - (fly.t0 ||= now)) / fly.ms, 1), e = t * t * t * (t * (6 * t - 15) + 10); put(t < 1 ? fly.way.at(e) : fly.to); if (t >= 1) fly = null; }
    else if (glide) { const dt = Math.min(now - glide.t, 40); glide.t = now; const f = Math.exp(-dt / 210); put([view[0] - (glide.x * dt) / k(), view[1] + (glide.y * dt) / k(), view[2]]); glide.x *= f; glide.y *= f; if (Math.hypot(glide.x, glide.y) < 0.015) glide = null; }
    if (!fly) call(view, view[2] * 0.12); draw(); if (fly || glide) kick();
  }
  const kick = () => { if (!raf && !dead) raf = requestAnimationFrame(tick); };

  // ---- moves
  const mine = () => { fly = glide = null; places.forEach((b) => b.setAttribute('aria-pressed', 'false')); };
  const pan = (dx, dy) => { put([view[0] - dx / k(), view[1] + dy / k(), view[2]]); kick(); };
  function zoom(f, px = w / 2, py = h / 2) { const x = view[0] + (px - w / 2) / k(), v = view[1] - (py - h / 2) / k(), m = keep([view[0], view[1], view[2] / f], aspect(), near())[2], q = m / view[2]; return [x + (view[0] - x) * q, v + (view[1] - v) * q, m]; }
  function go(to, ms) { glide = null; to = keep(to, aspect(), near()); if (rm.matches) { put(to); fly = null; kick(); return; } const way = flight(view, to); fly = { way, to, ms: ms ?? Math.min(500 + way.length * 520, 3200) }; call(to); kick(); }

  const local = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, down = new Map(); let trail = [];
  on(canvas, 'pointerdown', (e) => { if (!live || e.button) return; down.set(e.pointerId, local(e)); try { canvas.setPointerCapture(e.pointerId); } catch { /* a finger that was passed on */ } trail = [[e.timeStamp, ...local(e)]]; mine(); });
  on(canvas, 'pointermove', (e) => {
    const a = down.get(e.pointerId); if (!a) return; const b = local(e);
    if (down.size === 2) { const [o] = [...down].filter(([id]) => id !== e.pointerId).map(([, p]) => p), d0 = Math.hypot(a[0] - o[0], a[1] - o[1]), d1 = Math.hypot(b[0] - o[0], b[1] - o[1]); if (d0 > 8) put(zoom(d1 / d0, (b[0] + o[0]) / 2, (b[1] + o[1]) / 2)); pan((b[0] - a[0]) / 2, (b[1] - a[1]) / 2); }
    else pan(b[0] - a[0], b[1] - a[1]);
    down.set(e.pointerId, b); trail.push([e.timeStamp, ...b]); if (trail.length > 6) trail.shift();
  });
  const up = (e) => {
    if (!down.delete(e.pointerId) || down.size || e.type !== 'pointerup' || rm.matches) return; const a = trail[0], b = trail[trail.length - 1], dt = b[0] - a[0];
    if (dt > 8 && performance.now() - b[0] < 90) { const x = (b[1] - a[1]) / dt, y = (b[2] - a[2]) / dt; if (Math.hypot(x, y) > 0.12) { glide = { x, y, t: performance.now() }; kick(); } }
  };
  on(canvas, 'pointerup', up); on(canvas, 'pointercancel', up); on(canvas, 'dblclick', (e) => { const p = local(e); mine(); go(zoom(2.2, ...p), 420); });
  on(box, 'wheel', (e) => {
    if (!live) return; const whole = big();
    if (e.ctrlKey || (whole && Math.abs(e.deltaY) > Math.abs(e.deltaX))) { e.preventDefault(); mine(); const d = Math.min(Math.max(e.deltaY * (e.deltaMode ? 30 : 1), -60), 60); put(zoom(Math.exp(-d * (e.ctrlKey ? 0.0075 : 0.0045)), ...local(e))); kick(); }
    else if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); mine(); pan(-e.deltaX, 0); }
  }, { passive: false });
  on(box, 'keydown', (e) => {
    if (!live || e.target !== box || e.ctrlKey || e.metaKey || e.altKey) return; const s = [w * 0.16, h * 0.16], key = { ArrowLeft: [s[0], 0], ArrowRight: [-s[0], 0], ArrowUp: [0, s[1]], ArrowDown: [0, -s[1]] }[e.key];
    if (key) { e.preventDefault(); const from = fly ? fly.to : view; mine(); go([from[0] - key[0] / k(), from[1] + key[1] / k(), from[2]], 200); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); mine(); go(zoom(1.5), 220); } else if (e.key === '-' || e.key === '_') { e.preventDefault(); mine(); go(zoom(1 / 1.5), 220); }
    else if (e.key === 'Home') { e.preventDefault(); places[0].click(); }
  });
  on($('[data-act="in"]'), 'click', () => { mine(); go(zoom(1.8), 380); }); on($('[data-act="out"]'), 'click', () => { mine(); go(zoom(1 / 1.8), 380); });
  places.forEach((b) => on(b, 'click', () => { const at = JSON.parse(b.dataset.place); mine(); b.setAttribute('aria-pressed', 'true'); go(goal(at)); voice.textContent = words.shown.replace('%', b.textContent.trim()); }));
  // the small sheet below: where one is, and the quickest way to another place
  let hold = false; const jump = (e) => { const r = strip.getBoundingClientRect(); mine(); put([SHEET.x0 + ((e.clientX - r.left) / r.width) * W, view[2] / aspect() < H * 0.98 ? SHEET.v1 - ((e.clientY - r.top) / r.height) * H : view[1], view[2]]); kick(); };
  on(strip, 'pointerdown', (e) => { if (!live || e.button) return; hold = true; try { strip.setPointerCapture(e.pointerId); } catch { /* as above */ } jump(e); }); on(strip, 'pointermove', (e) => { if (hold) jump(e); }); for (const t of ['pointerup', 'pointercancel']) on(strip, t, () => { hold = false; });

  // ---- full screen; FullView.astro brings the page back to its place and lets Escape leave
  const big = () => document.fullscreenElement === fig || fig.classList.contains('is-full'), say = () => { const b = big(); full.setAttribute('aria-pressed', String(b)); full.setAttribute('aria-label', b ? words.unfull : words.full); fig.classList.toggle('is-big', b); };
  const fill = () => { fig.classList.toggle('is-full'); say(); };
  on(full, 'click', () => { if (document.fullscreenElement) document.exitFullscreen(); else if (fig.requestFullscreen && !fig.classList.contains('is-full')) fig.requestFullscreen().catch(fill); else fill(); }); on(document, 'fullscreenchange', say);

  async function load() {
    try {
      if (!size()) return; ground = await picture(`${base}ground.webp`); await call(view); if (dead) return;
      live = true; draw(); fig.classList.add('is-live'); box.tabIndex = 0;
      fig.sheet = { get view() { return [...view]; }, at(v) { fly = glide = null; put(v); return call(view).then(draw); }, get tiles() { return tiles.size; }, get still() { return !fly && !glide; } }; // used by the screenshot tests
    } catch (e) { console.warn('sheet:', e); fig.classList.add('is-off'); }
  }
  const ro = new ResizeObserver(() => { if (live && size()) { draw(); kick(); } }); ro.observe(box);
  const io = new IntersectionObserver((all) => { if (all.some((e) => e.isIntersecting)) { io.disconnect(); load(); } }, { rootMargin: '500px 0px' }); io.observe(fig);
  return () => { dead = true; ac.abort(); ro.disconnect(); io.disconnect(); cancelAnimationFrame(raf); tiles.clear(); ground = null; };
}
