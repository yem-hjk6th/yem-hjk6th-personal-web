// The surfaces of a merged building (build.js): one material for everything solid, one for glass. A small texture holds the way of every layer; the vertex
// shader adds it, eased per piece. Wood, concrete, tiles and sheet are drawn by the pixel shader, and so is the warm light inside.
import { BufferAttribute, BufferGeometry, Color, CustomBlending, DataTexture, DoubleSide, FloatType, MeshDepthMaterial, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, RGBAFormat } from 'three';

const MOVE = /* glsl */ `
attribute vec4 aOff, aLay; uniform highp sampler2D uMove; uniform float uOwn, uPass, uFade;
float soft(float u) { u = pow(clamp(u, 0., 1.), .82); return u * u * u * (u * (6. * u - 15.) + 10.); }
vec3 way(out float see, out float au) { int l = int(aLay.x + .5); vec4 a = texelFetch(uMove, ivec2(l, 0), 0), b = texelFetch(uMove, ivec2(l, 1), 0); au = floor(b.w * .5) / 50.; see = b.w - 2. * floor(b.w * .5); if (uFade > 0.) see *= smoothstep(0., uFade, a.w - aOff.w); return (a.xyz + aOff.xyz * uOwn) * (1. - soft(a.w - aOff.w)) + b.xyz; }`;
const surface = (lamps, extra) => /* glsl */ `
varying vec3 vP, vM; varying vec4 vTint, vEdge; flat varying vec3 vLay; varying float vSee, vAu; uniform float uDusk, uGlow; uniform vec3 uGold; float rough, metal;
float hh(float n) { return fract(sin(n) * 43758.5453); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); float n = dot(i, vec3(1., 57., 113.)); return mix(mix(mix(hh(n), hh(n + 1.), f.x), mix(hh(n + 57.), hh(n + 58.), f.x), f.y), mix(mix(hh(n + 113.), hh(n + 114.), f.x), mix(hh(n + 170.), hh(n + 171.), f.x), f.y), f.z); }
float seam(float x, float pitch, float w, float px) { float f = abs(fract(x / pitch + .5) - .5) * pitch; return clamp((w + px - 2. * f) / (2. * px), 0., 1.) * min(1., 1.4 * w / px); }
${lamps}
vec3 surface() {
  float k = vLay.x, seed = vLay.y, g = vLay.z, px = length(fwidth(vP)) * .6 + 1e-4; vec3 c = vTint.rgb, m = abs(vM), p = vP; rough = .62; metal = 0.; bool own = false;
  ${extra}
  if (!own) {
  if (k < .5) { rough = .46; metal = .42; c *= .94 + .1 * n3(p * vec3(.05, .05, .02) + seed); }
  else if (k < 2.5) { // timber: glued beams (1) and boards of crossed layers (2)
    float n = g > .5 ? 5. : 3., ply = 0., across = 0.; vec3 q = g < .5 ? p : g < 1.5 ? p.yxz : p.zxy, f = g < .5 ? m : g < 1.5 ? m.yxz : m.zxy; rough = .72;
    if (k > 1.5 && m.z < .5) { float t = clamp(vEdge.y / vEdge.w, 0., .999) * n; ply = floor(t); across = mod(ply + (m.x > m.y ? 1. : 0.) + (g > .5 ? 1. : 0.), 2.); c *= mix(1.06, .66, across) * (1. - .5 * seam(t, 1., .16, px / vEdge.w * n)); q = vec3(m.x > m.y ? p.yx : p.xy, p.z); f = vec3(0.); }
    float b = floor(q.y / 4.6 + seed) * step(1.5, k) + seed * 7., lay = floor((q.z + seed) / 3.1), tone = hh(b * 1.7 + ply * 3.1), fine = 1. - smoothstep(.25, 1.4, px);
    float st = n3(vec3(q.x * .035 + tone * 60., q.y * .5 + seed, q.z * .5)), fi = mix(.5, n3(vec3(q.x * .12 + tone * 30., q.yz * 2.6)), fine);
    c *= .74 + .30 * st + .16 * fi + .10 * tone; if (k < 1.5) c *= (.95 + .1 * hh(lay + seed)) * (1. - .22 * seam(q.z + seed, 3.1, .12, px)); else if (m.z > .5) c *= 1. - .3 * seam(q.y + seed * 4.6, 4.6, .14, px);
    c = mix(c, c * vec3(.74, .68, .60) * (.9 + .25 * n3(vec3(q.yz * .9, seed))), smoothstep(.6, .95, f.x)); }
  else if (k < 3.5) { rough = .92; c *= .80 + .28 * n3(p * .045 + seed) + .14 * n3(p * .5); }
  else if (k < 4.5) { rough = .5; vec2 q = vec2(p.x - .23 * (p.y + 15.3), p.y + 15.3); if (m.z > .5) { vec2 i = floor(q / 25.8); c *= (.84 + .22 * hh(i.x * 3.7 + i.y * 11.3)) * (.95 + .1 * n3(p * .16)) * (1. - .55 * max(seam(q.x, 25.8, .7, px), seam(q.y, 25.8, .7, px))); } }
  else if (k < 5.5) { rough = 1.; float w = mix(.5, n3(p * vec3(.35, .35, 1.6)), 1. - smoothstep(.4, 2.2, px)); c *= .78 + .22 * w + .14 * n3(p * .06); }
  else if (k < 6.5) { rough = .4; c *= .9 + .16 * n3(p * .03); c *= 1. - .3 * seam(p.y, 58., .8, px); }
  else if (k < 7.5) { rough = .4; metal = .5; if (m.z > .5) { float r = floor((p.y + 18.) / 16.5); c *= (.90 + .16 * hh(r * 5.3 + floor((p.x + mod(r, 2.) * 26.) / 52.))) * (1. - .5 * max(seam(p.y + 18., 16.5, .6, px), seam(p.x + mod(r, 2.) * 26., 52., .6, px))); } }
  else if (k < 8.5) { rough = .66; float r = floor(p.y / 6.2); if (m.z > .5) c *= (.8 + .3 * hh(r * 2.3 + floor((p.x + hh(r) * 90.) / 74.))) * (.9 + .2 * n3(vec3(p.x * .05, p.y * .8, r))) * (1. - .45 * seam(p.y, 6.2, .22, px)); }
  else if (k < 9.5) { rough = .78; float s = vEdge.y; c *= .82 + .3 * mix(.5, .5 + .5 * sin(p.x * 1.05) * sin((p.y + p.z) * 1.05), 1. - smoothstep(.6, 2.4, px)); }
  else { rough = .8; c *= .92 + .14 * n3(p * .09 + seed); } }
  float d = min(min(vEdge.x, vEdge.z - vEdge.x), min(vEdge.y, vEdge.w - vEdge.y)), w = max(.38, px * .9); c *= 1. + .55 * (1. - smoothstep(w * .5, w, d)) * min(1., .75 / px) * step(k, 9.5); // a worn edge catches light
  return c;
}`;

