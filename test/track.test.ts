import { expect, test } from "vitest";
import { decode, encode, type Point } from "../src/index.ts";
import { areClose, walk } from "./helpers/walk.ts";

test("a walk comes back within 8 cm, 5 cm of height and half a second, and is small", () => {
  const track = walk(4000);
  const bytes = encode(track);
  expect(areClose(decode(bytes), track)).toBe(true);
  expect(bytes.length).toBeLessThan(9000);
});

test.each([
  [5, 0, 4600],
  [7, 2, 14_000],
  [0, 0, 3300],
  [9, 9, 40_000],
])("with %i decimals for places and %i for heights", (place, height, most) => {
  const track = walk(4000);
  const bytes = encode(track, { place, height });
  expect(areClose(decode(bytes), track, place, height)).toBe(true);
  expect(bytes.length).toBeLessThan(most);
});

test("what comes back gives the same bytes again, so nothing drifts", () => {
  const bytes = encode(walk(500));
  expect(encode(decode(bytes))).toEqual(bytes);
});

const place = { lat: 46.4, lon: 8.05 };
test.each<[string, Point[]]>([
  ["a single point", [place]],
  ["two points", walk(2)],
  ["someone who stands still", Array.from({ length: 1000 }, () => place)],
  ["places only", walk(300).map(({ lat, lon }) => ({ lat, lon }))],
  ["no height", walk(300).map(({ lat, lon, time }) => ({ lat, lon, time }))],
  ["no time", walk(300).map(({ lat, lon, ele }) => ({ lat, lon, ele }))],
  ["some heights", walk(300).map(({ ele, ...rest }, i) => (i % 7 ? { ...rest, ele } : rest))],
  [
    "a single time",
    walk(300).map(({ time, ...rest }, i) => (i === 150 ? { ...rest, time } : rest)),
  ],
  ["the poles", [-90, 90, -90, 90].map((lat) => ({ lat, lon: 0 }))],
  ["the 180th meridian", [180, -180, 179.999999, -179.999999].map((lon) => ({ lat: 0, lon }))],
  ["the equator", walk(900).map((point) => ({ ...point, lat: point.lat - 46.3962 }))],
  ["the ends of time", [-8.64e15, 0, 8.64e15].map((time) => ({ ...place, time }))],
  ["the bottom of the sea, and space", [-11_000, 1e6, 0, -1e6].map((ele) => ({ ...place, ele }))],
])("%s", (_, track) => {
  expect(areClose(decode(encode(track)), track)).toBe(true);
});

test("heights in steps take less room than others", () => {
  const steps = (size: number) =>
    encode(walk(2000).map((point) => ({ ...point, ele: Math.round(point.ele! / size) * size })));
  expect(steps(0.5).length).toBeLessThan(steps(0.1).length - 200);
});
