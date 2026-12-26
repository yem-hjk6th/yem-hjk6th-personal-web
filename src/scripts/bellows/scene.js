// The bellows figure: two sheets of card fold, meet, are cut open, compressed and loaded with books. The motion of the sheets follows
// the closed form in fold.js; books, arrows, card thickness and the way a tube goes down are drawn. World: mm, tube axis along X, Z up.
import { BoxGeometry, CanvasTexture, Color, ExtrudeGeometry, Group, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Plane, PlaneGeometry, Shape, SRGBColorSpace, Vector2, Vector3 } from 'three';
import { createStage } from '../printcell/stage.js';
import { createContact } from '../printcell/contact.js';
import { clamp, lerp } from '../printcell/pack.js';
import { fold, measures, sheet, UNIT } from './fold.js';
import { cardMaterial, shell, SOFT } from './paper.js';

const RAD = Math.PI / 180, CARD = 0.9, BOOK = { x: 236, y: 146, kg: 20.5 }; // drawn thickness of the card; footprint of a book and its height per kilogram
const CLOTH = [0x34474a, 0x6a5f50, 0x3c3f47, 0x55604f, 0x4b414b, 0x7a7161, 0x2f3d4b, 0x5b5148, 0x44504c];
const ease = (x) => { x = clamp(x); return x * x * x * (x * (6 * x - 15) + 10); }, part = (x, a, b) => ease((x - a) / (b - a));
const damp = (o, k, to, T, dt, max = 1e9) => { const w = 2 / T, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), lim = max * T, d = clamp(o[k] - to, -lim, lim), goal = o[k] - d, v = o.v[k] ?? 0, t = (v + w * d) * dt; o.v[k] = (v - w * t) * e; o[k] = goal + (d + t) * e; }; // critically damped follower

export const STEPS = ['pattern', 'fold', 'join', 'compress', 'load'];
const VIEW = { // camera of each step
  pattern: { x: 0, y: 16, z: 0, az: 0, el: 1.02, dist: 765, fit: 1.32 },
  fold: { x: 0, y: 0, z: 18, az: -0.61, el: 0.56, dist: 690, fit: 1.2 },
  join: { x: 0, y: 0, z: 48, az: -0.7, el: 0.33, dist: 505, fit: 1.3 },
  compress: { x: 0, y: 0, z: 44, az: -1.16, el: 0.27, dist: 525, fit: 1.3 },
};

