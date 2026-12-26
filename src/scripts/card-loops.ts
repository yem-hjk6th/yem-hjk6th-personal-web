// Work cards that move (grid layout only: the list has its own drawings): a short film of the project's live figure plays over the card's picture.
// The film begins with that same picture, so nothing jumps when it starts.
// Mouse or keyboard focus: the card pointed at plays until it is left.
// Touch: the card in the middle of the screen plays once (five seconds) and ends on its picture.
// No films with reduced motion or a data saver; a film is fetched only when its card plays.
import { prefersReduced } from './motion';

const FADE = 280; // ms, as in Home.astro (.card-film)

export function initCardLoops(section: HTMLElement | null) {
  const cards = [...(section?.querySelectorAll<HTMLElement>('[data-loop]') ?? [])];
  const net = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (!section || !cards.length || net?.saveData) return;
  const ac = new AbortController(), on = { signal: ac.signal };
  let live: { card: HTMLElement; film: HTMLVideoElement } | null = null;

  function stop(now = false) {
    if (!live) return;
    const { film } = live;
    live = null;
    film.classList.remove('is-on');
    const clear = () => { film.pause(); film.removeAttribute('src'); film.load(); film.remove(); };
    if (now) clear(); else setTimeout(clear, FADE);
  }
  function start(card: HTMLElement, once = false) {
    if (live?.card === card || section!.dataset.layout !== 'grid' || prefersReduced()) return;
    stop();
    const film = document.createElement('video');
    Object.assign(film, { muted: true, playsInline: true, loop: !once, disablePictureInPicture: true, tabIndex: -1, src: card.dataset.loop });
    film.className = 'card-film';
    film.setAttribute('aria-hidden', 'true');
    const here = () => live?.film === film;
    film.addEventListener('playing', () => { if (here()) film.classList.add('is-on'); }, { once: true });
    film.addEventListener('ended', () => { if (here()) stop(); });
    film.addEventListener('error', () => { if (here()) stop(true); });
    live = { card, film };
    card.append(film);
    film.play().catch(() => { if (here()) stop(true); }); // autoplay refused: the picture stays
  }

  if (matchMedia('(hover: hover)').matches) {
    for (const card of cards) {
      const link = card.closest<HTMLElement>('a') ?? card;
      let rest = 0;
      link.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') rest = window.setTimeout(() => start(card), 90); }, on); // not for a pointer that only passes over
      link.addEventListener('pointerleave', () => { clearTimeout(rest); if (live?.card === card && document.activeElement !== link) stop(); }, on);
      link.addEventListener('focus', () => { if (link.matches(':focus-visible')) start(card); }, on);
      link.addEventListener('blur', () => { if (live?.card === card && !link.matches(':hover')) stop(); }, on);
    }
  } else {
    const middle = new Set<HTMLElement>();
    let rest = 0;
    const eye = new IntersectionObserver((list) => {
      for (const e of list) { const c = e.target as HTMLElement; if (e.isIntersecting) middle.add(c); else middle.delete(c); }
      if (live && !middle.has(live.card)) stop();
      clearTimeout(rest);
      rest = window.setTimeout(() => {
        if (document.hidden) return;
        const mid = innerHeight / 2, off = (c: HTMLElement) => { const b = c.getBoundingClientRect(); return Math.abs(b.top + b.height / 2 - mid); };
        const card = [...middle].sort((a, b) => off(a) - off(b))[0];
        if (card) start(card, true);
      }, 350); // only after the scroll has come to rest
    }, { rootMargin: '-38% 0px -38% 0px' });
    cards.forEach((c) => eye.observe(c));
    ac.signal.addEventListener('abort', () => { clearTimeout(rest); eye.disconnect(); });
  }
  section.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => stop(true), on));
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(true); }, on);
  document.addEventListener('astro:before-swap', () => { stop(true); ac.abort(); }, { once: true });
}
