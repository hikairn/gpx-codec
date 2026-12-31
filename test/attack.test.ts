import { expect, test } from "vitest";
import { decode, encode, type Point } from "../src/index.ts";
import { randomOf } from "./helpers/random.ts";
import { areClose } from "./helpers/walk.ts";

/**
 * How long to try, in seconds, and which tracks to start with. Checks before a release try for
 * longer: see `publish.yml`.
 */
const SECONDS = Number(import.meta.env.VITE_ATTACK_SECONDS ?? 5);
const SEED = Number(import.meta.env.VITE_ATTACK_SEED ?? 1);

test("no track can be made that does not come back", () => {
  const end = Date.now() + SECONDS * 1000;
  let tracks = 0;
  for (let seed = SEED * 1e6; Date.now() < end; seed++, tracks++) {
    const { next, below, pick } = randomOf(seed);
    const errorOf = () => Math.ceil(10 ** (next() * 6)) / 1000;
    const [place, height, jumps] = [errorOf(), errorOf(), pick([0, 0.01, 0.5, 1])];
    const [reach, gaps] = [10 ** -below(8), pick([0, 0, 0.1, 0.9])];
    let [lat, lon, ele, time] = [0, 0, 0, 0];
    const points = Array.from({ length: 1 + below(200) }, () => {
      const isJump = next() < jumps;
      const move = (last: number, most: number) =>
        isJump
          ? (next() * 2 - 1) * most
          : Math.max(-most, Math.min(most, last + (next() - 0.5) * most * reach));
      [lat, lon, ele, time] = [move(lat, 90), move(lon, 180), move(ele, 1e6), move(time, 8.64e15)];
      const point: Point = { lat, lon };
      if (next() >= gaps) point.ele = ele;
      if (next() >= gaps) point.time = time;
      if (next() >= gaps) point.accuracy = next() * 1e6 * reach;
      if (next() >= gaps) point.heart = 60 + below(120);
      return point;
    });
    const track: Point[][] = [];
    while (points.length) track.push(points.splice(0, 1 + below(150)));
    if (!areClose(decode(encode(track, { place, height })), track, place, height))
      expect.fail(`Track of seed ${seed}`);
  }
  expect(tracks).toBeGreaterThan(100);
});
