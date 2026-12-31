let at: usize = 0;
let end: usize = 0;
let held: i32 = 0;
let count: i32 = 0;
let reading = false;

/** Next bits are written here. */
export function writeTo(start: usize): void {
  at = start;
  held = count = 0;
  reading = false;
}

/** Next bits are read from here, then are zeros. */
export function readFrom(start: usize, size: i32): void {
  at = start;
  end = start + size;
  held = count = 0;
  reading = true;
}

/** Writes a bit and gives it back, or reads one whatever is given, so that both always agree. */
export function bit(value: bool): bool {
  if (reading) {
    if (!count) {
      held = at < end ? load<u8>(at++) : 0;
      count = 8;
    }
    return ((held >> --count) & 1) == 1;
  }
  held = (held << 1) | i32(value);
  if (++count == 8) {
    store<u8>(at++, held);
    held = count = 0;
  }
  return value;
}

/** Where what was written ends, with zeros up to a whole byte. */
export function finish(): usize {
  while (count) bit(false);
  return at;
}
