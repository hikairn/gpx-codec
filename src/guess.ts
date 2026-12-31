import type { Bits } from "./bits.ts";

/** What a guess learns from each number. */
const SHARE = 1 / 4;
/**
 * No number of a column is further than this from the first one, and no guess goes further either.
 * So every error is a whole number that JavaScript holds exactly.
 */
export const FARTHEST = 2 ** 50;

/**
 * Expects each number at the fading mean of the last ones, and as far off as the last ones were.
 * Only + - * / and rounding, which every device does the same way.
 */
export class Guess {
  private mean = 0;
  /** Fading mean of the errors. */
  error: number;

  constructor(error = 1) {
    this.error = error;
  }

  /** Writes a whole number that grows with `scale`, or reads one. */
  code(bits: Bits, value: number, scale = 1): number {
    const guess = Math.max(-FARTHEST, Math.min(FARTHEST, Math.floor(this.mean * scale + 0.5)));
    const off = value - guess;
    // 0, -1, 1, -2, 2 become 0, 1, 2, 3, 4.
    const rank = off < 0 ? -2 * off - 1 : 2 * off;

    // The first drawer is about as wide as the usual error, and each next one as wide as all those
    // before it.
    let from = 0;
    let size = 1;
    while (size < this.error * scale) size *= 2;
    while (bits.bit(rank >= from + size)) {
      from += size;
      size = from;
      if (size === Infinity) throw new RangeError("These numbers are damaged.");
    }
    // Then the place in the drawer, by halves.
    let place = 0;
    for (let half = size / 2; half >= 1; half /= 2)
      if (bits.bit(rank - from >= place + half)) place += half;

    const found = from + place;
    const result = guess + (found % 2 ? -(found + 1) / 2 : found / 2);
    this.learn(result, scale);
    return result;
  }

  learn(value: number, scale = 1) {
    const off = value / scale - this.mean;
    this.error += (Math.abs(off) - this.error) * SHARE;
    this.mean += off * SHARE;
  }
}
