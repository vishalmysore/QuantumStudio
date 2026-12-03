// BigInt number theory helpers shared by the RSA, DH and Shor demos.
export function randBig(bits) {
  const bytes = Math.ceil(bits / 8);
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  let x = 0n;
  for (const v of a) x = (x << 8n) | BigInt(v);
  x &= (1n << BigInt(bits)) - 1n;
  return x | (1n << BigInt(bits - 1)) | 1n;
}

export function modPow(b, e, m) {
  let r = 1n;
  b %= m;
  while (e > 0n) {
    if (e & 1n) r = (r * b) % m;
    b = (b * b) % m;
    e >>= 1n;
  }
  return r;
}

export function bgcd(a, b) {
  while (b) [a, b] = [b, a % b];
  return a;
}

const SMALL = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n];
export function isProbablePrime(n) {
  if (n < 2n) return false;
  for (const p of SMALL) {
    if (n === p) return true;
    if (n % p === 0n) return false;
  }
  let d = n - 1n, s = 0;
  while ((d & 1n) === 0n) { d >>= 1n; s++; }
  outer: for (const a of SMALL) {
    let x = modPow(a, d, n);
    if (x === 1n || x === n - 1n) continue;
    for (let i = 1; i < s; i++) {
      x = (x * x) % n;
      if (x === n - 1n) continue outer;
    }
    return false;
  }
  return true;
}

export function randPrime(bits) {
  for (;;) {
    const p = randBig(bits);
    if (isProbablePrime(p)) return p;
  }
}

// Brent's variant of Pollard's rho: the classical attacker for the toy RSA keys.
export function pollardRho(n) {
  if (n % 2n === 0n) return 2n;
  for (let c = 1n; ; c++) {
    const f = (v) => (v * v + c) % n;
    let y = 2n, x = 2n, g = 1n, q = 1n, r = 1, ys = 2n;
    const m = 128;
    do {
      x = y;
      for (let i = 0; i < r; i++) y = f(y);
      let k = 0;
      while (k < r && g === 1n) {
        ys = y;
        const lim = Math.min(m, r - k);
        for (let i = 0; i < lim; i++) {
          y = f(y);
          q = (q * (x > y ? x - y : y - x)) % n;
        }
        g = bgcd(q, n);
        k += m;
      }
      r *= 2;
    } while (g === 1n);
    if (g === n) {
      do {
        ys = f(ys);
        g = bgcd(x > ys ? x - ys : ys - x, n);
      } while (g === 1n);
    }
    if (g !== n) return g;
  }
}

// Baby-step giant-step discrete log: g^x = h (mod p), x < order.
export function bsgs(g, h, p, order) {
  const m = BigInt(Math.ceil(Math.sqrt(Number(order))));
  const table = new Map();
  let e = 1n;
  for (let j = 0n; j < m; j++) {
    if (!table.has(e)) table.set(e, j);
    e = (e * g) % p;
  }
  const factor = modPow(modPow(g, m, p), p - 2n, p);
  let y = h;
  for (let i = 0n; i <= m; i++) {
    const j = table.get(y);
    if (j !== undefined) return i * m + j;
    y = (y * factor) % p;
  }
  return null;
}

export function bigToBytes(x, len) {
  const out = new Uint8Array(len);
  for (let i = len - 1; i >= 0; i--) { out[i] = Number(x & 0xffn); x >>= 8n; }
  return out;
}

export const hex = (u8, max = 64) => {
  const s = Array.from(u8.slice(0, max), (b) => b.toString(16).padStart(2, '0')).join('');
  return u8.length > max ? s + '…' : s;
};
