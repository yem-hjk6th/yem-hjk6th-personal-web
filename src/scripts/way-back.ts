// The way back to the work list, on every page (Base.astro).
import { arrange } from './arrange';

// The home page is laid out before the client router shows it, because the router moves it to the place the visitor left at once.
document.addEventListener('astro:before-swap', (e) => arrange(e.newDocument, e.to.searchParams.get('for') ?? 'all'));

// "Back to all projects" (a[data-back]) goes back to that place when the visitor came from the home page, also over other projects in between.
// Each entry of the history keeps the number of the home entry it was reached from (`home`, beside the router's own `index`). A project opened
// directly, from a mail or in a new tab, has none: there the link leads to the list, as it does without JavaScript.
let home: number | undefined;
const keep = () => { const s = history.state; if (s && s.home === undefined && home !== undefined && s.index > home) history.replaceState({ ...s, home }, ''); };
document.addEventListener('astro:page-load', () => {
  const s = history.state;
  if (location.pathname === '/') home = s?.index;
  else if (s?.home !== undefined) home = s.home; // an entry seen before: Back, Forward, a reload
  else if (s && home !== undefined && s.index <= home) home = undefined; // that home entry lies ahead of this one
  keep();
});
document.addEventListener('click', (e) => {
  setTimeout(keep); // a link to a section of the page makes an entry too
  const s = history.state;
  if (!(e.target as Element).closest?.('a[data-back]') || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  if (!s || home === undefined || s.index <= home) return;
  e.preventDefault(); history.go(home - s.index);
}, true); // before the router's own listener
