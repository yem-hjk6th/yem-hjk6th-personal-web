// Films that go on where the model ends (option `films` of a story, README section 6). The eye of the live picture goes to the place where a film was taken and arrives as the film's own camera
// stands or moves there; then the film plays in the same frame. Its file is asked for two steps before it is needed, never earlier. As long as it is not there, a picture of it lies on the model,
// thrown onto it from that place (lit.js, `lay`), so that street, trees and sky come up where they belong.
const RAD = Math.PI / 180, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/** the cut of the film that fits a picture of w x h: tall or wide */
export const cutOf = (F, w, h) => (F.tall && w / h < 1.1 ? F.tall : F.wide);
/** how the film lies on a picture of w x h: it fills it, and `hold` says which part stays where something has to go: 0 left or top, 1 right or bottom. k: px of the picture for one of the film */
export function lay(c, w, h) { const k = Math.max(w / c.size[0], h / c.size[1]); return { k, x: (w - c.size[0] * k) * c.hold[0], y: (h - c.size[1] * k) * c.hold[1] }; }
/** row q of a list, straight on between two rows and before the first one; after the last one it stands */
const rowAt = (rows, q) => { const n = rows.length - 1, i = clamp(Math.floor(q), 0, Math.max(0, n - 1)), b = rows[Math.min(n, i + 1)]; return rows[i].map((v, j) => v + (b[j] - v) * (Math.min(q, n) - i)); };
/** where the film's camera stands after u seconds, and its direction in degrees: [x, y, turn]. Before the film begins it comes along the same line with the same speed; at its end it stands */
export function eyeOf(F, c, u) { const r = rowAt(F.way, u * F.rate); return [r[0], r[1], r[c === F.tall ? 3 : 2]]; }
/** its lens after u seconds, in px of the film: length and middle. window: the film shows a smaller and smaller part of its first picture */
const lensAt = (F, c, u) => { if (!c.window) return c; const [x, y, w] = rowAt(c.window, Math.max(0, u * F.rate)), k = c.size[0] / w; return { f: c.f * k, mid: [(c.mid[0] - x) * k, (c.mid[1] - y) * k] }; };
/** the same in the words of view.js: the camera of a picture of w x h that shows what the film shows. far: how far before the eye the point in the middle stands, 50 ft are near enough for the ground at its feet */
export function camOf(F, c, u, w, h, far = F.far ?? 50) {
  const [x, y, turn] = eyeOf(F, c, u), az = (turn + 180) * RAD, L = lay(c, w, h), q = lensAt(F, c, u), s = (q.f * L.k) / far; // s: px for one foot at that distance
  return { at: [x - Math.cos(az) * far, y - Math.sin(az) * far, F.up], az, el: 0, h: h / s, k: 1 / far, x: (L.x + q.mid[0] * L.k - w / 2) / s, y: (h / 2 - L.y - q.mid[1] * L.k) / s };
}
/** how the first picture was taken, for lit.js: the eye, its directions to the right, up and ahead, and the lens in shares of the picture */
export function lensOf(F, c) { const [x, y, turn] = eyeOf(F, c, 0), a = Math.cos(turn * RAD), b = Math.sin(turn * RAD), [w, h] = c.size; return { at: [x, y, F.up], r: [b, -a, 0], u: [0, 0, 1], d: [a, b, 0], lens: [c.f / w, c.f / h, c.mid[0] / w, 1 - c.mid[1] / h] }; }
/** from one picture with depth to another as an eye flies: its place, its direction and its lens each go straight. between() of steps.js follows the point in the middle instead, which would lead the eye through a bow */
export function flight(a, b, p) {
  if (p <= 0) return a; if (p >= 1) return b; const m = (u, v) => u + (v - u) * p, dir = (az, el) => [Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el)], ka = a.k || 1e-3, eye = (c, k) => dir(c.az, c.el).map((v, i) => c.at[i] + v / k), A = eye(a, ka), B = eye(b, b.k);
  const az = a.az + ((((b.az - a.az) % 6.28319) + 9.42478) % 6.28319 - 3.14159) * p, el = m(a.el, b.el), k = ka * (b.k / ka) ** p, lens = a.h * ka * ((b.h * b.k) / (a.h * ka)) ** p, d = dir(az, el);
  return { at: A.map((v, i) => m(v, B[i]) - d[i] / k), az, el, h: lens / k, k, x: m((a.x ?? 0) * ka, b.x * b.k) / k, y: m((a.y ?? 0) * ka, b.y * b.k) / k };
}

