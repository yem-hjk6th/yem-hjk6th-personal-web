// Views, clock, slider, names and marks of the joints of Ply Tenon.
import { clamp } from '../printcell/pack.js';
import { names, reserve, run } from '../stairbuild/figure.js';
import { filmClock } from '../filmclock.js';

// The tour shows the house, two joints and the inside of each, about 20 s in all: a joint goes together in one go, under one sentence. The third joint is there for its button and its
// gold mark. A joint that a visitor chooses goes together step by step, each part with its own sentence.
const TOUR = { frame: 'beam', beam: 'roof', roof: 'frame', foundation: 'frame' }, FILM = 2.7, SPEED = 1.25, READ = 3.2, ease = (u) => u * u * u * (u * (6 * u - 15) + 10);
// name -> [part it moves with, point in its final place (layers), side, first step, last step, shift down (share of the height)]
const TAGS = {
  foundation: { posts: ['concrete', [5.5, 0.5, -5.8], 1, 0, 0], concrete: ['concrete', [3, -2, -12.2], -1, 0, 0], base: ['base', [2, 0, -1], -1, 1, 1], tenons: ['base', [5.8, 0.6, 0.6], 1, 1, 1], cushion: ['cushion', [4, -2, 2.5], -1, 2, 2], column: ['column', [2, 0, 20], -1, 3, 3], slot: ['column', [5, 0.5, 12.5], 1, 3, 3], floor: ['floor_1', [12, 11, 12], 1, 4, 4], wall: ['wall_2', [4, -6, 21], -1, 5, 5], groove: ['column', [2.5, 0.2, 25.8], 1, 3, 4] },
  beam: { fork: ['column', [5, 0, 1.2], -1, 0, 2], mortise: ['column', [3.2, 0, -11], -1, 0, 0], tenon: ['tenon', [3.4, -7, -14], -1, 1, 1], peg: ['tenon', [3, -4.2, -10.5], -1, 1, 1, -0.1], secondary: ['secondary_near', [4.6, -10, -9.5], -1, 2, 2], main: ['main', [13, 1, 2], 1, 3, 3], cross: ['cross', [1.6, -11.5, 8], -1, 4, 4] },
  roof: { column: ['column', [6, 2, -21], -1, 0, 0], brace: ['brace', [5, 17, -7], 1, 0, 0], brace_tenon: ['brace', [4, 22, 1.4], 1, 0, 0], joist: ['joist', [6, 26, 3.4], 1, 1, 1], purlin: ['purlin', [20, 3.2, 4.8], 1, 2, 2], rafter: ['rafter', [6, 12, 11], -1, 3, 3] },
};
const CUTS = { // names on the cut
  foundation: { posts: ['', [5, 1, -5], -1], tenons: ['', [5, 1, 3], -1], cushion: ['', [5, 7.4, 2.5], 1], slot: ['', [5, 5.4, 13.4], 1], floor: ['', [5, 12, 12], 1] },
  beam: { fork: ['', [3, 0.5, 1.3], -1], tenon: ['', [3, 3, -12], 1], accessory: ['', [3, -4, -11.7], -1, 0, 0, 0.13], main: ['', [3, 3, 1.5], 1], cross: ['', [3, -9, 5], -1] },
  roof: { joist_tenon: ['', [3, 3, -2.6], -1], brace_tenon: ['', [3, 22, 1], 1], foot_tenon: ['', [3, 5, -16.5], -1], purlin: ['', [3, 2.6, 3.8], -1], rafter: ['', [3, 13, 12], -1], joist: ['', [3, 14, 3], 1] },
};
const MARK = { foundation: [3, 0, 6], beam: [93, 0, 51], roof: [48, 1, 86] };

