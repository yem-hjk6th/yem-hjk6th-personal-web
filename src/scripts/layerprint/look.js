// Light, material of the printed bead, and the print bed of the curved-layer figure. The light on the beads is computed ahead (print.bin), so grooves and undersides are dark by themselves; the heads throw their shadow live.
import { Color, CylinderGeometry, ExtrudeGeometry, Group, Matrix4, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, ShaderChunk, Shape, Vector2, Vector3, Vector4 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const at = (deg, z) => new Vector3(Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180), z).normalize(), tint = (hex) => new Color(hex);
// the lamps stand still in the room: a wide warm one on the right of the picture, a cool strip behind on the left, a weak level one that reaches the undersides, and the sky
export const lamps = () => ({ key: { dir: at(222, 0.95), power: 2.9, color: tint(0xfff8ef) }, rim: { dir: at(18, 0.55), power: 2.2, color: tint(0xdfe8fa) }, low: { dir: at(201, 0.06), power: 0.6, color: tint(0xfff1dc) }, sky: { power: 0.3, color: tint(0xf2f5ff) } });

// The heads and the arm throw a soft shadow, as wide lamps do: their outline seen from the main lamp, blurred. `shade` is shared by everything that lies under them.
export const newShade = () => ({ tShade: { value: null }, uShade: { value: new Matrix4() }, uShadeOn: { value: 0 }, uShadeR: { value: 0.03 } });
const SHADE = `uniform sampler2D tShade; uniform mat4 uShade; uniform float uShadeOn, uShadeR;
  float headShade(vec3 p) { vec2 q = (uShade * vec4(p, 1.)).xy * .5 + .5; float s = 0.; for (int i = 0; i < 9; i++) { float a = 2.4 * float(i), r = uShadeR * sqrt((float(i) + .5) / 9.); s += textureLod(tShade, q + r * vec2(cos(a), sin(a)), 3.).r; } return 1. - uShadeOn * s / 9.; }`;
const LIGHTS = ShaderChunk.lights_fragment_begin, HEMI = 'irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );', DIRECT = 'getDirectionalLightInfo( directionalLight, directLight );';

/** the bead: grows to the arc length uS (lap uU), sinks behind the nozzle, and its light changes with the laps printed since.
 *  uCut: the part is cut open on a plane through its axis: direction of the plane (cos, sin), the angle that is open so far (0 .. pi, from the plane round the front), and how much darker the wall behind the cut is */
