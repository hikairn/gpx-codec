import { compress, decompress } from "../../src/index.ts";

export const bytesOf = (text: string) => new TextEncoder().encode(text);
export const same = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((byte, i) => byte === b[i]);
/** Whether a file comes back the same to the last byte. */
export const comesBack = async (file: Uint8Array<ArrayBuffer>) =>
  same(await decompress(await compress(file)), file);
