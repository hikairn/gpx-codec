# Format, version 1

| Bytes    | What                                                             |
| -------- | ---------------------------------------------------------------- |
| 1        | Version, 1                                                       |
| the rest | The points, as bits, the most significant bit of each byte first |
| 4        | CRC-32 of all the bytes before, the most significant byte first  |

The bits end with zeros up to a whole byte.

## Whole numbers

Places and heights are multiplied by ten for each decimal that is kept, times are divided by 1000,
and all are rounded.

## How a number is written

A guess holds two numbers: the move that it expects, 0 at first, and its usual error.

1. **Guess.** The expected number is the expected move times the scale, plus a half, rounded down,
   and kept between -2^50 and 2^50. The scale is 1 unless told otherwise.
2. **Write the error.** 0, -1, 1, -2, 2 become 0, 1, 2, 3, 4. The first drawer has as many places as
   the usual error times the scale, rounded up to a power of two. Each next drawer has as many
   places as all those before it together. A one is written for each drawer that is passed, then a
   zero, then the place in the drawer.
3. **Learn.** The number is divided by the scale. The usual error goes a quarter of the way towards
   how far that is from the expected move, then the expected move a quarter of the way towards it.

A number that is told once has a guess of its own, whose usual error is given below between
brackets.

## What is written

1. The number of points (1024), the decimals of the places (6), then those of the heights (1).
2. For the latitude, the longitude, the height and the time, in this order: 0 when no point has it,
   1 when all do and 2 when some do (1), then the step (1). All the numbers of the column are whole
   steps away from the first one.
3. For each point, its latitude, longitude, height and time, without those that no point has. When
   only some points have it, a one comes before it, and a zero stands for a missing one.

The first number of a column is told once (2^26). The next ones are told by how many steps they
moved from the one before.

Each column has two guesses, whose usual errors are 1 at first. The first one has a scale of 1. The
scale of the second one is the distance from the last point: the square root of the sum of the
squares of the moves of the latitude and of the longitude, in steps, and 1 at least. For the
latitude and the longitude themselves, it is 1. The second guess writes the number when its usual
error times the scale is smaller than the usual error of the first one. Otherwise, the first guess
does. Both learn from each number.
