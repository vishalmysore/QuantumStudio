import { shorDistribution, sample, periodFromMeasurement, gcd, modpow } from './shor.js';

const $ = (id) => document.getElementById(id);
let dist = null, lastY = null;

function fillBases() {
  const N = +$('shorN').value;
  const sel = $('shorA');
  sel.innerHTML = '';
  for (let a = 2; a < N; a++) {
    if (gcd(a, N) !== 1) continue;
    const o = document.createElement('option');
    o.value = a; o.textContent = a;
    sel.appendChild(o);
  }
  sel.value = N === 15 ? '7' : sel.options[0].value;
}

function drawHist(P, hi) {
  const c = $('shorHist'), ctx = c.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const W = c.clientWidth, H = c.clientHeight;
  c.width = W * dpr; c.height = H * dpr; ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);
  const max = Math.max(...P);
  const bw = W / P.length;
  for (let y = 0; y < P.length; y++) {
    const h = (P[y] / max) * (H - 18);
    ctx.fillStyle = y === hi ? '#ffcc4d' : '#5aa9ff';
    ctx.fillRect(y * bw, H - 14 - h, Math.max(bw - 0.5, 1), h);
  }
  ctx.fillStyle = '#8b98a9'; ctx.font = '11px system-ui';
  ctx.fillText('0', 2, H - 2);
  ctx.fillText(String(P.length - 1), W - 28, H - 2);
  ctx.fillText('measured value y of the counting register', W / 2 - 110, H - 2);
}

function run() {
  const N = +$('shorN').value, a = +$('shorA').value;
  dist = shorDistribution(N, a);
  const { n, t, Q, P } = dist;
  const fx = Array.from({ length: 16 }, (_, x) => modpow(a, x, N));
  $('shorSteps').innerHTML = `
    <li><b>Registers.</b> ${t} counting qubits (Q = 2<sup>${t}</sup> = ${Q}) + ${n} work qubits = <b>${t + n} qubits</b>.</li>
    <li><b>Superposition.</b> Hadamards put the counting register into all ${Q} values of x at once.</li>
    <li><b>Modular exponentiation.</b> The work register gets ${a}<sup>x</sup> mod ${N}:
      <code>${fx.join(', ')}, …</code> repeats with some period r.</li>
    <li><b>Quantum Fourier transform.</b> Interference turns that hidden period into the peaks below, at multiples of Q/r.</li>`;
  drawHist(P, -1);
  $('shorMeasure').disabled = false;
  $('shorShots').disabled = false;
  $('shorResult').innerHTML = '';
  measure(true);
}

function measure(nonzero = false) {
  const N = +$('shorN').value, a = +$('shorA').value;
  const { Q, P } = dist;
  let y = sample(P);
  for (let i = 0; nonzero && y === 0 && i < 20; i++) y = sample(P); lastY = y;
  drawHist(P, y);
  const { r, conv } = periodFromMeasurement(y, Q, N, a);
  let html = `<p>Measured <b>y = ${y}</b>. y/Q = ${y}/${Q} ≈ ${(y / Q).toFixed(4)}.
    Continued fractions give candidate fractions ${conv.map((c) => `${c.p}/${c.q}`).join(', ') || '—'}.</p>`;
  if (!r) {
    html += `<p class="warn">This shot gave no usable period (y = 0 or an unlucky peak). Shor's algorithm just runs again.</p>`;
  } else if (r % 2 === 1 || modpow(a, r / 2, N) === N - 1) {
    html += `<p class="warn">Period r = ${r}, but ${r % 2 ? 'r is odd' : `${a}^(r/2) ≡ −1 mod ${N}`}. Pick another base a and retry.</p>`;
  } else {
    const h = modpow(a, r / 2, N);
    const p = gcd(h - 1, N), q = gcd(h + 1, N);
    html += `<p>Period <b>r = ${r}</b>. ${a}<sup>${r / 2}</sup> mod ${N} = ${h}.
      gcd(${h} − 1, ${N}) = <b>${p}</b>, gcd(${h} + 1, ${N}) = <b>${q}</b>.</p>
      <p class="big ok">${N} = ${p} × ${q}</p>`;
  }
  $('shorResult').innerHTML = html;
}

function shots() {
  const N = +$('shorN').value, a = +$('shorA').value;
  let ok = 0;
  for (let i = 0; i < 100; i++) {
    const y = sample(dist.P);
    const { r } = periodFromMeasurement(y, dist.Q, N, a);
    if (r && r % 2 === 0 && modpow(a, r / 2, N) !== N - 1) ok++;
  }
  $('shorResult').innerHTML += `<p>100 shots: <b>${ok}</b> gave the factors directly. A few repeats are all it takes.</p>`;
}

// ---- classical RSA timing ----
const ESTIMATES = [
  // GNFS L(n) ratio, calibrated on RSA-250 (829 bits, ~2,700 core-years, Feb 2020).
  { bits: 829, note: 'RSA-250, factored in 2020' },
  { bits: 1024 }, { bits: 2048 }, { bits: 3072 },
];
function gnfsL(bits) {
  const ln = bits * Math.LN2;
  return 1.923 * Math.cbrt(ln) * Math.pow(Math.log(ln), 2 / 3);
}
function fmtYears(log10) {
  if (log10 < 6) return Math.round(10 ** log10).toLocaleString() + ' core-years';
  return `~10<sup>${Math.round(log10)}</sup> core-years`;
}

function runRsa() {
  const sizes = [16, 24, 32, 40, 48, 56, 64, 72, 80];
  const tbody = $('rsaRows');
  tbody.innerHTML = '';
  $('rsaRun').disabled = true;
  const w = new Worker(new URL('./rsaWorker.js', import.meta.url), { type: 'module' });
  const maxMs = { v: 1 };
  const rows = [];
  w.onmessage = (e) => {
    if (e.data.done) { $('rsaRun').disabled = false; w.terminate(); return; }
    const { bits, n, p, q, ms } = e.data;
    maxMs.v = Math.max(maxMs.v, ms);
    rows.push({ bits, ms });
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${bits}</td><td class="mono">${n}</td><td class="mono">${p} × ${q}</td><td>${ms < 1 ? '&lt;1' : ms.toFixed(0)} ms</td><td><div class="bar"><span></span></div></td>`;
    tbody.appendChild(tr);
    rows.forEach((r, i) => {
      const pct = Math.max(1, (Math.log10(r.ms + 1) / Math.log10(maxMs.v + 1)) * 100);
      tbody.children[i].querySelector('.bar span').style.width = pct + '%';
    });
  };
  w.postMessage({ sizes });

  const base = gnfsL(829), baseLog = Math.log10(2700);
  $('rsaEst').innerHTML = ESTIMATES.map(({ bits, note }) => {
    const lg = baseLog + (gnfsL(bits) - base) / Math.LN10;
    const qubits = 2 * bits + 3;
    return `<tr><td>${bits}</td><td>${note ? '~2,700 core-years (measured)' : fmtYears(lg)}</td><td>${qubits.toLocaleString()} logical qubits (2n+3 circuit)${bits === 2048 ? '; Gidney (2025): under 1 million noisy physical qubits, under a week' : ''}</td></tr>`;
  }).join('');
}

export function initAct1() {
  $('shorN').onchange = () => { fillBases(); };
  $('shorRun').onclick = run;
  $('shorMeasure').onclick = () => measure();
  $('shorShots').onclick = shots;
  $('rsaRun').onclick = runRsa;
  fillBases();
  window.addEventListener('resize', () => dist && drawHist(dist.P, lastY));
}
