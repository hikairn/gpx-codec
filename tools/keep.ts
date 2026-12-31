import { writeFile } from "node:fs/promises";
import { compress } from "../src/index.ts";
import { bytesOf } from "../test/helpers/bytes.ts";
import { MAKERS } from "../test/helpers/makers.ts";

/**
 * Makes `test/kept/v1.json`: files that this version must be able to read for ever. Only run it for
 * a new version of the format, and keep the files of the old one beside the new ones.
 */
const kept: Record<string, { sum: string; file: string }> = {};
for (const [name, { make }] of Object.entries(MAKERS)) {
  const file = bytesOf(make(40));
  kept[name] = {
    sum: Buffer.from(await crypto.subtle.digest("SHA-256", file)).toString("hex"),
    file: Buffer.from(await compress(file)).toString("base64"),
  };
}
await writeFile(
  new URL("../test/kept/v1.json", import.meta.url),
  `${JSON.stringify(kept, null, 2)}\n`,
);
