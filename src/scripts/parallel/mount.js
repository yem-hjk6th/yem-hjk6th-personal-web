// Clock, steps, slider, groups of parts, names and touch of the building that puts itself together, lets its corner out and shows its two stairs.
import { clamp, lerp } from '../printcell/pack.js';
import { CORNER as BUTTON, dipper, names, reserve, run } from '../stairbuild/figure.js';
import { CORNER, DUSK, GOES, SEATED, SLIDES, START, STEPS, TOTAL } from './steps.js';

const ORDER = Object.keys(STEPS), PARTS = [...ORDER.map((k) => [k, STEPS[k]]), ['bar', SLIDES[0]], ['copies', CORNER.copies[0]], ['roof', CORNER.slides[0]], ['dusk', DUSK]].sort((a, b) => a[1] - b[1]), STEP = { bar: 'massing', copies: 'corner', roof: 'corner', dusk: 'egress' }, SECOND = { massing: 'bar', corner: 'roof', egress: 'dusk' }; // three steps have more parts, each with a title and a sentence of its own; SECOND: where such a step ends
const ease = (u) => u * u * u * (u * (6 * u - 15) + 10), two = (n) => String(n).padStart(2, '0');
const HASH = { '#showcase-stair': 'corner', '#clt-egress-stairs': 'egress' }; // addresses that lead to a step
// name -> [point on the part in its place (feet; in the corner: units of the drawing), side, shown from (s after its part of the step begins), shift down as a share of the height, layer of the corner,
//          true: only while the figure stands still, since a step is too short to read it; or the end of the time (s) in which the film shows it]
const TAGS = {
  massing: {}, bar: {}, copies: {},
  corner: { floor: [[15.5, 95, 124.5], -1, 3.4, 0, 'clt2', true], steps: [[411, 9, 103], 1, 3.4, 0, 'step1', true] },
  roof: { skylight: [[392, 89, 726], 1, 1.2, 0, 'skyframe'], metal: [[488, -19, 722], 1, 1.2, 0, 'sheet', true], insulation: [[488, -19, 716], 1, 1.2, 0, 'woolR', true], deck: [[488, -19, 706], 1, 1.2, 0, 'deck'] },
  egress: { tenon: [[31.8, -54.3, 1.8], 1, 2.3, 0.16], stringer: [[30.2, -48.1, 8.8], 1, 3.4, 0.02, '', true], egress: [[20, -51, 6.2], -1, 3.2, 0.27] }, dusk: {},
};
const STILL = { massing: SLIDES[0] - 0.02, bar: GOES.eyes[0] - 0.02, corner: CORNER.copies[0] - 0.02, copies: CORNER.slides[0] - 0.02, roof: STEPS.egress - 0.02, egress: DUSK - 0.05, dusk: TOTAL }; // the moment that explains a step when the figure does not play

