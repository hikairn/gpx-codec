import { expect, test } from "vitest";
import { checksumOf } from "../src/checksum.ts";
import { decode, encode } from "../src/index.ts";
import kept from "./kept/v1.json" with { type: "json" };

const bytesOf = (text: string) => Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));

/**
 * Tracks that version 1 made. They must open for ever: if one of these tests fails, the format
 * changed and needs a new version.
 */
test.each(kept)("$name: a track of version 1 still opens, and is written the same", (track) => {
  const { points, decimals, bytes } = track;
  expect(decode(bytesOf(bytes))).toEqual(points);
  expect(encode(points, decimals)).toEqual(bytesOf(bytes));
});

test("the checksum is the one that everyone knows as CRC-32", () => {
  expect(checksumOf(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
});
