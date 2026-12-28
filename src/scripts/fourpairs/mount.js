// Page side of the four-camera figure: loading, clock, film, reading strip, buttons, slider. The 3D part is loaded only when the figure comes near.
import { createGhost } from '../printcell/ghost.js';
import { below, clamp, loadPack } from '../printcell/pack.js';
import { hush } from '../hush.js';

const image = (url, signal) => fetch(url, { signal }).then((r) => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.blob(); }).then((b) => createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none' }));
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function mountFourPairs(fig) {
  const $ = (s) => fig.querySelector(s), base = fig.dataset.base, words = JSON.parse(fig.dataset.words), rm = matchMedia('(prefers-reduced-motion: reduce)');
  const ac = new AbortController(), { signal } = ac, on = (el, ev, f, o) => el.addEventListener(ev, f, { signal, ...o });
  const box = $('.stage'), canvas = $('.stage > canvas'), play = $('[data-act="play"]'), slider = $('input[type="range"]'), rateBtn = $('[data-act="rate"]'), full = $('[data-act="full"]'), video = $('video'), band = $('.band canvas'), g = band.getContext('2d'), views = [...fig.querySelectorAll('[data-view]')], tags = [...fig.querySelectorAll('.tag')];
  const out = { w: $('[data-out="w"]'), goal: $('[data-out="goal"]'), v: $('[data-out="v"]'), by: $('[data-out="by"]'), clock: $('[data-out="clock"]'), cam: $('[data-out="cam"]') };
  // Until the visitor takes over, the figure plays in shots of about four seconds: [view, seconds, moment of the log]. The camera has arrived before the next corner, and in each shot the reading passes on twice. After the last one the picture cross-fades back to the first.
  const quiet = hush(!rm.matches), RATES = [1, 2, 4, 8, 16], TOUR = [['head', 4.35, 200], ['top', 3.9, 217.4], ['head', 4.6, 233], ['top', 3.8, 251.4]];
  let shot = 0, left = TOUR[0][1], picked = false, cut = false, hold = 0, rate = 4, playing = !rm.matches, t = 200, end = 0, wait = 0.4, renew = false, ghost = null, zones = [], gap = [], S4 = null, roll = null, raf = 0, last = 0, vis = false, dead = false, slow = 0, shown = 0, w = 0, v = 0, film = '', tour = !rm.matches, filmT = -1, due = false, H = null;

  async function load() {
    try {
      const [{ createFour }, { createRoll }, { Texture }, model, cages, pairs, after, before] = await Promise.all([import('./scene.js'), import('./chart.js'), import('three'), loadPack(fig.dataset.model, signal), loadPack(fig.dataset.cages, signal), loadPack(`${base}pairs.bin`, signal), image(`${base}after.webp`, signal), image(`${base}before.webp`, signal)]);
      if (dead) return; const tex = (b) => { const p = new Texture(b); p.flipY = false; p.needsUpdate = true; return p; }, phone = matchMedia('(max-width: 40rem)').matches;
      S4 = await createFour({ canvas, model, cages, pairs, after: tex(after), before: tex(before), video, quality: { dpr: phone ? 1.75 : 2, shadow: phone ? 1024 : 2048 } }); if (dead) return S4.dispose(); H = S4.H; if (words.target) out.goal.textContent = words.target.replace('%', H.target.toFixed(1)); // before size(): the camera numbers keep clear of the readouts
      const direct = () => { if (dead) return; video.src = `${base}film.mp4`; video.load(); }; // as one block, so that any moment can be reached at once; a browser that refuses the block, or a download that broke off, gets the file itself
      fetch(`${base}film.mp4`, { signal }).then((r) => (r.ok ? r.blob() : Promise.reject(r.status))).then((b) => { film = URL.createObjectURL(b); video.addEventListener('error', direct, { once: true, signal }); video.src = film; video.load(); }).catch(direct);
      slider.min = H.t0; slider.max = H.tEnd; roll = createRoll($('.chart canvas'), { D: S4.D, H, words }); if (rm.matches) t = calm(150);
      size(); await S4.warm(); if (dead) { S4.dispose(); return; } ghost = createGhost(canvas); S4.set(t); S4.frame(0, { still: true }); w = lastWidth(); v = S4.S.v; // the camera stands where it follows the nozzle, so the picture does not move while it takes the place of the still
      fig.classList.add('is-live'); label(); state(true); watch(); kick();
      fig.four = { S4, get t() { return t; }, set t(x) { seek(x); }, pause() { playing = false; tour = false; label(); }, view: setView, get filmT() { return filmT; } }; // used by the screenshot tests
    } catch (e) { if (e.name !== 'AbortError') { console.warn('four pairs:', e); fig.classList.add('is-off'); } }
  }

  // a moment in the middle of a straight line, with a reading for two seconds before and after it
  function calm(from) { const m = S4.D.mode[0], hz = H.hz; for (let i = Math.round((from - H.t0) * hz); i < m.length - 2 * hz; i++) { let good = true; for (let k = -2 * hz; good && k <= 2 * hz; k++) good = m[i + k] === 1 && widthAt(i + k) > 0; if (good) return H.t0 + i / hz; } return from; }
  const widthAt = (i) => { let n = 0, s = 0; for (const r of S4.D.rows) if (r[i] > 0) { s += r[i]; n += 1; } return n > 5 ? s / n : 0; };
  function lastWidth() { let i = clamp(Math.floor((t - H.t0) * H.hz), 0, S4.D.mode[0].length - 1), x = 0; for (const from = Math.max(0, i - 160); i >= from && !(x > 0); i -= 1) x = widthAt(i); return x; }
  // ---- the film carries its own time: picture and position on the board always belong together
  const F = () => H.film, toFilm = (x) => (x - F().t0) / (F().step * F().fps);
  const arrived = (media) => { filmT = F().t0 + Math.floor(media * F().fps + 0.02) * F().step; S4.film(filmT, 1); due = true; kick(); };
  function watch() { if (dead) return; if (video.requestVideoFrameCallback) { const f = (_, m) => { if (dead) return; arrived(m.mediaTime); video.requestVideoFrameCallback(f); }; video.requestVideoFrameCallback(f); } else on(video, 'timeupdate', () => arrived(video.currentTime)); on(video, 'seeked', () => arrived(video.currentTime)); } // a paused film sends no frame after a seek in some loads, so both are heard
  function sync(hard) {
    if (!video.duration) return; const k = 1 / (F().step * F().fps), at = clamp(toFilm(t), 0, video.duration - 0.05), off = video.currentTime - at, go = playing && vis && t < H.tEnd;
    if (go) { const r = clamp(rate * k * (1 - clamp(off * 1.2, -0.5, 0.5)), 0.0625, 8); if (Math.abs(video.playbackRate - r) > 0.02 * r) video.playbackRate = r; if (video.paused) video.play().catch(() => {}); } else if (!video.paused) video.pause();
    if ((hard || Math.abs(off) > 0.35 || !go) && Math.abs(off) > 0.02 && !video.seeking) video.currentTime = at + 0.004;
  }
  // the lower band of the film: the fresh bead as the reading camera sees it, with the measured edges
  function drawBand() {
    if (!S4 || !band.width || video.readyState < 2) return; const { band: B, w: fw, h: fh, step, t0 } = F(), W = band.width, k = W / fw, bh = fh - fw; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(video, 0, fw, fw, bh, 0, 0, W, bh * k); fig.classList.add('has-film');
    const D = S4.D, i = clamp(Math.round((filmT - H.t0) * H.hz), 0, D.v[0].length - 1), n = Math.round((filmT - t0) / step), q = H.bands[Math.max(0, below(H.bands.map((b) => b[0]), n))], ux = q[2], uy = q[3]; out.cam.textContent = words.recorded.replace('%', q[1]); /* the camera of this frame */ if (D.mode[0][i] !== 1) return;
    const L = S4.line, s = below(L.t, filmT), x0 = L.x[s], y0 = L.y[s], P = [[], []]; g.setTransform(k, 0, 0, k, 0, 0); g.lineJoin = 'round';
    const at = (d, side, r) => { const p = S4.along(s - d), x = p[0] + p[2] * side * r - x0, y = p[1] + p[3] * side * r - y0; return [(x * ux + y * uy + B.x) * B.px, bh / 2 - (y * ux - x * uy) * B.px]; };
    for (let j = 0; j < 13; j++) { const r = D.rows[j][i] / 2; if (!(r > 0)) continue; P[0].push(at(12.5 + j, -1, r)); P[1].push(at(12.5 + j, 1, r)); }
    g.strokeStyle = 'rgba(163,200,255,.5)'; g.lineWidth = 1.6; g.beginPath(); P[0].forEach((a, j) => { const b = P[1][j]; g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); }); g.stroke();
    g.strokeStyle = '#A3C8FF'; g.lineWidth = 4.5; for (const c of P) { g.beginPath(); c.forEach((a, j) => g[j ? 'lineTo' : 'moveTo'](a[0], a[1])); g.stroke(); }
  }

  // ---- clock, readouts
  function advance(dt) { if (hold > 0) { hold = !video.duration || (!video.seeking && video.readyState > 1 && Math.abs(filmT - t) < 1) ? 0 : hold - dt; return; } if (wait > 0) { wait -= dt; return; } t += dt * rate; if (t >= H.tEnd) { t = H.tEnd; end += dt; if (end > 2) renew = true; } else end = 0; }
  function seek(x) { tour = false; t = clamp(x, H.t0, H.tEnd); end = hold = 0; sync(true); state(true); kick(); }
  function state(now) { // numbers change at most eight times a second
    const { S } = S4; shown += 1; if (!now && shown < 8) return; shown = 0;
    const reading = S.mode === 1 && S.w > 0; out.w.textContent = w > 0 ? `${w.toFixed(2)} mm` : '–'; out.w.classList.toggle('is-old', !reading); // at the corners the last reading stays, in gray
    out.v.textContent = `${v.toFixed(1)} mm/s`; out.by.textContent = !S.mode ? words.preset : reading ? words.camera.replace('%', S.lead) : words.held; out.by.classList.toggle('is-cam', reading); out.by.classList.toggle('is-old', !!S.mode && !reading);
    out.clock.textContent = `${clock(t - H.t0)} / ${clock(H.tEnd - H.t0)}`; tags.forEach((e, k) => { e.classList.toggle('is-cam', S.lead === k + 1 && reading); e.classList.toggle('is-held', S.lead === k + 1 && S.mode === 2); });
    slider.value = t; slider.setAttribute('aria-valuetext', [out.clock.textContent, `${words.by} ${out.by.textContent}`, reading && `${words.width} ${out.w.textContent}`, `${words.speed} ${out.v.textContent}`].filter(Boolean).join(', '));
  }
  const label = () => { play.textContent = playing ? words.pause : words.play; rateBtn.textContent = `${rate}×`; views.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === (S4?.view ?? 'head')))); fig.dataset.now = S4?.view ?? 'head'; };
  function show(k) { if (S4.view === k) return; S4.setView(k); label(); kick(); }
  function setView(k) { tour = false; show(k); }
  function guide(dt) { // the next shot; once the visitor has picked a speed, only the view changes and the log runs on
    if (!tour || !playing || wait > 0 || hold > 0 || (left -= dt) > 0) return;
    shot = (shot + 1) % TOUR.length; const [k, s, at] = TOUR[shot]; left = s; if (!picked && Math.abs(t - at) > 1.5) cut = true; else show(k);
  }

  function frame(now) {
    raf = 0; if (!vis || dead || !ghost) { last = 0; return; } // the ghost is the last thing made
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; if (last && now - last > 30) slow += 1; else slow = Math.max(0, slow - 0.5); last = now;
    if (playing) advance(dt); guide(dt); S4.set(t); const { S } = S4, k = 1 - Math.exp(-dt * 6); if (S.w > 0) w = w ? w + (S.w - w) * k : S.w; v += (S.v - v) * k; if (!playing) { w = S.w > 0 ? S.w : lastWidth(); v = S.v; }
    if (!(playing && hold > 0)) ghost.step(dt); S4.frame(dt, { drift: rm.matches ? 0 : 1, still: rm.matches && !playing, run: playing }); tags.forEach((e, i) => number(e, i, dt)); roll.draw(t);
    if (cut) { cut = false; ghost.take(); ghost.fade(0.6); hold = 0.8; t = TOUR[shot][2]; end = 0; // the last picture stands until the film has found the new moment, a third of a second
      S4.set(t); S4.setView(TOUR[shot][0], 0.001); S4.frame(0.016, { still: true }); w = lastWidth(); v = S4.S.v; label(); state(true); sync(true); }
    else if (renew) { renew = false; end = 0; ghost.take(); ghost.fade(1); t = H.t0; w = 0; sync(true); }
    sync(false); state(false); if (due && video.readyState > 1 && !video.seeking) { due = false; drawBand(); }
    if (slow > 40) { slow = 0; S4.stage.calmer(); }
    if (quiet.more(dt, playing || S4.busy || S4.stage.blending)) next(); else last = 0;
  }
  // the number of a camera stands on its lens; under a button or a picture it moves aside, and it goes when there is no room near
  function number(e, i, dt) {
    const [x, y] = S4.tag(i), [W, HH] = S4.stage.size, o = gap[i] ?? (gap[i] = [0, 0, 1]); let to = [clamp(x, 16, W - 16), clamp(y, 16, HH - 16)];
    for (const z of zones) if (to[0] > z[0] && to[0] < z[2] && to[1] > z[1] && to[1] < z[3]) { const ways = [[z[0], to[1]], [z[2], to[1]], [to[0], z[1]], [to[0], z[3]]].filter(([a, b]) => a > 15 && b > 15 && a < W - 15 && b < HH - 15).sort((p, q) => Math.hypot(p[0] - x, p[1] - y) - Math.hypot(q[0] - x, q[1] - y)); if (ways[0]) to = ways[0]; }
    const now = [x + o[0], y + o[1]], under = (p, m) => zones.some((z) => p[0] > z[0] + m && p[0] < z[2] - m && p[1] > z[1] + m && p[1] < z[3] - m); // also hidden on its way past a button
    const far = Math.hypot(to[0] - x, to[1] - y) > 48 || under(to, 0) || under(now, 5) || now[0] < 13 || now[1] < 13 || now[0] > W - 13 || now[1] > HH - 13, k = rm.matches ? 1 : 1 - Math.exp(-dt * 10);
    o[0] += (to[0] - x - o[0]) * k; o[1] += (to[1] - y - o[1]) * k; o[2] += ((far ? 0 : 1) - o[2]) * Math.min(1, k * (far ? 2 : 1)); e.style.opacity = o[2] < 0.02 ? 0 : o[2].toFixed(2); e.style.transform = `translate(${(x + o[0]).toFixed(1)}px,${(y + o[1]).toFixed(1)}px) translate(-50%,-50%)`;
  }
  const next = () => { if (!raf && vis && !dead && ghost) raf = requestAnimationFrame(frame); }, kick = () => { quiet.wake(); next(); };
  function size() { if (!S4) return; const b = box.getBoundingClientRect(); S4.stage.resize(b.width, b.height); roll.resize(); roll.draw(t); zones = [...fig.querySelectorAll('.views, .full, .band, .read')].map((e) => { const r = e.getBoundingClientRect(); return [r.left - b.left - 16, r.top - b.top - 16, r.right - b.left + 16, r.bottom - b.top + 16]; }); const q = band.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); if (q.width) { band.width = Math.round(q.width * d); band.height = Math.round(q.height * d); drawBand(); } }

  // ---- controls
  on(play, 'click', () => { playing = !playing; if (playing && t >= H.tEnd - 0.1) t = H.t0; label(); kick(); });
  on(rateBtn, 'click', () => { rate = RATES[(RATES.indexOf(rate) + 1) % RATES.length]; picked = true; rateBtn.setAttribute('aria-label', words.rate.replace('%', rate)); label(); });
  on(slider, 'input', () => seek(Number(slider.value)));
  on(slider, 'pointerdown', (e) => { if (!roll) return; const b = slider.getBoundingClientRect(), u = clamp((e.clientX - b.left) / b.width); seek(H.t0 + u * (H.tEnd - H.t0)); });
  on(slider, 'keydown', (e) => { const d = { ArrowRight: 2, ArrowUp: 2, ArrowLeft: -2, ArrowDown: -2, PageUp: 15, PageDown: -15 }[e.key]; if (!d || !S4) return; e.preventDefault(); seek(t + d); });
  views.forEach((b) => on(b, 'click', () => setView(b.dataset.view)));
  const big = () => { const b = document.fullscreenElement === fig || fig.classList.contains('is-full'); full.setAttribute('aria-pressed', String(b)); full.setAttribute('aria-label', b ? words.unfull : words.full); }, fill = () => { fig.classList.toggle('is-full'); big(); }; // is-full: phones without the Fullscreen API
  on(full, 'click', () => { if (document.fullscreenElement) document.exitFullscreen(); else if (fig.requestFullscreen && !fig.classList.contains('is-full')) fig.requestFullscreen().catch(fill); else fill(); });
  on(document, 'fullscreenchange', big);
  let held = null; const pts = new Map(); // drag turns the view, a tap jumps to that spot of the bead
  on(canvas, 'pointerdown', (e) => { if (!S4 || e.button) return; canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); held = { moved: 0 }; S4.stage.user.held = true; });
  on(canvas, 'pointermove', (e) => {
    if (!held || !pts.has(e.pointerId)) return; const [px, py] = pts.get(e.pointerId), dx = e.clientX - px, dy = e.clientY - py, u = S4.stage.user; held.moved += Math.abs(dx) + Math.abs(dy); if (held.moved > 4) tour = false;
    if (pts.size === 2) { const o = [...pts].find(([id]) => id !== e.pointerId)[1], a = Math.hypot(px - o[0], py - o[1]), c = Math.hypot(e.clientX - o[0], e.clientY - o[1]); u.zoom = clamp((u.zoom * c) / (a || 1), 0.6, 3); } else { u.az -= dx * 0.006; u.el += dy * 0.004; u.vaz = -dx * 0.12; u.vel = dy * 0.08; }
    pts.set(e.pointerId, [e.clientX, e.clientY]); kick();
  });
  const up = (e) => { if (!pts.delete(e.pointerId) || pts.size) return; if (S4) S4.stage.user.held = false; if (held && held.moved < 6 && e.type === 'pointerup') { const b = canvas.getBoundingClientRect(), hit = S4.pick(e.clientX - b.left, e.clientY - b.top); if (hit) seek(hit); } held = null; };
  on(canvas, 'pointerup', up); on(canvas, 'pointercancel', up);
  on(canvas, 'wheel', (e) => { if (!S4 || !(e.ctrlKey || document.fullscreenElement === fig)) return; e.preventDefault(); const u = S4.stage.user; u.zoom = clamp(u.zoom * Math.exp(-e.deltaY * 0.0016), 0.6, 3); kick(); }, { passive: false });
  on(document, 'visibilitychange', () => { last = 0; if (document.hidden) video.pause(); else kick(); });

  const near = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { near.disconnect(); load(); } }, { rootMargin: '500px 0px' }); near.observe(fig);
  const seen = new IntersectionObserver((l) => { const e = l[l.length - 1]; vis = e.isIntersecting; if (vis) kick(); else { last = 0; video.pause(); } }, { rootMargin: '40px 0px' }); seen.observe(box);
  const ro = new ResizeObserver(() => { size(); kick(); }); ro.observe(box);
  return () => { dead = true; ac.abort(); near.disconnect(); seen.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); video.pause(); video.removeAttribute('src'); video.load(); if (film) URL.revokeObjectURL(film); S4?.dispose(); };
}
