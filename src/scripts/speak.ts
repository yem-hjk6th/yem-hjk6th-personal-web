// Screen readers: the text of a step is spoken when the visitor chose the step (its button, the slider) and not when the figure goes on by itself.
// The visible text is no live region, since many figures play on after a choice. A hidden line in the figure says it once and is emptied again.
import { onPageLoad } from './lifecycle';

onPageLoad(() => document.querySelectorAll<HTMLElement>('figure [data-out="note"]').forEach((note) => {
  const fig = note.closest('figure')!; if (fig.querySelector('[data-out="read"][aria-live]')) return; // it has such a line already
  const voice = document.createElement('p'); voice.className = 'sr-only'; voice.setAttribute('aria-live', 'polite'); fig.append(voice);
  let before = '', until = 0, timer = 0;
  const chose = (e: Event) => {
    const b = (e.target as Element).closest(e.type === 'input' ? 'input[type="range"]' : 'button:not(.fs-btn, [data-act="play"], [data-act="full"], [data-act="rate"])');
    if (b?.closest('figure') === fig) { before = note.textContent!; until = performance.now() + 3000; } // some texts wait until the camera has arrived
  };
  fig.addEventListener('click', chose, true); fig.addEventListener('input', chose, true);
  new MutationObserver(() => {
    if (performance.now() > until || note.textContent === before) return;
    until = 0; clearTimeout(timer); timer = window.setTimeout(() => { voice.textContent = note.textContent; timer = window.setTimeout(() => { voice.textContent = ''; }, 4000); }, 250);
  }).observe(note, { childList: true, characterData: true, subtree: true });
}));
