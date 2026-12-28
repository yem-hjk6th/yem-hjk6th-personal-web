// How the parts of the model look: the only place that writes into the table of a state (view.js: SLOT).
import { colorOf, rgb } from './data.js';
import { SLOT, WIDE } from './view.js';

const NUM = ['show', 'glass', 'route', 'grow', 'pick', 'cut', 'thin', 'faint', 'full', 'least', 'own', 'calm'];
/** what: { color: '#rrggbb' or [r, g, b], show, glass, route, grow, pick, cut, thin, faint, full, move: [x, y, z] } for a list of elements */
export function put(S, list, what) { const c = typeof what.color === 'string' ? rgb(what.color) : what.color, E = S.el; for (const e of list) { const o = e.i * WIDE; if (c) { E[o] = c[0]; E[o + 1] = c[1]; E[o + 2] = c[2]; } for (const k of NUM) if (what[k] !== undefined) E[o + SLOT[k]] = what[k]; if (what.move) { E[o + 8] = what.move[0]; E[o + 9] = what.move[1]; E[o + 10] = what.move[2]; } } return S; }
/** the model as it comes: colors by system (or 'disc', 'type'), pane: how dense a part is as glass, parts that only exist after coordination not shown */
export function dress(M, S, by = 'sys', list = M.elements) { for (const e of list) { const c = colorOf(M, e, by), o = e.i * WIDE; S.el[o] = c[0]; S.el[o + 1] = c[1]; S.el[o + 2] = c[2]; if (e.pane) S.el[o + SLOT.thin] = e.pane; } return S; }
/** before (0) or after (1) coordination: routes, and the parts that exist only then */
export function coordinated(M, S, on, list = M.elements) { for (const e of list) { const o = e.i * WIDE; S.el[o + SLOT.route] = on; if (e.only && !e.ghost) S.el[o + SLOT.show] = e.only === 2 ? on : 1 - on; } return S; }
export const gray = '#aab2bd'; // the rest of the model in a clash view
