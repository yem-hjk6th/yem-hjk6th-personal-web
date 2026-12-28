// The two towns of bars, their numbers and the controls. Runs through three ways of spoiling the shapes until the visitor takes over.
import { onContext } from '../context.js';
import { clamp, loadPack } from '../printcell/pack.js';
import { stand } from '../firstpicture.js';
import { hush } from '../hush.js';

// way, level, class, seconds. The first entry is the first picture, the round is the other four: complete shapes and one state for each way. The slider holds the levels between
const TOUR = [[0, 5, 'guitar', 0.1], [0, 0, 'guitar', 3], [0, 5, 'guitar', 4.2], [1, 5, 'car', 4.2], [2, 3, 'monitor', 4.2]];

export function mountShapeCity(fig) {
  const $ = (s) => fig.querySelector(s), all = (s) => [...fig.querySelectorAll(s)], W = JSON.parse(fig.dataset.words), rm = matchMedia('(prefers-reduced-motion: reduce)'), ac = new AbortController(), { signal } = ac, on = (el, ev, f, o) => el.addEventListener(ev, f, { signal, ...o });
  const box = $('.stage'), canvas = $('.stage > canvas'), play = $('[data-act="play"]'), ways = all('[data-way]'), slide = $('input'), level_ = $('[data-out="level"]'), list = $('select'), heads = all('.head'), tags = all('.tag'), read = $('.read');
  const first = stand(350);
  const quiet = hush(!rm.matches); let S = null, D = null, raf = 0, last = 0, vis = false, dead = false, frozen = false, slow = 0, tour = !rm.matches, step = 0, clock = 0, way = 0, level = 5, cls = -1, over = -1, alone = false, tagged = -1, under = [false, false]; const shown = [0, 0];
  const state = () => (level ? way * 5 + level : 0), id = (n) => D.classes.indexOf(n), pct = (v) => `${v.toFixed(1)}%`;

  function unpack({ head, buf, at }) {
    const N = head.shapes, G = head.states, q = new Uint8Array(buf, at, N * G), right = [0, 1].map((a) => Array.from({ length: G }, (_, s) => { const r = new Uint8Array(N), o = (a * G + s) * N; for (let i = 0; i < N; i++) r[i] = (q[(o + i) >> 1] >> ((o + i) & 1 ? 4 : 0)) & 15; return r; }));
    const K = head.count.length, w = new Uint8Array(buf, at + N * G, 2 * G * K), often = new Uint8Array(buf, at + N * G + 2 * G * K, 2 * G * K), start = []; let s0 = 0; for (const n of head.count) { start.push(s0); s0 += n; }
    const share = (a, s, c) => { const r = right[a][s], from = c < 0 ? 0 : start[c], n = c < 0 ? N : head.count[c]; let t = 0; for (let i = from; i < from + n; i++) t += r[i]; return (100 * t) / (head.runs * n); };
    return { ...head, right, share, order: head.count.map((_, c) => c).sort((a, b) => head.cut[b] - head.cut[a] || a - b), wrong: (a, s, c) => [head.classes[w[(a * G + s) * K + c]], often[(a * G + s) * K + c]] };
  }

  function write() {
    ways.forEach((b, i) => b.setAttribute('aria-pressed', String(i === way))); slide.value = level; slide.style.setProperty('--at', `${level * 20}%`); const t = W.levels[way][level]; level_.textContent = t; slide.setAttribute('aria-valuetext', t); play.textContent = tour ? W.pause : W.play; list.value = String(cls);
    const c = over >= 0 ? over : cls; tags.forEach((e, a) => { e.hidden = c < 0; if (c < 0) return; const s = state(), v = D.share(a, s, c), [name, often] = D.wrong(a, s, c), [n, p, o] = e.children; n.textContent = D.classes[c]; p.textContent = `${Math.round(v)}%`; o.textContent = often >= 10 ? W.often.replace('%s', `${often}%`).replace('%n', name) : ''; o.hidden = often < 10; });
    if (!tour && over < 0) read.textContent = `${t}. ${heads.map((h, a) => `${h.firstElementChild.textContent}: ${pct(D.share(a, state(), -1))}${c < 0 ? '' : `, ${D.classes[c]} ${Math.round(D.share(a, state(), c))}%`}`).join('. ')}.`;
  }
  function apply(o = {}, instant = false) { way = o.way ?? way; level = o.level ?? level; if (o.cls !== undefined) cls = o.cls; S.set([D.right[0][state()], D.right[1][state()]], instant); S.pick(over >= 0 ? over : cls, over >= 0 || alone); if (instant) shown.forEach((_, a) => { shown[a] = D.share(a, state(), -1); }); write(); kick(); }
  const take = (o) => { if (!S) return; tour = false; apply(o, rm.matches); };
  const put = (e, x, y) => { e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; };
  function labels() {
    const c = over >= 0 ? over : cls, [w, H] = S.stage.size, tall = w < H; heads.forEach((e, a) => { const [x, y] = S.head(a); if (tall) put(e, 0, a ? y - 46 : 0); else put(e, x - w / 4, 0); });
    if (c !== tagged) { tagged = c; under = [false, false]; } // a name that had to go below its block stays there until another class is on show, so it does not jump while the view sways
    if (c >= 0) tags.forEach((e, a) => { const hw = e.offsetWidth / 2, hh = e.offsetHeight, top = tall ? (a ? S.head(1)[1] - 8 : 40) : 66; let [x, y] = S.tag(a, c); y -= hh; if (under[a] ||= y < top) { [x, y] = S.tag(a, c, true); y += 3; } put(e, clamp(x, hw + 2, w - hw - 2) - hw, Math.min(y, H - hh)); });
  }
  function draw(dt) {
    if (tour) { clock += dt; if (clock > TOUR[step][3]) { step = step % (TOUR.length - 1) + 1; clock = 0; const [w, l, c] = TOUR[step]; alone = false; apply({ way: w, level: l, cls: id(c) }); } }
    S.frame(dt, { drift: quiet.swing(dt, tour) }); heads.forEach((e, a) => { const v = D.share(a, state(), -1); shown[a] = Math.abs(v - shown[a]) < 0.05 ? v : shown[a] + (v - shown[a]) * (1 - Math.exp(-dt * 6)); const t = pct(shown[a]), o = e.lastElementChild; if (o.textContent !== t) o.textContent = t; }); labels();
  }
  function frame(t) { raf = 0; if (!vis || dead || !S) { last = 0; return; } const dt = first(last ? Math.min(0.05, (t - last) / 1000) : 0.016); if (last && t - last > 30) slow += 1; else slow = Math.max(0, slow - 0.5); last = t; draw(dt); if (slow > 40) { slow = 0; S.stage.calmer(); } if (quiet.more(dt, tour || S.moving)) next(); else last = 0; }
  const next = () => { if (!raf && vis && !dead && !frozen) raf = requestAnimationFrame(frame); }, kick = () => { quiet.wake(); next(); };
  function size() { const b = box.getBoundingClientRect(); if (!S || !b.width) return; S.stage.resize(b.width, b.height); const tall = b.width < b.height; S.room(b.width, b.height, tall ? 44 : 70, tall ? 8 : 10); }
  async function load() {
    try {
      const [{ createTowns }, p] = await Promise.all([import('./scene.js'), loadPack(fig.dataset.src, signal)]); if (dead) return; const start = !D; D = unpack(p); const phone = matchMedia('(max-width: 40rem)').matches;
      if (list.options.length < 3) [...D.classes].sort().forEach((n) => list.add(new Option(n, String(id(n))))); if (start) cls = id('guitar');
      S = await createTowns(canvas, { dpr: phone ? 1.75 : 2, shadow: phone ? 1024 : 2048 }, D); if (dead) return S.dispose(); fig.classList.add('is-live'); size(); await S.warm(); if (dead) return S.dispose(); apply({}, true); draw(0.001); fig.classList.add('is-ready'); kick();
      fig.city = { scene: S, data: D, get state() { return { way, level, cls: D.classes[cls] ?? null, tour, step }; }, at(o = {}) { frozen = true; cancelAnimationFrame(raf); raf = 0; tour = false; over = -1; alone = !!o.alone; S.rest(); apply({ way: o.way, level: o.level, cls: o.cls === undefined ? undefined : id(o.cls) }, true); draw(0.001); }, first() { this.at({ way: 0, level: 5, cls: 'guitar' }); tour = !rm.matches; step = clock = 0; write(); draw(0); }, advance(s) { frozen = true; cancelAnimationFrame(raf); raf = 0; for (let t = 0; t < s; t += 1 / 30) draw(1 / 30); } };
    } catch (e) { if (!dead) { console.warn('shape towns:', e); fig.classList.remove('is-live'); fig.classList.add('is-still'); } }
  }

  onContext(canvas, fig, signal, () => { cancelAnimationFrame(raf); raf = 0; over = -1; const old = S; S = null; old?.dispose(); }, load, '.head, .tag, .read');
  on(play, 'click', () => { if (!S) return; tour = !tour; alone = false; if (tour) { step = TOUR.length - 1; clock = 9; } write(); S.pick(cls, false); kick(); });
  ways.forEach((b, i) => on(b, 'click', () => take({ way: i, level: level || (i === 2 ? 3 : 5) }))); on(slide, 'input', () => take({ level: +slide.value })); on(list, 'change', () => { alone = +list.value >= 0; take({ cls: +list.value }); });
  let held = null, far = 0; const spot = (e) => { const r = canvas.getBoundingClientRect(); return S.hit(e.clientX - r.left, e.clientY - r.top); }, hover = (c) => { if (c === over) return; over = c; S.pick(c >= 0 ? c : cls, c >= 0 || alone); write(); canvas.style.cursor = c >= 0 ? 'pointer' : ''; kick(); };
  on(canvas, 'pointerdown', (e) => { if (!S || e.button) return; canvas.setPointerCapture(e.pointerId); held = [e.clientX, e.clientY]; far = 0; S.stage.user.held = true; });
  on(canvas, 'pointermove', (e) => { if (!S) return; if (!held) { if (e.pointerType === 'mouse') hover(spot(e)); return; } const dx = e.clientX - held[0], dy = e.clientY - held[1], u = S.stage.user; far += Math.abs(dx) + Math.abs(dy); held = [e.clientX, e.clientY]; if (far < 6) return; u.az = clamp(u.az - dx * 0.003, -0.5, 0.5); u.el = clamp(u.el + dy * 0.003, 0.3 - S.el, 1.3 - S.el); kick(); });
  on(canvas, 'pointerup', (e) => { if (S) S.stage.user.held = false; if (held && far < 6 && S) { const c = spot(e); over = -1; alone = c >= 0 && !(alone && c === cls); take({ cls: c >= 0 && !alone ? -1 : c }); } held = null; }); on(canvas, 'pointercancel', () => { held = null; if (S) S.stage.user.held = false; }); on(canvas, 'pointerleave', () => { if (S && !held) hover(-1); });
  const near = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { near.disconnect(); load(); } }, { rootMargin: '500px 0px' }); near.observe(fig);
  const eye = new IntersectionObserver((l) => { vis = l[l.length - 1].isIntersecting; last = 0; kick(); }, { rootMargin: '40px 0px' }); eye.observe(box);
  const ro = new ResizeObserver(() => { size(); if (S && !raf) { S.frame(0.001, { drift: 0 }); labels(); } kick(); }); ro.observe(box);
  return () => { dead = true; ac.abort(); near.disconnect(); eye.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); S?.dispose(); };
}
