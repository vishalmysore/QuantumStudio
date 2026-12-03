// QuantumSafe Scout: rule-based crypto inventory, Q-Day risk scoring, and suggested patches.
import { NOW } from './state.js';

export const ALGOS = {
  rsa: 'RSA', ecdsa: 'ECDSA / EC keys', ecdh: 'ECDH / X25519', dh: 'Diffie-Hellman', dsa: 'DSA',
  eddsa: 'EdDSA', tls: 'Legacy TLS', aes128: 'AES-128', hash: 'SHA-1 / MD5', pq: 'ML-KEM / ML-DSA',
};

// kind: kex = key exchange / encryption (harvest-now exposed), sig = signature, tls, sym, hash, pq
export const RULES = [
  { id: 'rsa-enc', algo: 'rsa', kind: 'kex', what: 'RSA encryption / key transport',
    re: /Cipher\.getInstance\(\s*"RSA|publicEncrypt\(|privateDecrypt\(|rsa\.Encrypt(OAEP|PKCS1v15)|padding\.OAEP\(|PKCS1_OAEP/ },
  { id: 'rsa-keygen', algo: 'rsa', kind: 'kex', what: 'RSA key generation',
    re: /KeyPairGenerator\.getInstance\(\s*"RSA"|generateKeyPair(Sync)?\(\s*['"]rsa['"]|rsa\.GenerateKey\(|rsa\.generate_private_key\(|RSA\.generate\(|RSACryptoServiceProvider|RSA\.Create\(/ },
  { id: 'rsa-sig', algo: 'rsa', kind: 'sig', what: 'RSA signature',
    re: /\b(SHA\d+withRSA|RS256|RS384|RS512|PS256|PS384|PS512)\b|rsa\.Sign(PKCS1v15|PSS)/ },
  { id: 'ec-keygen', algo: 'ecdsa', kind: 'sig', what: 'EC key generation',
    re: /KeyPairGenerator\.getInstance\(\s*"EC"|generateKeyPair(Sync)?\(\s*['"]ec['"]|ec\.generate_private_key\(|ecdsa\.GenerateKey\(|ECDsa\.Create/ },
  { id: 'ecdsa-sig', algo: 'ecdsa', kind: 'sig', what: 'ECDSA signature',
    re: /\bES(256|384|512)\b|withECDSA|ec\.ECDSA\(|ecdsa\.Sign/ },
  { id: 'ecdh', algo: 'ecdh', kind: 'kex', what: 'Elliptic-curve key agreement',
    re: /ECDH\b|KeyAgreement\.getInstance\(\s*"(EC)?DH"|createECDH\(|X25519(?!MLKEM)|x25519(?!mlkem)|ecdh\.P(256|384|521)\(\)|X448/ },
  { id: 'dh', algo: 'dh', kind: 'kex', what: 'Finite-field Diffie-Hellman',
    re: /createDiffieHellman\(|DHParameterSpec|dh\.generate_parameters|ssl_dhparam/ },
  { id: 'dsa', algo: 'dsa', kind: 'sig', what: 'DSA signature', re: /"DSA"|SHA\d+withDSA|dsa\.generate_private_key/ },
  { id: 'eddsa', algo: 'eddsa', kind: 'sig', what: 'EdDSA signature', re: /\bEd(25519|448)\b|ed25519\.(Sign|GenerateKey|sign)/ },
  { id: 'tls', algo: 'tls', kind: 'tls', what: 'Deprecated TLS/SSL version', re: /\b(SSLv3|TLSv1(\.0|\.1)?)\b(?!\.[23])|PROTOCOL_TLSv1\b/ },
  { id: 'aes128', algo: 'aes128', kind: 'sym', what: '128-bit symmetric key',
    re: /HKDF\(.*length\s*=\s*16|AES-?128|aes-128-|bit_length\s*=\s*128|\.init\(\s*128\s*\)/i },
  { id: 'hash', algo: 'hash', kind: 'hash', what: 'Weak hash',
    re: /createHash\(\s*['"](sha1|md5)['"]|MessageDigest\.getInstance\(\s*"(SHA-?1|MD5)"|hashlib\.(sha1|md5)\(|\b(md5|sha1)\.New\(/i },
  { id: 'pq', algo: 'pq', kind: 'pq', what: 'Post-quantum algorithm', re: /ML-KEM|ML-DSA|SLH-DSA|\bmlkem|ml_kem|ml_dsa|mldsa|Kyber|Dilithium|SPHINCS/i },
];

export const DATA = [
  { id: 'health', label: 'Health records', shelf: 25, re: /patient|medical|health|diagnos|clinical|\behr\b|hipaa/i },
  { id: 'financial', label: 'Payment & financial data', shelf: 10, re: /payment|card|\bpan\b|iban|ledger|billing|\bbank/i },
  { id: 'personal', label: 'Personal data', shelf: 15, re: /\bssn\b|passport|date.?of.?birth|\bpii\b|customer|home.?address/i },
  { id: 'messages', label: 'Private messages', shelf: 10, re: /\bchat\b|e2e|end-to-end/i },
  { id: 'backup', label: 'Backups & archives', shelf: 10, re: /backup|archive|snapshot/i },
  { id: 'creds', label: 'Passwords & secrets', shelf: 2, re: /password|secret|api.?key|credential/i },
  { id: 'session', label: 'Sessions & tokens', shelf: 0.1, re: /\bjwt|session|token|login|cookie|oauth/i },
];
const DEFAULT_DATA = { id: 'traffic', label: 'General traffic', shelf: 5 };

export const SCAN_EXT = /\.(java|kt|scala|js|mjs|cjs|ts|tsx|jsx|py|go|rs|cs|rb|php|c|cc|cpp|h|hpp|swift|conf|cfg|ini|properties|ya?ml|toml|xml|tf)$/i;
const SKIP_DIR = /(^|\/)(node_modules|vendor|dist|build|target|\.git|third_party|__pycache__|\.venv)\//;

const ROOTISH = new Set(['src', 'lib', 'app', 'pkg', 'packages', 'services', 'apps', 'modules', 'cmd', 'internal']);
export function serviceOf(path) {
  const seg = path.split('/');
  if (seg.length === 1) return '(root)';
  if (ROOTISH.has(seg[0]) && seg.length > 2) return seg[1];
  return seg[0];
}

export function langOf(path) {
  const m = path.match(/\.(\w+)$/);
  const e = m ? m[1].toLowerCase() : '';
  if (['java', 'kt', 'scala'].includes(e)) return 'java';
  if (['js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx'].includes(e)) return 'js';
  if (e === 'py') return 'py';
  if (e === 'go') return 'go';
  if (e === 'conf') return 'nginx';
  return 'other';
}

export function scanFiles(files) {
  const findings = [];
  for (const [path, text] of Object.entries(files)) {
    const classes = DATA.filter((d) => d.re.test(path) || d.re.test(text));
    const data = classes.length ? classes : [DEFAULT_DATA];
    const shelf = Math.max(...data.map((d) => d.shelf));
    const lines = text.split(/\r?\n/);
    const seen = new Set();
    const fileHasKex = /ECDH|\.exchange\(|KeyAgreement/.test(text);
    lines.forEach((line, i) => {
      if (/^\s*(import|from|package|#include|using)\b/.test(line)) return;
      const hitAlgos = new Set();
      for (const rule of RULES) {
        if (!rule.re.test(line)) continue;
        let r = rule;
        // EC keys generated for key agreement are a key-exchange problem, not a signature one.
        if (rule.id === 'ec-keygen' && fileHasKex) r = { ...rule, algo: 'ecdh', kind: 'kex', what: 'EC key generation for key agreement' };
        if (hitAlgos.has(r.algo) || seen.has(r.id + r.algo)) continue;
        seen.add(r.id + r.algo);
        hitAlgos.add(r.algo);
        findings.push({
          id: `${path}:${i + 1}:${r.id}`, rule: r.id, algo: r.algo, kind: r.kind, what: r.what,
          path, line: i + 1, code: line.trim(), service: serviceOf(path), lang: langOf(path),
          data: data.map((d) => d.label), shelf, patched: false,
        });
      }
    });
  }
  return findings;
}

export function assess(f, s) {
  if (f.kind === 'pq') return { level: 'safe', score: 0, text: 'Already post-quantum' };
  if (f.patched) return { level: 'safe', score: 0, text: 'Patched in this session' };
  const years = s.qday - NOW;
  if (f.kind === 'kex') {
    const late = Math.round((f.shelf + s.migration - years) * 10) / 10;
    return late > 0
      ? { level: 'critical', score: 100 + late, text: `Harvest-now exposed: data must stay secret ${f.shelf}y, migration takes ${s.migration}y, Q-Day is ${years}y away. Late by ${late}y.` }
      : { level: 'high', score: 60 + late, text: `Key exchange with ${-late}y of slack before recorded traffic outlives its protection.` };
  }
  if (f.kind === 'sig') {
    const startBy = s.qday - s.migration;
    return startBy <= NOW
      ? { level: 'high', score: 70, text: `Signatures can be forged from Q-Day ${s.qday}. With ${s.migration}y of migration, work must start now.` }
      : { level: 'medium', score: 45, text: `Forgeable from ${s.qday}; not a harvest-now risk. Start migrating by ${startBy}.` };
  }
  if (f.kind === 'tls') return { level: 'high', score: 65, text: 'Deprecated protocol (RFC 8996). Weak today, and post-quantum hybrid groups need TLS 1.3.' };
  if (f.kind === 'sym') return { level: 'low', score: 20, text: 'Grover’s algorithm roughly halves key strength. CNSA 2.0 asks for AES-256.' };
  return { level: 'low', score: 25, text: 'Already weak against classical attacks. Use SHA-256 or SHA-384.' };
}

// ---------- suggested patches ----------
const ind = (line) => line.match(/^\s*/)[0];
export function patchFor(f, originalLine) {
  const pad = ind(originalLine);
  const L = (s) => pad + s;
  const same = (re, to) => [originalLine.replace(re, to)];
  const { rule, lang } = f;
  const jwt = /\b(RS|ES|PS)(256|384|512)\b/.test(originalLine) && /jwt|algorithm|alg/i.test(originalLine);
  if (jwt) return { after: [originalLine, L('// PQ: short-lived session token, not a harvest-now risk. Keep alg/kid pluggable;'), L('// switch to ML-DSA-65 once your JOSE library supports the IETF ML-DSA algorithms.')],
    note: 'Signature on a 15-minute token: fix after the key-exchange findings.' };
  if (rule === 'pq') return null;
  if (rule === 'tls') {
    if (lang === 'nginx') return { after: [L('ssl_protocols TLSv1.3;'), L('ssl_ecdh_curve X25519MLKEM768:X25519;   # hybrid PQ key exchange, needs OpenSSL 3.5+')],
      note: 'TLS 1.3 only, and offer the hybrid X25519MLKEM768 group that Chrome, Firefox and Cloudflare already use.' };
    return { after: same(/SSLv3|TLSv1(\.0|\.1)?\b(?!\.[23])|PROTOCOL_TLSv1\b/g, 'TLSv1.3'), note: 'Require TLS 1.3, then enable a hybrid ML-KEM group.' };
  }
  if (rule === 'aes128') return { after: same(/length\s*=\s*16|AES-?128|aes-128-|bit_length\s*=\s*128|\.init\(\s*128\s*\)/gi,
    (m) => m.replace(/16$/, '32').replace(/128/g, '256')), note: 'Use 256-bit symmetric keys (CNSA 2.0).' };
  if (rule === 'hash') return { after: same(/sha-?1|md5/gi, (m) => (m === m.toUpperCase() ? 'SHA-256' : 'sha256')), note: 'SHA-256 or stronger.' };

  const kex = f.kind === 'kex';
  if (lang === 'java') {
    if (rule === 'rsa-enc') return { after: [
      L('// ML-KEM-768 (JDK 24+, JEP 496): encapsulate a fresh AES key for the recipient instead of RSA-wrapping data'),
      L('KEM.Encapsulated e = KEM.getInstance("ML-KEM").newEncapsulator(recipientMlKemKey).encapsulate();'),
      L('Cipher c = Cipher.getInstance("AES/GCM/NoPadding"); // init with e.key(); store e.encapsulation() alongside')],
      note: 'RSA-OAEP becomes ML-KEM + AES-GCM.' };
    if (kex && rule === 'ecdh') return { after: [originalLine, L('// Hybrid: also run ML-KEM-768 (JDK 24+) and feed both shared secrets into the KDF'), L('KEM.Encapsulated pq = KEM.getInstance("ML-KEM").newEncapsulator(peerMlKemKey).encapsulate();')],
      note: 'Keep the classical half and add ML-KEM, so the key holds if either survives.' };
    if (kex) return { after: same(/"RSA"|"EC"/, '"ML-KEM-768"'), note: 'ML-KEM-768 key pair (JDK 24+, JEP 496). Use it with javax.crypto.KEM.' };
    return { after: same(/"SHA\d+with(RSA|ECDSA|DSA)"|"(RSA|EC|DSA|Ed25519)"/, (m) => (m.includes('with') ? '"ML-DSA"' : '"ML-DSA-65"')),
      note: 'ML-DSA (JDK 24+, JEP 497). Sign with Signature.getInstance("ML-DSA").' };
  }
  if (lang === 'js') {
    if (kex) return { after: [L("// @noble/post-quantum: import { ml_kem768 } from '@noble/post-quantum/ml-kem.js'"),
      L('const { publicKey, secretKey } = ml_kem768.keygen(); // peer: ml_kem768.encapsulate(publicKey)')], note: 'ML-KEM-768 in pure JS. Combine with the existing ECDH secret for a hybrid.' };
    return { after: [L("// @noble/post-quantum: import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js'"),
      L('const { publicKey, secretKey: privateKey } = ml_dsa65.keygen();')], note: 'ML-DSA-65 signatures in pure JS.' };
  }
  if (lang === 'py') {
    if (kex) return { after: [originalLine, L('# Hybrid: add ML-KEM-768 (liboqs-python) and derive the key from both secrets'),
      L('kem = oqs.KeyEncapsulation("ML-KEM-768"); pq_ct, pq_secret = kem.encap_secret(peer_mlkem_public_key)')], note: 'Hybrid ECDH + ML-KEM; HKDF over ecdh_secret || pq_secret.' };
    return { after: [L('signer = oqs.Signature("ML-DSA-65"); public_key = signer.generate_keypair()')], note: 'ML-DSA-65 via liboqs-python.' };
  }
  if (lang === 'go') {
    if (kex) return { after: [originalLine, L('// Hybrid (Go 1.24+ crypto/mlkem): add ML-KEM-768 and hash both secrets together'),
      L('ek, _ := mlkem.NewEncapsulationKey768(peerMlkemKey); pqSecret, pqCiphertext := ek.Encapsulate()')], note: 'Same construction as TLS X25519MLKEM768, which Go 1.24 enables by default.' };
    return { after: [L('// ML-DSA-65: github.com/cloudflare/circl/sign/mldsa/mldsa65'), L('pk, sk, _ := mldsa65.GenerateKey(rand.Reader)')], note: 'Go has no ML-DSA in the standard library yet; CIRCL provides it.' };
  }
  return { after: [originalLine, L(kex ? '// TODO(pq): replace with ML-KEM-768 or a hybrid X25519MLKEM768 key exchange' : '// TODO(pq): replace with ML-DSA-65 signatures')], note: 'Flagged for manual migration.' };
}

// ---------- guidance corpus for retrieval ----------
export const GUIDE = [
  { id: 'FIPS 203', tags: 'rsa ecdh dh x25519 kex kem encryption replace key exchange ml-kem', text: 'ML-KEM (NIST FIPS 203, Aug 2024) is the standard key-encapsulation mechanism. It replaces RSA key transport and (EC)DH key agreement. ML-KEM-768 is the common default; CNSA 2.0 specifies ML-KEM-1024 for national security systems.' },
  { id: 'FIPS 204', tags: 'rsa ecdsa dsa eddsa sig signature jwt replace ml-dsa', text: 'ML-DSA (NIST FIPS 204) is the primary post-quantum signature standard and replaces RSA, ECDSA and EdDSA signatures. ML-DSA-65 is a common default; CNSA 2.0 specifies ML-DSA-87.' },
  { id: 'FIPS 205', tags: 'sig signature firmware root slh-dsa hash-based', text: 'SLH-DSA (NIST FIPS 205) is a hash-based signature scheme with conservative security assumptions and larger signatures, suited to firmware signing and long-lived roots of trust.' },
  { id: 'NIST IR 8547', tags: 'deadline timeline when rsa ecdsa ecdh 2030 2035 deprecated disallowed', text: 'NIST IR 8547 (initial public draft, Nov 2024) proposes deprecating quantum-vulnerable RSA and elliptic-curve algorithms at the 112-bit security level after 2030 and disallowing them after 2035.' },
  { id: 'CNSA 2.0', tags: 'deadline timeline when nsa cnsa 2027 2030 2033 2035 aes sha', text: 'NSA CNSA 2.0 sets ML-KEM-1024, ML-DSA-87, AES-256 and SHA-384. Software and firmware signing should use it exclusively by 2030, web servers, browsers and cloud services by 2033, and national security systems should complete the transition by 2035. New acquisitions must be compliant from 2027.' },
  { id: 'December 2026 guidance', tags: 'deadline timeline when nsa urgent now 2030 2031 2035 lattice hybrid news', text: 'On 2 December 2026 the NSA, CISA and the Office of the National Cyber Director said recent AI-driven advances in cryptanalysis pose no immediate, widespread threat, and the NSA urged national security system owners to accelerate the move to post-quantum cryptography. Amazon, Anthropic, Apple, Cloudflare, Google, Microsoft, OpenAI and Oracle backed moving to the NIST standards as soon as possible. Days earlier, Anthropic had published theoretical quantum attacks on lattice cryptography that it says have no practical consequences, a reason to deploy ML-KEM as a hybrid with a classical algorithm.' },
  { id: 'Hybrid TLS', tags: 'tls hybrid x25519 ecdh nginx openssl x25519mlkem768 kex', text: 'Hybrid key exchange (X25519MLKEM768) combines a classical and a post-quantum secret, so the session stays safe if either holds. Chrome, Firefox and Cloudflare deploy it by default; OpenSSL 3.5 and Go 1.24 crypto/tls support it. It requires TLS 1.3.' },
  { id: 'Harvest now, decrypt later', tags: 'hndl priority first urgent kex sig record harvest', text: 'Encrypted traffic recorded today can be decrypted once a large quantum computer exists, so key exchange and encryption protecting long-lived data is the urgent part. Signatures cannot be forged retroactively; they matter from Q-Day onward, except for long-lived keys such as firmware and root certificates.' },
  { id: "Mosca's inequality", tags: 'deadline timeline qday late when shelf migration', text: "If the years data must stay secret (x) plus the years migration takes (y) exceed the years until a cryptographically relevant quantum computer (z), that data is already at risk: x + y > z." },
  { id: 'Symmetric crypto', tags: 'aes aes128 sym hash sha1 md5 grover', text: "Grover's algorithm gives only a square-root speedup against symmetric keys and hashes. AES-256 and SHA-384 remain strong; AES-128 is reduced to roughly 64-bit quantum security." },
  { id: 'Crypto-agility', tags: 'agility jwt inventory config kid alg', text: 'Crypto-agility means keeping an inventory of algorithms, centralising crypto configuration and negotiating algorithms (alg/kid), so the next replacement is a config change rather than a rewrite.' },
  { id: 'JDK 24', tags: 'java jdk ml-kem ml-dsa jep', text: 'JDK 24 adds ML-KEM (JEP 496) and ML-DSA (JEP 497) to the standard providers: KeyPairGenerator "ML-KEM-768", KEM "ML-KEM", Signature "ML-DSA".' },
  { id: 'RFC 8996', tags: 'tls legacy tls1.0 tls1.1 deprecated', text: 'RFC 8996 (2021) formally deprecates TLS 1.0 and 1.1. Post-quantum hybrid key exchange is only defined for TLS 1.3.' },
];
