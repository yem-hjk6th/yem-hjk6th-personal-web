// Renderer, studio light and a camera that orbits a target, follows it, or sits in a given pose. World: mm, z up.
import { AmbientLight, BackSide, BoxGeometry, Color, DirectionalLight, Matrix4, Mesh, MeshBasicMaterial, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, PMREMGenerator, Quaternion, Scene, Vector3, WebGLRenderer } from 'three';
import { clamp, lerp, smooth } from './pack.js';

const UP = new Vector3(0, 0, 1);
function studio(renderer) { // soft boxes on black: one large key from above, two tall strips behind for the edges
  const s = new Scene(), box = new BoxGeometry(), add = (p, size, k, tint = 0xffffff) => { const m = new Mesh(box, new MeshBasicMaterial({ color: new Color(tint).multiplyScalar(k) })); m.position.set(...p); m.scale.set(...size); s.add(m); };
  s.add(new Mesh(new BoxGeometry(40, 40, 40), new MeshBasicMaterial({ color: 0x07080a, side: BackSide })));
  add([4, -7, 12], [9, 6, .2], 5.5, 0xfffaf4); add([-14, 6, 4], [.2, 5, 10], 9, 0xeef2fb); add([9, 14, 5], [6, .2, 9], 7, 0xf1f4fb); add([14, -8, 1], [.2, 7, 2.4], 1.6); add([0, 0, -12], [16, 16, .2], .10, 0xe6e9ef);
  const g = new PMREMGenerator(renderer), t = g.fromScene(s, 0.03).texture; g.dispose(); s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return t;
}

// A page that was left gives its graphics contexts back at once: browsers allow 16, and on a phone each one takes a good part of the memory.
const used = new Set();
if (typeof document !== 'undefined') document.addEventListener('astro:after-swap', () => { for (const r of used) r.forceContextLoss(); used.clear(); });

