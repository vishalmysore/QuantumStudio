import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { x25519, ed25519 } from '@noble/curves/ed25519.js';
import { randBig, randPrime, isProbablePrime, modPow, bsgs, bigToBytes, hex } from './cmath.js';
import { NOW, state, setState, onState } from './state.js';

const $ = (id) => document.getElementById(id);
const enc = new TextEncoder(), dec = new TextDecoder();

// Toy finite-field DH group: safe prime p = 2q + 1 (~34 bits), g = 4 generates the order-q subgroup.
// It stands in for X25519 because a laptop can solve its discrete log, the way Shor's algorithm
// would solve the real one on a large quantum computer.
function toyGroup() {
  for (;;) {
    const q = randPrime(33);
    const p = 2n * q + 1n;
    if (isProbablePrime(p)) return { p, q, g: 4n };
  }
}

async function hkdf(ikm, info) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode(info) },
    key, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const concat = (...arrs) => {
  const out = new Uint8Array(arrs.reduce((s, a) => s + a.length, 0));
  let o = 0; for (const a of arrs) { out.set(a, o); o += a.length; }
  return out;
};

let session = null;

function wire(dir, label, bytes, note = '') {
  const li = document.createElement('li');
  li.className = dir;
  li.innerHTML = `<span class="who">${dir === 'ab' ? 'Alice → Bob' : 'Bob → Alice'}</span>
    <b>${label}</b> <span class="size">${bytes.length.toLocaleString()} B</span>
    <div class="mono small">${hex(bytes, 24)}</div>${note ? `<div class="small muted">${note}</div>` : ''}`;
  $('wireLog').appendChild(li);
  session.recorded += bytes.length;
  $('recBytes').textContent = session.recorded.toLocaleString();
  $('recCount').textContent = ++session.msgs;
}

async function handshake() {
  const hybrid = $('modeHybrid').checked;
  $('wireLog').innerHTML = '';
  $('attackOut').innerHTML = '';
  $('qdayBtn').disabled = true;
  const G = toyGroup();
  const a = randBig(32) % G.q, b = randBig(32) % G.q;
  const A = modPow(G.g, a, G.p), B = modPow(G.g, b, G.p);
  session = { hybrid, G, A, B, recorded: 0, msgs: 0 };

  wire('ab', 'ClientHello: DH share A = g^a', bigToBytes(A, 5), `toy 34-bit group p = ${G.p} (stand-in for X25519's 32-byte share)`);
  let kemPk, kemSk, kemCt, kemSsBob;
  if (hybrid) {
    ({ publicKey: kemPk, secretKey: kemSk } = ml_kem768.keygen());
    wire('ab', 'ClientHello: ML-KEM-768 public key', kemPk, 'real ML-KEM-768 (FIPS 203) via @noble/post-quantum');
  }
  wire('ba', 'ServerHello: DH share B = g^b', bigToBytes(B, 5));
  if (hybrid) {
    const e = ml_kem768.encapsulate(kemPk);
    kemCt = e.cipherText; kemSsBob = e.sharedSecret;
    wire('ba', 'ServerHello: ML-KEM ciphertext', kemCt);
  }
  const dhBob = bigToBytes(modPow(A, b, G.p), 5);
  const dhAlice = bigToBytes(modPow(B, a, G.p), 5);
  const kemAlice = hybrid ? ml_kem768.decapsulate(kemCt, kemSk) : new Uint8Array();
  const keyAlice = await hkdf(concat(dhAlice, kemAlice), hybrid ? 'hybrid' : 'classical');
  const keyBob = await hkdf(concat(dhBob, hybrid ? kemSsBob : new Uint8Array()), hybrid ? 'hybrid' : 'classical');

  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, keyAlice, enc.encode($('secretMsg').value)));
  wire('ab', 'Application data (AES-256-GCM)', concat(iv, ct));
  const bobReads = dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, keyBob, ct));
  Object.assign(session, { iv, ct });
  $('bobGot').textContent = bobReads;
  $('attackOut').innerHTML = `<p class="muted">Eve has stored ${session.recorded.toLocaleString()} bytes of ciphertext. Today she can't read any of it. She waits.</p>`;
  $('qdayBtn').disabled = false;
  setYear(NOW);
}

