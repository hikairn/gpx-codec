import { HOLE, join, split } from "./text.ts";

type Bytes = Uint8Array<ArrayBuffer>;

/**
 * First byte of what gzip holds: the file as it is, or its numbers in columns and the text without
 * them.
 */
const [WHOLE, COLUMNS] = [0, 1];
/** The version, then the size of the numbers in 4 bytes. */
const HEAD = 5;

const through = async (
  bytes: Blob,
  stream: CompressionStream | DecompressionStream,
): Promise<Bytes> =>
  new Uint8Array(await new Response(bytes.stream().pipeThrough(stream)).arrayBuffer());

/** One character for each byte, so that nothing is lost whatever the encoding. */
const textOf = (bytes: Bytes) => new TextDecoder("utf-16le").decode(Uint16Array.from(bytes));
function bytesOf(text: string): Bytes {
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = text.charCodeAt(i);
  return bytes;
}

async function contentOf(file: Bytes): Promise<Blob> {
  const text = textOf(file);
  if (text.includes(HOLE)) return new Blob([Uint8Array.of(WHOLE), file]);
  const { rest, numbers } = split(text);
  const head = new DataView(new ArrayBuffer(HEAD));
  head.setUint8(0, COLUMNS);
  head.setUint32(1, numbers.length);
  // The text repeats itself so much that compressing it a second time, with the whole, still makes
  // it smaller.
  return new Blob([
    head,
    numbers,
    await through(new Blob([bytesOf(rest)]), new CompressionStream("deflate-raw")),
  ]);
}

/**
 * Makes a GPX file small. Any other file is accepted too, but does not gain more than with gzip.
 */
export async function compress(file: Bytes): Promise<Bytes> {
  return through(await contentOf(file), new CompressionStream("gzip"));
}

/** Gives back the file that was compressed, the same to the last byte. Fails when it is damaged. */
export async function decompress(compressed: Bytes): Promise<Bytes> {
  const content = await through(new Blob([compressed]), new DecompressionStream("gzip"));
  if (content[0] === WHOLE) return content.subarray(1);
  if (content[0] !== COLUMNS)
    throw new Error("This file was not made by gpx-codec, or by a newer version of it.");
  const end = HEAD + new DataView(content.buffer).getUint32(1);
  const rest = await through(
    new Blob([content.subarray(end)]),
    new DecompressionStream("deflate-raw"),
  );
  return bytesOf(join(textOf(rest), content.subarray(HEAD, end)));
}
