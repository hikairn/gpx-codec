import { Found, NONE } from "./column";

/**
 * How the numbers of a column were printed. With it, a whole number is enough to find the very same
 * text again.
 */
export class Way {
  constructor(
    /** What the whole number stands for: `DECIMAL` to `DATE`. */
    public value: i32 = DECIMAL,
    /** Decimals of the value, or bits after the point for a double. */
    public digits: i32 = 0,
    /** How the value is printed: `FIXED` to `PRECISE`. */
    public print: i32 = FIXED,
    /** Digits that are printed. */
    public length: i32 = 0,
  ) {}
}

const DECIMAL = 0;
/** Android multiplies by 1e-7, which is not the same as dividing to the last digit. */
const PRODUCT = 1;
/** Many devices keep heights in 32 bits. */
const SINGLE = 2;
/** A whole number of 2^digits ths, as the 2^31ths of a half turn of Garmin are. */
const DOUBLE = 3;
const DATE = 4;

const FIXED = 0;
const SHORTEST = 1;
const TRIMMED = 2;
const PRECISE = 3;

const LARGEST: i64 = 1 << 53;
/** Decimals that are printed at most, and the room that a number may take. */
const LONGEST = 100;
export const ROOM = LONGEST + 28;
/** Numbers of a column that are looked at to find how they were printed. */
const SOME = 200;

const TEN: StaticArray<f64> = [
  1e0, 1e1, 1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12, 1e13,
];

const ZERO = 0x30;
const NINE = 0x39;
const POINT = 0x2e;
const MINUS = 0x2d;

/** Where the next letter is printed. */
let to: usize = 0;

// @ts-ignore: decorator
@inline
function put(letter: i32): void {
  store<u8>(to++, letter);
}

/** Prints a whole number with zeros before it up to a width. */
function putWhole(value: u64, width: i32 = 1): void {
  let size = 1;
  for (let rest = value / 10; rest; rest /= 10) size++;
  size = max(size, width);
  for (let i = size - 1; i >= 0; i--) {
    store<u8>(to + i, ZERO + <i32>(value % 10));
    value /= 10;
  }
  to += size;
}

/** Adds one to the last digit of what was printed. */
function roundUp(start: usize): void {
  for (let at = to - 1; at >= start; at--) {
    const letter = load<u8>(at);
    if (letter == POINT) continue;
    if (letter != NINE) return store<u8>(at, letter + 1);
    store<u8>(at, ZERO);
  }
  memory.copy(start + 1, start, to - start);
  store<u8>(start, ZERO + 1);
  to++;
}

/** What is after the point of a double, in parts of 32 bits, the largest first. */
const parts: StaticArray<u32> = new StaticArray(34);
const PART: f64 = 4294967296;
let used = 0;
/** About the same, as one number under 1, and how far it is from 1. */
let rest: f64 = 0;
let left: f64 = 0;

/** Takes the next digit out of what is after the point. */
function nextDigit(): i32 {
  let carry: u64 = 0;
  rest = 0;
  left = 1;
  for (let i = used - 1; i >= 0; i--) {
    carry += <u64>parts[i] * 10;
    parts[i] = <u32>carry;
    rest = (rest + <f64>(<u32>carry)) / PART;
    left = (left + <f64>(~<u32>carry)) / PART;
    carry >>= 32;
  }
  return <i32>carry;
}

function putDouble(value: f64, print: i32, length: i32): void {
  if (value < 0) put(MINUS);
  value = Math.abs(value);
  const start = to;
  const whole = Math.floor(value);
  putWhole(<u64>whole);
  // Each step is exact, as a double loses nothing when it is doubled.
  rest = value - whole;
  let more = rest;
  for (used = 0; more; used++) {
    more *= PART;
    parts[used] = <u32>more;
    more -= Math.floor(more);
  }

  let decimals = print == SHORTEST ? LONGEST : length;
  // Zeros before the first digit do not count.
  if (print == PRECISE && whole) decimals -= <i32>(to - start);
  else if (print == PRECISE && value) for (let ten = value * 10; ten < 1; ten *= 10) decimals++;
  decimals = min(decimals, LONGEST);
  const trims = print != FIXED && decimals > 0;
  /** Half of the way to the next double: what is printed is enough when no other one is closer. */
  let near: f64 = 0;
  if (print == SHORTEST) near = (reinterpret<f64>(reinterpret<u64>(value) + 1) - value) / 2;
  if (decimals > 0) {
    put(POINT);
    do {
      put(ZERO + nextDigit());
      near *= 10;
    } while (--decimals && rest >= near && left >= near);
  }
  // The shortest one goes to the even digit when two are as close.
  if (rest > 0.5 || (rest == 0.5 && (print != SHORTEST || load<u8>(to - 1) & 1))) roundUp(start);
  if (trims) {
    while (load<u8>(to - 1) == ZERO) to--;
    if (load<u8>(to - 1) == POINT) to--;
  }
}

const date = new Date(0);

function putDate(count: i64, digits: i32): void {
  const ten = <i64>TEN[digits];
  const part = ((count % ten) + ten) % ten;
  date.setTime(((count - part) / ten) * 1000);
  putWhole(date.getUTCFullYear(), 4);
  put(MINUS);
  putWhole(date.getUTCMonth() + 1, 2);
  put(MINUS);
  putWhole(date.getUTCDate(), 2);
  put(0x54);
  putWhole(date.getUTCHours(), 2);
  put(0x3a);
  putWhole(date.getUTCMinutes(), 2);
  put(0x3a);
  putWhole(date.getUTCSeconds(), 2);
  if (!digits) return;
  put(POINT);
  putWhole(part, digits);
}

