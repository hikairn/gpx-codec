import { compress, decompress } from "../../src/index.ts";
import { HOLE, join, split } from "../../src/text.ts";

export const bytesOf = (text: string) => new TextEncoder().encode(text);
/** One byte for each letter, as a file can be in any encoding. */
export const latinOf = (text: string) => Uint8Array.from(text, (letter) => letter.charCodeAt(0));
export const same = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((byte, i) => byte === b[i]);
/** Whether a file comes back the same to the last byte. */
export const comesBack = async (file: Uint8Array<ArrayBuffer>) =>
  same(await decompress(await compress(file)), file);
/** How many numbers of a file leave the text and come back to it, or `null` when one is not the same. */
export function countBack(file: Uint8Array<ArrayBuffer>) {
  const { rest, numbers } = split(file);
  return same(join(rest, numbers), file) ? rest.filter((byte) => byte === HOLE).length : null;
}
