import type { Bits } from "./bits.ts";
import { Guess } from "./guess.ts";
import type { Way } from "./ways.ts";

/** What is told before the first number of a column. */
export interface About extends Way {
  first: number;
  /** All the numbers are whole steps away from the first one. */
  step: number;
}

const HALF = 2 ** 26;

/**
 * The numbers of one name. Their moves are either steady, or grow with the distance: whichever was
 * right lately guesses the next one.
 */
export class Column {
  readonly about: About;
  /** Steps from the first number. */
  private last = 0;
  /** Steps from the number before. */
  move = 0;
  private started = false;
  private readonly steady = new Guess();
  private readonly growing = new Guess();

  constructor(bits: Bits, about?: About) {
    const code = (value: number | undefined, usual: number) =>
      new Guess(usual).code(bits, value ?? 0);
    const high = Math.floor((about?.first ?? 0) / HALF);
    this.about = {
      value: code(about?.value, 2),
      digits: code(about?.digits, 8),
      print: code(about?.print, 2),
      length: code(about?.length, 8),
      step: code(about?.step, 2),
      // In two halves, as it may need all the 53 bits of a number.
      first: code(high, 2 ** 10) * HALF + code(about && about.first - high * HALF, HALF),
    };
  }

  /** Writes a number, or reads one. */
  code(bits: Bits, value: number, distance: number): number {
    const { first, step } = this.about;
    if (!this.started) {
      this.started = true;
      return first;
    }
    const move = (value - first) / step - this.last;
    if (this.growing.error * distance < this.steady.error)
      this.steady.learn((this.move = this.growing.code(bits, move, distance)));
    else this.growing.learn((this.move = this.steady.code(bits, move)), distance);
    return first + (this.last += this.move) * step;
  }
}
