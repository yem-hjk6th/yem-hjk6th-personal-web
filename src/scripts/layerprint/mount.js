// Page side of the curved-layer figure: loading, the story and its clock, buttons, slider and the words in the picture. The 3D part is loaded only when the figure comes near.
import { clamp, loadPack } from '../printcell/pack.js';

// The story: both finished parts, then both prints at the same time, with a near look when they come to the shoulder, then the finished shoulder of both from near, cut open so that the step from bead to bead is seen and measured, and back. It never runs backward: the picture goes dark for a moment and begins again.
// Each picture of it lasts three to five seconds.
const STAND = 0.5, DARK = 0.25, LIGHT = 0.35, LEAVE = 1, PUSH = 1.1, SEE = 0.5, OPEN = 1.2, NEAR = 4.4, BACK = 1.1; // from near: SEE s of the finished shoulder, then the cut opens (after 0.7 s the wall in front of it has left the picture) and the measures stand for about 3 s
const ramp = (x, a, b) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); }, mix = (a, b, u) => a + (b - a) * u;
// At REAL laps per second the nozzle moves as fast as in a real print, 70 to 130 mm/s. Where the picture shows the whole print and runs faster, it says so: time-lapse.
const REAL = 0.34;
const STEP = [29.25, 30.45]; // laps: the high side of the flat print has nothing under it; the camera is near from the one to the other, for a little more than one round of the nozzle
/** rounds of the nozzles per second: real pace where the high side hangs and where the arm is seen, a time-lapse where both only grow; `from`: the round the picture begins with.
 *  `leaps`: to come to the rim in time, the time-lapse leaves out whole layers, never a part of a round: at each of these rounds the flat and the curved print go on one layer higher. The nozzles are upright there, on the straight side of the wall, so a layer more is only a step of 3 mm up. */
const PRINTS = {
  both: { from: 24.6, speed: (x) => mix(mix(1.4, REAL, ramp(x, 28.2, 29.2)), 1.5, ramp(x, STEP[1], 31.45)), leaps: [[30.75, 31.75, 32.75, 33.75, 34.6], [30.7, 30.8, 31.65, 31.75, 31.85, 32.7, 32.8, 33.3, 33.75, 34.2, 34.6]] },
  close: { from: 28.85, speed: (x) => mix(0.6, 1, ramp(x, 31, 32.5)) },
  robot: { from: 27.7, speed: (x) => mix(REAL, 0.9, ramp(x, 28.5, 29.3)), leaps: [[28.75, 29.7, 29.8, 30.7, 30.8, 31.75, 32.6], [28.7, 28.8, 29.65, 29.75, 29.85, 30.65, 30.75, 30.85, 31.2, 31.6, 32, 32.4, 32.75]] },
};
function clockOf({ from, speed, leaps }, F1, C1, lapC) { // seconds since the round `from` <-> round, with a soft stop at the rim; before `from` the time is negative (the slider goes down to lap 1)
  const end = F1 - (leaps?.[0].length ?? 0), late = leaps && C1 - end - leaps[1].length, over = (k, x) => leaps[k].filter((a) => a <= x).length; // the last lap of the curved print ends at another angle: there its nozzle comes a little behind the other one
  const N = 1600, d = (end - 1) / N, T = new Float32Array(N + 1); for (let i = 0; i < N; i++) { const f = 1 + (i + 0.5) * d; T[i + 1] = T[i] + d / (speed(f) * Math.max(0.12, Math.sqrt(clamp((end - f) / 0.7)))); }
  const time = (f) => { const x = clamp((f - 1) / d, 0, N), i = Math.min(N - 1, Math.floor(x)); return T[i] + (T[i + 1] - T[i]) * (x - i); }, t0 = time(from);
  return { from, speed, laps: (x) => (leaps ? [x + over(0, x), x + over(1, x) + late * ramp(x, leaps[1][0], end)] : [x, lapC(x)]), length: T[N] - t0, when: (f) => time(f) - t0, at(t) { t = clamp(t + t0, 0, T[N]); let a = 0, b = N; while (a < b) { const m = (a + b + 1) >> 1; if (T[m] <= t) a = m; else b = m - 1; } return a >= N ? end : 1 + (a + (t - T[a]) / (T[a + 1] - T[a])) * d; } };
}

