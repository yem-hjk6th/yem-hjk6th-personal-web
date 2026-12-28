// Clock, buttons, the blue cut and its sections for the panel that was measured three ways. The 3D scene comes with the first look at the figure.
// One round of three shots, about 14 s: the same cut moves over all three measurements and rests where photogrammetry misses the most plastic; then the scan and the stereo
// camera come one after the other, large, with their section across the whole figure. In the sections the gold is always the scan and stays; only the blue line changes.
// Where the line leaves a section, a small arrow says so once the cut rests; in the large section the height stands beside it.
// The round runs once, while most of the figure is in view, and ends with all three side by side. After that the visitor turns, cuts and compares.
import { clamp, lerp, smooth } from '../printcell/pack.js';
import { reserve, run } from '../stairbuild/figure.js';
import { stand } from '../firstpicture.js';
import { inView } from '../inview.js';
import { KINDS } from './data.js';

const FROM = 98, STOP = -26.75; // mm: the cut in the first picture, near the upper end of the right side; and where it rests: on this line photogrammetry misses 42 mm of plastic on that side, half a millimeter less than on the worst one, and the beads stand clear of each other
const SWEEP = 4, REST = 3.2, SHOTS = [SWEEP + REST, 3, 3.6], ORDER = [null, 0, 2]; // s: all three, scan, stereo camera; what stands in each shot
const MARKED = 2.1; // mm above the board of its section: a line over the part of a section that belongs to the outlined side
const GROW = 0.7, TURN = 0.9, MARK = 0.35, BLEND = 0.4, CALM = 0.15; // s: a panel grows, a surface changes into the next one, a mark comes, one picture gives way to all three; the cut rests
const GOLD = '#f2c14e', BLUE = '#a3c8ff', GRAY = '#8a8d94', PALE = '#c8c8c8', unit = (k) => KINDS.map((_, i) => (i === k ? 1 : 0));

