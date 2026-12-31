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
    /** How the value is printed: `SHORTEST` to `PRECISE`. */
    public print: i32 = SHORTEST,
    /** Digits that are printed. */
    public length: i32 = 0,
  ) {}
}

const DECIMAL = 0;
/** Android multiplies by 1e-7, which is not the same as dividing to the last digit. */
const PRODUCT = 1;
/** Many devices keep heights in 32 bits. */
const SINGLE = 2;
/** Garmin counts places in 2^31ths of a half turn. */
const TURN = 3;
const DOUBLE = 4;
const DATE = 5;
const HALF_TURN: f64 = 180.0 / 2147483648.0;

const SHORTEST = 0;
const FIXED = 1;
const TRIMMED = 2;
const PRECISE = 3;

/** For a text that is not a number, or one too large to be exact. */
export const NONE = i64.MIN_VALUE;
const LARGEST: i64 = 1 << 53;
/** More decimals than this do not fit in a number. */
const MOST = 13;
/** Digits that are printed at most, and the room that a number may take. */
const LONGEST = 100;
export const ROOM = LONGEST + 28;

const TEN: StaticArray<f64> = [
  1e0, 1e1, 1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12, 1e13, 1e14, 1e15, 1e16, 1e17,
  1e18, 1e19, 1e20, 1e21, 1e22,
];
const TENTH: StaticArray<f64> = [1e0, 1e-1, 1e-2, 1e-3, 1e-4, 1e-5, 1e-6, 1e-7, 1e-8];

const ZERO = 0x30;
const NINE = 0x39;
const POINT = 0x2e;
const MINUS = 0x2d;

/** Whether damaged numbers did not make this way up. */
export function isSane(way: Way): bool {
  const value = way.value;
  const most = value == DOUBLE ? 52 : value == PRODUCT || value == SINGLE ? 8 : MOST;
  return (
    value >= DECIMAL &&
    value <= DATE &&
    way.digits >= 0 &&
    way.digits <= most &&
    way.print >= SHORTEST &&
    way.print <= PRECISE &&
    way.length >= 0 &&
    way.length <= LONGEST
  );
}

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

