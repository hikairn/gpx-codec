import { expect, test } from "vitest";
import { Bits } from "../src/bits.ts";
import { FARTHEST, Guess } from "../src/guess.ts";

/** Writes numbers with their scales, and reads them again. */
function readBack(rows: [value: number, scale: number][]) {
  const [bits, writer] = [new Bits(), new Guess()];
  for (const [value, scale] of rows) writer.code(bits, value, scale);
  const [written, reader] = [new Bits(bits.end()), new Guess()];
  return rows.map(([, scale]) => reader.code(written, NaN, scale));
}

test("the largest numbers and scales come back", () => {
  const extremes = [0, 1, -1, 2, FARTHEST, -FARTHEST, FARTHEST - 1, 1 - FARTHEST];
  const rows = extremes.flatMap((value) =>
    extremes.flatMap((next) =>
      [1, 3, FARTHEST].map((scale): [number, number][] => [
        [value, 1],
        [value, 1],
        [value, 1],
        [next, scale],
      ]),
    ),
  );
  for (const row of rows) expect(readBack(row)).toEqual(row.map(([value]) => value));
});

test("steady numbers take one bit each", () => {
  const [bits, guess] = [new Bits(), new Guess()];
  for (let i = 0; i < 8000; i++) guess.code(bits, 5);
  expect(bits.end().length).toBeLessThan(1010);
});

test("numbers that never end are refused", () => {
  expect(() => new Guess().code(new Bits(new Uint8Array(1000).fill(255)), 0)).toThrow("damaged");
});
