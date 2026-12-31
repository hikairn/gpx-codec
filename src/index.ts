import { type Bytes, HOLE, join, split } from "./text.ts";

/**
 * First byte of what gzip holds: the file as it is, or its numbers in columns and the text without
 * them.
 */
const [WHOLE, COLUMNS] = [0, 1];
/** The version, then the size of the numbers in 4 bytes. */
const HEAD = 5;
/** Room for what is told of the columns, even in a small file. */
const MORE = 2 ** 16;

const TOO_LARGE = "This file is larger than what is accepted.";

/** What a stream makes of some bytes. Stops when that is larger than `most`. */
async function through(
  bytes: Blob,
  stream: CompressionStream | DecompressionStream,
  most = Infinity,
): Promise<Bytes> {
  let size = 0;
  const count = new TransformStream<Bytes, Bytes>({
    transform(part, out) {
      size += part.length;
      if (size > most) throw new RangeError(TOO_LARGE);
      out.enqueue(part);
    },
  });
  const made = bytes.stream().pipeThrough(stream).pipeThrough(count);
  return new Uint8Array(await new Response(made).arrayBuffer());
}

async function contentOf(file: Bytes): Promise<Blob> {
  if (file.includes(HOLE)) return new Blob([Uint8Array.of(WHOLE), file]);
  const { rest, numbers } = split(file);
  const head = new DataView(new ArrayBuffer(HEAD));
  head.setUint8(0, COLUMNS);
  head.setUint32(1, numbers.length);
  // The text repeats itself so much that compressing it a second time, with the whole, still makes
  // it smaller.
  return new Blob([
    head,
    numbers,
    await through(new Blob([rest]), new CompressionStream("deflate-raw")),
  ]);
}

/**
 * Makes a GPX file small. Any other file is accepted too, but does not gain more than with gzip.
 */
export async function compress(file: Bytes): Promise<Bytes> {
  return through(await contentOf(file), new CompressionStream("gzip"));
}

/**
 * Gives back the file that was compressed, the same to the last byte. Fails when it is damaged, or
 * larger than `most` bytes. A tiny file made on purpose can hold gigabytes, so give a limit for
 * files that come from strangers.
 */
export async function decompress(compressed: Bytes, most = Infinity): Promise<Bytes> {
  // The numbers never take much more room than in the text.
  const inside = 2 * most + MORE;
  const content = await through(new Blob([compressed]), new DecompressionStream("gzip"), inside);
  if (content[0] === WHOLE) {
    if (content.length > most + 1) throw new RangeError(TOO_LARGE);
    return content.slice(1);
  }
  if (content[0] !== COLUMNS)
    throw new Error("This file was not made by gpx-codec, or by a newer version of it.");
  const end = HEAD + new DataView(content.buffer).getUint32(1);
  const rest = await through(
    new Blob([content.subarray(end)]),
    new DecompressionStream("deflate-raw"),
    most,
  );
  return join(rest, content.subarray(HEAD, end), most);
}
