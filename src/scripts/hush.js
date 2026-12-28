// After Pause a figure comes to rest: the slow swing of its view runs out in about a second, and one and a half seconds after the last change no more pictures are drawn.
//   swing(dt, on)   how fast the view still swings, 1 to 0
//   more(dt, busy)  is another picture needed?      wake()  something was touched
export function hush(on) {
  let v = on ? 1 : 0, idle = 0;
  return {
    swing(dt, go) { v += ((go ? 1 : 0) - v) * (1 - Math.exp(-dt * 3)); if (!go && v < 0.01) v = 0; return v; },
    more(dt, busy) { idle = busy ? 0 : idle + dt; return idle < 1.5; },
    wake() { idle = 0; },
  };
}
