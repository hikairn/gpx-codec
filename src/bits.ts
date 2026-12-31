/** Writes bits, or reads those of `from`. The same code does both, so they always agree. */
export class Bits {
  private readonly bytes: number[] = [];
  private readonly from?: Uint8Array;
  private held = 0;
  private count = 0;
  private at = 0;

  constructor(from?: Uint8Array) {
    this.from = from;
  }

  /** How many bits there are to read. */
  get left() {
    return this.from ? this.count + 8 * (this.from.length - this.at) : Infinity;
  }

  /** Writes a bit and gives it back, or reads one whatever is given. */
  bit(value: boolean): boolean {
    if (this.from) {
      if (!this.count) {
        if (this.at === this.from.length) throw new RangeError("These points are damaged.");
        this.held = this.from[this.at++];
        this.count = 8;
      }
      return ((this.held >> --this.count) & 1) === 1;
    }
    this.held = (this.held << 1) | Number(value);
    if (++this.count === 8) {
      this.bytes.push(this.held);
      this.held = this.count = 0;
    }
    return value;
  }

  /** All that was written, with zeros up to a whole byte. */
  end(): Uint8Array<ArrayBuffer> {
    while (this.count) this.bit(false);
    return Uint8Array.from(this.bytes);
  }
}
