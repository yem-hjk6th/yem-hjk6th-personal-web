// The player of every clip on a page (components/Video.astro) and of the enlarged view: Play/Pause, a progress line
// that can be dragged, time, Enlarge. One loop moves all progress lines; it rests while nothing plays.
// Clips with sound: muted until the visitor presses Unmute; then the sound stays on as long as the page is open, also in the enlarged view.
// They are never heard when they are out of view (they pause there) or in a hidden tab, and they are silent again after the page was left.
import { onPageLoad } from './lifecycle';
type Intent = 'auto' | 'play' | 'pause' | 'idle'; // what the visitor / page wants this clip to do while in view
interface Player { sync(): void; total: number; toggle(): void; at(t: number): void; now(): number }

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

onPageLoad(() => {
  const clips = Array.from(document.querySelectorAll<HTMLElement>('[data-clip]')), spare = Array.from(document.querySelectorAll<HTMLTemplateElement>('main template'));
  if (!clips.length && !spare.length) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const saveData = !!(navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData;
  const ac = new AbortController(), sig = { signal: ac.signal };
  const state = new Map<HTMLVideoElement, { intent: Intent; inView: boolean; clip: HTMLElement; p: Player }>();

  // The sound: one state for the page. A voice is a video with its Sound button; the enlarged view hides its button for a clip without sound.
  const voices: { v: HTMLVideoElement; btn: HTMLButtonElement; away: boolean }[] = []; let loud = false;
  const volume = (on: boolean) => { loud = on; voices.forEach(({ v, btn }) => { v.muted = !on || !!btn.hidden; btn.textContent = on ? 'Mute' : 'Unmute'; btn.setAttribute('aria-label', on ? 'Turn sound off' : 'Turn sound on'); }); };
  const voice = (v: HTMLVideoElement, btn: HTMLButtonElement | null) => { if (!btn) return; voices.push({ v, btn, away: false }); btn.addEventListener('click', () => volume(!loud), sig); };
  document.addEventListener('visibilitychange', () => voices.forEach((o) => { if (document.hidden) { o.away = !o.v.paused; o.v.pause(); } else if (o.away) { o.away = false; o.v.play().catch(() => {}); } }), sig);
  addEventListener('pagehide', () => { if (loud) volume(false); }, sig);

  // One loop for the progress lines of all clips that play.
  const moving = new Set<Player>(); let raf = 0;
  const tick = () => { raf = 0; moving.forEach((p) => p.sync()); if (moving.size) raf = requestAnimationFrame(tick); };
  const move = (p: Player, on: boolean) => { if (on) moving.add(p); else moving.delete(p); if (moving.size && !raf) raf = requestAnimationFrame(tick); };

  /** Joins a video and a bar. `want` is told what the visitor asked for (Play or Pause). */
  function player(v: HTMLVideoElement, bar: HTMLElement, seconds: number, texts: DOMStringMap, want: (play: boolean) => void): Player {
    const btn = bar.querySelector<HTMLButtonElement>('[data-act=toggle]')!, seek = bar.querySelector<HTMLInputElement>('[data-act=seek]')!, time = bar.querySelector<HTMLElement>('[data-out=time]')!;
    let goal: number | null = null, dragging = false, resume = false;
    let from: [number, number] | null = null, along = false; // a finger on the line: where it went down, and whether it moves along the line
    const p: Player = {
      total: seconds,
      now: () => goal ?? v.currentTime,
      sync() {
        const T = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : p.total, t = Math.min(p.now(), T), running = !v.paused || (dragging && resume);
        const word = running ? texts.tPause ?? 'Pause' : texts.tPlay ?? 'Play', words = `${clock(t)} / ${clock(T)}`;
        if (btn.textContent !== word) btn.textContent = word;
        if (seek.max !== T.toFixed(2)) seek.max = T.toFixed(2);
        seek.value = String(t); seek.style.setProperty('--at', `${((100 * t) / T).toFixed(2)}%`);
        if (time.textContent !== words) { time.textContent = words; seek.setAttribute('aria-valuetext', words.replace('/', 'of')); }
      },
      toggle() { want(v.paused); },
      at(t) { // the newest wish wins; a seek that is still running is not disturbed
        goal = t;
        if (v.readyState < 1) { if (v.preload !== 'auto') { v.preload = 'auto'; v.load(); } } else if (!v.seeking) { v.currentTime = goal; goal = null; }
        p.sync();
      },
    };
    const late = () => { if (goal !== null) p.at(goal); };
    v.addEventListener('loadedmetadata', late, sig); v.addEventListener('seeked', late, sig);
    v.addEventListener('play', () => { p.sync(); move(p, true); }, sig);
    v.addEventListener('pause', () => { move(p, false); p.sync(); }, sig);
    btn.addEventListener('click', () => p.toggle(), sig);
    v.addEventListener('click', () => p.toggle(), sig);
    seek.addEventListener('input', (e) => { const t = Number(seek.value); if (e.isTrusted && from) { p.sync(); return; } if (!dragging) { dragging = true; resume = !v.paused; v.pause(); } p.at(t); }, sig);
    seek.addEventListener('change', () => { if (!dragging) return; dragging = false; if (resume) v.play().catch(() => {}); resume = false; p.sync(); }, sig);
    // A finger moves the line wherever it starts on it, also while the enlarged clip lies on its side; a stroke across the line only
    // scrolls the page. (The native slider jumps at the first touch and ignores strokes along a line that lies on its side.)
    const finger = (e: PointerEvent) => {
      if (!from) return;
      const r = seek.getBoundingClientRect(), side = r.height > r.width, dx = Math.abs(e.clientX - from[0]), dy = Math.abs(e.clientY - from[1]), end = e.type !== 'pointermove';
      along ||= (side ? dy : dx) > 6 && (side ? dy > dx : dx > dy);
      if (e.type !== 'pointercancel' && (along || (end && Math.max(dx, dy) < 6))) {
        const f = side ? (e.clientY - r.top - 10) / (r.height - 20) : (e.clientX - r.left - 10) / (r.width - 20);
        seek.value = String(Math.min(1, Math.max(0, f)) * Number(seek.max)); seek.dispatchEvent(new Event('input'));
      }
      if (end) { from = null; seek.dispatchEvent(new Event('change')); }
    };
    seek.addEventListener('pointerdown', (e) => { from = e.pointerType === 'mouse' ? null : [e.clientX, e.clientY]; along = false; }, sig);
    seek.addEventListener('pointermove', finger, sig); seek.addEventListener('pointerup', finger, sig); seek.addEventListener('pointercancel', finger, sig);
    p.sync();
    return p;
  }

  // One enlarged view per page, built when it is first needed.
  const texts = clips[0]?.dataset ?? spare[0]?.content.querySelector<HTMLElement>('[data-clip]')?.dataset ?? {};
  const dlg = document.createElement('dialog'), big = document.createElement('div');
  let dv: HTMLVideoElement, dp: Player, ds: HTMLButtonElement, origin: HTMLVideoElement | null = null;
  function build(bar: HTMLElement) {
    dlg.className = 'clip-dialog'; dlg.setAttribute('aria-label', 'Enlarged video'); big.className = 'clip-big';
    dv = document.createElement('video'); dv.muted = dv.loop = dv.playsInline = true; dv.preload = 'auto'; dv.disablePictureInPicture = true;
    const copy = bar.cloneNode(true) as HTMLElement, close = document.createElement('button');
    close.type = 'button'; close.className = 'clip-btn'; close.dataset.act = 'close'; close.textContent = texts.tClose ?? 'Close'; copy.querySelector('[data-act=enlarge]')!.replaceWith(close);
    copy.querySelector('[data-act=sound]')?.remove(); ds = document.createElement('button'); ds.type = 'button'; ds.className = 'clip-btn'; ds.dataset.act = 'sound'; copy.querySelector('[data-act=toggle]')!.after(ds);
    copy.querySelector<HTMLElement>('[data-out=time]')!.hidden = false;
    big.append(dv, copy); dlg.append(big); document.body.append(dlg);
    dp = player(dv, copy, 1, texts, (play) => { const s = origin && state.get(origin); if (s) s.intent = play ? 'play' : 'pause'; if (play) dv.play().catch(() => {}); else dv.pause(); });
    voice(dv, ds); close.addEventListener('click', () => dlg.close(), sig);
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }, sig); // beside the picture
    dlg.addEventListener('close', () => {
      const v = origin, s = v && state.get(v), t = dp.now(); origin = null; dv.pause(); dv.removeAttribute('src'); dv.load();
      if (!v || !s) return;
      s.p.at(t); state.forEach((q, o) => { if (q.inView && mayPlay(q)) tryPlay(o); });
    }, sig);
    const turn = () => dlg.classList.toggle('is-turned', innerWidth < 640 && innerHeight > innerWidth && dv.width > dv.height * 1.2);
    addEventListener('resize', turn, sig); dlg.addEventListener('toggle', turn, sig); return turn;
  }
  let turn: (() => void) | null = null;
  /** the enlarged view takes the cut that the page shows, at the time t */
  const picture = (v: HTMLVideoElement, t: number) => { dv.width = v.width; dv.height = v.height; dlg.style.setProperty('--ar', (v.width / v.height).toFixed(4)); dv.poster = v.poster; dv.src = v.src || v.currentSrc; dp.total = state.get(v)!.p.total; dp.at(t); turn!(); };
  function enlarge(v: HTMLVideoElement, bar: HTMLElement) {
    turn ??= build(bar); origin = v; const s = state.get(v)!, t = s.p.now(); state.forEach((_, o) => o.pause()); // no clip runs on behind it
    dv.setAttribute('aria-label', v.getAttribute('aria-label') ?? ''); ds.hidden = !s.clip.hasAttribute('data-has-sound'); dlg.toggleAttribute('data-has-sound', !ds.hidden); volume(loud);
    picture(v, t); dlg.showModal(); if (!reduce) dv.play().catch(() => {});
  }

  // Only a browser that forbids autoplay ends the clip's own start; a play() cut short by a pause (quick scrolling, Enlarge) does not.
  // Where only the sound is forbidden (a clip that comes back into view), the clip goes on without it and the button says so.
  const tryPlay = (v: HTMLVideoElement) => { v.play().catch((e: DOMException) => { if (e.name !== 'NotAllowedError') return; if (!v.muted) { volume(false); tryPlay(v); return; } const s = state.get(v)!; s.intent = 'idle'; s.p.sync(); }); };
  const mayPlay = (s: { intent: Intent }) => s.intent === 'auto' || s.intent === 'play';
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    const v = e.target as HTMLVideoElement, s = state.get(v);
    if (!s) return;
    s.inView = e.intersectionRatio >= 0.25;
    if (s.inView && mayPlay(s) && !dlg.open) tryPlay(v);
    else if (!s.inView) v.pause();
  }), { threshold: [0, 0.25, 0.5] });

  function take(clip: HTMLElement) {
    const v = clip.querySelector('video')!, bar = clip.querySelector<HTMLElement>('.clip-bar')!, seconds = Number(clip.dataset.seconds) || 1, time = bar.querySelector<HTMLElement>('[data-out=time]')!;
    if (state.has(v)) return;
    v.controls = false; // the page's own bar takes over from the native controls
    const p = player(v, bar, seconds, clip.dataset, (play) => { const s = state.get(v)!; s.intent = play ? 'play' : 'pause'; if (play) tryPlay(v); else v.pause(); });
    state.set(v, { intent: clip.hasAttribute('data-manual') || reduce || saveData ? 'idle' : 'auto', inView: false, clip, p });
    voice(v, bar.querySelector<HTMLButtonElement>('[data-act=sound]'));
    // Portrait cut on narrow screens: swap the source (and the legend marked by the figure's data-narrow) before it plays. A new source is enough: load() would
    // fetch the start of every clip while the page opens, and the page would stand still for the graphics card (0.4 s when the browser has just started).
    const narrowSrc = clip.dataset.narrowSrc;
    if (narrowSrc) {
      const wide = { src: v.getAttribute('src') ?? '', poster: v.getAttribute('poster') ?? '', w: v.width, h: v.height }, nq = matchMedia('(max-width: 40rem)');
      const apply = () => {
        const s = state.get(v)!, n = nq.matches, big = origin === v, runs = big && !dv.paused, share = (big ? dp : p).now() / p.total;
        v.pause();
        v.src = n ? narrowSrc : wide.src; v.poster = (n && clip.dataset.narrowPoster) || wide.poster; v.width = (n && Number(clip.dataset.narrowW)) || wide.w; v.height = (n && Number(clip.dataset.narrowH)) || wide.h;
        p.total = (n && Number(clip.dataset.narrowSeconds)) || seconds; time.hidden = p.total <= 15; p.sync();
        clip.closest('figure')?.toggleAttribute('data-narrow', n);
        if (share > 0) p.at(share * p.total);
        if (big) { picture(v, share * p.total); if (runs) dv.play().catch(() => {}); } else if (s.inView && mayPlay(s) && !dlg.open) tryPlay(v);
      };
      if (nq.matches) apply();
      nq.addEventListener('change', apply, sig);
    }
    bar.querySelector('[data-act=enlarge]')!.addEventListener('click', () => enlarge(v, bar), sig);
    clip.dataset.on = '';
    io.observe(v);
  }
  clips.forEach(take);
  // A figure that finds no WebGL puts its spare clip from a <template> on the page: that one gets the same bar.
  const added = new MutationObserver((l) => l.forEach((m) => m.addedNodes.forEach((n) => { if (n instanceof HTMLElement) (n.matches('[data-clip]') ? [n] : [...n.querySelectorAll<HTMLElement>('[data-clip]')]).forEach(take); })));
  spare.forEach((t) => { const f = t.parentElement; if (!f) return; added.observe(f, { childList: true }); f.querySelectorAll(':scope > :is(.still, .clip, .spare)').forEach((e) => added.observe(e, { childList: true })); });

  document.addEventListener('astro:before-swap', () => {
    ac.abort(); io.disconnect(); added.disconnect(); cancelAnimationFrame(raf); moving.clear();
    if (dlg.open) dlg.close();
    dv?.pause(); state.forEach((_, v) => v.pause()); dlg.remove();
  }, { once: true });
});
