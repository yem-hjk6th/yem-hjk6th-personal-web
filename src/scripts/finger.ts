// A finger on a figure mostly wants to scroll the page: a flick sends its first touch and a move or two before the browser takes it over, and
// that alone used to stop the figure or to move its slider. So a figure hears of a finger only once it is clear what the finger wants:
//   to the side          everything from the first touch on, as before: the figure turns, the slider follows
//   lifted where it was  a tap, as before
//   up or down           nothing
// One place for all figures of the project pages. It does not touch the mouse, the keyboard, buttons, surfaces that take every direction
// (touch-action: none) and the line of a clip, which has the same rule of its own (clips.ts).
const FAR = 10, LONG = 600; // px until the direction counts; ms after which a finger at rest is no tap
type Finger = { id: number; on: HTMLElement; down: PointerEvent; wants: '' | 'side' | 'page'; was: string; now?: string };
let finger: Finger | null = null, passing = false;

const takes = (t: Element) => {
  if (!t.closest?.('figure') || t.closest('button, a, summary, video, audio, .clip-seek')) return false;
  if (t.matches('input[type="range"]')) return true;
  for (let e: Element | null = t; e && e.tagName !== 'FIGURE'; e = e.parentElement) { const a = getComputedStyle(e).touchAction; if (a !== 'auto') return a.startsWith('pan-y'); }
  return false;
};
const pass = (f: Finger, e: Event) => { passing = true; try { f.on.dispatchEvent(e); } finally { passing = false; } };
const begin = (f: Finger) => {
  const { pointerId, pointerType, isPrimary, clientX, clientY, screenX, screenY, width, height, pressure } = f.down; f.wants = 'side';
  pass(f, new PointerEvent('pointerdown', { bubbles: true, cancelable: true, composed: true, view: window, button: 0, buttons: 1, pointerId, pointerType, isPrimary, clientX, clientY, screenX, screenY, width, height, pressure }));
};
const listen = <K extends keyof DocumentEventMap>(type: K, fn: (e: DocumentEventMap[K]) => void) => document.addEventListener(type, (e) => { if (!passing) fn(e); }, true);

listen('pointerdown', (e) => {
  if (e.pointerType === 'mouse') return;
  if (e.isPrimary) finger = null;
  const t = e.target as HTMLElement, mine = takes(t);
  if (finger) { finger.wants ||= 'page'; if (mine && finger.wants === 'page') e.stopImmediatePropagation(); return; } // two fingers: the browser's zoom
  if (!mine) return;
  e.stopImmediatePropagation(); finger = { id: e.pointerId, on: t, down: e, wants: '', was: (t as HTMLInputElement).value };
});
listen('pointermove', (e) => {
  const f = finger; if (f?.id !== e.pointerId) return;
  const x = Math.abs(e.clientX - f.down.clientX), y = Math.abs(e.clientY - f.down.clientY);
  if (!f.wants && Math.max(x, y) >= FAR) { if (x > y) begin(f); else f.wants = 'page'; }
  if (f.wants !== 'side') e.stopImmediatePropagation();
});
const end = (e: PointerEvent) => {
  const f = finger; if (f?.id !== e.pointerId) return;
  if (!f.wants && e.type === 'pointerup' && e.timeStamp - f.down.timeStamp < LONG) {
    begin(f); if (f.now !== undefined) { (f.on as HTMLInputElement).value = f.now; pass(f, new Event('input', { bubbles: true })); }
  }
  if (f.wants !== 'side') { f.wants = 'page'; e.stopImmediatePropagation(); }
  setTimeout(() => { if (finger === f) finger = null; }, 80); // the slider still reports its value after this
};
listen('pointerup', end); listen('pointercancel', end);
// The browser's own slider jumps to the finger with the first touch: until the finger has shown what it wants, the slider keeps its old value.
for (const type of ['input', 'change'] as const) listen(type, (e) => {
  const f = finger; if (!f || f.on !== e.target || f.wants === 'side') return;
  const s = f.on as HTMLInputElement; e.stopImmediatePropagation(); f.now = s.value; s.value = f.was;
});
