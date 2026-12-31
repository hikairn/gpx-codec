import { randomOf } from "./random.ts";

/**
 * Points of a walk of the size asked: latitude, longitude, height in meters, and time in
 * milliseconds.
 */
function walk(points: number, seed = 1) {
  const { next } = randomOf(seed);
  const noise = () => next() + next() + next() - 1.5;
  let [lat, lon, height, time, way] = [46.3962, 8.0494, 1900, Date.UTC(2026, 6, 14, 6), 1];
  return Array.from({ length: points }, () => {
    way += noise() * 0.2;
    lat += Math.cos(way) * 5e-5 + noise() * 5e-6;
    lon += Math.sin(way) * 7e-5 + noise() * 7e-6;
    height += noise();
    time += 4000 + Math.floor(next() * 3) * 1000;
    return { lat, lon, height, time };
  });
}
type Place = ReturnType<typeof walk>[number];

/** The exact decimals of a number that a computer holds. */
const exact = (value: number) => value.toFixed(40).replace(/\.?0+$/, "");
/** Fifteen decimals, without the zeros at the end. */
const short = (value: number) => value.toFixed(15).replace(/0+$/, "");
const date = (time: number) => `${new Date(time).toISOString().slice(0, 19)}Z`;
const turn = (degrees: number) => (Math.round((degrees * 2 ** 31) / 180) * 180) / 2 ** 31;
const single = (value: number) => Math.fround(Math.round(value * 5) / 5);
/** A point of a track, from numbers that are already printed. */
export const point = (lat: string, lon: string, height: string, time: string, more = "") =>
  `<trkpt lat="${lat}" lon="${lon}"><ele>${height}</ele><time>${time}</time>${more}</trkpt>`;
const file = (creator: string, line: string, points: string[]) =>
  [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<gpx creator="${creator}" version="1.1" xmlns="http://www.topografix.com/GPX/1/1">`,
    "<metadata><time>2026-07-14T06:00:00Z</time></metadata>",
    "<trk><name>For\u00eat d'Aletsch \u26f0\ufe0f</name><trkseg>",
    ...points,
    "</trkseg></trk>",
    "</gpx>",
    "",
  ].join(line);

const garmin = ({ lat, lon, height, time }: Place, i: number) =>
  [
    `<trkpt lat="${exact(turn(lat))}" lon="${exact(turn(lon))}">`,
    `  <ele>${exact(single(height))}</ele>`,
    `  <time>${new Date(time).toISOString()}</time>`,
    `  <extensions><ns3:TrackPointExtension><ns3:hr>${120 + (i % 9)}</ns3:hr>` +
      `<ns3:cad>${50 + (i % 4)}</ns3:cad></ns3:TrackPointExtension></extensions>`,
    "</trkpt>",
  ].join("\n");

/** A walk as each maker prints it, and the most bytes that a point may take. */
export const MAKERS: Record<string, { bytes: number; make: (points: number) => string }> = {
  "Garmin Connect": { bytes: 7.5, make: (n) => file("Garmin Connect", "\n", walk(n).map(garmin)) },
  "Garmin, 15 decimals": {
    bytes: 6,
    make: (n) =>
      file(
        "Garmin Desktop App",
        "\r\n",
        walk(n).map(({ lat, lon, height, time }) =>
          point(short(turn(lat)), short(turn(lon)), height.toFixed(2), date(time)),
        ),
      ),
  },
  Strava: {
    bytes: 5,
    make: (n) =>
      file(
        "StravaGPX",
        "\n",
        walk(n).map(
          ({ lat, lon, height, time }) =>
            ` <trkpt lat="${lat.toFixed(7)}" lon="${lon.toFixed(7)}">\n` +
            `  <ele>${height.toFixed(1)}</ele>\n  <time>${date(time)}</time>\n </trkpt>`,
        ),
      ),
  },
  "Android, multiplied by 1e-7": {
    bytes: 6,
    make: (n) =>
      file(
        "GPSLogger",
        "",
        walk(n).map(({ lat, lon, height, time }) =>
          point(
            `${Math.round(lat * 1e7) * 1e-7}`,
            `${Math.round(lon * 1e7) * 1e-7}`,
            `${Math.round(height * 10) / 10}`,
            new Date(time).toISOString(),
            `<speed>${Math.fround(1.2 + (n % 7) / 100)}</speed>`,
          ),
        ),
      ),
  },
  "OsmAnd, zeros left out": {
    bytes: 5,
    make: (n) =>
      file(
        "OsmAnd",
        "\n",
        walk(n).map(({ lat, lon, height, time }) =>
          point(
            `${Number(lat.toFixed(7))}`,
            `${Number(lon.toFixed(7))}`,
            `${Number(height.toFixed(1))}`,
            date(time),
          ),
        ),
      ),
  },
  "Doubles in full": {
    bytes: 18,
    make: (n) =>
      file(
        "Some script",
        "\n",
        walk(n).map(
          ({ lat, lon, height }) => `<trkpt lat="${lat}" lon="${lon}"><ele>${height}</ele></trkpt>`,
        ),
      ),
  },
  "Longitude first, no time": {
    bytes: 3,
    make: (n) =>
      file(
        "Old software",
        "\n",
        walk(n).map(({ lat, lon }) => `<rtept lon="${lon.toFixed(5)}" lat="${lat.toFixed(5)}"/>`),
      ),
  },
  "Time of another country, thousandths": {
    bytes: 6,
    make: (n) =>
      file(
        "Suunto",
        "\n",
        walk(n).map(({ lat, lon, height, time }, i) =>
          point(
            lat.toFixed(6),
            lon.toFixed(6),
            `${Math.round(height)}`,
            `${new Date(time + ((i * 37) % 1000)).toISOString().slice(0, -1)}+02:00`,
          ),
        ),
      ),
  },
};
