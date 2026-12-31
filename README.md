<h1 align="center">gpx-codec</h1>

<p align="center"><strong>Makes any GPX file small, and gives back the same file to the last byte.</strong></p>

<p align="center">
  <a href="https://github.com/hikairn/gpx-codec/actions/workflows/check.yml"><img src="https://img.shields.io/github/actions/workflow/status/hikairn/gpx-codec/check.yml?label=Check&logo=githubactions&logoColor=white" alt="Check status"></a>
  <a href="https://github.com/hikairn/gpx-codec/releases/latest"><img src="https://img.shields.io/github/v/release/hikairn/gpx-codec?label=Release&logo=github&logoColor=white" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue" alt="License: MIT"></a>
</p>

---

| Whole files, bytes for each point    | GPX | gzip | Brotli, slowest | gpx-codec |
| ------------------------------------ | --- | ---- | --------------- | --------- |
| 35 walks recorded each second        | 123 | 8.5  | 5.8             | **2.8**   |
| 12 pages of OpenStreetMap traces     | 104 | 9.1  | 4.6             | **2.2**   |
| 197 files of many makers, often tiny | 130 | 14.7 | 9.9             | **7.2**   |

The whole file comes back, with its places, times, heights, heart rate, names, spaces and line ends.
The codec knows how Garmin, Strava, Suunto, Android and others print their numbers. It accepts any
other file too, but makes it about as small as gzip does. Numbers with 15 decimals of noise, as some
software writes, come back exactly but gain less.

A damaged file is refused, because gzip keeps a checksum of what it holds. The package has no
dependency. It needs Node 24 or later, or a browser that has `CompressionStream` with `deflate-raw`.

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
import { compress, decompress } from "gpx-codec";

const small = await compress(new Uint8Array(await file.arrayBuffer()));
const same = await decompress(small);
```

A tiny file made on purpose can hold gigabytes. For files that come from strangers, give the largest
size that you accept, as in `decompress(small, 50e6)`.

## How it works

The numbers leave the text and go into columns, one for each name. In a column, each number is
expected at the mean of the last ones, and only the error is written, with about as many bits as the
last errors needed. The text that is left repeats itself at each point, so gzip makes it almost
disappear. [FORMAT.md](FORMAT.md) describes each byte.

A number only leaves the text when the codec can print it again to the last digit, and stays there
otherwise. The same WebAssembly code writes and reads the numbers, so a file made on one device
opens the same on any other. The browser itself does the work of gzip.

## Work on it

```sh
npm install
npm run compile   # after a change in assembly/, which is in AssemblyScript
npm test
npm run try -- your/files/*.gpx   # sizes, and checks that they come back
```

The tests make up files to break the codec, for 5 seconds on your computer and for 5 minutes before
each release. On GitHub, they also run in the engines of Chrome, Firefox and Safari. Files kept from
each version of the format check that it can still be read.

To publish, change the version in `package.json`, then push a tag such as `v1.0.1`.

## License

[MIT](LICENSE)
