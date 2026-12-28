// A sheet of card drawn as a closed thin shell with flat facets, and the look of folded paper: soft creases, darker grooves,
// light that passes through the card, printed fold lines. World: mm, tube axis along X, Z up.
import { BackSide, BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, MeshStandardMaterial, ShaderChunk, Vector3 } from 'three';

/** three's shadow chunk with a wider, finer filter: 16 samples on a turned disk in place of 5, for soft shadows on card and mat */
const DISK = Array.from({ length: 16 }, (_, i) => { const r = Math.sqrt((i + 0.5) / 16), a = i * 2.399963; return `lit += texture(m, vec3(c.xy + T * vec2(${(r * Math.cos(a)).toFixed(5)}, ${(r * Math.sin(a)).toFixed(5)}), c.z));`; }).join(' ');
export const SOFT = ShaderChunk.shadowmap_pars_fragment.replace('float getShadow( sampler2DShadow', 'float getShadow5( sampler2DShadow') + `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
float getShadow(sampler2DShadow m, vec2 size, float k, float bias, float radius, vec4 c) {
  c.xyz /= c.w; c.z += bias; float a = interleavedGradientNoise(gl_FragCoord.xy) * 6.2831853, lit = 0.; mat2 T = mat2(cos(a), sin(a), -sin(a), cos(a)) * (radius / size.x); ${DISK}
  return any(greaterThan(abs(c.xyz - .5), vec3(.5))) ? 1. : mix(1., lit / 16., k);
}
#endif`;

/** closed shell around one sheet of fold.js; set(P, M) moves it to the folded positions P */
export function shell(S, t, length) {
  const { verts, facets } = S, near = verts.map(() => []), idx = [], edge = [], code = [], flat = [], src = [];
  facets.forEach((f, i) => f.v.forEach((v) => near[v].push(i)));
  const put = (v, side, fi, e, c, n) => { src.push([v, side, fi, n]); edge.push(...e); code.push(...c); flat.push(verts[v].u, verts[v].v, side); return src.length - 1; };
  facets.forEach((f, fi) => {
    const n = f.v.length, P = f.v.map((v) => [verts[v].u, verts[v].v]), c = [0, 1, 2, 3].map((j) => f.e[j] ?? 0);
    const far = (p) => [0, 1, 2, 3].map((j) => { if (j >= n) return 999; const a = P[j], b = P[(j + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); return Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / L; }); // distance to the lines of the facet's edges
    for (const s of [1, -1]) { const k = f.v.map((v, j) => put(v, s, fi, far(P[j]), c)); for (let j = 1; j < n - 1; j++) idx.push(...(s > 0 ? [k[0], k[j], k[j + 1]] : [k[0], k[j + 1], k[j]])); }
    f.e.forEach((e, j) => { if (e) return; const a = f.v[j], b = f.v[(j + 1) % n], none = [999, 999, 999, 999], z = [0, 0, 0, 0], q = [[a, 1], [a, -1], [b, -1], [b, 1]].map(([v, s]) => put(v, s * 0.001, fi, none, z, j)); idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); }); // the edge of the card
  });
  const n = src.length, g = new BufferGeometry(), xyz = new Float32Array(n * 3), nrm = new Float32Array(n * 3), F = facets.map(() => new Vector3()), O = verts.map(() => new Vector3()), a = new Vector3(), b = new Vector3(), c = new Vector3();
  g.setIndex(idx); g.setAttribute('position', new BufferAttribute(xyz, 3).setUsage(DynamicDrawUsage)); g.setAttribute('normal', new BufferAttribute(nrm, 3).setUsage(DynamicDrawUsage));
  g.setAttribute('aEdge', new BufferAttribute(new Float32Array(edge), 4)); g.setAttribute('aCode', new BufferAttribute(new Float32Array(code), 4)); g.setAttribute('aSheet', new BufferAttribute(new Float32Array(flat), 3));
  const at = (P, i, M, o) => o.set(P[3 * i + 2] - M.length / 2, P[3 * i], P[3 * i + 1]);
  return { geometry: g, set(P, M) {
    facets.forEach((f, i) => { at(P, f.v[0], M, a); at(P, f.v[1], M, b); at(P, f.v[2], M, c); F[i].copy(b.sub(a)).cross(c.sub(a)).normalize(); });
    O.forEach((o, i) => { // offset of a corner: at t/2 from every facet that meets there (least squares)
      let xx = 1e-3, yy = 1e-3, zz = 1e-3, xy = 0, xz = 0, yz = 0; o.set(0, 0, 0); for (const k of near[i]) { const m = F[k]; xx += m.x * m.x; yy += m.y * m.y; zz += m.z * m.z; xy += m.x * m.y; xz += m.x * m.z; yz += m.y * m.z; o.add(m); }
      const A = yy * zz - yz * yz, B = xz * yz - xy * zz, C = xy * yz - xz * yy, D = xx * zz - xz * xz, E = xy * xz - xx * yz, G = xx * yy - xy * xy, det = xx * A + xy * B + xz * C, { x, y, z } = o; o.set(A * x + B * y + C * z, B * x + D * y + E * z, C * x + E * y + G * z).multiplyScalar(t / 2 / det);
    });
    src.forEach(([v, s, fi, j], i) => {
      const side = Math.sign(s); at(P, v, M, a).addScaledVector(O[v], side); xyz[3 * i] = a.x; xyz[3 * i + 1] = a.y; xyz[3 * i + 2] = a.z;
      if (j === undefined) c.copy(F[fi]).multiplyScalar(side); else { const f = facets[fi]; at(P, f.v[j], M, a); at(P, f.v[(j + 1) % f.v.length], M, b); c.copy(b.sub(a)).cross(F[fi]).normalize(); }
      nrm[3 * i] = c.x; nrm[3 * i + 1] = c.y; nrm[3 * i + 2] = c.z;
    });
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  }, length };
}

