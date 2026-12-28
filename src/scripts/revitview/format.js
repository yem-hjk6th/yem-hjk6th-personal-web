// Lengths as they stand on a US drawing: feet and inches, with spaces around the dash, as Revit writes them. Everything inside the kit is in feet.
export const FEET = { ft: 1, in: 1 / 12, m: 1 / 0.3048, mm: 1 / 304.8 }; // one unit of the data -> feet
const NB = '\u00a0', gcd = (a, b) => (b ? gcd(b, a % b) : a);

/** inches as whole number and fraction: 10 1/4 */
export function fraction(inch, step = 8) { const n = Math.round(inch * step), w = Math.floor(n / step), r = n % step, g = gcd(r, step); return r ? `${w ? `${w}${NB}` : ''}${r / g}/${step / g}` : String(w); }
/** feet -> 6' - 10 1/4"; step: the finest part of an inch (8 = 1/8") */
export function ftin(ft, step = 8) { const neg = ft < 0 ? '-' : '', n = Math.round(Math.abs(ft) * 12 * step), f = Math.floor(n / (12 * step)); const i = fraction(n / step - f * 12, step); return `${neg}${f}'${NB}-${NB}${/^\d+\/\d+$/.test(i) ? `0${NB}` : ''}${i}"`; }
/** short lengths without the feet: 2 5/8" */
export const inches = (ft, step = 8) => `${ft < 0 ? '-' : ''}${fraction(Math.abs(ft) * 12, step)}"`;
/** the metric value in brackets, for a design that was drawn in meters: [2,088] (mm) */
export const mm = (ft) => `[${Math.round(ft * 304.8).toLocaleString('en-US')}]`;
/** feet and inches first, metric behind it */
export const both = (ft, metric, step = 8) => (metric ? `${ftin(ft, step)} ${mm(ft)}` : ftin(ft, step));
/** long runs: 437 ft */
export const run = (ft) => `${Math.round(ft).toLocaleString('en-US')}${NB}ft`;
/** 0.25 -> 1/4" = 1'-0": inches on paper for one foot */
export function scaleName(inchPerFoot) { return inchPerFoot >= 12 ? 'Full size' : `${fraction(inchPerFoot, 32)}" = 1'-0"`; }
export const SCALES = [1 / 16, 3 / 32, 1 / 8, 3 / 16, 1 / 4, 3 / 8, 1 / 2, 3 / 4, 1, 1.5, 3, 6, 12];
/** the usual scale next to a real one (px on the screen, 96 px to the inch) */
export const nearScale = (pxPerFoot) => SCALES.reduce((a, b) => (Math.abs(Math.log(b * 96 / pxPerFoot)) < Math.abs(Math.log(a * 96 / pxPerFoot)) ? b : a));
