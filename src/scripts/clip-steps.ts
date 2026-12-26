// A clip that names its steps only with a small number in its corner: the line of the list below that belongs to the picture stands out while the
// clip runs, the others step back. Before the first play the whole list reads as text.
import { onPageLoad } from './lifecycle';

const STARTS: Record<string, number[]> = { // seconds at which the number in the file changes
  'lanling_massing_v3.mp4': [0, 2.56, 4.54, 6.54, 8.98],
};

onPageLoad(() => document.querySelectorAll<HTMLElement>('.clipfig').forEach((fig) => {
  const v = fig.querySelector('video'), lines = fig.querySelectorAll('ol.steps > li'), starts = STARTS[v?.getAttribute('src')?.split('/').pop() ?? ''];
  if (!v || !starts || lines.length !== starts.length) return;
  let now = -1;
  const tell = () => {
    const k = v.paused && !v.currentTime ? -1 : starts.findLastIndex((s) => s <= v.currentTime); if (k === now) return;
    now = k; lines.forEach((li, i) => { if (i === k) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
  };
  for (const type of ['timeupdate', 'seeking', 'playing']) v.addEventListener(type, tell);
}));
