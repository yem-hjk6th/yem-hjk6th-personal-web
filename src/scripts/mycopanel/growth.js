// Growth on the printed panel: steel mesh, coat on the strands, the skin in the gaps, and single threads that lengthen week by week.
// Drawn after the photographs of the paper (scaffold after printing, partial and full growth; close view of the surface), not measured.
import { BufferAttribute, Color, DataTexture, DoubleSide, FloatType, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshLambertMaterial, MeshStandardMaterial, NearestFilter, OrthographicCamera, PlaneGeometry, RGBAFormat, Scene, ShaderMaterial, Vector2, WebGLRenderTarget } from 'three';
import { TILE_MM } from './fibres.js';
import { FIELD, HALF, INSIDE, OUTSIDE, PITCH, RAIL, TOP, arrival, heading, near, order, rail, seeded } from './field.js';

export const FOCUS = [96, 62]; // the close view of the growth looks at this place (panel frame)
const E = RAIL / 2;

// ---------- shared by all surfaces: felt, the yellow-brown spots, places that stay brown longer
const SPAN = 412; // side of the maps, mm
const FATE = /* glsl */ `
${FIELD}
float spot(vec2 p) { // how far inside a yellow-brown spot
  vec2 w = p + (vec2(vn(p * .11), vn(p * .11 + 40.)) - .5) * 26. + (vec2(vn(p * .4), vn(p * .4 + 9.)) - .5) * 7.;
  float a = 1. - length((w - vec2(-96., 74.)) / vec2(34., 24.)), b = 1. - length(w - vec2(58., -104.)) / 15., c = 1. - length(w - vec2(126., 24.)) / 10., d = 1. - length(w - vec2(-30., 146.)) / 13., e = 1. - length((w - vec2(-160., -128.)) / vec2(16., 34.));
  return max(max(max(a, b), max(c, d)), e);
}
float late(vec2 p) { float c = 1. - length((p - vec2(-176., 176.)) / vec2(104., 84.)) + (vn(p * .05) - .5) * .7; return .42 * smoothstep(.58, .90, fb(p * .055 + 3.)) + smoothstep(-.05, .75, c); } // the tops stay brown longest near one corner
float heap(vec2 p) { // thick white growth that rises over the strands towards the fourth week
  vec2 w = p + (vec2(vn(p * .040), vn(p * .040 + 21.)) - .5) * 34. + (vec2(vn(p * .115 + 3.), vn(p * .115 + 17.)) - .5) * 9.;
  float a = 1. - length((w - vec2(52., -34.)) / vec2(46., 33.)), b = 1. - length((w - vec2(-84., -92.)) / vec2(54., 31.)), c = 1. - length((w - vec2(118., 122.)) / vec2(34., 40.)), d = 1. - length(w - vec2(-22., 62.)) / 25., e = 1. - length(w - vec2(140., -136.)) / 28.;
  return smoothstep(.0, .66, max(max(max(a, b), max(c, d)), e));
}
`;
// everything that does not change with time is drawn once into two maps of the panel
export async function bakeMaps({ renderer, prepare }, uniforms, size) {
  const plane = new PlaneGeometry(2, 2), scene = new Scene(), camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1), dry = new WebGLRenderTarget(4, 4, { depthBuffer: false });
  const quad = (out) => { const q = new Mesh(plane, new ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vQ; void main() { vQ = position.xy; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `varying vec2 vQ;\n${FATE}\nvoid main() { vec2 p = vQ * ${(SPAN / 2).toFixed(1)}; gl_FragColor = ${out}; }` })); q.frustumCulled = false; scene.add(q); return q; };
  const quads = [quad('vec4(rays(clamp(p, -INSIDE, INSIDE), 2.3), late(p), fb(p * .33), clamp(spot(p), 0., 1.))'), quad('vec4(heap(p), fb(p * .12), fb(p * .045 + 7.), vn(p * .62 + 80.))')];
  await prepare([[scene, scene, null, { eye: camera, to: dry }]]); // its programs, beside the page
  const [A, B] = quads.map((q, i) => { const n = size / (i + 1), t = new WebGLRenderTarget(n, n, { depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter }); for (const o of quads) o.visible = o === q; renderer.setRenderTarget(t); renderer.render(scene, camera); q.material.dispose(); return t; });
  renderer.setRenderTarget(null); plane.dispose(); dry.dispose(); uniforms.uMapA.value = A.texture; uniforms.uMapB.value = B.texture; return () => { A.dispose(); B.dispose(); };
}
const LIFE = /* glsl */ `
${FATE}
uniform sampler2D uFibre, uSlope, uMapA, uMapB; // A: direction of the threads, late places, noise, yellow spots; B: cushions, two noises, holes
const float E = ${E.toFixed(2)}, TOP = ${TOP.toFixed(2)}, TILE = ${TILE_MM.toFixed(1)};
vec4 mapA(vec2 p) { return texture2D(uMapA, p / ${SPAN.toFixed(1)} + .5); }
vec4 mapB(vec2 p) { return texture2D(uMapB, p / ${SPAN.toFixed(1)} + .5); }
float rise() { return smoothstep(2.35, 3.9, uWeek); }
#ifdef PIXEL
vec4 felt(vec2 p) { return texture2D(uFibre, p / TILE); }
vec4 slopes(vec2 p) { return (texture2D(uSlope, p / TILE) - .502) * 2.; } // of the matted relief (xy) and of the directed relief (zw)
// a rising amount g (0 to 1) lays one fibre after the other
float laid(float rank, float g, float soft) { float c = clamp(g, 0., .995), lim = 1. + log(1. - c) * .36; return max(smoothstep(lim - soft, lim + soft, rank) * smoothstep(0., .10, g), smoothstep(.86, 1.02, g)); }
vec3 tilt(vec3 n, vec3 g) { g = (viewMatrix * vec4(g, 0.)).xyz; return normalize(n - g + n * dot(g, n)); } // surface normal for a height with slope g
float calm(float px, float per) { return 1. - smoothstep(.22, .75, px * per); } // detail that would be finer than the pixels fades out
vec3 cream(float h, float ripe) { return mix(mix(vec3(.235, .222, .180), vec3(.585, .565, .49), h), mix(vec3(.285, .275, .235), vec3(.70, .688, .628), h), ripe); }
vec3 ochre(vec2 p, float h) { float f = fb(p * .30 + 5.), c = vn(p * 1.1 + 31.) * .6 + vn(p * 2.7 + 3.) * .4; return mix(mix(vec3(.64, .545, .335), vec3(.43, .265, .078), smoothstep(.32, .58, f)), vec3(.150, .076, .030), smoothstep(.60, .74, f * .72 + c * .34)) * (.36 + .85 * h); }
#endif
`;
const PILE = (k) => `{ float edge = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.2); outgoingLight += diffuseColor.rgb * edge * ${k}; }`; // light caught by the pile of short fibres

