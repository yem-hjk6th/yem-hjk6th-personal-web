// The last picture of a figure stays on top for a moment and fades, so that a cut (another camera, a new start) does not jump.
export function createGhost(canvas) {
  const g = document.createElement('canvas'), c = g.getContext('2d'); let left = 0, all = 1, held = false;
  g.setAttribute('aria-hidden', 'true'); Object.assign(g.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', display: 'none' }); canvas.after(g);
  return {
    /** call it right after a picture was drawn, in the same animation frame */
    take() { if (g.width !== canvas.width || g.height !== canvas.height) { g.width = canvas.width; g.height = canvas.height; } if (g.width) c.drawImage(canvas, 0, 0); held = true; },
    fade(seconds) { if (!held) return; held = false; left = all = seconds; g.style.opacity = '1'; g.style.display = 'block'; },
    step(dt) { if (left <= 0) return; left -= dt; const u = Math.max(0, left / all); g.style.opacity = String(u * u * (3 - 2 * u)); if (left <= 0) g.style.display = 'none'; },
    get on() { return left > 0; },
  };
}
