// The clock of the figure (s). In a file of its own, so that the page needs the models of the building and of its corner only when the figure comes near.
export const STEPS = { massing: 0, corner: 5.9, egress: 13.75 }, TOTAL = 22.1, START = 0; // START: the first picture, the still of the page
export const TURN = [4.4, 1], DUSK = 19.1; // the plain volumes turn into the timber building [begins, takes]; the light after the egress stair
const C = STEPS.corner, E = STEPS.egress;
/** The opening [begins, takes]: the arrows go under their pads and the pads rise (third number: from one to the next), the bar slides in, sight lines, the ends of the bar turn (at the river LATER than at the bridge);
 *  what fades again: the sight lines, the site when the camera sets off to the corner; and how long the bar keeps a warm light in the timber building. */
export const COMES = [0.02, 0.6, 0.13], RISES = [0.27, 0.7, 0.13], SLIDES = [1.4, 0.8], SEES = [2.7, 0.3], BENDS = [3, 0.46], LATER = 0.1, GOES = { eyes: [3.75, 0.3], site: [C, 0.6], bar: [6.6, 0.5] };
/** The corner [begins, takes]: marked in the building, taken over by the detailed model, pulled out, while the building steps back; its glass walls slide apart; one unit of beams, floor and stair comes down; the next
 *  three follow (each takes so long); the view slides up to the roof, which opens. Then the roof closes and comes down, the walls slide shut, and the corner goes home as evening falls. */
export const CORNER = {
  marks: [C + 0.02, 0.25], shows: [C + 0.2, 0.25], out: [C + 0.3, 0.6], leaves: [C + 0.4, 0.45], walls: [C + 0.9, 0.6], unit: [C + 1.5, 2], copies: [C + 3.5, 0.5], slides: [C + 5.5, 0.35], roof: [C + 5.85, 1.5],
  shuts: [E, 0.45], lands: [E + 0.1, 0.55], clad: [E + 0.2, 0.55], evening: [E + 0.3, 0.9], home: [E + 0.5, 0.7], back: [E + 1.1, 0.25],
};
export const UNITS = 4, SEATED = CORNER.copies[0] + (UNITS - 1) * CORNER.copies[1]; // how often stair and floor repeat; when the last unit sits
export const CORE = E + 1.7; // the egress stair begins to come together
