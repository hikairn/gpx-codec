import { expect, test } from "vitest";
import { compress } from "../src/index.ts";
import { bytesOf, comesBack } from "./helpers/bytes.ts";
import { MAKERS } from "./helpers/makers.ts";
import { randomOf } from "./helpers/random.ts";

const POINTS = 1000;
test.each(Object.entries(MAKERS))(
  "%s: the same file comes back, and it was small",
  async (_, { make, bytes }) => {
    const file = bytesOf(make(POINTS));
    expect(await comesBack(file)).toBe(true);
    expect((await compress(file)).length / POINTS).toBeLessThan(bytes);
  },
);

test.each([0, 1, 2, 19, 20, 21, 199, 200, 201])(
  "a file of %i points comes back",
  async (points) => {
    for (const { make } of Object.values(MAKERS))
      expect(await comesBack(bytesOf(make(points)))).toBe(true);
  },
);

const strava = MAKERS.Strava.make(100);
const points = (print: (i: number) => string) =>
  [
    "<gpx><trk><trkseg>",
    Array.from({ length: 300 }, (_, i) => print(i)).join("\n"),
    "</trkseg></trk></gpx>",
  ].join("");
/** Numbers and dates that a program should not print. */
const NUMBERS = [
  "-0",
  "-0.0",
  "00046.10",
  "1e5",
  "+4",
  ".5",
  "5.",
  "NaN",
  "",
  "99999999999999999999.1",
];
const DATES = [
  "2026-02-30T10:00:00Z",
  "2026-13-45T99:99:99Z",
  "0000-01-01T00:00:00Z",
  "9999-12-31T23:59:60Z",
  "2026-01-01T10:00:00.123456789Z",
  "yesterday",
];
const ODD: Record<string, Uint8Array<ArrayBuffer>> = {
  "nothing at all": new Uint8Array(),
  "a single byte": bytesOf("a"),
  "all the bytes": Uint8Array.from({ length: 4096 }, (_, i) => i ^ (i >> 8)),
  "only zeros": new Uint8Array(1000),
  "a text that is not a GPX file": bytesOf("Good morning. ".repeat(50)),
  "a GPX file that has a zero byte": bytesOf(`${strava}\0`),
  "a GPX file that was cut": bytesOf(strava).slice(0, 3001),
  "a GPX file in UTF-16": new Uint8Array(
    Uint16Array.from(`\ufeff${strava}`, (letter) => letter.charCodeAt(0)).buffer,
  ),
  "a GPX file in Latin 1": Uint8Array.from(strava.replace(/[^\0-\xff]/g, "?"), (letter) =>
    letter.charCodeAt(0),
  ),
  "names in many languages": bytesOf(
    `${strava}<name>\u5c71 \u0413\u043e\u0440\u0430 \u062c\u0628\u0644 \u{1f3d4}</name>`,
  ),
  "single quotes": bytesOf(strava.replaceAll('"', "'")),
  "poles and the 180th meridian": bytesOf(
    points((i) => {
      const [lat, lon] = [90, 180].map((most) =>
        (i % 2 ? most - i * 1e-6 : i * 1e-6 - most).toFixed(6),
      );
      return `<trkpt lat="${lat}" lon="${lon}"/>`;
    }),
  ),
  "numbers that are not quite numbers": bytesOf(
    points((i) => `<trkpt lat="${NUMBERS[i % NUMBERS.length]}" lon="${"9".repeat(i % 40)}"/>`),
  ),
  "dates that do not exist": bytesOf(points((i) => `<time>${DATES[i % DATES.length]}</time>`)),
  "a walk that jumps everywhere": bytesOf(
    points((i) => {
      const time = new Date(((i * 48271) % 4000) * 1e9).toISOString();
      const [lat, lon] = [((i * 7919) % 180) - 90, ((i * 104729) % 360) - 180];
      return `<trkpt lat="${lat}.5" lon="${lon}.25"><time>${time}</time></trkpt>`;
    }),
  ),
  "a height or a time that is sometimes missing": bytesOf(
    points((i) => {
      const second = String(i % 60).padStart(2, "0");
      const height = i % 3 ? `<ele>${i}</ele>` : "<ele/>";
      const time = i % 5 ? `<time>2026-01-01T10:00:${second}Z</time>` : "";
      return `<trkpt lat="46.${1000 + i}" lon="8.${1000 + i}">${height}${time}</trkpt>`;
    }),
  ),
  "names that JavaScript uses itself": bytesOf(
    points(
      (i) => `<constructor>${i}</constructor><__proto__>${i}</__proto__><toString>${i}</toString>`,
    ),
  ),
};
test.each(Object.entries(ODD))("%s: the same bytes come back", async (_, file) => {
  expect(await comesBack(file)).toBe(true);
});

test("a file with random bytes changed comes back", async () => {
  const { below } = randomOf(7);
  const file = bytesOf(MAKERS["Garmin Connect"].make(60));
  for (let i = 0; i < 150; i++) {
    const changed = file.slice(0, 2000 + below(file.length - 2000));
    for (let j = 0; j <= below(30); j++) changed[below(changed.length)] = below(256);
    expect(await comesBack(changed)).toBe(true);
  }
});
