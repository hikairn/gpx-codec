import { writeFile } from "node:fs/promises";
import { decode, encode, type Errors, type Point } from "../src/index.ts";
import { walk } from "../test/helpers/walk.ts";

/**
 * Makes `test/kept/v1.json`: tracks that this version must be able to read for ever. Only run it
 * for a new version of the format, and keep the tracks of the old one beside the new ones.
 */
const TRACKS: [name: string, points: Point[], errors?: Errors][] = [
  ["A walk", walk(40)],
  ["Places only, within 2 m", walk(40).map(({ lat, lon }) => ({ lat, lon })), { place: 2 }],
  ["Some heights", walk(40).map(({ ele, ...rest }, i) => (i % 3 ? { ...rest, ele } : rest))],
  ["Standing still", walk(40).map(({ ele, time }) => ({ lat: 46.4, lon: 8.05, ele, time }))],
  ["Far apart", [0, 90, -90, 45].map((lat, i) => ({ lat, lon: 180 - 120 * i, time: i * 1e12 }))],
];
const kept = TRACKS.map(([name, points, errors = {}]) => {
  const bytes = encode(points, errors);
  return { name, errors, points: decode(bytes), bytes: Buffer.from(bytes).toString("base64") };
});
await writeFile(
  new URL("../test/kept/v1.json", import.meta.url),
  `${JSON.stringify(kept, null, 2)}\n`,
);
