import { expect, test } from "vitest";
import { HOLE, join, split } from "../src/text.ts";
import { point } from "./helpers/makers.ts";
import { randomOf } from "./helpers/random.ts";

/**
 * How long to try, in seconds, and which files to start with. Checks before a release try for
 * longer: see `publish.yml`.
 */
const SECONDS = Number(import.meta.env.VITE_ATTACK_SECONDS ?? 5);
const SEED = Number(import.meta.env.VITE_ATTACK_SEED ?? 1);

type Random = ReturnType<typeof randomOf>;
const double = new Float64Array(1);
const inside = new Uint8Array(double.buffer);

const NUMBERS: ((random: Random) => string)[] = [
  ({ below }) => String(below(2) ? below(100) : -below(1e9)),
  ({ next, below }) => ((next() - 0.5) * 10 ** below(16)).toFixed(below(18)),
  ({ next }) => String((next() - 0.5) * 360),
  ({ next }) => String(Math.fround(next() * 9000)),
  ({ next }) =>
    Math.fround(next() * 9000)
      .toFixed(30)
      .replace(/0+$/, ""),
  ({ below }) => String((below(2 ** 31) * 180) / 2 ** 31),
  ({ below }) => String(below(2 ** 31) * 1e-7),
  ({ below }) => {
    do for (let i = 0; i < 8; i++) inside[i] = below(256);
    while (!Number.isFinite(double[0]));
    return String(double[0]);
  },
  ({ below }) => "9".repeat(1 + below(25)) + (below(2) ? `.${"9".repeat(1 + below(25))}` : ""),
  ({ below }) => `${"0".repeat(below(4))}${below(100)}.${"0".repeat(below(6))}`,
  ({ below }) => String(2 ** 53 - below(5)),
  ({ pick }) => pick(["-0", "1e5", ".5", "5.", "+4", "--3", "-", "", "NaN", "1.2.3", "0x10"]),
];
const two = (n: number) => String(n).padStart(2, "0");
const DATES: ((random: Random) => string)[] = [
  ({ below }) => new Date(below(2 ** 31) * 1000).toISOString(),
  ({ below }) => `${new Date(1.7e12 + below(1e7) * 1000).toISOString().slice(0, 19)}Z`,
  ({ below }) => `2026-${two(below(20))}-${two(below(40))}T${two(below(30))}:61:00+02:00`,
  ({ below }) => `2026-01-01T10:00:0${below(10)}.${"123456789".slice(0, 1 + below(9))}Z`,
  () => "0000-01-01T00:00:00Z",
  () => "9999-12-31T23:59:60Z",
];
const NAMES = [
  "lat",
  "lon",
  "ele",
  "time",
  "hr",
  "-y",
  "a.b",
  "a:b",
  "x-1",
  "1",
  "constructor",
  "__proto__",
  "\u00e9",
  "lat lon",
];
const BETWEEN = [
  "",
  " ",
  "\n",
  "\r\n",
  "<",
  ">",
  '"',
  "/",
  "-",
  "Z",
  "5",
  "x>",
  '="',
  "$&",
  "$1",
  "\\0",
  "&#0;",
];

/** Anything that looks a little like a GPX file. */
function mess(random: Random) {
  const { below, pick } = random;
  return Array.from({ length: 1 + below(80) }, () => {
    const [name, value] = [pick(NAMES), pick(below(4) ? NUMBERS : DATES)(random)];
    return (
      pick([
        `<${name}>${value}</${name}>`,
        `<p ${name}="${value}"/>`,
        ` ${name}="${value}" ${name}="${value}"`,
        `${name}>${value}<`,
        `${name}="${value}"`,
        `<${name}>${value}${pick(BETWEEN)}`,
      ]) + pick(BETWEEN)
    );
  }).join("");
}

/** A track with one way to print its numbers, that may jump very far. */
function track(random: Random) {
  const { next, below, pick } = random;
  const [height, date, decimals, jumps, between] = [
    pick(NUMBERS),
    pick(DATES),
    below(16),
    next() < 0.3,
    pick(BETWEEN),
  ];
  let [lat, lon] = [(next() - 0.5) * 180, (next() - 0.5) * 360];
  return Array.from({ length: 20 + below(200) }, () => {
    lat =
      jumps && next() < 0.02
        ? (next() - 0.5) * 10 ** below(15)
        : lat + (next() - 0.5) / 10 ** below(5);
    lon += (next() - 0.5) / 10 ** below(5);
    return point(lat.toFixed(decimals), lon.toFixed(decimals), height(random), date(random));
  }).join(between);
}

test("no file can be made that does not come back", () => {
  const end = Date.now() + SECONDS * 1000;
  let [files, inHoles] = [0, 0];
  for (let seed = SEED * 1e6; Date.now() < end; seed++, files++) {
    const random = randomOf(seed);
    let text = random.next() < 0.4 ? track(random) : mess(random);
    if (random.next() < 0.3) {
      const letters = [...text];
      for (let i = 0; i <= random.below(10); i++)
        letters[random.below(letters.length)] = random.pick(BETWEEN);
      text = letters.join("");
    }
    const { rest, numbers } = split(text);
    if (join(rest, numbers) !== text) expect.fail(`The file of seed ${seed} does not come back.`);
    inHoles += rest.split(HOLE).length - 1;
  }
  console.log(`${files} files with ${inHoles} numbers came back.`);
  // Files whose numbers all stay in the text would prove nothing.
  expect(inHoles).toBeGreaterThan(files * 20);
});
