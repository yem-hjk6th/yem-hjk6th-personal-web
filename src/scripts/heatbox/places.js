// Heights of the layers, places of the sensors, views and labels of the test box. No three.js here: the page itself sets the labels of the still picture from this file.
export const Z = { mat: 2.5, plate: 5.7, panel: 18.4 }, CUT = -22; // mm: mat 2.5 (drawn), plate 3.2, panel 12.7; everything in front of y = CUT is taken away
export const SENSORS = [[0, 0], [89, 89], [160, 160]]; // panel centre, middle of a quarter, near the corner where the leads go out
const D = Math.PI / 180;
export const VIEWS = {
  box: { target: [84, 92, 34], az: -106 * D, el: 35 * D, dist: 1610, fov: 27, fit: 1.6, reach: 560, swing: 0.035, tall: 1.16 },
  stack: { target: [2, CUT, 17.5], az: -99 * D, el: 14 * D, dist: 232, fov: 22, fit: 1.6, reach: 90, swing: 0.05, tall: 0.95 },
};
// [name, place in the box, label on wide pictures [x %, y %, side], label on phones]. Side: where the words stand as seen from the end of the line.
export const LABELS = {
  box: [
    ['foam', [-266, CUT, 150], [12, 14, 't'], [16, 9, 't']],
    ['panel', [-110, 20, Z.panel], [24, 90, 'b'], [22, 80, 'b']],
    ['sensors', [89, 89, Z.panel + 2], [46, 12, 't'], [55, 9, 't']],
    ['mat', [227, 40, 24], [58, 90, 'b'], [60, 80, 'b']],
    ['arduino', [444, 12, -66], [86, 88, 'b'], [76, 90, 'b']],
    ['logger', [450, 175, -48], [88, 24, 't'], [79, 22, 't']],
  ],
  stack: [
    ['sensor', [-4, -12.7, Z.panel + 2.2], [36, 7.5, 't'], [40, 9, 't']],
    ['couple', [15.6, -6, Z.panel + 3], [72, 7.5, 't'], [80, 9, 't']],
    ['panel', [-12.5, CUT, 11.5], [13, 88, 'b'], [15, 79, 'b']],
    ['plate', [-14, CUT, 4.1], [38, 88, 'b'], [37, 89, 'b']],
    ['mat', [18, CUT, 1.2], [63, 88, 'b'], [62, 79, 'b']],
    ['foam', [38, CUT, -5], [87, 88, 'b'], [84, 89, 'b']],
  ],
};
// where the lines of the first picture end, in % of the stage (measured on the live figure)
export const FIRST = {
  wide: { foam: [21.12, 53.51], panel: [35.72, 61.4], sensors: [50.45, 51.55], mat: [62.29, 51.85], arduino: [78.43, 58.54], logger: [73.72, 45.79] },
  tall: { foam: [12.17, 52.3], panel: [30.66, 57.72], sensors: [50.63, 51.07], mat: [66.95, 51.27], arduino: [89.76, 55.97], logger: [83.85, 47] },
};
