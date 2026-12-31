import { readFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { compress, decompress } from "../src/index.ts";

/** Tries files of yours: `npm run try -- *.gpx`. */
const total = { file: 0, gzip: 0, small: 0 };
const row = (name: string, { file, gzip, small }: typeof total) =>
  console.log(
    `${name}: ${file} bytes, ${gzip} with gzip, ${small} here`,
    `(${(file / small).toFixed(1)} times smaller)`,
  );
for (const path of process.argv.slice(2)) {
  const file = new Uint8Array(await readFile(path));
  const small = await compress(file);
  if (Buffer.compare(await decompress(small), file))
    throw new Error(
      `${path} does not come back. Please tell us: https://github.com/hikairn/gpx-codec/issues`,
    );
  const sizes = {
    file: file.length,
    gzip: gzipSync(file, { level: 9 }).length,
    small: small.length,
  };
  row(path, sizes);
  for (const key of ["file", "gzip", "small"] as const) total[key] += sizes[key];
}
row("All", total);
