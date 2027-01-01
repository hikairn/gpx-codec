# Format, version 1

| Bytes            | What                                                              |
| ---------------- | ----------------------------------------------------------------- |
| 1                | Version, 1                                                        |
| 1                | Number of fields                                                  |
| 4 for each field | Its unit, as a float of 32 bits, the least significant byte first |
| the rest         | The rows, as bits, the most significant bit of each byte first    |
| 4                | CRC-32 of all the bytes before, the least significant byte first  |

The names of the fields, their limits and those that are optional are not in the file. The reader
gives them, in the same order. It can have more of them than the file, whose rows are then without
the last ones.

The bits end with zeros up to a whole byte.

All the calculations are those of doubles, in the order that is given here, but for the units.

## Whole numbers

The unit of a field is twice its largest error, or the closest smaller float. Each value is divided
by it, and rounded to the closest whole number, up when two are as close. Reading multiplies by the
unit, and brings what is beyond a limit back to it. The whole numbers of the limits are between
-2^51 and 2^51.

## How a number is written

This is a variant of adaptive exponential-Golomb coding. The groups of numbers, called drawers here,
have 1, 1, 2, 4 and 8 times the places of the first one, where the usual code has 1, 2, 4 and 8.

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

1. The number of parts (1), then the number of rows of each part (1024).
2. For each field: 0 when no row has it, 1 when all do and 2 when some do (1), then the step (1),
   which is 1 when no row has it. All the numbers of the field are whole steps away from the first
   one.
3. For each row, its values in the same order, without the fields that no row has. When only some
   rows have a value, a one comes before it, and a zero stands for a missing one.

The parts follow each other without a mark, and the fields go on from one to the next.

The first number of a field is told once (2^26). The next ones are told by how many steps they moved
from the one before. Each field has one guess for these moves, whose usual error is 1 at first.