export function createStage(canvas, { dpr = 2, shadow = 2048, least = 2 } = {}) {
  // Pixels per point. An ordinary screen has one; it gets two (`least`) in each direction as well, and the browser shrinks the picture, which takes the steps out of thin edges. In a large window fewer, about 4.4 million in all.
  const ratio = () => Math.min(dpr, Math.max(devicePixelRatio || 1, Math.min(least, Math.sqrt(4.4e6 / (W * H)))));
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 1); renderer.toneMapping = NeutralToneMapping; renderer.toneMappingExposure = 1.1; renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  used.add(renderer);
  const scene = new Scene(), camera = new PerspectiveCamera(30, 1.6, 4, 9000); camera.up.copy(UP);
  globalThis.__stages?.add({ renderer, scene, camera }); // a local preview can add a light panel here; on the site this line does nothing
  scene.environment = studio(renderer); scene.environmentIntensity = 1.25;
  const key = new DirectionalLight(0xfff9f2, 3.4), rim = new DirectionalLight(0xe4ebf7, 3.0); key.castShadow = true; key.shadow.mapSize.set(shadow, shadow); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.6; key.shadow.radius = 4;
  rim.position.set(-900, 1500, 900); scene.add(key, key.target, rim, rim.target, new AmbientLight(0xffffff, 0.05));
  const KEY = new Vector3(0.42, -0.78, 1.25).normalize();
  const light = (at, r) => { // shadow map fitted to a sphere of radius r around a point
    key.target.position.copy(at); key.position.copy(at).addScaledVector(KEY, r * 3); const c = key.shadow.camera; if (Math.abs(c.right - r) > r * 0.02) { c.left = c.bottom = -r; c.right = c.top = r; c.near = r; c.far = r * 5; c.updateProjectionMatrix(); }
  };

  // camera poses
  const pose = () => ({ pos: new Vector3(), quat: new Quaternion(), fov: 30, aim: new Vector3() }), cur = pose(), from = pose(), M = new Matrix4(), user = { az: 0, el: 0, zoom: 1, vaz: 0, vel: 0 };
  let blend = 1, aspect = 1.6, W = 0, H = 0, fewer = false, ahead = 0;
  const orbit = (v, out) => {
    const az = v.az + user.az, el = clamp(v.el + user.el, 0.06, 1.45), d = (v.dist / user.zoom) * Math.max(1, (v.fit ?? 1.35) / aspect);
    out.pos.set(Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el)).multiplyScalar(d).add(v.target); out.quat.setFromRotationMatrix(M.lookAt(out.pos, v.target, UP)); out.fov = v.fov;
  };
  const next = pose(), A = new Vector3(), B = new Vector3(), QA = new Quaternion(), QB = new Quaternion();
  const polar = (v) => [Math.log(Math.max(1e-3, v.length())), Math.atan2(v.y, v.x), Math.atan2(v.z, Math.hypot(v.x, v.y))], gaze = (at, aim, q) => q.setFromRotationMatrix(M.lookAt(at, aim, UP));
  // A change of view keeps its subject in the picture: the point looked at travels straight and the camera swings round it. On a straight line between two poses it ran through parts, or saw nothing but black halfway.
  const fly = (u) => {
    const a = polar(A.subVectors(from.pos, from.aim)), b = polar(B.subVectors(next.pos, next.aim)); let turn = b[1] - a[1]; turn -= 2 * Math.PI * Math.round(turn / (2 * Math.PI));
    const back = Math.max(0, from.aim.distanceTo(next.aim) - 0.25 * (Math.exp(a[0]) + Math.exp(b[0]))); // two subjects far apart: a step back on the way
    const lens = Math.abs(ahead), w = ahead < 0 ? 1 - u : u, way = (x) => (ahead < 0 ? 1 - x : x); // out of a lens by its front, then round its housing; into a lens the same way back
    const near = lens ? way(w * w) : b[0] < a[0] ? u * u : 1 - (1 - u) * (1 - u); // first round the machine, then in; and out before it turns
    const r = Math.exp(lerp(a[0], b[0], near)) + back * 4 * u * (1 - u) - lens * smooth(w / 0.04) * (1 - smooth((w - 0.1) / 0.4)), az = a[1] + turn * (lens ? way(1 - (1 - w) ** 2.2) : u), el = lerp(a[2], b[2], u);
    gaze(from.pos, from.aim, QA).invert().multiply(from.quat); gaze(next.pos, next.aim, QB).invert().multiply(next.quat); // what each pose adds to a plain look at its subject
    cur.aim.lerpVectors(from.aim, next.aim, lens ? near : u); cur.pos.set(Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el)).multiplyScalar(r).add(cur.aim); gaze(cur.pos, cur.aim, cur.quat).multiply(QA.slerp(QB, u));
  };
  return {
    renderer, scene, camera, light, user,
    get size() { return [W, H]; },
    get blending() { return blend < 1; },
    resize(w, h) { if (!w || !h) return; W = w; H = h; aspect = w / h; renderer.setPixelRatio(ratio()); renderer.setSize(w, h, false); camera.aspect = aspect; if (aspect < 1) camera.setViewOffset(w, h, 0, h * 0.085, w, h); else camera.clearViewOffset(); camera.updateProjectionMatrix(); }, // phones: the picture sits a little higher, above the readouts
    calmer() { if (dpr <= 1) return; dpr = Math.max(1, ratio() * 0.75); fewer = true; }, // slow machine: fewer pixels, from the next picture on (a new size clears the canvas, so it must not come after the drawing)
    /** a flight to the next view begins; front: the old view stood in a lens, whose front ends so many mm ahead; below 0: the next one does */
    leave(seconds = 1.5, front = 0) { ahead = front; from.pos.copy(cur.pos); from.quat.copy(cur.quat); from.aim.copy(cur.aim); from.fov = cur.fov; blend = 0; this.pace = 1 / seconds; user.vaz = user.vel = 0; },
    pace: 1,
    /** view: { target, az, el, dist, fov } or a fixed pose { pos, quat, fov } */
    look(view, dt) {
      if (!user.held) { user.az += user.vaz * dt; user.el += user.vel * dt; const k = Math.exp(-dt * 4); user.vaz *= k; user.vel *= k; }
      if (view.target) { orbit(view, next); next.aim.copy(view.target); } else { next.pos.copy(view.pos); next.quat.copy(view.quat); next.fov = view.fov; next.aim.set(0, 0, -(view.aim ?? 130)).applyQuaternion(view.quat).add(view.pos); }
      blend = Math.min(1, blend + dt * this.pace); const u = smooth(blend);
      if (blend < 1 && from.pos.distanceToSquared(from.aim) > 0) fly(u); else { cur.pos.copy(next.pos); cur.quat.copy(next.quat); cur.aim.copy(next.aim); }
      cur.fov = lerp(from.fov, next.fov, u);
      camera.position.copy(cur.pos); camera.quaternion.copy(cur.quat); if (Math.abs(camera.fov - cur.fov) > 1e-3) { camera.fov = cur.fov; camera.updateProjectionMatrix(); }
    },
    render(other = scene) { if (fewer) { fewer = false; renderer.setPixelRatio(ratio()); } renderer.render(other, camera); }, // other: a second scene with the same camera
    dispose() { scene.traverse((o) => { o.geometry?.dispose(); }); scene.environment.dispose(); renderer.dispose(); if (!canvas.isConnected) renderer.forceContextLoss(); }, // the last part: a figure that was still loading when the page was left
  };
}
