import type { Bits } from "./bits.ts";

/** No track has numbers that need such a drawer. Smaller ones are exact in JavaScript. */
const WIDEST = 2 ** 54;

/**
 * Expects each number at the fading mean of the last ones, and as far off as the last ones were.
 * Only + - * / and rounding, which every device does the same way.
 */
export class Guess {
  private mean = 0;
  /** Fading mean of the errors. */
  private error: number;

  constructor(error = 1) {
    this.error = error;
  }

  /** Writes a whole number, or reads one, and learns from it. */
  code(bits: Bits, value: number): number {
    const guess = Math.floor(this.mean + 0.5);
    const off = value - guess;
    // 0, -1, 1, -2, 2 become 0, 1, 2, 3, 4.
    const rank = off < 0 ? -2 * off - 1 : 2 * off;

    // The first drawer is about as wide as the usual error, and each next one as wide as all those
    // before it.
    let from = 0;
    let size = 1;
    while (size < this.error) size *= 2;
    while (bits.bit(rank >= from + size)) {
      from += size;
      size = from;
      if (size > WIDEST) throw new RangeError("These points are damaged.");
    }
    // Then the place in the drawer, by halves.
    let place = 0;
    for (let half = size / 2; half >= 1; half /= 2)
      if (bits.bit(rank - from >= place + half)) place += half;

    const found = from + place;
    const result = guess + (found % 2 ? -(found + 1) / 2 : found / 2);
    const miss = result - this.mean;
    this.error += (Math.abs(miss) - this.error) / 4;
    this.mean += miss / 2;
    return result;
  }
}
