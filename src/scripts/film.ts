// The short films of the home page. The button is a plain link to the file; with JavaScript it opens the film in a window over the page.
import { setScrollLocked } from './motion';

export function initFilms(win: HTMLDialogElement | null) {
  const links = document.querySelectorAll<HTMLAnchorElement>('a[data-film]'), video = win?.querySelector('video'), title = win?.querySelector('h2');
  if (!win || !video || !title || !links.length || typeof win.showModal !== 'function') return;
  const off = new AbortController(), o = { signal: off.signal };
  let opener: HTMLAnchorElement | null = null;
  links.forEach((a) => a.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return; // a new tab was asked for
    e.preventDefault(); opener = a;
    const tall = matchMedia('(max-width: 40rem) and (orientation: portrait)').matches ? a.dataset.narrow : undefined; // an upright phone gets the upright film
    win.classList.toggle('is-tall', !!tall); title.textContent = a.dataset.film!; video.src = tall ?? a.getAttribute('href')!;
    const byKey = a.matches(':focus-visible'); // asked before the window takes the focus: Safari would draw the ring around the film after a tap or a mouse click, too
    win.showModal(); setScrollLocked(true); video.focus({ preventScroll: true, focusVisible: byKey }); video.play().catch(() => { /* the visitor presses play */ });
  }, o));
  win.addEventListener('close', () => { video.pause(); video.removeAttribute('src'); video.load(); setScrollLocked(false); opener?.focus({ preventScroll: true }); }, o);
  win.addEventListener('click', (e) => { if (e.target === win || (e.target as HTMLElement).closest('[data-close]')) win.close(); }, o); // the button, or beside the film
  document.addEventListener('astro:before-swap', () => { if (win.open) win.close(); off.abort(); }, { once: true });
}