/** Prints a number at an address, and gives where it ends. */
export function print(count: i64, way: Way, at: usize): usize {
  to = at;
  const kind = way.value;
  const digits = way.digits;
  if (kind == DATE) {
    putDate(count, digits);
    return to;
  }
  let value = <f64>count;
  if (kind == DOUBLE) value /= <f64>(<u64>1 << digits);
  else if (kind == PRODUCT) value *= 1 / TEN[digits];
  else value /= TEN[digits];
  if (kind == SINGLE) value = <f64>(<f32>value);
  putDouble(value, way.print, way.length);
  return to;
}

// @ts-ignore: decorator
@inline
function two(at: usize): i32 {
  return (load<u8>(at) - ZERO) * 10 + load<u8>(at, 1) - ZERO;
}

function readDate(from: usize, end: usize, digits: i32): i64 {
  // Only a date is that long and has a T there.
  if (end - from < 19 || load<u8>(from, 10) != 0x54) return NONE;
  const year = two(from) * 100 + two(from + 2);
  const day = Date.UTC(year, two(from + 5) - 1, two(from + 8)) / 1000;
  let count = day + two(from + 11) * 3600 + two(from + 14) * 60 + two(from + 17);
  for (let i = 0; i < digits; i++) {
    const at = from + 20 + i;
    count = count * 10 + (at < end ? load<u8>(at) - ZERO : 0);
  }
  return count;
}

/** The whole number that may stand for a text. Only `print` tells if it really does. */
function read(from: usize, end: usize, way: Way): i64 {
  const digits = way.digits;
  if (way.value == DATE) return readDate(from, end, digits);
  let mantissa: u64 = 0;
  let scale: f64 = 1;
  let after = false;
  const isLess = load<u8>(from) == MINUS;
  // The digits after the first 17 do not change what a double holds.
  for (let at = from + usize(isLess); at < end && mantissa < 100_000_000_000_000_000; at++) {
    const letter = load<u8>(at);
    if (letter == POINT) {
      after = true;
      continue;
    }
    mantissa = mantissa * 10 + (letter - ZERO);
    if (after) scale *= 10;
  }
  const value = <f64>mantissa / scale;
  const count = <i64>nearest(value * (way.value == DOUBLE ? <f64>(<u64>1 << digits) : TEN[digits]));
  return isLess ? -count : count;
}

const scratch = heap.alloc(ROOM);

function isPrinted(count: i64, way: Way, from: usize, end: usize): bool {
  const size = print(count, way, scratch) - scratch;
  return size == end - from && memory.compare(scratch, from, size) == 0;
}

/** The whole number that gives this very text again, or `NONE`. */
export function countOf(found: Found, way: Way): i64 {
  const from = found.start;
  const end = found.end;
  const count = read(from, end, way);
  if (count == NONE || abs(count) >= LARGEST) return NONE;
  if (isPrinted(count, way, from, end)) return count;
  if (way.value != DOUBLE) return NONE;
  // What was read can be a double too far.
  if (isPrinted(count - 1, way, from, end)) return count - 1;
  return isPrinted(count + 1, way, from, end) ? count + 1 : NONE;
}

function addAll(ways: Way[], value: i32, digits: i32, longest: i32): void {
  ways.push(new Way(value, digits, SHORTEST));
  ways.push(new Way(value, digits, TRIMMED, longest));
  ways.push(new Way(value, digits, PRECISE, 15));
  ways.push(new Way(value, digits, PRECISE, 17));
}

/** The way that finds most of the numbers of a column again. */
export function wayOf(numbers: Found[]): Way {
  let longest: usize = 0;
  const every = numbers.length / SOME + 1;
  for (let i = 0; i < numbers.length; i += every) {
    let point = numbers[i].start;
    while (point < numbers[i].end && load<u8>(point) != POINT) point++;
    longest = max(longest, numbers[i].end - point);
  }

  // From the ways that make the smallest numbers.
  const ways: Way[] = [];
  for (let digits = 0; digits < TEN.length; digits++) {
    ways.push(new Way(DECIMAL, digits, FIXED, digits));
    ways.push(new Way(DECIMAL, digits, SHORTEST));
    ways.push(new Way(DATE, digits));
  }
  const length = <i32>min(longest, LONGEST + 1) - 1;
  for (let digits = 0; digits < 9; digits++)
    for (let value = DECIMAL; value <= SINGLE; value++) addAll(ways, value, digits, length);
  for (let bits = 29; bits < 64; bits++) addAll(ways, DOUBLE, bits, length);

  let best = new Way();
  let most = 0;
  const all = (numbers.length + every - 1) / every;
  for (let i = 0; i < ways.length; i++) {
    let found = 0;
    // Stops when it cannot be the best any more, and most ways fail at once: a few numbers tell.
    for (let j = 0, missed = 0; missed < all - most && (found || missed < 20); j += every) {
      if (j >= numbers.length) {
        most = found;
        best = ways[i];
        break;
      }
      if (countOf(numbers[j], ways[i]) != NONE) found++;
      else missed++;
    }
  }
  return best;
}
