// Slider, script of the untouched demonstration, readouts and the small width chart of the feed simulation.
import { stand } from '../firstpicture.js';
import { createLane, P } from './sim.js';

const GOLD = '#F2C14E', INK = '#F2F2F2', BLUE = '#A3C8FF', SPAN = 16, PACE = 1.5, LOW = 0.6; // seconds on the chart; seconds of the simulation in one second; share of the flow after the drop
// the untouched demonstration, [second of the simulation, flow]: both beads run at the target; about 2 s after the first picture the flow drops at once and stays low, both beads get thin, the robot with feedback slows down and its bead comes back.
// The flow returns when the short thin piece has left the picture: one bead is thin and one is right over their whole length. Then the other way round. At the end both beads are as at the start, so it repeats without a cut. Only the flow is scripted; widths and speeds come from the simulation.
const DEMO = [[0, 1], [2.7, LOW], [13.7, 1]], LAP = 20, STILL = 4.5; // STILL: so long after the drop the figure stands under reduced motion
const demoAt = (s) => DEMO.reduce((q, [a, x]) => (s >= a ? x : q), 1);

export function mountFeedLoop(fig) {
  const $ = (s) => fig.querySelector(s), rm = matchMedia('(prefers-reduced-motion: reduce)'), ac = new AbortController(), { signal } = ac, words = JSON.parse(fig.dataset.words);
  const canvas = $('.scene canvas'), slider = $('input'), share = $('[data-out="feed"]'), play = $('[data-act="play"]'), chart = $('.trace canvas'), g = chart.getContext('2d');
  const out = [['w0', 'v0'], ['w1', 'v1']].map((k) => k.map((n) => $(`[data-out="${n}"]`)));
  const sims = [createLane(false), createLane(true)], log = [], first = stand(450);
  let scene = null, ready = false, playing = !rm.matches, demo = true, begun = rm.matches, feed = 1, want = 1, t = 0, seed = 0, raf = 0, last = 0, vis = false, dead = false, W = 0, H = 0, D = 1, tick = 0, top = 6.4, low = 3.4, lap = 0;
  const step = (dt) => { // small slow variation of the feed on top of the slider, the same for both beads
    seed += dt; feed += (want - feed) * (1 - Math.exp(-dt * 3)); const q = feed * (1 + 0.018 * Math.sin(seed * 1.7) + 0.014 * Math.sin(seed * 2.9 + 1)); sims.forEach((L) => L.step(dt, q)); t += dt;
    if (!log.length || t - log[log.length - 1][0] > 0.08) { log.push([t, sims[0].now, sims[1].now, sims[1].v]); while (log[0][0] < t - SPAN - 1) log.shift(); }
  };
  const run = (dt) => { for (let left = dt; left > 1e-6; left -= 1 / 120) step(Math.min(left, 1 / 120)); };
  const show = (dt) => { if (!begun) lap = t; if (demo) want = demoAt((t - lap) % LAP); run(dt * PACE); }; // both beads run at the target until half of the scene is in the window, then the script begins
  run(rm.matches ? 25.6 : 24); lap = t; if (rm.matches) for (let s = 0; s < (DEMO[1][0] + STILL) / PACE; s += 1 / 60) show(1 / 60); // both boards start full; without motion the still shows the moment after the correction

  async function load() {
    try {
      const [{ createFeedScene }, { loadPack }] = await Promise.all([import('./scene.js'), import('../printcell/pack.js')]), pack = await loadPack(fig.dataset.model, signal); if (dead) return; const phone = matchMedia('(max-width: 40rem)').matches;
      scene = await createFeedScene(canvas, { dpr: phone ? 1.75 : 2, shadow: 1024 }, pack); if (dead) return scene.dispose(); await scene.stage.prepare(); if (dead) return scene.dispose(); ready = true; fig.classList.add('is-live'); size(); label(); write(); draw(0); kick();
      fig.feedLoop = { scene, sims, get state() { return { t: t - lap, demo, playing, flow: want }; }, stop() { playing = demo = false; label(); }, set feed(x) { set(x); }, run(s) { run(s); draw(0); }, /** the demonstration, s seconds on, held: pictures at an exact time */ advance(s) { playing = false; begun = true; for (let x = 0; x < s; x += 1 / 60) show(1 / 60); draw(0); } };
    } catch (e) { if (!dead) { console.warn('feed simulation:', e); fig.classList.add('is-off'); } }
  }
  const label = () => { play.textContent = playing ? words.pause : words.play; };
  function write() { share.textContent = `${Math.round(want * 100)}%`; slider.value = Math.round(want * 100); slider.setAttribute('aria-valuetext', `${share.textContent}. ${words.left}: ${sims[0].now.toFixed(1)} mm. ${words.right}: ${sims[1].now.toFixed(1)} mm`); sims.forEach((L, i) => { out[i][0].textContent = `${L.now.toFixed(1)} mm`; out[i][1].textContent = `${L.v.toFixed(1)} mm/s`; out[i][1].parentElement.style.setProperty('--p', Math.min(1, L.v / P.vRef / 1.5).toFixed(3)); }); }
  function set(x) { demo = false; want = x; write(); if (!playing) { if (rm.matches) { run(6); draw(0); } else { playing = true; label(); } } kick(); } // moving the slider starts the motion
  function trace() {
    if (!W) return; g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); const ease = playing ? 0.12 : 1; top += (Math.max(6.4, ...log.map((r) => Math.max(r[1], r[2]) + 0.15)) - top) * ease; low += (Math.min(3.4, ...log.map((r) => Math.min(r[1], r[2]) - 0.15)) - low) * ease;
    const lo = low, hi = top, L = 38, y = (w) => 6 + (H - 12) * (1 - (Math.min(hi, Math.max(lo, w)) - lo) / (hi - lo)), x = (s) => W - ((t - s) / SPAN) * (W - L);
    g.font = `500 13px ${getComputedStyle(fig).fontFamily}`; g.textBaseline = 'middle'; g.fillStyle = '#C8C8C8'; g.strokeStyle = '#2B2C31'; g.lineWidth = 1; for (const q of [4, 5, 6]) { g.beginPath(); g.moveTo(L, y(q)); g.lineTo(W, y(q)); g.stroke(); g.fillText(q === 6 ? '6 mm' : String(q), 0, y(q)); }
    g.strokeStyle = GOLD; g.globalAlpha = 0.8; g.setLineDash([2, 5]); g.lineWidth = 1.4; g.beginPath(); g.moveTo(L, y(P.W)); g.lineTo(W, y(P.W)); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
    [[1, INK, 1.6], [2, BLUE, 2.2]].forEach(([k, c, w]) => { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = 'round'; g.beginPath(); let pen = false; log.forEach((r) => { if (r[0] < t - SPAN) return; g[pen ? 'lineTo' : 'moveTo'](x(r[0]), y(r[k])); pen = true; }); g.stroke(); });
  }
  const draw = (dt) => { scene.frame(dt, sims, playing ? dt * 1.6 * feed : 0); trace(); if (++tick % 8 === 0 || !dt) write(); };
  function frame(now) {
    raf = 0; if (!vis || dead || !ready) { last = 0; return; } const dt = first(last ? Math.min(0.05, (now - last) / 1000) : 0.016); last = now;
    if (playing) show(dt); draw(dt); if (playing) kick();
  }
  const kick = () => { if (!raf && vis && !dead && ready) raf = requestAnimationFrame(frame); };
  function size() { if (!scene) return; const b = $('.scene').getBoundingClientRect(), c = chart.getBoundingClientRect(); scene.stage.resize(b.width, b.height); D = Math.min(devicePixelRatio || 1, 2); W = c.width; H = c.height; chart.width = Math.round(W * D); chart.height = Math.round(H * D); }
  slider.addEventListener('input', () => set(Number(slider.value) / 100), { signal });
  slider.addEventListener('pointerdown', () => { demo = false; }, { signal }); slider.addEventListener('keydown', (e) => { if (/^(Arrow|Home|End|Page)/.test(e.key)) demo = false; }, { signal }); // a touch of the visitor stops the demonstration
  play.addEventListener('click', () => { playing = !playing; label(); kick(); }, { signal });
  const near = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { near.disconnect(); load(); } }, { rootMargin: '500px 0px' }); near.observe(fig);
  const seen = new IntersectionObserver((l) => { const e = l[l.length - 1]; vis = e.isIntersecting; begun ||= e.intersectionRatio >= 0.5; last = 0; kick(); }, { rootMargin: '40px 0px', threshold: [0, 0.5] }); seen.observe(canvas);
  const ro = new ResizeObserver(() => { size(); kick(); }); ro.observe($('.scene'));
  return () => { dead = true; ac.abort(); near.disconnect(); seen.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); scene?.dispose(); };
}
