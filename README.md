<h1 align="center">gpx-codec</h1>

<p align="center"><strong>Makes any GPX file small, and gives back the same file to the last byte.</strong></p>

<p align="center">
  <a href="https://github.com/hikairn/gpx-codec/actions/workflows/check.yml"><img src="https://img.shields.io/github/actions/workflow/status/hikairn/gpx-codec/check.yml?label=Check&logo=githubactions&logoColor=white" alt="Check status"></a>
  <a href="https://github.com/hikairn/gpx-codec/releases/latest"><img src="https://img.shields.io/github/v/release/hikairn/gpx-codec?label=Release&logo=github&logoColor=white" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue" alt="License: MIT"></a>
</p>

---

| Whole files, bytes for each point | GPX | gzip | Brotli, slowest | gpx-codec |
|---|---|---|---|---|
| 35 walks recorded each second | 123 | 8.5 | 5.8 | **2.8** |
| 12 pages of OpenStreetMap traces | 104 | 9.1 | 4.6 | **2.2** |
| 197 files of many makers, often tiny | 130 | 14.7 | 9.9 | **7.2** |

- **Nothing is lost**: places, times, heights, heart rate, names, spaces and line ends.
- **Any GPX file**, with the ways of Garmin, Strava, Suunto, Android and others to print their numbers. Any other file comes back too, but does not gain more than with gzip.
- **Damaged files are refused**, thanks to the checksum of gzip.
- **No dependency**, and a few kilobytes of code. It runs in Node 24 or later, and in browsers that have `CompressionStream` with `deflate-raw`.

Numbers with 15 decimals of noise, as some software makes, come back exactly but gain less.

## Use it

```sh
npm install https://github.com/hikairn/gpx-codec/releases/latest/download/gpx-codec.tgz
```

```ts
import { compress, decompress } from "gpx-codec";

const small = await compress(new Uint8Array(await file.arrayBuffer()));
const same = await decompress(small);
```

## How it works

The numbers leave the text and go into columns, one for each name. In a column, each number is expected at the mean of the last ones, and only the error is written, with about as many bits as the last errors needed. The text that is left repeats itself at each point, so it almost vanishes. [FORMAT.md](FORMAT.md) says it all.

## Work on it

```sh
npm install
npm test
npm run try -- your/files/*.gpx   # sizes, and checks that they come back
```

The tests make files up to break the codec, for 5 seconds here and for minutes before each release. They also run in the engines of Chrome, Firefox and Safari, and open files kept from each version of the format.

To publish, change the version in `package.json`, then push a tag such as `v1.0.1`.

## License

[MIT](LICENSE)
