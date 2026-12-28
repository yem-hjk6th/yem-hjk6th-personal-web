// Several 3D figures share a page. When the browser takes a graphics context away (phones short of memory do), the still picture stands in, with the
// words and numbers it came with and without the controls; when the context is given back, the scene is built again and goes on where it was.
/** own: selector of the words on and beside the picture that the script changes */
export function onContext(canvas, fig, signal, drop, load, own) {
  const served = own ? [...fig.querySelectorAll(own)].flatMap((e) => [e, ...e.querySelectorAll('*')]).map((e) => [e, e.className, e.style.cssText, e.childElementCount ? null : e.textContent]) : [];
  let gone = false; canvas.dataset.own = ''; // printcell/stage.js leaves it to this one
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (gone || !fig.classList.contains('is-ready')) return; gone = true; fig.classList.remove('is-live', 'is-ready'); drop(); served.forEach(([o, name, style, text]) => { o.className = name; o.style.cssText = style; if (text !== null) o.textContent = text; }); }, { signal });
  canvas.addEventListener('webglcontextrestored', () => { if (gone) setTimeout(() => { gone = false; if (!signal.aborted) load(); }, 60); }, { signal });
}