function patch(m, key, uniforms, { decl, vertex = '', color = '', rough = '', normal = '', light = '' }) {
  m.customProgramCacheKey = () => `myco ${key}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vP;\n${vertex ? decl : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertex}\nvP = transformed;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n#define PIXEL\nvarying vec3 vP;\n${decl}`).replace('#include <color_fragment>', `#include <color_fragment>\n${color}`).replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${rough}`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`).replace('#include <opaque_fragment>', `${light}\noutgoingLight *= pool(vP.xy);\n#include <opaque_fragment>`);
  };
  return m;
}

// ---------- woven steel mesh with wood under its rim; white growth comes up through the holes
export function buildMesh(uniforms) {
  const m = patch(new MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.0 }), 'mesh', uniforms, {
    decl: `${LIFE}\nuniform float uDeep; float wire, cotton; vec2 slope, down;`,
    color: /* glsl */ `
      vec2 p = vP.xy, c = p / 1.45, f = fract(c) - .5, id = floor(c), px = fwidth(c); float w = max(px.x, px.y), far = smoothstep(.20, .62, w);
      float over = mod(id.x + id.y, 2.) * 2. - 1., R = .145; vec2 e = 1. - smoothstep(R - px * .7, R + px * .7, abs(f)); // e.y: wire along x, e.x: wire along y
      float zx = cos(f.x * 3.14159) * over, zy = -cos(f.y * 3.14159) * over; bool top = (e.y > .01 ? zx : -9.) > (e.x > .01 ? zy : -9.);
      float one = max(e.x, e.y); slope = (top ? vec2(sin(f.x * 3.14159) * over * .35, -f.y / R * .9) : vec2(-f.x / R * .9, -sin(f.y * 3.14159) * over * .35)) * one * (1. - far);
      float o = max(abs(p.x), abs(p.y)), rim = step(INSIDE, o); wire = mix(one, .497, far); cotton = 0.; down = vec2(0.);
      vec2 q = abs(p.x) > abs(p.y) ? p.yx : p; float grain = vn(vec2(q.x * .045, q.y * 1.3)) * .6 + vn(vec2(q.x * .2, q.y * 5.)) * .4, joint = smoothstep(0., .5, abs(abs(p.x) - abs(p.y)));
      vec3 wood = vec3(.33, .245, .16) * (.7 + .5 * grain) * mix(.35, 1., joint), hole = mix(vec3(.010, .010, .011), wood * .8, rim), steel = vec3(.42, .43, .45); float well = 1.;
      if (o < HALF + 8.) { Rail r = rail(p); well = mix(1., mix(.13 + .87 * smoothstep(2.3, 6.8, r.d), .55 + .45 * smoothstep(2.4, 6., r.d), smoothstep(HALF - 1., HALF + 2., o)), uDeep); }
      if (uWeek > 0. && o < HALF + 26.) {
        vec2 pc = clamp(p, -INSIDE, INSIDE); float t = uWeek - arrival(pc) - max(o - HALF, 0.) * .05; vec4 m = mapA(p); float ray = m.r, edge = 1. - smoothstep(HALF + 1., HALF + 9. + ray * 12. + (mapB(p).b - .28) * 34., o); // the growth thins out on the rim
        vec4 a = felt(p), b = felt(p.yx * .71 + 9.); float g = edge * clamp(t * .95 + .12 + (ray - .5) * .9 + (m.b - .5) * .5, 0., 1.05), h = a.r * .6 + b.r * .4;
        cotton = max(laid(a.g, g, .10), laid(b.g, g * .8, .10)); hole = mix(hole, vec3(.20, .19, .16) * (.4 + h), (1. - rim) * edge * smoothstep(-.35, .5, t)); down = slopes(p).xy * 1.7;
        diffuseColor.rgb = mix(mix(hole, steel, wire), cream(h, smoothstep(.6, 2., t)) * .92, cotton);
      } else diffuseColor.rgb = mix(hole, steel, wire);
      diffuseColor.rgb *= well * mix(1., .36 + .36 * (vn(vec2(p.x * .62, p.y * .035)) * .5 + vn(vec2(p.x * .035 + 7., p.y * .62)) * .5), far * (1. - cotton) * (1. - rim));`, // last line: far away the wires melt together, darker and with a faint grain along both directions
    rough: 'metalnessFactor = mix(0., .85, wire * (1. - cotton)); roughnessFactor = mix(mix(.38, .72, smoothstep(.15, .5, max(fwidth(vP.x), fwidth(vP.y)) / 1.45)), 1., cotton);',
    normal: 'normal = tilt(normal, vec3(mix(-slope, down, cotton), 0.));',
  });
  const g = new Mesh(new PlaneGeometry(2 * OUTSIDE - 5, 2 * OUTSIDE - 5), m); g.receiveShadow = true; return g;
}

