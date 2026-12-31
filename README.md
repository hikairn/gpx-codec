<h1 align="center">gpx-codec</h1>

<p align="center"><strong>Makes the points of a GPX track very small, to store them.</strong></p>

<p align="center">
  <a href="https://github.com/hikairn/gpx-codec/actions/workflows/check.yml"><img src="https://img.shields.io/github/actions/workflow/status/hikairn/gpx-codec/check.yml?label=Check&logo=githubactions&logoColor=white" alt="Check status"></a>
  <a href="https://github.com/hikairn/gpx-codec/releases/latest"><img src="https://img.shields.io/github/v/release/hikairn/gpx-codec?label=Release&logo=github&logoColor=white" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue" alt="License: MIT"></a>
</p>

---

A point takes about 2 bytes, with its place, its height and its time. Places are right within 50 cm,
heights within 25 cm, and times to the second, which is finer than a GPS. A simulated walk of 4,000
points, or five and a half hours, takes 5.2 KB. As a GPX file, it takes 421 KB, and 53 KB with gzip.

It is made for a database or a phone, where room is scarce. It has no dependency, and takes a few
milliseconds.

## Use it

npm only installs packages from the address of a release when the project allows it, so add this
line to its `.npmrc`:

```ini
allow-remote=root
```

Then install the [version](https://github.com/hikairn/gpx-codec/releases) that you want:

```sh
npm install https://github.com/hikairn/gpx-codec/releases/download/v1.0.0/gpx-codec.tgz
```

```ts
import { decode, encode } from "gpx-codec";

const bytes = encode([
  [
    { lat: 46.3962, lon: 8.0494, ele: 1900.4, time: Date.UTC(2026, 6, 14, 6) },
    { lat: 46.39625, lon: 8.04945, ele: 1901, time: Date.UTC(2026, 6, 14, 6, 0, 4) },
  ],
]);
const track = decode(bytes);
```

A track is a list of parts, as in a GPX file: a pause or a lost signal ends one and starts the next.
Each point has a place, and can have a height, a time, the accuracy of the GPS in meters and a heart
rate. What some points do not have can be left out.

To choose how fine it is, give the largest errors that you accept, in meters:

```ts
encode(track, { place: 2, height: 1 });
```

They can go from a millimeter to a kilometer. The bytes hold them, so `decode` needs nothing else.

It leaves the rest of a GPX file aside, such as its name.

## What it refuses

`encode` and `decode` throw a `RangeError` when something cannot be right, such as a latitude of 95
degrees, a missing longitude or a part without points.

`decode` also refuses bytes that were damaged or cut, as they end with a checksum. A small file made
on purpose cannot make a huge track, because a point takes 2 bits at least: a file never gives more
than 4 points for each of its bytes.

## How it works

Each value becomes a whole number, and each number is expected to move like the last ones did. Only
the error is written, with about as many bits as the last errors needed. [FORMAT.md](FORMAT.md)
describes each bit.

## Work on it

```sh
npm install
npm test
```

The tests make up tracks to break the codec, for 5 seconds on your computer and for 5 minutes before
each release. On GitHub, they also run in the engines of Chrome, Firefox and Safari. Tracks kept
from each version of the format check that it can still be read.

To publish, change the version in `package.json`, then push a tag such as `v1.0.1`.

## License

[MIT](LICENSE)
