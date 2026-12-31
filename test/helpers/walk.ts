import type { Point } from "../../src/index.ts";
import { randomOf } from "./random.ts";

/** A walk of so many points, with a point every 4 to 6 seconds, as a GPS tells it. */
export function walk(size: number, seed = 1): Point[] {
  const { next } = randomOf(seed);
  const noise = () => next() + next() + next() - 1.5;
  let [lat, lon, ele, time, way] = [46.3962, 8.0494, 1900, Date.UTC(2026, 6, 14, 6), 1];
  return Array.from({ length: size }, () => {
    way += noise() * 0.2;
    lat += Math.cos(way) * 5e-5 + noise() * 5e-6;
    lon += Math.sin(way) * 7e-5 + noise() * 7e-6;
    ele += noise();
    time += 4000 + Math.floor(next() * 3) * 1000;
    return { lat, lon, ele, time };
  });
}

/** Whether points are those of a track, right within what was asked. */
export function areClose(points: Point[], track: Point[], place = 6, height = 1) {
  const [far, high] = [0.5 * 10 ** -place, 0.5 * 10 ** -height];
  const isNear = (a: number | undefined, b: number | undefined, most: number) =>
    a === undefined || b === undefined
      ? a === b
      : // Doubles are not exact, the less so when they are large.
        Math.abs(a - b) <= most + Math.abs(b) * 2 ** -50;
  return (
    points.length === track.length &&
    points.every(
      ({ lat, lon, ele, time }, i) =>
        isNear(lat, track[i].lat, far) &&
        isNear(lon, track[i].lon, far) &&
        isNear(ele, track[i].ele, high) &&
        isNear(time, track[i].time, 500),
    )
  );
}
