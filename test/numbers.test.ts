import { expect, test } from "vitest";
import { join, split } from "../src/text.ts";
import { bytesOf, countBack } from "./helpers/bytes.ts";
import { randomOf } from "./helpers/random.ts";

/** Furthest that a number may be from the first one of its column. */
const FARTHEST = 2 ** 50;
const element = (name: string, value: number | string) => `<${name}>${value}</${name}>`;

test("the largest numbers and distances come back", () => {
  const extremes = [0, 1, -1, 2, FARTHEST, -FARTHEST, FARTHEST - 1, 1 - FARTHEST];
  for (const value of extremes)
    for (const next of extremes)
      for (const place of [0, 1, 3, FARTHEST]) {
        const near = [value, value, value].map((ele) => element("lat", 0) + element("ele", ele));
        const file = [element("ele", 0), ...near, element("lat", place), element("ele", next)];
        expect(countBack(bytesOf(file.join("")))).not.toBeNull();
      }
});

test("numbers just within reach leave the text, and those beyond stay", () => {
  const rest = (value: number) => countBack(bytesOf(element("a", 0) + element("a", value)));
  expect([rest(FARTHEST), rest(-FARTHEST)]).toEqual([2, 2]);
  expect([rest(FARTHEST + 1), rest(-FARTHEST - 1)]).toEqual([1, 1]);
});

test("steady numbers take one bit each", () => {
  const file = Array.from({ length: 8000 }, (_, i) => element("a", 5 * i)).join("");
  expect(split(bytesOf(file)).numbers.length).toBeLessThan(1010);
});

/** A column of numbers that are all printed in one way. */
const printed = (print: (value: number) => string, size = 20_000) => {
  const { next } = randomOf(3);
  return bytesOf(
    Array.from({ length: size }, () => element("a", print((next() - 0.5) * 360))).join(""),
  );
};
/** All the digits of a double, as Garmin prints them. */
const inFull = (value: number) => value.toFixed(50).replace(/\.?0+$/, "");
const turn = (value: number) => (Math.round(value * 1e7) * 180) / 2 ** 31;

test.each<[string, (value: number) => string]>([
  // Doubles of a column have as many bits after the point when they are about as large.
  ["the shortest double", (value) => String(100 + value / 90)],
  ["a double in full", (value) => inFull(100 + value / 90)],
  ["7 decimals times 1e-7", (value) => String(Math.round(value * 1e7) * 1e-7)],
  ["a height in 32 bits", (value) => String(Math.fround(Math.round(value * 10) / 10))],
  ["a height in 32 bits, in full", (value) => inFull(Math.fround(Math.round(value * 10) / 10))],
  ["a 2^31th of a half turn", (value) => String(turn(value))],
  ["a 2^31th of a half turn, in full", (value) => inFull(turn(value))],
  ["15 digits", (value) => String(Number(turn(value).toPrecision(15)))],
])("%s: nearly all leave the text, and come back", (_, print) => {
  expect(countBack(printed(print))).toBeGreaterThan(19_900);
});

test("every day of 400 years, and the first and last ones, leave the text and come back", () => {
  const days = Array.from(
    { length: 146_097 },
    (_, i) => new Date(Date.UTC(1800, 0, 1 + i, 23, 59)),
  );
  const dates = [...days.map((day) => day.toISOString()), "0100-01-01T00:00:00Z"];
  for (const date of ["0104-02-29T12:00:00Z", "0400-12-31T12:00:00Z", "9999-12-31T23:59:59Z"])
    dates.push(date.replace("Z", ".000Z"));
  // The only one without thousandths stays.
  const file = dates.map((date) => element("a", date)).join("");
  expect(countBack(bytesOf(file))).toBe(dates.length - 1);
});

test("places near the equator leave the text in any print", () => {
  for (const print of [String, inFull])
    for (const value of [(i: number) => i * 1e-7, (i: number) => (i * 180) / 2 ** 31]) {
      const all = Array.from({ length: 2000 }, (_, i) => print(value(i - 1000)));
      const kept = all.filter((text) => !text.includes("e"));
      expect(countBack(bytesOf(all.map((text) => element("lat", text)).join("")))).toBe(
        kept.length,
      );
    }
});

test("numbers that follow each other as closely as they can come back", () => {
  expect(countBack(bytesOf(`${"<a>1".repeat(1000)}<`))).toBe(1000);
});

test("as many numbers as a large file has come back", () => {
  expect(countBack(bytesOf("<a>1".repeat(8_200_000)))).toBe(8_199_999);
});

test("heights that follow the distance take less room than when they do not", () => {
  const { next } = randomOf(5);
  const steps = Array.from({ length: 4000 }, () => (next() < 0.5 ? 1 : 40));
  const sizeOf = (climbs: number[]) => {
    let [lat, ele] = [46, 1900];
    const file = steps.map((step, i) => {
      lat += step * 1e-4;
      ele += climbs[i] / 10;
      return element("lat", lat.toFixed(4)) + element("ele", ele.toFixed(1));
    });
    return split(bytesOf(file.join(""))).numbers.length;
  };
  // The same climbs, at other places.
  expect(sizeOf(steps)).toBeLessThan(0.9 * sizeOf(steps.toReversed()));
});

test("numbers that never end are refused", () => {
  expect(() => join(Uint8Array.of(0x20, 0x61, 0x3e, 0), new Uint8Array(1000).fill(255))).toThrow(
    "damaged",
  );
});
