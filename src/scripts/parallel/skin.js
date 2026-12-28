// The surfaces of a merged building (build.js): one material for everything solid, one for glass. A small texture holds the way of every layer; the vertex
// shader adds it, eased per piece. Wood, concrete, tiles and sheet are drawn by the pixel shader, and so is the warm light inside.
import { BufferAttribute, BufferGeometry, Color, CustomBlending, DataTexture, DoubleSide, FloatType, MeshDepthMaterial, MeshStandardMaterial, NoBlending, OneFactor, OneMinusSrcAlphaFactor, RGBAFormat, Vector2 } from 'three';

const MOVE = /* glsl */ `
attribute vec4 aOff, aLay; uniform highp sampler2D uMove; uniform float uOwn, uPass, uFade;
float soft(float u) { u = pow(clamp(u, 0., 1.), .82); return u * u * u * (u * (6. * u - 15.) + 10.); }
vec3 way(out float see, out float au) { int l = int(aLay.x + .5); vec4 a = texelFetch(uMove, ivec2(l, 0), 0), b = texelFetch(uMove, ivec2(l, 1), 0); au = floor(b.w * .5) / 50.; see = b.w - 2. * floor(b.w * .5); if (uFade > 0.) see *= smoothstep(0., uFade, a.w - aOff.w); return (a.xyz + aOff.xyz * uOwn) * (1. - soft(a.w - aOff.w)) + b.xyz; }`;
const VARY = /* glsl */ `
varying vec3 vP, vM, vLay; varying vec4 vTint, vEdge; varying float vSee, vAu; uniform float uDusk, uNight, uGlow, uBar, uCut, uUpto, uFoot, uMark; uniform vec2 uAt; uniform vec3 uGold, uBlue;`, PART = 'varying vec3 vP; uniform float uCut, uUpto, uFoot; uniform vec2 uAt;';
const surface = (lamps, places, extra) => /* glsl */ `
float rough, metal;
float hh(float n) { return fract(sin(n) * 43758.5453); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); float n = dot(i, vec3(1., 57., 113.)); return mix(mix(mix(hh(n), hh(n + 1.), f.x), mix(hh(n + 57.), hh(n + 58.), f.x), f.y), mix(mix(hh(n + 113.), hh(n + 114.), f.x), mix(hh(n + 170.), hh(n + 171.), f.x), f.y), f.z); }
float seam(float x, float pitch, float w, float px) { float f = abs(fract(x / pitch + .5) - .5) * pitch; return clamp((w + px - 2. * f) / (2. * px), 0., 1.) * min(1., 1.4 * w / px); }
${lamps}
vec3 surface() {
  vec3 id = floor(vLay + .5), c = vTint.rgb, m = abs(vM), p = vP, q = p, f = m, A = p, B = p, C = p; float k = id.x, seed = id.y, g = id.z, px = length(fwidth(vP)) * .6 + 1e-4, lay = 0., tone = 0., fine = 0.; bool timber = k > .5 && k < 2.5, own = false; rough = .62; metal = 0.;
  // Where does the material take its noise? At three places at most. Written out in each material instead, the noise keeps the graphics driver busy for a second before the first picture.
  if (timber) { // glued beams (1) and boards of crossed layers (2)
    float n = g > .5 ? 5. : 3., ply = 0., across = 0.; q = g < .5 ? p : g < 1.5 ? p.yxz : p.zxy; f = g < .5 ? m : g < 1.5 ? m.yxz : m.zxy;
    if (k > 1.5 && m.z < .5) { float t = clamp(vEdge.y / vEdge.w, 0., .999) * n; ply = floor(t); across = mod(ply + (m.x > m.y ? 1. : 0.) + (g > .5 ? 1. : 0.), 2.); c *= mix(1.06, .66, across) * (1. - .5 * seam(t, 1., .16, px / vEdge.w * n)); q = vec3(m.x > m.y ? p.yx : p.xy, p.z); f = vec3(0.); }
    float b = floor(q.y / 4.6 + seed) * step(1.5, k) + seed * 7.; lay = floor((q.z + seed) / 3.1); tone = hh(b * 1.7 + ply * 3.1); fine = 1. - smoothstep(.25, 1.4, px);
    A = vec3(q.x * .035 + tone * 60., q.y * .5 + seed, q.z * .5); B = vec3(q.x * .12 + tone * 30., q.yz * 2.6); C = vec3(q.yz * .9, seed); }
  else if (k < .5) A = p * vec3(.05, .05, .02) + seed;
  else if (k < 3.5) { A = p * .045 + seed; B = p * .5; }
  else if (k < 4.5) A = p * .16;
  else if (k < 5.5) { A = p * vec3(.35, .35, 1.6); B = p * .06; }
  else if (k < 6.5) A = p * .03;
  else if (k < 8.5) A = vec3(p.x * .05, p.y * .8, floor(p.y / 6.2));
  else A = p * .09 + seed;
  ${places}
  float na = n3(A), nb = n3(B), nc = n3(C);
  ${extra}
  if (!own) {
  if (k < .5) { rough = .46; metal = .42; c *= .94 + .1 * na; }
  else if (timber) { rough = .72; c *= .74 + .30 * na + .16 * mix(.5, nb, fine) + .10 * tone; if (k < 1.5) c *= (.95 + .1 * hh(lay + seed)) * (1. - .22 * seam(q.z + seed, 3.1, .12, px)); else if (m.z > .5) c *= 1. - .3 * seam(q.y + seed * 4.6, 4.6, .14, px);
    c = mix(c, c * vec3(.74, .68, .60) * (.9 + .25 * nc), smoothstep(.6, .95, f.x)); }
  else if (k < 3.5) { rough = .92; c *= .80 + .28 * na + .14 * nb; }
  else if (k < 4.5) { rough = .5; vec2 s = vec2(p.x - .23 * (p.y + 15.3), p.y + 15.3); if (m.z > .5) { vec2 i = floor(s / 25.8); c *= (.84 + .22 * hh(i.x * 3.7 + i.y * 11.3)) * (.95 + .1 * na) * (1. - .55 * max(seam(s.x, 25.8, .7, px), seam(s.y, 25.8, .7, px))); } }
  else if (k < 5.5) { rough = 1.; float w = mix(.5, na, 1. - smoothstep(.4, 2.2, px)); c *= .78 + .22 * w + .14 * nb; }
  else if (k < 6.5) { rough = .4; c *= .9 + .16 * na; c *= 1. - .3 * seam(p.y, 58., .8, px); }
  else if (k < 7.5) { rough = .4; metal = .5; if (m.z > .5) { float r = floor((p.y + 18.) / 16.5); c *= (.90 + .16 * hh(r * 5.3 + floor((p.x + mod(r, 2.) * 26.) / 52.))) * (1. - .5 * max(seam(p.y + 18., 16.5, .6, px), seam(p.x + mod(r, 2.) * 26., 52., .6, px))); } }
  else if (k < 8.5) { rough = .66; float r = A.z; if (m.z > .5) c *= (.8 + .3 * hh(r * 2.3 + floor((p.x + hh(r) * 90.) / 74.))) * (.9 + .2 * na) * (1. - .45 * seam(p.y, 6.2, .22, px)); }
  else if (k < 9.5) { rough = .78; c *= .82 + .3 * mix(.5, .5 + .5 * sin(p.x * 1.05) * sin((p.y + p.z) * 1.05), 1. - smoothstep(.6, 2.4, px)); }
  else { rough = .8; c *= .92 + .14 * na; } }
  float d = min(min(vEdge.x, vEdge.z - vEdge.x), min(vEdge.y, vEdge.w - vEdge.y)), w = max(.38, px * .9); c *= 1. + .55 * (1. - smoothstep(w * .5, w, d)) * min(1., .75 / px) * step(k, 9.5); // a worn edge catches light
  return c;
}`;

