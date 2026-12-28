// The film that goes on where the live model ends; used by skyline/mount.js and tower/mount.js. Its first seconds are the flight of the eye from the last view of the model down to the film,
// rendered in the scene of the film, with one row of the camera for every picture (way.js). They begin in the dark and their light comes up over the model, which stands in the same place to the
// pixel; then the model goes. The video lies over the canvas and the step follows its clock. The same words as in revitview/film.js: cut, hold, lay.
// A film that does not load: the model flies the same way and rests on the first picture of the film.
const RAD = Math.PI / 180, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), soft = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
const GONE = [16, 34], REST = 4, LATE = 4, TAIL = 0.35, LEAD = 0.017; // pictures between which the model goes. Seconds: the first picture stands when there is no film; a film is waited for; before its end the figure starts to go dark; from the drawing of a picture to the screen

/** the cut of the film that fits a picture of w x h: tall or wide */
export const cutOf = (F, w, h) => (w / h < 1.1 ? F.tall : F.wide);
/** how the film lies on a picture of w x h: it fills it, the middle stays the middle. k: px of the picture for one of the film */
export function lay(c, w, h) { const k = Math.max(w / c.size[0], h / c.size[1]); return { k, x: (w - c.size[0] * k) / 2, y: (h - c.size[1] * k) / 2 }; }
/** the camera of a picture of w x h goes to the place, the direction and the lens of the film at its picture k; u: 0 where it is, 1 there */
export function aim(cam, c, k, u, w, h) {
  const n = c.way.length - 1, q = clamp(k, 0, n), i = Math.min(n - 1, Math.floor(q)), [x, y, z, head, slope, f, cx, cy] = c.way[i].map((v, j) => v + (c.way[i + 1][j] - v) * (q - i)), L = lay(c, w, h), near = cam.near, t = Math.tan((cam.fov * RAD) / 2), s = t * cam.aspect;
  const a = head * RAD, e = slope * RAD, was = cam.quaternion.clone(); cam.position.lerp({ x, y, z }, u); const p = cam.position; cam.lookAt(p.x + Math.cos(e) * Math.cos(a), p.y + Math.cos(e) * Math.sin(a), p.z + Math.sin(e)); const to = cam.quaternion.clone(); cam.quaternion.copy(was).slerp(to, u);
  const g = [(-L.x / L.k - cx) / f, ((w - L.x) / L.k - cx) / f, (cy + L.y / L.k) / f, (cy - (h - L.y) / L.k) / f].map((v, j) => near * ([-s, s, t, -t][j] * (1 - u) + v * u)); cam.projectionMatrix.makePerspective(g[0], g[1], g[2], g[3], near, cam.far, cam.coordinateSystem); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
}

/** F: way.js; v: the video of the figure, without a file; changed(): something has arrived, the picture has to be drawn again */
export function createFilm(F, v, changed) {
  const start = F.start / F.rate, long = F.count / F.rate; let cut = null, asked = false, still = false, bad = false, late = 0, beat = 0, seen = null, was = ''; // asked: for a file or the still picture; still: no film at all; bad: no film this time; seen: { t, at } the picture of the film on the screen, and when it came
  const fail = () => { bad = true; seen = null; v.removeAttribute('src'); v.load(); changed(); }; // without a file the video shows its first picture
  for (const n of ['canplay', 'seeked', 'error']) v.addEventListener(n, () => { if (n === 'error' && v.getAttribute('src')) fail(); else changed(); });
  v.requestVideoFrameCallback?.(function on(now, m) { seen = { t: m.mediaTime, at: m.expectedDisplayTime ?? now }; v.requestVideoFrameCallback(on); });
  const there = () => v.readyState > 2 && !v.seeking, play = () => { v.play()?.catch?.((e) => { if (e.name === 'NotAllowedError') { still = true; fail(); } }); };
  const picture = () => { const t = v.currentTime, s = seen && Math.abs(seen.t - t) < 0.15 ? seen : null; return v.paused || !s ? Math.round((s ? s.t : t) * F.rate) : Math.floor((s.t + clamp((performance.now() - s.at) / 1000 + LEAD, 0, 0.1)) * F.rate + 0.02); }; // which one will be on the screen together with what is drawn now
  const first = () => { v.poster = v.dataset[cut === F.tall ? 'tallStill' : 'wideStill']; };
  return {
    start, long, get bad() { return bad; }, get cut() { return cut; },
    /** which cut fits; a film that was asked for comes in the new cut */
    size(w, h) { const c = cutOf(F, w, h); if (c === cut) return; cut = c; if (asked && still) first(); else if (asked) this.load(true); },
    load(again = false) {
      if (!cut || (asked && !again)) return; asked = true; late = 0; seen = null; first(); still = bad = Boolean(navigator.connection?.saveData); if (bad) v.removeAttribute('src'); else { v.preload = 'auto'; v.src = v.dataset[cut === F.tall ? 'tall' : 'wide']; } v.load();
    },
    /** the still picture only, for visitors who asked for less motion */
    rest() { if (asked || !cut) return; asked = still = bad = true; first(); },
    /** the next second after u; Infinity: the end */
    next(u, dt) {
      if (bad) { if (u + dt < start + REST) return u + dt; asked = still; return Infinity; } if (v.ended || u >= long - TAIL) return Infinity; // the next round asks again for a film that did not come
      const off = v.currentTime - u; if (there() && off > 0 && off < 0.6) { late = 0; return v.currentTime; } if ((late += dt) < LATE) return u; fail(); if (u <= start) return u; asked = false; return Infinity;
    },
    /** one picture: u: second, null: not in the film; run: it plays. -> how much of the model is still to be seen and where its eye is; null: the model is alone */
    show(u, run) {
      clearTimeout(beat); if (u === null) { if (!v.paused) v.pause(); if (was !== 'off') { was = 'off'; v.style.cssText = ''; } seen = null; late = 0; return null; }
      if (!bad && v.getAttribute('src')) {
        if (!v.seeking && v.readyState > 0 && Math.abs(v.currentTime - u) > (run ? 0.6 : 0.034)) v.currentTime = u + 0.004; // a little after the beginning of the picture, so that it is this one and not the one before it
        if (!run) { if (!v.paused) v.pause(); } else { if (v.paused && !v.ended) play(); beat = setTimeout(() => v.pause(), 400); } // no picture for a while: the figure rests, and its film too
      }
      const at = u * F.rate, here = there(), flat = bad || !(here || seen), k = flat ? at : here ? picture() : Math.round(seen.t * F.rate); // flat: without a picture of the film the model flies alone and rests on the still picture
      const a = soft((flat ? at - F.start + 10 : k) / 10), left = flat ? Number(a < 1) : 1 - soft((k - GONE[0]) / (GONE[1] - GONE[0]));
      const css = `visibility:${a > 0 ? 'visible' : 'hidden'};opacity:${a.toFixed(3)};mix-blend-mode:${!flat && left > 0 ? 'lighten' : 'normal'}`; if (css !== was) { was = css; v.style.cssText = css; } return { k: Math.min(k, F.start), left, bare: soft(k / 14), cut };
    },
    stop() { clearTimeout(beat); v.pause(); v.removeAttribute('src'); v.load(); },
  };
}
