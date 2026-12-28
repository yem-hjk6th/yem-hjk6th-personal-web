// What the two wood figures of the page share: the look of the maple and its glass fiber, the binder clip, the squared sheet, the light on the bench,
// the clear box and the lines of a fitted circle. Functions only: each scene makes its own materials and geometry. Units: mm, z up.
import { BoxGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, MeshPhysicalMaterial, MeshStandardMaterial, Shape, Vector3 } from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { clamp, lerp } from '../printcell/pack.js';
import { bend, centre, FREE, TOP, WOOD } from './data.js';

// ---- a material with own parts in its shader. show: the uniform it fades with; patch: { key, uniforms, v, vn, vb, f, at, end }
export function surface(show, fade, props, patch) {
  const M = props.clearcoat !== undefined ? MeshPhysicalMaterial : MeshStandardMaterial, m = new M({ ...props, transparent: fade }); m.userData.fade = fade; m.customProgramCacheKey = () => `wood-${patch?.key ?? 'plain'}-${fade}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uShow: show }, patch?.uniforms); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${patch?.v ?? ''}`).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${patch?.vn ?? ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${patch?.vb ?? ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uShow; ${patch?.f ?? ''}`);
    for (const [k, v] of Object.entries(patch?.at ?? {})) s.fragmentShader = s.fragmentShader.replace(`#include <${k}>`, `#include <${k}>\n${v}`);
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `${patch?.end ?? ''}\n${fade ? 'diffuseColor.a = uShow;' : ''}\n#include <opaque_fragment>`);
  }; return m;
}

// ---- maple: a pattern that runs through all faces. The scene declares `uSeed` (one number per strip) in front of patch.f
export const NOISE = `float h3(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
export const MAPLE = { props: { color: 0xffffff, roughness: 0.62, metalness: 0, clearcoat: 0.0001, clearcoatRoughness: 0.22 }, patch: { key: 'maple', v: 'attribute vec4 aAt; varying vec4 vAt;', vb: 'vAt = aAt;', f: `varying vec4 vAt; float vGlass; ${NOISE}`,
  at: { color_fragment: `{ // vAt: mm along the strip, across it, through it; w = 1 on the glass fibre, 2 on its cut edge. Quarter-sawn: growth rings and fibres run across the strip, its long edges show end grain
    vec3 p = vAt.xyz + vec3(uSeed * 137., 0., 0.); float px = max(fwidth(vAt.x), 1e-4); vGlass = step(.5, vAt.w);
    float w = p.x + 3.2 * (n3(vec3(p.x * .010, p.y * .016, uSeed)) - .5) + .9 * n3(vec3(p.x * .05, p.y * .05, 3.)) + p.z * .12 + p.y * (.07 * sin(uSeed * 5.));
    float ring = fract(w / 5.2 + 1.1 * n3(vec3(w * .06, 0., 7.))), late = smoothstep(.55, .93, ring) * (1. - smoothstep(.93, 1., ring)), fine = 1. - smoothstep(1.2, 3., px);
    float broad = n3(vec3(w * .035, p.y * .008, 11.)), fibre = n3(vec3(w * 1.9, p.y * .11, p.z * .8)), fleck = smoothstep(.74, .9, n3(vec3(w * .42, p.y * .2, p.z * .3 + 5.)));
    vec3 c = mix(vec3(.66, .475, .285), vec3(.50, .325, .175), broad * .85); c = mix(c, vec3(.335, .20, .105), late * mix(.10, .34, fine) * (.45 + .75 * broad)); c *= mix(1., .82 + .34 * fibre, fine); c = mix(c, vec3(.75, .60, .41), fleck * .3 * fine);
    float micro = 1. - smoothstep(.10, .34, px), end_ = step(22.4, abs(p.y)); // close up: pores and rays
    if (micro > 0.) { float a = n3(vec3(w * 6.5, p.y * .32, p.z * 3.2 + 9.)), b = n3(vec3(w * 7.4, 2., p.z * 7.8)), r = n3(vec3(w * .30, 5., p.z * 6.5)), q = n3(vec3(w * 3.1, 8., p.z * .22)); c *= 1. - micro * mix(.20 * smoothstep(.62, .84, a) + .10 * (a - .5), .13 * smoothstep(.62, .84, b) + .16 * (q - .5), end_); c = mix(c, vec3(.78, .61, .40), micro * end_ * .34 * smoothstep(.55, .88, r)); }
    if (vGlass > .5) { float wv = (sin(vAt.x * 3.1) * sin(vAt.y * 3.1)) * (1. - smoothstep(.25, .8, px * 1.4)); c = vAt.w > 1.5 ? vec3(.78, .83, .84) : mix(c, vec3(.70, .72, .72), .34 + .10 * wv); }
    diffuseColor.rgb = c; }`, roughnessmap_fragment: 'roughnessFactor = mix(roughnessFactor, .16, vGlass);' } } };

// ---- light that fades out into the page's black, and squares of 10 and 50 mm
export const POOL = 'float pool = smoothstep(1., .18, length((vW - uMid) / uSpan)); outgoingLight *= pool;';
export const GRID = 'float gridLine(vec2 p, float w) { vec2 f = abs(fract(p - .5) - .5), d = fwidth(p); vec2 g = 1. - smoothstep(vec2(0.), d * w + 1e-5, f); return max(g.x, g.y) * (1. - smoothstep(.25, .6, max(d.x, d.y))); }';
export const lit = (m, pool) => { m.customProgramCacheKey = () => 'wood-bench'; m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uMid: pool.mid, uSpan: pool.span }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform vec3 uMid, uSpan;').replace('#include <opaque_fragment>', `${POOL}\n#include <opaque_fragment>`); }; return m; };
export const squared = (mid, span, grid) => ({ key: 'sheet', uniforms: { uMid: mid, uSpan: span, uGrid: grid }, v: 'varying vec3 vW;', vb: 'vW = (modelMatrix * vec4(position, 1.)).xyz;', f: `varying vec3 vW; uniform vec3 uMid, uSpan; uniform float uGrid; ${GRID}`, at: { emissivemap_fragment: 'totalEmissiveRadiance += uGrid * vec3(.082, .086, .095) * (gridLine(vW.xz / 50., 1.1) * .95 + gridLine(vW.xz / 10., 1.) * .42);' }, end: POOL });

