// The edge between two pictures from one camera (components/WipePair.astro). What a finger wants, to scroll the page or to draw the edge, is settled in finger.ts.
import { onPageLoad } from './lifecycle';

const ALONE = 2, RUN = 1.2, KEYS: Record<string, number> = { ArrowRight: 2, ArrowUp: 2, ArrowLeft: -2, ArrowDown: -2, PageUp: 10, PageDown: -10, Home: -100, End: 100 }; // seconds: the first picture stands alone, then the edge goes to its place, once; steps in percent

function mount(fig: HTMLElement) {
  const cover = fig.querySelector<HTMLElement>('.cover')!, knob = fig.querySelector<HTMLElement>('.knob')!, off = new AbortController(), { signal } = off;
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), small = matchMedia('(max-width: 40rem)'), stay = () => parseFloat(getComputedStyle(fig).getPropertyValue('--stay')) || 50; // where the edge rests
  let x = 100, run = 0, own = false, held: { id: number; from: number; drawn: boolean } | null = null; // x: how much of the first picture shows, in percent from the left; own: the reader has moved the edge
  const set = (v: number) => {
    x = Math.min(100, Math.max(0, v)); fig.style.setProperty('--x', `${x.toFixed(2)}%`); knob.setAttribute('aria-valuenow', String(Math.round(x)));
    fig.classList.toggle('is-first', x > 78); fig.classList.toggle('is-second', x < 22);
  };
  const glide = (to: number, wait = 0, ms = 300 + 15 * Math.abs(to - x)) => {
    const from = x, begin = performance.now() + wait * 1000; cancelAnimationFrame(run); if (calm.matches) { set(to); return; }
    const step = (now: number) => { const t = Math.min(1, Math.max(0, (now - begin) / ms)); set(from + (to - from) * t * t * (3 - 2 * t)); if (t < 1) run = requestAnimationFrame(step); };
    run = requestAnimationFrame(step);
  };
  const seen = new IntersectionObserver(async ([e]) => {
    if (!e.isIntersecting) return; seen.disconnect();
    await Promise.all([...fig.querySelectorAll('img')].map((i) => i.complete || new Promise((r) => { i.addEventListener('load', r, { signal }); i.addEventListener('error', r, { signal }); })));
    if (!signal.aborted && !own) glide(stay(), ALONE, RUN * 1000);
  }, { threshold: 0.7 });
  const mine = () => { own = true; cancelAnimationFrame(run); seen.disconnect(); }; // the reader takes over
  const at = (e: PointerEvent) => { const r = cover.getBoundingClientRect(); return ((e.clientX - r.left) / r.width) * 100; };
  cover.addEventListener('pointerdown', (e) => { if (e.button) return; mine(); held = { id: e.pointerId, from: e.clientX, drawn: false }; try { cover.setPointerCapture(e.pointerId); } catch { /* the finger is gone already */ } }, { signal });
  cover.addEventListener('pointermove', (e) => { if (held?.id !== e.pointerId || (!held.drawn && Math.abs(e.clientX - held.from) < 4)) return; held.drawn = true; set(at(e)); }, { signal });
  const end = (e: PointerEvent) => { if (held?.id !== e.pointerId) return; const tap = !held.drawn && e.type === 'pointerup', v = at(e); held = null; if (tap) glide(v < 12 ? 0 : v > 88 ? 100 : v); };
  cover.addEventListener('pointerup', end, { signal }); cover.addEventListener('pointercancel', end, { signal });
  knob.addEventListener('keydown', (e) => { const d = KEYS[e.key]; if (!d || e.ctrlKey || e.altKey || e.metaKey) return; e.preventDefault(); mine(); set(x + d); }, { signal });
  if (calm.matches) set(stay()); else { set(100); seen.observe(cover); }
  small.addEventListener('change', () => { if (!own && x < 100) { cancelAnimationFrame(run); set(stay()); } }, { signal }); // the crop for a phone has its own place
  return () => { off.abort(); mine(); };
}

onPageLoad(() => {
  const stop = [...document.querySelectorAll<HTMLElement>('figure[data-wipe-pair]')].map(mount);
  if (stop.length) document.addEventListener('astro:before-swap', () => stop.forEach((f) => f()), { once: true });
});
