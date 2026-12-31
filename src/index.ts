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

/** Writes points, or reads them when `bits` holds some. The same code does both, so they agree. */
function code(bits: Bits, points: Point[], place = PLACE, height = HEIGHT): Point[] {
  const size = tell(bits, points.length, 1024);
  // Each point takes 2 bits at least, so a small file never makes a large track.
  if (!(size > 0 && 2 * size <= bits.left)) refuse(`${size} points`);
  const [far, high] = [tell(bits, place, PLACE), tell(bits, height, HEIGHT)];
  for (const error of [far, high])
    if (!(error >= 1 && error <= LARGEST)) refuse(`an error of ${error} mm`);

  /** Each value is kept as a whole number: `many` of them make `much`. It is not beyond `most`. */
  const columns = (
    [
      { name: "lat", many: IN_DEGREE, much: far, most: 90 },
      { name: "lon", many: IN_DEGREE, much: far, most: 180 },
      { name: "ele", many: IN_METER, much: high, most: 1e6 },
      { name: "time", many: 1, much: 1000, most: 8.64e15 },
    ] as const
  ).map(({ name, many, much, most }) => {
    const countOf = (value: number) => Math.round((value * many) / much);
    const counts = points.map((point) => {
      const value = point?.[name];
      if (value === undefined) return;
      // JavaScript would take what a database gives for nothing, `null`, as 0.
      if (!(typeof value === "number" && Math.abs(value) <= most)) refuse(`${name} ${value}`);
      return countOf(value);
    });
    const known = counts.filter((count) => count !== undefined);
    const which = tell(bits, known.length ? (known.length < size ? SOME : ALL) : NONE, 1);
    const isPlace = name === "lat" || name === "lon";
    if (which !== ALL && (isPlace || (which !== SOME && which !== NONE))) refuse(`${name} missing`);
    const column = new Column(bits, stepOf(known));
    return (i: number) => {
      if (which === NONE || (which === SOME && !bits.bit(counts[i] !== undefined))) return;
      const count = column.code(bits, counts[i] ?? 0);
      if (!(Math.abs(count) <= countOf(most))) refuse(`${name} too large`);
      // Rounding can go a little over the pole.
      return Math.max(-most, Math.min(most, (count * much) / many));
    };
  });

  const [lat, lon, ele, time] = columns;
  return Array.from({ length: size }, (_, i) => {
    const point: Point = { lat: lat(i)!, lon: lon(i)! };
    const [height, moment] = [ele(i), time(i)];
    if (height !== undefined) point.ele = height;
    if (moment !== undefined) point.time = moment;
    return point;
  });
}

/** An error in whole millimeters, never more than what is accepted. */
function millimetersOf(error: number | undefined) {
  if (error === undefined) return;
  // Without this, 0.57 m would make 569 mm.
  const millimeters = Math.floor(error * 1000 + 1e-6);
  if (!(millimeters >= 1 && millimeters <= LARGEST)) refuse(`an error of ${error} m`);
  return millimeters;
}

/** Makes the points of a track small. Fails when one is missing its place, or cannot be right. */
export function encode(points: Point[], errors: Errors = {}): Uint8Array<ArrayBuffer> {
  // Lists of bytes would pass for points without a value.
  if (!Array.isArray(points)) refuse("points that are not a list");
  const bits = new Bits();
  code(bits, points, millimetersOf(errors.place), millimetersOf(errors.height));
  const written = bits.end();
  const bytes = new Uint8Array(BEFORE + written.length + AFTER);
  bytes[0] = VERSION;
  bytes.set(written, BEFORE);
  const sum = checksumOf(bytes.subarray(0, -AFTER));
  new DataView(bytes.buffer).setUint32(bytes.length - AFTER, sum, true);
  return bytes;
}

/** Gives the points back. Fails when anything is damaged, or was not made by `encode`. */
export function decode(bytes: Uint8Array): Point[] {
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
  const points = code(bits, []);
  // Only the zeros up to a whole byte may be left.
  if (bits.left > 7) refuse("more than its points");
  return points;
}
