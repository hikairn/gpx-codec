import { Bits } from "./bits.ts";
import { checksumOf } from "./checksum.ts";
import { Column, stepOf, tell } from "./column.ts";

/** A value that each row has, such as a latitude. */
export interface Field {
  /** How far a value can be from what it was. */
  error: number;
  least: number;
  most: number;
  /** Whether some rows can be without it. One field at least must be in all of them. */
  optional?: boolean;
}
/** What a file holds. New fields go at the end, for the files written before to still open. */
export type Fields = Record<string, Field>;
/** The values of a row, by the names of its fields. */
export type Row<Given extends Fields> = {
  -readonly [Name in keyof Given as Given[Name]["optional"] extends true ? never : Name]: number;
} & {
  -readonly [Name in keyof Given as Given[Name]["optional"] extends true ? Name : never]?: number;
};

const VERSION = 1;
/** Bytes of the version and of the number of fields, then of the unit of each, then the checksum. */
const [BEFORE, UNIT, AFTER] = [2, 4, 4];
/** Whole numbers up to here keep all their digits, with room for the moves between them. */
const LARGEST = 2 ** 51;
/** Which rows have a value. */
const [NONE, ALL, SOME] = [0, 1, 2];

/** What cannot be right is refused when it is written, as when it is read. */
function refuse(what: string): never {
  throw new RangeError(`This cannot be a track: ${what}.`);
}

/** The fields, once it is sure that a small file can never hold a lot of rows. */
function listOf(fields: Fields) {
  const list = Object.entries(fields).map(([name, field]) => ({ name, ...field }));
  const needed = list.filter(({ optional }) => !optional).length;
  if (!needed || list.length > 255) refuse(`${needed} needed fields of ${list.length}`);
  return list;
}

/**
 * Writes rows, or reads them when `bits` holds some. The same code does both, so they agree. Each
 * value is kept as a whole number of the unit of its field.
 */
function code(bits: Bits, parts: object[][], fields: ReturnType<typeof listOf>, units: number[]) {
  const sizeOf = (list: unknown[] | undefined, usual: number) => {
    const size = tell(bits, list?.length ?? 0, usual);
    if (!(size > 0)) refuse(`a list of ${size}`);
    return size;
  };
  const sizes: number[] = [];
  for (let left = sizeOf(parts, 1); left; left--) sizes.push(sizeOf(parts[sizes.length], 1024));
  const total = sizes.reduce((sum, size) => sum + size);
  const written = fields.slice(0, units.length);
  // Each value that a row needs takes a bit at least.
  const needed = written.filter(({ optional }) => !optional).length;
  if (!needed || !(needed * total <= bits.left)) refuse(`${total} rows`);
  const rows = parts.flat() as Record<string, number | undefined>[];

  const columns = written.map(({ name, least, most, optional }, index) => {
    const unit = units[index];
    const countOf = (value: number) => Math.round(value / unit);
    const [lowest, highest] = [countOf(least), countOf(most)];
    if (!(unit > 0 && unit < Infinity && lowest >= -LARGEST && highest <= LARGEST))
      refuse(`${name} by ${unit}`);
    const counts = rows.map((row) => {
      const value = row?.[name];
      if (value === undefined) return;
      // JavaScript would take what a database gives for nothing, `null`, as 0.
      if (!(typeof value === "number" && value >= least && value <= most))
        refuse(`${name} ${value}`);
      return countOf(value);
    });
    const known = counts.filter((count) => count !== undefined);
    const which = tell(bits, known.length ? (known.length < rows.length ? SOME : ALL) : NONE, 1);
    if (which !== ALL && (!optional || (which !== SOME && which !== NONE)))
      refuse(`${name} missing`);
    const column = new Column(bits, stepOf(known));
    const next = (i: number) => {
      if (which === NONE || (which === SOME && !bits.bit(counts[i] !== undefined))) return;
      const count = column.code(bits, counts[i] ?? 0);
      if (!(count >= lowest && count <= highest)) refuse(`${name} out of reach`);
      // Rounding can go a little over the limits.
      return Math.max(least, Math.min(most, count * unit));
    };
    return { name, next };
  });

  let at = 0;
  return sizes.map((size) =>
    Array.from({ length: size }, () => {
      const values = columns.map(({ name, next }) => [name, next(at)] as const);
      at++;
      return Object.fromEntries(values.filter(([, value]) => value !== undefined));
    }),
  );
}

/**
 * Makes rows of numbers small, when each one is close to the last. They are in parts, which stay
 * apart. Fails when a value is missing, or out of its limits.
 */
export function encode<Given extends Fields>(
  parts: Row<Given>[][],
  fields: Given,
): Uint8Array<ArrayBuffer> {
  // Lists of bytes would pass for rows without a value.
  if (!Array.isArray(parts) || !parts.every(Array.isArray)) refuse("something else than parts");
  const list = listOf(fields);
  const start = new DataView(new ArrayBuffer(BEFORE + UNIT * list.length));
  start.setUint8(0, VERSION);
  start.setUint8(1, list.length);
  const units = list.map(({ error }, i) => {
    // A value is half a unit away at most, so the four bytes of a unit never make it larger.
    const close = Math.fround(2 * error);
    const unit = close > 2 * error ? Math.fround(close * (1 - 2 ** -23)) : close;
    start.setFloat32(BEFORE + UNIT * i, unit, true);
    return unit;
  });
  const bits = new Bits();
  code(bits, parts, list, units);
  const rows = bits.end();
  const bytes = new Uint8Array(start.byteLength + rows.length + AFTER);
  bytes.set(new Uint8Array(start.buffer));
  bytes.set(rows, start.byteLength);
  const sum = checksumOf(bytes.subarray(0, -AFTER));
  new DataView(bytes.buffer).setUint32(bytes.length - AFTER, sum, true);
  return bytes;
}

/**
 * Gives the rows back, with the fields that they were written with, whose errors can have changed.
 * Fails when anything is damaged, or was not made by `encode`.
 */
export function decode<Given extends Fields>(bytes: Uint8Array, fields: Given): Row<Given>[][] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const end = bytes.length - AFTER;
  // The least significant byte comes first, or some damage next to the checksum could pass.
  const isWhole = end > BEFORE && view.getUint32(end, true) === checksumOf(bytes.subarray(0, end));
  if (!isWhole) throw new RangeError("These rows are damaged.");
  const list = listOf(fields);
  const [version, count] = bytes;
  if (version !== VERSION || count > list.length)
    throw new RangeError("These rows need something newer to be read.");
  const first = BEFORE + UNIT * count;
  if (first > end) refuse(`${count} fields`);
  const units = Array.from({ length: count }, (_, i) => view.getFloat32(BEFORE + UNIT * i, true));
  const bits = new Bits(bytes.subarray(first, end));
  const parts = code(bits, [], list, units);
  // Only the zeros up to a whole byte may be left.
  if (bits.left > 7) refuse("more than its rows");
  return parts as Row<Given>[][];
}
