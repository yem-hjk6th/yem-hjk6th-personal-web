// The corner of the building with the showcase stair, part by part: two merged meshes, one for everything solid and one for glass (build.js), and one draw call
// for all layers (skin.js). It stands in the scene of the building (scene.js) and is loaded when the film is about to pull it out.
import { Group, Mesh, Vector3 } from 'three';
import { clamp, smooth } from '../printcell/pack.js';
import { OUT, PLACE } from './building.js';
import { place } from './corner-film.js';
import { BACK, BY, EDGE, ease, FT, LAYERS, layCorner } from './corner-parts.js';
import { GROUPS } from './groups.js';
import { createSkin } from './skin.js';
import { letters, sign } from './words.js';
import { inSlices, rest } from '../slices.js';
import { CORNER, SEATED } from './steps.js';

const N = LAYERS.length;
const LAMPS = /* glsl */ `
vec3 lamps(vec3 p, vec3 n) { // the light of the mixing bar on its two floors, as in the building
  return uBar < .002 || p.z < 297. || p.z > 612. ? vec3(0.) : vec3(1., .66, .33) * uBar * smoothstep(-75., 10., p.x) * smoothstep(-60., -8., p.y) * (.05 + .05 * abs(n.z));
}`;
const go = ([at, d], t) => { const u = clamp((t - at) / d); return u * u * u * (u * (6 * u - 15) + 10); };
/** How far the corner stands outside the building (0..1). */
export const outside = (t) => go(CORNER.out, t) - go(CORNER.home, t);

