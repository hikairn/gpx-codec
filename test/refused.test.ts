import { expect, test } from "vitest";
import { checksumOf } from "../src/checksum.ts";
import { decode, encode, type Point } from "../src/index.ts";
import { randomOf } from "./helpers/random.ts";
import { walk } from "./helpers/walk.ts";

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
  ["a time out of any calendar", [{ ...place, time: 9e15 }]],
])("%s is not written", (_, track) => {
  expect(() => encode(track as Point[])).toThrow(RangeError);
});

test.each([-1, 10, 1.5, NaN])("%d decimals are refused", (decimals) => {
  expect(() => encode([place], { place: decimals })).toThrow(RangeError);
  expect(() => encode([place], { height: decimals })).toThrow(RangeError);
});

const bytes = encode(walk(60));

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
  new DataView(forged.buffer).setUint32(content.length, checksumOf(content));
  return forged;
}

test("a newer version is refused", () => {
  const newer = bytes.slice(0, -4);
  newer[0] = 2;
  expect(() => decode(forge(newer))).toThrow("newer version");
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
      content = Uint8Array.from({ length: 2 + below(300) }, () =>
        next() < 0.5 ? usual : below(256),
      );
      content[0] = 1;
    }
    let points: Point[];
    try {
      points = decode(forge(content));
    } catch (error) {
      expect(error).toBeInstanceOf(RangeError);
      continue;
    }
    // Neither too many of them, nor any that `encode` would refuse.
    expect(points.length).toBeLessThanOrEqual(4 * content.length);
    expect(() => encode(points)).not.toThrow();
  }
});

test("a small file never makes a large track", () => {
  for (const fill of [0, 0x55, 0xaa, 0xff]) {
    const content = new Uint8Array(100_000).fill(fill);
    content.set(encode([place]).slice(0, 4));
    try {
      expect(decode(forge(content)).length).toBeLessThanOrEqual(400_000);
    } catch (error) {
      expect(error).toBeInstanceOf(RangeError);
    }
  }
});
