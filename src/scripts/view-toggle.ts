// Work index layout: list (default) or grid. The choice is remembered in this browser only (read by arrange.ts, which also lays the page out
// before this script runs). Without JavaScript the buttons stay hidden and the list shows.
import { arrange } from './arrange';

export function initViewToggle(section: HTMLElement | null) {
  section?.querySelectorAll<HTMLButtonElement>('button[data-view]').forEach((b) => b.addEventListener('click', () => {
    arrange(document, undefined, b.dataset.view);
    try { localStorage.setItem('yem-work-layout', b.dataset.view!); } catch { /* not remembered */ }
  }));
}
