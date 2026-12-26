// The first live picture stands until the still picture below it has gone: the canvas fades in over the still in about half a second,
// and a figure that moves meanwhile is seen double. const first = stand(); then first(dt) in place of dt, once per picture.
export const stand = (ms = 650) => { let from = 0; return (dt) => { const now = performance.now(); from ||= now; return now - from < ms ? 1e-3 : dt; }; }; // not 0: a camera that is to stand at once needs a moment, and a figure may skip a picture without time
