import { bit } from "./bits";

/** What a guess learns from each number. */
const SHARE: f64 = 1 / 4.0;
/**
 * No number of a column is further than this from the first one, and no guess goes further either.
 * So every error is a whole number that a double holds exactly.
 */
export const FARTHEST: i64 = 1 << 50;

/** Expects each number at the fading mean of the last ones, and as far off as these were. */
export class Guess {
  private mean: f64 = 0;
  /** Fading mean of the errors. */
  error: f64;

  constructor(error: f64 = 1) {
    this.error = error;
  }

  /** Writes a whole number that grows with `scale`, or reads one. */
  code(value: i64, scale: f64 = 1): i64 {
    const mean = Math.floor(this.mean * scale + 0.5);
    const guess = <i64>max(-<f64>FARTHEST, min(<f64>FARTHEST, mean));
    const off = value - guess;
    // 0, -1, 1, -2, 2 become 0, 1, 2, 3, 4.
    const rank = off < 0 ? -2 * off - 1 : 2 * off;

    // The first drawer is about as wide as the usual error, and each next one as wide as all those
    // before it.
    let from: i64 = 0;
    let size: i64 = 1;
    while (<f64>size < this.error * scale) size <<= 1;
    while (bit(rank >= from + size)) {
      from += size;
      size = from;
      // No number is that far: these are damaged.
      if (size > 16 * FARTHEST) unreachable();
    }
    // Then the place in the drawer, by halves.
    let place: i64 = 0;
    for (let half = size >> 1; half; half >>= 1)
      if (bit(rank - from >= place + half)) place += half;

    const found = from + place;
    const result = guess + (found & 1 ? -((found + 1) >> 1) : found >> 1);
    this.learn(result, scale);
    return result;
  }

  learn(value: i64, scale: f64 = 1): void {
    const off = <f64>value / scale - this.mean;
    this.error += (Math.abs(off) - this.error) * SHARE;
    this.mean += off * SHARE;
  }
}
