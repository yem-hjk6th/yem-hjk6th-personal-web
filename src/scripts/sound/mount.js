// The sound figures. String: a burst of noise in a ring of samples, averaged on every round. Combs: a phrase through four loops at once.
// Before a click there is no sound: the figure shows the loop in slow motion. A click plays the array that the picture is read from.
import { onContext } from '../context.js';
import { clamp, smooth } from '../printcell/pack.js';
import { stand } from '../firstpicture.js';
import { COMBS, FS, G, MIX, NOTES, comb, delay, finish, overtones, peaks, pitch, string } from './dsp.js';
import { hush } from '../hush.js';

const INK = '#F2F2F2', MUTED = '#C8C8C8', GOLD = '#F2C14E', BLUE = '#A3C8FF', VOLUME = 0.32, BIN = FS / 2000, V0 = 0.55, GROW = [1.05, 2], KNEE = 1.25; // a bar holds half a millisecond; slow motion: rounds per second at the start, how fast it speeds up, and faster after KNEE seconds
const LOSS = [0.02, 0.012, 0.008, 0.004, 0.002, 0.001]; let shared = null, quiet = null; const voices = new Set(); // one audio context for the page, one figure at a time

export function mountSound(fig) {
  const $ = (s) => fig.querySelector(s), all = (s) => [...fig.querySelectorAll(s)], combs = fig.dataset.sound === 'combs', W = JSON.parse(fig.dataset.words), rm = matchMedia('(prefers-reduced-motion: reduce)'), ac = new AbortController(), { signal } = ac, on = (el, ev, f, o) => el?.addEventListener(ev, f, { signal, ...o });
  const box = $('.stage'), canvas = $('.stage > canvas'), plot = $('.plots canvas'), acts = Object.fromEntries(all('[data-act]').map((b) => [b.dataset.act, b])), tune = $('[data-in="pitch"]'), loss = $('[data-in="loss"]'), out = Object.fromEntries(all('[data-out]').map((e) => [e.dataset.out, e]));
  const first = stand(350);
  let S = null, raf = 0, last = 0, vis = false, dead = false, frozen = false, slow = 0, again = 0, run = null, N = 100, g = G, dry = null, PW = 0, PH = 0, touched = false, still = null, zoom = 1;
  const say = (k, t) => { if (out[k] && out[k].textContent !== t) out[k].textContent = t; };

  // ---- what there is to hear ----
  const cache = new Map(), keep = (key, f) => { if (!cache.has(key)) { if (cache.size > 6) cache.clear(); cache.set(key, f()); } return cache.get(key); };
  const note = () => keep(`n${N}|${g}`, () => { const y = string(N, g, [0], Math.round(4.6 * FS)); return { rings: [{ N, y }], mix: finish(y), lead: () => 0, first: 0 }; });
  const phrase = () => keep(`p${N}|${g}`, () => { // the six notes; the pitch control moves them all
    const at = new Map(), L = Math.round(5.12 * FS); for (const [t, n] of NOTES) { const m = Math.max(24, Math.round((n * N) / 100)); at.set(m, [...(at.get(m) ?? []), Math.round(t * FS)]); }
    const rings = [...at].sort((a, b) => b[0] - a[0]).map(([m, starts], i) => ({ N: m, starts, y: string(m, g, starts, L, 21 + i) })), sum = new Float32Array(L); for (const r of rings) for (let i = 0; i < L; i++) sum[i] += r.y[i];
    return { rings, mix: finish(sum), lead(n) { let b = 0, t = -1; rings.forEach((r, i) => r.starts.forEach((s) => { if (s <= n && s > t) { t = s; b = i; } })); return b; } };
  });
  const loops = (wet) => keep(wet ? 'wet' : 'dry', () => {
    let on = 0; for (let i = dry.length - 1; i > 700; i--) if (Math.abs(dry[i]) > 0.2) { let q = 0; for (let j = i - 700; j < i - 120; j++) q = Math.max(q, Math.abs(dry[j])); if (q < 0.08) on = i; else if (on) break; } // the last note: the four loops are drawn so that it enters all of them at the front
    const sum = new Float32Array(dry.length), rings = COMBS.map(([ms, k]) => { const D = delay(ms), v = comb(dry, D, k); for (let i = 0; i < v.length; i++) sum[i] += MIX * v[i]; return { D, count: Math.round(D / BIN), y: peaks(v, BIN), origin: Math.floor(on / BIN) }; }).reverse();
    return { rings, mix: wet ? sum : dry, wet, view: peaks(sum, dry.length / 360), base: peaks(dry, dry.length / 360) };
  });
  const show = (song) => S.set(song.rings.map((r) => (combs ? { count: r.count, origin: r.origin, data: song.wet === false ? new Float32Array(0) : r.y } : { count: r.N, data: r.y })));

  // ---- time ----
  /** slow motion: every round takes a little less time than the one before, until the loop runs as fast as in the sound */
  const V1 = V0 * Math.exp(GROW[0] * KNEE), S1 = (V1 - V0) / GROW[0], whole = () => KNEE + Math.log(pitch(N) / V1) / GROW[1]; // rounds per second and rounds at the knee; seconds until the string runs as fast as in the sound
  const slowly = (t) => { if (combs) { const a = 1.98, k = 0.1, e = 1.9, c = 1.6, x = t - e, full = Math.log(1 / k) / c; return x < 0 ? { s: a + k * t, v: k } : x < full ? { s: a + k * e + (Math.exp(c * x) - 1) * (k / c), v: k * Math.exp(c * x) } : { s: a + k * e + (1 - k) / c + x - full, v: 1 }; } const f = pitch(N), e = whole(), [a, b] = GROW, x = t - KNEE; return x < 0 ? { s: (V0 * (Math.exp(a * t) - 1)) / a / f, v: (V0 * Math.exp(a * t)) / f } : t < e ? { s: (S1 + (V1 * (Math.exp(b * x) - 1)) / b) / f, v: (V1 * Math.exp(b * x)) / f } : { s: (S1 + (f - V1) / b) / f + (t - e), v: 1 }; };
  const START = combs ? 1.5 : 1.25; // the first picture: the noise is in, the first averages are being written; a note has just entered the four loops
  const length = () => (combs ? 4.8 : whole() + 1.1);
  function start(how, song, t = 0, live = false) { run = { how, song, t, live, from: performance.now() }; still = null; show(song); write(); kick(); }
  const demo = (t = 0) => start('slow', combs ? loops(true) : note(), t);

  // ---- sound: only after a click ----
  let node = null;
  function silence() { if (!node) return; const { src, vol, ctx } = node; voices.delete(node); node = null; try { vol.gain.cancelScheduledValues(ctx.currentTime); vol.gain.setTargetAtTime(0, ctx.currentTime, 0.012); src.stop(ctx.currentTime + 0.08); } catch { /* already over */ } setTimeout(() => { if (!voices.size) shared?.suspend(); }, 300); }
  function sound(song, how) {
    clearTimeout(again); if (quiet !== stop) quiet?.(); quiet = stop; silence(); touched = true; start(how, song, 0, true);
    try {
      const Ctx = window.AudioContext ?? window.webkitAudioContext; shared ??= new Ctx(); const ctx = shared; if (ctx.state === 'suspended') ctx.resume();
      const buf = ctx.createBuffer(1, song.mix.length, FS); buf.getChannelData(0).set(song.mix); const src = ctx.createBufferSource(), vol = ctx.createGain(); src.buffer = buf; vol.gain.value = VOLUME; src.connect(vol).connect(ctx.destination); const at = ctx.currentTime + 0.03; src.start(at); node = { src, vol, ctx, at }; voices.add(node);
    } catch (e) { console.warn('sound:', e); }
  }
  const heard = () => { if (node && node.ctx.state === 'running') return node.ctx.currentTime - node.at - (node.ctx.outputLatency || node.ctx.baseLatency || 0); return (performance.now() - run.from) / 1000; };
  function stop() { clearTimeout(again); silence(); if (run) { still = where(); run = null; } write(); kick(); }

  // ---- picture ----
  const text = (c, s = 14) => { c.font = `400 ${s}px "Archivo Variable", system-ui, sans-serif`; c.textBaseline = 'middle'; }, ref = new WeakMap(), now = new Float32Array(24);
  function plots(p) {
    if (!PW || !p) return; const c = plot.getContext('2d'), d = plot.width / PW; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, PW, PH); text(c); const n = p.s * FS, wide = PW > PH * 1.25;
    if (combs) { // loudness over the whole phrase, without and with the loops
      const h = PH / 2, X = (i) => (i / 359) * PW, m = clamp(p.s / (dry.length / FS)); [[p.song.base, W.dry], [p.song.view, W.wet]].forEach(([a, name], r) => { const y0 = (r + 1) * h - 2, k = h - 34, lit = r === (p.song.wet === false ? 0 : 1); c.fillStyle = lit ? INK : MUTED; c.textAlign = 'left'; c.fillText(name, 0, r * h + 12);
        for (const past of [false, true]) { c.save(); c.beginPath(); c.rect(past ? 0 : m * PW, 0, past ? m * PW : PW, PH); c.clip(); c.beginPath(); c.moveTo(0, y0); a.forEach((v, i) => c.lineTo(X(i), y0 - Math.max(0.8, v * k))); c.lineTo(PW, y0); c.closePath(); c.fillStyle = past ? (lit ? GOLD : 'rgba(242,242,242,.5)') : 'rgba(242,242,242,.2)'; c.fill(); c.restore(); } });
      c.strokeStyle = BLUE; c.lineWidth = 1.5; c.beginPath(); for (const r of [0, 1]) { c.moveTo(m * PW, r * h + 22); c.lineTo(m * PW, (r + 1) * h - 2); } c.stroke(); return;
    }
    const r = p.song.rings[p.song.lead(n)], a0 = r.starts?.filter((s) => s <= n).at(-1) ?? 0, m = n - a0, P = r.N + 0.5, w = wide ? (PW - 28) / 2 : PW, h = wide ? PH : PH / 2 - 8; // the ring that was struck last
    // one round unrolled: cut where the wave repeats, so it stands still
    const e = a0 + Math.floor(m / P) * P, y1 = 26 + (h - 52) / 2, amp = (h - 52) / 2, val = (x) => { const i = Math.floor(x), f = x - i; return (r.y[i] ?? 0) * (1 - f) + (r.y[i + 1] ?? 0) * f; }, line = (f, col, wd, up = 1) => { c.beginPath(); for (let i = 0; i <= r.N; i++) c[i ? 'lineTo' : 'moveTo']((i / r.N) * w, y1 - f(i) * amp * up); c.strokeStyle = col; c.lineWidth = wd; c.lineJoin = 'round'; c.stroke(); };
    c.textAlign = 'left'; c.fillStyle = INK; c.fillText(W.wave, 0, 10); c.strokeStyle = 'rgba(242,242,242,.3)'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, y1); c.lineTo(w, y1); c.stroke();
    if (m > P) line((i) => r.y[a0 + i] ?? 0, 'rgba(242,242,242,.2)', 1); const done = m - Math.floor(m / P) * P; line((i) => (m < P ? (i < m ? r.y[a0 + i] ?? 0 : 0) : i < done ? val(e + i) : val(e - P + i)), GOLD, 2, p.lift * zoom);
    c.fillStyle = MUTED; c.fillText(W.round_long.replace('%', ((1000 * P) / FS).toFixed(1)), 0, h - 9);
    // harmonics: how strong they are against the strongest one right after the pluck
    const ox = wide ? w + 28 : 0, oy = wide ? 0 : PH / 2 + 8, b0 = oy + h - 20, bh = h - 46, K = 24; let R = ref.get(r.y); if (!R) { R = new Map(); ref.set(r.y, R); } if (!R.has(a0)) R.set(a0, Math.max(...overtones(r.y, Math.floor(a0 + 4 * P), r.N, new Float32Array(K)))); overtones(r.y, Math.floor(Math.max(n, a0 + 4 * P)), r.N, now); const inn = clamp(m / r.N) * p.lift;
    c.fillStyle = INK; c.fillText(W.overtones, ox, oy + 10); const bw = w / K; for (let k = 0; k < K; k++) { const v = clamp(1 + (20 * Math.log10((now[k] * inn) / R.get(a0) + 1e-6)) / 60), H = Math.max(1, v * bh); c.fillStyle = v > 0.004 ? GOLD : 'rgba(242,242,242,.25)'; c.globalAlpha = v > 0.004 ? 0.45 + 0.55 * v : 1; c.fillRect(ox + k * bw + 1, b0 - H, bw - 2, H); } c.globalAlpha = 1;
    c.fillStyle = MUTED; c.textAlign = 'center'; for (const k of [1, 8, 16, 24]) { c.textAlign = k === 24 ? 'right' : 'center'; c.fillText(k, k === 24 ? ox + w : ox + (k - 0.5) * bw, b0 + 12); }
  }
  /** the moment to be drawn */
  function where() {
    if (!run) return still; const { how, song } = run, end = song.mix.length / FS; if (how !== 'slow') { const s = clamp(heard(), 0, end); return { s, v: 1, song, lift: clamp((end - s) / 0.35), over: s >= end - 0.005 }; }
    const { s, v } = slowly(run.t), L = length(); return { s, v, song, lift: smooth(clamp((L - run.t) / 0.7)), over: run.t > L };
  }
  /** strings: the heights grow while the sound fades, so that the shape of the wave stays visible */
  function enlarge(p, dt) {
    if (combs) return 1; const r = p.song.rings[p.song.lead(p.s * FS)], a0 = r.starts?.filter((s) => s <= p.s * FS).at(-1) ?? 0, n = Math.floor(p.s * FS), rms = (e) => { let q = 0; for (let i = Math.max(0, e - r.N); i < e; i++) q += (r.y[i] ?? 0) ** 2; return Math.sqrt(q / r.N); }, to = n - a0 < 2 * r.N ? 1 : clamp(Math.sqrt(0.55 / (rms(n) + 1e-4)), 1, 5);
    return dt ? zoom + (to - zoom) * (1 - Math.exp(-dt * (to < zoom ? 20 : 5))) : to;
  }
  function draw(dt) {
    if (run?.how === 'slow') run.t += dt; let p = where(); if (run && p.over) { if (run.how === 'slow') { demo(0); p = where(); } else { still = { ...p, lift: 0 }; run = null; silence(); write(); p = still; } }
    if (!p) return; const n = p.s * FS, at = p.song.rings.map(() => (combs ? n / BIN : n)), sp = p.song.rings.map(() => (combs ? FS / BIN : FS) * (run ? p.v : 1e-6)); // at rest the blue sheet marks the place
    zoom = enlarge(p, dt); S.frame(dt, at, sp, { lift: p.lift * zoom, drift: calm.swing(dt, !!run) }); plots(p);
    if (combs) say('big', W.time.replace('%', p.s.toFixed(2))); else { const r = p.song.rings[p.song.lead(n)], a0 = r.starts?.filter((x) => x <= n).at(-1) ?? 0; say('big', W.round.replace('%', (Math.floor((n - a0) / (r.N + 0.5)) + 1).toLocaleString('en-US'))); say('small', W.time.replace('%', p.s.toFixed(p.s < 0.1 ? 3 : 2))); }
  }
  function write() {
    const how = run?.how; for (const [k, b] of Object.entries(acts)) { if (k === 'stop') b.disabled = !run?.live; else b.setAttribute('aria-pressed', String(how === k)); } if (acts.slow) acts.slow.textContent = how === 'slow' ? W.pause : W.slow;
    say('state', run ? (run.live ? W.live : W.silent) : W.ready); if (tune) { say('pitch', `${pitch(N).toFixed(0)} Hz`); tune.setAttribute('aria-valuetext', `${pitch(N).toFixed(0)} Hz`); } if (loss) { const t = `${(100 * (1 - g)).toFixed(1)}%`; say('loss', t); loss.setAttribute('aria-valuetext', t); }
  }
  function frame(t) { raf = 0; if (!vis || dead || !S) { last = 0; return; } const dt = first(last ? Math.min(0.05, (t - last) / 1000) : 0.016); if (last && t - last > 30) slow += 1; else slow = Math.max(0, slow - 0.5); last = t; draw(dt); if (slow > 40) { slow = 0; S.stage.calmer(); } if (calm.more(dt, !!run)) next(); else last = 0; }
  const calm = hush(!rm.matches), next = () => { if (!raf && vis && !dead && !frozen) raf = requestAnimationFrame(frame); }, kick = () => { calm.wake(); next(); };
  function size() {
    const b = box.getBoundingClientRect(), p = plot.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2), side = getComputedStyle(box).getPropertyValue('--side').trim() === '1', head = $('.say').getBoundingClientRect();
    if (p.width) { PW = p.width; PH = p.height; plot.width = Math.round(PW * d); plot.height = Math.round(PH * d); }
    if (S && b.width) { S.stage.resize(b.width, b.height); if (side) S.room(b.width, b.height, 18, combs ? 22 : head.bottom - b.top, p.left - b.left - 18, b.height - 12); else S.room(b.width, b.height, 6, head.height * (combs ? 0.55 : 1.15), b.width - 6, b.height - 8); }
  }
  async function load() {
    try {
      const [{ createRings }, file] = await Promise.all([import('./scene.js'), combs ? fetch(fig.dataset.src, { signal }).then((r) => { if (!r.ok) throw new Error(`${fig.dataset.src}: ${r.status}`); return r.arrayBuffer(); }) : null]); if (dead) return;
      if (combs) { const Off = window.OfflineAudioContext ?? window.webkitOfflineAudioContext, a = await new Off(1, 8, FS).decodeAudioData(file); dry = Float32Array.from(a.getChannelData(0)); if (dead) return; }
      const phone = matchMedia('(max-width: 40rem)').matches; S = await createRings(canvas, { dpr: phone ? 1.75 : 2, shadow: phone ? 1024 : 2048 }, fig.dataset.sound); if (dead) return S.dispose(); fig.classList.add('is-live'); size(); demo(START); await S.warm(); if (dead) return S.dispose();
      if (rm.matches) { still = where(); run = null; } write(); S.cut(); draw(0.001); fig.classList.add('is-ready'); kick();
      fig.sound = { scene: S, get state() { return { how: run?.how ?? null, live: !!run?.live, s: where()?.s, N, g, sounding: !!node }; }, /** the first picture, held */ first() { frozen = true; cancelAnimationFrame(raf); raf = 0; demo(START); S.rest(); S.cut(); draw(0); }, advance(s) { frozen = true; cancelAnimationFrame(raf); raf = 0; for (let t = 0; t < s; t += 1 / 30) draw(1 / 30); }, song: { note, phrase, loops } };
    } catch (e) { if (!dead) { console.warn('sound figure:', e); fig.classList.remove('is-live'); fig.classList.add('is-still'); } }
  }

  onContext(canvas, fig, signal, () => { stop(); cancelAnimationFrame(raf); raf = 0; const old = S; S = null; old?.dispose(); }, load);
  on(acts.pluck, 'click', () => S && sound(note(), 'pluck')); on(acts.phrase, 'click', () => S && sound(phrase(), 'phrase')); on(acts.dry, 'click', () => S && sound(loops(false), 'dry')); on(acts.wet, 'click', () => S && sound(loops(true), 'wet')); on(acts.stop, 'click', stop);
  on(acts.slow, 'click', () => { if (!S) return; if (run?.how === 'slow') { still = where(); run = null; write(); kick(); return; } stop(); demo(0); });
  const changed = () => { if (!S) return; const live = !!run?.live, how = run?.how; clearTimeout(again); write(); if (live || touched) again = setTimeout(() => { if (S && vis) sound(how === 'phrase' ? phrase() : note(), how === 'phrase' ? 'phrase' : 'pluck'); }, 90); else { demo(0); if (rm.matches) { still = where(); run = null; write(); kick(); } } }; // after the first click a new setting is heard at once
  on(tune, 'input', () => { N = Math.round(FS / (110 * 2 ** (+tune.value / 12)) - 0.5); changed(); }); on(loss, 'input', () => { g = 1 - LOSS[+loss.value]; changed(); });
  let held = null; on(canvas, 'pointerdown', (e) => { if (!S || e.button) return; canvas.setPointerCapture(e.pointerId); held = [e.clientX, e.clientY]; S.stage.user.held = true; });
  on(canvas, 'pointermove', (e) => { if (!held || !S) return; const dx = e.clientX - held[0], dy = e.clientY - held[1], u = S.stage.user; held = [e.clientX, e.clientY]; u.az -= dx * 0.007; u.el = clamp(u.el + dy * 0.004, 0.12 - S.el, 1.45 - S.el); u.vaz = -dx * 0.12; u.vel = dy * 0.07; kick(); });
  const up = () => { held = null; if (S) S.stage.user.held = false; }; on(canvas, 'pointerup', up); on(canvas, 'pointercancel', up);
  const near = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { near.disconnect(); load(); } }, { rootMargin: '500px 0px' }); near.observe(fig);
  const eye = new IntersectionObserver((l) => { vis = l[l.length - 1].isIntersecting; last = 0; if (!vis && run?.live) stop(); kick(); }, { rootMargin: '40px 0px' }); eye.observe(fig.querySelector('.bench')); // out of sight: no sound
  const ro = new ResizeObserver(() => { size(); if (S && !run) draw(0); kick(); }); ro.observe(box); ro.observe(plot);
  return () => { silence(); if (quiet === stop) quiet = null; dead = true; clearTimeout(again); ac.abort(); near.disconnect(); eye.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); S?.dispose(); };
}