// ---------- the strands: fresh paste under the nozzle; later wet and brown, then covered with white
const CLAY = /* glsl */ `
    float px = length(fwidth(p)) + abs(fwidth(vAt.z)); vec3 g = vnd(p * 3.7 + vAt.z * 4.), g_ = vnd(p * 1.3 + vAt.z * .5), f = vnd(p * 8.3 + vAt.z * 9.); float n1 = 1. - smoothstep(.7, 1.7, px * 3.7), n2 = 1. - smoothstep(.9, 2.6, px * 8.3);
    paste = mix(vec3(.225, .188, .150), vec3(.345, .30, .25), clamp(.5 + (g.x - .5) * .8 * n1 + (f.x - .5) * 1.1 * n2 + (g_.x - .5) * .25, 0., 1.)); lean = vec3(g.yz * 3.7 * .06 * n1 + f.yz * 8.3 * .032 * n2 + g_.yz * 1.3 * .10, (f.x - .5) * .5 * n2);`, DEEP = 'diffuseColor.rgb = paste * mix(.30, 1., smoothstep(-1., 7., vAt.z));';
const TILT = '{ vec3 g = (viewMatrix * vec4(lean, 0.)).xyz; normal = normalize(normal - g + normal * dot(g, normal)); }';
export const PASTE = { decl: `${FIELD}\nvec3 lean;`, color: `vec2 p = vAt.xy; vec3 paste; ${CLAY}\nfloat fresh = exp(-max(vAt.w, 0.) / 170.); paste *= mix(vec3(1.), vec3(.44, .42, .41), fresh); mycoRough = mix(1., .42, fresh);\n${DEEP}`, normal: TILT, light: 'outgoingLight *= pool(vAt.xy);' };
export const GROWN = {
  matt: true,
  decl: `${LIFE}\n#ifdef PIXEL\nuniform vec4 uEnd;\n#endif\nfloat coat; vec3 lean;`,
  vertex: '{ float t = uWeek - arrival(transformed.xy) - .4 - .5 * clamp(transformed.z / TOP, 0., 1.); transformed += normal * (.45 * smoothstep(0., 1.6, t)); }',
  color: /* glsl */ `
    vec3 dPx = dFdx(vAt.xyz), dPy = dFdy(vAt.xyz); float dSx = -dFdx(vAt.w), dSy = -dFdy(vAt.w);
    vec2 p = vAt.xy; vec3 paste = vec3(0.); lean = vec3(0.); coat = 0.; float t = uWeek > 0. ? uWeek - arrival(p) : -9.;
    if (t > -.4) {
      float crown = smoothstep(6.5, 7.9, vAt.z), s = uEnd.w - vAt.w; vec2 q = vec2(s, vAt.z * .8 + s * .12); vec4 m = mapA(p), a = felt(q), b = felt(p + vAt.z * .3), c = felt(p.yx * .63 + 5.); // fibres run up the sides and lie matted on the tops
      float ray = m.r, climb = .28 + .55 * clamp(vAt.z / TOP, 0., 1.) + crown * (.12 + m.g * 1.7), grown = t - climb, gg = clamp(grown * .85 + (ray - .5) * mix(.3, 1.15, crown) + (m.b - .5) * .55, 0., 1.05), h = mix(a.b * .75 + b.r * .25, b.r * .6 + c.r * .4, crown);
      coat = mix(max(laid(a.a, gg, .09), laid(b.g, gg * .7, .09)), max(laid(b.g, gg, .09), laid(c.g, gg * .85, .09)), crown);
      vec2 n = normalize(vN0.xy + 1e-5), T = vec2(-n.y, n.x), sl = slopes(q).zw; T *= sign(dot(T, dSx * dPx.xy + dSy * dPy.xy) + 1e-6); vec3 up = mix(vec3(T * sl.x * 1.9, sl.y * .9), vec3(slopes(p + vAt.z * .3).xy * 1.9, 0.), crown);
      if (coat < .985) { ${CLAY} paste = mix(paste, vec3(.135, .088, .052) * (.7 + .6 * g_.x), smoothstep(-.4, .6, t - .2) * .88); } lean = mix(lean, up, coat); vec3 white = cream(h, smoothstep(.6, 2.2, grown)); float sp = m.a, ripe = smoothstep(.02, .30, sp) * smoothstep(2.3, 3.7, uWeek + sp * .6); if (ripe > 0.) white = mix(white, ochre(p, h), ripe * .95);
      paste = mix(paste * mix(1., .72, smoothstep(0., .8, grown + .3)), white, coat);
    } else { ${CLAY} }
    ${DEEP}`,
  normal: TILT,
  light: `${PILE('coat * .5')} outgoingLight *= pool(vAt.xy);`,
};