export function mountThreeScans(fig) {
  const $ = (s) => fig.querySelector(s), all = (s) => [...fig.querySelectorAll(s)], rm = matchMedia('(prefers-reduced-motion: reduce)'), W = JSON.parse(fig.dataset.words), canvas = $('canvas.gl'), flat = $('canvas.cut'), ctx = flat.getContext('2d'), old = $('canvas.old'), past = old.getContext('2d'), BEAD = parseFloat(W.bead); // mm, typical height of a bead in the scan
  const play = $('[data-act="play"]'), diffB = $('[data-act="diff"]'), splitB = $('[data-act="split"]'), halves = all('.halves span'), missed = $('.missed'), here = $('.here'), grip = $('.grip'), note = $('[data-out="note"]'), picks = all('[data-pick]'), heads = all('[data-head]'), rowsB = all('[data-row]'), tags = all('.side'), first = stand(320);
  let S = null, D = null, w = 0, h = 0, small = false, tight = false, L = null, held = false, y = rm.matches ? STOP : FROM, jump = null, dip = 1, early = null, last = '', rest = 0, font = '', last3d = '', turned = 0;
  let shot = rm.matches ? SHOTS.length : 0, at = 0, playing = !rm.matches; // the round: which shot, seconds in it; SHOTS.length: it is over
  let calm = 0, was = y, off = 0; // how long the cut has rested, s; the arrows, 0..1
  let k = 0, single = false, grow = 0, home = 0, mixA = unit(0), mixB = unit(0), turn = 1, mark = [0, 0, 0], diff = 0, wantDiff = false, split = 0, wantSplit = false, ghost = 0, said = '', part = '';
  const mix = () => { const u = smooth(turn); return mixA.map((a, i) => lerp(a, mixB[i], u)); }, ratio = () => Math.min(2, Math.max(1.5, devicePixelRatio || 1)), type = (px) => `${px}px ${font ||= getComputedStyle(fig).fontFamily}`;

  // ---- where everything stands, px. at: picture of a panel; span: mm across it; x0, x1, base: its section; mm: px for one millimeter of height; up, low: how far the section reaches, mm
  function layout() {
    const E = D.edge;
    if (small) { // three small panels side by side, their sections below each other
      const cw = w / 3, top = h * 0.305, rh = (h * 0.685) / 3, one = h * 0.106; // below and above the large section one line of numbers has room
      L = { all: KINDS.map((_, i) => ({ at: [i * cw, 24, cw, cw * 0.95], span: 290, x0: 6, x1: w - 51, base: Math.round(top + rh * (i + 1) - rh * 0.27), mm: rh * 0.31, up: 1.7, low: 0.85, el: 1.1 })), one: { at: [0, 2, w, h * 0.61], span: 298, x0: 6, x1: w - 51, base: Math.round(h - 0.95 * one - 19), mm: one, up: 1.75, low: 0.95, el: 0.98 } };
    } else {
      const left = 50, right = 44, cw = (w - left - right) / 3, names = heads[0].parentElement, top = Math.max(40, names.offsetTop + names.offsetHeight + 2), mm = Math.min(0.066 * h, 0.13 * cw), low = Math.round(h - 1.75 * mm - 4), ph = Math.min(cw * 0.96, low - 2.4 * mm - top), wide = (284 * cw * 0.96) / ph, base = Math.min(low, Math.round(top + ph + 3.1 * mm + 0.12 * h)); // a low, wide window: smaller panels; a high one: the sections stay near them
      const bw = w * 0.74, bh = h * 0.655, big = Math.max(290, (bw * 262) / bh), m = h * 0.106;
      L = { all: KINDS.map((_, i) => { const c = left + (i + 0.5) * cw, half = (E / wide) * cw; return { at: [left + i * cw, top, cw, ph], span: wide, x0: c - half, x1: c + half, base, mm, up: 3.1, low: 1.75, el: 1.08 }; }), one: { at: [(w - bw) / 2, 2, bw, bh], span: big, x0: 66, x1: w - 40, base: Math.round(h - 1.05 * m - 20), mm: m, up: 1.8, low: 1.05, el: 1.0 } };
    }
    const v = L.all[1], half = D.head.size[0] / 2; tight = small || v.base - MARKED * v.mm - S.project(v, [half, -half, 3.4])[1] < here.offsetHeight + 24; // no room between panel and section for the sentence: it goes into the headline
  }
  const between = (a, b, u) => ({ ...Object.fromEntries(['span', 'x0', 'x1', 'base', 'mm', 'up', 'low', 'el'].map((q) => [q, lerp(a[q], b[q], u)])), at: a.at.map((v, i) => lerp(v, b.at[i], u)) });

  function views() { // what is drawn now: panels in the picture, sections below them
    const m = mix(), parted = split > 0 ? { mix: m.map((a, i) => lerp(a, i ? 0 : 1, smooth(split))), below: m } : { mix: m }, e = smooth(grow); // split: behind the cut stands the scan
    if (e <= 0) return L.all.map((v, i) => ({ ...v, mix: unit(i), lit: 1, diff }));
    return [...(e < 1 ? L.all.map((v, i) => ({ ...v, mix: unit(i), lit: i === home ? 0 : 1 - smooth(grow * 1.8), diff })) : []), { ...between(L.all[home], L.one, e), ...parted, lit: 1, diff }];
  }

  // ---- sections on a flat canvas over the 3D picture: gold the scan, blue the measurement
  function section(s, m, a, prof, told = false) { // told: the arrows with their numbers
    if (a < 0.01) return; const { rows, none } = prof, N = D.N, X = (i) => s.x0 + ((s.x1 - s.x0) * i) / (N - 1), Z = (z) => s.base - z * s.mm, val = (i) => rows[0][i] * m[0] + rows[1][i] * m[1] + rows[2][i] * m[2], b = dip * a, large = s.mm > 45;
    ctx.save(); ctx.beginPath(); ctx.rect(s.x0 - 2, s.base - s.up * s.mm, s.x1 - s.x0 + 4, (s.up + s.low) * s.mm); ctx.clip();
    ctx.globalAlpha = b; ctx.fillStyle = GOLD; ctx.beginPath(); ctx.moveTo(X(0), s.base); for (let i = 0; i < N; i++) ctx.lineTo(X(i), Z(Math.max(0, rows[0][i]))); ctx.lineTo(X(N - 1), s.base); ctx.fill();
    ctx.globalAlpha = a * 0.7; ctx.strokeStyle = GRAY; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X(0), s.base + 0.5); ctx.lineTo(X(N - 1), s.base + 0.5); ctx.stroke();
    ctx.globalAlpha = b; const ink = ctx.createLinearGradient(0, s.base - s.up * s.mm, 0, s.base + s.low * s.mm), soft = small ? 0.16 : 0.1; ink.addColorStop(0, 'rgba(163,200,255,0)'); ink.addColorStop(soft, BLUE); ink.addColorStop(1 - soft, BLUE); ink.addColorStop(1, 'rgba(163,200,255,0)'); ctx.strokeStyle = ink; ctx.lineWidth = large ? 2 : small ? 1.5 : 1.8; ctx.lineJoin = 'round'; ctx.beginPath(); let pen = false; for (let i = 0; i < N; i++) { if (m[2] > 0.5 && none[i]) { pen = false; continue; } const p = X(i), q = Z(val(i)); if (pen) ctx.lineTo(p, q); else ctx.moveTo(p, q); pen = true; } ctx.stroke(); ctx.restore();
    if (off > 0.01) beyond(s, X, (i) => (m[2] > 0.5 && none[i] ? 0 : val(i)), b * off, told);
  }
  function beyond(s, X, val, a, told) { // the greatest value of every piece of the line that leaves the section, the greatest of all first; an arrow needs 8 px, a number stands only where it is clear of the others
    const found = []; let one = null; for (let i = 0; i < D.N; i++) { const z = val(i), side = z > s.up ? 1 : z < -s.low ? -1 : 0; if (side !== one?.side) one = side ? { side, z: 0 } : null; if (!one) continue; if (!one.z) found.push(one); if (Math.abs(z) > Math.abs(one.z)) { one.z = z; one.x = X(i); } }
    const set = [], said = [], clear = (list, q, d) => list.every((o) => o.side !== q.side || Math.abs(o.x - q.x) >= d); found.sort((p, q) => Math.abs(q.z) - Math.abs(p.z)); ctx.globalAlpha = a; ctx.fillStyle = BLUE; ctx.font = `600 ${type(13)}`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    for (const q of found) { if (!clear(set, q, 8)) continue; set.push(q); const edge = s.base - (q.side > 0 ? s.up : -s.low) * s.mm; ctx.beginPath(); ctx.moveTo(q.x, edge); ctx.lineTo(q.x - 4, edge + 7 * q.side); ctx.lineTo(q.x + 4, edge + 7 * q.side); ctx.fill(); if (!told || !clear(said, q, 34)) continue; said.push(q); ctx.fillText(`${q.z < 0 ? '\u2212' : ''}${Math.abs(q.z).toFixed(1)}`, clamp(q.x, s.x0 + 12, s.x1 - 12), edge + (q.side > 0 ? -4 : 14)); }
  }
  function lay(p, a) { // the cut on a panel
    ctx.globalAlpha = dip * a; ctx.strokeStyle = BLUE; ctx.lineWidth = 1.8; ctx.lineJoin = 'round'; ctx.beginPath(); let pen = false; for (let i = 0; i < p.length; i += 3) { if (!p[i + 2]) { pen = false; continue; } if (pen) ctx.lineTo(p[i], p[i + 1]); else ctx.moveTo(p[i], p[i + 1]); pen = true; } ctx.stroke();
  }
  function line(pts, a, width = 1.2, color = BLUE) { if (a < 0.01) return; ctx.globalAlpha = a; ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.beginPath(); pts.forEach(([p, q], i) => (i ? ctx.lineTo(p, q) : ctx.moveTo(p, q))); ctx.stroke(); }
  function bar(s, a) { // one millimeter: left of the section, on a phone right of it
    if (a < 0.01) return; const side = small ? 1 : -1, x = small ? s.x1 + 9 : s.x0 - 13, u = s.base - s.mm; for (const q of [s.base, u]) line([[x - 4, q], [x + 4, q]], a, 1.2, PALE); line([[x, s.base], [x, u]], a, 1.2, PALE);
    ctx.fillStyle = PALE; ctx.font = type(small ? 13 : 14); ctx.textAlign = small ? 'left' : 'right'; ctx.textBaseline = 'middle'; ctx.fillText('1 mm', x + side * 7, (s.base + u) / 2 + 1);
  }
  // ---- the one thing to see in a shot. All three: the side of the panel where photogrammetry finds little, with a sentence on a line below it, or in the headline where there is no room.
  // Scan: the typical height of a bead as a level through the section. Photogrammetry, when it is chosen: the same side, large.
  const resting = () => !single && !shot && at >= SWEEP;
  function marks(v) {
    const [scan, one, three] = mark.map((a) => smooth(a) * dip), H = D.head.size[0] / 2, p = three > 0 ? L.all[1] : v, photo = Math.max(one, three);
    if (scan > 0.01) { const z = v.base - BEAD * v.mm; ctx.setLineDash([7, 5]); line([[v.x0, z], [lerp(v.x0, v.x1, scan), z]], 1, 1.5); ctx.setLineDash([]); ctx.globalAlpha = scan; ctx.fillStyle = BLUE; ctx.font = `600 ${type(small ? 14 : 16)}`; ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic'; ctx.fillText(W.bead, v.x1, z - 0.3 * v.mm); }
    if (photo > 0.01) line([[H, H], [0, 0], [H, -H], [H, H], [0, 0]].map(([a, b]) => S.project(p, [a, b, 3.4])), photo, 1.8);
    const short = tight ? photo : one; missed.style.opacity = short.toFixed(2); if (short > 0) { const [px, py] = S.project(p, [H * 0.66, H * 0.1, 3]); missed.textContent = three > 0 ? part : W.found.replace('%', part); missed.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px) translate(-50%,-50%)`; }
    const long = tight ? 0 : three; here.style.opacity = long.toFixed(2); if (three > 0.01) { // from the side of the panel down to the same side of the section
      const [px, py] = S.project(p, [H, -H, 3.4]), X = (x) => p.x0 + ((p.x1 - p.x0) * (x + D.edge)) / (2 * D.edge), z = p.base - (small ? 1.6 : MARKED) * p.mm, a = X(Math.abs(y)), b = small ? X(H) : px;
      line([...(small ? [[b, z + 5]] : [[px, py]]), [b, z], [a, z], [a, z + 5]], three, 1.8); here.style.transform = `translate(${(px - 9).toFixed(1)}px,${(py + 16).toFixed(1)}px) translate(-100%,0)`;
    }
  }
  // the four sides of the panel in the difference view: how much of the plastic was found there, and how far off the heights typically are
  const SIDES = { left: [-1, 0.16], top: [0, 1], right: [1, 0.16], bottom: [0, -1] }; let sidesOf = -1;
  function sides(v) {
    const on = k > 0 && single ? diff * (1 - split) * smooth(grow * 2 - 1) : 0; if (on > 0 && sidesOf !== k) { sidesOf = k; const n = D.head.num[KINDS[k]]; tags.forEach((t) => { const q = n[t.dataset.side]; t.children[0].textContent = W.found.replace('%', `${Math.round(q.found * 100)}%`); t.children[1].textContent = W.off.replace('%', q.typical.toFixed(1)); }); }
    const a = (on * Math.min(turn, 1)).toFixed(2); tags.forEach((t) => { t.style.opacity = a; if (on <= 0) return; const [sx, sy] = SIDES[t.dataset.side], [px, py] = S.project(v, [sx * 92, sy * 98, 3]); t.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px) translate(-50%,-50%)`; });
  }

  function draw(dt) {
    const v = views(), prof = D.row(y), e = smooth(grow), r = ratio(), others = 1 - smooth(grow * 1.8); const seen = [turn, grow, diff, split, split ? y : '', w, h, k, S.stage.user.az.toFixed(5), S.stage.user.el.toFixed(5)].join(); if (seen !== last3d || S.stage.user.held) { last3d = seen; S.draw(v, { cut: y, dt }); }
    const fw = Math.round(w * r), fh = Math.round(h * r); if (flat.width !== fw || flat.height !== fh) { flat.width = fw; flat.height = fh; } ctx.setTransform(r, 0, 0, r, 0, 0); ctx.globalAlpha = 1; ctx.clearRect(0, 0, w, h);
    const big = v[v.length - 1], az = Math.abs(S.stage.user.az), E = D.edge, end = S.project(big, [E, y, 0]);
    sides(big); v.forEach((s) => { if (s.lit > 0.01) lay(S.trace(s.below ? { ...s, mix: s.below } : s, y, prof.rows, prof.none), s.lit); });
    halves.forEach((t, i) => { const a = smooth(split) * dip * clamp((i ? y + E - 14 : E - 14 - y) / 16); t.style.opacity = a.toFixed(2); if (a <= 0) return; const [px, py] = S.project(big, [-E + 7, y + (i ? -7 : 7), 3]); t.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px) translate(0,${i ? 0 : -100}%)`; });
    if (e < 1) L.all.forEach((s, i) => { if (!(e > 0 && i === home)) section(s, unit(i), e > 0 ? others : 1, prof); }); if (e > 0) section(big, mix(), 1, prof, true);
    if (e <= 0 || home === 0) bar(e > 0 ? big : L.all[0], 1); else { bar(L.all[0], others); bar(big, smooth(grow * 2 - 1)); }
    if (!small && e > 0) { const a = 0.45 * smooth(grow * 2 - 1) * dip * (1 - smooth(az / 0.5)), top = big.base - big.up * big.mm - 18, b = S.project(big, [-E, y, 0]); line([[b[0], b[1] + 4], [big.x0, top]], a); line([[end[0], end[1] + 4], [big.x1, top]], a); } // the section is the cut, enlarged
    const join = (1 - smooth(az / 0.12)) * dip * (1 - smooth(grow * 2.5)); if (join > 0.01) { // the cut runs on between the panels
      const ends = L.all.map((s) => [S.project(s, [-E, y, 0]), S.project(s, [E, y, 0])]), out = small ? 0 : 14; line([[ends[0][0][0] - out, ends[0][0][1]], ends[0][0]], join * 0.55); [0, 1].forEach((i) => line([ends[i][1], ends[i + 1][0]], join * 0.55)); line([ends[2][1], [ends[2][1][0] + out, ends[2][1][1]]], join * 0.55);
    }
    marks(big); ctx.globalAlpha = 1;
    const gx = Math.min(w - 15, end[0] + (small ? 4 : 26)); grip.style.transform = `translate(${gx.toFixed(1)}px,${end[1].toFixed(1)}px) translate(-50%,-50%)`; grip.style.opacity = (dip * (1 - ghost)).toFixed(2); old.style.opacity = ghost.toFixed(3);
    const names = (1 - smooth(grow * 2)) * (1 - ghost); for (const b of [...heads, ...rowsB]) { b.style.opacity = names.toFixed(2); b.style.visibility = names < 0.01 ? 'hidden' : ''; }
  }

  function say(force) {
    const key = [single, k, wantDiff, wantSplit, small, tight, shot === 0, resting()].join(); if (key === said && !force) return; said = key; const id = single ? KINDS[k] : 'all'; fig.dataset.now = id; fig.dataset.diff = String(wantDiff); fig.dataset.round = shot < SHOTS.length ? 'on' : 'over';
    picks.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pick === id))); diffB.setAttribute('aria-pressed', String(wantDiff)); splitB.setAttribute('aria-pressed', String(wantSplit)); if (k) halves[1].textContent = picks[k + 1].textContent;
    note.textContent = wantSplit ? W.note_split[id] : wantDiff ? W.note_diff[id] : tight && resting() ? here.textContent : single || !shot ? W.note[id] : W.note.end;
  }
  const texts = () => [...[W.note, W.note_diff, W.note_split].flatMap((o) => Object.values(o)), ...(tight ? [here.textContent] : [])];
  const label = () => { play.textContent = playing ? W.pause : W.play; };
  function keep() { last3d = ''; draw(0); old.width = flat.width; old.height = flat.height; past.fillRect(0, 0, old.width, old.height); past.drawImage(canvas, 0, 0, old.width, old.height); past.drawImage(flat, 0, 0); ghost = 1; } // the picture as it is now lies over the next one and fades
  function show(to) { // a measurement, or null for all three side by side
    if (to === null) { if (grow > 0 && !rm.matches) keep(); single = wantSplit = false; grow = split = 0; turn = 1; } else {
      if (!single) { home = to; if (grow <= 0 || to === k) mixA = mixB = unit(to); else { mixA = mix(); mixB = unit(to); } turn = grow <= 0 || to === k ? 1 : 0; single = true; } else if (to !== k) { mixA = mix(); mixB = unit(to); turn = 0; home = to; } k = to; if (!k) wantSplit = false;
    } if (rm.matches) { grow = single ? 1 : 0; turn = 1; } rest = 0; say(true); live.kick();
  }
  const over = () => { if (shot < SHOTS.length) { shot = SHOTS.length; at = 0; } playing = false; label(); say(true); }; // the visitor takes over
  function start() { shot = at = 0; playing = true; wantDiff = false; if (single) show(null); if (rm.matches) y = STOP; else jump = FROM; const u = S.stage.user; u.vaz = u.vel = 0; label(); say(true); }
  function next() { shot += 1; at = 0; if (shot < SHOTS.length) show(ORDER[shot]); else { playing = false; show(null); label(); } }

  const glide = (u, r = 0.2) => (u < r ? (u * u) / (2 * r) : u < 1 - r ? u - r / 2 : 1 - r - ((1 - u) * (1 - u)) / (2 * r)) / (1 - r); // even speed with soft ends
  const to = (v, goal, s, dt) => (v === goal ? v : rm.matches ? goal : goal > v ? Math.min(goal, v + dt / s) : Math.max(goal, v - dt / s));
  function tick(real) {
    const dt = first(real), u = S.stage.user;
    if (jump !== null) { dip = Math.max(0, dip - dt / 0.2); if (!dip) { y = jump; jump = null; } } else if (dip < 1) dip = Math.min(1, dip + dt / 0.25);
    else if (playing && view.now && !held && dt > 0.002) { at += dt; if (!shot && !rm.matches) { y = lerp(FROM, STOP, glide(clamp(at / SWEEP))); say(); } if (at >= SHOTS[shot]) next(); }
    if (playing && !u.held && (u.az || u.el)) { const q = Math.exp(-dt * 7); u.az = Math.abs(u.az) < 1e-3 ? 0 : u.az * q; u.el = Math.abs(u.el) < 1e-3 ? 0 : u.el * q; } // the round is seen from the front
    turn = to(turn, 1, TURN, dt); grow = to(grow, single ? 1 : 0, GROW, dt); split = to(split, wantSplit ? 1 : 0, 0.5, dt); diff = to(diff, wantDiff ? 1 : 0, 0.4, dt); ghost = to(ghost, 0, BLEND, dt); if (!ghost && old.width) old.width = old.height = 0; mark = mark.map((a, i) => { const on = i === 2 ? resting() : single && k === i && grow === 1 && turn === 1 && !wantDiff && !wantSplit; return to(a, on ? 1 : 0, on ? MARK : 0.15, dt); });
    // a cut at rest lies on a measured row, a quarter of a millimeter away at most: the numbers beside the arrows are measured ones
    calm = y === was ? calm + dt : 0; if (calm > CALM) y = D.first + D.step * Math.round((y - D.first) / D.step); was = y; off = to(off, calm > CALM && turn === 1 && !ghost && grow === (single ? 1 : 0) ? 1 : 0, calm ? MARK : 0.1, dt);
    const now = [y, dip, turn, grow, diff, split, ghost, mark, off, w, h, k, u.az.toFixed(4), u.el.toFixed(4)].join(); rest = now === last ? rest + dt : 0; last = now; if (rest < 0.3) draw(dt);
    grip.setAttribute('aria-valuenow', String(Math.round(y))); grip.setAttribute('aria-valuetext', `${Math.round(y + D.edge)} mm`);
  }
  const set = (v) => { y = clamp(v, -D.edge + 1, D.edge - 1); jump = null; dip = 1; over(); rest = 0; live.kick(); };

  // the cut is taken with the mouse where it lies on a panel, or by its handle; anything else turns the view
  const spot = (e) => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  const hit = (px, py) => { const v = views(); for (let i = v.length - 1; i >= 0; i--) { const [x, t, a, b] = v[i].at; if (v[i].lit > 0.5 && px >= x && px <= x + a && py >= t && py <= t + b) return v[i]; } return null; };
  let grabbed = null; const above = (e) => { const [px, py] = spot(e), v = hit(px, py), p = v && S.under(v, px, py); if (!p || Math.abs(p[0]) > D.edge + 6) return null; const q = S.project(v, [p[0], y, 0]); return Math.hypot(q[0] - px, q[1] - py) < 13 ? { v, off: y - p[1] } : null; };
  canvas.addEventListener('pointerdown', (e) => { if (!S || e.button) return; turned = 0; if (e.pointerType !== 'mouse') return; const g = above(e); if (!g) return; e.stopImmediatePropagation(); canvas.setPointerCapture(e.pointerId); grabbed = g; held = true; }, true);
  canvas.addEventListener('pointermove', (e) => { if (!S) return; if (grabbed) { e.stopImmediatePropagation(); const p = S.under(grabbed.v, ...spot(e)); if (p) set(p[1] + grabbed.off); return; } if (e.buttons && playing) { turned += Math.abs(e.movementX); if (turned > 8) over(); } if (e.pointerType === 'mouse' && !e.buttons) canvas.style.cursor = above(e) ? 'ns-resize' : ''; }, true);
  const free = () => { grabbed = null; held = false; }; canvas.addEventListener('pointerup', free, true); canvas.addEventListener('pointercancel', free, true);
  let pull = null; grip.addEventListener('pointerdown', (e) => { if (!S || e.button) return; grip.setPointerCapture(e.pointerId); const v = views(), g = v[v.length - 1], p = S.under(g, S.project(g, [D.edge, y, 0])[0], spot(e)[1]); pull = { g, x: S.project(g, [D.edge, y, 0])[0], off: y - (p?.[1] ?? y) }; held = true; });
  grip.addEventListener('pointermove', (e) => { if (!pull) return; const p = S.under(pull.g, pull.x, spot(e)[1]); if (p) set(p[1] + pull.off); }); const drop = () => { pull = null; held = false; }; grip.addEventListener('pointerup', drop); grip.addEventListener('pointercancel', drop);
  grip.addEventListener('keydown', (e) => { const d = { ArrowUp: 2, ArrowRight: 2, ArrowDown: -2, ArrowLeft: -2, PageUp: 20, PageDown: -20, Home: 999, End: -999 }[e.key]; if (!d || !S) return; e.preventDefault(); set(y + d); });

  const live = run(fig, {
    make: async (phone, signal) => { const [{ createPanel }, { loadPanel }] = await Promise.all([import('./scene.js'), import('./data.js')]); D = await loadPanel(fig.dataset.src, signal); return createPanel(canvas, { dpr: 2, fine: !phone }, D); },
    ready(s) {
      S = s; part = `${Math.round(D.head.num.photo.right.found * 100)}%`; here.textContent = W.here.replace('%', part); S.size(w, h); layout(); reserve(note, texts()); label(); say(true); draw(0);
      fig.scans = { scene: S, data: D, get y() { return y; }, get now() { return single ? KINDS[k] : 'all'; }, get shot() { return shot; }, get time() { return at; }, get playing() { return playing; }, play() { start(); live.kick(); }, pause() { playing = false; label(); }, advance(dt) { rest = 0; for (let t = dt; t > 1e-6; t -= 0.05) tick(Math.min(0.05, t)); },
        at({ view: want = 'all', cut = STOP, difference = false, half = false, az = 0, el = 0, round = SHOTS.length, time = 0 } = {}) { playing = false; shot = round; at = time; jump = null; dip = 1; ghost = 0; y = cut; const i = KINDS.indexOf(want); single = i >= 0; if (i >= 0) { k = home = i; mixA = mixB = unit(i); } turn = off = 1; calm = 9; was = y; grow = single ? 1 : 0; mark = [0, 1, 2].map((q) => ((q === 2 ? resting() : q === i && !difference && !half) ? 1 : 0)); wantDiff = difference; diff = difference ? 1 : 0; wantSplit = half; split = half ? 1 : 0; Object.assign(S.stage.user, { az, el, vaz: 0, vel: 0 }); label(); say(true); last3d = ''; draw(0); } };
      if (early) { const f = early; early = null; f(); }
    },
    tick, size(a, b, s) { w = a; h = b; small = s; last3d = ''; ghost = 0; if (a < 600) wantDiff = wantSplit = false; if (S) { S.size(a, b); layout(); } rest = 0; reserve(note, texts()); say(); }, grab() { rest = 0; },
  }), view = inView($('.stage'), () => live.kick());
  const act = (f) => (...a) => { if (S) f(...a); else early = () => f(...a); };
  live.on(play, 'click', act(() => { if (playing) { playing = false; label(); } else if (shot < SHOTS.length) { playing = true; label(); } else start(); rest = 0; live.kick(); }));
  live.on(diffB, 'click', act(() => { over(); wantDiff = !wantDiff; if (wantDiff && single && k === 0) show(1); rest = 0; say(true); live.kick(); }));
  live.on(splitB, 'click', act(() => { over(); const on = !wantSplit; if (on && (k === 0 || !single)) show(k || 1); wantSplit = on; rest = 0; say(true); live.kick(); }));
  picks.forEach((b) => live.on(b, 'click', act(() => { over(); show(b.dataset.pick === 'all' ? null : KINDS.indexOf(b.dataset.pick)); }))); [...heads, ...rowsB].forEach((b) => live.on(b, 'click', act(() => { over(); show(KINDS.indexOf(b.dataset.head ?? b.dataset.row)); })));
  live.on(document, 'visibilitychange', () => { rest = 0; live.kick(); });
  say(true); return () => { view.stop(); live.stop(); };
}
