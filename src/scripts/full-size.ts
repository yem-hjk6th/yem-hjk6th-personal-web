// "Open full size" under a drawing or picture (StoryFigure.astro): a window over the page, like the films of the home page, so that the page keeps
// its place. The picture first fills the window; a click or tap on it (or Zoom in) shows it in its own size, where the small letters can be read,
// with the point under the finger staying there. The link itself leads to the file, for a new tab and without JavaScript.
import { onPageLoad } from './lifecycle';

let win: HTMLDialogElement, title: HTMLElement, zoom: HTMLButtonElement, area: HTMLElement, img: HTMLImageElement, opener: HTMLElement, large = false;
const size = () => [Number(img.getAttribute('width')), Number(img.getAttribute('height'))];

function show(big: boolean, x = area.clientWidth / 2, y = area.clientHeight / 2) { // x, y: the point of the window that stays in place
  const [w, h] = size(), fit = Math.min(1, area.clientWidth / w, area.clientHeight / h), k = big ? 1 : fit;
  const a = area.getBoundingClientRect(), p = img.getBoundingClientRect(), u = (a.left + x - p.left) / (p.width || 1), v = (a.top + y - p.top) / (p.height || 1);
  large = big && fit < 1; img.style.width = `${w * k}px`; img.style.height = `${h * k}px`; area.scrollTo(u * w * k - x, v * h * k - y);
  win.dataset.zoom = fit === 1 ? 'none' : large ? 'out' : 'in'; zoom.hidden = fit === 1; zoom.textContent = large ? 'Zoom out' : 'Zoom in';
}

function build() {
  win = document.createElement('dialog'); win.className = 'pic-win'; win.setAttribute('aria-labelledby', 'pic-title');
  win.innerHTML = '<div class="pic-bar"><h2 id="pic-title"></h2><button type="button" class="pic-zoom"></button><button type="button" class="pic-close"><span aria-hidden="true">×</span><span class="sr-only">Close picture</span></button></div><div class="pic-area" tabindex="0" role="group" aria-labelledby="pic-title"></div>';
  title = win.querySelector('h2')!; zoom = win.querySelector('.pic-zoom')!; area = win.querySelector('.pic-area')!; document.body.append(win);
  win.addEventListener('click', (e) => {
    const t = e.target as Element, r = area.getBoundingClientRect();
    if (t === img) { if (!zoom.hidden) show(!large, e.clientX - r.left, e.clientY - r.top); } else if (t === zoom) { show(!large); if (large) area.focus({ preventScroll: true }); } // the arrow keys move it now
    else if (t === win || t === area || t.closest('.pic-close')) win.close(); // the button, or beside the picture
  });
  win.addEventListener('close', () => { area.replaceChildren(); opener.focus({ preventScroll: true }); });
  new ResizeObserver(() => { if (win.open && !large) show(false); }).observe(area);
}

document.addEventListener('click', (e) => {
  const a = (e.target as Element).closest<HTMLAnchorElement>('a.full'), from = a?.closest('figure')?.querySelector('img');
  if (!a || !from || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || !window.HTMLDialogElement) return;
  e.preventDefault(); if (!win?.isConnected) build(); opener = a;
  title.textContent = a.closest('section')?.querySelector('h2, h3')?.textContent ?? 'Picture';
  img = document.createElement('img'); img.alt = from.alt; for (const k of ['width', 'height']) img.setAttribute(k, from.getAttribute(k)!);
  const [w, h] = size(), same = Math.abs((from.naturalWidth * h) / (from.naturalHeight * w) - 1) < 0.02; // a phone may show another version of the drawing
  img.style.backgroundImage = `url("${same ? from.currentSrc : from.getAttribute('src')}")`; img.src = a.href; area.replaceChildren(img); // what the page shows already stands there until the file has come
  win.showModal(); show(false); (zoom.hidden ? win.querySelector<HTMLElement>('.pic-close')! : zoom).focus({ preventScroll: true });
}, true); // before the router, which would open the file

onPageLoad(() => document.querySelectorAll('a.full').forEach((a) => a.setAttribute('aria-haspopup', 'dialog')));
document.addEventListener('astro:before-swap', () => { if (win?.open) win.close(); });
