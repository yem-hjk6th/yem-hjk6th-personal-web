// A round that plays only once must not play below the fold: `now` is true while most of the picture is in view, or while it fills most of a low window.
export function inView(el, changed) {
  let now = false;
  const io = new IntersectionObserver((l) => { const e = l[l.length - 1], was = now; now = e.intersectionRatio > 0.65 || e.intersectionRect.height > innerHeight * 0.65; if (now !== was) changed?.(now); }, { threshold: Array.from({ length: 21 }, (_, i) => i / 20) });
  io.observe(el);
  return { get now() { return now; }, stop() { io.disconnect(); } };
}
