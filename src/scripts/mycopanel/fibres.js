// Felt drawn once at start: thousands of curved strokes on a tile that repeats without a seam.
// Red: matted fibres seen from above. Green: the order in which such fibres appear (bright first), so that a rising threshold lays one after the other.
// Blue and alpha: the same for fibres that run mostly in one direction (up, along y). A second texture holds the slopes of both reliefs.
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three';
import { seeded } from './field.js';

export const TILE_MM = 26;
export async function fibreTexture(size, rest) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d', { willReadFrequently: true }), out = new Uint8Array(size * size * 4), k = size / 1024; x.lineCap = 'round';
  const strokes = async (seed, n, aim, spread, long, wide, paint) => {
    const r = seeded(seed), g = () => (r() + r() + r() - 1.5) * 1.2;
    for (let i = 0; i < n; i++) {
      if (i % 300 === 299) { x.getImageData(0, 0, 1, 1); await rest(); } // the canvas paints when it is read: now, not all at the end
      const a0 = spread > 3 ? r() * 6.2832 : aim + g() * spread, L = (long[0] + r() * r() * (long[1] - long[0])) * k, w = (wide[0] + r() * r() * (wide[1] - wide[0])) * k, px = r() * size, py = r() * size, b = g() * 0.8, b2 = g() * 0.8, p = [[px, py]]; let a = a0 - b * 0.5;
      for (let j = 0; j < 4; j++) { a += (b + b2 * (j - 1.5) * 0.7) / 4; const q = p[j]; p.push([q[0] + (Math.cos(a) * L) / 4, q[1] + (Math.sin(a) * L) / 4]); }
      const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), m = w + 3, X = [0], Y = [0]; if (Math.min(...xs) < m) X.push(size); if (Math.max(...xs) > size - m) X.push(-size); if (Math.min(...ys) < m) Y.push(size); if (Math.max(...ys) > size - m) Y.push(-size);
      for (const dx of X) for (const dy of Y) { x.beginPath(); x.moveTo(p[0][0] + dx, p[0][1] + dy); x.quadraticCurveTo(p[1][0] + dx, p[1][1] + dy, p[2][0] + dx, p[2][1] + dy); x.quadraticCurveTo(p[3][0] + dx, p[3][1] + dy, p[4][0] + dx, p[4][1] + dy); paint(i / n, w, r); }
    }
  };
  const grab = (ch) => { const d = x.getImageData(0, 0, size, size).data; for (let i = 0; i < size * size; i++) out[i * 4 + ch] = d[i * 4]; }, clear = () => { x.globalCompositeOperation = 'source-over'; x.fillStyle = '#000'; x.fillRect(0, 0, size, size); };
  const relief = (u, w, r) => { x.strokeStyle = 'rgba(0,0,0,.30)'; x.lineWidth = w + 3.4 * k; x.stroke(); const v = Math.round(255 * Math.min(1, 0.22 + 0.66 * u + 0.2 * (r() - 0.5))); x.strokeStyle = `rgb(${v},${v},${v})`; x.lineWidth = w; x.stroke(); };
  const rank = (_u, w, r) => { const v = 1 + Math.floor(r() * 254); x.strokeStyle = `rgb(${v},${v},${v})`; x.lineWidth = w; x.stroke(); };
  clear(); await strokes(3, 3600, 0, 9, [70, 330], [2.4, 6.5], relief); grab(0); await rest();
  clear(); x.globalCompositeOperation = 'lighten'; await strokes(4, 3400, 0, 9, [90, 420], [2.6, 6], rank); grab(1); await rest();
  clear(); await strokes(5, 3400, Math.PI / 2, 0.42, [110, 420], [2.4, 7], relief); grab(2); await rest();
  clear(); x.globalCompositeOperation = 'lighten'; await strokes(6, 3200, Math.PI / 2, 0.46, [120, 520], [2.6, 6.5], rank); grab(3); await rest();
  // slopes of the two reliefs over 0.08 mm, in x and y
  const s = new Uint8Array(size * size * 4), w = size - 1, n1 = Math.max(1, Math.round(k)), n2 = Math.max(1, Math.round(2 * k));
  for (let j = 0; j < size; j++) { if (j % 128 === 127) await rest(); for (let i = 0; i < size; i++) { const o = (j * size + i) * 4, r = (j * size + ((i + n2) & w)) * 4, l = (j * size + ((i - n1) & w)) * 4, u = (((j + n2) & w) * size + i) * 4, d = (((j - n1) & w) * size + i) * 4; s[o] = 128 + (out[r] - out[l]) / 2; s[o + 1] = 128 + (out[u] - out[d]) / 2; s[o + 2] = 128 + (out[r + 2] - out[l + 2]) / 2; s[o + 3] = 128 + (out[u + 2] - out[d + 2]) / 2; } }
  const make = (data, sharp) => { const t = new DataTexture(data, size, size, RGBAFormat); t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = sharp; t.needsUpdate = true; return t; };
  return { felt: make(out, 4), slope: make(s, 1) };
}
