import { FARTHEST, Guess } from "./guess";
import { countOf, Way, wayOf } from "./ways";

/** For a text that is not a number of its column. */
export const NONE = i64.MIN_VALUE;

/** A number of the text: where it is, its column, and the whole number that stands for it. */
export class Found {
  count: i64 = NONE;

  constructor(
    readonly start: usize,
    readonly end: usize,
    readonly column: Column,
  ) {}
}

/** Writes what is told once, or reads it. */
function tell(value: i64, usual: f64): i64 {
  return new Guess(usual).code(value);
}

function greatestDivisor(a: i64, b: i64): i64 {
  while (b) {
    const rest = a % b;
    a = b;
    b = rest;
  }
  return a;
}

/**
 * The numbers of one name. Their moves are either steady, or grow with the distance: whichever was
 * right lately guesses the next one.
 */
export class Column {
  way: Way = new Way();
  readonly numbers: Found[] = [];
  private first: i64 = NONE;
  /** All the numbers are whole steps away from the first one. */
  private step: i64 = 0;
  /** Steps from the first number. */
  private last: i64 = 0;
  /** Steps from the number before. */
  move: i64 = 0;
  private started: bool = false;
  private steady: Guess = new Guess();
  private growing: Guess = new Guess();

  constructor(
    /** Where its name is. */
    readonly name: usize,
    readonly length: i32,
  ) {}

  /** Finds how its numbers were printed, and what each one stands for. */
  prepare(): void {
    this.way = wayOf(this.numbers);
    for (let i = 0; i < this.numbers.length; i++) {
      const count = countOf(this.numbers[i], this.way);
      if (count == NONE) continue;
      if (this.first == NONE) this.first = count;
      const away = abs(count - this.first);
      if (away > FARTHEST) continue;
      this.step = greatestDivisor(this.step, away);
      this.numbers[i].count = count;
    }
  }

  private start(): void {
    const way = this.way;
    way.value = <i32>tell(way.value, 2);
    way.digits = <i32>tell(way.digits, 8);
    way.print = <i32>tell(way.print, 2);
    way.length = <i32>tell(way.length, 8);
    this.step = tell(max(1, this.step), 2);
    this.first = tell(this.first, <f64>(1 << 30));
    this.started = true;
  }

  /** Writes a number, or reads one. */
  code(value: i64, distance: f64): i64 {
    if (!this.started) {
      this.start();
      return this.first;
    }
    const steady = this.steady;
    const growing = this.growing;
    let move = (value - this.first) / this.step - this.last;
    if (growing.error * distance < steady.error) {
      move = growing.code(move, distance);
      steady.learn(move);
    } else {
      move = steady.code(move);
      growing.learn(move, distance);
    }
    this.move = move;
    this.last += move;
    return this.first + this.last * this.step;
  }
}