export function mountPlyTenon(fig) {
  const $ = (s) => fig.querySelector(s), $$ = (s) => [...fig.querySelectorAll(s)], rm = matchMedia('(prefers-reduced-motion: reduce)'), W = JSON.parse(fig.dataset.words), KEYS = Object.keys(W.views), play = $('[data-act="play"]'), cutter = $('[data-act="inside"]'), pills = $$('[data-view]'), marks = $$('[data-mark]'), note = $('[data-out="note"]'), range = $('input[type="range"]'), ticks = $('.ticks'), tags = names(fig, [0.2, 0.8]);
  let S = null, view = 'frame', T = 0, inside = 0, cut = 0, playing = !rm.matches, tour = true, phase = 'hold', wait = 2.6, back = 0, fly = null, own = null, goal = null, calm = 0, spin = 0, w = 0, h = 0, small = false, said = '', first = null, rest = {}, film = {}, idle = 0, last = '';
  const D = () => S.data[view], closed = () => T >= D().total - 0.01, joint = () => view !== 'frame', stepAt = () => { const l = D().steps; let i = 0; l.forEach((s, k) => { if (T >= s[0] && s[1] > 0) i = k; }); return i; };
  const text = () => { const v = W.views[view], n = v.steps.length, i = stepAt(); if (tour && joint() && !(closed() && cut)) return { id: 'tour', head: `${v.name}:`, body: v.tour, say: v.name }; if (phase === 'back' && (joint() || !fly)) return { id: 'apart', head: `${v.name}:`, body: W.apart, say: v.name }; if (closed() && !joint()) return { id: 'done', head: '', body: v.done, say: v.name }; if (closed() && cut) return { id: 'inside', head: W.inside_head, body: v.inside, say: W.inside_head }; const s = v.steps[i]; return { id: i, head: `${i + 1} ${W.of} ${n} · ${s.name}`, body: s.text, say: `${s.name}, ${i + 1} ${W.of} ${n}` }; };
  function label() { play.textContent = rm.matches ? W.next : playing ? W.pause : W.play; fig.classList.toggle('is-paused', !playing); }
  function mark(force) {
    const t = text(), id = `${view}/${t.id}`; if (id === said && !force) return; const other = !said.startsWith(`${view}/`); said = id; note.replaceChildren(); if (t.head) { const b = document.createElement('b'); b.textContent = t.head; note.append(b, ' '); } note.append(t.body); range.setAttribute('aria-valuetext', t.say);
    if (other || force) { pills.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === view))); ticks.replaceChildren(...D().steps.slice(1).map(([a]) => { const i = document.createElement('i'); i.style.left = `${(a / D().total) * 100}%`; return i; })); fig.classList.toggle('in-frame', view === 'frame'); cutter.disabled = !joint(); }
    const list = cut && joint() ? CUTS[view] : TAGS[view]; tags.set(Object.entries(list ?? {}).filter(([, v]) => (cut ? true : t.id >= v[3] && t.id <= v[4])).map(([k]) => ({ id: k, text: W.parts[k] })));
  }
  function setCut(v) { cut = v; cutter.setAttribute('aria-pressed', String(!!v)); if (S) mark(true); }
  function enter(k) { // to another view: a flight, or a cut when nothing may move
    goal = null; const from = { from: view, fromT: T, fromInside: inside, pose: S.pose }, same = k === view; view = k; T = D().total; inside = 0; phase = 'hold'; wait = tour ? 2.2 : 3; S.stage.user.vaz = S.stage.user.vel = 0;
    if (rm.matches) { S.stage.user.az = S.stage.user.el = 0; spin = 0; setCut(0); draw(0, true); return; } if (!same) fly = { ...from, t: 0, s: from.from === 'frame' || k === 'frame' ? 1.5 : 1.6 }; if (playing) phase = same || joint() ? 'back' : 'hold'; back = 0; setCut(0);
  }
  function apart(dt) { // the joint comes apart, from the end of the flight on
    back = Math.min(1, back + dt / (tour ? 0.7 : 1.2)); T = D().total * (1 - ease(back)); if (back >= 1) { T = 0; phase = 'run'; wait = tour ? 0 : 0.2 + (D().steps[0][0] ? 0 : rest[view][0]); }
  }
  function choose(k) { tour = false; if (!rm.matches) { playing = true; label(); } enter(k); live.kick(); }
  function draw(dt, still) {
    const orbit = Math.sin(spin * 0.16) * (joint() ? 0.05 : 0.22); S.frame(dt, { view, T, inside, orbit, still, own, away: phase === 'back', fly: fly && { ...fly, u: fly.t } }); if (goal === null) range.value = String((T / D().total) * 1000);
    const pts = {}, list = cut && joint() ? CUTS[view] : TAGS[view] ?? {}, turned = Math.abs(S.stage.user.az) > 0.5; for (const [id, [part, q, side, , , dy = 0]] of Object.entries(list)) { const p = S.project(view, q, part, T); pts[id] = { ...p, side, dy, on: p.there && !fly && !(phase === 'back' && playing) && (cut ? inside > 0.85 : inside < 0.15) && !turned && p.x > 0 && p.x < w && p.y > 0 && p.y < h }; } if (view !== 'frame') tags.place(pts, still ? 0 : dt, w, h, small, false);
    const open = view === 'frame' && !fly && closed(); for (const m of marks) { const p = S.project('frame', MARK[m.dataset.mark]); m.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`; m.classList.toggle('is-on', open); m.tabIndex = open ? 0 : -1; }
  }
  function tick(dt) {
    const u = S.stage.user; if (playing && !u.held && !rm.matches) spin += dt; if (!rm.matches) inside += clamp(cut - inside, -dt / 0.6, dt / 1.1);
    if (fly) { if (playing) { fly.t = Math.min(1, fly.t + dt / fly.s); if (phase === 'back' && fly.t > 0.9) apart(dt); } if (fly.t >= 1) { fly = null; if (!playing) phase = 'hold'; } } else if (goal !== null) { T += (goal - T) * (1 - Math.exp(-dt * 9)); if (Math.abs(goal - T) < 0.01) { T = goal; goal = null; } } else if (playing) {
      const total = D().total; if (phase === 'back') { if (inside < 0.05) apart(dt); } else if ((wait -= dt) < 0) {
        if (phase === 'run') { const go = dt * SPEED, k = tour ? -1 : D().steps.findIndex(([a, b]) => a && T < b && T + go >= b); T = tour ? film[view].go(T, dt) : T + go; if (k >= 0) { T = D().steps[k][1]; wait = rest[view][k]; } if (T >= total - 1e-3) { T = total; phase = joint() ? 'cut' : 'hold'; wait = joint() ? (tour ? 0.1 : 0.6) : 3; } } else if (phase === 'cut') { setCut(1); phase = 'hold'; wait = tour ? 3.4 : 4; } else if (tour) enter(TOUR[view]); else { playing = false; label(); }
      }
    }
    calm -= dt; if (!u.held && calm < 0 && playing) { const k = Math.exp(-dt / 0.8); u.az *= k; u.el *= k; } mark();
    const now = [view, T, inside, cut, spin, fly?.t, u.az.toFixed(5), u.el.toFixed(5)].join(); idle = now === last ? idle + dt : 0; last = now; if (idle < 1.2) draw(dt); return playing || goal !== null || Boolean(u.held) || idle < 1.2; // a picture that rests is not drawn again
  }
  const live = run(fig, {
    make: async (phone) => { const { createPlyScene } = await import('./scene.js'); return createPlyScene($('.stage canvas'), { dpr: phone ? 1.75 : 2, shadow: phone ? 1536 : 2560 }); },
    ready(s) { const again = Boolean(S); S = s; idle = 0; if (!again) T = D().total; /* after lost graphics it goes on where it was */ for (const k of KEYS) { const l = S.data[k].steps; rest[k] = l.map(([a, b], i) => clamp(W.views[k].steps[i].text.split(' ').length / READ - ((l[i + 1]?.[0] ?? b + 1.55) - a) / SPEED, 0, 4)); /* a part that has arrived waits until its sentence is read */ film[k] = filmClock([[0, 0], [0.12, l.find((s) => s[0])[0]], [FILM - 0.3, l[l.length - 1][1]], [FILM, S.data[k].total]]); } label(); mark(true); draw(0, true); fig.plyTenon = { scene: S, play() { playing = true; label(); live.kick(); }, pause() { playing = false; label(); }, advance(dt) { idle = 0; tick(dt); }, enter: choose, at({ view: v = view, step, u = 1, inside: i = 0, T: t, pose = null }) { fly = goal = null; phase = 'hold'; own = pose; playing = false; label(); view = v; const d = D(); T = t ?? (step === undefined ? d.total : d.steps[step][0] + (d.steps[step][1] - d.steps[step][0]) * u); spin = 0; cut = i ? 1 : 0; cutter.setAttribute('aria-pressed', String(!!i)); inside = i; S.stage.user.az = S.stage.user.el = 0; mark(true); draw(0, true); return { T, total: d.total }; }, get state() { return { view, T, inside, cut, playing, phase, tour, flying: !!fly }; } }; if (first) { const k = first; first = null; choose(k); } },
    tick, size(a, b, s) { w = a; h = b; small = s; idle = 0; const all = KEYS.flatMap((k) => { const v = W.views[k]; return [v.done, `${v.name}: ${W.apart}`, v.tour && `${v.name}: ${v.tour}`, v.inside && `${W.inside_head} ${v.inside}`, ...v.steps.map((x, i) => `${i + 1} ${W.of} ${v.steps.length} · ${x.name} ${x.text}`)].filter(Boolean); }); reserve(note, all); tags.room([...Object.values(TAGS), ...Object.values(CUTS)].map((l) => Object.keys(l).slice(0, 5).map((k) => ({ text: W.parts[k] })))); }, grab() { calm = 4; },
  });
  live.on(play, 'click', () => {
    if (!S) return; tour = false; if (rm.matches) { const l = D().steps, i = l.findIndex((s) => s[1] > T + 0.01); if (closed() && joint() && !cut) { setCut(1); inside = 1; } else { setCut(0); inside = 0; T = closed() ? l[0][1] : i < 0 || i === l.length - 1 ? D().total : l[i][1]; } mark(); draw(0, true); return; }
    playing = !playing; goal = null; if (playing && closed() && phase !== 'cut') { phase = 'back'; back = 0; setCut(0); } else if (playing) { phase = phase === 'cut' ? 'cut' : 'run'; wait = 0; } label(); live.kick();
  });
  live.on(cutter, 'click', () => { if (!S || !joint()) return; tour = false; if (fly) fly.t = 1; setCut(cut ? 0 : 1); if (rm.matches) { T = D().total; inside = cut; mark(true); draw(0, true); return; } playing = false; phase = 'hold'; label(); if (cut && !closed()) goal = D().total; live.kick(); });
  live.on(document, 'visibilitychange', () => { idle = 0; live.kick(); });
  pills.forEach((b) => live.on(b, 'click', () => { if (S) choose(b.dataset.view); else first = b.dataset.view; })); marks.forEach((b) => live.on(b, 'click', () => S && choose(b.dataset.mark)));
  const move = (to) => { tour = playing = false; phase = 'run'; wait = 0; label(); if (fly) fly.t = 1; if (rm.matches) { T = to; mark(); draw(0, true); } else goal = to; live.kick(); };
  live.on(range, 'input', () => S && move((Number(range.value) / 1000) * D().total));
  live.on(range, 'keydown', (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!d || !S) return; e.preventDefault(); const stops = [0, ...D().steps.map((s) => s[1]).filter((x) => x > 0.5).slice(0, -1), D().total], at = goal ?? T, to = d > 0 ? stops.find((x) => x > at + 0.05) : [...stops].reverse().find((x) => x < at - 0.05); if (to !== undefined) move(to); });
  return live.stop;
}
