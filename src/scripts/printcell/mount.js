// Page side of the print cell: loading, clock, buttons, slider, readouts. The 3D part is loaded only when the figure comes near.
import { createGhost } from './ghost.js';
import { clamp, loadPack, smooth } from './pack.js';
import { hush } from '../hush.js';

const image = (url, signal) => fetch(url, { signal }).then((r) => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.blob(); }).then((b) => createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none' }));
const time = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function mountPrintCell(fig) {
  const $ = (s) => fig.querySelector(s), base = fig.dataset.base, words = JSON.parse(fig.dataset.words), rm = matchMedia('(prefers-reduced-motion: reduce)');
  const ac = new AbortController(), { signal } = ac, on = (el, ev, f, o) => el.addEventListener(ev, f, { signal, ...o });
  const box = $('.stage'), canvas = $('.stage canvas'), play = $('[data-act="play"]'), slider = $('input[type="range"]'), rateBtn = $('[data-act="rate"]'), full = $('[data-act="full"]'), video = $('video'), live = $('.live'), views = [...fig.querySelectorAll('[data-view]')];
  const out = { w: $('[data-out="w"]'), v: $('[data-out="v"]'), by: $('[data-out="by"]'), clock: $('[data-out="clock"]'), cam: $('[data-out="cam"]'), note: $('[data-out="note"]') };
  const RATES = [1, 4, 8, 16], quiet = hush(!rm.matches); let rate = 8, playing = !rm.matches, t = 36, end = 0, wait = 0.4, renew = false, leadWas = '', cell = null, chart = null, raf = 0, last = 0, vis = false, dead = false, slow = 0, wipe = 1, wipeTo = 1, shown = 0, w = 0, v = 0, film = '', tour = !rm.matches, ghost = null, shot = 0, picked = false, cut = false;
  // Until the visitor takes over, the figure plays in shots of about four seconds: [view, seconds, moment of the log]. Where the log does not go on from the shot before, the picture cross-fades. The first shot opens the figure; after the last one it goes on with number AGAIN.
  const TOUR = [['cell', 4.1, 36], ['nozzle', 4.6, 68.8], ['eye', 3.8, 105.6], ['cell', 4.5, 256], ['nozzle', 4.6, 26.6], ['eye', 3.7, 63.4], ['cell', 4.5, 256]], AGAIN = 4; let left = TOUR[0][1];

  const STILL = 160; // reduced motion: the figure stands at this moment of the log

  async function load() {
    try {
      const [{ createCell }, { createChart }, { Texture }, model, replay, photo, eye] = await Promise.all([import('./cell.js'), import('./chart.js'), import('three'), loadPack(`${base}model.bin`, signal), loadPack(`${base}replay.bin`, signal), image(`${base}bed.webp`, signal), fetch(`${base}eye.json`, { signal }).then((r) => r.json())]);
      if (dead) return;
      const p = new Texture(photo); p.flipY = false; p.needsUpdate = true;
      const phone = matchMedia('(max-width: 40rem)').matches;
      cell = await createCell({ canvas, model, replay, photo: p, eye, video, quality: { dpr: phone ? 1.75 : 2, shadow: phone ? 1024 : 2048 } }); if (dead) return cell.dispose(); watch();
      const direct = () => { if (dead) return; video.src = `${base}eye.mp4`; video.load(); }; // as one block, so that any moment can be reached at once; a browser that refuses the block, or a download that broke off, gets the file itself
      fetch(`${base}eye.mp4`, { signal }).then((r) => (r.ok ? r.blob() : Promise.reject(r.status))).then((b) => { film = URL.createObjectURL(b); video.addEventListener('error', direct, { once: true, signal }); video.src = film; video.load(); }).catch(direct);
      const H = cell.H; slider.min = H.tPrint; slider.max = H.tEnd; chart = createChart($('.chart canvas'), { D: cell.D, H, words });
      if (rm.matches) t = STILL;
      size(); await cell.warm(); if (dead) { cell.dispose(); return; } ghost = createGhost(canvas); cell.set(t); w = lastWidth(); v = cell.S.v;
      fig.classList.add('is-live'); label(); state(true); kick();
      fig.printCell = { cell, get t() { return t; }, set t(x) { seek(x); }, pause() { playing = false; tour = false; label(); }, view: setView }; // used by the screenshot tests
    } catch (e) { if (e.name !== 'AbortError') { console.warn('print cell:', e); fig.classList.add('is-off'); } }
  }

  // ---- clock: the approach is shortened, the wait above the board is skipped, the print runs at the chosen rate
  function advance(dt) {
    const H = cell.H;
    if (wait > 0) { wait -= dt; return; } // the first picture stands until the still picture has gone
    if (t < 4) t += dt * 2.2; else if (t < 7.6) t = 7.6; else if (t < H.tPrint) t = Math.min(H.tPrint, t + dt * 5); else t += dt * rate;
    if (t >= H.tEnd) { t = H.tEnd; end += dt; if (end > 2) renew = true; } else end = 0;
  }
  function place(x) { t = clamp(x, 0, cell.H.tEnd); end = 0; cell.set(t); w = lastWidth(); v = cell.S.v; sync(true); state(true); }
  function seek(x) { tour = false; place(x); kick(); }
  // the recording carries its own time: the camera named beside it is that of the frame shown
  const arrived = (media) => { if (dead) return; const { t0, fps, step } = cell.eye; cell.film(t0 + Math.floor(media * fps + 0.02) * step); out.cam.textContent = words.recorded.replace('%', cell.leadAt(cell.filmT)); kick(); };
  function watch() { if (video.requestVideoFrameCallback) { const f = (_, m) => { if (dead) return; arrived(m.mediaTime); video.requestVideoFrameCallback(f); }; video.requestVideoFrameCallback(f); } else on(video, 'timeupdate', () => arrived(video.currentTime)); for (const ev of ['loadeddata', 'seeked']) on(video, ev, () => arrived(video.currentTime)); } // a paused film sends no frame after a seek in some loads, so both are heard
  function sync(hard) { // the recording follows the clock
    const e = cell.eyeInfo ?? (cell.eyeInfo = { t0: cell.eye.t0, k: 1 / (cell.eye.step * cell.eye.fps) }), at = (t - e.t0) * e.k;
    const inside = video.duration > 0 && at >= 0 && at <= video.duration + 0.1 * e.k; live.classList.toggle('is-on', inside); out.note.style.opacity = inside || cell.view !== 'eye' ? '' : '0'; /* no recording of this moment, no words about it */ if (!inside) { if (!video.paused) video.pause(); return; }
    const off = video.currentTime - at, go = playing && t < cell.H.tEnd && vis;
    if (go) { const r = clamp(rate * e.k * (1 - clamp(off * 1.2, -0.5, 0.5)), 0.0625, 8); if (Math.abs(video.playbackRate - r) > 0.02 * r) video.playbackRate = r; if (video.paused) video.play().catch(() => {}); } else if (!video.paused) video.pause();
    if ((hard || Math.abs(off) > 0.35 || !go) && Math.abs(off) > 0.012 && !video.seeking) video.currentTime = at;
  }
  function lastWidth() { const W = cell.D.w[0]; let i = Math.min(W.length - 1, Math.floor(t * cell.H.hz)); const from = Math.max(0, i - 80); while (i > from && !(W[i] > 0)) i -= 1; return W[i] > 0 ? W[i] : 0; }
  function steer() { // what sets the speed now; while the replay runs, a state that would show for less than a third of a second is passed over
    const src = cell.D.src[0], hz = cell.H.hz; let i = Math.min(src.length - 1, Math.floor(t * hz)); if (!playing) return src[i];
    for (;;) { let a = i, b = i; while (a > 0 && src[a - 1] === src[i]) a -= 1; while (b < src.length && src[b] === src[i]) b += 1; if (b >= src.length || (b - a) / hz / rate >= 0.33) return src[i]; i = b; }
  }
  function state(now) { // numbers change at most eight times a second
    const { S, H } = cell; shown += 1; if (!now && shown < 8) return; shown = 0;
    const closed = t >= H.tLoop; out.w.textContent = w > 0 ? `${w.toFixed(2)} mm` : '–'; out.w.classList.toggle('is-old', !(S.w > 0)); // at the turns the last reading stays, in gray
     out.v.textContent = S.printing ? `${v.toFixed(1)} mm/s` : '–';
    const by = steer(), lens = closed && (by === 1 || by === 2); out.by.textContent = !S.printing ? '–' : !closed ? words.preset_short : lens ? words.pair.replace('%', by === 1 ? 'A' : 'B') : by ? words.model : words.held; out.by.classList.toggle('is-cam', lens); out.by.classList.toggle('is-old', out.by.textContent === words.held); // 1, 2 borescope A, B; 3, 4 model estimate at the start of a line
    out.clock.textContent = `${time(Math.max(0, t - H.tPrint))} / ${time(H.tEnd - H.tPrint)}`;
    slider.value = t; slider.setAttribute('aria-valuetext', [out.clock.textContent, S.w > 0 && `${words.width} ${out.w.textContent}`, S.printing && `${words.speed} ${out.v.textContent}`].filter(Boolean).join(', '));
  }
  const label = () => { play.textContent = playing ? words.pause : words.play; rateBtn.textContent = `${rate}×`; views.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === (cell?.view ?? 'cell')))); fig.dataset.now = cell?.view ?? 'cell'; out.note.textContent = words[`note_${fig.dataset.now}`]; };
  function show(k) { if (cell.view === k) return; cell.setView(k, undefined, cell.leadAt(playing ? t + rate * 1.5 : t)); if (k === 'eye') { wipe = 0; wipeTo = tour ? 0.5 : 1; } label(); kick(); } // by itself the recording covers the left half, so that both are seen at once
  function setView(k) { tour = false; if (k === 'eye' && (t < 22 || t === STILL)) seek(t < 22 ? 60 : 167); show(k); } // to a moment when the camera sees the bead
  function guide(dt) { // the next shot; once the visitor has picked a speed, only the view changes and the log runs on
    if (!tour || !playing || wait > 0 || (left -= dt) > 0) return;
    shot = shot + 1 < TOUR.length ? shot + 1 : AGAIN; const [k, s, at] = TOUR[shot]; left = s; if (!picked && Math.abs(t - at) > 1.5) cut = true; else show(k === 'eye' && t < 22 ? 'nozzle' : k);
  }

  function frame(now) {
    raf = 0; if (!vis || dead || !ghost) { last = 0; return; } // the ghost is the last thing made
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; if (last && now - last > 30) slow += 1; else slow = Math.max(0, slow - 0.5); last = now;
    if (playing) advance(dt); guide(dt); cell.set(t); const { S } = cell, k = 1 - Math.exp(-dt * 6); if (S.w > 0) w = w ? w + (S.w - w) * k : S.w; v += (S.v - v) * k; if (!playing) { w = S.w > 0 ? S.w : lastWidth(); v = S.v; }
    wipe += (wipeTo - wipe) * (1 - Math.exp(-dt * (held ? 30 : tour ? 3 : 5))); if (cell.view === 'eye' && cell.stage.blending) wipe = rm.matches ? wipeTo : 0; cell.wipe(Math.abs(wipe - wipeTo) < 0.003 ? wipeTo : wipe);
    if (cell.view === 'eye' && leadWas && S.lead !== leadWas) ghost.fade(0.34); leadWas = S.lead; ghost.step(dt);
    cell.frame(dt, { drift: rm.matches ? 0 : 1, run: playing }); chart.draw(t);
    if (cut) { cut = false; ghost.take(); ghost.fade(0.6); const [k, , at] = TOUR[shot]; place(at); cell.setView(k, 0.001); cell.land(); label(); }
    else if (renew) { renew = false; end = 0; ghost.take(); ghost.fade(1); t = H0(); wait = 0.2; sync(true); } // the finished print fades, a new one starts
    else if (cell.view === 'eye' && playing && !cell.stage.blending && cell.leadAt(t + rate * 0.05) !== S.lead) ghost.take(); // the other camera comes next
    sync(false); state(false);
    if (slow > 40) { slow = 0; cell.stage.calmer(); }
    if (quiet.more(dt, playing || cell.busy || cell.stage.blending || (cell.view === 'eye' && Math.abs(wipe - wipeTo) >= 0.003))) next(); else last = 0;
  }
  const H0 = () => cell.H.tPrint;
  const next = () => { if (!raf && vis && !dead && ghost) raf = requestAnimationFrame(frame); }, kick = () => { quiet.wake(); next(); };
  function size() { if (!cell) return; const b = box.getBoundingClientRect(); cell.stage.resize(b.width, b.height); chart.resize(); chart.draw(t); }

  // ---- controls
  on(play, 'click', () => { playing = !playing; if (playing && t >= cell.H.tEnd - 0.1) t = cell.H.tPrint; label(); kick(); });
  on(rateBtn, 'click', () => { rate = RATES[(RATES.indexOf(rate) + 1) % RATES.length]; picked = true; rateBtn.setAttribute('aria-label', words.rate.replace('%', rate)); label(); });
  on(slider, 'input', () => seek(Number(slider.value)));
  on(slider, 'keydown', (e) => { const d = { ArrowRight: 2, ArrowUp: 2, ArrowLeft: -2, ArrowDown: -2, PageUp: 15, PageDown: -15 }[e.key]; if (!d || !cell) return; e.preventDefault(); seek(Math.max(cell.H.tPrint, t + d)); });
  views.forEach((b) => on(b, 'click', () => setView(b.dataset.view)));
  on(live, 'click', () => setView('eye'));
  const big = () => { const b = document.fullscreenElement === fig || fig.classList.contains('is-full'); full.setAttribute('aria-pressed', String(b)); full.setAttribute('aria-label', b ? words.unfull : words.full); }, fill = () => { fig.classList.toggle('is-full'); big(); }; // is-full: phones without the Fullscreen API
  on(full, 'click', () => { if (document.fullscreenElement) document.exitFullscreen(); else if (fig.requestFullscreen && !fig.classList.contains('is-full')) fig.requestFullscreen().catch(fill); else fill(); });
  on(document, 'fullscreenchange', big);
  let held = null; const pts = new Map(); // drag turns the view (or moves the wipe), a tap jumps to that spot of the bead
  on(canvas, 'pointerdown', (e) => { if (!cell || e.button) return; canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); held = { x: e.clientX, y: e.clientY, moved: 0 }; cell.stage.user.held = true; });
  const mine = () => { tour = false; };
  on(canvas, 'pointermove', (e) => {
    if (!held || !pts.has(e.pointerId)) return; const [px, py] = pts.get(e.pointerId), dx = e.clientX - px, dy = e.clientY - py, u = cell.stage.user, b = canvas.getBoundingClientRect(); held.moved += Math.abs(dx) + Math.abs(dy); if (held.moved > 4) mine();
    if (pts.size === 2) { const o = [...pts].find(([id]) => id !== e.pointerId)[1], a = Math.hypot(px - o[0], py - o[1]), c = Math.hypot(e.clientX - o[0], e.clientY - o[1]); u.zoom = clamp((u.zoom * c) / (a || 1), 0.6, 3); }
    else if (cell.view === 'eye') { if (held.moved > 4) wipeTo = clamp((e.clientX - b.left) / b.width * 1.12 - 0.06); }
    else { u.az -= dx * 0.006; u.el += dy * 0.004; u.vaz = -dx * 0.12; u.vel = dy * 0.08; }
    pts.set(e.pointerId, [e.clientX, e.clientY]); kick();
  });
  const up = (e) => { if (!pts.delete(e.pointerId) || pts.size) return; if (cell) cell.stage.user.held = false; if (held && held.moved < 6 && e.type === 'pointerup' && cell.view !== 'eye') { const b = canvas.getBoundingClientRect(), hit = cell.pick(e.clientX - b.left, e.clientY - b.top); if (hit) seek(hit); } held = null; };
  on(canvas, 'pointerup', up); on(canvas, 'pointercancel', up);
  on(canvas, 'wheel', (e) => { if (!cell || !(e.ctrlKey || document.fullscreenElement === fig) || cell.view === 'eye') return; e.preventDefault(); const u = cell.stage.user; u.zoom = clamp(u.zoom * Math.exp(-e.deltaY * 0.0016), 0.6, 3); kick(); }, { passive: false });
  on(document, 'visibilitychange', () => { last = 0; if (document.hidden) video.pause(); else kick(); });

  const near = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { near.disconnect(); load(); } }, { rootMargin: '500px 0px' }); near.observe(fig);
  const seen = new IntersectionObserver((l) => { const e = l[l.length - 1]; vis = e.isIntersecting; if (vis) kick(); else { last = 0; video.pause(); } }, { rootMargin: '40px 0px' }); seen.observe(box);
  const ro = new ResizeObserver(() => { size(); kick(); }); ro.observe(box);
  return () => { dead = true; ac.abort(); near.disconnect(); seen.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); video.pause(); video.removeAttribute('src'); video.load(); if (film) URL.revokeObjectURL(film); cell?.dispose(); };
}
export { smooth };
