import { expect, test } from "vitest";
import { decompress } from "../src/index.ts";
import { join, split } from "../src/text.ts";
import kept from "./kept/v1.json" with { type: "json" };

/**
 * Files that version 1 made. They must open for ever: if one of these tests fails, the format
 * changed and needs a new version.
 */
const FILES = Object.entries(kept);
const bytesOf = (text: string) => Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));
const hex = (bytes: ArrayBuffer) =>
  Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");

test.each(FILES)("%s: a file of version 1 still opens", async (_, { sum, file }) => {
  expect(hex(await crypto.subtle.digest("SHA-256", await decompress(bytesOf(file))))).toBe(sum);
});

test.each(FILES)("%s: its numbers are still written in the same way", async (_, { file }) => {
  const content = new Uint8Array(
    await new Response(
      new Blob([bytesOf(file)]).stream().pipeThrough(new DecompressionStream("gzip")),
    ).arrayBuffer(),
  );
  const size = new DataView(content.buffer).getUint32(1);
  const text = Array.from(await decompress(bytesOf(file)), (byte) =>
    String.fromCharCode(byte),
  ).join("");
  const { rest, numbers } = split(text);
  expect(numbers).toEqual(content.slice(5, 5 + size));
  expect(join(rest, numbers)).toBe(text);
});
