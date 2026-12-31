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

test("a file larger than what is accepted is refused, and one of that very size opens", async () => {
  const { length } = bytesOf(MAKERS.Strava.make(40));
  expect((await decompress(compressed, length)).length).toBe(length);
  await expect(decompress(compressed, length - 1)).rejects.toThrow(RangeError);
  const whole = await compress(new Uint8Array(1000));
  expect((await decompress(whole, 1000)).length).toBe(1000);
  await expect(decompress(whole, 999)).rejects.toThrow(RangeError);
});

test("a tiny file that holds gigabytes is stopped at the limit", async () => {
  const gzip = async (bytes: Uint8Array<ArrayBuffer>[], format: CompressionFormat) =>
    new Uint8Array(
      await new Response(
        new Blob(bytes).stream().pipeThrough(new CompressionStream(format)),
      ).arrayBuffer(),
    );
  const rest = await gzip([new Uint8Array(3e8).fill(0x20)], "deflate-raw");
  const bomb = await gzip([Uint8Array.of(1, 0, 0, 0, 0), rest], "gzip");
  expect(bomb.length).toBeLessThan(10_000);
  await expect(decompress(bomb, 1e6)).rejects.toThrow("larger");
});