/** Takes away the zeros after the point, and the point when nothing is left after it. */
function trim(): void {
  while (load<u8>(to - 1) == ZERO) to--;
  if (load<u8>(to - 1) == POINT) to--;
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

function putDecimal(count: i64, digits: i32, trims: bool): void {
  if (count < 0) put(MINUS);
  const size = <u64>abs(count);
  const ten = <u64>TEN[digits];
  putWhole(size / ten);
  if (!digits) return;
  put(POINT);
  putWhole(size % ten, digits);
  if (trims) trim();
}

/** What is after the point of a double, as a share of 2^bits. Each digit takes it times ten. */
let rest: u64 = 0;
let bits: i32 = 0;
/** Most bits for which five times more always fits in 64 of them. */
const DEEPEST = 65;

/** Takes the next digit. Times ten is times five, for half as many parts. */
// @ts-ignore: decorator
@inline
function nextDigit(): i32 {
  rest *= 5;
  if (--bits > 63) return 0;
  const digit = <i32>(rest >> bits);
  rest &= ((<u64>1) << bits) - 1;
  return digit;
}

/** Prints a double from its bits, with all the digits that are asked. Says whether it could. */
function putDouble(value: f64, print: i32, length: i32): bool {
  if (value < 0) put(MINUS);
  value = Math.abs(value);
  if (!(value < 1e15)) return false;
  if (value == 0) {
    put(ZERO);
    return true;
  }
  const start = to;
  const raw = reinterpret<u64>(value);
  // One more bit than the double has, which tells the numbers closer to it than to the next one.
  rest = ((raw & 0xfffffffffffff) | (1 << 52)) << 1;
  bits = 1076 - <i32>(raw >> 52);
  if (print != SHORTEST) {
    const spare = min(<i32>ctz(rest), bits - 1);
    rest >>= spare;
    bits -= spare;
  }
  if (bits > DEEPEST) return false;
  if (bits < 64) rest &= ((<u64>1) << bits) - 1;
  const whole = <u64>value;
  putWhole(whole);

  if (print == SHORTEST) {
    if (!rest) return true;
    put(POINT);
    // Stops as soon as no other double is closer to what is printed.
    for (let near: u64 = 5; ; near *= 5) {
      const digit = ZERO + nextDigit();
      const left = (bits > 63 ? 0 : (<u64>1) << bits) - rest;
      if (rest >= near && left >= near) {
        put(digit);
        continue;
      }
      put(digit + i32(left < rest || (left == rest && digit & 1)));
      return true;
    }
  }

  let decimals = length;
  if (print == PRECISE) {
    // Zeros before the first digit do not count.
    if (whole) decimals -= <i32>(to - start);
    else for (let ten = value * 10; ten < 1; ten *= 10) decimals++;
    if (decimals < 0) return false;
  }
  if (decimals) put(POINT);
  for (let i = 0; i < decimals; i++) put(ZERO + (bits ? nextDigit() : 0));
  if (bits && rest >= (<u64>1) << (bits - 1)) roundUp(start);
  if (decimals && print != FIXED) trim();
  return true;
}

/** Days since 1970 of a date, and the way back, as Howard Hinnant counts them in 400 years. */
function daysOf(year: i32, month: i32, day: i32): i64 {
  if (month < 3) year--;
  const era = (year + 400) / 400 - 1;
  const inEra = year - era * 400;
  const inYear = (153 * (month + (month > 2 ? -3 : 9)) + 2) / 5 + day - 1;
  return <i64>era * 146097 + inEra * 365 + inEra / 4 - inEra / 100 + inYear - 719468;
}

function putDate(count: i64, digits: i32): bool {
  const ten = <i64>TEN[digits];
  let seconds = count / ten;
  let part = count % ten;
  if (part < 0) {
    part += ten;
    seconds--;
  }
  let days = seconds / 86400;
  let second = <i32>(seconds % 86400);
  if (second < 0) {
    second += 86400;
    days--;
  }
  // From the year 0 to the year 9999.
  if (days < -719528 || days > 2932896) return false;
  const since = <i32>days + 719468 + 146097;
  const era = since / 146097;
  const inEra = since % 146097;
  const years = (inEra - inEra / 1460 + inEra / 36524 - inEra / 146096) / 365;
  const inYear = inEra - (365 * years + years / 4 - years / 100);
  const month = (5 * inYear + 2) / 153;
  putWhole(years + (era - 1) * 400 + i32(month > 9), 4);
  put(MINUS);
  putWhole(month + (month < 10 ? 3 : -9), 2);
  put(MINUS);
  putWhole(inYear - (153 * month + 2) / 5 + 1, 2);
  put(0x54);
  putWhole(second / 3600, 2);
  put(0x3a);
  putWhole((second / 60) % 60, 2);
  put(0x3a);
  putWhole(second % 60, 2);
  if (!digits) return true;
  put(POINT);
  putWhole(part, digits);
  return true;
}

/** Prints a number at an address, and gives where it ends, or 0 when it cannot be printed. */
export function print(count: i64, way: Way, at: usize): usize {
  to = at;
  const value = way.value;
  const digits = way.digits;
  let done = true;
  if (value == DECIMAL) putDecimal(count, digits, way.print != FIXED);
  else if (value == DATE) done = putDate(count, digits);
  else {
    let exact = <f64>count;
    if (value == PRODUCT) exact *= TENTH[digits];
    else if (value == SINGLE) exact = <f64>(<f32>(exact / TEN[digits]));
    else if (value == TURN) exact *= HALF_TURN;
    else exact /= <f64>(<u64>1 << digits);
    done = putDouble(exact, way.print, way.length);
  }
  return done ? to : 0;
}

/** A number as it is written: its digits, and how many are after the point. */
let mantissa: u64 = 0;
let places: i32 = 0;
let isLess = false;

function readDigits(from: usize, end: usize): bool {
  mantissa = places = 0;
  isLess = load<u8>(from) == MINUS;
  let after = false;
  for (let at = from + usize(isLess); at < end; at++) {
    const letter = load<u8>(at);
    if (letter == POINT) {
      after = true;
      // The other digits do not change what a double holds.
    } else if (mantissa < 100_000_000_000_000_000) {
      mantissa = mantissa * 10 + (letter - ZERO);
      places += i32(after);
    } else if (!after) return false;
  }
  return places < TEN.length;
}

// @ts-ignore: decorator
@inline
function two(at: usize): i32 {
  return (load<u8>(at) - ZERO) * 10 + load<u8>(at, 1) - ZERO;
}

function readDate(from: usize, end: usize, digits: i32): i64 {
  const days = daysOf(two(from) * 100 + two(from + 2), two(from + 5), two(from + 8));
  let count = days * 86400 + two(from + 11) * 3600 + two(from + 14) * 60 + two(from + 17);
  for (let i = 0; i < digits; i++) {
    const at = from + 20 + i;
    count = count * 10 + (at < end ? load<u8>(at) - ZERO : 0);
  }
  return count;
}

/** The whole number that may stand for a text. Only `print` tells if it really does. */
function read(from: usize, end: usize, way: Way): i64 {
  const value = way.value;
  const digits = way.digits;
  if (value == DATE) return readDate(from, end, digits);
  if (!readDigits(from, end)) return NONE;
  let count: f64;
  if (value == DECIMAL) {
    if (places > digits) return NONE;
    count = <f64>mantissa * TEN[digits - places];
  } else {
    count = <f64>mantissa / TEN[places];
    if (value == TURN) count /= HALF_TURN;
    else count *= value == DOUBLE ? <f64>(<u64>1 << digits) : TEN[digits];
    count = nearest(count);
  }
  if (!(count < <f64>LARGEST)) return NONE;
  return isLess ? -(<i64>count) : <i64>count;
}

const scratch = heap.alloc(ROOM);

function isPrinted(count: i64, way: Way, from: usize, end: usize): bool {
  const size = print(count, way, scratch) - scratch;
  return size == end - from && memory.compare(scratch, from, size) == 0;
}

/** The whole number that gives this very text again, or `NONE`. */
export function countOf(from: usize, end: usize, way: Way): i64 {
  const count = read(from, end, way);
  if (count == NONE || abs(count) > LARGEST) return NONE;
  if (isPrinted(count, way, from, end)) return count;
  if (way.value != DOUBLE) return NONE;
  // What was read can be a double too far.
  if (isPrinted(count - 1, way, from, end)) return count - 1;
  return isPrinted(count + 1, way, from, end) ? count + 1 : NONE;
}

/** The way that finds most of some texts again. Each one is told by where it starts and ends. */
export function wayOf(texts: StaticArray<usize>): Way {
  const search = new Search(texts);
  search.run();
  return search.best;
}

class Search {
  best: Way = new Way();
  private most: i32 = 0;

  constructor(private texts: StaticArray<usize>) {}

  run(): void {
    const texts = this.texts;
    let longest = 0;
    let largest: f64 = 1;
    /** One bit for each number of decimals that some text has. */
    let lengths = 0;
    const isDate = texts[1] - texts[0] > 10 && load<u8>(texts[0], 10) == 0x54;
    for (let i = 0; i < texts.length; i += 2) {
      let point = texts[i];
      while (point < texts[i + 1] && load<u8>(point) != POINT) point++;
      const decimals = max(0, <i32>(texts[i + 1] - point) - 1);
      longest = max(longest, decimals);
      if (decimals <= MOST) lengths |= 1 << decimals;
      if (!isDate && readDigits(texts[i], texts[i + 1]))
        largest = max(largest, <f64>mantissa / TEN[places]);
    }

    // From the ways that make the smallest numbers.
    for (let digits = 0; digits <= MOST; digits++) {
      if (!((lengths >> digits) & 1)) continue;
      if (this.isFound(isDate ? DATE : DECIMAL, digits, isDate ? SHORTEST : FIXED, digits)) return;
    }
    if (isDate) return;
    if (longest <= MOST && this.isFound(DECIMAL, longest, TRIMMED, longest)) return;
    if (longest <= 6) return;
    for (let digits = 0; digits < TENTH.length; digits++)
      if (this.isAnyFound(PRODUCT, digits, longest) || this.isAnyFound(SINGLE, digits, longest))
        return;
    if (this.isAnyFound(TURN, 0, longest)) return;
    let bits = 52;
    while (bits && <f64>(<u64>1 << (53 - bits)) < largest + 1) bits--;
    this.isAnyFound(DOUBLE, bits, longest);
  }

  private isAnyFound(value: i32, digits: i32, longest: i32): bool {
    return (
      this.isFound(value, digits, SHORTEST, 0) ||
      this.isFound(value, digits, TRIMMED, min(longest, LONGEST)) ||
      this.isFound(value, digits, PRECISE, 15) ||
      this.isFound(value, digits, PRECISE, 17)
    );
  }

  /** Keeps a way when it is better, and says whether it finds all. */
  private isFound(value: i32, digits: i32, print: i32, length: i32): bool {
    const way = new Way(value, digits, print, value == DATE ? 0 : length);
    const texts = this.texts;
    let found = 0;
    for (let i = 0; i < texts.length; i += 2) {
      // Most ways fail at once: a few numbers tell.
      if (i == 20 && texts.length > 40 && !found) return false;
      if (countOf(texts[i], texts[i + 1], way) != NONE) found++;
    }
    if (found > this.most) {
      this.most = found;
      this.best = way;
    }
    return found == texts.length >> 1;
  }
}