export function createBellows(canvas, quality, table) { // table: rows { fold, base, load } of the measured states
  const stage = createStage(canvas, quality), { scene } = stage; stage.renderer.localClippingEnabled = true; scene.environmentIntensity = 0.78;
  let key = null, rim = null; scene.traverse((o) => { if (o.isDirectionalLight) { if (o.castShadow) key = o; else rim = o; } }); key.intensity = 2.7; rim.intensity = 0.7; key.shadow.normalBias = 0.9; const KEY = new Vector3(), KEYS = [new Vector3(-0.34, -0.86, 0.98).normalize(), new Vector3(-0.3, -0.95, 0.68).normalize()]; let low = 0; KEY.copy(KEYS[0]); // the light sinks for the load test, below the books
  const plane = new Plane(new Vector3(0, 1, 0), 200), U = { half: { value: new Vector2() }, draw: { value: 0 }, closed: { value: 0 }, len: { value: 280 }, shadow: { value: key.shadow.matrix }, key: { value: KEY }, cap: { value: new Color(0xfff6e4).multiplyScalar(0.86) }, cut: { value: 0 } };

  const parts = [sheet(1), sheet(0)].map((S) => { const body = shell(S, CARD), m = new Mesh(body.geometry, cardMaterial(U, plane)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return { S, body, m, P: null }; });

  // the cutting mat: 10 and 50 mm squares, light falls off to black; the sheets darken it where they stand
  const A = [0, 1].map(() => ({ value: new Float32Array(4) })), uR = { value: 330 }, matOf = new MeshStandardMaterial({ color: 0x1d2825, roughness: 0.88, metalness: 0.02 });
  matOf.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uR, uA: A[0], uB: A[1] });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz; vG = position.xy;').replace('varying vec3 vW;', 'varying vec3 vW; varying vec2 vG;');
    s.fragmentShader = s.fragmentShader.replace('#include <shadowmap_pars_fragment>', SOFT).replace('#include <common>', `#include <common>
      varying vec3 vW; varying vec2 vG; uniform float uR; uniform vec4 uA, uB; // half length, half width, height, centre across
      float gridLine(vec2 p, float w) { vec2 f = abs(fract(p - .5) - .5), d = fwidth(p); vec2 g = 1. - smoothstep(vec2(0.), d * w + 1e-5, f); return max(g.x, g.y) * (1. - smoothstep(.25, .6, max(d.x, d.y))); }
      float under(vec4 b) { vec2 q = abs(vW.xy - vec2(0., b.w)) - b.xy; float r = length(max(q, 0.)), H = max(b.z, .01); return .5 * (1. - r / sqrt(r * r + H * H)) + .4 * smoothstep(0., -30., max(q.x, q.y)) * smoothstep(0., 30., H); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(.042, .060, .053) * (gridLine(vG / 50., 1.) * .8 + gridLine(vG / 10., 1.) * .26);')
      .replace('#include <opaque_fragment>', 'outgoingLight *= (1. - .85 * under(uA)) * (1. - .85 * under(uB)) * smoothstep(uR, uR * .28, length(vW.xy * vec2(.86, 1.)));\n#include <opaque_fragment>');
  };
  const mat = new Mesh(new PlaneGeometry(1800, 1800), matOf); mat.receiveShadow = true; scene.add(mat);

  // steel ruler in front of the tube, as in the test set-up: zero lies at the first crease on the mat
  const RULE = { l: 220, w: 24, y: -56 }, scale = (() => { const k = 8, c = document.createElement('canvas'); c.width = (RULE.l + 12) * k; c.height = RULE.w * k; const g = c.getContext('2d'); g.fillStyle = '#8d9298'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#15171a'; g.font = `600 ${7.4 * k}px Archivo, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i <= RULE.l; i++) { const h = i % 10 ? (i % 5 ? 3.4 : 5) : 7; g.fillRect((6 + i) * k - 1.4, 0, i % 10 ? 2.2 : 3, h * k); if (i % 50 === 0) g.fillText(i, Math.max(6 + i, 8) * k, 13.6 * k); } const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 16; return t; })();
  const steel = new MeshStandardMaterial({ color: 0xaeb3ba, metalness: 0.9, roughness: 0.34 }), rule = new Mesh(new BoxGeometry(RULE.l + 12, RULE.w, 1), [steel, steel, steel, steel, new MeshStandardMaterial({ map: scale, metalness: 0.7, roughness: 0.5, envMapIntensity: 0.6 }), steel]); rule.castShadow = rule.receiveShadow = true; rule.visible = false; scene.add(rule);

  // books: cloth cover, pages, the weight on the spine. One kilogram is BOOK.kg high
  const pages = new MeshStandardMaterial({ color: 0xd9cfb8, roughness: 0.95 }); pages.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <shadowmap_pars_fragment>', SOFT).replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <color_fragment>', '#include <color_fragment>\nfloat pz = vL.z * 1.15, pw = fwidth(pz); diffuseColor.rgb *= mix(1., .72 + .4 * smoothstep(.1, .5, abs(fract(pz) - .5)), 1. - smoothstep(.3, .8, pw));');
  };
  const softly = (m) => { m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <shadowmap_pars_fragment>', SOFT); }; m.customProgramCacheKey = () => 'bellows-soft'; return m; };
  const covers = {}, coverOf = (t) => (covers[t] ??= (() => { // C-shaped cover, open at the far side
    const Y = BOOK.y / 2, c = 2.6, r = Math.min(3.2, t * 0.3), s = new Shape(); s.moveTo(Y, 0); s.lineTo(-Y + r, 0); s.quadraticCurveTo(-Y - 1.6, 0, -Y - 1.6, r + 1); s.lineTo(-Y - 1.6, t - r - 1); s.quadraticCurveTo(-Y - 1.6, t, -Y + r, t); s.lineTo(Y, t); s.lineTo(Y, t - c); s.lineTo(-Y + c, t - c); s.lineTo(-Y + c, c); s.lineTo(Y, c); s.closePath();
    const g = new ExtrudeGeometry(s, { depth: BOOK.x - 1, bevelEnabled: true, bevelThickness: 0.5, bevelSize: 0.5, bevelOffset: -0.5, bevelSegments: 2, curveSegments: 6 }); g.applyMatrix4(new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, 1), new Vector3(1, 0, 0))); g.translate(-BOOK.x / 2 + 0.5, 0, 0); return g;
  })());
  const words = {}, spine = (text) => (words[text] ??= (() => { const c = document.createElement('canvas'); c.width = 1024; c.height = 96; const g = c.getContext('2d'); g.fillStyle = '#F2C14E'; g.font = '600 62px Archivo, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 512, 50); for (const x of [40, 56, 962, 978]) g.fillRect(x, 6, 5, 84); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; })());
  const box = new BoxGeometry(1, 1, 1), books = CLOTH.map((c, i) => {
    const g = new Group(), cover = new Mesh(box, softly(new MeshStandardMaterial({ color: c, roughness: 0.82 }))), block = new Mesh(box, pages), label = new Mesh(new PlaneGeometry(BOOK.x * 0.96, BOOK.x * 0.09), new MeshBasicMaterial({ transparent: true, toneMapped: false })); label.rotation.x = Math.PI / 2; label.position.y = -BOOK.y / 2 - 1.75; cover.castShadow = cover.receiveShadow = block.receiveShadow = true;
    g.add(cover, block, label); g.visible = false; scene.add(g); const turn = [0.012, -0.03, 0.022, -0.014, 0.034, -0.02, 0.01, -0.028, 0.016][i]; g.rotation.z = turn;
    return { g, turn, kg: 0, t: 0, set(kg) { if (this.kg === kg) return; this.kg = kg; const t = this.t = kg * BOOK.kg; cover.geometry = coverOf(t); block.scale.set(BOOK.x - 9, BOOK.y - 7, t - 5); block.position.set(0, -1.5, t / 2); label.material.map = spine(`${kg === 1 ? 1 : kg.toFixed(1)} kg`); label.material.needsUpdate = true; label.position.z = t / 2; const k = Math.min(1, t / 21); label.scale.set(k, k, 1); } };
  });

  // arrows: gold for the load, grey for the push along the axis
  const arrow = (len, r, color, glow) => { const g = new LatheGeometry([[0, 0], [r * 2.3, r * 4.6], [r * 2.3, r * 4.7], [r, r * 4.7], [r, len], [0, len]].map((p) => new Vector2(...p)), 28), m = new Mesh(g, new MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.1, emissive: color, emissiveIntensity: glow, transparent: true })); m.visible = false; scene.add(m); return m; }; // tip at the origin, shaft along +Y
  const weight = arrow(50, 4.2, 0xf2c14e, 0.3), push = [1, -1].map((s) => { const m = arrow(48, 4.2, 0xd5d8dc, 0.12); m.rotation.z = -s * Math.PI / 2; return m; }); weight.rotation.x = Math.PI / 2;

  // state
  const sun = { r: 235, z: 40, v: {} }, X = { fold: 0, cut: 0, push: 0, gold: 0, v: {} }, cam = { ...VIEW.pattern, v: {} }, user = stage.user;
  let step = 'pattern', ruled = 0, glide = 0, join = 0, draw = 0, hand = null, test = null, away = 1, stack = [], clock = 0, wait = 0, drawn = -1, M = measures(0);
  const goalFold = () => (hand ?? (step === 'pattern' ? 0 : step === 'compress' ? 48.19 : step === 'load' ? (test ? table[test.i].fold : table[0].fold) : table[0].fold)), joined = () => step !== 'pattern' && step !== 'fold';
  const split = (kg) => { const a = Array(Math.floor(kg + 1e-6)).fill(1), r = Math.round((kg - a.length) * 10) / 10; if (r > 0) a.push(r); return a; };

  const ruleY = () => Math.min(RULE.y, -M.side - 8); // the ruler gives way when the card spreads
  function pose() { // sheet 1 (upper) and sheet 2 (lower) for the fold angle and the joining move
    if (Math.abs(X.fold - drawn) > 1e-4) { M = measures(X.fold * RAD); parts.forEach((p) => { p.P = fold(p.S, M, p.P ?? undefined); p.body.set(p.P, M); }); drawn = X.fold; U.half.value.set(X.fold * RAD, M.wall / 2); U.len.value = M.length; }
    const lie = CARD / 2 + 0.05, off = M.side + 9, top = M.height + 16, z1 = lerp(lerp(M.drop + lie, top, part(join, 0.44, 0.68)), 2 * M.drop + lie, part(join, 0.84, 1)), y1 = lerp(lerp(-off, -off - M.side - 6, part(join, 0, 0.26)), 0, part(join, 0.56, 0.88)), r = part(join, 0.03, 0.5), a = Math.PI * r, [m1, m2] = parts.map((p) => p.m);
    m1.position.set(0, y1, z1 + (join > 0.5 ? Math.max(0, CARD * 1.15 - 2 * M.drop) : 0)); // flat on each other: one card thickness apart
    let low = 0; const c = Math.cos(a), s = Math.sin(a); for (const [y, z] of [[M.side, -M.drop], [-M.side, -M.drop], [M.side, M.q - M.drop], [-M.side, M.q - M.drop], [42.7, 0], [-42.7, 0], [19.1, M.q], [-19.1, M.q]]) low = Math.min(low, y * s + z * c); // lowest corner of the turning sheet
    m2.rotation.x = a; m2.position.set(0, lerp(off, 0, part(join, 0.03, 0.52)), -low + lie + 10 * Math.sin(a));
    if (!(test?.down > 0)) glide = join >= 1 ? 3 * M.h - 85 : 0; mat.position.x = -glide; rule.visible = ruled > 0.002; rule.position.set(-85 + RULE.l / 2 - glide, ruleY() - RULE.w / 2 - (1 - ease(ruled)) * 230, 0.6); // the first crease on the mat stays where it is, the picture follows the tube
    A[0].value.set([M.length / 2, M.side, Math.max(0.5, M.drop + M.q) * (1 - clamp((z1 - M.drop) / 130)), y1]); A[1].value.set([M.length / 2, M.side, join >= 1 ? M.height : M.drop + M.q, m2.position.y]);
    plane.constant = X.cut > 0 ? lerp(M.side + 6, 0, ease(X.cut)) : 900; U.cut.value = X.cut > 0 ? 1 : 0; U.draw.value = draw; U.closed.value = part(join, 0.86, 1) * (1 - 0.75 * X.cut);
  }

  const GAP = () => (stack.length > 3 ? 0.09 : 0.2), FALL = 0.55, REST = 0.35, SINK = 0.7; // seconds: from book to book, the way of one, before a weak bellows gives way, and until it lies flat
  function load(dt) { // books come down one after another, a state below self-locking goes flat, then the stack leaves
    if (test && !test.set) { if (join >= 1 && X.cut < 0.02 && Math.abs(X.fold - table[test.i].fold) < 3 && away >= 1) { test.set = true; test.t = 0; stack = split(table[test.i].load); stack.forEach((kg, i) => books[i].set(kg)); away = 0; } }
    else if (test) test.t += dt; const last = test?.set ? 0.1 + (stack.length - 1) * GAP() + FALL : 0; // the moment the last book rests
    const leave = !test || !test.set; if (leave && stack.length) { away = Math.min(1, away + dt / 0.28); if (away >= 1) { stack = []; } }
    const gap = GAP(), H = M.height + CARD + 0.1; let z = H, kg = 0, up = 0;
    books.forEach((b, i) => { const on = i < stack.length; b.g.visible = false; if (!on) return; const u = test?.set ? clamp((test.t - 0.1 - i * gap) / FALL) : 1, e = 1 - (1 - u) ** 3, lift = (1 - e) * 210 + (leave ? away * away * 460 : 0); const sway = (1 - e) * (i % 2 ? -1 : 1); b.g.position.set(sway * 10, 0, z + lift); b.g.rotation.set(sway * 0.05, sway * 0.09, b.turn + sway * 0.16); b.g.visible = u > 0 && !(leave && away >= 1); z += b.t; if (u > 0) up = z; kg += b.kg * clamp((u - 0.72) / 0.28); });
    if (test?.set) { test.kg = kg; test.full = test.t > last; const over = test.t - last - REST; test.down = table[test.i].fold < 43 && test.live && over > 0 ? clamp(over / SINK) : 0; if (test.down > 0) { const u = test.down * test.down; X.fold = lerp(table[test.i].fold, 4, u); X.v.fold = 0; } test.done = over > (test.live && table[test.i].fold < 43 ? SINK : 0); }
    const goldTo = test?.set && test.full && !leave ? 1 : 0; X.gold += (goldTo - X.gold) * (1 - Math.exp(-dt * 8)); weight.visible = X.gold > 0.02; weight.material.opacity = X.gold; weight.position.set(0, 0, Math.max(H, up) + 9 + (1 - X.gold) * 20);
  }

  function frame(dt, { moving = true, drift = 1, instant = false } = {}) {
    clock += dt; const k = moving || instant ? dt : 0;
    if (k || instant) {
      const wantJoin = joined() ? 1 : 0, busyBooks = stack.length && !(test && test.set);
      if (instant) { X.fold = goalFold(); X.v = {}; join = wantJoin; X.cut = step === 'join' && hand === null ? 1 : 0; draw = 1; if (test) { test.set = true; test.t = 99; test.live = false; stack = split(table[test.i].load); stack.forEach((kg, i) => books[i].set(kg)); away = 0; } else { stack = []; away = 1; } X.gold = test ? 1 : 0; }
      else {
        draw = Math.min(1, draw + k / (hand === null ? 1.1 : 0.5)); const cutTo = step === 'join' && join >= 1 && wait > 0.15 ? 1 : 0; if (join >= 1) wait += k; else wait = 0; X.cut = clamp(X.cut + clamp(cutTo - X.cut, -k / 0.4, k / 0.7));
        if (join > wantJoin && X.cut <= 0 && !stack.length && ruled < 0.4) join = Math.max(0, join - k / 1.6); else if (join < wantJoin && X.fold > 27) join = Math.min(1, join + k / 2.3);
        // In the compression step the ruler and the arrows arrive before the fold starts.
        const hold = wantJoin === 0 && join > 0 ? Math.max(X.fold, 24) : draw < 1 && step === 'fold' && hand === null && X.fold < 0.1 ? 0 : busyBooks ? X.fold : step === 'compress' && hand === null && join < 1 ? table[0].fold : step === 'compress' && hand === null && (X.cut > 0 || ruled < 1 || X.push < 0.7) ? X.fold : goalFold();
        if (!(test?.set && test.down > 0)) damp(X, 'fold', hold, hand === null ? (step === 'load' ? 0.36 : 0.5) : 0.12, k, hand === null ? (step === 'load' ? 110 : step === 'pattern' ? 60 : step === 'compress' && X.fold > 30 ? 12 : 30) : 400); if (Math.abs(X.fold - hold) < 0.02) X.fold = hold;
      }
    }
    if (instant) pose(); load(k); pose();
    // camera
    const V = step === 'load' ? { x: 0, y: 0, z: 0, az: -1.16, el: 0.2, dist: 0 } : VIEW[step]; let goal = V; if (step === 'load') { const h = M.height + (test ? table[test.i].load * BOOK.kg : 20) + 74; goal = { ...V, z: h * 0.44, dist: Math.max(570, h * 2.3), fit: lerp(1.3, 1.08, clamp((h - 200) / 160)) }; }
    if (join > 0 && join < 1) { const b = Math.sin(Math.PI * join); goal = { ...goal, y: goal.y - 14 * b, dist: goal.dist + 150 * b }; }
    for (const q of ['x', 'y', 'z', 'az', 'el', 'dist', 'fit']) if (instant) { cam[q] = goal[q]; cam.v[q] = 0; } else damp(cam, q, goal[q], q === 'az' || q === 'el' ? 0.95 : 0.85, dt); // the camera follows its goal without a break, whatever is pressed
    const lowTo = step === 'load' ? 1 : 0; low += (lowTo - low) * (instant ? 1 : 1 - Math.exp(-dt * 1.8)); KEY.lerpVectors(KEYS[0], KEYS[1], low).normalize();
    const steep = part(X.fold, 6, 36); key.intensity = 2.7 + 0.72 * steep; scene.environmentIntensity = 0.78 + 0.24 * steep * (1 - 0.7 * low); // steep facets catch less of the lamp: the exposure follows the fold
    const ruleTo = join >= 1 && (step === 'compress' || step === 'load') ? 1 : 0; if (k || instant) ruled = instant ? ruleTo : clamp(ruled + clamp(ruleTo - ruled, -k / 0.4, k / 0.5));
    const sway = Math.sin(clock * 0.32) * 0.05 * drift * ease(clock / 4); const lit = step === 'load' ? { r: 150 + M.height * 0.2 + (test ? table[test.i].load * BOOK.kg * 0.42 : 0), z: 50 + (test ? table[test.i].load * BOOK.kg * 0.4 : 0) } : { r: step === 'compress' && join >= 1 ? 165 : 235, z: 40 }; for (const q of ['r', 'z']) if (instant) sun[q] = lit[q]; else damp(sun, q, lit[q], 0.8, dt);
    const R = Math.ceil(sun.r / 12) * 12; stage.light(T.set(0, 0, sun.z), R); key.position.copy(key.target.position).addScaledVector(KEY, 3 * R); key.shadow.radius = 2.3 * key.shadow.mapSize.x / (2 * R); // soft edge of about 2 mm
    uR.value += ((step === 'load' ? 380 : 340) - uR.value) * (instant ? 1 : 1 - Math.exp(-dt * 3));
    const pTo = step === 'compress' && join >= 1 && hand === null && ruled > 0.6 ? 1 : 0; X.push = instant ? pTo : X.push + (pTo - X.push) * (1 - Math.exp(-dt * 8)); push.forEach((m, i) => { const s = i ? -1 : 1; m.visible = X.push > 0.02; m.material.opacity = X.push; m.position.set(s * (M.length / 2 + 5 + (1 - X.push) * 26), 0, M.height / 2); });
    stage.look({ target: T.set(cam.x, cam.y, cam.z), az: cam.az + sway, el: cam.el, dist: cam.dist, fov: 30, fit: cam.fit }, dt); scene.updateMatrixWorld(); contact.update(X.fold * 1000 + X.cut * 10 + join * 100); stage.render();
  }
  const T = new Vector3(), contact = createContact(stage.renderer, { size: [420, 420], reach: 16, soft: 11, dark: 0.9, px: 768 }); parts.forEach((p) => contact.add(p.m)); contact.add(rule); scene.add(contact.film); // the mat is darker where paper and ruler touch it
  contact.film.material.polygonOffsetFactor = 0; // paper and ruler are only about 1 mm thick: with the slope part of the offset, the coarser pixels of a phone put this shade on top of them

  const U2 = UNIT.l + UNIT.m + UNIT.d / Math.tan(UNIT.theta) / 2, spot = (n, k, u) => { parts[n].m.updateMatrixWorld(); return new Vector3((k - 4) * UNIT.d, u, 0.5).applyMatrix4(parts[n].m.matrixWorld); }; // a place on a flat sheet: row k, u across
  const api = {
    stage, X, books, measures: () => M, STEPS,
    get step() { return step; }, get join() { return join; }, get test() { return test; }, get draw() { return draw; }, get ruled() { return ruled; }, get fold() { return X.fold; }, get hand() { return hand; }, get el() { return cam.el; },
    go(k, i = 0) { step = k; hand = null; cam.az += user.az; cam.el += user.el; cam.dist /= user.zoom; user.az = user.el = user.vaz = user.vel = 0; user.zoom = 1; cam.az = Math.atan2(Math.sin(cam.az + 0.6), Math.cos(cam.az + 0.6)) - 0.6; test = k === 'load' ? { i, set: false, t: 0, kg: 0, live: true } : null; },
    /** the picture of a step at once: at the start of its motion, or (rest) when that has come to its end */
    place(k, i = 0, rest = false) {
      api.go(k, i); frame(0, { instant: true }); if (rest) return;
      const tube = k === 'compress' || k === 'load'; join = tube ? 1 : 0; draw = k === 'pattern' ? 0 : 1; ruled = k === 'load' ? 1 : 0; stack = []; away = 1; wait = 0;
      Object.assign(X, { fold: k === 'load' ? table[i].fold : tube || k === 'join' ? table[0].fold : 0, cut: 0, push: 0, gold: 0, v: {} }); if (k === 'load') test = { i, set: false, t: 0, kg: 0, live: true };
    },
    /** can the model move on to this step in front of the visitor? Otherwise the figure fades to the start of the step. */
    leadsTo(k) { return k === 'join' ? join > 0 || X.fold > 20 : k === 'compress' || k === 'load' ? join >= 1 : join <= 0; },
    /** the picture belongs to the step: its text may stand beside it */
    get fits() { return step === 'pattern' ? join <= 0 && X.fold < 3 : step === 'fold' ? join <= 0 : step === 'join' ? X.fold > 20 : step === 'compress' ? join >= 1 && !stack.length : !test || test.set; },
    drag(deg) { hand = clamp(deg, 0, 60); test = null; if (step === 'pattern') step = 'fold'; },
    /** true when the motion of the step has come to its end */
    get done() { if (step === 'load' && hand === null) return !!test?.done; if (Math.abs(X.fold - goalFold()) > 0.15 || draw < 1) return false; return joined() ? join >= 1 && (step !== 'join' || X.cut >= 1) : join <= 0; },
    frame,
    /** places for labels, in world mm */
    at: {
      mountain: () => spot(1, 2, U2 - 13), mountain2: () => spot(0, 2, 13 - U2), valley: () => spot(1, 3.5, U2 - 11.8),
      arc: () => ({ x: 3 * M.h, y: join >= 1 ? -42.7 : parts[0].m.position.y - M.side, z: 0 }), // the last strip rises from the mat at the fold angle
      base: () => ({ x: 3 * M.h, y: ruleY() + 3.5, w: M.base, below: ruleY() - RULE.w - 9 }), top: () => weight.position,
    },
    project(p) { const v = new Vector3(p.x, p.y, p.z).project(stage.camera), [W, H] = stage.size; return [(v.x + 1) * 0.5 * W, (1 - v.y) * 0.5 * H]; },
    async warm() { plane.constant = 0; rule.visible = true; books.forEach((b, i) => { b.set(i ? 1 : 0.5); b.g.visible = true; }); [weight, ...push].forEach((m) => { m.visible = true; }); pose(); await stage.renderer.compileAsync(scene, stage.camera); stage.render(); books.forEach((b) => { b.g.visible = false; }); },
    dispose() { scale.dispose(); Object.values(words).forEach((t) => t.dispose()); contact.dispose(); stage.dispose(); },
  };
  return api;
}
