import { Bits } from "./bits.ts";
import { Column, type About } from "./column.ts";
import { FARTHEST } from "./guess.ts";
import { countOf, print, wayOf, type Way } from "./ways.ts";

/** Stands for a number that left the text. */
export const HOLE = "\0";
/**
 * An attribute or an element that holds just a number or a time. A name starts after a space or a
 * <, so a hole always has the name that its number had.
 */
const NUMBER =
  /(?<=[<\s])([\w:.-]+)(="|>)(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?|-?\d+(?:\.\d+)?)(?=["<Z+-])/g;
const HOLES = /(?<=[<\s])([\w:.-]+)(?:="|>)\0/g;

const greatestDivisor = (a: number, b: number): number => (b ? greatestDivisor(b, a % b) : a);

/**
 * Codes the numbers in the order of the text. Times and heights come after the place, so the
 * distance is known.
 */
function* follow(
  bits: Bits,
  rest: string,
  abouts?: Map<string, About>,
  counts?: number[],
): Generator<[count: number, way: Way]> {
  const columns = new Map<string, Column>();
  let i = 0;
  for (const [, name] of rest.matchAll(HOLES)) {
    let column = columns.get(name);
    if (!column) columns.set(name, (column = new Column(bits, abouts?.get(name))));
    const [y, x] = [columns.get("lat")?.move ?? 0, columns.get("lon")?.move ?? 0];
    const distance = name === "lat" || name === "lon" ? 1 : Math.max(1, Math.sqrt(y * y + x * x));
    yield [column.code(bits, counts?.[i++] ?? 0, distance), column.about];
  }
}

/**
 * Takes the numbers out of a text that has no hole yet. Those that could not be printed again to
 * the last digit stay in it.
 */
export function split(text: string): { rest: string; numbers: Uint8Array<ArrayBuffer> } {
  const texts = new Map<string, string[]>();
  for (const [, name, , number] of text.matchAll(NUMBER)) {
    const column = texts.get(name);
    if (column) column.push(number);
    else texts.set(name, [number]);
  }
  const ways = new Map(Array.from(texts, ([name, column]) => [name, wayOf(column)]));

  const abouts = new Map<string, About>();
  const counts: number[] = [];
  const rest = text.replace(NUMBER, (all, name: string, sign: string, number: string) => {
    const way = ways.get(name)!;
    const count = countOf(number, way);
    const about = abouts.get(name);
    if (
      !Number.isSafeInteger(count) ||
      Math.abs(count - (about?.first ?? count)) > FARTHEST ||
      print(count, way) !== number
    )
      return all;
    if (about) about.step = greatestDivisor(about.step, Math.abs(count - about.first));
    else abouts.set(name, { ...way, first: count, step: 0 });
    counts.push(count);
    return name + sign + HOLE;
  });
  for (const about of abouts.values()) about.step ||= 1;

  const bits = new Bits();
  for (const _ of follow(bits, rest, abouts, counts));
  return { rest, numbers: bits.end() };
}

/** Puts the numbers back in their holes. */
export function join(rest: string, numbers: Uint8Array): string {
  const found = follow(new Bits(numbers), rest);
  return rest.replaceAll(HOLE, () => {
    const { value } = found.next();
    if (!value) throw new RangeError("This text has more holes than numbers.");
    return print(...(value as [number, Way]));
  });
}
