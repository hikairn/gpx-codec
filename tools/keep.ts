import { writeFile } from "node:fs/promises";
import { decode, encode, type Decimals, type Point } from "../src/index.ts";
import { walk } from "../test/helpers/walk.ts";

/**
 * Makes `test/kept/v1.json`: tracks that this version must be able to read for ever. Only run it
 * for a new version of the format, and keep the tracks of the old one beside the new ones.
 */
const TRACKS: [name: string, points: Point[], decimals?: Decimals][] = [
  ["A walk", walk(40)],
  ["Places only, with 5 decimals", walk(40).map(({ lat, lon }) => ({ lat, lon })), { place: 5 }],
  ["Some heights", walk(40).map(({ ele, ...rest }, i) => (i % 3 ? { ...rest, ele } : rest))],
  ["Far apart", [0, 90, -90, 45].map((lat, i) => ({ lat, lon: 180 - 120 * i, time: i * 1e12 }))],
];
const kept = TRACKS.map(([name, points, decimals = {}]) => {
  const bytes = encode(points, decimals);
  return { name, decimals, points: decode(bytes), bytes: Buffer.from(bytes).toString("base64") };
});
await writeFile(
  new URL("../test/kept/v1.json", import.meta.url),
  `${JSON.stringify(kept, null, 2)}\n`,
);
