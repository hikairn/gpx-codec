import code from "./code.ts";

export type Bytes = Uint8Array<ArrayBuffer>;

/** What `assembly/index.ts` exports. Places in the memory are in bytes. */
interface Exports extends WebAssembly.Exports {
  memory: WebAssembly.Memory;
  open(length: number): number;
  openNumbers(length: number): number;
  split(): void;
  join(most: number): void;
  made: WebAssembly.Global<"i32">;
  size: WebAssembly.Global<"i32">;
  numbers: WebAssembly.Global<"i32">;
  numbersSize: WebAssembly.Global<"i32">;
}

/** Stands for a number that left the text. */
export const HOLE = 0;

let compiled: WebAssembly.Module | undefined;
/** The compiled code with a memory of its own, which goes away with it. */
function start() {
  compiled ??= new WebAssembly.Module(
    Uint8Array.from(atob(code), (letter) => letter.charCodeAt(0)),
  );
  const exports = new WebAssembly.Instance(compiled).exports as Exports;
  return {
    exports,
    put: (bytes: Bytes, at: number) => new Uint8Array(exports.memory.buffer).set(bytes, at >>> 0),
    take: (at: WebAssembly.Global<"i32">, size: WebAssembly.Global<"i32">): Bytes =>
      new Uint8Array(exports.memory.buffer as ArrayBuffer, at.value >>> 0, size.value).slice(),
  };
}

/**
 * Takes the numbers out of a text that has no hole yet. Those that could not be printed again to
 * the last digit stay in it.
 */
export function split(text: Bytes): { rest: Bytes; numbers: Bytes } {
  const { exports, put, take } = start();
  put(text, exports.open(text.length));
  exports.split();
  return {
    rest: take(exports.made, exports.size),
    numbers: take(exports.numbers, exports.numbersSize),
  };
}

/** Puts the numbers back in their holes, for a text of so many bytes at most. */
export function join(rest: Bytes, numbers: Bytes, most = Infinity): Bytes {
  const { exports, put, take } = start();
  put(rest, exports.open(rest.length));
  put(numbers, exports.openNumbers(numbers.length));
  try {
    exports.join(most);
  } catch (cause) {
    throw new RangeError("These numbers are damaged, or make too large a file.", { cause });
  }
  return take(exports.made, exports.size);
}
