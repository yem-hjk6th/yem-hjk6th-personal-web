// Length of a clip, read at build time from the file's own header, so that the page can print it before anything loads.
import fs from 'node:fs';
import path from 'node:path';

const known = new Map<string, number>();
/** Seconds of an MP4 under public/, from its movie header (mvhd). */
export function videoSeconds(url: string): number {
  if (!known.has(url)) {
    const b = fs.readFileSync(path.join(process.cwd(), 'public', url)), i = b.indexOf('mvhd');
    if (i < 0) throw new Error(`${url}: no movie header`);
    const wide = b[i + 4] === 1; // version 1 has 64-bit times
    known.set(url, wide ? Number(b.readBigUInt64BE(i + 28)) / b.readUInt32BE(i + 24) : b.readUInt32BE(i + 20) / b.readUInt32BE(i + 16));
  }
  return known.get(url)!;
}
/** 65.2 -> 1:05 */
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
