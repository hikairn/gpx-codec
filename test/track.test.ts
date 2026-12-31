import { expect, test } from "vitest";
import { decode, encode, type Point } from "../src/index.ts";
import { areClose, walk } from "./helpers/walk.ts";

test("a walk comes back within 50 cm, 25 cm of height and half a second, and is small", () => {
  const track = [walk(4000)];
  const bytes = encode(track);
  expect(areClose(decode(bytes), track)).toBe(true);
  expect(bytes.length).toBeLessThan(5500);
});

test.each([
  [0.001, 0.001, 20_000],
  [0.1, 0.05, 8500],
  [2, 1, 4200],
  [1000, 1000, 3000],
])("within %d m, and %d m of height", (place, height, most) => {
  const track = [walk(4000)];
  const bytes = encode(track, { place, height });
  expect(areClose(decode(bytes), track, place, height)).toBe(true);
  expect(bytes.length).toBeLessThan(most);
});

test("what comes back gives the same bytes again, so nothing drifts", () => {
  for (const errors of [{}, { place: 0.333, height: 0.007 }, { place: 77.7, height: 9 }]) {
    const bytes = encode([walk(500)], errors);
    expect(encode(decode(bytes), errors)).toEqual(bytes);
  }
});

/** A walk with what a watch adds. */
const withBody = (points: Point[]) =>
  points.map((point, i) => ({
    ...point,
    accuracy: 3.2 + (i % 4),
    heart: Math.round(120 + 20 * Math.sin(i / 50)),
  }));

test("the parts of a track stay apart", () => {
  const points = walk(1000);
  const track = [points.slice(0, 1), points.slice(1, 400), points.slice(600)];
  expect(decode(encode(track)).map(({ length }) => length)).toEqual([1, 399, 400]);
  expect(areClose(decode(encode(track)), track)).toBe(true);
});

test("a heart rate takes half a byte for each point at most", () => {
  const points = walk(4000);
  const more = encode([withBody(points)]).length - encode([points]).length;
  expect(more).toBeLessThan(4000);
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
  ["accuracy and heart rate", withBody(walk(300))],
  [
    "some heart rates",
    withBody(walk(300)).map(({ heart, ...rest }, i) => (i % 5 ? { ...rest, heart } : rest)),
  ],
])("%s", (_, track) => {
  expect(areClose(decode(encode([track])), [track])).toBe(true);
});

test("heights in steps take less room than others", () => {
  const steps = (size: number) =>
    encode([walk(2000).map((point) => ({ ...point, ele: Math.round(point.ele! / size) * size }))], {
      height: 0.05,
    });
  expect(steps(0.5).length).toBeLessThan(steps(0.1).length - 200);
});

test("the poles and the 180th meridian stay in reach for any error", () => {
  const edges = [
    { lat: 90, lon: 180 },
    { lat: -90, lon: -180 },
  ];
  for (let place = 0.001; place <= 1000; place *= 1.37) {
    const points = decode(encode([edges], { place })).flat();
    expect(points.every(({ lat, lon }) => Math.abs(lat) <= 90 && Math.abs(lon) <= 180)).toBe(true);
  }
});
