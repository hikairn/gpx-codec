/** Random numbers that a seed gives again, so that a track that fails can be made a second time. */
export function randomOf(seed: number) {
  let state = (seed * 7919 + 1) % 2147483647;
  const next = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const below = (n: number) => Math.floor(next() * n);
  return { next, below, pick: <T>(list: readonly T[]): T => list[below(list.length)] };
}
