# Format, version 1

| Bytes    | What                                                             |
| -------- | ---------------------------------------------------------------- |
| 1        | Version, 1                                                       |
| the rest | The points, as bits, the most significant bit of each byte first |
| 4        | CRC-32 of all the bytes before, the least significant byte first |

The bits end with zeros up to a whole byte.

All the calculations are those of doubles, in the order that is given here.

## Whole numbers

The largest errors are whole numbers of millimeters. Each value is multiplied by the first number,
then divided by the second one, and rounded to the closest whole number, up when two are as close.
Reading does the opposite, and brings what is beyond the limit back to it.

| Value              | Times      | Divided by               | Limit        |
| ------------------ | ---------- | ------------------------ | ------------ |
| latitude, degrees  | 79,000,000 | the error of the places  | 90           |
| longitude, degrees | 79,000,000 | the error of the places  | 180          |
| height, meters     | 500        | the error of the heights | 1,000,000    |
| time, milliseconds | 1          | 1000                     | 8.64 × 10^15 |

## How a number is written

A guess holds two numbers: the number that it expects, 0 at first, and its usual error.

1. **Guess.** The expected number, plus a half, is rounded down.
2. **Write the error.** 0, -1, 1, -2, 2 become 0, 1, 2, 3, 4. The first drawer has as many places as
   the usual error, rounded up to a power of two, and one place at least. Each next drawer has as
   many places as all those before it together. A one is written for each drawer that is passed,
   then a zero, then the place in the drawer.
3. **Learn.** The miss is how far the number is from the expected one, before any rounding. The
   usual error goes a quarter of the way towards the size of the miss, and the expected number goes
   half of the way towards the number.

A number that is told once has a guess of its own, whose usual error is given below between
brackets.

## What is written

1. The number of points (1024), the largest error of the places (500), then that of the heights
   (250).
2. For the latitude, the longitude, the height and the time, in this order: 0 when no point has it,
   1 when all do and 2 when some do (1), then the step (1), which is 1 when no point has it. All the
   numbers of the column are whole steps away from the first one.
3. For each point, its latitude, longitude, height and time, without those that no point has. When
   only some points have it, a one comes before it, and a zero stands for a missing one.

The first number of a column is told once (2^26). The next ones are told by how many steps they
moved from the one before. Each column has one guess for these moves, whose usual error is 1 at
first.