/** the same picture with the point about which a visitor turns it as far from the eye as the place p (east, north); low: how far down the eye may go then, to where the eye of the film is; deep: the ground at its feet is drawn too (view.js) */
export function hinge(F, c) {
  const d = [Math.cos(c.el) * Math.cos(c.az), Math.cos(c.el) * Math.sin(c.az), Math.sin(c.el)], eye = c.at.map((v, i) => v + d[i] / c.k), far = Math.max(20, (eye[0] - F.turn[0]) * d[0] + (eye[1] - F.turn[1]) * d[1] + (eye[2] - F.up) * d[2]), q = far * c.k, at = eye.map((v, i) => v - d[i] * far);
  return { cam: { ...c, at, deep: 4, k: 1 / far, h: c.h * q, x: (c.x ?? 0) * q, y: (c.y ?? 0) * q }, low: Math.asin(clamp((F.up - at[2]) / far, -1, 1)) };
}

/** one film: a silent video that lies on under(), and its picture for the model */
function reel(name, F, V, under, changed) {
  let v = null, cut = null, plate = null, broken = false, refused = false, asked = false, gone = false, late = 0, last = 0, shot = 0, beat = 0, own = 0, up = 0, shown = 0, now = 0, was = '';
  // broken: there is no film to show; refused: the browser did not let it play; asked: a press of the visitor has started it once; gone: it was waited for in vain this time; late: how long it has been waited for; last: where its own clock was seen last; shot: the second of the film that is on the screen
  // own, up: how far the film and its picture on the model have come up since they arrived; shown: how much of the film the story asks for and has; now: the same, less while a visitor turns the model
  const there = () => Boolean(v && !broken && !refused && v.readyState > 2 && !v.seeking), stands = () => there() || Boolean(own > 0 && v && !broken && (v.seeking || v.readyState === 2)); // stands: a film that waits for more data keeps its last picture
  const play = () => { const e = v; e.play()?.catch?.((x) => { if (e === v && x.name === 'NotAllowedError') { refused = true; changed(); } }); };
  const seek = (u) => { v.currentTime = last = u; };
  const drop = () => { clearTimeout(beat); const old = v; v = cut = null; if (old) { old.pause(); old.removeAttribute('src'); old.load(); old.remove(); } if (plate) V.drop(plate); plate = null; broken = refused = asked = gone = false; late = last = shot = own = up = shown = now = 0; was = ''; };
  return {
    name, F, drop, get el() { return v; }, get now() { return now; }, get up() { return up; }, get plate() { return plate; }, get gone() { return gone; }, get shot() { return shot; }, get busy() { return Boolean(v) && (there() && !gone && own < 1 || up > 0 && up < 1); },
    cue(flow) { gone = false; late = 0; if (!flow) shown = 0; },
    /** a press of the visitor: a browser that refuses a film by itself lets it play now, and later too; a film that could not be loaded is asked for once more */
    wake() { if (gone || refused || v?.error) { gone = false; late = 0; last = v?.currentTime ?? 0; } if (v?.error) { broken = asked = false; v.load(); } if (!v?.src || asked && !refused) return; asked = true; refused = false; play(); },
    look() { F.rests = gone || !stands(); },
    load(w, h) {
      const c = cutOf(F, w, h); if (c === cut) return; drop(); cut = c; const e = (v = document.createElement('video')), mine = () => e === v; Object.assign(e, { muted: true, playsInline: true, disablePictureInPicture: true, preload: 'auto', tabIndex: -1, className: 'rv-film' }); for (const n of ['muted', 'playsinline']) e.setAttribute(n, ''); e.setAttribute('aria-hidden', 'true'); e.style.visibility = 'hidden';
      for (const n of ['canplay', 'seeked', 'error']) e.addEventListener(n, () => { if (!mine()) return; if (n === 'error') broken = true; changed(); }); if (navigator.connection?.saveData) broken = true; else e.src = c.src; under().after(e);
      fetch(c.plate).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(c.plate)))).then((b) => createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then((image) => { if (!mine()) { image.close(); return; } plate = V.still({ image, ...lensOf(F, c) }); changed(); }).catch((x) => console.warn('film:', x));
    },
    clock(t, dt, b) {
      if (!v || t + dt < b || t - b > (v.duration || F.seconds) - 0.02 || gone || v.ended) return t + dt; const ran = there() ? v.currentTime - last : 0; if (there()) last = v.currentTime; // ran: what it has played since the last picture, without the jumps of show()
      if (ran > 0) late = 0; else if ((late += dt) > (broken || refused ? 1 : 4)) { gone = !stands(); return t + dt; } return t + dt * clamp(1 + 4 * (b + v.currentTime - t), 0, 1.5);
    },
    /** f: { u: second of the film, a: how much of it is to be seen, stay }; less: it goes away under another film */
    show(f, dt, { on, room, lit, away, less }) {
      if (!v) return; if (!broken && !v.seeking && v.readyState > 1) shot = v.currentTime; own = gone ? 0 : there() ? Math.min(1, own + dt / 0.3) : stands() ? own : 0; up = plate && (!F.instead || gone || !on && !stands()) ? Math.min(1, up + dt / 0.3) : 0; shown = f ? Math.max(0, Math.min(f.a, own, f.stay ? shown : 1) - less) : 0; now = shown * away;
      const a = now * lit, box = [room.x, ...room, a.toFixed(3)].join(); if (box !== was) { was = box; Object.assign(v.style, { left: `${room.x}px`, width: `${room[0]}px`, height: `${room[1]}px`, objectPosition: `${cut.hold[0] * 100}% ${cut.hold[1] * 100}%`, opacity: a.toFixed(3), visibility: a > 0.002 ? 'visible' : 'hidden' }); }
      clearTimeout(beat); if (broken || refused || !v.src) return; const end = (v.duration || F.seconds) - 0.02, u = f ? clamp(f.u, 0, end) : 0, off = Math.abs(v.currentTime - u);
      if (on && f && f.u > -0.03 && f.u < end) { if (!v.seeking && off > (v.paused ? 0.06 : 0.5)) seek(u); if (v.paused) play(); beat = setTimeout(() => v?.pause(), 400); } // no picture for a while: the figure rests, and its film too
      else { if (!v.paused) v.pause(); if (off > 0.03 && !v.seeking && v.readyState > 0) seek(u); }
    },
    into(c, room, k) { if (!v || now < 0.004) return; const L = lay(cut, room[0], room[1]); c.save(); c.globalAlpha = now; c.beginPath(); c.rect(room.x * k, 0, room[0] * k, room[1] * k); c.clip(); c.drawImage(v, (room.x + L.x) * k, L.y * k, cut.size[0] * L.k * k, cut.size[1] * L.k * k); c.restore(); },
  };
}

