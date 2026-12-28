// The list of sections beside a project page: it marks the section being read, and a list with no room for all its entries follows the reader.
import { onPageLoad } from './lifecycle';

onPageLoad(() => {
  const side = document.querySelector<HTMLElement>('.side-inner');
  const list = side?.querySelector<HTMLElement>('.toc-side');
  if (!side || !list) return;
  const links = new Map([...list.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')].map((a) => [decodeURIComponent(a.hash.slice(1)), a]));
  const sections = [...document.querySelectorAll<HTMLElement>('.chapter, .content > section')]; // the parts inside a section belong to its entry
  const entry = (s?: HTMLElement) => links.get(s?.dataset.entry ?? s?.id ?? '');
  const first = sections.findIndex(entry);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const passive = { signal: off.signal, passive: true };
  let held = links.get(decodeURIComponent(location.hash.slice(1))); // a chosen section stays marked until the reader moves on
  let place: HTMLAnchorElement | 'above' | 'after' = 'above';
  let asked = 0;

  const edge = () => { for (const box of [list, side]) box.classList.toggle('has-more', box.scrollHeight - box.clientHeight - box.scrollTop > 2); };
  const roll = (box: HTMLElement, y: number) => box.scrollTo({ top: Math.max(0, Math.min(box.scrollHeight - box.clientHeight, y)), behavior: calm.matches ? 'auto' : 'smooth' });
  const look = () => {
    asked = 0;
    const line = Math.min(160, innerHeight * .2);
    let at = -1;
    sections.forEach((s, i) => { if (s.getBoundingClientRect().top <= line) at = i; });
    const next = held ?? entry(sections[at]) ?? (at < first ? 'above' : 'after');
    if (next !== place) {
      if (typeof place !== 'string') place.removeAttribute('aria-current');
      if (typeof next !== 'string') next.setAttribute('aria-current', 'true');
      place = next;
      if (next === 'above') { roll(list, 0); roll(side, 0); }
      else if (typeof next !== 'string') {
        roll(list, next.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop - list.clientHeight * .6);
        roll(side, side.scrollHeight); // a very low window: the whole column moves until the list is seen
      }
    }
    edge();
  };
  const ask = () => { asked ||= requestAnimationFrame(look); };
  addEventListener('scroll', ask, passive);
  addEventListener('resize', ask, passive);
  for (const box of [list, side]) box.addEventListener('scroll', edge, passive);
  for (const type of ['wheel', 'touchmove', 'keydown', 'pointerdown']) addEventListener(type, () => { held = undefined; }, { ...passive, capture: true });
  links.forEach((a) => a.addEventListener('click', () => { held = a; ask(); }, { signal: off.signal }));
  document.addEventListener('astro:before-swap', () => { off.abort(); cancelAnimationFrame(asked); }, { once: true });
  look();
});