// ---------- skin in the gaps: hangs from the upper edges of the strands, fibres run across the gap
export function buildSkin(uniforms, cells) {
  const look = new MeshLambertMaterial({ color: 0xffffff, side: DoubleSide }); look.alphaToCoverage = true;
  const m = patch(look, 'skin', uniforms, {
    decl: `${LIFE}
      float hang(float d, float t) { return mix(4.4, 7.0, smoothstep(.8, 3., t)) - 2.9 * (1. - exp(-max(d - 2.3, 0.) * .62)); }
      float ripe, cush; vec2 lean; Rail r;`,
    vertex: /* glsl */ `
      { Rail r = rail(transformed.xy); float t = uWeek - arrival(transformed.xy); transformed.z = hang(r.d, t) + (fb(transformed.xy * .09) - .5) * 1.1; float sp = mapA(transformed.xy).a; transformed.z = mix(transformed.z, 6.9 + (vn(transformed.xy * .3) - .5) * 1.4, smoothstep(.0, .6, sp) * smoothstep(2.6, 3.8, uWeek)); transformed.z = mix(transformed.z, 10.4 + (vn(transformed.xy * .13) - .5) * 1.8, mapB(transformed.xy).r * rise()); float o = max(abs(transformed.x), abs(transformed.y)) - HALF; transformed.z = mix(transformed.z, .35, smoothstep(-1., 1.3, o)); }`,
    color: /* glsl */ `
      vec2 p = vP.xy; float o = max(abs(p.x), abs(p.y)); r = rail(p); vec4 M = mapB(p); float up = rise(); cush = M.r * up; if (r.d < 1.9 && cush < .24) discard; float age = uWeek - arrival(p); if (age < .3) discard; float u = clamp((r.d - 2.3) / 3.6, 0., 1.), wide = clamp((r.d - 2.3) / 6., 0., 1.), sway = (vn(p * .5 + 12.) - .5) * 1.8;
      vec2 q1 = vec2(r.s + r.d * .30 + sway, r.d * .62), q2 = vec2(r.s * .82 - r.d * .34 - sway + 40., r.d * .55 + 7.); vec4 a = felt(q1), b = felt(q2), c = felt(p * .9);
      float fill = clamp((age - .72 - wide * .5 + (M.g - .5) * 1.1 + (c.r - .5) * .3) / 1.75, 0., 1.), web = max(laid(a.a, fill * 1.05, .08), laid(b.a, fill * .95, .08)); // open web first, closed skin later
      float pit = smoothstep(.72, .84, M.a) * smoothstep(.35, .8, u) * (1. - smoothstep(2.2, 3.5, age)); web *= 1. - .8 * pit; web = max(r.d < 1.9 ? 0. : web, laid(c.g, smoothstep(.18, .40, cush) * 1.1, .10)); // closed before it reaches the height of the strands if (o > HALF - 4.) web *= 1. - smoothstep(HALF - 2., INSIDE - .3, o + vn(p * .7) * 1.5); if (web < .05) discard;
      float old = smoothstep(1.2, 3.2, age), flat_ = u * mix(.45, .92, old), h = mix(max(a.b, b.b * .9), c.r, flat_), sp = mapA(p).a; ripe = smoothstep(.02, .30, sp) * smoothstep(2.3, 3.7, uWeek + sp * .6);
      vec3 col = cream(h, old) * mix(vec3(1.), mix(vec3(.46, .47, .40), vec3(.66, .675, .62), old), smoothstep(.08, .95, u) * (1. - .85 * cush)); col = mix(col, cream(c.r * .6 + a.b * .4, 1.) * (1.02 + .10 * (vn(p * .16) - .5)), smoothstep(.2, .7, cush)); if (ripe > 0.) col = mix(col, ochre(p, h * .6 + vn(p * .9) * .5), ripe);
      vec2 s = slopes(q1).zw * 1.8, fc = slopes(p * .9).xy; lean = mix(r.t * s.x + r.g * s.y, fc * 1.5, flat_) + vnd(p * .8 + 3.).yz * mix(.10, .40, ripe) + fc * 1.2 * ripe; if (cush > 0.) { vec2 k_ = vec2(.8, 0.); vec2 hm = vec2(mapB(p + k_).r, mapB(p + k_.yx).r) * up - cush; lean = mix(lean, hm * 3.8 / .8 + vnd(p * .13).yz * .13 * 1.8 + vnd(p * .42 + 9.).yz * .42 * .42 + fc * 1.7, smoothstep(0., .5, cush)); }
      diffuseColor.rgb = col; diffuseColor.a = web * mix(.6, 1., smoothstep(.3, .9, fill));`,
    normal: /* glsl */ `{ float k = -2.9 * .62 * exp(-max(r.d - 2.3, 0.) * .62); normal = normalize((viewMatrix * vec4(-r.g * k * (1. - ripe * .7) * (1. - smoothstep(0., .5, cush)) - lean, 1., 0.)).xyz); }`,
    light: PILE('.3'),
  });
  const g = new PlaneGeometry(2 * INSIDE - .5, 2 * INSIDE - .5, cells, cells), s = new Mesh(g, m); s.receiveShadow = true; s.frustumCulled = false; return s;
}

