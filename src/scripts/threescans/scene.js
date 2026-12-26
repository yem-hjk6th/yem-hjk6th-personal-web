// One printed panel as a relief, drawn from three height maps in one texture. `mix` says how much of each measurement is shown, so that the surface can
// change from one into another. Shadows are worked out once from the heights, because the light stands still. Units: mm, z up, board at z = 0.
import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, Color, DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearSRGBColorSpace, Matrix4, Mesh, MeshStandardMaterial, NoBlending, OrthographicCamera, PlaneGeometry, Raycaster, RGBAFormat, Scene, ShaderMaterial, Plane, Vector2, Vector3, WebGLRenderTarget } from 'three';
import { createStage } from '../printcell/stage.js';
import { clamp } from '../printcell/pack.js';

export const SHOW = 3; // heights in the picture are three times as large
export const LOW = 2.8; // mm: deeper than this below the board the picture is cut off
const BASE = 9.2, FOV = 9, HOME = { az: -Math.PI / 2, el: 0.98 };
const SUN = { az: 2.42, el: 0.42 }; // a low light from the back left brings up the beads

export async function createPanel(canvas, quality, data) {
  const stage = createStage(canvas, quality), { scene, camera, renderer } = stage, { N, step, first, maps, hole, edge } = data, SIZE = N * step;
  renderer.shadowMap.enabled = false; scene.environmentIntensity = 0.8;
  const lamps = scene.children.filter((o) => o.isDirectionalLight); lamps[0].castShadow = false; lamps[0].position.set(420, -780, 1250); lamps[0].intensity = 0.5; lamps[1].intensity = 2.2;

  // ---- heights: red the scan, green photogrammetry, blue the stereo camera; alpha: 0 where the stereo camera measured nothing
  const half = new Uint16Array(N * N * 4), one = DataUtils.toHalfFloat(1);
  for (let q = 0; q < N * N; q++) { for (let k = 0; k < 3; k++) half[q * 4 + k] = DataUtils.toHalfFloat(Math.max(-LOW, maps[k][q])); half[q * 4 + 3] = hole(q) ? 0 : one; }
  const heights = new DataTexture(half, N, N, RGBAFormat, HalfFloatType); heights.magFilter = heights.minFilter = LinearFilter; heights.wrapS = heights.wrapT = ClampToEdgeWrapping; heights.needsUpdate = true;

  // ---- light that reaches each place: the low lamp with its soft edge, and the open sky above
  const target = (n) => new WebGLRenderTarget(n, n, { depthBuffer: false, magFilter: LinearFilter, minFilter: LinearFilter, colorSpace: LinearSRGBColorSpace }), sunny = target(quality.fine ? N * 2 : N), open = target(N);
  function bake() {
    const s = new Scene(), cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new PlaneGeometry(2, 2), head = `varying vec2 u; uniform sampler2D tH; const float L = ${SIZE.toFixed(1)}; vec3 H(vec2 p) { return texture2D(tH, p).rgb * ${SHOW.toFixed(1)}; }`;
    const pass = (to, main) => { const m = new Mesh(quad, new ShaderMaterial({ uniforms: { tH: { value: heights } }, blending: NoBlending, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `${head} void main() { ${main} }` })); m.frustumCulled = false; s.add(m); renderer.setRenderTarget(to); renderer.render(s, cam); s.remove(m); m.material.dispose(); };
    pass(sunny, `vec3 h = H(u), lit = vec3(0.); for (int a = 0; a < 3; a++) { float az = ${SUN.az.toFixed(3)} + (float(a) - 1.) * .09, t = .5; vec2 d = vec2(cos(az), sin(az)) / L; vec3 top = vec3(-9.); for (int i = 0; i < 48; i++) { vec2 q = u + d * t; if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1.) break; top = max(top, (H(q) - h) / t); t *= 1.115; } lit += 1. - smoothstep(${(SUN.el - 0.1).toFixed(3)}, ${(SUN.el + 0.1).toFixed(3)}, atan(top)); } gl_FragColor = vec4(lit / 3., 1.);`);
    pass(open, `vec3 h = H(u), sky = vec3(0.); for (int a = 0; a < 12; a++) { float az = float(a) * .5236 + .2, t = .6; vec2 d = vec2(cos(az), sin(az)) / L; vec3 top = vec3(0.); for (int i = 0; i < 10; i++) { vec2 q = clamp(u + d * t, 0., 1.); top = max(top, (H(q) - h) / t); t *= 1.5; } sky += 1. / (1. + top * top); } gl_FragColor = vec4(sky / 12., 1.);`);
    renderer.setRenderTarget(null); quad.dispose();
  }

  // ---- the relief and the four sides of the plate under it, in one body
  const M = quality.fine ? 256 : 200, body = (() => {
    const at = [], uv = [], side = [], nor = [], idx = [], add = (i, j, w, n) => { const a = i / M, b = j / M; at.push(-edge + 2 * edge * a, -edge + 2 * edge * b, 0); uv.push((0.5 + a * (N - 1)) / N, (0.5 + b * (N - 1)) / N); side.push(w); nor.push(...n); return side.length - 1; };
    for (let j = 0; j <= M; j++) for (let i = 0; i <= M; i++) { const p = add(i, j, 0, [0, 0, 1]); if (i && j) idx.push(p - M - 2, p - M - 1, p, p - M - 2, p, p - 1); }
    for (const [n, f] of [[[0, -1, 0], (q) => [q, 0]], [[1, 0, 0], (q) => [M, q]], [[0, 1, 0], (q) => [M - q, M]], [[-1, 0, 0], (q) => [0, M - q]]]) for (let q = 0; q <= M; q++) { const a = add(...f(q), 1, n), b = add(...f(q), 2, n); if (q) idx.push(a - 2, b - 2, a, a, b - 2, b); }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); g.setAttribute('aSide', new BufferAttribute(new Float32Array(side), 1)); g.setIndex(idx); return g;
  })();
  const U = { tH: { value: heights }, tSun: { value: sunny.texture }, tSky: { value: open.texture }, uMix: { value: new Vector3(1, 0, 0) }, uBelow: { value: new Vector3(1, 0, 0) }, uWipe: { value: 0 }, uCut: { value: 0 }, uLine: { value: 0 }, uThick: { value: 1.4 }, uLit: { value: 1 }, uDiff: { value: 0 }, uFull: { value: 1 }, uSun: { value: new Vector3(Math.cos(SUN.az) * Math.cos(SUN.el), Math.sin(SUN.az) * Math.cos(SUN.el), Math.sin(SUN.el)) }, uLamp: { value: new Color(0xfffaf2).multiplyScalar(3.6) }, cGold: { value: new Color(0xf4c556) }, cBoard: { value: new Color(0x2d2e33) }, cSide: { value: new Color(0x5a5c63) }, uRough: { value: 0.34 }, cPlain: { value: new Color(0x8d9097) }, cBlue: { value: new Color(0x3f86ff) } };
  const skin = new MeshStandardMaterial({ roughness: 0.5, metalness: 0 }); skin.customProgramCacheKey = () => 'three-scans';
  skin.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float aSide; uniform sampler2D tH; uniform vec3 uMix, uBelow; uniform float uCut, uWipe; varying vec2 vT; varying float vSide, vY; vec3 shown(float y) { return mix(uMix, mix(uBelow, uMix, smoothstep(-1.5, 1.5, y - uCut)), uWipe); }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvT = uv; vY = position.y; vSide = min(aSide, 1.); transformed.z = aSide > 1.5 ? ${(-BASE).toFixed(2)} : dot(texture2D(tH, uv).rgb, shown(position.y)) * ${SHOW.toFixed(1)};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D tH, tSun, tSky; uniform vec3 uMix, uBelow, uSun, uLamp, cGold, cBoard, cPlain, cBlue, cSide; uniform float uRough, uWipe, uCut, uLine, uThick, uLit, uDiff, uFull; varying vec2 vT; varying float vSide, vY; vec3 shown(float y) { return mix(uMix, mix(uBelow, uMix, smoothstep(-1.5, 1.5, y - uCut)), uWipe); }`)
      .replace('#include <color_fragment>', `vec3 part = shown(vY); vec4 hh = texture2D(tH, vT); float top = 1. - step(.5, vSide), zz = dot(hh.rgb, part), gold = smoothstep(.4, .6, zz) * top, seen = mix(1., smoothstep(.35, .65, hh.a), part.b * top);
        diffuseColor.rgb = mix(mix(mix(cSide, cBoard, top), cGold, gold), mix(cPlain, cBlue, clamp(abs(zz - hh.r) / uFull, 0., 1.)), uDiff * top);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.86, uRough, gold * (1. - .5 * uDiff));')
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        if (vSide < .5) { vec2 e = vec2(${(1 / N).toFixed(8)}, 0.); vec3 a = texture2D(tH, vT + e.xy).rgb - texture2D(tH, vT - e.xy).rgb, b = texture2D(tH, vT + e.yx).rgb - texture2D(tH, vT - e.yx).rgb; normal = normalize(mat3(viewMatrix) * vec3(-dot(a, part), -dot(b, part), ${((2 * step) / SHOW).toFixed(5)})); }`)
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
        float sky = mix(.8, dot(texture2D(tSky, vT).rgb, part), top), lit = mix(.0, dot(texture2D(tSun, vT).rgb, part), top); reflectedLight.directDiffuse *= sky; reflectedLight.directSpecular *= sky;
        IncidentLight low; low.direction = normalize(mat3(viewMatrix) * uSun); low.color = uLamp * lit; low.visible = true; RE_Direct(low, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= sky; reflectedLight.indirectSpecular *= sky * sky;')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        gl_FragColor.rgb *= seen; float near = abs(vY - uCut) / max(fwidth(vY), 1e-5); gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.64, .785, 1.), (1. - smoothstep(uThick - .6, uThick + .6, near)) * uLine * top * seen); gl_FragColor.rgb *= uLit;`);
  };
  const relief = new Mesh(body, skin); relief.frustumCulled = false; scene.add(relief);

  const V = new Vector3(), ray = new Raycaster(), ground = new Plane(new Vector3(0, 0, 1), 0), mouse = new Vector2(), eye = { target: new Vector3(), fov: FOV, fit: 0.01, ...HOME }; let H = 0;
  const aim = ([, , w, h], span, el, drop, dt) => { const a = stage.user.az; eye.dist = (span * (Math.abs(Math.cos(a)) + Math.abs(Math.sin(a)))) / // a turned panel is wider: one step back
     (2 * Math.tan((FOV * Math.PI) / 360) * (w / h)); eye.el = el; eye.target.set(0, drop, 0); stage.look(eye, dt); camera.aspect = w / h; camera.near = 200; camera.far = 9000; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); };
  const PV = new Matrix4(), trail = new Float32Array(N * 3);
  return {
    stage, uniforms: U, relief, bake,
    /** views: [{ at: [x, y, w, h] in px from the top left, span: mm across that width, el, drop, mix: [scan, photo, stereo], lit, diff, below: with it the surface in front of the cut shows this other mix }]; cut: mm, line: 1 draws it into this picture (films), thick: half its width in px; on the page it lies on the flat canvas, so that a moving cut costs no 3D picture */
    draw(views, { cut = 0, line = 0, thick = 0.8, dt = 0 } = {}) {
      const u = stage.user; u.az = clamp(u.az, -1.15, 1.15); u.el = clamp(u.el, 0.3 - HOME.el, 1.44 - HOME.el);
      relief.visible = false; renderer.autoClear = true; renderer.setScissorTest(false); stage.render(); renderer.autoClear = false; relief.visible = true; renderer.setScissorTest(true); U.uCut.value = cut; U.uLine.value = line; U.uThick.value = thick * renderer.getPixelRatio();
      views.forEach((v, i) => { if (v.lit < 0.004) return; const [x, y, w, h] = v.at; aim(v.at, v.span, v.el ?? HOME.el, v.drop ?? 0, i ? 0 : dt); U.uMix.value.set(...v.mix); U.uWipe.value = v.below ? 1 : 0; if (v.below) U.uBelow.value.set(...v.below); U.uLit.value = v.lit; U.uDiff.value = v.diff ?? 0; renderer.setViewport(x, H - y - h, w, h); renderer.setScissor(x, H - y - h, w, h); renderer.clearDepth(); renderer.render(scene, camera); });
      renderer.setScissorTest(false); renderer.setViewport(...[0, 0, ...stage.size]);
    },
    size(w, h) { H = h; },
    /** a point of the panel (mm) as px in the picture */
    project(v, p) { aim(v.at, v.span, v.el ?? HOME.el, v.drop ?? 0, 0); const q = V.set(...p).project(camera), [x, y, w, h] = v.at; return [x + (q.x + 1) * 0.5 * w, y + (1 - q.y) * 0.5 * h]; },
    /** The cut as it lies on a panel: px and whether it is seen, for each cell along it. heights: the three measured heights there; none: 1 where nothing was measured */
    trace(v, y, heights, none) {
      aim(v.at, v.span, v.el ?? HOME.el, v.drop ?? 0, 0); const P = PV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements, [x0, y0, w, h] = v.at, [a, b, c] = v.mix, eyeAt = camera.position, up = (q) => Math.max(-LOW, maps[0][q] * a + maps[1][q] * b + maps[2][q] * c);
      const far = eyeAt.length(), dx = eyeAt.x / far, dy = eyeAt.y / far, flat = Math.hypot(dx, dy) || 1e-6, ux = dx / flat / step, uy = dy / flat / step, rise = eyeAt.z / far / flat / SHOW, fj = (y - first) / step;
      for (let i = 0; i < N; i++) {
        const X = first + i * step, z = Math.max(-LOW, heights[0][i] * a + heights[1][i] * b + heights[2][i] * c), Z = z * SHOW, W = P[3] * X + P[7] * y + P[11] * Z + P[15]; let seen = c > 0.5 && none[i] ? 0 : 1;
        for (let t = 0.9; seen && t < 40; t *= 1.45) { const p = Math.round(i + ux * t), q = Math.round(fj + uy * t); if (p < 0 || q < 0 || p >= N || q >= N) break; if (up(q * N + p) - z > rise * t + 0.12) seen = 0; } // something nearer to the eye stands in front
        trail[i * 3] = x0 + ((P[0] * X + P[4] * y + P[8] * Z + P[12]) / W + 1) * 0.5 * w; trail[i * 3 + 1] = y0 + (1 - (P[1] * X + P[5] * y + P[9] * Z + P[13]) / W) * 0.5 * h; trail[i * 3 + 2] = seen;
      }
      return trail;
    },
    /** the place on the board under a point of the picture, mm */
    under(v, px, py) { aim(v.at, v.span, v.el ?? HOME.el, v.drop ?? 0, 0); const [x, y, w, h] = v.at; ray.setFromCamera(mouse.set(((px - x) / w) * 2 - 1, 1 - ((py - y) / h) * 2), camera); return ray.ray.intersectPlane(ground, V) ? [V.x, V.y] : null; },
    async warm() { bake(); await renderer.compileAsync(scene, camera); },
    dispose() { heights.dispose(); sunny.dispose(); open.dispose(); body.dispose(); skin.dispose(); stage.dispose(); },
  };
}
