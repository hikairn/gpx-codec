/**
 * How the numbers of a column were printed. With it, a whole number is enough to find the very same
 * text again.
 */
export interface Way {
  /** What the whole number stands for: see `VALUES`. */
  value: number;
  /** Decimals of the value, or bits after the point for a double. */
  digits: number;
  /** How the value is printed: see `PRINTS`. */
  print: number;
  /** Digits that are printed. */
  length: number;
}

const powers = (base: (exponent: number) => string | bigint) =>
  Array.from({ length: 53 }, (_, exponent) => Number(base(exponent)));
const TEN = powers((exponent) => `1e${exponent}`);
const TENTH = powers((exponent) => `1e-${exponent}`);
const TWO = powers((exponent) => 1n << BigInt(exponent));
/** Garmin counts places in 2^31ths of a half turn. */
const HALF_TURN = 180 / 2 ** 31;

/** What a whole number may stand for, and the way back. */
const VALUES: [
  read: (count: number, digits: number) => number,
  count: (value: number, digits: number) => number,
][] = [
  [(count, digits) => count / TEN[digits], (value, digits) => value * TEN[digits]],
  // Android multiplies by 1e-7, which is not the same to the last digit.
  [(count, digits) => count * TENTH[digits], (value, digits) => value * TEN[digits]],
  // Many devices keep heights in 32 bits.
  [(count, digits) => Math.fround(count / TEN[digits]), (value, digits) => value * TEN[digits]],
  [(count) => count * HALF_TURN, (value) => value / HALF_TURN],
  [(count, digits) => count / TWO[digits], (value, digits) => value * TWO[digits]],
];
const [DECIMAL, PRODUCT, SINGLE, TURN, DOUBLE, DATE] = [0, 1, 2, 3, 4, 5];

const trim = (text: string) => (text.includes(".") ? text.replace(/\.?0+$/, "") : text);
const PRINTS: ((value: number, length: number) => string)[] = [
  (value) => String(value),
  (value, length) => value.toFixed(length),
  (value, length) => trim(value.toFixed(length)),
  (value, length) => trim(value.toPrecision(length)),
];
const [SHORTEST, FIXED, TRIMMED, PRECISE] = [0, 1, 2, 3];

/** Length of a date up to its seconds, as in 2026-07-14T08:30:00. */
const SECONDS = 19;

/** The whole number that may stand for a text. Only `print` tells if it really does. */
export function countOf(text: string, { value, digits }: Way): number {
  if (value !== DATE) return Math.round(VALUES[value][1](Number(text), digits));
  const seconds = Date.parse(`${text.slice(0, SECONDS)}Z`) / 1000;
  return seconds * TEN[digits] + Number(text.slice(SECONDS + 1).padEnd(digits, "0"));
}

export function print(count: number, { value, digits, print: way, length }: Way): string {
  if (value !== DATE) return PRINTS[way](VALUES[value][0](count, digits), length);
  const seconds = Math.floor(count / TEN[digits]);
  const date = new Date(seconds * 1000);
  if (Number.isNaN(date.getTime())) return "";
  return (
    date.toISOString().slice(0, SECONDS) +
    (digits ? `.${String(count - seconds * TEN[digits]).padStart(digits, "0")}` : "")
  );
}

/** All the ways worth a try, from those that make the smallest numbers. */
function* waysFor(texts: string[]): Generator<Way> {
  const lengths = [...new Set(texts.map((text) => text.split(".")[1]?.length ?? 0))].sort(
    (a, b) => a - b,
  );
  const longest = lengths.at(-1)!;
  if (texts[0].includes("T")) {
    for (const digits of lengths) yield { value: DATE, digits, print: SHORTEST, length: 0 };
    return;
  }
  // More decimals than this do not fit in a number.
  const most = 13;
  for (const digits of lengths)
    if (digits <= most) yield { value: DECIMAL, digits, print: FIXED, length: digits };
  if (longest <= most) yield { value: DECIMAL, digits: longest, print: TRIMMED, length: longest };
  if (longest <= 6) return;

  const whole = Math.ceil(
    Math.log2(Math.max(1, ...texts.map((text) => Math.abs(Number(text)))) + 1),
  );
  const values = Array.from({ length: 9 }, (_, digits) => [
    [PRODUCT, digits],
    [SINGLE, digits],
  ]).flat();
  for (const [value, digits] of [...values, [TURN, 0], [DOUBLE, Math.max(0, 53 - whole)]])
    for (const [way, length] of [
      [SHORTEST, 0],
      [TRIMMED, Math.min(longest, 100)],
      [PRECISE, 15],
      [PRECISE, 17],
    ])
      yield { value, digits, print: way, length };
}

/** The way that finds most of these texts again. */
export function wayOf(texts: string[]): Way {
  const some = texts.filter((_, i) => i % Math.ceil(texts.length / 200) === 0);
  let best: Way = { value: DECIMAL, digits: 0, print: SHORTEST, length: 0 };
  let most = 0;
  for (const way of waysFor(some)) {
    const fits = (text: string) => print(countOf(text, way), way) === text;
    // Most ways fail at once: a few numbers tell.
    if (some.length > 20 && !some.slice(0, 10).some(fits)) continue;
    const found = some.filter(fits).length;
    if (found > most) [most, best] = [found, way];
    if (found === some.length) break;
  }
  return best;
}