// ---------- threads
const K = 12, COLS = 32; // points per thread; threads per texture row
export function* growThreads(count, seed = 11) { // walks every thread step by step; yields now and then so that the page stays responsive
  const rnd = seeded(seed), pts = new Float32Array(Math.ceil(count / COLS) * COLS * K * 4), data = new Float32Array(count * 4), gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 0.9; let n = 0;
  const put = (P, t0, t1, w, tint) => { if (n >= count) return; const o = n * K * 4; for (let i = 0; i < K; i++) { pts[o + i * 4] = P[i * 3]; pts[o + i * 4 + 1] = P[i * 3 + 1]; pts[o + i * 4 + 2] = P[i * 3 + 2]; } data.set([t0, t1, w, tint], n * 4); n++; };
  const lim = HALF + 15, inside = (v) => Math.max(-lim, Math.min(lim, v)), P = new Float32Array(K * 3), skin = (d) => (d < 1.4 ? TOP + 0.45 : d < E + 0.25 ? TOP + 0.45 - ((d - 1.4) / 1.35) ** 2.6 * 2.4 : 0.2);
  const spotIn = () => { for (;;) { const c = rnd() < 0.6, a = rnd() * 6.2832, r = c ? 74 * Math.sqrt(rnd()) : 0, x = c ? FOCUS[0] + r * Math.cos(a) : (rnd() * 2 - 1) * (HALF + 1), y = c ? FOCUS[1] + r * Math.sin(a) : (rnd() * 2 - 1) * (HALF + 1); if (Math.abs(x) < HALF + 2 && Math.abs(y) < HALF + 2) return [x, y]; } };
  // a thread that creeps over whatever is in its way: along the mesh, up a strand, over its top, down again slowly through the air; it keeps near the direction of its colony
  function creep(x, y, z, h, len, t0, speed, w, level, wild = 0.5, pull = 0.12) {
    const ds = len / (K - 1), bend = gauss() * 0.10; let b = bend; const T = t0 + len / speed, kids = [];
    for (let i = 0; i < K; i++) {
      P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; if (level && i > 0 && i < K - 2 && rnd() < 0.36) kids.push([x, y, z, h + (rnd() < 0.5 ? -1 : 1) * (0.35 + rnd() * 0.5), t0 + (i * ds) / speed]);
      b = b * 0.7 + gauss() * wild * 0.42 + bend; h += b * Math.min(1, ds * 0.9 + 0.2) + Math.sin(heading(x, y) - h) * pull; let nx = x + Math.cos(h) * ds, ny = y + Math.sin(h) * ds; const r = rail(nx, ny);
      if (r.d < E + 0.2 && z < TOP - 0.9) { const k = Math.cos(h) * r.gx + Math.sin(h) * r.gy; nx = x + (Math.cos(h) - k * r.gx) * ds * 0.45; ny = y + (Math.sin(h) - k * r.gy) * ds * 0.45; const q = rail(nx, ny), push = E + 0.3 - q.d; if (push > 0) { nx += q.gx * push; ny += q.gy * push; } z = Math.min(TOP + 0.1, z + ds * 0.9); }
      else if (r.d < E + 0.2) z = Math.max(skin(r.d) + rnd() * 0.12, z - ds * 0.5); else z = Math.max(0.22 + rnd() * 0.25, z + (z > 1.2 ? -ds * 0.30 : gauss() * 0.4));
      x = inside(nx); y = inside(ny);
    }
    put(P, t0, T, w, 0.8 + rnd() * 0.2); x = P[(K - 1) * 3]; y = P[(K - 1) * 3 + 1]; z = P[(K - 1) * 3 + 2]; for (const [a, c, e, g, t] of kids) creep(a, c, e, g, len * (0.4 + rnd() * 0.4), t, speed, w * 0.78, level - 1, wild, pull);
    return [x, y, z, h, T];
  }
  // a thread through the air from the upper edge of one strand to the next; at the outer strands it comes down on the mesh
  function bridge(w) {
    const c = rnd() < 0.6; let x, y, i, j, k; do { k = (rnd() * (order.length - 1)) | 0; [i, j] = order[k]; const [a, b] = order[k + 1], u = rnd(); x = (i + (a - i) * u) * PITCH - HALF; y = (j + (b - j) * u) * PITCH - HALF; } while (c && Math.hypot(x - FOCUS[0], y - FOCUS[1]) > 78);
    const s = rnd() < 0.5 ? 1 : -1; rail(x + 0.01 * s, y + 0.013 * s); const a0 = Math.atan2(near.gy * s, near.gx * s), t = arrival(x, y) + 0.52 + rnd() ** 1.4 * 1.45, fan = rnd() < 0.55 ? 1 : 2 + ((rnd() * 4) | 0);
    for (let q = 0; q < fan; q++) { // several threads may leave the same point
      const a = a0 + gauss() * 0.7, gx = Math.cos(a), gy = Math.sin(a); let l = 0.4, seen = false; for (; l < 19; l += 0.45) { const d = rail(x + gx * l, y + gy * l).d; if (d > E + 0.3) seen = true; else if (seen) break; } if (!seen) continue; const landed = l < 18.6; if (!landed) l = 5 + rnd() * 8;
      let from = 0; while (rail(x + gx * from, y + gy * from).d < E - 0.15) from += 0.2; const L = l - from, z0 = 4.4 + rnd() * 3.7, z1 = landed ? 4 + rnd() * 4.1 : 0.3, side = gauss() * L * 0.16, sag = (0.1 + rnd() * rnd() * 2.2) * Math.min(1.5, L / 6), wob = gauss() * 0.2, ph = rnd() * 6;
      for (let m = 0; m < K; m++) { const u = m / (K - 1), e = from + L * u, o = side * Math.sin(Math.PI * u) + wob * Math.sin(u * 9 + ph) * Math.sin(Math.PI * u) * 2; P[m * 3] = inside(x + gx * e - gy * o); P[m * 3 + 1] = inside(y + gy * e + gx * o); P[m * 3 + 2] = Math.max(0.25, z0 + (z1 - z0) * u - sag * 4 * u * (1 - u)); }
      const t0 = t + q * 0.07; put(P, t0, t0 + L / (20 + rnd() * 16), w, 0.84 + rnd() * 0.16);
    }
  }
  const part = (f) => Math.min(count, Math.round(count * f)); let q = 0; const rest = () => ++q % 8 === 0;
  while (n < part(0.34)) { const [x, y] = spotIn(), d = rail(x, y).d; if (d < E + 0.4) continue; const t = arrival(x, y) - 0.06 + rnd() * 0.32, m = 2 + ((rnd() * 3) | 0), h = heading(x, y); for (let i = 0; i < m; i++) creep(x, y, -0.35, h + gauss() * 0.8, 6 + rnd() * 11, t + rnd() * 0.1, 24 + rnd() * 14, 0.05 + rnd() * 0.05, 1, 0.55, 0.16); if (rest()) yield n; }
  while (n < part(0.375)) { const [x, y] = spotIn(), t = arrival(x, y) + 0.7 + rnd() * 0.9, d = rail(x, y).d; const m = 2 + ((rnd() * 4) | 0), v = 30 + rnd() * 14, w = 0.12 + rnd() * 0.13; let e = [x, y, d < E ? TOP + 0.5 : 0.3, heading(x, y) + gauss() * 0.7, t]; for (let i = 0; i < m; i++) e = creep(e[0], e[1], e[2], e[3], 7.5 + rnd() * 3, e[4], v, w * (1 - 0.12 * i), 1, 0.32, 0.05); if (rest()) yield n; }
  while (n < part(0.55)) { const [x, y] = spotIn(), r = rail(x, y); if (r.d > 4.6) continue; const k = E + 0.32 - r.d; creep(x + r.gx * k, y + r.gy * k, 0.2 + rnd() * 1.4, Math.atan2(-near.gy, -near.gx) + gauss() * 0.9, 10 + rnd() * 10, arrival(x, y) + 0.2 + rnd() * 0.8, 20 + rnd() * 12, 0.05 + rnd() * 0.05, 1, 0.55, 0.05); if (rest()) yield n; }
  while (n < part(0.88)) { bridge(0.045 + rnd() ** 3 * 0.13); if (rest()) yield n; }
  while (n < count) { const [x, y] = spotIn(), d = rail(x, y).d; if (d > E - 0.1) continue; const h = rnd() * 6.28, l = 1.4 + rnd() * 2.8, t = arrival(x, y) + 1.1 + rnd() * 1.6, c = gauss() * 1.6; let X = x, Y = y; for (let i = 0; i < K; i++) { const u = i / (K - 1), a = h + c * u * 2; P[i * 3] = inside(X); P[i * 3 + 1] = inside(Y); P[i * 3 + 2] = skin(d) - 0.1 + l * 0.42 * Math.sin(u * 2.2); X += (Math.cos(a) * l) / K; Y += (Math.sin(a) * l) / K; } put(P, t, t + 0.3, 0.035 + rnd() * 0.03, 0.9 + rnd() * 0.1); if (rest()) yield n; }
  return { pts, data, count };
}

