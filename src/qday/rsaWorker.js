import { randPrime, pollardRho } from './cmath.js';

// Generates toy RSA moduli of growing size and factors each one classically.
self.onmessage = (e) => {
  const { sizes } = e.data;
  for (const bits of sizes) {
    const p = randPrime(bits / 2);
    let q;
    do { q = randPrime(bits / 2); } while (q === p);
    const n = p * q;
    const t0 = performance.now();
    const f = pollardRho(n);
    const ms = performance.now() - t0;
    self.postMessage({ bits, n: n.toString(), p: f.toString(), q: (n / f).toString(), ms });
  }
  self.postMessage({ done: true });
};
