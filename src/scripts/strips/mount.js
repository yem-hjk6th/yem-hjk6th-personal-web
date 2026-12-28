// Clock, state bar, slider, chosen strip and labels of the six strips. The 3D scene comes with the first look at the figure.
// The tour rests at four of the eight states; after the last one it goes on with the first by a cross-fade. Only measured states show numbers.
import { createGhost } from '../printcell/ghost.js';
import { clamp } from '../printcell/pack.js';
import { reserve, run } from '../stairbuild/figure.js';
import { after, arc, BY_BEND, changeLine, CHANGES, inBox, LAST, LONG, mm, PAIR, PLACE, PLAN, rests, SPREAD, stateLine, STATES, stripLine, THICK, way, WIDE } from './course.js';

const TRACE = 0.8, FADE = 0.7, FRONT = -WIDE / 2 - 0.7; // s: the arc is traced along the first strip, a cross-fade; mm: the side of the strips that faces the viewer
const TICKS = [...PLAN.ticks.t.map((t) => [`${t}\u00a0mm`, [PLAN.x(t), PLAN.y(PLAN.ends[0]) - 8, 0], -50, 15]), ...PLAN.ticks.m.map((m) => [String(m), [PLAN.x(PLAN.side[1]) + 8, PLAN.y(m), 0], 0, -50])]; // text, place on the plan, shift in % of its size

