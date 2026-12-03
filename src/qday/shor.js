// Exact classical simulation of the output distribution of Shor's period-finding
// circuit: t counting qubits in superposition, modular exponentiation into the work
// register, inverse QFT on the counting register, then measurement.
export const gcd = (a, b) => { while (b) [a, b] = [b, a % b]; return a; };
export function modpow(b, e, m) {
  let r = 1; b %= m;
  while (e > 0) { if (e & 1) r = (r * b) % m; b = (b * b) % m; e >>= 1; }
  return r;
}

export function shorDistribution(N, a) {
  const n = Math.ceil(Math.log2(N + 1));
  const t = Math.ceil(Math.log2(N * N));
  const Q = 1 << t;
  const groups = new Map();
  for (let x = 0; x < Q; x++) {
    const w = modpow(a, x, N);
    if (!groups.has(w)) groups.set(w, []);
    groups.get(w).push(x);
  }
  const P = new Float64Array(Q);
  const cos = new Float64Array(Q), sin = new Float64Array(Q);
  for (let k = 0; k < Q; k++) { cos[k] = Math.cos((2 * Math.PI * k) / Q); sin[k] = Math.sin((2 * Math.PI * k) / Q); }
  for (const xs of groups.values()) {
    for (let y = 0; y < Q; y++) {
      let re = 0, im = 0;
      for (const x of xs) { const k = (x * y) % Q; re += cos[k]; im += sin[k]; }
      P[y] += (re * re + im * im) / (Q * Q);
    }
  }
  let r = 1; while (modpow(a, r, N) !== 1) r++;
  return { n, t, Q, P, trueR: r };
}

export function sample(P) {
  let u = Math.random(), acc = 0;
  for (let i = 0; i < P.length; i++) { acc += P[i]; if (u <= acc) return i; }
  return P.length - 1;
}

// Continued-fraction expansion of y/Q; returns the convergent denominators < N.
export function convergents(y, Q, N) {
  const out = [];
  let num = y, den = Q, h1 = 1, h2 = 0, k1 = 0, k2 = 1;
  while (den !== 0) {
    const a = Math.floor(num / den);
    [num, den] = [den, num - a * den];
    const h = a * h1 + h2, k = a * k1 + k2;
    if (k >= N) break;
    out.push({ p: h, q: k });
    h2 = h1; h1 = h; k2 = k1; k1 = k;
  }
  return out;
}

export function periodFromMeasurement(y, Q, N, a) {
  if (y === 0) return { r: null, conv: [] };
  const conv = convergents(y, Q, N);
  for (const { q } of conv) {
    for (let m = 1; q > 0 && q * m < N; m++) {
      if (modpow(a, q * m, N) === 1) return { r: q * m, conv };
    }
  }
  return { r: null, conv };
}