/** n: number of layers; lamps: shader text of vec3 lamps(vec3 p, vec3 n), the light inside at a point with a normal; places, extra: shader text for materials of its own, the places of their noise and their colors;
 *  uGlow is the evening light inside (from floor to floor), uBar a faint one on the floors of the mixing bar by day; lamps() returns both;
 *  fade: share of its way on which a piece comes into view (0: it is there from the start); uDusk: how much of the daylight is gone, uNight: what is left is blue (0: gray);
 *  at: x and y of two planes (uMark: how strong the line along them is); cut: what lies in front of both can be left out (uCut 1), and everything beyond the plane y = uUpto; foot: what lies below z = uFoot can be left out.
 *  way: per layer the exploded offset and its progress; put: per layer a further offset, and how far it is seen (0..1) plus 2 for every 1/50 of gold. */
export function createSkin({ n, lamps, places = '', extra = '', fade = 0, at = [0, 0], cut = false, foot = false }) {
  const GONE = cut ? 'if (vP.y > uUpto || (uCut > .5 && vP.x < uAt.x && vP.y < uAt.y)) discard;' : foot ? 'if (vP.z < uFoot) discard;' : '';
  const DUSK = 'mix(vec3(1.), vec3(mix(.2, .17, uNight), .19, mix(.18, .225, uNight)), uDusk)', data = new Float32Array(n * 8), map = new DataTexture(data, n, 2, RGBAFormat, FloatType), way = data.subarray(0, n * 4), put = data.subarray(n * 4), made = [];
  const u = { uMove: { value: map }, uOwn: { value: 1 }, uDusk: { value: 0 }, uNight: { value: 1 }, uGlow: { value: 0 }, uBar: { value: 0 }, uFoot: { value: -1e4 }, uGold: { value: new Color(0xf0b93a) }, uFade: { value: fade }, uCut: { value: 0 }, uUpto: { value: 1e9 }, uMark: { value: 0 }, uAt: { value: new Vector2(...at) }, uBlue: { value: new Color(0xa3c8ff) } }, SURFACE = surface(lamps, places, extra);
  const geometry = (b) => { const g = new BufferGeometry(), set = (name, list, k, unit) => g.setAttribute(name, new BufferAttribute(list, k, unit)); set('position', new Float32Array(b.pos), 3); set('normal', new Int8Array(b.nor), 4, true); set('aCol', new Uint8Array(b.col), 4, true); set('aEdge', new Float32Array(b.edge), 4); set('aOff', new Float32Array(b.off), 4); set('aLay', new Uint8Array(b.lay), 4); g.setIndex(new BufferAttribute(b.pos.length / 3 > 65535 ? new Uint32Array(b.idx) : new Uint16Array(b.idx), 1)); return g; };
  const move = (s, pass) => { Object.assign(s.uniforms, u, { uPass: { value: pass } }); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\ninvariant gl_Position;\n${MOVE}`).replace('#include <project_vertex>', '#include <project_vertex>\nif (uPass < .5 ? see < .999 : uPass < 1.5 ? (see >= .999 || see < .004) : see < .004) gl_Position = vec4(0., 0., 2., 1.);'); };
  /** pass 0: solid layers, 1: layers that have stepped back, 2: both; with colorWrite false: only their depth. Pieces that are only partly seen are drawn in one go as well (their depth comes first), and with that all of them share one program. */
  function skin(pass, glass, more = {}) {
    const m = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0, side: DoubleSide, forceSinglePass: !glass, ...more }); if (!m.transparent) m.blending = NoBlending; const plain = more.colorWrite === false; m.customProgramCacheKey = () => `parallel-${cut}-${glass ? 'glass' : plain ? 'plain' : 'solid'}`; made.push(m);
    m.onBeforeCompile = (s) => {
      move(s, pass); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aCol, aEdge; ${VARY}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat see, au; transformed += way(see, au); vP = position; vM = normal; vTint = vec4(pow(aCol.rgb, vec3(2.2)), aCol.a); vEdge = aEdge; vLay = aLay.yzw; vSee = see; vAu = au;');
      if (plain) { s.fragmentShader = `${PART} void main() { ${GONE} gl_FragColor = vec4(0.); }`; return; }
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${VARY}\n${glass ? '' : SURFACE}`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${GONE}`);
      if (glass) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = vTint.rgb * mix(.25, .06, uDusk);').replace('#include <opaque_fragment>', `float seen = vSee * vSee, den = vTint.a * mix(1., .55, uDusk); vec3 inside = vec3(.5, .62, .42) * .012 * uGlow, body = mix(vTint.rgb * mix(1.15, .16, uDusk) + inside * step(.6, vTint.a), uGold * .62, vAu); float reach = mix(den, .9, vAu);
        gl_FragColor = vec4((outgoingLight * ${DUSK} * mix(.9, .28, uDusk * vLay.x) + body * reach) * seen, reach * seen);`);
      else s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = surface();').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
        .replace('#include <opaque_fragment>', `vec3 face = normalize(vM) * (gl_FrontFacing ? 1. : -1.); outgoingLight = outgoingLight * ${DUSK} * mix(1., vTint.a * 2.55, uDusk) + diffuseColor.rgb * lamps(vP, face) * 7.; outgoingLight = mix(outgoingLight, uGold * (.62 + .30 * face.z - .20 * face.y - .04 * face.x), vAu * .94);
        if (uCut > .5 && !gl_FrontFacing && (abs(vLay.x - 1.) < .5 || (vLay.x > 10.5 && vLay.x < 13.5))) outgoingLight = vTint.rgb * mix(1.15, .2, uDusk); // cut timber shows a plain section
        if (uMark > .004) { vec2 q = vP.xy - uAt; float w = length(fwidth(vP)) * 1.3, d = min(q.y < w ? abs(q.x) : 1e3, q.x < w ? abs(q.y) : 1e3); outgoingLight = mix(outgoingLight, uBlue, uMark * (1. - smoothstep(w * .6, w, d))); }
        diffuseColor.a = vSee;\n#include <opaque_fragment>`);
    };
    return m;
  }
  const glass = (more = {}) => skin(2, true, { transparent: true, depthWrite: false, roughness: 0.08, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, ...more });
  /** For the shadow map: the same way for every layer. With `fade`, a piece that is only partly seen has a thin shadow: a share of its points. */
  const depth = () => { const m = new MeshDepthMaterial({ side: DoubleSide }); m.customProgramCacheKey = () => `parallel-${cut}-depth`; m.onBeforeCompile = (s) => {
    move(s, fade ? 2 : 0); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vThin; varying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat see, au; transformed += way(see, au); vThin = see; vP = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vThin; ${PART}`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${GONE} ivec2 q = ivec2(gl_FragCoord.xy) & 3, r = q >> 1, o = q & 1; if (vThin * 16. < float((((o.x ^ o.y) * 2 + o.y) * 4) + ((r.x ^ r.y) * 2 + r.y)) + .5) discard;`);
  }; made.push(m); return m; };
  return { u, way, put, geometry, skin, glass, depth, sync() { map.needsUpdate = true; }, dispose() { map.dispose(); made.forEach((m) => m.dispose()); } };
}
