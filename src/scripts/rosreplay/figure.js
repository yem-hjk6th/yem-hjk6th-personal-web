// One canvas, one time axis: pictures, width readings, speed command and replies of the recorded print, from minutes to milliseconds.
import { below, clamp, lerp, smooth } from '../printcell/pack.js';

const BLUE = '#A3C8FF', GOLD = '#F2C14E', INK = '#F2F2F2', MUTED = '#C8C8C8', RULE = 'rgba(255,255,255,.16)';
// Windows in seconds, share of the height per row (pictures, width, sign of life, speed, replies) and seconds one sweep takes: the pace beside the slider is the first by the last, 138 and 4 times faster than real, 3 and 120 times slower, 3 times faster.
export const VIEWS = [
  { id: 'whole', a: 17, b: 431, rows: [0.13, 0.13, 0, 0.56, 0.18], sweep: 3 },
  { id: 'ten', a: 121.6, b: 133.6, rows: [0.12, 0.35, 0, 0.38, 0.15], sweep: 3 },
  { id: 'one', a: 125.09, b: 126.09, rows: [0.36, 0.24, 0, 0.25, 0.15], sweep: 3 },
  { id: 'reply', a: 125.5028, b: 125.5268, rows: [0.13, 0.15, 0, 0.24, 0.48], sweep: 2.88 },
  { id: 'stop', a: 312.6, b: 321.6, rows: [0, 0, 0.17, 0.67, 0.16], sweep: 3 },
];
export const STOP = 314; // the controller falls silent here in the calculated case
const fade = (x, a, b) => smooth((x - a) / (b - a));
const clock = (t, step) => { const n = step >= 1 ? 0 : Math.min(3, Math.ceil(-Math.log10(step) - 1e-9)), s = t % 60, m = Math.floor(t / 60 + 1e-9); return `${m}:${(s < 0 ? 0 : s).toFixed(n).padStart(n ? n + 3 : 2, '0')}`; };

