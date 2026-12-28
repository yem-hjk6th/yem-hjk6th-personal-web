/** The page gets a turn between two pieces of long work: a press, a scroll or a picture that waits comes first. No timer: those wait longer and longer. */
export const pause = () => new Promise((ok) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); ok(); }; c.port2.postMessage(0); });