export function mountParallel(fig) {
  const $ = (s) => fig.querySelector(s), rm = matchMedia('(prefers-reduced-motion: reduce)'), W = JSON.parse(fig.dataset.words), { of, group: groupOf, lists } = JSON.parse(fig.dataset.index), canvas = $('.stage canvas'), play = $('[data-act="play"]'), pills = [...fig.querySelectorAll('[data-step]')], kinds = [...fig.querySelectorAll('[data-group]')], list = [...fig.querySelectorAll('[data-part]')], head = $('[data-out="name"]'), note = $('[data-out="note"]'), range = $('input[type="range"]'), tip = $('.tip'), tags = names(fig), dip = dipper(canvas);
  let S = null, C = null, T = START, playing = !rm.matches, wait = 0.1, seek = null, goal = null, until = null, told = '', ids = null, calm = 0, w = 0, h = 0, small = false, next = 0, later = null, asked = false, dead = false, was = '', quiet = 0; // quiet: s since anything moved
  let mode = 'film', aim = 'film', fly = null, open = 1, hot = 0, pin = 0, look = 0, mouse = null, beat = 0, spans = [], nums = [], shown = [], part = '', fresh = true; // mode: 'film', or the group of parts that is opened up; aim: the one that was asked for
  const partAt = (t) => PARTS.findLast(([, a]) => t >= a)[0], stepOf = (p) => STEP[p] ?? p, label = () => { play.textContent = playing ? W.pause : W.play; }, still = () => { const u = S.stage.user; if (!u.held) u.az = u.el = u.vaz = u.vel = 0; };
  const weigh = (m) => { if (C) for (const k in C.weight) C.weight[k] = k === (m === 'film' ? 'whole' : m) ? 1 : 0; }, stands = () => mode !== 'film' || (T >= SEATED && T <= STEPS.egress); // the bay stands complete without its walls: a group can be reached without a cut
  const cut = (to, k, m = 'film') => dip.go(() => { T = to; mode = m; weigh(m); fly = seek = goal = null; open = m === 'film' ? 1 : 0.3; wait = 0; still(); }, k); // to another moment: through black
  /** The facade and the corner, loaded when the film begins to move or a control asks for them; then what was waiting for them. */
  const more = () => { if (asked || !S || S.until >= TOTAL) return; asked = true; const mine = S, gone = () => dead || live.scene !== mine; mine.more(gone).then(() => { if (gone()) return; C = S.corner; const f = later; later = null; f?.(); live.kick(); }, (e) => { if (gone() || !fig.classList.contains('is-ready')) return; console.warn('figure:', e); asked = false; S = C = null; live.fail(); }); }; // a part that does not arrive: the film takes over; lost graphics: `make` loads it again
  const need = (t, f) => { later = null; if (S.until >= t) return true; later = f; more(); return false; }; // the last wish counts

  function setTags(p) { // the names of this moment: text beside the picture; the groups of parts on a phone: numbers, and a list below
    const film = aim === 'film', from = film ? TAGS[p] : C?.groups[mode]?.names ?? {}, l = Object.keys(from).filter((id) => !film || from[id][5] !== true || (!playing && !small)); if (!film) l.sort((a, b) => of[a] - of[b]); part = p; shown = l;
    if (ids === p + l) return; ids = p + l; const text = (id) => film ? W.names[id] : `${two(of[id])} ${W.parts[of[id] - 1]}`.replaceAll('-', '-\u2060'), side = film ? (small ? [0.235, 0.765] : undefined) : C?.groups[mode]?.side; fig.classList.toggle('has-numbers', !film && small);
    tags.set(l.map((id) => ({ id, text: text(id) })), side); nums = l.map((id) => (of[id] ? two(of[id]) : '')); spans = [...fig.querySelectorAll('.tags span')]; if (!film) { fig.querySelectorAll('.tags i').forEach((e, i) => { e.textContent = nums[i]; }); fig.querySelectorAll('.key li').forEach((e, i) => { e.dataset.n = nums[i]; e.textContent = W.parts[of[l[i]] - 1]; }); if (small) tags.room(lists.map((q) => q.map((n) => ({ text: W.parts[n - 1] })))); }
  }
  function mark(force) { // the sentence, the pressed buttons and the names that belong to this moment
    const k = dip.step || seek?.step || (later?.step ?? ''), p = k || partAt(T), s = stepOf(p), key = aim + p; setTags(p); if (key === told && !force) return; told = key;
    pills.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.step === s))); kinds.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.group === aim))); const say = aim !== 'film' ? { title: W.groups[aim].name, text: W.groups[aim].text } : p === s ? W.steps[s] : W.steps[s].then[p]; head.textContent = say.title; note.textContent = say.text; range.setAttribute('aria-valuetext', W.steps[s].name);
  }
  function show(k) { // a step from its start. A figure that is paused plays it once and rests; without motion it shows the picture that explains it, and the second one of a step with two parts after a while or at the second press
    goal = until = null; clearTimeout(next); hush(); const was = aim, last = SECOND[k] ?? k; aim = 'film';
    if (rm.matches) { const p = !playing && was === 'film' && T === STILL[k] ? last : k, f = () => { dip.off(); mode = 'film'; weigh('film'); fly = seek = null; T = STILL[p]; still(); mark(true); draw(0, true); if (T === STILL[k] && last !== k) next = setTimeout(() => { if (!playing && mode === 'film' && T === STILL[k]) show(k); }, 4000); }; f.step = p; playing = false; label(); if (need(STILL[p], f)) f(); else mark(true); return; }
    const f = () => {
      if (!playing) { playing = true; until = STILL[last]; label(); }
      if (mode === 'film' && !dip.step && STEPS[k] > T && ORDER.indexOf(k) - ORDER.indexOf(stepOf(partAt(T))) === 1) { dip.off(); wait = 0; seek = { from: T, to: STEPS[k], t: 0, s: clamp(0.4 + (STEPS[k] - T) * 0.1, 0.5, 1), step: k }; } else cut(STEPS[k], k); mark(true);
    }; f.step = k; if (need(Math.min(TOTAL, (until ?? STEPS[k]) + 0.5), f)) f(); else mark(true);
  }
  function group(g) { // one group of the corner opened up; the film waits
    clearTimeout(next); goal = seek = until = null; hush(); playing = false; label(); aim = g; const f = () => { if (g === mode) open = Math.min(open, 0.5); else if (stands() && !rm.matches && !dip.busy) { fly = { from: S.pose(), w0: { ...C.weight }, t: 0, s: 1.5 }; mode = g; open = 1; S.stage.user.vaz = S.stage.user.vel = 0; calm = 0; } else if (rm.matches) { mode = g; T = STILL.copies; weigh(g); open = 1; still(); } else cut(STILL.copies, 'corner', g); mark(true); draw(0, true); }; f.step = 'corner'; if (need(TOTAL, f)) f(); else mark(true);
  }
  function hush() { hot = pin = look = 0; mouse = null; tip.hidden = true; }
  const touchy = () => C && !fly && !dip.busy && !seek && (mode !== 'film' || (T > CORNER.out[0] + CORNER.out[1] && T < STEPS.egress));
  function touch(x, y) { hot = touchy() ? S.pick(x, y)?.num ?? 0 : 0; tip.hidden = !hot; if (hot) sign(hot, x, y); }
  function sign(n, x, y) { tip.hidden = false; tip.lastChild.textContent = W.parts[n - 1]; tip.firstChild.textContent = two(n); const b = tip.offsetWidth, up = mouse?.touch ? 58 : 0, ty = clamp(y - 14 - up, 4, h - 40), end = !small && ty < BUTTON ? w - BUTTON : w; /* left of the full-screen button */ tip.style.transform = `translate(${clamp(x + (x + b + 24 > end ? -b - 14 : 16), 4, Math.max(4, end - b - 4)).toFixed(0)}px, ${ty.toFixed(0)}px)`; }
  function draw(dt, quick) {
    S.draw(dt, T, { mode, open, hot: hot || pin, fly: fly && { from: fly.from, w0: fly.w0, u: ease(fly.t) } }); if (goal === null) range.value = String((T / TOTAL) * 1000);
    const pts = {}, film = aim === 'film', t = T - PARTS.find(([k]) => k === part)[1], free = !seek && !dip.busy && !later;
    for (const id of shown) { const [q, side, a, b, layer, till] = film ? TAGS[part][id] : C.groups[mode].names[id], s = layer && !C ? { x: 0, y: 0 } : S.project(q, film ? layer : id); pts[id] = { ...s, side, dy: (film ? b : a) ?? 0, on: free && (film ? !fly && mode === 'film' && t > a && (till === true || !(t > till)) : (!fly || fly.t > 0.8) && open > 0.6) && s.x > 0 && s.x < w && s.y > 0 && s.y < h }; }
    tags.place(pts, quick ? 0 : dt, w, h, !film && small, !film || Math.abs(S.stage.user.az) > 0.2); const mine = two(hot || pin); spans.forEach((e, i) => e.classList.toggle('on', nums[i] === mine));
  }
  function tick(dt) {
    dip.tick(dt); const u = S.stage.user; if (playing) more();
    if (fly) { fly.t = Math.min(1, fly.t + dt / fly.s); const e = ease(fly.t), to = mode === 'film' ? 'whole' : mode; for (const k in C.weight) C.weight[k] = lerp(fly.w0[k], k === to ? 1 : 0, e); if (fly.t >= 1) fly = null; } else if (mode !== 'film') open = Math.min(1, open + dt / 1.1);
    if (seek) { seek.t = Math.min(1, seek.t + dt / seek.s); T = lerp(seek.from, seek.to, ease(seek.t)); if (seek.t >= 1) seek = null; } else if (goal !== null) { T += (goal - T) * (1 - Math.exp(-dt * 11)); if (Math.abs(goal - T) < 0.01) { T = goal; goal = null; } }
    else if (playing && !fly && !dip.step && mode === 'film' && (wait -= dt) < 0) { T = Math.min(until ?? TOTAL, S.until, T + dt); if (T === until) { until = null; playing = false; label(); } else if (T >= TOTAL) cut(0, ORDER[0]); }
    calm -= dt; if (!u.held && calm < 0 && (playing || fly)) { const k = Math.exp(-dt / 0.8); u.az *= k; u.el *= k; }
    if (mouse && !u.held && (mouse.fresh || (mouse.stay && ++beat % 5 === 0))) { mouse.fresh = false; touch(mouse.x, mouse.y); } mark(); draw(dt);
    if (look && mode !== 'film' && !fly && !dip.busy && open >= 1) { const p = !small && nums.includes(two(look)) ? null : S.find(look); if (p) sign(look, p.x, p.y); look = 0; }
    const now = [T, mode, aim, open, hot, pin, u.az.toFixed(5), u.el.toFixed(5), w, h].join(); quiet = now === was ? quiet + dt : 0; was = now; return Boolean(playing || fly || seek || goal !== null || dip.busy || u.held) || quiet < 1.2; // a picture that rests is not drawn again
  }
  const live = run(fig, {
    make: async (phone) => { const { createParallel } = await import('./scene.js'), s = await createParallel(canvas, { dpr: phone ? 1.75 : 2, shadow: phone ? 1536 : 3072 }); if (asked) try { await s.more(() => dead); } catch (e) { s.dispose(); throw e; } return s; }, // after lost graphics the figure comes back with everything it had
    ready(s) {
      S = s; C = S.corner; fly = null; weigh(mode); label(); mark(true); draw(0, true); const k = later ?? (fresh ? HASH[location.hash] : null); later = null; fresh = false; if (typeof k === 'function') k(); else if (k) show(k);
      fig.parallel = { // for tests and for recording
        scene: S, get T() { return T; }, get step() { return partAt(T); }, get mode() { return mode; }, all: () => S.more(() => dead).then(() => { C = S.corner; }), show, group,
        set(t) { playing = false; until = null; label(); dip.off(); seek = goal = fly = null; mode = aim = 'film'; weigh('film'); T = clamp(t, 0, S.until); mark(true); draw(0, true); }, open(g, a = 1) { this.set(STILL.copies); mode = aim = g; weigh(g); open = a; mark(true); draw(0, true); }, view(az, el) { const u = S.stage.user; u.az = az * Math.PI / 180; u.el = el * Math.PI / 180; draw(0, true); },
        advance(dt = 1 / 60) { for (let t = dt; t > 1e-6; t -= 1 / 60) tick(Math.min(t, 1 / 60)); }, play() { playing = true; wait = 0; until = null; label(); live.kick(); }, pause() { playing = false; until = null; label(); }, touch(x, y) { mouse = { x, y }; touch(x, y); draw(0, true); return hot; },
      };
    },
    tick, size(a, b, s) { w = a; h = b; small = s; ids = null; reserve(note, [...Object.values(W.steps).flatMap((x) => [x, ...Object.values(x.then ?? {})]), ...Object.values(W.groups)].map((x) => x.text)); if (S) mark(true); }, grab() { calm = 3.5; },
  });
  live.on(play, 'click', () => { if (!S) return; clearTimeout(next); until = null; wait = 0; if (mode !== 'film') { playing = true; show('corner'); label(); live.kick(); return; } playing = !playing; dip.stop(); label(); live.kick(); });
  pills.forEach((b) => live.on(b, 'click', () => { if (S) { show(b.dataset.step); live.kick(); } else later = () => show(b.dataset.step); })); kinds.forEach((b) => live.on(b, 'click', () => { if (S) { group(b.dataset.group); live.kick(); } else later = () => group(b.dataset.group); }));
  live.on(range, 'input', () => {
    if (!S) return; const to = (Number(range.value) / 1000) * TOTAL; later = null; clearTimeout(next); if (playing) { playing = false; until = null; label(); } hush(); if (S.until < to) { later = () => { range.value = String((to / TOTAL) * 1000); range.dispatchEvent(new Event('input')); }; more(); }
    if (mode !== 'film') { mode = aim = 'film'; weigh('film'); fly = null; T = to; } dip.off(); seek = null; aim = 'film'; const t = Math.min(to, S.until); if (rm.matches || Math.abs(t - T) > 5) { T = t; goal = null; } else goal = t; live.kick();
  });
  live.on(range, 'keydown', (e) => { const d = { ArrowRight: 10, ArrowUp: 10, ArrowLeft: -10, ArrowDown: -10, PageUp: 100, PageDown: -100 }[e.key]; if (!d) return; e.preventDefault(); range.value = String(((goal ?? T) / TOTAL) * 1000 + d); range.dispatchEvent(new Event('input')); });
  live.on(window, 'hashchange', () => { const k = HASH[location.hash]; if (!k) return; if (S) { show(k); live.kick(); } else later = () => show(k); });
  // touch: a mouse shows the name while it rests on a part of the corner, a finger with a tap
  const spot = (e) => { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; }, clear = () => { mouse = null; hot = 0; tip.hidden = true; live.kick(); }; let down = null, rest = null; // rest: the page has moved under a mouse that stands still
  live.on(canvas, 'pointermove', (e) => { if (!S || e.pointerType === 'touch') return; if (rest && Math.hypot(e.clientX - rest[0], e.clientY - rest[1]) < 5) return; rest = null; if (e.buttons) { tip.hidden = true; hot = 0; mouse = null; return; } mouse = { ...spot(e), fresh: true, stay: true }; live.kick(); }); live.on(canvas, 'pointerleave', (e) => { if (e.pointerType !== 'touch' && !pin) clear(); });
  live.on(canvas, 'pointerdown', (e) => { down = [e.clientX, e.clientY, e.timeStamp]; pin = look = 0; if (!hot) tip.hidden = true; }); live.on(canvas, 'pointerup', (e) => { if (!S || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8 || e.timeStamp - down[2] > 600) return; if (e.pointerType === 'touch') { mouse = { ...spot(e), fresh: false, touch: true, stay: false }; touch(mouse.x, mouse.y); if (!hot) for (const [a, b] of [[0, -9], [9, 0], [-9, 0], [0, 9]]) { touch(mouse.x + a, mouse.y + b); if (hot) break; } } live.kick(); });
  // the list of names below: a name opens its group and turns its part gold
  list.forEach((b) => live.on(b, 'click', (e) => { if (!S) return; const n = Number(b.dataset.part), g = groupOf[n - 1]; if (aim !== g) group(g); else tip.hidden = true; rest = [e.clientX, e.clientY]; pin = look = n; hot = 0; mouse = null; $('.stage').scrollIntoView({ block: 'center', behavior: rm.matches ? 'auto' : 'smooth' }); live.kick(); }));
  return () => { dead = true; clearTimeout(next); live.stop(); };
}
