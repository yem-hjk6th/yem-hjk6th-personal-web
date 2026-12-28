// The Tab key reaches the controls of a live figure before the figure has come near and loaded: the focus brings the figure
// on screen, and that loads it. Groups of controls carry `data-keys`. They stay hidden until the first press of Tab, so a page
// without JavaScript or a browser without WebGL never offers the controls of a figure that cannot start.
//   data-keys          the figure needs WebGL
//   data-keys="2d"     it draws in a plain canvas
//   data-keys="shown"  always in view (the tabs of the camera mounts): their buttons have tabindex="-1" until then
let works: boolean | undefined; // asked once per visit
const webgl = () => {
  if (works === undefined) { const gl = document.createElement('canvas').getContext('webgl2'); works = !!gl; gl?.getExtension('WEBGL_lose_context')?.loseContext(); }
  return works;
};

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab') return;
  document.querySelectorAll<HTMLElement>('figure:not(.is-wait, .is-off, .is-still) [data-keys]').forEach((g) => {
    if (g.dataset.keys !== '2d' && !webgl()) return;
    g.closest('figure')!.classList.add('is-wait');
    if (g.dataset.keys === 'shown') g.querySelectorAll('button').forEach((b) => b.removeAttribute('tabindex'));
  });
}, true);

// A figure that is still loading has nothing to control yet.
for (const type of ['click', 'input', 'change']) document.addEventListener(type, (e) => {
  const f = (e.target as Element).closest?.('[data-keys]')?.closest('figure');
  if (f?.matches('.is-wait:not(.is-live, .has-film)')) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);
