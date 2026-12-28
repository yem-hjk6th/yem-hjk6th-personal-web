// One live figure at a time. A 3D figure holds a graphics context, its shaders, its pictures and a clock of its own; four of them on one page are too much
// for a phone or an office laptop. Around the figures of such a page stands `data-one-live` (a series page, projects/[slug].astro): there only the figure that
// takes most of the window is alive. It is built once the page has come to rest, and it gives its memory back when another one takes over or when it is far
// away. The others show their still picture. On a page without that word every figure is mounted at once, as ever.
import { onPageLoad } from './lifecycle';

/** what a mount gives back: it ends the figure; still() draws the present picture once more and gives the canvas that holds it */
type Stop = (() => void) & { still?: () => HTMLCanvasElement | null };
type Load = () => Promise<(fig: HTMLElement) => Stop>;
/** blank: the figure as the page brought it; old: its context is gone, but its last picture still stands; ready: its code and its files have been asked for */
interface One { fig: HTMLElement; blank: HTMLElement; load: Load; stop: Stop | null; old: boolean; px: number; near: boolean; ready: boolean }

const NEAR = 600, MORE = 1.25, REST = 140; // px around the window; how much more of the window another figure must take; ms without scrolling before anything is built
const idle = (ms: number) => new Promise<void>((ok) => { if (typeof requestIdleCallback === 'function') requestIdleCallback(() => ok(), { timeout: ms }); else setTimeout(ok, 120); }); // Safari has no such call
let all: One[] = [], live: One | null = null, turn = 0, rest = 0, later = 0, eye: IntersectionObserver, far: IntersectionObserver, end: AbortController | null = null;
const of = (e: Element | null | undefined) => all.find((o) => o.fig === e);
/** how to find a control again in a new copy of its figure: by its data attributes; '' for one that has none */
const knob = (e: HTMLElement) => [...e.attributes].filter((a) => /^data-(?!astro)/.test(a.name)).map((a) => `[${a.name}=${JSON.stringify(a.value)}]`).join('');

/** the figure as the page brought it, with its still picture; the words below it stay as the visitor has opened them */
function renew(o: One) {
  const { fig, blank, stop } = o, fresh = blank.cloneNode(true) as HTMLElement, said = fig.querySelector('figcaption'), tall = fig.style.getPropertyValue('--tall'); // --tall: the place a figure keeps for a list that its script writes (revitview.css)
  const on = document.activeElement as HTMLElement | null, inside = said?.contains(on), held = !inside && fig.contains(on) ? knob(on!) : ''; // the control that has the focus
  if (said) fresh.querySelector('figcaption')?.replaceWith(said);
  const past = document.createDocumentFragment(); past.append(...fig.childNodes); fig.append(...fresh.childNodes); // first out of the page, then ended: a scene gives its context back at once when its canvas is no longer on the page
  for (const { name } of [...fig.attributes]) if (!blank.hasAttribute(name)) fig.removeAttribute(name);
  for (const { name, value } of blank.attributes) if (fig.getAttribute(name) !== value) fig.setAttribute(name, value);
  if (tall) fig.style.setProperty('--tall', tall); if (inside) on!.focus({ preventScroll: true }); else if (held) fig.querySelector<HTMLElement>(held)?.focus({ preventScroll: true }); o.stop = null; o.old = false; stop?.();
  past.querySelectorAll('img').forEach((i) => i.remove()); for (const k of Object.keys(fig)) delete (fig as any)[k]; // the browser holds a picture with several sources, and with it the whole old scene, until it has no parent; and a scene leaves its model on the figure
  fig.dispatchEvent(new CustomEvent('figure:fresh', { bubbles: true }));
}
/** the context goes back. As long as the figure is seen, a copy of its last picture stands in for the canvas */
function retire(o: One) {
  if (live === o) live = null; const gl = o.px > 0 ? o.stop?.still?.() : null; if (!gl) { renew(o); return; }
  const copy = document.createElement('canvas'); for (const { name, value } of gl.attributes) copy.setAttribute(name, value); copy.getContext('2d')!.drawImage(gl, 0, 0); gl.replaceWith(copy); o.stop!(); o.stop = null; o.old = true;
}
async function wake(o: One) {
  const mine = ++turn; if (live && live !== o) retire(live); if (o.old) renew(o); live = o; o.ready = true;
  try { const mount = await o.load(); await idle(700); if (mine === turn && live === o && !o.stop) o.stop = mount(o.fig); } catch (e) { console.warn('figure:', e); }
}
/** what a near figure needs from the network comes while the visitor looks at another one; nothing is built from it yet */
function ahead() { if ((navigator as any).connection?.saveData) return; for (const o of all) if (o.near && !o.ready) { o.ready = true; o.load().catch(() => {}); for (const url of o.fig.dataset.files?.split(' ') ?? []) fetch(url, { priority: 'low' } as RequestInit).then((r) => r.arrayBuffer()).catch(() => {}); } }

