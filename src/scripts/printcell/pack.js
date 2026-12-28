// Small binary files: uint32 header length, JSON header, then little-endian arrays; the whole file may be gzipped.
export async function loadPack(url, signal) {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  let b = await r.arrayBuffer();
  const h = new Uint8Array(b, 0, 2);
  if (h[0] === 0x1f && h[1] === 0x8b) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const n = new DataView(b).getUint32(0, true);
  return { head: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), buf: b, at: 4 + n };
}

/** A short break between two pieces of a figure's start: the page answers in between. */
export const rest = () => new Promise((r) => { setTimeout(r); });

// Arrays are int16 differences, stored column by column: -> { name: [Float32Array per column] }
export function readArrays({ head, buf, at }) {
  const out = {};
  for (const a of head.arrays) {
    const src = new Int16Array(buf, at + a.at, a.len * a.dim), cols = [];
    for (let c = 0; c < a.dim; c++) {
      const f = new Float32Array(a.len); let v = 0;
      for (let i = 0; i < a.len; i++) { v = ((v + src[c * a.len + i]) << 16) >> 16; f[i] = v * a.s + a.o; }
      cols.push(f);
    }
    out[a.n] = cols;
  }
  return out;
}

// index of the last entry <= x in a rising array
export function below(arr, x) {
  let a = 0, b = arr.length - 1;
  while (a < b) { const m = (a + b + 1) >> 1; if (arr[m] <= x) a = m; else b = m - 1; }
  return a;
}
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, u) => a + (b - a) * u;
export const smooth = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
