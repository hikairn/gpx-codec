import { Bits } from "./bits.ts";
import { checksumOf } from "./checksum.ts";
import { Column, stepOf, tell } from "./column.ts";

/** A place on a track, as in a GPX file. */
export interface Point {
  /** In degrees, from -90 to 90. */
  lat: number;
  /** In degrees, from -180 to 180. */
  lon: number;
  /** Height, in meters. */
  ele?: number;
  /** In milliseconds since 1970, as `Date` has it. Kept to the second. */
  time?: number;
  /** How far from there one may have been, in meters. Kept to the meter. */
  accuracy?: number;
  /** Heart rate, in beats per minute. */
  heart?: number;
}

/** The largest errors to accept, in meters: from a millimeter to a kilometer. */
export interface Errors {
  /** How far a point can be from where it was. */
  place?: number;
  height?: number;
}

const VERSION = 1;
/** Bytes of the version before the points, and of the checksum after them. */
const [BEFORE, AFTER] = [1, 4];
/** The usual errors, and the largest one, in millimeters. */
const [PLACE, HEIGHT, LARGEST] = [500, 250, 1e6];
/**
 * Steps of a millimeter of error in a degree, and in a meter. A place is rounded to half a step at
 * most both ways, which is 0.71 step in all, and no degree is longer than 111.7 km.
 */
const [IN_DEGREE, IN_METER] = [79_000_000, 500];
/** Which points have a value. */
const [NONE, ALL, SOME] = [0, 1, 2];

/** What no track can have is refused when it is written, as when it is read. */
function refuse(what: string): never {
  throw new RangeError(`This cannot be a track: ${what}.`);
}

/** Writes a track, or reads it when `bits` holds one. The same code does both, so they agree. */
function code(bits: Bits, track: Point[][], place = PLACE, height = HEIGHT): Point[][] {
  const sizeOf = (list: unknown[] | undefined, usual: number) => {
    const size = tell(bits, list?.length ?? 0, usual);
    if (!(size > 0)) refuse(`a list of ${size}`);
    return size;
  };
  const sizes: number[] = [];
  for (let left = sizeOf(track, 1); left; left--) sizes.push(sizeOf(track[sizes.length], 1024));
  // Each point takes 2 bits at least, so a small file never makes a large track.
  const total = sizes.reduce((sum, size) => sum + size);
  if (!(2 * total <= bits.left)) refuse(`${total} points`);
  const points = track.flat();
  const [far, high] = [tell(bits, place, PLACE), tell(bits, height, HEIGHT)];
  for (const error of [far, high])
    if (!(error >= 1 && error <= LARGEST)) refuse(`an error of ${error} mm`);

  /** Each value is kept as a whole number, `many` of which make `much`, and has its limits. */
  const columns = (
    [
      { name: "lat", many: IN_DEGREE, much: far, least: -90, most: 90 },
      { name: "lon", many: IN_DEGREE, much: far, least: -180, most: 180 },
      { name: "ele", many: IN_METER, much: high, least: -1e6, most: 1e6 },
      { name: "time", many: 1, much: 1000, least: -8.64e15, most: 8.64e15 },
      { name: "accuracy", many: 1, much: 1, least: 0, most: 1e6 },
      { name: "heart", many: 1, much: 1, least: 0, most: 300 },
    ] as const
  ).map(({ name, many, much, least, most }) => {
    const countOf = (value: number) => Math.round((value * many) / much);
    const counts = points.map((point) => {
      const value = point?.[name];
      if (value === undefined) return;
      // JavaScript would take what a database gives for nothing, `null`, as 0.
      if (!(typeof value === "number" && value >= least && value <= most))
        refuse(`${name} ${value}`);
      return countOf(value);
    });
    const known = counts.filter((count) => count !== undefined);
    const which = tell(bits, known.length ? (known.length < points.length ? SOME : ALL) : NONE, 1);
    const isPlace = name === "lat" || name === "lon";
    if (which !== ALL && (isPlace || (which !== SOME && which !== NONE))) refuse(`${name} missing`);
    const column = new Column(bits, stepOf(known));
    const next = (i: number) => {
      if (which === NONE || (which === SOME && !bits.bit(counts[i] !== undefined))) return;
      const count = column.code(bits, counts[i] ?? 0);
      if (!(count >= countOf(least) && count <= countOf(most))) refuse(`${name} out of reach`);
      // Rounding can go a little over the pole.
      return Math.max(least, Math.min(most, (count * much) / many));
    };
    return { name, next };
  });

  let at = 0;
  return sizes.map((size) =>
    Array.from({ length: size }, () => {
      const values = columns.map(({ name, next }) => [name, next(at)] as const);
      at++;
      return Object.fromEntries(
        values.filter(([, value]) => value !== undefined),
      ) as unknown as Point;
    }),
  );
}

/** An error in whole millimeters, never more than what is accepted. */
function millimetersOf(error: number | undefined) {
  if (error === undefined) return;
  // Without this, 0.57 m would make 569 mm.
  const millimeters = Math.floor(error * 1000 + 1e-6);
  if (!(millimeters >= 1 && millimeters <= LARGEST)) refuse(`an error of ${error} m`);
  return millimeters;
}

/**
 * Makes a track small. Its points are in parts, between which it stopped. Fails when one is missing
 * its place, or cannot be right.
 */
export function encode(track: Point[][], errors: Errors = {}): Uint8Array<ArrayBuffer> {
  // Lists of bytes would pass for points without a value.
  if (!Array.isArray(track) || !track.every(Array.isArray)) refuse("something else than parts");
  const bits = new Bits();
  code(bits, track, millimetersOf(errors.place), millimetersOf(errors.height));
  const written = bits.end();
  const bytes = new Uint8Array(BEFORE + written.length + AFTER);
  bytes[0] = VERSION;
  bytes.set(written, BEFORE);
  const sum = checksumOf(bytes.subarray(0, -AFTER));
  new DataView(bytes.buffer).setUint32(bytes.length - AFTER, sum, true);
  return bytes;
}

/** Gives the track back. Fails when anything is damaged, or was not made by `encode`. */
export function decode(bytes: Uint8Array): Point[][] {
  const { buffer, byteOffset, length } = bytes;
  const end = length - AFTER;
  // The least significant byte comes first, or some damage next to the checksum could pass.
  const isWhole =
    end > BEFORE &&
    new DataView(buffer, byteOffset, length).getUint32(end, true) ===
      checksumOf(bytes.subarray(0, end));
  if (!isWhole) throw new RangeError("These points are damaged.");
  if (bytes[0] !== VERSION) throw new RangeError("These points need a newer version of gpx-codec.");
  const bits = new Bits(bytes.subarray(BEFORE, end));
  const track = code(bits, []);
  // Only the zeros up to a whole byte may be left.
  if (bits.left > 7) refuse("more than its points");
  return track;
}
