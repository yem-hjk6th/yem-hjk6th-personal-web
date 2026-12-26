// Speed rule of the robot link, from decider.py of the public ROS 2 port (inside the print window, closed loop): the controller's
// value while its sign of life is fresh, else a straight ramp from the last value to the default; always between the two limits.
const even = (x) => { const f = Math.floor(x), d = x - f; return d > 0.5 || (d === 0.5 && f % 2) ? f + 1 : f; }; // rounds like Python

export function createBridge({ lo, hi, def_, ramp, wd }) {
  let start = null, last = null;
  return (t, life, ask) => {
    const silent = t - life > wd; let v = silent ? def_ : ask;
    if (!silent) start = null;
    else if (ramp > 0 && last !== null) { start ??= [t, last]; v = even(start[1] + Math.min(1, (t - start[0]) / ramp) * (def_ - start[1])); }
    v = Math.min(Math.max(Math.trunc(v), lo), hi); if (!silent) last = v;
    return [v, silent];
  };
}