export function beadMaterial(max, shade) {
  const L = lamps(), u = { uS: { value: 0 }, uU: { value: 0 }, uEnd: { value: 40 }, uSink: { value: 11 }, uFront: { value: new Vector3() }, uMax: { value: new Vector2(...max) }, uFresh: { value: 0 }, uFar: { value: 0 }, uCut: { value: new Vector4(1, 0, 0, 0) }, uKey: { value: L.key.dir }, uRim: { value: L.rim.dir }, uKeyC: { value: L.key.color }, uRimC: { value: L.rim.color } };
  const m = new MeshPhysicalMaterial({ color: 0xeab645, roughness: 0.4, metalness: 0, specularIntensity: 0.75 }); m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, shade);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 aOff, aRun, aWall; attribute vec4 aLit0, aLit1, aLit2, aFar0, aFar1, aFar2; uniform float uS, uU, uEnd, uSink, uFar; uniform vec3 uFront; uniform vec2 uMax; varying vec2 vE; varying vec3 vP, vO; varying float vBack;
      float part(float x, float a, float b, float rest) { a = min(a, rest); b = min(b, rest); return clamp((x - a) / max(b - a, 1e-3), 0., 1.); }`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(mix(normal, aWall, uFar)); // beads finer than the pixels make no pattern')
      .replace('#include <begin_vertex>', `float ds = uS - aRun.x, age = max(uU - aRun.y, 0.), rest = uEnd - aRun.y, back = max(ds, 0.), k = 1. - clamp(back / 1.5, 0., 1.); k = sqrt(max(1. - k * k, 0.)); // round end under the nozzle
        vec3 transformed = ds > 0. ? position + aOff * k : uFront; transformed.z += ds > 0. ? aRun.z * exp(-back / uSink) * (1. + back / uSink) : 0.; // a hanging stretch sinks behind the nozzle
        vec4 l0 = mix(aLit0, aFar0, uFar), l1 = mix(aLit1, aFar1, uFar), l2 = mix(aLit2, aFar2, uFar); vec2 e = mix(l0.xy, l0.zw, part(age, 1., 1.25, rest)); e = mix(e, l1.xy, part(age, 1.25, 2.25, rest)); e = mix(e, l1.zw, part(age, 2.25, 4., rest)); e = mix(e, l2.xy, part(age, 4., 8., rest)); e = mix(e, l2.zw, part(age, 8., 1e3, rest));
        vE = e * e * uMax; vBack = back; vO = transformed; vP = (modelMatrix * vec4(transformed, 1.)).xyz;`);
    const cut = LIGHTS.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), end = LIGHTS.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${SHADE}\nuniform vec3 uKey, uRim, uKeyC, uRimC; uniform vec4 uCut; uniform float uFresh; varying vec2 vE; varying vec3 vP, vO; varying float vBack;`)
      .replace('#include <clipping_planes_fragment>', 'float edge = 0.; if (uCut.z > 0.) { float a = dot(vO.xy, vec2(uCut.y, -uCut.x)), t = atan(a, dot(vO.xy, uCut.xy)) - uCut.z; if (a > 0. && t < 0.) discard; edge = a > 0. ? 1. - smoothstep(.45, .8, t * length(vO.xy)) : 0.; }')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * uFresh * exp(-vBack / 26.); // fresh material behind the nozzle is a little brighter')
      .replace('#include <lights_fragment_begin>', `${LIGHTS.slice(0, cut)}
        { float sh = headShade(vP); vec3 K = normalize((viewMatrix * vec4(uKey, 0.)).xyz), R = normalize((viewMatrix * vec4(uRim, 0.)).xyz); float nk = saturate(dot(geometryNormal, K)), nr = saturate(dot(geometryNormal, R));
          float seenK = saturate((vE.x - .1) / (2.9 * nk + .05)) * sh, seenR = saturate((vE.y - .16) / (2.2 * nr + .05)); PhysicalMaterial wide = material; wide.roughness = .46; // the lamps are wide
          reflectedLight.directDiffuse += (vE.x * (.14 + .86 * sh) * uKeyC + vE.y * uRimC) * BRDF_Lambert(material.diffuseContribution);
          reflectedLight.directSpecular += 2.9 * seenK * nk * uKeyC * BRDF_GGX(K, geometryViewDir, geometryNormal, wide) + 2.2 * seenR * nr * uRimC * BRDF_GGX(R, geometryViewDir, geometryNormal, wide); }
        ${LIGHTS.slice(end).replace(HEMI, '')}`)
      .replace('#include <opaque_fragment>', 'outgoingLight += totalSpecular * (vec3(1., .86, .6) - 1.) + diffuseColor.rgb * (totalDiffuse * .3 + diffuseColor.rgb * .018); // light thrown from bead to bead stays warm\noutgoingLight = mix(outgoingLight * (1. - uCut.w), vec3(.4, .58, 1.), edge); // a blue line runs round where the cut opens\n#include <opaque_fragment>');
  };
  return m;
}

