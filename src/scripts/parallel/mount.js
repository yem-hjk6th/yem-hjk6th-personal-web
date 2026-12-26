// Clock, slider, group buttons, names and touch of the corner bay.
import { clamp, lerp } from '../printcell/pack.js';
import { CORNER, names, reserve, run } from '../stairbuild/figure.js';

const STEPS = [[0, 'apart'], [0.2, 'ground'], [3.05, 'lower'], [7.1, 'upper'], [11.35, 'facade'], [14.95, 'roof']], REST = { apart: 0.25, closed: 2.2 }, OPENING = 1.8, PACE = 1.9 /* seconds of the assembly per second of the clock */, soft = (u) => u * u * u * (u * (6 * u - 15) + 10);

export function mountParallel(fig) {
  const $ = (s) => fig.querySelector(s), rm = matchMedia('(prefers-reduced-motion: reduce)'), W = JSON.parse(fig.dataset.words), named = JSON.parse(fig.dataset.named), play = $('[data-act="play"]'), pills = [...fig.querySelectorAll('[data-group]')], note = $('[data-out="note"]'), range = $('input[type="range"]'), tip = $('.tip'), tags = names(fig, [0.22, 0.78]), list = [...fig.querySelectorAll('[data-part]')], two = (n) => String(n).padStart(2, '0'), label = (n) => `${two(n)} ${W.parts[n - 1]}`;
  let S = null, G = null, NAMED = null, BY = null, LAYERS = null, T = 0, near = 1, told = null, mode = 'whole', open = 1, playing = !rm.matches, way = 1, wait = REST.apart, goal = null, fly = null, text = '', calm = 0, w = 0, h = 0, small = false, first = null, hot = 0, pin = 0, mouse = null, beat = 0, back = null, seek = 0, nums = [], spans = [];
  const whole = () => mode === 'whole', set = (v) => { if (whole()) T = v * S.total; else open = 1 - v; }, get = () => (whole() ? T / S.total : 1 - open); // 0 = apart, 1 = together
  function say(force) {
    const k = whole() ? (T >= S.total - 0.05 ? 'closed' : way < 0 ? 'apart' : STEPS.findLast(([t]) => (playing ? Math.max(T, 0.2) : T) >= t)[1]) : mode, /* on the way back the parts leave: one line for all of them */ t = whole() ? W.steps[k] : W.groups[k].text; if (t !== text || force) { text = t; note.textContent = t; } range.setAttribute('aria-valuetext', `${Math.round(get() * 100)}%`);
  }
  const mark = () => { play.textContent = playing ? W.pause : W.play; pills.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.group === mode))); };
  const shown = () => (!whole() ? G[mode].names : near > 0.99 && T > NAMED.from && T < NAMED.to + 0.4 ? NAMED.names : null); // the names of this moment
  function setTags() {
    told = shown(); const ids = Object.keys(told ?? {}).sort((a, b) => BY[a].num - BY[b].num); const k = Math.min(1.11, h / w); /* beside the bay, in any shape of the picture */ tags.set(ids.map((id) => ({ id, text: label(BY[id].num) })), whole() ? [0.5 - 0.325 * k, 0.5 + 0.315 * k] : G[mode].side);
    nums = ids.map((id) => two(BY[id].num)); spans = [...fig.querySelectorAll('.tags span')]; fig.querySelectorAll('.tags i').forEach((e, i) => { e.textContent = nums[i]; }); fig.querySelectorAll('.key li').forEach((e, i) => { e.dataset.n = nums[i]; e.textContent = W.parts[BY[ids[i]].num - 1]; });
  }
  function enter(m, now) { // another group, or the whole bay again
    if (m === mode && !now) { goal = null; way = 1; if (!whole()) back = { from: open, to: 1, t: 0, s: 1.2 }; return; }
    fly = now ? null : { from: S.pose(), w0: { ...S.weight }, t: 0, s: whole() || m === 'whole' ? 1.9 : 1.5 }; mode = m; goal = back = null; hot = pin = seek = 0; tip.hidden = true; if (whole()) { wait = 1.2; way = T >= S.total ? -1 : 1; } else { playing = false; open = 1; } if (now) for (const k in S.weight) S.weight[k] = k === m ? 1 : 0; const u = S.stage.user; u.vaz = u.vel = 0; calm = 0; setTags(); mark(); say(true);
  }
  function draw(dt, still) {
    S.frame(dt, { T, apart: open, mode, fly: fly && { from: fly.from, w0: fly.w0, u: soft(fly.t) }, gold: hot || pin, near: soft(near) }); if (goal === null) range.value = String(get() * 1000);
    if (shown() !== told) setTags();
    const pts = {}, ready = !fly || fly.t > 0.8; for (const [id, [q, side, dy = 0]] of Object.entries(told ?? {})) { const p = S.project(id, q); pts[id] = { ...p, side, dy, on: ready && (whole() ? T < NAMED.to : open > 0.45) && p.x > 0 && p.x < w && p.y > 0 && p.y < h }; } tags.place(pts, still ? 0 : dt, w, h, small, true); const on = two(hot || pin); spans.forEach((e, i) => e.classList.toggle('on', nums[i] === on));
  }
  function touch(x, y) { hot = S.pick(x, y)?.num ?? 0; tip.hidden = !hot; if (hot) sign(hot, x, y); }
  function sign(n, x, y) { tip.hidden = false; tip.lastChild.textContent = W.parts[n - 1]; tip.firstChild.textContent = two(n); const b = tip.offsetWidth, up = mouse?.touch ? 58 : 0, ty = clamp(y - 14 - up, 4, h - 40), end = !small && ty < CORNER ? w - CORNER : w; /* left of the full-screen button */ tip.style.transform = `translate(${clamp(x + (x + b + 24 > end ? -b - 14 : 16), 4, Math.max(4, end - b - 4)).toFixed(0)}px, ${ty.toFixed(0)}px)`; }
  function tick(dt) {
    const u = S.stage.user; if (fly) { fly.t = Math.min(1, fly.t + dt / fly.s); const e = soft(fly.t); for (const k in S.weight) S.weight[k] = lerp(fly.w0[k], k === mode ? 1 : 0, e); if (fly.t >= 1) fly = null; }
    if (goal !== null) { const v = get(), n = v + (goal - v) * (1 - Math.exp(-dt * 11)); set(Math.abs(goal - n) < 4e-4 ? goal : n); if (Math.abs(goal - n) < 4e-4) goal = null; } else if (back) { back.t = Math.min(1, back.t + dt / back.s); open = lerp(back.from, back.to, soft(back.t)); if (back.t >= 1) back = null; } else if (playing && !fly && (wait -= dt) < 0) {
      if (whole()) { if (way > 0) { T = Math.min(S.total, T + dt * PACE); if (T >= S.total) { way = -1; wait = REST.closed; } } else { const v = T / S.total; T = Math.max(0, T - (dt * S.total * (0.35 + 5.2 * v * (1 - v))) / OPENING); if (T <= 0) { way = 1; wait = REST.apart; } } } else { open = clamp(open - (way * dt) / 3.4); if (open <= 0 || open >= 1) { way = open <= 0 ? -1 : 1; wait = open <= 0 ? 1.6 : 4; } }
    }
    near = clamp(near + clamp((goal !== null ? 1 : playing ? Number(way > 0) : near) - near, -dt * 1.2, dt * 1.2)); // on the way back the whole bay opens at once
    calm -= dt; if (!u.held && calm < 0 && (playing || fly)) { const k = Math.exp(-dt / 0.8); u.az *= k; u.el *= k; }
    if (mouse && !fly && !u.held && (mouse.fresh || (mouse.stay && ++beat % 5 === 0))) { mouse.fresh = false; touch(mouse.x, mouse.y); } say(); draw(dt); if (seek && !fly && !back && goal === null) { const p = !small && Object.keys(G[mode].names).some((k) => BY[k].num === seek) ? null : S.find(seek); if (p) sign(seek, p.x, p.y); seek = 0; }
  }
  const live = run(fig, {
    make: async (phone) => { const [m, p] = await Promise.all([import('./scene.js'), import('./parts.js')]); ({ GROUPS: G, NAMED } = m); ({ BY, LAYERS } = p); return m.createBay(fig.querySelector('.stage canvas'), { dpr: phone ? 1.75 : 2, shadow: phone ? 1536 : 2048 }); },
    ready(s) {
      S = s; mark(); say(true); draw(0, true); if (first) enter(first);
      fig.parallel = {
        scene: S, get T() { return T; }, get mode() { return mode; },
        at({ apart, group, view } = {}) { playing = false; way = near = 1; goal = back = fly = null; if (group !== undefined && (group ?? 'whole') !== mode) enter(group ?? 'whole', true); if (apart !== undefined) set(1 - apart); if (view) { S.stage.user.az = (view[0] ?? 0) * Math.PI / 180; S.stage.user.el = (view[1] ?? 0) * Math.PI / 180; } mark(); say(true); draw(0, true); },
        advance(dt = 1 / 60) { for (let t = dt; t > 1e-6; t -= 1 / 60) tick(Math.min(t, 1 / 60)); }, play() { playing = true; wait = 0; mark(); live.kick(); }, pause() { playing = false; mark(); }, touch(x, y) { mouse = { x, y }; touch(x, y); draw(0, true); return hot; },
      };
    },
    tick, size(a, b, s) { w = a; h = b; small = s; reserve(note, [...Object.values(W.steps), ...Object.values(W.groups).map((g) => g.text).filter(Boolean)]); tags.room(named.map((l) => l.map((n) => ({ text: W.parts[n - 1] })))); }, grab() { calm = 3.5; },
  });
  live.on(play, 'click', () => { playing = !playing; wait = 0; goal = back = null; if (playing && whole()) way = T >= S.total ? -1 : way; if (playing && !whole()) way = open > 0.5 ? 1 : -1; mark(); live.kick(); });
  pills.forEach((b) => live.on(b, 'click', () => { if (!S) { first = b.dataset.group; return; } const from = mode; enter(b.dataset.group); if (b.dataset.group === 'whole' && from !== 'whole' && !rm.matches) { playing = true; mark(); } if (rm.matches) { fly = null; for (const k in S.weight) S.weight[k] = k === mode ? 1 : 0; } live.kick(); }));
  live.on(range, 'input', () => { if (!S) return; const v = Number(range.value) / 1000; if (playing) { playing = false; mark(); } back = null; way = v >= 1 ? -1 : 1; if (rm.matches) { set(v); goal = null; } else goal = v; live.kick(); });
  live.on(range, 'keydown', (e) => { const d = { ArrowRight: 20, ArrowUp: 20, ArrowLeft: -20, ArrowDown: -20, PageUp: 120, PageDown: -120 }[e.key]; if (!d) return; e.preventDefault(); range.value = String(1000 * (goal ?? get()) + d); range.dispatchEvent(new Event('input')); });
  // touch: a mouse shows the name while it rests on a part, a finger with a tap
  const canvas = $('.stage canvas'), spot = (e) => { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; }, clear = () => { mouse = null; hot = 0; tip.hidden = true; live.kick(); }; let down = null, rest = null; // rest: the page has moved under a mouse that stands still
  live.on(canvas, 'pointermove', (e) => { if (!S || e.pointerType === 'touch') return; if (rest && Math.hypot(e.clientX - rest[0], e.clientY - rest[1]) < 5) return; rest = null; if (e.buttons) { tip.hidden = true; hot = 0; mouse = null; return; } mouse = { ...spot(e), fresh: true, stay: true }; live.kick(); }); live.on(canvas, 'pointerleave', (e) => { if (e.pointerType !== 'touch' && !pin) clear(); });
  live.on(canvas, 'pointerdown', (e) => { down = [e.clientX, e.clientY, e.timeStamp]; pin = seek = 0; if (!hot) tip.hidden = true; }); live.on(canvas, 'pointerup', (e) => { if (!S || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8 || e.timeStamp - down[2] > 600) return; const t = e.pointerType === 'touch'; if (t) { mouse = { ...spot(e), fresh: false, touch: true, stay: false }; touch(mouse.x, mouse.y); if (!hot) for (const [a, b] of [[0, -9], [9, 0], [-9, 0], [0, 9]]) { touch(mouse.x + a, mouse.y + b); if (hot) break; } } live.kick(); });
  // the list of names below: a name brings its group close and turns its part gold
  list.forEach((b) => live.on(b, 'click', (e) => { if (!S) return; rest = [e.clientX, e.clientY]; const n = Number(b.dataset.part), g = LAYERS.findLast((l) => l.num === n).group; if (mode !== g) pills.find((p) => p.dataset.group === g).click(); else tip.hidden = true; pin = seek = n; hot = 0; mouse = null; $('.stage').scrollIntoView({ block: 'center', behavior: rm.matches ? 'auto' : 'smooth' }); live.kick(); }));
  return live.stop;
}
