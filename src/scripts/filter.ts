import { arrange } from './arrange';
import { scrollToEl } from './motion';

// Audience filter. Buttons with [data-audience] choose which project items ([data-audiences="a b"]) are shown, and in which order:
// data-places='{"robotics-cv": 2, "all": 5}' gives an item's place in each list (arrange.ts). Without JS every project stays visible.
// The choice is kept in the URL (?for=robotics-cv) so a filtered view can be linked.
export function initFilter() {
  const apply = (wanted: string, push: boolean) => {
    const id = arrange(document, wanted);
    document.documentElement.dataset.audience = id;
    // Remembered for the project pages (back and next links).
    try { if (id === 'all') sessionStorage.removeItem('yem.for'); else sessionStorage.setItem('yem.for', id); } catch { /* storage blocked */ }
    if (push) {
      const url = new URL(location.href);
      if (id === 'all') url.searchParams.delete('for'); else url.searchParams.set('for', id);
      // Keep the router's history state, or Back would skip this page.
      history.replaceState(history.state, '', url);
    }
    document.dispatchEvent(new CustomEvent('audiencechange', { detail: id }));
  };

  document.querySelectorAll<HTMLButtonElement>('button[data-audience]').forEach((b) => b.addEventListener('click', () => {
    apply(b.dataset.audience!, true);
    const target = b.dataset.scroll ? document.querySelector<HTMLElement>(b.dataset.scroll) : null;
    if (target) scrollToEl(target);
  }));
  apply(new URLSearchParams(location.search).get('for') ?? 'all', false);
}