/** a plane or a plate under the parts: the lamps reach it less where a part (`floor`) or a head (`shade`) stands in their way */
export function under(m, floor, shade, more) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shade, { tFloor: { value: floor.map }, uParts: floor.uniform, uReach: { value: floor.reach } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP, vMm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMm = position; vP = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${SHADE}
      varying vec3 vP, vMm; uniform mediump sampler2DArray tFloor; uniform vec4 uParts[2]; uniform float uReach;
      float lit(vec4 p) { vec2 q = (vP.xy - p.xy) / uReach * .5 + .5; if (p.w < 0. || min(q.x, q.y) < 0. || max(q.x, q.y) > 1.) return 1.; float l = max(p.z, 0.); return mix(1., mix(texture(tFloor, vec3(q, p.w + floor(l))).r, texture(tFloor, vec3(q, p.w + min(floor(l) + 1., 7.))).r, fract(l)), saturate(p.z + 1.)); }`)
      .replace('#include <lights_fragment_begin>', `float reached = lit(uParts[0]) * lit(uParts[1]), sh = headShade(vP);\n${LIGHTS.replace(DIRECT, `${DIRECT} directLight.color *= reached * (UNROLLED_LOOP_INDEX == 0 ? sh : 1.);`).replace(HEMI, HEMI.replace(';', ' * reached;'))}`);
    more?.(s);
  };
  return m;
}

/** print bed: a slab with a dark textured sheet */
export function printBed([w, d, h], floor, shade, { bolts = true } = {}) {
  const g = new Group(), slab = new Mesh(new RoundedBoxGeometry(w, d, h, 5, 2.2), under(new MeshStandardMaterial({ color: 0x4a4c51, roughness: 0.46, metalness: 0.4 }), floor, shade)); slab.position.z = -h / 2 - 1.2; slab.material.customProgramCacheKey = () => 'curved-slab';
  const sh = new Shape(), a = w / 2 - 16, b = d / 2 - 12, q = 7; sh.moveTo(-a + q, -b); sh.lineTo(a - q, -b); sh.quadraticCurveTo(a, -b, a, -b + q); sh.lineTo(a, b - q); sh.quadraticCurveTo(a, b, a - q, b); sh.lineTo(-a + q, b); sh.quadraticCurveTo(-a, b, -a, b - q); sh.lineTo(-a, -b + q); sh.quadraticCurveTo(-a, -b, -a + q, -b);
  const edge = { value: new Vector2(a - 7, b - 7) }, m = under(new MeshStandardMaterial({ color: 0x2a2b2e, roughness: 0.62, metalness: 0 }), floor, shade, (s) => {
    s.uniforms.uEdge = edge;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec2 uEdge; float h2(vec2 p) { p = fract(p * vec2(.1031, .11369)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
      float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + vec2(1., 1.)), f.x), f.y); }
      float line(vec2 p, float w) { vec2 f = abs(fract(p - .5) - .5), d = fwidth(p); vec2 g = 1. - smoothstep(vec2(w), vec2(w) + d, f); return max(g.x * min(1., 2. * w / d.x + .3), g.y * min(1., 2. * w / d.y + .3)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 e = uEdge - abs(vMm.xy); float fr = min(e.x, e.y), inn = step(0., fr), top = step(1.15, vMm.z), grain = vn(vMm.xy * 3.1) * .5 + vn(vMm.xy * 7.3) * .5; diffuseColor.rgb *= .86 + .28 * grain;
        float ln = max(line(vMm.xy / 50., .004) * .7, line(vMm.xy / 10., .01) * .2) * inn; ln = max(ln, 1. - smoothstep(.35, .35 + fwidth(fr), abs(fr))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.33, .34, .36), ln * top * .55);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + .22 * (vn(vMm.xy * 5.) - .5), .3, 1.);');
  }); m.customProgramCacheKey = () => 'curved-sheet';
  const sheet = new Mesh(new ExtrudeGeometry(sh, { depth: 0.9, bevelEnabled: true, bevelThickness: 0.3, bevelSize: 0.3, bevelSegments: 2, curveSegments: 10 }), m); sheet.position.z = -1.2; g.add(slab, sheet);
  if (bolts) { // screws that hold the slab, in the free rim
    const steel = new MeshStandardMaterial({ color: 0xb9bcc2, roughness: 0.3, metalness: 0.9 }), dark = new MeshStandardMaterial({ color: 0x08080a, roughness: 0.9 }), cap = new CylinderGeometry(3.3, 3.7, 1.5, 48), hex = new CylinderGeometry(1.7, 1.7, 0.2, 6);
    for (const x of [-1, 1]) for (const y of [-1, 1]) { const c = new Mesh(cap, steel), o = new Mesh(hex, dark); c.rotation.x = o.rotation.x = Math.PI / 2; c.position.set(x * (w / 2 - 8), y * (d / 2 - 11), -0.5); o.position.set(c.position.x, c.position.y, 0.2); g.add(c, o); }
  }
  return g;
}
