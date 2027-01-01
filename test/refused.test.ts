import { expect, test } from "vitest";
import { Bits } from "../src/bits.ts";
import { checksumOf } from "../src/checksum.ts";
import { tell } from "../src/column.ts";
import { decode as read, encode as write } from "../src/index.ts";
import { randomOf } from "./helpers/random.ts";
import { GPS, type Point, walk } from "./helpers/walk.ts";

const encode = (track: Point[][]) => write(track, GPS);
const decode = (bytes: Uint8Array) => read(bytes, GPS);

const place = { lat: 46.4, lon: 8.05 };
test.each<[string, unknown[]]>([
  ["no point", []],
  ["a latitude over 90", [place, { lat: 90.1, lon: 0 }]],
  ["a longitude over 180", [{ lat: 0, lon: -180.1 }]],
  ["a place that is not a number", [{ lat: NaN, lon: 0 }]],
  ["an endless place", [{ lat: 0, lon: Infinity }]],
  ["a place in letters", [{ lat: "north", lon: 0 }]],
  ["no longitude", [place, { lat: 46 }]],
  ["a place that a database does not have", [{ lat: null, lon: null }]],
  ["a height that a database does not have", [{ ...place, ele: null }]],
  ["a height that is not a number", [{ ...place, ele: NaN }]],
  ["a height that no one reaches", [{ ...place, ele: 1e7 }]],
  ["an accuracy under 0", [{ ...place, accuracy: -1 }]],
  ["a time out of any calendar", [{ ...place, time: 9e15 }]],
])("%s is not written", (_, track) => {
  expect(() => encode([track as Point[]])).toThrow(RangeError);
});

test.each([
  ["bytes", encode([[place]])],
  ["numbers", Float64Array.of(46.4, 8.05)],
  ["nothing", null],
  ["letters", "46.4, 8.05"],
  ["points without a part", [place]],
  ["no part", []],
  ["a part without points", [[place], []]],
  ["a missing part", [[place], null]],
  ["a missing point", [[place, null]]],
  ["points with holes", [Array.from({ length: 3 }).fill(place, 1)]],
])("%s cannot be written", (_, points) => {
  expect(() => encode(points as Point[][])).toThrow(RangeError);
});

test.each([0, -1, 1e-60, NaN, Infinity])("an error of %d is refused", (error) => {
  const fields = { ...GPS, ele: { ...GPS.ele, error } };
  expect(() => write([[place]], fields)).toThrow(RangeError);
});

test("fields that no row needs are refused, as nothing would bound how many there are", () => {
  const { ele } = GPS;
  expect(() => write([[{}]], { ele })).toThrow("0 needed fields");
  expect(() => write([[{}]], {})).toThrow(RangeError);
});

const bytes = encode([walk(60)]);
/** Bytes before the points: the version, the number of fields and their units. */
const HEAD = 2 + 4 * Object.keys(GPS).length;

test("a track with one wrong bit is refused, whichever it is", () => {
  for (let i = 0; i < bytes.length * 8; i++) {
    const damaged = bytes.slice();
    damaged[i >> 3] ^= 1 << (i & 7);
    expect(() => decode(damaged), `bit ${i}`).toThrow(RangeError);
  }
});

test("a track that was cut, or has something after it, is refused", () => {
  for (let size = 0; size < bytes.length; size++)
    expect(() => decode(bytes.slice(0, size)), `${size} bytes`).toThrow(RangeError);
  expect(() => decode(Uint8Array.of(...bytes, 0))).toThrow(RangeError);
});

/** Bytes made on purpose, with the checksum that they need to be read. */
function forge(content: Uint8Array) {
  const forged = new Uint8Array(content.length + 4);
  forged.set(content);
  new DataView(forged.buffer).setUint32(content.length, checksumOf(content), true);
  return forged;
}

test("a newer version is refused", () => {
  const newer = bytes.slice(0, -4);
  newer[0] = 2;
  expect(() => decode(forge(newer))).toThrow("newer");
});

test("bytes made on purpose are refused, or give a few points that can be right", () => {
  const { below, next } = randomOf(9);
  const honest = bytes.slice(0, -4);
  for (let i = 0; i < 40_000; i++) {
    let content: Uint8Array;
    if (next() < 0.5) {
      content = honest.slice(0, 2 + below(honest.length));
      for (let j = 0; j <= below(4); j++) content[1 + below(content.length - 1)] = below(256);
    } else {
      const usual = below(256);
      content = Uint8Array.from({ length: HEAD + below(300) }, () =>
        next() < 0.5 ? usual : below(256),
      );
      content.set(bytes.slice(0, HEAD).subarray(0, content.length));
    }
    let track: Point[][];
    try {
      track = decode(forge(content));
    } catch (error) {
      expect(error).toBeInstanceOf(RangeError);
      continue;
    }
    // Neither too many of them, nor any that `encode` would refuse.
    expect(track.flat().length).toBeLessThanOrEqual(4 * content.length);
    expect(() => encode(track)).not.toThrow();
  }
});

test("any damage within four bytes is refused, next to the checksum too", () => {
  const { below } = randomOf(4);
  for (let i = 0; i < 100_000; i++) {
    const damaged = bytes.slice();
    const at = i % 2 ? below(bytes.length - 3) : bytes.length - 4 - below(4);
    for (let j = 0; j < 4; j++) damaged[at + j] = below(256);
    if (damaged.every((byte, j) => byte === bytes[j])) continue;
    expect(() => decode(damaged)).toThrow(RangeError);
  }
});

test("bytes that are a part of a larger buffer are read from their place", () => {
  const larger = new Uint8Array(bytes.length + 20).fill(7);
  larger.set(bytes, 9);
  expect(decode(larger.subarray(9, 9 + bytes.length))).toEqual(decode(bytes));
});

test("something after the points is refused, even with the right checksum", () => {
  const content = bytes.slice(0, -4);
  expect(decode(forge(content))).toEqual(decode(bytes));
  expect(() => decode(forge(Uint8Array.of(...content, 0)))).toThrow(RangeError);
});

/** The start of a track made on purpose: its first bytes, then how many points it tells. */
function start(size: number, unit = 2 * GPS.lat.error) {
  const bits = new Bits();
  tell(bits, 1, 1);
  tell(bits, size, 1024);
  const head = bytes.slice(0, HEAD);
  new DataView(head.buffer).setFloat32(2, unit, true);
  return Uint8Array.of(...head, ...bits.end(), 0, 0, 0, 0);
}

test("more points than the bytes can hold are refused before any work", () => {
  expect(() => decode(forge(start(1e9)))).toThrow("1000000000 rows");
  expect(() => decode(forge(start(0)))).toThrow("a list of 0");
});

test.each([0, -1, 1e-30, NaN])("a unit of %d is refused when it is read", (unit) => {
  expect(() => decode(forge(start(1, unit)))).toThrow("lat by");
});

test("a number that never ends is refused at once", () => {
  const endless = [
    ...Array.from({ length: 200 }, () => 255),
    ...Array.from({ length: 200 }, () => 0),
  ];
  expect(() => decode(forge(Uint8Array.of(...bytes.slice(0, HEAD), ...endless)))).toThrow(
    "damaged",
  );
});

test("a small file never makes a large track", () => {
  for (const fill of [0, 0x55, 0xaa, 0xff]) {
    const content = new Uint8Array(100_000).fill(fill);
    content.set(encode([[place]]).slice(0, HEAD + 2));
    try {
      expect(decode(forge(content)).flat().length).toBeLessThanOrEqual(400_000);
    } catch (error) {
      expect(error).toBeInstanceOf(RangeError);
    }
  }
});