/** the films of a story on the page, one above the other on `below`, the canvas of the model, in the order of `films`. changed(): something has arrived, the picture has to be drawn again */
export function createFilms(films, V, below, changed = () => {}) {
  let away = 1; const all = [], of = (name) => all.find((r) => r.name === name); // away: 0 while a visitor has turned the model
  for (const [name, F] of Object.entries(films)) { const i = all.length; all.push(reel(name, F, V, () => all.slice(0, i).findLast((r) => r.el)?.el ?? below, changed)); }
  return {
    of, /** the highest film on the page */ get top() { return all.findLast((r) => r.el)?.el ?? below; }, /** how much of a film is to be seen */ get seen() { return Math.max(...all.map((r) => r.now)); }, get busy() { return away > 0 && away < 1 || all.some((r) => r.busy); }, stop() { for (const r of all) r.drop(); away = 1; },
    /** a step begins; flow: the story has come to it by itself, so the last picture of the film before may stay */
    cue(flow = false) { for (const r of all) r.cue(flow); }, /** directly from a press of the visitor */ wake() { for (const r of all) r.wake(); },
    /** before each picture: as long as a film is not there, the eye rests where it begins (the word `follow` in steps.js) */
    look() { for (const r of all) r.look(); },
    /** asks for a film and its picture, in the cut that fits a picture of w x h */
    load: (name, w, h) => of(name).load(w, h),
    /** the next second of the step; b: the second at which the film begins. The film runs by its own clock and the step goes with it, a little slower or faster until both agree. A film that does not come, or whose own clock stands, is waited for four seconds, one that cannot come for one; then the time goes on without it: its picture lies on the model, or the last one that was seen stays */
    clock: (name, t, dt, b) => of(name).clock(t, dt, b),
    /** the word for what is seen, for the line below the picture: `words` of the film [[from this second on, word], …], else it is realistic; '' while the model is seen */
    word(S) { const r = all.findLast((x) => x.now > 0.5), q = r ?? (S.plate > 0.2 ? of(S.plateOf) : null); return q ? q.F.words?.findLast(([s]) => s <= (r ? r.shot : 0))?.[1] ?? 'Realistic' : ''; },
    /** one picture. S.films: { name: { u, a, stay } }, S.plate: how much of the picture of the film S.plateOf lies on the model; on: the story runs; room: the free picture; lit: how bright it is; hand: a visitor has turned the model, which is seen again then. True: a film covers the model, which need not be drawn nor seen */
    show(S, dt, { on, room, lit = 1, hand = false }) {
      away = clamp(away + (hand ? -dt : dt) / 0.25); let full = false, lost = false; for (let i = all.length - 1; i >= 0; i--) { const r = all[i]; r.show(S.films?.[r.name], dt, { on, room, lit, away, less: full ? 1 : lost ? dt / 0.3 : 0 }); if (r.now > 0.999) full = true; if (r.gone && S.films?.[r.name]) lost = true; }
      const r = of(S.plateOf); S.plate = r ? (S.plate ?? 0) * r.up * away : 0; if (S.plate > 0) V.lay(r.plate); return full && !hand;
    },
    /** the films as they are seen now, into a copy of the picture; k: dots for one px */
    into(c, room, k) { for (const r of all) r.into(c, room, k); },
  };
}