export async function createCorner() {
  const bay = await inSlices(layCorner()), kit = createSkin({ n: N, lamps: LAMPS, at: [EDGE * FT, BACK * FT], foot: true }), { u, way, put, geometry, skin, glass, depth } = kit; await rest();
  const solid = geometry(bay.solid); await rest(); const clear = geometry(bay.clear), group = new Group(), add = (g, m, order) => { const o = new Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; group.add(o); return o; };
  const body = add(solid, skin(0, false), 0); body.castShadow = body.receiveShadow = true; body.customDepthMaterial = depth(); add(clear, glass(), 7);
  const veil = add(solid, skin(1, false, { colorWrite: false, transparent: true }), 3), pale = add(solid, skin(1, false, { transparent: true, depthWrite: false }), 4); // layers that step back: depth first, so that only their outside shows
  const ink = await letters(['1', '× 4'], 8), count = ['1', '× 4'].map((w) => { const o = sign(ink, w, 0xf1f0ec); group.add(o); return o; }); // the unit is counted
  const p3 = {}, V = new Vector3(), goldBy = new Float32Array(N), open = Object.fromEntries(Object.entries(GROUPS).map(([g, { by }]) => { const keys = Object.keys(by).sort((a, b) => Math.hypot(...by[a]) - Math.hypot(...by[b])); return [g, Object.fromEntries(keys.map((k, i) => [k, i / keys.length]))]; }));
  const part = (g, k, a) => ease(clamp(a * 1.5 - 0.5 * (1 - open[g][k]))); // the outer layers of a group set off first
  const away = (g, l) => (g === 'stair' && (l.group === 'facade' || l.group === 'roof') ? 0 : 0.085); // what the stair does not need
  const box = [0, 1].map((s) => [0, 1, 2].map((k) => bay.pieces.reduce((a, p) => (s ? Math.max(a, p.hi[k]) : Math.min(a, p.lo[k])), s ? -Infinity : Infinity))); // the whole corner, closed
  return {
    group, bay, box, groups: GROUPS, weight: Object.fromEntries(['whole', ...Object.keys(GROUPS)].map((m) => [m, m === 'whole' ? 1 : 0])),
    /** t: time of the film; w: how much each group (or the whole) has its way, look: how much of it is seen, open: how far a group is open; touched: number of the part that is pointed at */
    set(dt, { t, w = this.weight, look = w, open: a = 1, touched = 0, bar = 0 }) {
      const own = w.whole, o = outside(t); u.uOwn.value = own; u.uBar.value = bar * own; u.uFoot.value = -13.2 - 90 * (1 - own); // in the film the corner stands on its ground slab; its foundation belongs to a group of its own
      group.position.set((PLACE[0] + OUT[0] * o) * FT, (PLACE[1] + OUT[1] * o) * FT, 0);
      LAYERS.forEach((l, i) => {
        place(l, t, p3); const j = i * 4; way[j] = way[j + 1] = 0; way[j + 2] = p3.z * own; way[j + 3] = p3.q; let x = p3.u * own, y = p3.v * own, z = p3.up * own, see = (look.whole ?? 0) * p3.see;
        for (const g in GROUPS) { const k = w[g], by = GROUPS[g].by[l.key]; if (look[g]) see += look[g] * (by ? 1 : away(g, l)); if (!k || !by) continue; const s = part(g, l.key, a) * k; x += by[0] * s; y += by[1] * s; z += by[2] * s; }
        goldBy[i] = clamp(goldBy[i] + clamp((l.num === touched ? 1 : 0) - goldBy[i], -dt * 6, dt * 9)); put[j] = x; put[j + 1] = y; put[j + 2] = z; put[j + 3] = (see > 0.9985 ? 1 : see) + 2 * Math.round(goldBy[i] * 50);
      }); kit.sync(); u.uDusk.value = 0.75 * smooth((t - CORNER.evening[0]) / CORNER.evening[1]) * own; u.uMark.value = own * go(CORNER.marks, t) * (1 - go([CORNER.out[0] + CORNER.out[1] + 0.05, 0.4], t));
      count.forEach((c, i) => { const at = i ? SEATED - 0.15 : CORNER.unit[0], till = i ? CORNER.slides[0] + 0.2 : CORNER.copies[0], on = own > 0.99 && t > at && t < till; c.shows(on ? 1 : 0); if (on) c.lies([250, -330, -13], [1, 0, 0], [0, 1, 0], 330 * (1 - (1 - clamp((t - at) / 0.25)) ** 3)); }); veil.visible = pale.visible = own < 0.9995;
    },
    /** Place on the screen of a point given in the closed corner, on one layer. */
    project(k, q, camera, [w, h]) { const j = BY[k].i * 4, f = 1 - ease(way[j + 3]); V.set(q[0] + way[j] * f + put[j], q[1] + way[j + 1] * f + put[j + 1], q[2] + way[j + 2] * f + put[j + 2]).add(group.position).project(camera); return { x: (V.x + 1) * 0.5 * w, y: (1 - V.y) * 0.5 * h }; },
    /** Which part lies under a point of the screen? Boxes first, then the triangles of the pieces whose box is hit. */
    pick(x, y, camera, [w, h]) {
      V.set((x / w) * 2 - 1, 1 - (y / h) * 2, -1).unproject(camera).sub(group.position); const o = V.toArray(); V.set((x / w) * 2 - 1, 1 - (y / h) * 2, 1).unproject(camera).sub(group.position); const d = V.toArray().map((v, i) => v - o[i]); let best = 2, hit = null;
      for (const p of bay.pieces) {
        const j = p.layer * 4, see = put[j + 3] % 2; if (see < 0.9) continue; const f = 1 - ease(way[j + 3] - p.delay), e = [0, 1, 2].map((k) => o[k] - (way[j + k] + p.off[k] * u.uOwn.value) * f - put[j + k]); let a = 0, b = best; for (let k = 0; k < 3 && a < b; k++) { const v = d[k] || 1e-9, s = (p.lo[k] - 0.4 - e[k]) / v, t = (p.hi[k] + 0.4 - e[k]) / v; a = Math.max(a, Math.min(s, t)); b = Math.min(b, Math.max(s, t)); } if (a >= b) continue;
        const { pos, idx } = p.glass ? bay.clear : bay.solid; for (let i = p.from; i < p.to; i += 3) { const t = shot(e, d, pos, idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3); if (t > 0 && t < best) { best = t; hit = p; } }
      }
      return hit && LAYERS[hit.layer];
    },
    /** A place on the screen where the part can be seen, near the middle of all such places. */
    find(num, camera, size) {
      const own = bay.pieces.filter((p) => LAYERS[p.layer].num === num), n = Math.ceil(own.length / 40), hits = [];
      own.forEach((p, i) => { if (i % n) return; const { pos, idx } = p.glass ? bay.clear : bay.solid, step = 3 * Math.ceil((p.to - p.from) / 36); for (let t = p.from; t < p.to; t += step) { const s = this.project(LAYERS[p.layer].key, [0, 1, 2].map((k) => (pos[idx[t] * 3 + k] + pos[idx[t + 1] * 3 + k] + pos[idx[t + 2] * 3 + k]) / 3), camera, size); if (this.pick(s.x, s.y, camera, size)?.num === num) hits.push(s); } });
      const x = hits.reduce((a, s) => a + s.x, 0) / hits.length, y = hits.reduce((a, s) => a + s.y, 0) / hits.length, d = (s) => Math.hypot(s.x - x, s.y - y); return hits.length ? hits.reduce((a, s) => (d(s) < d(a) ? s : a)) : null;
    },
    dispose() { [solid, clear].forEach((g) => g.dispose()); count.forEach((c) => c.dispose()); ink.map.dispose(); kit.dispose(); },
  };
}

function shot(o, d, p, a, b, c) { // ray against one triangle
  const e1 = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], e2 = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]], h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2]; if (Math.abs(det) < 1e-9) return -1;
  const s = [o[0] - p[a], o[1] - p[a + 1], o[2] - p[a + 2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det; if (u < 0 || u > 1) return -1; const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det; if (v < 0 || u + v > 1) return -1; return (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
}
