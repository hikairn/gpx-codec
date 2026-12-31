import { expect, test } from "vitest";
import { compress, decompress } from "../src/index.ts";
import { bytesOf } from "./helpers/bytes.ts";
import { MAKERS } from "./helpers/makers.ts";

/** Gzip starts with 10 bytes that say little of what it holds. */
const HEAD = 10;
const compressed = await compress(bytesOf(MAKERS.Strava.make(40)));

test("a file with one wrong bit is refused, whichever it is", async () => {
  for (let i = HEAD; i < compressed.length; i++) {
    const damaged = compressed.slice();
    damaged[i] ^= 1 << (i % 8);
    await expect(decompress(damaged), `byte ${i}`).rejects.toThrow();
  }
});

test("a file that was cut is refused", async () => {
  for (const size of [0, 5, HEAD, compressed.length >> 1, compressed.length - 1])
    await expect(decompress(compressed.slice(0, size)), `${size} bytes`).rejects.toThrow();
});

test("a file of a newer version is refused", async () => {
  const newer = new Response(
    new Blob([Uint8Array.of(2, 0, 0)]).stream().pipeThrough(new CompressionStream("gzip")),
  );
  await expect(decompress(new Uint8Array(await newer.arrayBuffer()))).rejects.toThrow(
    "newer version",
  );
});