/** n: number of layers; lamps: shader text of vec3 lamps(vec3 p, vec3 n), the light inside at a point with a normal; extra: shader text for materials of its own;
 *  fade: share of its way on which a piece comes into view (0: it is there from the start); dusk: color of the light that is left when uDusk is 1.
 *  way: per layer the exploded offset and its progress; put: per layer a further offset, and how far it is seen (0..1) plus 2 for every 1/50 of gold. */
export function createSkin({ n, lamps, extra = '', fade = 0, dusk = '.17, .19, .225' }) {
  const DUSK = `mix(vec3(1.), vec3(${dusk}), uDusk)`, data = new Float32Array(n * 8), map = new DataTexture(data, n, 2, RGBAFormat, FloatType), way = data.subarray(0, n * 4), put = data.subarray(n * 4), made = [];
  const u = { uMove: { value: map }, uOwn: { value: 1 }, uDusk: { value: 0 }, uGlow: { value: 0 }, uGold: { value: new Color(0xf0b93a) }, uFade: { value: fade } }, SURFACE = surface(lamps, extra);
  const geometry = (b) => { const g = new BufferGeometry(), set = (name, list, k, unit) => g.setAttribute(name, new BufferAttribute(list, k, unit)); set('position', new Float32Array(b.pos), 3); set('normal', new Int8Array(b.nor), 4, true); set('aCol', new Uint8Array(b.col), 4, true); set('aEdge', new Float32Array(b.edge), 4); set('aOff', new Float32Array(b.off), 4); set('aLay', new Uint8Array(b.lay), 4); g.setIndex(new BufferAttribute(b.pos.length / 3 > 65535 ? new Uint32Array(b.idx) : new Uint16Array(b.idx), 1)); return g; };
  const move = (s, pass) => { Object.assign(s.uniforms, u, { uPass: { value: pass } }); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${MOVE}`).replace('#include <project_vertex>', '#include <project_vertex>\nif (uPass < .5 ? see < .999 : uPass < 1.5 ? (see >= .999 || see < .004) : see < .004) gl_Position = vec4(0., 0., 2., 1.);'); };
  /** pass 0: solid layers, 1: layers that have stepped back, 2: both */
  function skin(pass, glass, more = {}) {
    const m = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0, side: DoubleSide, ...more }); m.customProgramCacheKey = () => `parallel-${glass ? 'glass' : 'solid'}-${lamps.length}-${extra.length}`; made.push(m);
    m.onBeforeCompile = (s) => {
      move(s, pass); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCol, aEdge; varying vec3 vP, vM; varying vec4 vTint, vEdge; flat varying vec3 vLay; varying float vSee, vAu;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat see, au; transformed += way(see, au); vP = position; vM = normal; vTint = vec4(pow(aCol.rgb, vec3(2.2)), aCol.a); vEdge = aEdge; vLay = aLay.yzw; vSee = see; vAu = au;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${SURFACE}`);
      if (glass) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = vTint.rgb * mix(.25, .06, uDusk);').replace('#include <opaque_fragment>', `float seen = vSee * vSee, den = vTint.a * mix(1., .55, uDusk); vec3 inside = vec3(.5, .62, .42) * .012 * uGlow, body = mix(vTint.rgb * mix(1.15, .16, uDusk) + inside * step(.6, vTint.a), uGold * .62, vAu); float reach = mix(den, .9, vAu);
        gl_FragColor = vec4((outgoingLight * ${DUSK} * mix(.9, .28, uDusk * vLay.x) + body * reach) * seen, reach * seen);`);
      else s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = surface();').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
        .replace('#include <opaque_fragment>', `vec3 face = normalize(vM) * (gl_FrontFacing ? 1. : -1.); outgoingLight = outgoingLight * ${DUSK} * mix(1., vTint.a * 2.55, uDusk) + diffuseColor.rgb * lamps(vP, face) * uGlow * 7.; outgoingLight = mix(outgoingLight, uGold * (.62 + .30 * face.z - .20 * face.y - .04 * face.x), vAu * .94); diffuseColor.a = vSee;\n#include <opaque_fragment>`);
    };
    return m;
  }
  const glass = (more = {}) => skin(2, true, { transparent: true, depthWrite: false, roughness: 0.08, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, ...more });
  /** For the shadow map: the same way for every layer. With `fade`, a piece that is only partly seen has a thin shadow: a share of its points. */
  const depth = () => { const m = new MeshDepthMaterial({ side: DoubleSide }); m.customProgramCacheKey = () => `parallel-depth-${fade > 0}`; m.onBeforeCompile = (s) => {
    move(s, fade ? 2 : 0); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nfloat see, au; transformed += way(see, au);${fade ? ' vThin = see;' : ''}`); if (!fade) return;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vThin;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vThin;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nivec2 q = ivec2(gl_FragCoord.xy) & 3, r = q >> 1, o = q & 1; if (vThin * 16. < float((((o.x ^ o.y) * 2 + o.y) * 4) + ((r.x ^ r.y) * 2 + r.y)) + .5) discard;');
  }; made.push(m); return m; };
  return { u, way, put, geometry, skin, glass, depth, sync() { map.needsUpdate = true; }, dispose() { map.dispose(); made.forEach((m) => m.dispose()); } };
}
