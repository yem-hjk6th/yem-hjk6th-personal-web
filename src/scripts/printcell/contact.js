// Where something stands on the ground, the light from all sides does not reach the ground around its foot. The studio light throws no shadow, so without this
// feet looked as if they floated. The parts close to the ground are drawn once from below, softened, and laid on the ground as a dark film. World: mm, z up.
import { Box3, DoubleSide, LinearFilter, Mesh, NoBlending, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderTarget } from 'three';

/** at: middle of the film [x, y, z of the ground]; size: [mm, mm]; reach: height up to which a part darkens the ground; soft: width of the soft edge; dark: 0 .. 1 */
export function createContact(renderer, { at = [0, 0, 0], size = [600, 600], reach = 14, soft = 10, dark = 0.8, px = 512, order = -5 } = {}) {
  const w = px, h = Math.max(16, Math.round((px * size[1]) / size[0])), target = () => new WebGLRenderTarget(w, h, { minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: true }), A = target(), B = target();
  const parts = new Scene(), quads = new Scene(), below = new OrthographicCamera(-size[0] / 2, size[0] / 2, size[1] / 2, -size[1] / 2, -1, reach), flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1), list = [];
  parts.matrixWorldAutoUpdate = false; below.position.set(at[0], at[1], at[2]); below.up.set(0, 1, 0); below.lookAt(at[0], at[1], at[2] + 1); below.updateMatrixWorld();
  const shade = () => new ShaderMaterial({ side: DoubleSide, blending: NoBlending, uniforms: { k: { value: 1 } }, vertexShader: 'varying float d; void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); d = gl_Position.z * .5 + .5; }', fragmentShader: 'varying float d; uniform float k; void main(){ float a = 1. - clamp(d, 0., 1.); gl_FragColor = vec4(k * a * a, 0., 0., 1.); }' });
  const blur = new ShaderMaterial({ depthTest: false, depthWrite: false, blending: NoBlending, uniforms: { t: { value: null }, s: { value: new Vector2() } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: 'varying vec2 u; uniform sampler2D t; uniform vec2 s; void main(){ float a = 0., n = 0.; for (int i = -7; i <= 7; i++) { float x = float(i) / 7., k = exp(-4. * x * x); a += k * texture2D(t, u + s * x).r; n += k; } gl_FragColor = vec4(a / n, 0., 0., 1.); }' });
  const quad = new Mesh(new PlaneGeometry(2, 2), blur); quad.frustumCulled = false; quads.add(quad);
  const film = new Mesh(new PlaneGeometry(size[0], size[1]), new ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { t: { value: A.texture }, dark: { value: dark } }, vertexShader: 'varying vec2 u; void main(){ u = vec2(1. - uv.x, uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 u; uniform sampler2D t; uniform float dark; void main(){ vec2 e = min(u, 1. - u); float a = 1. - pow(1. - min(1., texture2D(t, u).r), 2.2); gl_FragColor = vec4(0., 0., 0., dark * a * smoothstep(0., .04, min(e.x, e.y))); }' }));
  film.position.set(at[0], at[1], at[2] + 0.05); film.renderOrder = order; film.name = 'contact';
  const pass = (from, to, x, y) => { blur.uniforms.t.value = from.texture; blur.uniforms.s.value.set(x / size[0], y / size[1]); renderer.setRenderTarget(to); renderer.render(quads, flat); };
  let was = NaN; const room = new Box3();
  return {
    film, /** for stage.prepare(): what is drawn here besides the scene */ looks: [[parts, parts, null, { eye: below, to: A }], [quads, quads, null, { eye: flat, to: B }]],
    /** all parts of an object that throw a shadow and stand low; k: how far the object is there, 0 .. 1; all: also parts that throw none */
    add(object, k = () => 1, all = false) { object.updateMatrixWorld(true); object.traverse((o) => { if (!o.isMesh || !(o.castShadow || all) || o.isInstancedMesh) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); if (room.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).min.z > at[2] + reach) return; const m = new Mesh(o.geometry, shade()); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.frustumCulled = false; parts.add(m); list.push({ o, m, k }); }); return this; },
    /** before each picture; key: a number that changes when a part changes its form. Nothing moved: nothing is drawn */
    update(key = 0) {
      let now = key * 7919; const mix = (v) => { now = (now * 31 + Math.round(v)) % 4294967291; };
      for (const q of list) { let on = true; for (let p = q.o; p; p = p.parent) if (!p.visible) { on = false; break; } const k = on ? q.k() : 0, e = q.o.matrixWorld.elements; q.m.visible = k > 0.004; q.m.material.uniforms.k.value = k; q.m.matrixWorld = q.o.matrixWorld; mix(k * 100); if (q.m.visible) { mix(e[12] * 10); mix(e[13] * 10); mix(e[14] * 10); mix(e[0] * 1000); } }
      if (now === was) return false; was = now;
      const old = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(A); renderer.clear(); renderer.render(parts, below);
      pass(A, B, soft, 0); pass(B, A, 0, soft); pass(A, B, soft * 0.4, 0); pass(B, A, 0, soft * 0.4); blur.uniforms.t.value = null; renderer.setRenderTarget(old); renderer.shadowMap.autoUpdate = auto; return true;
    },
    dispose() { A.dispose(); B.dispose(); blur.dispose(); film.material.dispose(); film.geometry.dispose(); quad.geometry.dispose(); list.forEach((q) => q.m.material.dispose()); },
  };
}
