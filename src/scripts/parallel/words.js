// Words that lie in the scene: drawn once in the font of the page, each a row of one picture, and shown on planes.
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Mesh, ShaderMaterial, SRGBColorSpace } from 'three';

/** The picture with one word in every row, and for each word its width (em), its place in the picture, how far it reaches below the line and the height of its capitals (em). */
export async function letters(list, max) {
  const family = getComputedStyle(document.body).fontFamily, font = (px) => `700 ${px}px ${family}`; await document.fonts?.load(font(40), list.join('')).catch(() => {});
  const H = 256, c = document.createElement('canvas'); c.width = 2048; c.height = H * list.length; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.textBaseline = 'alphabetic'; const rows = {};
  list.forEach((w, i) => { g.font = font(200); const em = Math.min(200, (200 * 2000) / g.measureText(w).width), wide = (g.font = font(em)) && g.measureText(w).width, y = H * i + 190; g.fillText(w, 24, y); rows[w] = { wide: wide / em, u: [24 / 2048, (24 + wide) / 2048], v: [1 - (y + 0.23 * em) / c.height, 1 - (y - 0.76 * em) / c.height], drop: 0.23, cap: 0.76 }; });
  const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; map.anisotropy = max; return { map, rows };
}

/** One word on a plane of its own: lies(point, along, up, em) puts the start of its line there; shows(k, a): 0..1, from its first letter to its last, and how strong. free: it stands in front of everything else, like the core of the egress stair (scene.js). */
export function sign({ map, rows }, word, color, free = false) {
  const r = rows[word], p = new BufferAttribute(new Float32Array(12), 3), g = new BufferGeometry(); g.setAttribute('position', p); g.setAttribute('uv', new BufferAttribute(new Float32Array([r.u[0], r.v[0], r.u[1], r.v[0], r.u[1], r.v[1], r.u[0], r.v[1]]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const u = { map: { value: map }, uColor: { value: new Color(color) }, uShows: { value: 1 }, uHow: { value: 1 }, uSpan: { value: r.u } }, m = new ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: `varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); ${free ? 'gl_Position.z = gl_Position.z * .28 - .7 * gl_Position.w;' : ''} }`,
    fragmentShader: 'uniform sampler2D map; uniform vec3 uColor; uniform float uShows, uHow; uniform vec2 uSpan; varying vec2 v; void main() { float s = (v.x - uSpan.x) / (uSpan.y - uSpan.x), a = uHow * texture2D(map, v).a * smoothstep(0., .06, uShows * 1.06 - s); if (a < .004) discard; gl_FragColor = vec4(uColor, a);\n#include <colorspace_fragment>\n}' });
  const o = new Mesh(g, m); o.frustumCulled = false; o.renderOrder = free ? 13 : 8; return Object.assign(o, { wide: r.wide,
    lies(at, along, up, em) { [[0, -r.drop], [r.wide, -r.drop], [r.wide, r.cap], [0, r.cap]].forEach(([s, h], i) => p.setXYZ(i, ...[0, 1, 2].map((k) => at[k] + (along[k] * s + up[k] * h) * em))); p.needsUpdate = true; }, shows(k, a = 1) { u.uShows.value = Math.min(1, k); u.uHow.value = a; o.visible = k > 0 && a > 0.01; },
    dispose() { g.dispose(); m.dispose(); } });
}