const away = (o: One) => { const r = o.fig.getBoundingClientRect(); return r.top > 0 ? r.top - innerHeight : -r.bottom; };
/** the figure that should be alive: the one with most of the window; with none in the window the one that is near */
function best(): One | null {
  let b: One | null = null; for (const o of all) if (o.px > (b?.px ?? 0)) b = o; if (b) return live && live.px > 0 && b.px < live.px * MORE ? live : b;
  return live?.near ? live : all.filter((o) => o.near).sort((p, q) => away(p) - away(q))[0] ?? null;
}
function look() {
  if (document.fullscreenElement || document.querySelector('figure.is-full')) return; for (const o of all) if (o.old && !o.px) renew(o);
  const b = best(); if (b && b !== live) wake(b); else if (!b && live) { turn += 1; retire(live); } clearTimeout(later); later = window.setTimeout(ahead, 1500);
}
const soon = () => { clearTimeout(rest); rest = window.setTimeout(look, REST); };

/** a press on a button of a figure that sleeps or is still being built: it wakes up and does what was asked. want: the latest choice (what) and, after it, the presses on Pause and Play (turns; said: the word on that button); a choice before it that still waits is forgotten.
 *  These count for the figure that is being built. On one that stood still beside another figure the press only wakes it, and it plays */
let want: { o: One; what: string; turns: number; said: string } | null = null;
function press(e: Event) {
  const b = (e.target as Element).closest?.<HTMLElement>('button, input'), o = of(b?.closest('figure')); if (!b || !o || b.closest('figcaption')) return;
  const past = want?.o === o ? want : null; if (o.stop && !past) { want = null; return; } e.preventDefault(); e.stopImmediatePropagation();
  const w = b.dataset.act === 'play' ? { o, what: past?.what ?? '', turns: !live || live === o ? (past?.turns ?? 0) + 1 : 0, said: b.textContent!.trim() } : { o, what: knob(b), turns: 0, said: '' }; want = w; if (live !== o) wake(o);
  const go = (n: number) => {
    if (want !== w) return; if (live !== o || n > 2000) { want = null; return; } if (!o.fig.classList.contains('is-ready')) { setTimeout(go, 16, n + 1); return; }
    want = null; if (w.what) o.fig.querySelector<HTMLElement>(w.what)?.click(); const play = o.fig.querySelector<HTMLElement>('[data-act=play]'); for (let i = 0; i < w.turns; i++) if (i || play?.textContent?.trim() === w.said) play?.click();
  }; go(0);
}

function join(list: HTMLElement[], load: Load) {
  if (!end) { // the first figures of this page
    const on = { signal: (end = new AbortController()).signal };
    eye = new IntersectionObserver((l) => { for (const e of l) { const o = of(e.target); if (o) o.px = e.intersectionRect.height; } soon(); }, { threshold: Array.from({ length: 41 }, (_, i) => i / 40) });
    far = new IntersectionObserver((l) => { for (const e of l) { const o = of(e.target); if (o) o.near = e.isIntersecting; } soon(); }, { rootMargin: `${NEAR}px 0px` });
    addEventListener('scroll', soon, { passive: true, ...on }); document.addEventListener('fullscreenchange', soon, on); document.addEventListener('click', press, { capture: true, ...on });
    document.addEventListener('astro:before-swap', () => { end!.abort(); end = null; eye.disconnect(); far.disconnect(); clearTimeout(rest); clearTimeout(later); turn += 1; for (const o of all) o.stop?.(); all = []; live = null; }, { once: true });
  }
  for (const fig of list) { all.push({ fig, blank: fig.cloneNode(true) as HTMLElement, load, stop: null, old: false, px: 0, near: false, ready: false }); eye.observe(fig); far.observe(fig); }
}

/** the figures of one kind on a page. selector: which ones; load: gets the code that brings one of them to life */
export function figures(selector: string, load: Load) {
  onPageLoad(() => {
    const list = [...document.querySelectorAll<HTMLElement>(selector)], one = list.filter((f) => f.closest('[data-one-live]')), free = list.filter((f) => !one.includes(f)); if (one.length) join(one, load); if (!free.length) return;
    let left = false, stop: Stop[] = []; load().then((mount) => { if (!left) stop = free.map(mount); }); document.addEventListener('astro:before-swap', () => { left = true; stop.forEach((f) => f()); }, { once: true });
  });
}