export function buildThreads(uniforms) {
  const g = new InstancedBufferGeometry(), v = new Float32Array(K * 2 * 3), idx = []; for (let i = 0; i < K; i++) { v.set([i, -1, 0, i, 1, 0], i * 6); if (i < K - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }
  g.setAttribute('position', new BufferAttribute(v, 3)); g.setIndex(idx); g.instanceCount = 0;
  const own = { ...uniforms, uPts: { value: null }, uRes: { value: new Vector2(1, 1) }, uFat: { value: 1 }, uCream: { value: new Color(0.80, 0.785, 0.72) } };
  const m = new ShaderMaterial({ uniforms: own, transparent: true, depthWrite: false, side: DoubleSide,
    vertexShader: /* glsl */ `
      uniform highp sampler2D uPts; uniform float uWeek, uFat; uniform vec2 uRes; uniform vec4 uPool; attribute vec4 aT; varying float vA, vSide, vHalf; varying vec3 vC; uniform vec3 uCream;
      ivec2 base; vec3 pick(float k) { return texelFetch(uPts, base + ivec2(int(k), 0), 0).xyz; }
      vec3 along(float k) { float i = min(floor(k), ${(K - 2).toFixed(1)}); return mix(pick(i), pick(i + 1.), k - i); }
      vec3 finish(vec3 c) { // the tone curve of the renderer (Neutral, exposure 1.1) and sRGB, done here so that the many thin fragments stay cheap
        float x = min(c.r, min(c.g, c.b)); c -= x < .08 ? x - 6.25 * x * x : .04; float peak = max(c.r, max(c.g, c.b)); if (peak >= .76) { float top = 1. - .0576 / (peak - .52); c *= top / peak; c = mix(c, vec3(top), 1. - 1. / (.15 * (peak - top) + 1.)); }
        return mix(pow(max(c, 0.), vec3(.41666)) * 1.055 - .055, c * 12.92, vec3(lessThanEqual(c, vec3(.0031308)))); }
      void main() {
        float tip = clamp((uWeek - aT.x) / (aT.y - aT.x), 0., 1.) * ${(K - 1).toFixed(1)}; if (tip <= 0.) { gl_Position = vec4(2., 2., 2., 1.); vA = 0.; return; }
        int id = gl_InstanceID; base = ivec2((id % ${COLS}) * ${K}, id / ${COLS}); float k = min(position.x, tip); vec3 p = along(k), a = along(max(k - .6, 0.)), b = along(min(k + .6, max(tip, .01)));
        float lamp = 1. - smoothstep(uPool.z, uPool.w, length(p.xy - uPool.xy)); if (lamp <= .003) { gl_Position = vec4(2., 2., 2., 1.); vA = 0.; return; }
        vec4 c = projectionMatrix * modelViewMatrix * vec4(p, 1.), ca = projectionMatrix * modelViewMatrix * vec4(a, 1.), cb = projectionMatrix * modelViewMatrix * vec4(b, 1.);
        vec2 dir = (cb.xy / cb.w - ca.xy / ca.w) * uRes; float l = length(dir); dir = l > 1e-5 ? dir / l : vec2(1., 0.);
        float taper = smoothstep(-.2, 2.6, tip - k) * .75 + .25, mm = aT.z * uFat * taper * mix(1., .55, position.x / ${(K - 1).toFixed(1)}), h = mm * .5 * projectionMatrix[1][1] * uRes.y * .5 / c.w; vHalf = max(h, .62); vA = min(1., h / vHalf); vSide = position.y * (vHalf + .6);
        c.xy += vec2(-dir.y, dir.x) * vSide * 2. / uRes * c.w; gl_Position = c;
        vec3 T = normalize(b - a + 1e-5), L = normalize(vec3(.42, -.78, 1.05)); float dl = dot(T, L), lit = sqrt(max(0., 1. - dl * dl)), depth = smoothstep(-2.5, ${(TOP + 0.6).toFixed(1)}, p.z);
        vC = finish(uCream * aT.w * (.22 + .80 * lit) * mix(.20, 1.08, depth * depth) * lamp * lamp * 1.1);
      }`,
    fragmentShader: /* glsl */ `
      varying float vA, vSide, vHalf; varying vec3 vC;
      void main() { float a = vA * clamp(vHalf + .5 - abs(vSide), 0., 1.); if (a < .01) discard; gl_FragColor = vec4(vC, a * .92); }`,
  });
  const mesh = new Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 3;
  return {
    mesh, uniforms: own,
    fill({ pts, data, count }) {
      // shuffle, so that any part of the list covers the whole panel
      const r = seeded(5), ord = Uint32Array.from({ length: count }, (_, i) => i); for (let i = count - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0, t = ord[i]; ord[i] = ord[j]; ord[j] = t; }
      const P = new Float32Array(pts.length), D = new Float32Array(data.length); for (let i = 0; i < count; i++) { const o = ord[i]; P.set(pts.subarray(o * K * 4, (o + 1) * K * 4), i * K * 4); D.set(data.subarray(o * 4, o * 4 + 4), i * 4); }
      const tex = new DataTexture(P, COLS * K, Math.ceil(count / COLS), RGBAFormat, FloatType); tex.minFilter = tex.magFilter = NearestFilter; tex.needsUpdate = true; own.uPts.value = tex; g.setAttribute('aT', new InstancedBufferAttribute(D, 4)); g.instanceCount = count; mesh.userData.count = count;
    },
    dispose() { own.uPts.value?.dispose(); },
  };
}
