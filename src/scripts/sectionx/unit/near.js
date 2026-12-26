// Near views of the closed unit with one side pulled apart, one for each of the six directions. way: distances (m) of its layers; gold: the layer that the view points out (amp: how bright);
// pose: point looked at x, y, z, azimuth, height angle (deg), meters over the height, width / height that has to fit, opening angle (deg); side: where the names stand, 'below' the parts, 'under' them (the name ends at its line),
// 'above' them or to their 'right'; names: layer and a point on it, there the line starts; first: how far below its point the first name stands (px of a picture 1080 wide). tall: what is different on an upright picture.
const VIEWS = {
  roof: { way: { R7: 0.5, R6: 1.0, R5: 1.35, R4: 1.75, R3: 2.35, R2: 2.8, R1: 3.2 }, gold: '', pose: [1.05, 1.9, 3.2, -45, 24, 8.8, 1.5, 24],
    side: 'right', names: [['R1', [2.1, 3.7, 3.52]], ['R3', [2.1, 3.7, 3.46]], ['R4', [2.1, 3.78, 3.42]], ['R7', [2.1, 3.78, 3.2]]], tall: { pose: [2.05, 2.9, 3.2, -45, 24, 10.8, 0.8, 24] } },
  wall: { way: { E2: 0.95, E3: 0.95, E4: 0.95, E5: 1.9, E6: 2.7, E7: 3.3, E8: 3.9 }, gold: 'E2', pose: [1.05, 3.9, 1.9, -24, 18, 6.9, 1.6, 24],
    side: 'below', names: [['E2', [1.97, 3.9, 0]], ['E5', [2.1, 3.9, 0]], ['E6', [2.1, 4.04, 0.09]], ['E8', [2.1, 4.11, 0.09]]], tall: { pose: [1.05, 3.95, 1.75, -24, 18, 12.2, 0.8, 24], side: 'under' } },
  doors: { way: { D6: 0.55, D5: 1.15, D4: 1.8, D3a: 2.6, D3b: 2.85, D2: 3.6, D1: 4.4 }, gold: 'D3a', amp: 3.4, pose: [-1.1, 1.9, 2.1, -128, 18, 8.0, 1.6, 24],
    side: 'above', names: [['D6', [0.075, 3.78, 3.09]], ['D5', [-0.035, 3.88, 3.33]], ['D3a', [-0.24, 3.8, 3.35]], ['D2', [-0.39, 3.85, 3.33]]],
    tall: { pose: [-1.0, 1.9, 1.7, -128, 18, 10.4, 0.8, 24], side: 'below', first: 170, names: [['D6', [0.1, 0.02, 0.66]], ['D5', [-0.03, -0.08, 0.27]], ['D3a', [-0.24, 0, 0.27]], ['D2', [-0.39, -0.05, 0.27]]] } },
  window: { way: { D9: 0.62, D10: 1.35, D13: 2.2, D15: 2.62, D17: 3.55, D18: 4.15 }, gold: 'D13', amp: 3.4, pose: [1.05, -1.35, 1.45, -38, 20, 7.4, 1.6, 26],
    side: 'below', names: [['D8', [2.1, -0.1, 0]], ['D10', [2.05, -0.35, 0]], ['D13', [1.86, -0.43, 0.56]], ['D17', [2.05, -0.49, 0]]], tall: { pose: [1.3, -0.78, 1.4, -38, 20, 11.2, 0.8, 26] } },
  floor: { way: { F1: 0.8, F2: 1.15, F3: 1.45, F4: 1.72, F5: 2.12, F6: 2.6, F7: 2.9 }, gold: 'F2', pose: [1.05, 1.9, -0.65, -45, 27, 10.6, 1.5, 24],
    side: 'right', names: [['F1', [2.1, 3.75, 0.62]], ['F2', [2.1, 3.75, 0.57]], ['F4', [2.1, 3.75, 0.5]], ['F7', [2.1, 4.1, -1.2]]], tall: { pose: [1.82, 2.67, -0.65, -45, 27, 11.0, 0.8, 24] } },
  cage: { way: { S1: 3.4, S2: 6.0, S5: 8.5 }, gold: 'S1', pose: [6.4, 1.9, 1.85, -45, 30, 10.9, 1.6, 20],
    side: 'right', names: [['S1', [2.07, 3.97, 3.67]], ['S2', [2.07, 3.97, 3.68]], ['S5', [3.76, 4.06, 2.12]]],
    tall: { way: { S1: 2.6, S2: 4.9, S5: 7.3 }, pose: [5.75, 1.95, 1.4, -45, 30, 15.0, 0.8, 20], side: 'below', names: [['S1', [2.1, -0.2, 0.05]], ['S2', [2.07, -0.17, 0.05]], ['S5', [3.7, -0.28, 0]]] } },
};
const TALL = Object.fromEntries(Object.entries(VIEWS).map(([k, v]) => [k, { ...v, ...v.tall }]));
export const near = (k, slim) => (slim ? TALL : VIEWS)[k];
/** the time of the film at which all layers are out: a near view that is left goes back there */
export const HOLD = 7.6;
