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

export interface Decimals {
  /** For places, in degrees: 6 are right within 8 cm, and 5 within 80 cm. */
  place?: number;
  /** For heights, in meters: 1 is right within 5 cm. */
  height?: number;
}

const VERSION = 1;
/** Bytes of the version before the points, and of the checksum after them. */
const [BEFORE, AFTER] = [1, 4];
/** Most decimals that are accepted. */
const FINEST = 9;
/** Which points have a value. */
const [NONE, ALL, SOME] = [0, 1, 2];

/** What no track can have is refused when it is written, as when it is read. */
function refuse(what: string): never {
  throw new RangeError(`This cannot be a track: ${what}.`);
}

/** Writes points, or reads them when `bits` holds some. The same code does both, so they agree. */
function code(bits: Bits, points: Point[], place = 6, height = 1): Point[] {
  const size = tell(bits, points.length, 1024);
  // Each point takes 2 bits at least, so a small file never makes a large track.
  if (!(size > 0 && 2 * size <= bits.left)) refuse(`${size} points`);
  const scaleOf = (decimals: number, usual: number) => {
    const told = tell(bits, decimals, usual);
    for (const count of [decimals, told])
      if (!(Number.isInteger(count) && count >= 0 && count <= FINEST)) refuse(`${count} decimals`);
    return 10 ** told;
  };
  const [places, heights] = [scaleOf(place, 6), scaleOf(height, 1)];

  /** Each value is kept as a whole number: `many` of them make `much`. It is not beyond `most`. */
  const columns = (
    [
      { name: "lat", many: places, much: 1, most: 90 },
      { name: "lon", many: places, much: 1, most: 180 },
      { name: "ele", many: heights, much: 1, most: 1e6 },
      { name: "time", many: 1, much: 1000, most: 8.64e15 },
    ] as const
  ).map(({ name, many, much, most }) => {
    // JavaScript would take what a database gives for nothing, `null`, as 0.
    const verify = (value: number) => {
      if (!(typeof value === "number" && Math.abs(value) <= most)) refuse(`${name} ${value}`);
    };
    const counts = points.map((point) => {
      const value = point[name];
      if (value === undefined) return;
      verify(value);
      return Math.round((value * many) / much);
    });
    const known = counts.filter((count) => count !== undefined);
    const which = tell(bits, known.length ? (known.length < size ? SOME : ALL) : NONE, 1);
    const isPlace = name === "lat" || name === "lon";
    if (which !== ALL && (isPlace || (which !== SOME && which !== NONE))) refuse(`${name} missing`);
    const column = new Column(bits, stepOf(known));
    /** The value of a point, whose move from the last one was so long. */
    const next = (i: number, distance: number) => {
      if (which === NONE || (which === SOME && !bits.bit(counts[i] !== undefined))) return;
      const value = (column.code(bits, counts[i] ?? 0, isPlace ? 1 : distance) * much) / many;
      verify(value);
      return value;
    };
    return { column, next };
  });

  const [lat, lon, ele, time] = columns;
  return Array.from({ length: size }, (_, i) => {
    const point: Point = { lat: lat.next(i, 1)!, lon: lon.next(i, 1)! };
    // Heights and times come after the place, so the distance is known.
    const distance = Math.max(1, Math.sqrt(lat.column.move ** 2 + lon.column.move ** 2));
    const [height, moment] = [ele.next(i, distance), time.next(i, distance)];
    if (height !== undefined) point.ele = height;
    if (moment !== undefined) point.time = moment;
    return point;
  });
}

/** Makes the points of a track small. Fails when one is missing its place, or cannot be right. */
export function encode(points: Point[], { place, height }: Decimals = {}): Uint8Array<ArrayBuffer> {
  const bits = new Bits();
  code(bits, points, place, height);
  const written = bits.end();
  const bytes = new Uint8Array(BEFORE + written.length + AFTER);
  bytes[0] = VERSION;
  bytes.set(written, BEFORE);
  const sum = checksumOf(bytes.subarray(0, -AFTER));
  new DataView(bytes.buffer).setUint32(bytes.length - AFTER, sum);
  return bytes;
}

/** Gives the points back. Fails when anything is damaged, or was not made by `encode`. */
export function decode(bytes: Uint8Array): Point[] {
  const { buffer, byteOffset, length } = bytes;
  const end = length - AFTER;
  const isWhole =
    end > BEFORE &&
    new DataView(buffer, byteOffset, length).getUint32(end) === checksumOf(bytes.subarray(0, end));
  if (!isWhole) throw new RangeError("These points are damaged.");
  if (bytes[0] !== VERSION) throw new RangeError("These points need a newer version of gpx-codec.");
  return code(new Bits(bytes.subarray(BEFORE, end)), []);
}