export function createFigure(canvas, P, sheet, words, font) {
  const g = canvas.getContext('2d'); let W = 0, H = 0, D = 1, phone = false, L = 0, R = 0, G = 48, said = [];
  const note = (x0, wide, y, px, k) => { if (x0 < R && x0 + wide > L) said.push([x0, x0 + wide, y - px * 0.36, px * 0.55 + 4, k]); }; // the place of words in the plot: left, right, middle, half the height with some air, strength
  const text = (s, x, y, { c = MUTED, px = 14, w = 500, al = 'left', k = 1 } = {}) => { if (k <= 0.01) return; g.globalAlpha = k; g.fillStyle = c; g.font = `${w} ${px}px ${font}`; g.textAlign = al; g.fillText(s, x, y); g.globalAlpha = 1; const wide = g.measureText(s).width; note(al === 'center' ? x - wide / 2 : x, wide, y, px, k); };
  const line = (x0, y0, x1, y1, c, w = 1, k = 1) => { g.globalAlpha = k; g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.globalAlpha = 1; };
  const mark = (x, y0, y1, k, c = INK, w = 1.5) => { // the time line, or a side of the frame: it opens where it passes words or numbers
    let y = y0; const holes = said.filter(([, , m, h]) => m + h > y0 + 3 && m - h < y1).map(([l, r, m, h, a]) => [m, h * a * smooth(1 - Math.max(l - x, x - r, 0) / 6)]).filter(([, h]) => h > 0.5).sort((p, q) => p[0] - p[1] - q[0] + q[1]);
    for (const [m, h] of [...holes, [y1, 0]]) { if (m - h - y > (holes.length ? 8 : 0)) line(x, y, x, m - h, c, w, k); y = Math.max(y, m + h); } // no short stubs between two lines of words
  };
  const measure = (s, px, w = 500) => { g.font = `${w} ${px}px ${font}`; return g.measureText(s).width; };

  // When the playhead goes to another time, it and all numbers go out (say 1 .. 0), and come back there; what is behind it stays bright, what is ahead dark: from `was` to `now` with mix 0 .. 1. frame: { a, b, k }, the part that is shown next.
  function draw(S) { // S: { a, b, now, rows, calc, silent, cut, say, was, mix, frame }
    g.setTransform(D, 0, 0, D, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); if (!W) return; said = [];
    const { a, b, now, say = 1, was = now, mix = 1, frame } = S, lit = (t) => (t <= was ? 1 - mix : 0) + (t <= now ? mix : 0), X = (t) => L + ((t - a) / (b - a)) * (R - L), per = (R - L) / (b - a), top = 50, room = H - top - 4, gap = 8;
    const rows = []; let y = top; S.rows.forEach((h) => { const px = h * room; rows.push({ y, h: px - (px > gap ? gap : 0), k: fade(px, 14, 34) }); y += px; });
    const [pic, wid, life, speed, reply] = rows, head = phone ? 21 : 0, clip = (r, f, more = 0, up = 0) => { g.save(); g.beginPath(); g.rect(L, r.y - up, R - L + more, r.h + 2 + up); g.clip(); f(); g.restore(); };
    const near = W < 340 ? 26 : 30; // from one word to the next in a row of marks on the phone
    const label = (r, name, value, c, keys = [], kk = 1) => { // name and present value of a row, then what its marks stand for: [colour, word, dot?]
      if (r.k < 0.02) return; const k = kk * r.k * (phone ? 1 : fade(r.h, 74, 88)), marks = k < 0.02 ? [] : keys; text(name, 0, r.y + 15, { k: r.k }); if (phone) { const x = measure(name, 14) + 9, wide = marks.reduce((s, [, word]) => s + measure(word, 13.5) + near, -8); text(marks.length && x + measure(value, 14, 700) > R + G - wide ? '–' : value, x, r.y + 15, { c, w: 700, k: r.k * say }); } else text(value, 0, r.y + 38, { c, px: 19, w: 700, k: r.k * fade(r.h, 30, 40) * say });
      let x = phone ? R + G : 0, y = r.y + (phone ? 15 : 60);
      for (const [col, word, dot] of phone ? [...marks].reverse() : marks) { const w = measure(word, 13.5); if (phone) x -= w; const mx = phone ? x - 18 : 0; if (dot) { g.globalAlpha = k; g.fillStyle = col; g.beginPath(); g.arc(mx + 8, y - 4.5, 3.6, 0, 7); g.fill(); g.globalAlpha = 1; } else line(mx, y - 4.5, mx + 13, y - 4.5, col, 3, k); text(word, phone ? x : 20, y, { px: 13.5, c: INK, k }); if (phone) x -= near; else y += 19; }
    };
    const ticks = (t, r, c, h0, h1) => { // marks at the times t; closer than about a pixel they become a band
      const i0 = Math.max(0, below(t, a)), i1 = below(t, b), gapPx = ((X(t[i1]) - X(t[i0])) / Math.max(1, i1 - i0)) || 99, m = fade(gapPx, 1.1, 3.2), y0 = r.y + h0, y1 = r.y + h1;
      if (m < 1) { g.globalAlpha = r.k * 0.42 * (1 - m); g.fillStyle = c; g.fillRect(Math.max(L, X(t[i0])), y0, Math.min(R, X(t[i1])) - Math.max(L, X(t[i0])), y1 - y0); }
      if (m > 0) { g.globalAlpha = r.k * m * lerp(0.6, 0.95, fade(gapPx, 3, 20)); g.strokeStyle = c; g.lineWidth = lerp(1, 2, fade(gapPx, 4, 40)); g.beginPath(); for (let i = i0; i <= i1; i++) { const x = X(t[i]); if (x >= L && x <= R) { g.moveTo(x, y0); g.lineTo(x, y1); } } g.stroke(); }
      g.globalAlpha = 1; return gapPx;
    };

    // time axis and the printed lines
    const want = 92 / per, step = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 30, 60, 120].find((s) => s >= want) ?? 120;
    for (let t = Math.ceil(a / step) * step; t <= b; t += step) { const x = X(t); line(x, top - 4, x, H, RULE, 1, 0.55); const s = clock(t, step), w = measure(s, 14) / 2; if (x - w > L - 2 && x + w < R + G) text(s, x, top - 9, { al: 'center' }); }
    for (const l of P.lines) { const x0 = Math.max(L, X(l.a)), x1 = Math.min(R, X(l.b)); if (x1 < L || x0 > R || x1 - x0 < 3) continue; g.fillStyle = GOLD; g.globalAlpha = 0.9 * (1 - S.calc); g.fillRect(x0, 18, x1 - x0, 2); g.globalAlpha = 1; const s = x1 - x0 > 60 ? `${words.line} ${l.n}` : `${l.n}`; text(s, (x0 + x1) / 2, 13, { al: 'center', c: GOLD, k: 1 - S.calc }); }
    if (!phone) text(words.printed, 0, 13, { k: 1 - S.calc });

    // pictures: a band, then marks, then the pictures themselves with the measured edges
    if (pic.k > 0.02) {
      const h = pic.h - head, strip = fade(h, 80, 120), foot = 12; const i = below(P.cam, now); label(pic, words.pictures, (i + 1).toLocaleString('en-US'), BLUE);
      clip(pic, () => { ticks(P.cam, { ...pic, y: pic.y + head }, BLUE, lerp(4, h - foot, strip), h);
        if (strip > 0) { const th = h - foot - 10, tw = Math.min(th * 1.5, (R - L) * (phone ? 0.42 : 0.3)), q = tw / 1.5, near = 0.073 * per, by = Math.max(1, Math.ceil((tw + 8) / near)); let cur = -1; P.pictures.forEach((p, n) => { if (p.t <= now) cur = n; });
          P.pictures.forEach((p, n) => { if (n % by) return; const x = X(p.t); if (x < L - 2 || x + tw > R + G) return; const y0 = pic.y + head + (th - q) / 2, [cw, ch] = P.head.pictures.cell, sx = (n % 8) * cw, sy = Math.floor(n / 8) * ch, on = lit(p.t);
            g.globalAlpha = strip * lerp(0.28, 1, on); g.drawImage(sheet, sx, sy, cw, ch, x, y0, tw, q); g.globalAlpha = strip * on; if (on > 0.01) [p.a, p.b].forEach((e) => { if (e.length < 2) return; g.strokeStyle = BLUE; g.lineWidth = 2.5; g.beginPath(); e.forEach(([u, v], j) => (j ? g.lineTo(x + u * tw, y0 + v * q) : g.moveTo(x + u * tw, y0 + v * q))); g.stroke(); }); line(x, y0, x, pic.y + pic.h, BLUE, 1.5, strip); }); g.globalAlpha = 1; } }, G);
    }

    // width readings: where a camera can read the bead, then every reading; a thin line joins it to its picture
    if (wid.k > 0.02) {
      const y0 = wid.y + head + 2, h = wid.h - head - 4, lo = 4.7, hi = 8.3, Y = (w) => y0 + h * (1 - (clamp(w, lo, hi) - lo) / (hi - lo)), dots = fade(per, 5, 20), i = below(P.camW.done, now), j = below(P.boreW.done, now), young = (t) => now >= t && now - t < 0.6, fresh = young(P.camW.done[i]), fb = young(P.boreW.done[j]);
      const v = fresh ? P.camW.w[i] : fb ? P.boreW.w[j] : 0; label(wid, words.width, v && dots > 0.5 ? `${v.toFixed(1)} mm` : v ? words.read : words.blind, v ? BLUE : MUTED, [[BLUE, words.camera, 1], [INK, words.borescope, 1]], dots);
      if (dots > 0) for (const mm of [5, 6, 7, 8]) { line(L, Y(mm), R, Y(mm), RULE, 1, wid.k * dots * fade(h, 50, 80)); text(phone ? `${mm}` : `${mm} mm`, R + 7, Y(mm) + 5, { px: 13, k: wid.k * dots * fade(h, 50, 62) }); }
      clip(wid, () => {
        if (dots < 1) for (const [t0, t1] of P.blocks) { const x0 = X(t0), x1 = X(t1); if (x1 < L || x0 > R) continue; g.globalAlpha = wid.k * 0.42 * (1 - dots); g.fillStyle = BLUE; g.fillRect(x0, y0 + h * 0.2, Math.max(2, x1 - x0), h * 0.6); }
        if (dots > 0) { [[P.boreW, INK, 'borescope'], [P.camW, BLUE, 'camera']].forEach(([s, c, n]) => { const i0 = Math.max(0, below(s.done, a)), i1 = below(s.done, b), r = clamp(per / 60, 1.5, 4);
            let free = -99; g.fillStyle = c; for (let q = i0; q <= i1; q++) { const x = X(s.done[q]), yy = Y(s.w[q]), out = s.w[q] > hi ? 1 : s.w[q] < lo ? -1 : 0; if (per > 900 && n === 'camera') line(X(s.seen[q]), wid.y - gap, x, yy, c, 1, wid.k * 0.4 * fade(per, 900, 4000)); g.globalAlpha = wid.k * dots * lerp(0.35, 1, lit(s.done[q])); g.beginPath(); if (!out) g.arc(x, yy, r, 0, 7); else if (x > free) { free = x + 10; g.moveTo(x, yy - 5 * out); g.lineTo(x - 4, yy + 2 * out); g.lineTo(x + 4, yy + 2 * out); } g.fill(); } }); } // a width beyond the scale: a small arrow at its edge
        g.globalAlpha = 1; }, 0, gap);
    }

    // speed command: computed by the lab's controller during the print (white) and by the port from the same widths (gold), both at the time of the controller's update, as the count below; the replies carry a new command 0.6 to 7.1 ms later.
    // In the calculated case white is what the replies carried, because the rule of the bridge starts from there.
    { const y0 = speed.y + head + 6, h = speed.h - head - 10, hi = 60, Y = (v) => y0 + h * (1 - v / hi), at = P.up, i = Math.max(0, below(at, now)), cv = S.calc > 0.5 ? S.cut[Math.max(0, below(S.cutAt, now))]?.[1] : P.port[i];
      label(speed, words.speed, `${cv ?? P.sentTo(now)}%`, GOLD, [[INK, phone ? words.sent_short : words.sent], [GOLD, S.calc > 0.5 ? words.calculated : words.port]]);
      for (const v of [20, 40, 60]) { line(L, Y(v), R, Y(v), RULE, 1, 0.9 * fade(h, 50, 90)); text(`${v}%`, R + 7, Y(v) + 5, { px: 13, k: fade(h, 38, 54) }); }
      clip(speed, () => {
        const steps = (n, T, V, i0, i1, w, c, k, fill) => { g.beginPath(); let last = null; const xs = Math.max(L - 4, X(T(i0))); for (let q = i0; q <= i1; q++) { const x = Math.max(L - 4, X(T(q))), yy = Y(V(q)); if (last === null) g.moveTo(x, yy); else { g.lineTo(x, last); g.lineTo(x, yy); } last = yy; } const xe = Math.min(R + 4, X(n)); g.lineTo(xe, last); g.globalAlpha = k; g.strokeStyle = c; g.lineWidth = w; g.lineJoin = 'round'; g.stroke(); if (fill) { g.lineTo(xe, Y(0)); g.lineTo(xs, Y(0)); g.closePath(); const f = g.createLinearGradient(0, y0, 0, y0 + h); f.addColorStop(0, 'rgba(242,193,78,.30)'); f.addColorStop(1, 'rgba(242,193,78,.02)'); g.globalAlpha = 1; g.fillStyle = f; g.fill(); } g.globalAlpha = 1; };
        const [wt, wv] = S.calc > 0.5 ? [P.sentAt, P.sent] : [at, P.lab], s0 = Math.max(below(wt, 22.2), below(wt, a)), s1 = Math.min(below(wt, 427.3), below(wt, b)); if (s1 >= s0) steps(Math.min(b, 427.3), (q) => wt[q], (q) => wv[q], s0, s1, S.calc > 0.5 ? 2 : phone ? 4.5 : 5.5, INK, S.calc > 0.5 ? 0.55 : 0.95);
        if (S.calc < 1) { const u0 = Math.max(below(at, 22.2), below(at, a)), u1 = Math.min(below(at, 427.3), below(at, b)); if (u1 >= u0) { steps(Math.min(b, 427.3), (q) => at[q], (q) => P.port[q], u0, u1, 1.8, GOLD, 1 - S.calc, true); const dt = 0.25 * per, px = phone ? 14 : 15; let free = L; if (dt > 9) for (let q = u0; q <= u1; q++) { g.globalAlpha = fade(dt, 9, 22) * (1 - S.calc); g.fillStyle = GOLD; g.beginPath(); g.arc(X(at[q]), Y(P.port[q]), clamp(dt / 14, 2, 5), 0, 7); g.fill(); g.globalAlpha = 1; if (dt <= 40) continue;
            const s = dt > 900 && !phone ? `${words.law}: ${P.port[q]}%` : `${P.port[q]}%`, x0 = X(at[q]) + (dt > 900 ? 9 : 0), wide = measure(s, px, 700), x = Math.min(x0, R - wide); if (x0 < L || x < free) continue; // whole or not at all: the last value moves in from the right edge
            text(s, x, Y(P.port[q]) - (phone ? 8 : 11), { c: GOLD, px, w: 700, k: fade(dt, 40, 60) * (1 - S.calc) }); free = x + wide + 1; } } }
        if (S.calc > 0) { const z = [[STOP, STOP + 1, words.waits], [STOP + 1, STOP + 3, words.leads]]; g.globalAlpha = 1; z.forEach(([t0, t1, s], n) => { const e = STOP + S.silent, x0 = X(Math.min(t0, e)), x1 = X(Math.min(t1, e)); if (x1 - x0 < 2) return; g.globalAlpha = S.calc * (n ? 0.13 : 0.07); g.fillStyle = n ? GOLD : INK; g.fillRect(x0, y0 - 6, x1 - x0, h + 10); g.globalAlpha = 1; const c = n ? GOLD : INK, m = (x0 + x1) / 2; if (x1 - x0 > measure(s, 14) + 4) text(s, m, y0 + 12, { al: 'center', c, k: S.calc }); else { const w = s.split(' '), two = [w.slice(0, -1).join(' '), w[w.length - 1]].filter(Boolean); if (two.every((q) => measure(q, 13) < x1 - x0)) two.forEach((q, j) => text(q, m, y0 + 12 + j * 16, { al: 'center', px: 13, c, k: S.calc })); } });
          if (S.cut.length) steps(b, (q) => S.cut[q][0], (q) => S.cut[q][1], 0, S.cut.length - 1, 3, GOLD, S.calc, true); }
      });
      // both lines lie on each other, so words say it: how many of the commands so far are the same, and how far apart the last two are
      const k = now < at[0] ? 0 : say * (1 - S.calc) * (1 - fade(per, 900, 4000)) * fade(h, 50, 76);
      if (k > 0.01) {
        const px = phone ? 14 : 17, says = (m, n) => [m, n].reduce((s, v) => s.replace('%', v.toLocaleString('en-US')), words[phone ? 'matched_short' : 'matched']), same = says(P.same[i], i + 1), full = says(at.length, at.length), apart = `${Math.abs(P.port[i] - P.lab[i])}%`;
        const x = L + 20, y = Y(0) - clamp(h * 0.1, 7, 20), gap = phone ? 13 : 24, w2 = measure(words.difference, 14) + 7, fits = (s) => x + measure(s, px, 700) + gap + w2 + measure(apart, px, 700) < R;
        const two = !fits(full) && h > 130, x2 = two ? x : x + measure(fits(full) ? full : same, px, 700) + gap; // the room is that of the last count, so nothing jumps while the count grows; two lines where one is too short
        text(same, x, two ? y - 20 : y, { c: INK, px, w: 700, k }); if (two || fits(same)) { text(words.difference, x2, y, { k }); text(apart, x2 + w2, y, { c: GOLD, px, w: 700, k }); }
      }
    }

    // sign of life of the controller (calculated case)
    if (life.k > 0.02) { const out = now >= STOP && now < STOP + S.silent; label(life, words.life, out ? words.silent.replace('%', (now - STOP).toFixed(1)) : words.alive, out ? INK : BLUE); const t = []; for (let v = Math.floor(a / 0.05) * 0.05; v < b; v += 0.05) if (v < STOP || v >= STOP + S.silent) t.push(v); clip(life, () => { g.globalAlpha = life.k; g.strokeStyle = BLUE; g.lineWidth = 1.5; g.beginPath(); for (const v of t) { const x = X(v); g.moveTo(x, life.y + head + 6); g.lineTo(x, life.y + life.h - 4); } g.stroke(); g.globalAlpha = 1; }); }

    // replies: a band, then one mark per packet, then question and answer
    { const i = Math.max(0, below(P.pk, now)), y0 = reply.y + head, h = reply.h - head; label(reply, words.replies, words.number.replace('%', (i + 1).toLocaleString('en-US')), INK);
      clip(reply, () => { const px = 0.004 * per, open = fade(px, 26, 48); if (open < 1) ticks(P.pk, { ...reply, y: y0, k: 1 - open }, GOLD, 4, h - 4);
        if (open > 0) { const i0 = Math.max(0, below(P.pk, a)), i1 = below(P.pk, b), ya = y0 + 24, yb = y0 + h * 0.46, d = Math.min(22, px * 0.26); line(L, ya, R, ya, RULE, 1, open); line(L, yb, R, yb, RULE, 1, open); 
          for (let q = i0; q <= i1; q++) { const x = X(P.pk[q]), k = open * lerp(0.3, 1, lit(P.pk[q])); if (x < L || x + 2 * d > R) continue; const v = P.sentTo(P.pk[q]); arrow(x, ya, x + d, yb, BLUE, k); arrow(x + d, yb, x + 2 * d, ya, GOLD, k); if (px > 40) text(`${v}%`, x + d, yb + 19, { al: 'center', c: GOLD, px: 16, w: 700, k }); }
          const n = P.ipoc(i), v = P.sentTo(P.pk[i]), all = 'X="0.0000" Y="0.0000" Z="0.0000" A="0.0000" B="0.0000" C="0.0000"', size = [13.5, 13, 12.5, 12].find((s) => code(`<RKorr ${all} />`, s) < R + G - L), xs = size ? all : 'X="0.0000" Y="0.0000" … C="0.0000"', yt = y0 + h * 0.46 + 48; mono(L, yt, [['<RKorr ', MUTED], [xs, INK], [' />', MUTED]], open * say, size); mono(L, yt + 21, [['<OvCmd>', MUTED], [`${v}`, GOLD], ['</OvCmd><IPOC>', MUTED], [`${n}`, BLUE], ['</IPOC>', MUTED]], open * say, size); } }, G);
      const open = fade(0.004 * per, 26, 48); if (open > 0) { text(words.robot, R + 4, y0 + 29, { px: 13.5, k: open }); text(words.bridge, R + 4, y0 + h * 0.46 + 5, { px: 13.5, k: open }); } }

    // the part that is shown next: a frame around it, never narrower than the eye can see; the view then goes into it, and the frame grows to the edges
    if (frame?.k > 0.01) { const m = (X(frame.a) + X(frame.b)) / 2, half = Math.max(7, (X(frame.b) - X(frame.a)) / 2 + 2), x0 = Math.max(L, m - half), x1 = Math.min(R, m + half), y0 = top - 3, y1 = H - 2; g.globalAlpha = 0.2 * frame.k; g.fillStyle = BLUE; g.fillRect(x0, y0, x1 - x0, y1 - y0); g.globalAlpha = 1; for (const x of [x0, x1]) mark(x, y0, y1, frame.k, BLUE, 2); for (const y of [y0, y1]) line(x0 - 1, y, x1 + 1, y, BLUE, 2, frame.k); }

    // where we are
    const x = X(now); if (say > 0.01 && x >= L && x <= R) { if (phone) rows.forEach((r) => r.h > 24 && mark(x, r.y + head, r.y + r.h, 0.85 * r.k * say)); else mark(x, top - 2, H - 2, 0.85 * say); g.globalAlpha = say; g.fillStyle = INK; g.beginPath(); g.moveTo(x - 5.5, 20); g.lineTo(x + 5.5, 20); g.lineTo(x, 27); g.fill(); g.globalAlpha = 1; }
  }
  const arrow = (x0, y0, x1, y1, c, k) => { line(x0, y0, x1, y1, c, 2, k); const q = Math.atan2(y1 - y0, x1 - x0); g.globalAlpha = k; g.fillStyle = c; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 - 8 * Math.cos(q - 0.38), y1 - 8 * Math.sin(q - 0.38)); g.lineTo(x1 - 8 * Math.cos(q + 0.38), y1 - 8 * Math.sin(q + 0.38)); g.fill(); g.globalAlpha = 1; };
  const face = (px) => `500 ${px}px ui-monospace, Consolas, Menlo, monospace`, code = (s, px) => { g.font = face(px); return g.measureText(s).width; };
  const mono = (x, y, parts, k, px = 12.5) => { const x0 = x; g.globalAlpha = k; g.font = face(px); g.textAlign = 'left'; for (const [s, c] of parts) { g.fillStyle = c; g.fillText(s, x, y); x += g.measureText(s).width; } g.globalAlpha = 1; note(x0, x - x0, y, px, k); };
  return {
    draw, resize(w, h) { W = w; H = h; D = Math.min(devicePixelRatio || 1, 2); canvas.width = Math.round(w * D); canvas.height = Math.round(h * D); phone = w < 560; G = phone ? 44 : 48; L = phone ? 0 : 172; R = w - G; },
    get left() { return L; }, get right() { return R; }, get phone() { return phone; },
  };
}
