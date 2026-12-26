// Several 3D figures share a page. When the browser takes a graphics context away (phones short of memory do), the still picture stands in;
// when the context is given back, the scene is built again.
export function onContext(canvas, fig, signal, drop, load) {
  let gone = false;
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (gone || !fig.classList.contains('is-ready')) return; gone = true; fig.classList.remove('is-ready'); drop(); }, { signal });
  canvas.addEventListener('webglcontextrestored', () => { if (gone) setTimeout(() => { gone = false; if (!signal.aborted) load(); }, 60); }, { signal });
}
