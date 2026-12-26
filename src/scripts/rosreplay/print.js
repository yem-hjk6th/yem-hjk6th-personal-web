// The recording of one print: every robot packet, camera picture, width reading and controller update, in seconds after the first packet.
import { loadPack, below } from '../printcell/pack.js';
import { createBridge } from './bridge.js';

const TYPES = { uint8: Uint8Array, uint16: Uint16Array, uint32: Uint32Array, int16: Int16Array };
export async function loadPrint(url, signal) {
  const { head, buf, at } = await loadPack(url, signal), raw = {}, info = {};
  for (const a of head.arrays) { raw[a.n] = new TYPES[a.ty](buf, at + a.at, a.len); info[a.n] = a; }
  const times = (n) => { const f = new Float64Array(raw[n].length); let v = info[n].first; raw[n].forEach((d, i) => { v += d; f[i] = v * info[n].unit; }); return f; };
  const reads = (n, t) => { let k = 0; const u = info[`${n}Done`].unit, seen = new Float64Array(raw[n].length), done = new Float64Array(raw[n].length), w = new Float32Array(raw[n].length); raw[n].forEach((v, i) => { k += raw[`${n}At`][i]; seen[i] = t[k]; done[i] = t[k] + raw[`${n}Done`][i] * u; w[i] = v / 1000; }); return { seen, done, w }; };
  const pk = times('pk'), cam = times('cam'), bore = times('bo'), up = Float64Array.from(raw.up, (v) => v * info.up.unit), sentAt = Float64Array.from(raw.ovAt, (i) => pk[i]);
  const lines = []; raw.line.forEach((n, i) => { if (!n) return; const l = lines[lines.length - 1]; if (l?.n === n) l.b = up[i]; else lines.push({ n, a: up[i], b: up[i] }); });
  const same = new Uint16Array(up.length); up.forEach((_, i) => { same[i] = (same[i - 1] ?? 0) + (raw.lab[i] === raw.port[i] ? 1 : 0); }); // commands up to this one that are equal in the print and in the port
  const camW = reads('cw', cam), boreW = reads('bw', bore), blocks = []; // stretches where a camera can read the bead
  for (const t of [...camW.done, ...boreW.done].sort((a, b) => a - b)) { const l = blocks[blocks.length - 1]; if (l && t - l[1] < 0.6) l[1] = t; else blocks.push([t, t]); }
  const P = {
    head, pk, cam, bore, up, lab: raw.lab, port: raw.port, same, state: raw.state, lines, blocks, camW, boreW, sentAt, sent: raw.ov, end: head.end, x: raw.x, y: raw.y,
    pictures: head.pictures.list.map((p) => ({ ...p, t: cam[p.i] })),
    sentTo: (t) => raw.ov[below(sentAt, t)], ipoc: (i) => head.ipoc + 4 * i,
    /** What the bridge sends when the controller is silent from t0 for `gap` seconds, for the packets between a and b. */
    silence(a, b, t0, gap) {
      const rule = createBridge(head.rule), i0 = below(pk, a), out = []; let v0 = -1;
      for (let i = i0; pk[i] <= b; i++) { const t = pk[i], dead = t >= t0 && t < t0 + gap, life = dead ? t0 - 0.001 : t - (t % 0.05); const [v, silent] = rule(t, life, P.sentTo(t)); if (v !== v0) out.push([t, v, silent]); v0 = v; }
      return out;
    },
  };
  return P;
}
