// A figure that gets no 3D graphics plays its film instead, with the same steps, sentences and buttons. Some browsers give none (locked office computers,
// a graphics card that is full), and some take them away later. The film and the list of its sentences are recorded from the live figure.
// data-film on the figure: { wide: [film, list], narrow: [film, list] }; the narrow pair stands in where the picture is taller than wide.
export function standIn(fig) {
  const films = fig.dataset.film ? JSON.parse(fig.dataset.film) : null, box = fig.querySelector('.stage'), $ = (s) => fig.querySelector(s), W = fig.dataset.words ? JSON.parse(fig.dataset.words) : {};
  let v = null, marks = [], seconds = 1, at = -1, raf = 0, wanted = true, seen = false, asked = false, ac = null, eye = null;
  const quiet = matchMedia('(prefers-reduced-motion: reduce)'), text = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };
  function show() { // the words and buttons that belong to this moment of the film
    const t = v.currentTime; let i = 0; while (i + 1 < marks.length && marks[i + 1].t <= t + 0.02) i += 1; const range = $('input[type="range"]'); if (range) range.value = String((t / seconds) * 1000);
    if (i === at) return; at = i; const m = marks[i], count = $('[data-out="count"]'), key = $('.key'); text($('[data-out="note"]'), m.text ?? ''); if (count) { count.classList.toggle('is-on', Boolean(m.count)); if (m.count) text(count, m.count); }
    if (key) key.replaceChildren(...(m.key ?? []).map((n) => { const li = document.createElement('li'); li.textContent = n; return li; }));
    fig.querySelectorAll('[data-step]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.step === m.step)));
    const b = fig.querySelector(`[data-step="${m.step}"]`), row = b?.parentElement; if (row && row.scrollWidth > row.clientWidth + 1) row.scrollTo({ left: b.offsetLeft - (row.clientWidth - b.offsetWidth) / 2, behavior: quiet.matches ? 'auto' : 'smooth' }); // on a phone the row of steps is longer than the screen
  }
  const loop = () => { raf = 0; if (!v) return; show(); if (!v.paused) raf = requestAnimationFrame(loop); }, wake = () => { if (!raf) raf = requestAnimationFrame(loop); };
  function run() { if (!v) return; text($('[data-act="play"]'), (wanted ? W.pause : W.play) ?? ''); if (wanted && seen) v.play().then(wake, () => { wanted = false; run(); }); else { v.pause(); wake(); } }
  function go(step) { // to the start of a step; a reader who wants no motion sees the middle of it
    const i = marks.findIndex((m) => m.step === step); if (i < 0) return; const next = marks.slice(i).find((m) => m.step !== step)?.t ?? seconds; v.currentTime = wanted ? marks[i].t + 0.03 : marks[i].t + (next - marks[i].t) * 0.7; v.addEventListener('seeked', wake, { once: true }); run();
  }
  return {
    get on() { return Boolean(v); },
    async start() {
      if (!films || asked) return; asked = true; ac = new AbortController(); const { signal } = ac, [src, list] = box.clientWidth / box.clientHeight < 1.1 ? films.narrow : films.wide;
      try {
        const data = await (await fetch(list, { signal })).json(), el = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, preload: 'auto', tabIndex: -1, src }); el.setAttribute('aria-hidden', 'true'); el.setAttribute('playsinline', ''); el.className = 'film';
        el.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:contain;'; signal.addEventListener('abort', () => { if (v !== el) { el.removeAttribute('src'); el.load(); } }); await new Promise((ok, no) => { el.addEventListener('loadeddata', ok, { once: true, signal }); el.addEventListener('error', no, { once: true, signal }); el.load(); });
        if (signal.aborted) return; ({ marks, seconds } = data); v = el; at = -1; wanted = !quiet.matches; box.querySelector('canvas').after(el); fig.classList.add('has-film');
      } catch { if (!signal.aborted) asked = false; return; } // the still picture stays
      const take = (e) => { e.stopImmediatePropagation(); e.preventDefault(); }; // the live figure listens to the same buttons
      fig.addEventListener('click', (e) => { const b = e.target.closest?.('button'); if (b?.dataset.step) { take(e); go(b.dataset.step); } else if (b?.dataset.act === 'play') { take(e); wanted = !wanted; run(); } }, { capture: true, signal });
      fig.addEventListener('input', (e) => { if (e.target.type !== 'range') return; e.stopImmediatePropagation(); v.currentTime = (Number(e.target.value) / 1000) * seconds; v.addEventListener('seeked', wake, { once: true }); }, { capture: true, signal });
      eye = new IntersectionObserver((l) => { seen = l[l.length - 1].isIntersecting; run(); }, { threshold: 0.15 }); eye.observe(box); show();
    },
    stop() { ac?.abort(); eye?.disconnect(); cancelAnimationFrame(raf); raf = 0; if (v) { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); } v = null; asked = false; fig.classList.remove('has-film'); },
  };
}