// ---- the lights of the stage keep their place relative to the viewer; turn: how far the view is turned from the one they were set for, rad
export function sideLight({ scene, light }) {
  const Z = new Vector3(0, 0, 1), ls = []; scene.traverse((o) => { if (o.isDirectionalLight) ls.push(o); }); const key = ls.find((l) => l.castShadow), rim = ls.find((l) => !l.castShadow), rim0 = rim.position.clone();
  return (at, reach, turn) => { light(at, reach); key.position.sub(key.target.position).applyAxisAngle(Z, turn).add(key.target.position); rim.position.copy(rim0).applyAxisAngle(Z, turn); scene.environmentRotation.set(0, 0, turn); };
}

// ---- binder clip: a folded steel sheet with rolled lips that hold the strip
export function clipShapes(thick = WOOD) {
  const s = new Shape(), b = 15.5, l = thick / 2 + 0.35, t = 0.9, h = TOP - 2; s.moveTo(-l - t, h); s.lineTo(-b, 3.2); s.quadraticCurveTo(-b - 0.8, 0, -b + 2.2, 0); s.lineTo(b - 2.2, 0); s.quadraticCurveTo(b + 0.8, 0, b, 3.2); s.lineTo(l + t, h); s.lineTo(l, h - 1.2); s.lineTo(b - 1.6, 3.4); s.quadraticCurveTo(b - 1.4, t, b - 3.2, t); s.lineTo(-b + 3.2, t); s.quadraticCurveTo(-b + 1.4, t, -b + 1.6, 3.4); s.lineTo(-l, h - 1.2); s.closePath();
  const g = new ExtrudeGeometry(s, { depth: 50, bevelEnabled: false, curveSegments: 6 }); g.rotateX(Math.PI / 2); g.translate(0, 25, 0); return { sheet: g, lip: new CylinderGeometry(1.75, 1.75, 50, 18) };
}

