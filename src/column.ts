import type { Bits } from "./bits.ts";
import { Guess, LARGEST } from "./guess.ts";

/** About how large the first number of a column is. */
const USUAL = 2 ** 26;

/** Writes a number that is told once, or reads it. `usual` is about how large it is. */
export const tell = (bits: Bits, value: number, usual: number) =>
  new Guess(usual).code(bits, value);

const greatestDivisor = (a: number, b: number): number => (b ? greatestDivisor(b, a % b) : a);
/** The largest step that goes from the first number to all the others. */
export const stepOf = (numbers: number[]) =>
  numbers.reduce((step, number) => greatestDivisor(step, Math.abs(number - numbers[0])), 0) || 1;

/**
 * Whole numbers that follow each other. Their moves are either steady, or grow with the distance:
 * whichever was right lately guesses the next one.
 */
export class Column {
  private readonly step: number;
  private last?: number;
  /** Steps from the number before. */
  move = 0;
  private readonly steady = new Guess();
  private readonly growing = new Guess();

  constructor(bits: Bits, step = 1) {
    this.step = tell(bits, step, 1);
  }

  /** Writes a number, or reads one. */
  code(bits: Bits, value: number, distance = 1): number {
    if (this.last === undefined) return (this.last = tell(bits, value, USUAL));
    const move = (value - this.last) / this.step;
    if (this.growing.error * distance < this.steady.error)
      this.steady.learn((this.move = this.growing.code(bits, move, distance)));
    else this.growing.learn((this.move = this.steady.code(bits, move)), distance);
    this.last += this.move * this.step;
    if (Math.abs(this.last) > LARGEST) throw new RangeError("These points are damaged.");
    return this.last;
  }
}
