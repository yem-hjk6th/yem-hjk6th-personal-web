// Materials of the lit look (lit.js). A part or a single shape of the model names one of them (`skin`, `k`); without a name the part keeps the color of its discipline.
import { rgb } from './data.js';

// color (null: the color of the part itself), roughness 0..1, metal 0..1, pattern, light it gives off. Patterns: 1 concrete, 2 planks, 3 floor tiles, 4 asphalt, 5 grass, 6 cloth, 7 leaves, 8 wall tiles 4 x 8 in, 9 earth, 10 street, 11 sidewalk, 12 floor outside, 13 paving in large plates; 9 to 13 fall into the dark
const LIST = {
  none: [null, 0.75, 0, 0], concrete: ['#b8b1a5', 0.92, 0, 1], slab: ['#aea79b', 0.85, 0, 1], plaster: ['#e4dfd4', 0.95, 0, 0], wood: ['#b98d5e', 0.55, 0, 2], oak: ['#c9a273', 0.6, 0, 0], lacquer: ['#56636f', 0.5, 0, 0], tile: ['#d5d3cb', 0.3, 0, 3],
  porcelain: ['#f3f1ec', 0.12, 0, 0], steel: ['#a9adb0', 0.32, 0.8, 0], chrome: ['#cfd3d6', 0.15, 1, 0], iron: ['#4b4c4f', 0.6, 0.35, 0], copper: ['#c58358', 0.35, 0.7, 0], white: ['#ebe7de', 0.6, 0, 0], stone: ['#5d5a56', 0.35, 0, 0],
  linen: ['#e9e4d9', 0.95, 0, 6], cloth: [null, 0.95, 0, 6], paint: [null, 0.22, 0.1, 0], shade: ['#14171a', 0.12, 0.2, 0], rubber: ['#1c1d1f', 0.85, 0, 0], leaf: ['#5d6a48', 0.9, 0, 7], bark: ['#8f7a64', 0.95, 0, 0], grass: ['#6b7a4c', 0.98, 0, 5],
  asphalt: ['#4a4b4c', 0.95, 0, 4], lamp: ['#ffd9a0', 0.9, 0, 0, 5], tube: ['#dbe9ff', 0.9, 0, 0, 4], window: ['#a9c3d1', 0.05, 0, 0], line: ['#d8d6cf', 0.9, 0, 0], pipe: [null, 0.42, 0, 0], mirror: ['#c9d2d6', 0.05, 1, 0],
  pearl: ['#dcdad3', 0.25, 0.1, 0], silver: ['#a9adaf', 0.25, 0.4, 0], steelgray: ['#6f757a', 0.25, 0.3, 0], graphite: ['#3a3d41', 0.25, 0.2, 0], navy: ['#33435a', 0.25, 0.2, 0], sand: ['#a89a83', 0.28, 0.2, 0], felt: ['#77756f', 0.95, 0, 6], slate: ['#5d6b7a', 0.95, 0, 6], ocher: ['#a98a56', 0.95, 0, 6], glaze: ['#93a1a8', 0.28, 0, 8], moss: ['#66705a', 0.95, 0, 6], denim: ['#3c4350', 0.95, 0, 0], face: ['#b78c70', 0.8, 0, 0], hair: ['#2e2622', 0.8, 0, 0], screen: ['#a9c6e4', 0.4, 0, 0, 1.3],
  soil: ['#5b4a3b', 1, 0, 9], street: ['#3a3b3d', 0.95, 0, 10], walk: ['#77746d', 0.92, 0, 11], court: ['#aea79b', 0.85, 0, 12], pave: ['#9a968f', 0.8, 0, 13], // the ground: these five fall into the dark outside the place that the light names (site)
  drape: ['#f0c48a', 0.95, 0, 6, 0.42], // a curtain with light behind it
};
export const SKIN = Object.fromEntries(Object.keys(LIST).map((k, i) => [k, i])), MANY = 56; // room for materials; the last two numbers are the cut and the ground
export const NO_COLOR = new Set(Object.values(LIST).flatMap(([c], i) => (c ? [] : [i]))); // materials that take the color of the part
/** 1: the part shows the color of its material, 0: its own color (a pipe in the color of its line) */
export const ownColor = (e) => (NO_COLOR.has(SKIN[e.skin]) ? 0 : 1);
const lin = (v) => v ** 2.2;
/** numbers for the shaders: color (linear) and whether it is its own; roughness, metal, pattern, light */
export function skinTables() { const a = new Float32Array(MANY * 4), b = new Float32Array(MANY * 4); Object.values(LIST).forEach(([c, r, m, p, l = 0], i) => { a.set(c ? [...rgb(c).map(lin), 1] : [0, 0, 0, 0], i * 4); b.set([r, m, p, l], i * 4); }); return [a, b]; }
/** what a part is made of when the data names nothing */
export const skinOf = (e, s) => SKIN[s?.k ?? e.skin] ?? 0;