// The clip position is taken inside the facet: a rim seen edge-on would otherwise leave stray dots beyond the cut.
const CLIP = '#if NUM_CLIPPING_PLANES > 0\ncentroid varying vec3 vClipPosition;\n#endif\n', PLANES = '#if NUM_CLIPPING_PLANES > 0\nuniform vec4 clippingPlanes[NUM_CLIPPING_PLANES];\n#endif\n';

/** uniforms: half (half fold angle of main and oblique creases), draw (0..1 printed lines), closed (0..1 inside a tube), len (tube length), at (its place along X), shadow (matrix of the key light), key (direction to it) */
export function cardMaterial(u, plane) {
  const m = new MeshStandardMaterial({ color: 0xf5f1e8, roughness: 0.92, metalness: 0, side: DoubleSide, shadowSide: BackSide, clippingPlanes: [plane], clipShadows: true });
  m.customProgramCacheKey = () => 'bellows-card';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uHalf: u.half, uDraw: u.draw, uClosed: u.closed, uLen: u.len, uShadow: u.shadow, uKey: u.key, uCap: u.cap, uCut: u.cut, uAt: u.at });
    s.vertexShader = s.vertexShader.replace('#include <clipping_planes_pars_vertex>', CLIP).replace('#include <common>', '#include <common>\nattribute vec4 aEdge, aCode; attribute vec3 aSheet; varying vec4 vEdge, vCode; varying vec3 vSheet, vWorld;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = aEdge; vCode = aCode; vSheet = aSheet; vWorld = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_pars_fragment>', CLIP + PLANES).replace('#include <shadowmap_pars_fragment>', SOFT).replace('#include <common>', `#include <common>
      varying vec4 vEdge, vCode; varying vec3 vSheet, vWorld; uniform vec2 uHalf; uniform float uDraw, uClosed, uLen; uniform mat4 uShadow; uniform vec3 uKey, uCap; uniform float uCut, uAt;
      float hash2(vec2 p) { p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
      float grain(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec3 N0 = normal; float dark = 1.; {
        float mm = max(length(dFdx(vSheet.xy)), length(dFdy(vSheet.xy))) + 1e-4, R = max(1.1, mm * 1.2), ink = 0.; // mm per pixel, radius of a crease
        vec4 sx = dFdx(vEdge), sy = dFdy(vEdge); vec3 px = -dFdx(vViewPosition), py = -dFdy(vViewPosition), r1 = cross(py, N0), r2 = cross(N0, px); float det = dot(px, r1); vec3 bend = vec3(0.);
        for (int i = 0; i < 4; i++) {
          float code = vCode[i]; if (abs(code) < .5) continue;
          float h = abs(code) < 1.5 ? uHalf.x : uHalf.y, s = max(vEdge[i], 0.), out1 = sign(code) * sign(vSheet.z);
          if (out1 < 0.) { float c = -cos(2. * h); dark *= 1. - .74 * .5 * (1. + (31. * c - s) / sqrt(s * s + 961. - 62. * s * c)); } // part of the view that the next facet takes
          vec3 g = (sx[i] * r1 + sy[i] * r2) / (abs(det) < 1e-9 ? 1e-9 : det); bend -= out1 * sin(h * (1. - smoothstep(0., R, s))) * normalize(g + 1e-9);
          float w = max(.32, .62 * mm), line = 1. - smoothstep(w - .5 * mm, w + .5 * mm, s); // printed line, dashed for valley folds
          if (code < 0.) { float a = (abs(code) < 1.5 ? abs(vSheet.x) : vSheet.y * 1.206) / 7.; line *= 1. - smoothstep(.3, .3 + mm / 7., abs(fract(a) - .5)); }
          ink = max(ink, line);
        }
        normal = normalize(N0 + bend);
        float fine = 1. - smoothstep(.25, .9, mm), sheet = grain(vSheet.xy * .9) * .55 * (1. - smoothstep(.6, 2., mm)) + grain(vSheet.xy * 3.1) * .45 * fine + grain(vSheet.xy * .11) * .5; diffuseColor.rgb *= 1. + .055 * (sheet - .6);
        ink *= step(.5, vSheet.z) * smoothstep(0., 10., uDraw * 360. - vSheet.y - .35 * abs(vSheet.x)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.035, .038, .048), ink * .82);
        if (vSheet.z < 0.) { float e = uLen * .5 - abs(vWorld.x - uAt); dark *= mix(1., .36 + .64 * exp(-max(e, 0.) / 46.), uClosed); }
      }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHT_SHADOWS > 0
      { DirectionalLightShadow k = directionalLightShadows[0]; float back = max(0., -dot(N0, directionalLights[0].direction)), lit = back > 0. ? getShadow(directionalShadowMap[0], k.shadowMapSize, k.shadowIntensity, k.shadowBias, k.shadowRadius, uShadow * vec4(vWorld + uKey * 2.4, 1.)) : 0.;
        reflectedLight.directDiffuse += diffuseColor.rgb * RECIPROCAL_PI * directionalLights[0].color * back * lit * vec3(.2, .175, .135); } // light that comes through the card
      #endif`)
      .replace('#include <opaque_fragment>', `vec3 rho = vec3(.82, .78, .7); outgoingLight *= max(vec3(dark), ((dark * (2.0404 * rho - .3324) + (-4.7951 * rho + .6417)) * dark + (2.7552 * rho + .6903)) * dark); // grooves stay warm: light bounces between the facets
      outgoingLight *= 1. + .00085 * dot(vWorld.xy, normalize(uKey.xy)); // the lamp stands to the left: a little less light on the far side
      if (!gl_FrontFacing) outgoingLight = uCut > .5 && abs(vWorld.y) < 60. ? uCap : outgoingLight * .35;
      #include <opaque_fragment>`);
  };
  return m;
}