export function mountLayerPrint(fig) {
  const $ = (s) => fig.querySelector(s), all = (s) => [...fig.querySelectorAll(s)], words = JSON.parse(fig.dataset.words), rm = matchMedia('(prefers-reduced-motion: reduce)');
  const ac = new AbortController(), { signal } = ac, on = (el, ev, f, o) => el.addEventListener(ev, f, { signal, ...o });
  const box = $('.stage'), canvas = $('.stage canvas'), play = $('[data-act="play"]'), slider = $('input[type="range"]'), full = $('[data-act="full"]'), views = all('[data-view]'), names = all('[data-name]'), notes = all('[data-note]'), counts = all('.count'), numbers = all('[data-count]'), lapses = all('[data-lapse]'), feed = $('.feed'), mark = $('.mark'), sizes = $('.sizes'), steps = all('.sizes g'), plumb = $('.plumb'), tilt = $('.tilt'), angle = $('[data-tilt]'), veil = $('.veil');
  // kind: tour (until the visitor chooses), both, close or robot; part: pair (both finished), print, near (camera on the shoulder and back), done (finished, seen where they were printed);
  // round: of the nozzles; f and c: laps of the flat and of the curved print; whole: every lap is printed (the visitor has chosen the moment), none is left out
  // cut: how far both finished parts are cut open (0 .. 1); once open they stay so until the picture is dark; turn: 1, the camera from near looks straight at the cut.
  // site: how the two parts stand (pair: near each other; print: with room for the heads; robot). It changes only in the dark, or while the camera is so near that nobody can see it.
  let C = null, clocks = null, kind = rm.matches ? 'both' : 'tour', part = 'pair', site = 'pair', t = 0, since = 9, playing = !rm.matches, close = 0, goal = 0, shot = 'close', out = 1, cut = 0, turn = 0, rest = 0, free = [], round = 0, f = 0, c = 0, want = null, whole = false, dip = null, raf = 0, last = 0, vis = false, dead = false, slow = 0;

  async function load() {
    try {
      const [{ createScene }, model, data] = await Promise.all([import('./scene.js'), loadPack(fig.dataset.model, signal), loadPack(fig.dataset.path, signal)]);
      if (dead) return;
      const phone = matchMedia('(max-width: 40rem)').matches; C = await createScene({ canvas, model, data, quality: phone ? { dpr: 1.75, shadow: 1024, every: 2 } : { dpr: 2, shadow: 2048, every: 1 } }); if (dead) return C.dispose();
      clocks = Object.fromEntries(Object.entries(PRINTS).map(([k, p]) => [k, [p, { ...p, leaps: null }].map((q) => clockOf(q, C.F1, C.C1, C.lapC))])); f = C.F1; c = C.C1; slider.max = C.F1.toFixed(2); size(); await C.warm(); if (dead) { C.dispose(); return; }
      draw(); label(); fig.classList.add('is-live');
      fig.layerPrint = { C, hold: false, advance, draw, play: start, pause() { playing = false; label(); }, view: choose, seek, at, get length() { return lengths('tour').reduce((a, [, n]) => a + n, 0); }, get state() { return { kind, part, site, t, f, close, out, cut, playing, veil: dark() }; } }; // used by the picture and page tests
      kick();
    } catch (e) { if (e.name !== 'AbortError') { console.warn('layer print:', e); fig.classList.add('is-off'); } }
  }

  // ---- the parts of each story and their length in seconds
  const LOOK = LEAVE * 0.3, SAW = LOOK + PUSH + SEE; // the camera sets off while the heads are still leaving; the cut begins
  const clock = (k = kind) => clocks[k === 'tour' ? 'both' : k][+whole], lengths = (k) => [...(k === 'tour' || k === 'both' ? [['pair', STAND + DARK]] : []), ['print', clock(k).length], { tour: ['near', LOOK + PUSH + NEAR + BACK], both: ['done', LEAVE + 0.8 + DARK], close: ['done', LOOK + PUSH + NEAR + DARK], robot: ['done', 1.2 + DARK] }[k]];
  const total = () => lengths(kind).find(([n]) => n === part)?.[1] ?? 1e9;
  function next(rest) { const L = lengths(kind), was = part; whole = false; part = L[(L.findIndex(([n]) => n === part) + 1) % L.length][0]; t = rest; since = was === 'near' || part === 'near' || part === 'done' ? 9 : rest; if (kind !== 'robot' && part !== 'near' && part !== 'done') site = part; }
  function pose() { // what the clock says
    if (part === 'print') { round = want ?? clock().at(t); [f, c] = clock().laps(round); out = cut = turn = 0; } else { f = C.F1; c = C.C1; out = part === 'pair' ? 1 : kind === 'robot' ? 0 : clamp(t / LEAVE); }
    if (close <= 0) shot = part === 'print' && kind !== 'close' ? 'step' : 'close';
    if (part === 'near') { turn = 1; cut = clamp((t - SAW) / OPEN); } else if (part === 'done' && kind === 'close') turn = clamp((t - LOOK) / PUSH);
    if (kind !== 'tour') return; const [a, b] = part === 'near' ? [LOOK, LOOK + PUSH + NEAR] : part === 'print' ? [clock().when(STEP[0]) - PUSH, clock().when(STEP[1])] : [1e9, 1e9]; // the camera sets off, and goes back
    close = t < b ? clamp((t - a) / PUSH) : 1 - clamp((t - b) / BACK); goal = Number(t > a && t < b); if (part === 'near') site = t > a + PUSH + 0.5 ? 'pair' : 'print';
  }
  function dark() { // 0 .. 1: the picture goes dark before it begins again
    const a = part === 'pair' || part === 'done' ? clamp((t - (total() - DARK)) / DARK) : 0, b = 1 - clamp(since / LIGHT);
    return Math.max(a, b, dip ? (dip.fn ? clamp(dip.t / 0.22) : 1 - clamp(dip.t / 0.4)) : 0);
  }
  const opens = () => kind === 'close' && part === 'done' && t >= SAW && close >= 1 && cut < 1 && !dip; // the button Close: the cut opens a moment (rest) after the camera is there, also while the clock stands
  function advance(dt) {
    if (dip) { dip.t += dt; if (dip.fn && dip.t >= 0.22) { dip.fn(); since = 9; dip = { t: 0 }; } else if (!dip.fn && dip.t >= 0.4) dip = null; }
    if (playing && !dip?.fn) { t += dt; since += dt; while (t >= total()) next(t - total()); }
    if (kind !== 'tour' && close !== goal) close = goal > close ? Math.min(goal, close + dt / PUSH) : Math.max(goal, close - dt / BACK);
    if (opens()) { rest -= dt; if (rest <= 0) cut = rm.matches ? 1 : Math.min(1, cut + dt / OPEN); }
    pose();
  }

  // ---- the picture and the words in it
  const put = (el, k, v) => { if (el.style[k] !== v) el.style[k] = v; }, fade = (el, v) => { const s = v < 0.004 ? '0' : v.toFixed(2); put(el, 'opacity', s); put(el, 'visibility', s === '0' ? 'hidden' : 'visible'); };
  const count = (k, u) => `${words.layer} ${Math.max(1, Math.ceil(u - 0.001))} ${words.of} ${C.layers[k]}`;
  function draw() {
    const u = [f, c], tall = C.upright, printing = part === 'print', robot = site === 'robot', fast = printing && playing ? clamp((clock().speed(round) / REAL - 1.2) / 0.6) : 0; const from = close > 0.5 ? shot : 'far'; if (fig.dataset.site !== site) fig.dataset.site = site; if (fig.dataset.from !== from) fig.dataset.from = from; C.show({ f, c, place: site, close, shot, out, cut, turn }); C.render();
    const far = robot ? 0 : 1 - ramp(close, 0, 0.16), near = robot ? 0 : ramp(close, 0.7, 1), run = printing ? 1 : part === 'pair' ? 0 : 1 - ramp(t, 0, 0.5), [w, h] = C.S.size;
    names.forEach((el, k) => { fade(el, robot ? k : far); if (!tall && !robot) put(el, 'left', `${((C.spot(C.zero, k)[0] / w) * 100).toFixed(2)}%`); else if (el.style.left) el.style.left = ''; fade(counts[k], robot ? k : run); fade(lapses[k], robot ? k * fast : fast); const n = count(k, u[k]); if (numbers[k].textContent !== n) numbers[k].textContent = n; }); // the arm prints the curved part
    notes.forEach((el, k) => { fade(el, near); const n = shot === 'step' ? count(k, u[k]) : words[`${el.dataset.note}_note`], s = el.querySelector('span'); if (near > 0 && s.textContent !== n) s.textContent = n; }); fade(feed, run);
    const m = printing && !robot && kind !== 'close' ? clamp((f - 29.42) / 0.09) * clamp((STEP[1] - 0.02 - f) / 0.07) : 0; fade(mark, m); if (m > 0) { const [x, y] = C.spot(C.loop, 0); put(mark, 'transform', `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`); }
    const s = near * clamp((cut - 0.5) / 0.2); fade(sizes, s); if (s > 0) C.steps.forEach(({ a, b, low, mm }, k) => { const [[x0, y0], [x1, y1], [, deep]] = [a, b, low].map((v) => C.spot(v, k).map((q) => Math.round(q * 4) / 4)), y = Math.min(deep, free[k]), [under, line, p, q, text] = steps[k].children, d = `M${x0} ${y0}V${y}H${x1}V${y1}`, n = `${mm.toFixed(1)}\u00a0mm`; if (line.getAttribute('d') !== d) { [under, line].forEach((e) => e.setAttribute('d', d)); [[p, x0, y0], [q, x1, y1]].forEach(([e, cx, cy]) => { e.setAttribute('cx', cx); e.setAttribute('cy', cy); }); text.setAttribute('x', x1); text.setAttribute('y', y); } if (text.textContent !== n) text.textContent = n; }); // the step to the side, from the middle of one bead to the middle of the next
    const { deg, foot, top, side } = C.lean, [x, y] = C.spot(foot, 1), see = printing ? (1 - fast) * (robot || shot === 'step' ? 1 : far) * clamp((x - C.panes[C.panes.length - 1].rect[0]) / (0.05 * w)) : 0; /* from near the nozzle leaves the picture for a part of each round */ fade(plumb, see); fade(tilt, see); if (see > 0) { const [, y1] = C.spot(top, 1), n = `${Math.round(deg)}°`; put(plumb, 'height', `${(y - y1).toFixed(1)}px`); put(plumb, 'transform', `translate(${(x - 1.25).toFixed(1)}px, ${y1.toFixed(1)}px)`); if (angle.textContent !== n) angle.textContent = n; if (robot) put(tilt, 'transform', ''); else { const [a, b] = C.spot(side, 1); put(tilt, 'transform', `translate(${Math.min(a, w - 8 - tilt.offsetWidth).toFixed(1)}px, ${b.toFixed(1)}px)`); } } // in the time-lapse the angle would only flicker
    put(veil, 'opacity', dark().toFixed(3));
    if (document.activeElement !== slider || playing) slider.value = f; slider.setAttribute('aria-valuetext', count(+robot, u[+robot])); fig.style.setProperty('--at', `${((f - slider.min) / (slider.max - slider.min)) * 100}%`); const v = robot ? 'robot' : goal > 0.5 ? 'close' : 'both'; views.forEach((b) => { const s = String(b.dataset.view === v); if (b.getAttribute('aria-pressed') !== s) b.setAttribute('aria-pressed', s); });
  }
  const label = () => { play.textContent = playing ? words.pause : words.play; };

  // ---- what the visitor does
  const jump = (fn) => { if (dip?.fn) { const a = dip.fn; dip.fn = () => { a(); fn(); }; } else dip = { t: 0, fn }; kick(); };
  function choose(v) { // both parts, the shoulder of both, or the whole arm
    if (!C) return; const now = kind === 'robot' ? 'robot' : goal > 0.5 ? 'close' : 'both';
    if (v === 'both' && (now === 'robot' || cut > 0)) jump(() => { kind = 'both'; part = site = 'pair'; t = 0; want = null; close = goal = cut = 0; }); // a cut part is whole again only after the dark
    else if (v === 'both') { const print = part === 'print'; if (print && kind === 'close') { whole = true; t = clock('both').when(f); } kind = 'both'; goal = 0; if (!print) { if (close >= 1) site = 'pair'; t = site === 'pair' ? -BACK * close : out * LEAVE; part = site === 'pair' ? 'pair' : 'done'; } }
    else if (v === 'close') { const see = () => { kind = 'close'; part = 'done'; t = SAW; rest = cut > 0 ? 0 : SEE; want = null; goal = 1; playing = false; label(); }; if (part !== 'print' && out >= 1 && now !== 'robot') see(); else if (now !== 'close' || kind === 'tour') jump(() => { see(); site = 'pair'; close = 1; shot = 'close'; cut = 0; }); } // the finished shoulder, at once, and the cut; Play then prints it, seen from near
    else if (now !== 'robot') jump(() => { kind = site = 'robot'; part = 'print'; t = 0; want = null; whole = false; close = goal = 0; playing = true; label(); });
    kick();
  }
  function seek(to) { // the slider: any moment of the print, in the view that is on
    if (!C) return; playing = false; label(); const go = () => { if (kind === 'tour') kind = 'both'; if (kind !== 'robot') site = 'print'; part = 'print'; whole = true; want = to; t = clock().when(to); }; if (part === 'print' && kind !== 'tour') go(); else if (part === 'print') { go(); goal = 0; } else if (dip?.fn) dip.fn = go; else jump(go); kick();
  }
  function start() { want = null; playing = true; label(); if (part !== 'print' && kind !== 'tour') jump(() => { part = 'print'; t = 0; whole = false; if (kind !== 'robot') site = 'print'; }); kick(); }
  function at(s) { kind = 'tour'; want = dip = null; whole = false; since = 9; cut = turn = 0; const L = lengths('tour'); let i = 0; while (i < L.length - 1 && s >= L[i][1]) { s -= L[i][1]; i++; } part = L[i][0]; t = s; shot = part === 'print' ? 'step' : 'close'; if (part === 'print') since = s; if (part !== 'near') site = part; pose(); draw(); }

  function frame(now) {
    raf = 0; if (!vis || dead || !fig.layerPrint || fig.layerPrint.hold) { last = 0; return; } // the handle is the last thing made
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; if (last && now - last > 30) slow += 1; else slow = Math.max(0, slow - 0.5); last = now;
    advance(dt); draw(); if (slow > 40) { slow = 0; C.S.calmer(); }
    if (playing || dip || (kind !== 'tour' && close !== goal) || opens()) kick(); else last = 0;
  }
  const kick = () => { if (!raf && vis && !dead) raf = requestAnimationFrame(frame); };
  function size() { if (!C) return; const b = box.getBoundingClientRect(); C.resize(b.width, b.height); free = notes.map((e) => (C.upright ? 1e9 : e.offsetTop - 14)); /* the blue line stays above the words */ if (fig.layerPrint) draw(); }

  on(play, 'click', () => { if (!C) return; if (playing) { playing = false; label(); } else start(); });
  on(slider, 'input', () => seek(Number(slider.value)));
  on(slider, 'keydown', (e) => { // one key, one layer of the print in view
    const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 }[e.key]; if (!d || !C || e.altKey || e.ctrlKey || e.metaKey) return; e.preventDefault();
    const lap = site === 'robot' ? C.lapC : (x) => x, to = lap(f) + d; let a = 1, b = C.F1; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (lap(m) < to) a = m; else b = m; } if (to > lap(C.F1)) b = C.F1; slider.value = b; seek(b);
  });
  views.forEach((b) => on(b, 'click', () => choose(b.dataset.view)));
  const big = () => { const b = document.fullscreenElement === fig || fig.classList.contains('is-full'); full.setAttribute('aria-pressed', String(b)); full.setAttribute('aria-label', b ? words.unfull : words.full); }, fill = () => { fig.classList.toggle('is-full'); big(); }; // is-full: phones without the full-screen interface
  on(full, 'click', () => { if (document.fullscreenElement) document.exitFullscreen(); else if (fig.requestFullscreen && !fig.classList.contains('is-full')) fig.requestFullscreen().catch(fill); else fill(); });
  on(document, 'fullscreenchange', big); on(document, 'visibilitychange', () => { last = 0; if (!document.hidden) kick(); });

  const near = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { near.disconnect(); load(); } }, { rootMargin: '500px 0px' }); near.observe(fig);
  const seen = new IntersectionObserver((l) => { vis = l[l.length - 1].isIntersecting; if (vis) kick(); else last = 0; }, { rootMargin: '40px 0px' }); seen.observe(box);
  const ro = new ResizeObserver(() => size()); ro.observe(box);
  return () => { dead = true; ac.abort(); near.disconnect(); seen.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); C?.dispose(); };
}
