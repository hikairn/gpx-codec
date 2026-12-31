# Format, version 1

A compressed file is a gzip file, so its checksum tells when it is damaged. It holds:

| Bytes     | What                                                                       |
| --------- | -------------------------------------------------------------------------- |
| 1         | Version: 0 for a file kept as it is, which follows, or 1 for what is below |
| 4         | Size of the numbers, the most significant byte first                       |
| that size | The numbers, as bits, the most significant bit of each byte first          |
| the rest  | The text without its numbers, compressed as raw deflate                    |

Each byte of the file is read as one character, so the encoding of the file does not matter. A file
that has a zero byte is kept as it is.

## Text

A number or a date that is alone in an attribute (`lat="46.39"`) or that starts an element
(`<ele>1900.5`) leaves the text, and a zero byte takes its place. The name of the attribute or of
the element is the name of its column. A number that could not be printed again to the last digit
stays in the text.

## Columns

The numbers follow each other in the order of the text. The first time that a name is met, the
column is told: what its numbers stand for, their digits, how they are printed, the digits that are
printed, the step between them, and the first number in two halves of 26 bits. See
`assembly/ways.ts` for the ways to print.

Each next number is told by how many steps it moved from the one before.

## How a number is written

1. **Guess.** A number is expected at the fading mean of the last ones, which moves by a quarter
   towards each new one.
2. **Write the error.** 0, -1, 1, -2, 2 become 0, 1, 2, 3, 4. The first drawer has as many places as
   the fading mean of the errors, rounded up to a power of two. Each next drawer has as many places
   as all those before it together. One bit for each drawer that is passed, a zero, then the place
   in the drawer.
3. **Learn.** Both means move by a quarter towards what was found.

Times, heights and all but `lat` and `lon` have two such guesses: one for the move itself, and one
for the move divided by the distance from the last place. The one with the smaller usual error
guesses, and both learn.
