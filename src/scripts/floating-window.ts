// Floating window opened from the hero name and from the button about depth.
//
// Native <dialog> with showModal(): the picture gets the focus, so the arrow keys work at once, the rest of
// the page is inert, and Esc closes it. On close, focus returns to the element that opened it.
// While open, page scrolling (and Lenis) is stopped. On desktop (wide screen,
// fine pointer) the window can be dragged by its title bar; on phones it stays
// centred. The body holds the spotlight reveal (components/SpotlightReveal.astro),
// which runs only while the window is open.
import { setScrollLocked } from './motion';

const canDrag = () => window.matchMedia('(min-width: 48rem) and (pointer: fine)').matches;

export function initFloatingWindow(triggers: HTMLElement[], dialog: HTMLDialogElement | null) {
  if (!triggers.length || !dialog || typeof dialog.showModal !== 'function') return;
  let opener = triggers[0];
  const bar = dialog.querySelector<HTMLElement>('[data-drag]');

  const open = (from: HTMLElement) => {
    opener = from;
    // Re-centre each time it opens.
    dialog.style.left = ''; dialog.style.top = ''; dialog.removeAttribute('data-moved');
    dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-spotlight]')?.focus({ preventScroll: true });
    setScrollLocked(true);
  };

  dialog.addEventListener('close', () => {
    setScrollLocked(false);
    opener.focus({ preventScroll: true });
  });
  dialog.querySelectorAll<HTMLElement>('[data-close]').forEach((b) => b.addEventListener('click', () => dialog.close()));
  // A click on the backdrop (outside the window box) closes it.
  dialog.addEventListener('click', (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside) dialog.close();
  });
  triggers.forEach((t) => t.addEventListener('click', () => open(t)));

  // Drag by the title bar (desktop only).
  if (bar) {
    let dx = 0, dy = 0, dragging = false;
    bar.addEventListener('pointerdown', (e) => {
      if (!canDrag() || (e.target as HTMLElement).closest('button')) return;
      const r = dialog.getBoundingClientRect();
      dx = e.clientX - r.left; dy = e.clientY - r.top; dragging = true;
      bar.setPointerCapture(e.pointerId);
      dialog.setAttribute('data-moved', '');
      dialog.style.left = `${r.left}px`; dialog.style.top = `${r.top}px`;
    });
    bar.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const r = dialog.getBoundingClientRect();
      const x = Math.min(window.innerWidth - r.width, Math.max(0, e.clientX - dx));
      const y = Math.min(window.innerHeight - 40, Math.max(0, e.clientY - dy));
      dialog.style.left = `${x}px`; dialog.style.top = `${y}px`;
    });
    const end = () => { dragging = false; };
    bar.addEventListener('pointerup', end);
    bar.addEventListener('pointercancel', end);
  }
}
