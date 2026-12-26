// One layer seen from above: the bead laid so far in clay, the next layer in gold.
const CLAY = '#C9785A', GHOST = 'rgba(201,120,90,.26)', GOLD = '#F2C14E', INK = '#F2F2F2', MUTED = '#C8C8C8';
export function createPlan(canvas, C) {
  const c = canvas.getContext('2d'), paths = []; let W = 0, H = 0, key = '';
  const reach = (() => { let m = 0; for (let i = 0; i < C.N; i++) m = Math.max(m, Math.abs(C.px[i]), Math.abs(C.py[i])); return m + 9; })();
  const path = (n) => paths[n] ??= (() => { const p = new Path2D(); for (let i = C.start[n]; i < C.start[n + 1]; i++) p[i === C.start[n] ? 'moveTo' : 'lineTo'](C.px[i], C.py[i]); return p; })();
  return {
    size(w, h, d) { W = w; H = h; canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); key = ''; },
    /** n: layer on the board (0-based), i: last node laid, tip: nozzle, turn: angle of the view, so that both pictures face the same way */
    draw(n, i, tip, turn, next = true) {
      const k = [n, i, turn.toFixed(3), next, tip[0].toFixed(1)].join(); if (k === key || !W) return; key = k;
      const d = canvas.width / W, z = (Math.min(W, H) / 2 / reach) * d; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, canvas.width, canvas.height); c.translate((W * d) / 2, (H * d) / 2); c.rotate(turn); c.scale(z, -z); c.lineJoin = c.lineCap = 'round';
      c.lineWidth = (1.1 * d) / z; c.strokeStyle = 'rgba(201,120,90,.42)'; for (let m = Math.max(0, n - 5); m < n; m++) c.stroke(path(m));
      c.lineWidth = 8.4; c.strokeStyle = GHOST; c.stroke(path(n));
      c.strokeStyle = CLAY; c.beginPath(); for (let j = C.start[n]; j <= i; j++) c[j === C.start[n] ? 'moveTo' : 'lineTo'](C.px[j], C.py[j]); if (i < C.start[n + 1] - 1) c.lineTo(tip[0], tip[1]); c.stroke();
      if (next && n + 1 < C.L) { c.lineWidth = (2.1 * d) / z; c.strokeStyle = GOLD; c.stroke(path(n + 1)); }
      if (i < C.start[n + 1] - 1) { c.lineWidth = (2 * d) / z; c.strokeStyle = '#000'; c.fillStyle = INK; c.beginPath(); c.arc(tip[0], tip[1], 5.6, 0, 7); c.fill(); c.stroke(); }
    },
    MUTED,
  };
}
