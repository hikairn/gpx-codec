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

/** Meters in a degree at the equator and at the poles, where it is longest. */
const [ALONG, ACROSS] = [111_320, 111_694];

/** Whether two tracks have the same parts and points, within some errors in meters. */
export const areClose = (one: Point[][], other: Point[][], place = 0.5, height = 0.25) =>
  one.length === other.length &&
  one.every((points, i) => arePointsClose(points, other[i], place, height));

function arePointsClose(points: Point[], track: Point[], place: number, height: number) {
  // Doubles are not exact, the less so when they are large.
  const isNear = (a: number | undefined, b: number | undefined, most: number) =>
    a === undefined || b === undefined ? a === b : Math.abs(a - b) <= most + Math.abs(b) * 2 ** -50;
  return (
    points.length === track.length &&
    points.every(({ lat, lon, ele, time, accuracy, heart }, i) => {
      const point = track[i];
      const north = (lat - point.lat) * ACROSS;
      const east = (lon - point.lon) * ALONG * Math.cos((lat * Math.PI) / 180);
      return (
        north * north + east * east <= place * place &&
        isNear(ele, point.ele, height) &&
        isNear(time, point.time, 500) &&
        isNear(accuracy, point.accuracy, 0.5) &&
        isNear(heart, point.heart, 0.5)
      );
    })
  );
}
