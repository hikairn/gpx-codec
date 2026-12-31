import type { Bits } from "./bits.ts";
import { Guess } from "./guess.ts";

/** About how large the first number of a column is. */
const USUAL = 2 ** 26;

/** Writes a number that is told once, or reads it. `usual` is about how large it is. */
export const tell = (bits: Bits, value: number, usual: number) =>
  new Guess(usual).code(bits, value);

const greatestDivisor = (a: number, b: number): number => (b ? greatestDivisor(b, a % b) : a);
/** The largest step that goes from the first number to all the others. */
export const stepOf = (numbers: number[]) =>
  numbers.reduce((step, number) => greatestDivisor(step, Math.abs(number - numbers[0])), 0) || 1;

/** Whole numbers that follow each other: each move from one to the next is guessed. */
export class Column {
  private readonly step: number;
  private last?: number;
  private readonly moves = new Guess();

  constructor(bits: Bits, step = 1) {
    this.step = tell(bits, step, 1);
  }

  /** Writes a number, or reads one. */
  code(bits: Bits, value: number): number {
    if (this.last === undefined) return (this.last = tell(bits, value, USUAL));
    return (this.last += this.moves.code(bits, (value - this.last) / this.step) * this.step);
  }
}
