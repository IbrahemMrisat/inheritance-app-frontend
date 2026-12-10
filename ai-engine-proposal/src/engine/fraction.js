// Exact rational arithmetic on BigInt. No floating point anywhere in a share.

const gcd = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };
export const lcm = (a, b) => (a / gcd(a, b)) * b;

export class Fr {
  constructor(n, d = 1n) {
    n = BigInt(n); d = BigInt(d);
    if (d === 0n) throw new Error('zero denominator');
    if (d < 0n) { n = -n; d = -d; }
    const g = gcd(n, d) || 1n;
    this.n = n / g; this.d = d / g;
  }
  static of(x) {
    if (x instanceof Fr) return x;
    if (typeof x === 'string') { const [n, d = '1'] = x.split('/'); return new Fr(n.trim(), d.trim()); }
    return new Fr(x);
  }
  add(o) { o = Fr.of(o); return new Fr(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o) { o = Fr.of(o); return new Fr(this.n * o.d - o.n * this.d, this.d * o.d); }
  mul(o) { o = Fr.of(o); return new Fr(this.n * o.n, this.d * o.d); }
  div(o) { o = Fr.of(o); if (o.n === 0n) throw new Error('division by zero'); return new Fr(this.n * o.d, this.d * o.n); }
  cmp(o) { o = Fr.of(o); const l = this.n * o.d, r = o.n * this.d; return l < r ? -1 : l > r ? 1 : 0; }
  eq(o) { return this.cmp(o) === 0; }
  isZero() { return this.n === 0n; }
  toString() { return this.d === 1n ? `${this.n}` : `${this.n}/${this.d}`; }
  toPercent(digits = 2) {
    // exact rounding (half-up) without floats
    const scale = 10n ** BigInt(digits);
    const num = this.n * 100n * scale;
    let q = num / this.d; const r = num % this.d;
    if (r * 2n >= this.d) q += 1n;
    const s = q.toString().padStart(digits + 1, '0');
    return digits ? `${s.slice(0, -digits)}.${s.slice(-digits)}` : s;
  }
}

export const ZERO = new Fr(0);
export const ONE = new Fr(1);
export const sum = (arr) => arr.reduce((a, b) => a.add(b), ZERO);
