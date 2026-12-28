// Long work of a live figure cut into short pieces.
/** A pause in which the page can draw and answer. */
export const rest = (ms = 0) => new Promise((go) => { setTimeout(go, ms); });
/** Runs a generator a few milliseconds at a time, so that the page stays quick while a large model is made. */
export async function inSlices(steps, ms = 6) {
  for (;;) { const end = performance.now() + ms; do { const r = steps.next(); if (r.done) return r.value; } while (performance.now() < end); await rest(); }
}
