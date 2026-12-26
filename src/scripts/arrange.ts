// The work list of the home page as its visitor left it: list or grid, the audience (?for=) with its own order, the line that counts, and the
// room for the drawing beside the list. All of this changes the height of the page, so it is laid out before the page is moved to the place
// the visitor left: in a page that the client router brings, before it is shown (way-back.ts); on a full load, by a copy of this function that
// stands in the page right behind the list (Home.astro). For that copy the function uses nothing from outside itself.
//   audience  which projects; nothing: as it is
//   layout    'list' or 'grid'; nothing: as this browser remembers it (view-toggle.ts), else as it is
// Returns the audience shown ('all' for an unknown one).
export function arrange(doc: Document, audience?: string, layout?: string | null) {
  const work = doc.querySelector<HTMLElement>('#work'), list = work?.querySelector<HTMLElement>('.layers');
  if (!work || !list) return 'all';
  const all = (s: string) => [...doc.querySelectorAll<HTMLElement>(s)], press = (b: HTMLElement, on: boolean) => b.setAttribute('aria-pressed', String(on));

  if (!layout) try { layout = localStorage.getItem('yem-work-layout'); } catch { /* storage blocked */ }
  if (layout) work.dataset.layout = layout === 'grid' ? 'grid' : 'list';
  all('#work [data-view-toggle]').forEach((g) => { g.hidden = false; }); // without JavaScript there is no choice and it stays hidden
  all('#work button[data-view]').forEach((b) => press(b, b.dataset.view === work.dataset.layout));

  const buttons = all('button[data-audience]'), items = all('#work [data-audiences]');
  audience ??= buttons.find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.audience;
  const chosen = buttons.find((b) => b.dataset.audience === audience), id = chosen?.dataset.audience ?? 'all';
  const at = (el: HTMLElement) => { const p = JSON.parse(el.dataset.places!); return p[id] ?? 1000 + p.all; };
  items.forEach((el) => { el.hidden = id !== 'all' && !el.dataset.audiences!.split(' ').includes(id); });
  const next = [...items].sort((a, b) => at(a) - at(b)), shown = items.filter((el) => !el.hidden).length;
  if (next.some((el, i) => el !== list.children[i])) list.append(...next);
  buttons.forEach((b) => press(b, b.dataset.audience === id));
  const status = work.querySelector('[data-filter-status]'), words = id === 'all' ? `Showing all ${shown} projects` : `Showing ${shown} projects for ${chosen!.dataset.label}`;
  if (status && status.textContent !== words) status.textContent = words;

  if (!work.querySelector('.strand-stage')) { // strand.js draws here
    const stage = doc.createElement('div'); stage.className = 'strand-stage'; stage.setAttribute('aria-hidden', 'true'); stage.append(doc.createElement('canvas'));
    list.before(stage); work.classList.add('has-strand');
  }
  return id;
}