async function qday() {
  if (!session) return;
  setYear(state.qday);
  const { G, A, hybrid, iv, ct } = session;
  const t0 = performance.now();
  const a = bsgs(G.g, A, G.p, G.q);
  const ms = performance.now() - t0;
  const dh = bigToBytes(modPow(session.B, a, G.p), 5);
  let html = `<p><b>Q-Day ${state.qday}.</b> Eve solves the discrete log of Alice's DH share: a = ${a} (${ms.toFixed(0)} ms here; Shor's algorithm does this for real X25519).</p>`;
  try {
    const key = await hkdf(dh, hybrid ? 'hybrid' : 'classical');
    const pt = dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct));
    html += `<p class="bad big">Decrypted: “${escapeHtml(pt)}”</p><p class="muted">The message was recorded in ${NOW} and read in ${state.qday}.</p>`;
  } catch {
    html += `<p class="ok big">Decryption failed: AES-GCM authentication error.</p>
      <p>The session key also depends on the ML-KEM shared secret. Eve has the DH half and nothing else. No practical attack on ML-KEM is known, and because the key mixes both secrets she would have to break both halves.</p>`;
  }
  $('attackOut').innerHTML = html;
}

const escapeHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function setYear(y) { $('yearNow').textContent = y; }

function sizeTable() {
  const xs = x25519.utils.randomSecretKey();
  const xp = x25519.getPublicKey(xs);
  const kem = ml_kem768.keygen();
  const kct = ml_kem768.encapsulate(kem.publicKey).cipherText;
  const es = ed25519.utils.randomSecretKey();
  const esig = ed25519.sign(new Uint8Array([1]), es);
  const d = ml_dsa65.keygen();
  const dsig = ml_dsa65.sign(new Uint8Array([1]), d.secretKey);
  const rows = [
    ['Key exchange', 'X25519 public key', xp.length, 'ML-KEM-768 public key', kem.publicKey.length],
    ['Key exchange', 'X25519 public key (reply)', xp.length, 'ML-KEM-768 ciphertext', kct.length],
    ['Signature', 'Ed25519 public key', ed25519.getPublicKey(es).length, 'ML-DSA-65 public key', d.publicKey.length],
    ['Signature', 'Ed25519 signature', esig.length, 'ML-DSA-65 signature', dsig.length],
  ];
  $('sizeRows').innerHTML = rows.map(([k, a, an, b, bn]) =>
    `<tr><td>${k}</td><td>${a}</td><td>${an} B</td><td>${b}</td><td>${bn.toLocaleString()} B</td><td><b>${Math.round(bn / an)}×</b></td></tr>`).join('');
}

function mosca() {
  const x = state.shelf, y = state.migration, z = state.qday - NOW;
  $('shelfV').textContent = x; $('migV').textContent = y; $('qdayV').textContent = state.qday;
  const span = Math.max(x + y, z) + 2;
  const pct = (v) => (v / span) * 100;
  $('moscaBar').innerHTML = `
    <div class="seg mig" style="left:0;width:${pct(y)}%">migration ${y}y</div>
    <div class="seg shelf" style="left:${pct(y)}%;width:${pct(x)}%">data must stay secret ${x}y</div>
    <div class="qline" style="left:${pct(z)}%"><span>Q-Day ${state.qday}</span></div>`;
  const late = x + y - z;
  $('moscaVerdict').innerHTML = late > 0
    ? `<span class="bad">Too late by ${late} year${late === 1 ? '' : 's'}.</span> Data you encrypt in ${NOW} with classical crypto can be read before it stops mattering. Traffic recorded today is already exposed.`
    : `<span class="ok">${-late} year${late === -1 ? '' : 's'} of slack.</span> Migration finishes and the data expires before Q-Day, as long as you start now.`;
}

export function initAct2() {
  $('hsBtn').onclick = handshake;
  $('qdayBtn').onclick = qday;
  const bind = (id, key) => { $(id).oninput = (e) => setState({ [key]: +e.target.value }); };
  bind('shelf', 'shelf'); bind('mig', 'migration'); bind('qdayYear', 'qday');
  onState(mosca);
  mosca();
  sizeTable();
}
