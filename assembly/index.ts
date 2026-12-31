import { finish, readFrom, writeTo } from "./bits";
import { Column, Found, NONE } from "./column";
import { print, ROOM } from "./ways";

/** Stands for a number that left the text. */
const HOLE = 0;
/** Columns at most. The numbers of the other names stay in the text. */
const MOST = 256;
/** Bytes that a number and what is told of a column may take. */
const WIDEST = 14;
const TOLD = 64;

/** The largest block of memory. */
const LARGEST = (1 << 30) - 16;

let text: usize = 0;
let end: usize = 0;
/** Where the search is in the text. */
let at: usize = 0;

/** What was made, and its size. */
export let made: usize = 0;
export let size: i32 = 0;
export let numbers: usize = 0;
export let numbersSize: i32 = 0;

const columns: StaticArray<Column | null> = new StaticArray(MOST);
let known: i32 = 0;
let lat: Column | null = null;
let lon: Column | null = null;

// @ts-ignore: decorator
@inline
function letterAt(place: usize): i32 {
  return place < end ? load<u8>(place) : 0;
}

// @ts-ignore: decorator
@inline
function isDigit(letter: i32): bool {
  return <u32>(letter - 0x30) < 10;
}

/** Letters, digits and _ : . - */
// @ts-ignore: decorator
@inline
function isInName(letter: i32): bool {
  return (
    <u32>((letter | 0x20) - 0x61) < 26 ||
    <u32>(letter - 0x30) < 11 ||
    letter == 0x5f ||
    letter == 0x2e ||
    letter == 0x2d
  );
}

/** A name starts after a space or a <, so a hole always has the name that its number had. */
// @ts-ignore: decorator
@inline
function isBeforeName(letter: i32): bool {
  return letter == 0x20 || letter == 0x3c || <u32>(letter - 9) < 5 || letter == 0xa0;
}

/** The column of a name, or `null` when there are too many. */
function columnOf(name: usize, length: i32): Column | null {
  for (let i = 0; i < known; i++) {
    const column = columns[i]!;
    if (column.length == length && memory.compare(column.name, name, length) == 0) return column;
  }
  if (known == MOST) return null;
  const column = new Column(name, length);
  columns[known++] = column;
  // The letters of lat and lon.
  if (length == 3 && load<u8>(name) == 0x6c) {
    const others = load<u16>(name, 1);
    if (others == 0x7461) lat = column;
    if (others == 0x6e6f) lon = column;
  }
  return column;
}

/** Goes to the next value of an attribute or of an element, and gives the column of its name. */
function next(): Column | null {
  while (at < end) {
    if (!isBeforeName(load<u8>(at - 1))) {
      at++;
      continue;
    }
    const name = at;
    while (isInName(letterAt(at))) at++;
    const length = <i32>(at - name);
    const letter = letterAt(at++);
    if (!length) continue;
    if (letter == 0x3d && letterAt(at) == 0x22) at++;
    else if (letter != 0x3e) continue;
    if (at == end || !isWanted(load<u8>(at))) continue;
    const column = columnOf(name, length);
    if (column) return column;
  }
  return null;
}

/** Whether a value is looked for from its first letter: a hole, a digit or a minus. */
// @ts-ignore: decorator
@inline
function isWanted(letter: i32): bool {
  return letter == HOLE || letter == 0x2d || isDigit(letter);
}

/** Where digits after a point end, if there are some. */
function endOfFraction(place: usize): usize {
  if (letterAt(place) != 0x2e || !isDigit(letterAt(place + 1))) return place;
  place++;
  while (isDigit(letterAt(place))) place++;
  return place;
}

/** Whether a number may end before this letter: " < Z + - */
function isAfterNumber(letter: i32): bool {
  return letter == 0x22 || letter == 0x3c || letter == 0x5a || letter == 0x2b || letter == 0x2d;
}

/** Whether 2026-07-14T08:30:00 has its digits here. */
function isDate(place: usize): bool {
  if (place + 19 > end) return false;
  const shape = "0000-00-00T00:00:00";
  for (let i = 0; i < 19; i++) {
    const expected = shape.charCodeAt(i);
    const letter: i32 = load<u8>(place + i);
    if (expected == 0x30 ? !isDigit(letter) : letter != expected) return false;
  }
  return true;
}

/** Where the number that starts here ends, or 0 when there is none. */
function endOfNumber(place: usize): usize {
  if (isDate(place)) {
    const after = endOfFraction(place + 19);
    if (isAfterNumber(letterAt(after))) return after;
  }
  if (letterAt(place) == 0x2d) place++;
  if (!isDigit(letterAt(place))) return 0;
  while (isDigit(letterAt(place))) place++;
  const after = endOfFraction(place);
  return isAfterNumber(letterAt(after)) ? after : 0;
}

/**
 * Writes a number of a column, or reads it. Times and heights come after the place, so the distance
 * is known.
 */
function code(column: Column, count: i64): i64 {
  if (column == lat || column == lon) return column.code(count, 1);
  const y: f64 = lat ? <f64>lat!.move : 0;
  const x: f64 = lon ? <f64>lon!.move : 0;
  return column.code(count, max<f64>(1, Math.sqrt(y * y + x * x)));
}

/** Room for the text to work on. */
export function open(length: i32): usize {
  text = heap.alloc(length + 1) + 1;
  end = text + length;
  at = text;
  store<u8>(text - 1, 0);
  return text;
}

/**
 * Takes the numbers out of the text, which has no hole yet. Those that could not be printed again
 * to the last digit stay in it.
 */
export function split(): void {
  const found: Found[] = [];
  for (let column = next(); column; column = next()) {
    const after = endOfNumber(at);
    if (!after) continue;
    const number = new Found(at, after, column);
    found.push(number);
    column.numbers.push(number);
    at = after;
  }
  for (let i = 0; i < known; i++) columns[i]!.prepare();

  made = heap.alloc(end - text);
  numbers = heap.alloc(found.length * WIDEST + known * TOLD + 1);
  writeTo(numbers);
  let to = made;
  let done = text;
  for (let i = 0; i < found.length; i++) {
    const number = found[i];
    if (number.count == NONE) continue;
    code(number.column, number.count);
    memory.copy(to, done, number.start - done);
    to += number.start - done;
    store<u8>(to++, HOLE);
    done = number.end;
  }
  memory.copy(to, done, end - done);
  size = <i32>(to + (end - done) - made);
  numbersSize = <i32>(finish() - numbers);
}

/** Room for the numbers of a text with holes. */
export function openNumbers(length: i32): usize {
  numbers = heap.alloc(length);
  numbersSize = length;
  return numbers;
}

/** Puts the numbers back in the holes of the text, which then has so many bytes at most. */
export function join(most: f64): void {
  readFrom(numbers, numbersSize);
  let holes = 0;
  for (let place = text; place < end; place++) holes += i32(load<u8>(place) == HOLE);
  const needed = <f64>(end - text) + <f64>holes * ROOM;
  // No text is larger than one block. The last number needs all its room, even when it is short.
  const room = <usize>min(needed, min(most + ROOM, <f64>LARGEST));
  made = heap.alloc(room);
  let to = made;
  let done = text;
  for (let column = next(); column; column = next()) {
    if (load<u8>(at) != HOLE) continue;
    if (to + (end - done) + ROOM > made + room) unreachable();
    memory.copy(to, done, at - done);
    to = print(code(column, 0), column.way, to + (at - done));
    done = ++at;
  }
  memory.copy(to, done, end - done);
  size = <i32>(to + (end - done) - made);
  if (<f64>size > most) unreachable();
}