// ---- lines: the fitted arc, the rest of its circle in dashes, the radius with its centre; width in screen pixels
export function lineKit(free = FREE, top = TOP) {
  const lines = [];
  function line(parent, n, color, width, { dash = 0, opacity = 1 } = {}) {
    const g = new LineGeometry(), m = new LineMaterial({ color, linewidth: width, transparent: true, opacity, dashed: dash > 0, dashSize: dash, gapSize: dash * 0.75, worldUnits: false }); m.toneMapped = false; g.setPositions(new Float32Array((n + 1) * 3)); const o = new Line2(g, m); if (dash) o.computeLineDistances(); o.frustumCulled = false; o.renderOrder = 5; o.layers.set(1); parent.add(o); m.userData.w = width; lines.push(m);
    const a = g.attributes.instanceStart.data.array, d = dash ? g.attributes.instanceDistanceStart.data.array : null, p = new Float32Array((n + 1) * 3);
    return { o, m, alpha: opacity, set(f, share = 1) { // f(i / n) -> [x, y, z]
      for (let i = 0; i <= n; i++) p.set(f((i / n) * share), i * 3); let L = 0; for (let i = 0; i < n; i++) { for (let c = 0; c < 6; c++) a[i * 6 + c] = p[i * 3 + c]; if (d) { d[i * 2] = L; L += Math.hypot(p[i * 3 + 3] - p[i * 3], p[i * 3 + 4] - p[i * 3 + 1], p[i * 3 + 5] - p[i * 3 + 2]); d[i * 2 + 1] = L; } }
      g.attributes.instanceStart.data.needsUpdate = true; if (d) g.attributes.instanceDistanceStart.data.needsUpdate = true;
    }, show(u) { m.opacity = opacity * u; o.visible = u > 0.01; } };
  }
  function reading(parent, color, y) { // arc on the edge that faces the viewer
    const fit = line(parent, 48, color, 3.4), ring = line(parent, 132, color, 1.6, { dash: 7, opacity: 0.85 }), ray = line(parent, 1, color, 1.3, { opacity: 0.75 }), cross = [line(parent, 1, color, 1.8), line(parent, 1, color, 1.8)];
    return { set(k, a0, { arc = 1, grow = 1, sweep = 0, spoke = 0, flip = 1, most = 2.9 }) { // grow: how far the arc is traced along the strip; flip -1: the same circle to the other side; most: how far the dashes run on, rad
      fit.show(grow > 0.005 ? arc : 0); ring.show(arc * clamp(sweep * 8)); const can = k > 1 / 900; ray.show(can ? spoke : 0); cross.forEach((q) => q.show(can ? spoke : 0)); if (arc < 0.01) return;
      fit.set((u) => { const [x, z] = bend(u * free, k, a0); return [flip * x, y, top + z]; }, grow);
      if (sweep > 0) { const R = 1 / Math.max(k, 1e-5), end = a0 + k * free, stop = Math.PI + Math.asin(clamp((top - Math.sin(a0) * R - 1) / R, -1, 1)), to = lerp(end, Math.max(end + Math.min(0.05, most), Math.min(stop, end + most)), sweep), [cx, cz] = centre(1 / R, a0); ring.set((u) => { const a = lerp(end, to, u); return [flip * (cx + R * Math.cos(a)), y, top + cz + R * Math.sin(a)]; }); }
      if (can) { const [cx, cz] = centre(k, a0), [tx, tz] = bend(free, k, a0), q = 5.5; ray.set((u) => [flip * lerp(cx, tx, u), y, top + lerp(cz, tz, u)]); cross[0].set((u) => [flip * cx + (u - 0.5) * 2 * q, y, top + cz]); cross[1].set((u) => [flip * cx, y, top + cz + (u - 0.5) * 2 * q]); }
    } };
  }
  return { lines, line, reading };
}

// ---- the clear box: panes and their milky joints
export function clearBox(show, put, cube) { // put(geometry, material, place, order of drawing)
  const half = cube / 2;
  const pane = new MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0, transparent: true, opacity: 1, side: DoubleSide, depthWrite: false, envMapIntensity: 1.2 }); pane.customProgramCacheKey = () => 'wood-pane';
  pane.onBeforeCompile = (s) => { s.uniforms.uShow = show; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uShow;').replace('#include <opaque_fragment>', 'float fr = pow(1. - abs(dot(normalize(vViewPosition), normal)), 4.); vec3 sp = totalSpecular; float gl = max(sp.r, max(sp.g, sp.b)); outgoingLight = vec3(.50, .53, .56) * (.03 + .13 * fr) + sp * .55; diffuseColor.a = clamp(.035 + .16 * fr + gl * .55, 0., 1.) * uShow; outgoingLight = outgoingLight / max(diffuseColor.a, .02) * uShow;\n#include <opaque_fragment>'); };
  for (const [s, p] of [[[cube, 3, cube], [0, -half + 1.5, half]], [[cube, 3, cube], [0, half - 1.5, half]], [[3, cube - 6, cube], [-half + 1.5, 0, half]], [[3, cube - 6, cube], [half - 1.5, 0, half]], [[cube, cube, 3], [0, 0, cube + 1.5]]]) { put(new BoxGeometry(...s), pane, p, 4); }
  const joint = new MeshStandardMaterial({ color: 0xe9edf2, roughness: 0.5, transparent: true, opacity: 0.55, emissive: 0xdfe6ee, emissiveIntensity: 0.10, depthWrite: false }); joint.customProgramCacheKey = () => 'wood-joint'; joint.onBeforeCompile = (s) => { s.uniforms.uShow = show; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uShow;').replace('#include <opaque_fragment>', 'diffuseColor.a *= uShow;\n#include <opaque_fragment>'); };
  for (const a of [-1, 1]) for (const b of [-1, 1]) { put(new BoxGeometry(3.4, 3.4, cube), joint, [a * (half - 1.6), b * (half - 1.6), half], 3); for (const z of [1.6, cube + 1.5]) { put(new BoxGeometry(cube - 7, 3.2, 3.2), joint, [0, a * (half - 1.6), z], 3); put(new BoxGeometry(3.2, cube - 7, 3.2), joint, [a * (half - 1.6), 0, z], 3); } }
  return [pane, joint];
}