export function mountStripStates(fig) {
  const $ = (s) => fig.querySelector(s), out = (k) => $(`[data-out="${k}"]`), rm = matchMedia('(prefers-reduced-motion: reduce)'), W = JSON.parse(fig.dataset.words), canvas = $('.stage canvas'), tags = $('.tags'), feet = $('.feet'), play = $('[data-act="play"]'), time = $('[data-act="time"]'), picker = $('[data-act="pick"]'), marks = [...fig.querySelectorAll('[data-state]')], views = [...fig.querySelectorAll('[data-view]')], texts = [out('name'), out('vals'), out('own'), out('note')];
  let S = null, ghost = null, all = false, s = 0, leg = null, stay = 0, spread = 0, playing = !rm.matches, wish = playing, tour = playing, goal = false, pick = 0, mine = false, chosen = PAIR, ring = 1, traced = 1, dim = 1, w = 0, h = 0, last = '', rest = 0, said = '', mouse = null, first = null, down = null, long = 0;
  const word = (i) => W.states[STATES[i].id], tell = (i) => (tour && W[`tour_${STATES[i].id}`]) || word(i).text, label = () => { play.textContent = playing || goal ? W.pause : W.play; }, landed = () => spread >= SPREAD;
  const now = () => (leg ? [leg.a, leg.b, leg.u] : [Math.floor(s), Math.min(LAST, Math.floor(s) + 1), s % 1]), bar = () => (leg ? leg.a + (leg.b - leg.a) * leg.u : s); // state before, state after, share of the way; place on the bar

  // ---- labels on the picture: "straight", radii, the axes of the plan, the thickness below each clamp
  const tag = (cls = '', text = '') => { const e = document.createElement('span'); e.className = cls; e.textContent = text; tags.append(e); let wide = 0; return { e, set(t) { if (e.textContent !== t) { e.textContent = t; wide = e.offsetWidth; } }, put(p, sx, sy, on = 1) { const q = on > 0.01 && S.project(p); e.style.opacity = on.toFixed(2); if (!q) return; const x = wide ? clamp(q[0] + (sx * wide) / 100, 4, w - wide - 4) : q[0]; e.style.transform = `translate(${x.toFixed(1)}px,${q[1].toFixed(1)}px) translate(${wide ? 0 : sx.toFixed(1)}%,${sy.toFixed(1)}%)`; } }; }; // a label whose words were set stays inside the picture
  const upright = tag('blue', W.straight), radii = [tag('blue r'), tag('blue r')], axes = TICKS.map(([t]) => tag('', t)), titles = [tag('axis', W.axis_t), tag('axis', W.axis_m)];
  const nums = THICK.map((t, i) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `${t.toFixed(1)}<i>\u00a0mm</i>`; b.setAttribute('aria-label', `${W.strip} ${i + 1}, ${t.toFixed(1)}\u00a0mm ${W.thick}`); feet.append(b); return b; });
  function place(i) { // i: the state whose numbers stand there
    tags.style.opacity = feet.style.opacity = String(dim); feet.style.visibility = all ? 'hidden' : 'inherit';
    upright.put([PLACE[pick < 3 ? 5 : 0], FRONT, 38 + LONG + 10], -50, -100, all ? 0 : 1); nums.forEach((b, i) => { const [x, y] = S.project([PLACE[i], -25, 0]); b.style.transform = `translate(${x.toFixed(1)}px,${(y + 3).toFixed(1)}px) translate(-50%,0)`; });
    const f = all ? clamp((spread - 1.4) / 0.8) : 0; axes.forEach((a, i) => a.put(TICKS[i][1], TICKS[i][2], TICKS[i][3], f)); const [x6, y6] = S.project(TICKS[2][1]), [x24, y] = S.project(TICKS[7][1]); titles[0].e.style.opacity = f.toFixed(2); titles[0].e.style.transform = `translate(${x6.toFixed(1)}px,${(y6 + 20).toFixed(1)}px) translate(-50%,0)`; titles[1].e.style.opacity = f.toFixed(2); long ||= titles[1].e.offsetWidth; titles[1].e.style.transform = `translate(${Math.min(x24 - 4, w - 5 - long).toFixed(1)}px,${(y - 20).toFixed(1)}px) translate(0,-100%)`;
    radii.forEach((r, q) => { const n = all ? chosen[q] : q ? undefined : pick, k = n === undefined ? 0 : all ? CHANGES[n].dk : STATES[i].k[n]; if (n === undefined || ring < 0.02) return r.put([0, 0, 0], 0, 0, 0); const [p, sx, sy] = S.beside(n, all && q > 0); r.set(mm(k, W)); r.put(p, sx, sy, ring); });
  }

  const facts = $('.facts'), over = () => getComputedStyle(facts).gridRowStart === '1'; // in the cell of the picture
  function room() { // where the numbers stand below the picture they keep the height of their longest version; over the picture: right and lower end of the longest one, px
    facts.style.minHeight = ''; const free = over(), c = facts.cloneNode(true), [, vals, own] = c.children; c.setAttribute('aria-hidden', 'true'); c.style.cssText = `position:absolute;visibility:hidden;width:${free ? 'max-content' : `${facts.offsetWidth}px`}`; facts.after(c); let most = 0, wide = 0;
    STATES.forEach((_, i) => { vals.innerHTML = stateLine(i, W); own.textContent = stripLine(i, 5, W); most = Math.max(most, c.offsetHeight); wide = Math.max(wide, c.offsetWidth); }); c.remove(); if (free) return [facts.offsetLeft + wide, facts.offsetTop + most]; facts.style.minHeight = `${most}px`; return [0, 0];
  }

  // ---- the words: numbers and the note under the picture are true for the state above them; on the way to the next state they fade and come back on arrival. A position between two states says so.
  // The name of the state comes as soon as the strips set out: it says what happens to them now. The line about one strip is there when the visitor pauses or points at a strip
  function say(force) {
    const [a, b, u] = now(), between = !all && !playing && !goal && u > 0.01 && u < 0.99, n = u < 0.5 ? a : b, early = (playing || goal) && leg && !all, m = early ? (u < 0.07 ? a : b) : n, key = all ? `all ${landed()} ${chosen}` : `${between || n} ${m} ${pick} ${tour}`;
    const o = all || between || u === 0 ? 1 : u < 0.5 ? clamp(1 - u / 0.13) : clamp((u - 0.86) / 0.12), first = early ? (u < 0.07 ? 1 - u / 0.07 : clamp((u - 0.07) / 0.1)) : o; texts.forEach((e, q) => { e.style.opacity = !all || q !== 2 ? ((q ? o : first) * dim).toFixed(2) : landed() ? '1' : '0'; });
    if (!all && Math.abs(Number(time.value) - bar()) > 0.004) time.value = bar().toFixed(2);
    if (key === said && !force) return; said = key; const [name, vals, own, note] = texts, set = (e, t) => { if (e.textContent !== t) e.textContent = t; };
    if (all) { set(name, W.all_name); vals.innerHTML = ''; set(own, chosen.map((q) => changeLine(q, W)).join('\n')); set(note, !landed() ? W.all_start : chosen.length > 1 ? W.all_pair : W.all_one); picker.setAttribute('aria-valuetext', changeLine(chosen[0], W)); $('.bars .on').setAttribute('d', chosen.map((q) => { const x = BY_BEND.indexOf(q); return `M${x} 40V${(40 - (38 * CHANGES[q].dk) / CHANGES[BY_BEND[BY_BEND.length - 1]].dk).toFixed(1)}`; }).join('')); return; }
    set(name, between ? W.between : word(m).name); vals.innerHTML = between ? '' : stateLine(n, W); set(own, between || (tour && playing && !mine) ? '' : stripLine(n, pick, W)); set(note, between ? W.between_text : tell(n)); time.setAttribute('aria-valuetext', between ? W.between : word(m).name);
    marks.forEach((b, q) => { b.setAttribute('aria-pressed', String(q === m && !between)); }); nums.forEach((b, q) => b.setAttribute('aria-pressed', String(q === pick)));
  }

  // ---- picture
  function draw(dt) { const [a, b, u] = now(); S.frame(dt, { s, leg: leg ?? undefined, all, spread, pick, chosen, ring, grow: traced * (2 - traced), air: playing && !all && (inBox(a) || (u > 0 && inBox(b))) ? 1 : 0 }); place(u < 0.5 ? a : b); }
  function cut(change) { // a cross-fade; the film never runs backward
    if (rm.matches) { change(); ring = 1; say(); draw(0); return; } draw(0); ghost.take(); change(); ring = 0; dim = 0; say(); draw(0); ghost.fade(FADE);
  }
  const stand = (i) => { s = i; leg = null; stay = 0; traced = 1; }, begin = () => { stand(0); if (!rm.matches) traced = ring = 0; }; // a round begins with the first state; there the arc is traced along the strip, then come the rest of its circle and the radius
  function onward() { // the tour goes on: from between two states to the next one, from a state to the next stop, after the last one again to the first
    const a = Math.floor(s), b = s > a ? a + 1 : after(a); if (b === null) cut(begin); else { traced = 1; leg = { a, b, u: s - a }; }
  }
  function tick(dt) {
    ghost.step(dt); if (dim < 1) dim = Math.min(1, dim + dt / 0.5);
    if (all) { if (playing) { spread += dt; if (landed()) { spread = SPREAD; playing = false; label(); } } } else if (leg) { if (playing || goal) { leg.u += dt / way(leg.a, leg.b); if (leg.u >= 1) { stand(leg.b); goal = false; label(); } } } else if (playing && (stay += dt) > rests(s)) onward();
    if (mouse) { const n = S.nearest(...mouse, 26); mouse = null; canvas.style.cursor = n === null ? '' : 'pointer'; if (n !== null) choose(n); }
    if (traced < 1) traced = Math.min(1, traced + dt / TRACE);
    const want = (all ? landed() : !leg && s % 1 === 0 && traced === 1) ? 1 : 0; ring = rm.matches || Math.abs(want - ring) < 0.004 ? want : ring + (want - ring) * (1 - Math.exp(-dt * (want ? 6 : 14))); say();
    const u = S.stage.user, seen = [s, leg?.u, spread, all, pick, chosen, ring, traced, dim, w, h, u.az.toFixed(5), u.el.toFixed(5)].join(); rest = seen === last ? rest + dt : 0; last = seen; if (rest < 0.3) draw(dt); // a picture that rests is not drawn again
  }
  function choose(n) { // a strip, or a change on the plan
    if (!all && !mine) { mine = true; say(true); }
    if (all ? !landed() || (chosen.length === 1 && chosen[0] === n) : n === pick) return; ring = rm.matches ? 1 : 0; rest = 0;
    if (all) { chosen = [n]; picker.value = String(BY_BEND.indexOf(n)); } else { pick = n; marks.forEach((b, i) => b.querySelector('.bend').setAttribute('d', arc(STATES[i].k[n], 0.25))); } say(true);
  }
  function go(i) { // to a state: the next one by its way there, any other by a cross-fade
    wish = playing = tour = goal = false; const a = Math.floor(s); if (!leg && s === i) stay = 0; else if (!rm.matches && i === (leg ? leg.b : a + 1)) { leg ??= { a, b: i, u: s - a }; goal = true; } else cut(() => stand(i)); label(); say(true); live.kick();
  }
  function turn(on, hand) { // the other view. The strips glide to the floor plan; the way back is a cross-fade
    if (on === all && !(on && hand)) return; goal = false; fig.dataset.now = on ? 'all' : 'six'; views.forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.view === 'all') === on))); const set = () => { all = on; chosen = PAIR; picker.value = String(BY_BEND.indexOf(PAIR[0])); S.stage.user.az = S.stage.user.el = 0; spread = on && rm.matches ? SPREAD : 0; if (!on) stand(Math.round(bar())); };
    if (on && !all && !rm.matches) { set(); ring = 0; playing = true; } else { cut(set); playing = on ? !rm.matches : wish; } label(); say(true); live.kick();
  }

  const live = run(fig, {
    make: async (phone) => { const { createStripScene } = await import('./scene.js'); return createStripScene(canvas, { dpr: phone ? 1.75 : 2, shadow: phone ? 1536 : 2560 }); },
    ready(scene) {
      S = scene; S.resize(...S.stage.size, over(), room()); ghost = createGhost(canvas); if (playing) begin(); label(); say(true); draw(0); // the first picture is the first state, as on the still
      fig.strips = { scene: S, get s() { return bar(); }, get view() { return all ? 'all' : 'six'; }, get pick() { return all ? chosen : pick; }, get playing() { return playing; }, choose, play() { wish = playing = tour = true; label(); live.kick(); }, pause() { wish = playing = goal = false; label(); }, advance(dt) { rest = 0; for (let t = dt; t > 1e-6; t -= 0.05) tick(Math.min(0.05, t)); },
        at({ view = 'six', state = 0, u } = {}) { playing = wish = tour = goal = false; all = view === 'all'; chosen = PAIR; picker.value = String(BY_BEND.indexOf(PAIR[0])); fig.dataset.now = all ? 'all' : 'six'; views.forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.view === 'all') === all))); spread = all ? (u ?? 1) * SPREAD : 0; if (!all) stand(state + (u ?? 0)); const a = S.stage.user; a.az = a.el = a.vaz = a.vel = 0; ring = (all ? landed() : s % 1 === 0) ? 1 : 0; dim = 1; label(); say(true); draw(0); return all ? spread : s; } };
      if (first) { const f = first; first = null; f(); }
    },
    tick, size(a, b) { w = a; h = b; long = 0; S?.resize(a, b, over(), room()); rest = 0; if (!S) room(); reserve(out('note'), [...Object.values(W.states).map((q) => q.text), W.between_text, W.all_start, W.all_pair, W.all_one]); }, grab() { rest = 0; },
  });
  const act = (f) => (...a) => { if (S) f(...a); else first = () => f(...a); };
  live.on(play, 'click', act(() => { if (playing || goal) wish = playing = goal = false; else if (all && landed()) turn(true, true); else { wish = playing = tour = true; if (!all && !leg) onward(); } label(); say(true); live.kick(); })); // a rest is for reading: who presses Play has read
  views.forEach((b) => live.on(b, 'click', act(() => turn(b.dataset.view === 'all')))); marks.forEach((b, i) => live.on(b, 'click', act(() => go(i)))); nums.forEach((b, i) => live.on(b, 'click', act(() => { choose(i); live.kick(); })));
  live.on(time, 'input', act(() => { wish = playing = tour = goal = false; stand(Number(time.value)); label(); say(); rest = 0; live.kick(); }));
  live.on(time, 'change', act(() => { const n = Math.round(s); if (!leg && Math.abs(s - n) < 0.14) { stand(n); rest = 0; say(); live.kick(); } }));
  live.on(time, 'keydown', act((e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 1, PageDown: -1, Home: -9, End: 9 }[e.key]; if (!d) return; e.preventDefault(); const p = bar(), n = d > 0 ? Math.floor(p + 1e-6) + 1 : Math.ceil(p - 1e-6) - 1; go(clamp(Math.abs(d) > 1 ? (d > 0 ? LAST : 0) : n, 0, LAST)); }));
  live.on(picker, 'input', act(() => { if (!landed()) { spread = SPREAD; playing = false; label(); } choose(BY_BEND[Number(picker.value)]); live.kick(); }));
  live.on(canvas, 'pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  const spot = (e) => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  live.on(canvas, 'pointermove', (e) => { if (!S || e.pointerType !== 'mouse' || e.buttons) return; mouse = spot(e); rest = 0; live.kick(); });
  live.on(canvas, 'pointerup', (e) => { if (!S || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return; const n = S.nearest(...spot(e), e.pointerType === 'mouse' ? 26 : 38); if (n !== null) { choose(n); live.kick(); } });
  live.on(document, 'visibilitychange', () => { rest = 0; live.kick(); });
  return live.stop;
}
