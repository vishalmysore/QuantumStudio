// A small fictional microservice repo with typical pre-quantum crypto, used when no URL is given.
export const SAMPLE_NAME = 'sample: clinic-platform (fictional)';
export const SAMPLE_FILES = {
  'payments-service/src/main/java/com/clinic/payments/CardVault.java': `package com.clinic.payments;

import javax.crypto.Cipher;
import java.security.*;

/** Encrypts stored card numbers and payment account data for the billing ledger. */
public class CardVault {
    private final KeyPair keyPair;

    public CardVault() throws Exception {
        KeyPairGenerator kpg = KeyPairGenerator.getInstance("RSA");
        kpg.initialize(2048);
        this.keyPair = kpg.generateKeyPair();
    }

    public byte[] wrapCardNumber(byte[] pan) throws Exception {
        Cipher c = Cipher.getInstance("RSA/ECB/OAEPWithSHA-256AndMGF1Padding");
        c.init(Cipher.ENCRYPT_MODE, keyPair.getPublic());
        return c.doFinal(pan);
    }
}
`,
  'payments-service/src/main/java/com/clinic/payments/ReceiptSigner.java': `package com.clinic.payments;

import java.security.*;

/** Signs payment receipts so the ledger can verify them later. */
public class ReceiptSigner {
    public byte[] sign(byte[] receipt, PrivateKey key) throws Exception {
        KeyPairGenerator kpg = KeyPairGenerator.getInstance("EC");
        Signature s = Signature.getInstance("SHA256withECDSA");
        s.initSign(key);
        s.update(receipt);
        return s.sign();
    }
}
`,
  'auth-service/src/token.js': `// Issues login session tokens for the patient portal.
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });

function issueSessionToken(userId) {
  return jwt.sign({ sub: userId }, privateKey, { algorithm: 'ES256', expiresIn: '15m' });
}

function legacyToken(userId, rsaKey) {
  return jwt.sign({ sub: userId }, rsaKey, { algorithm: 'RS256' });
}

module.exports = { issueSessionToken, legacyToken, publicKey };
`,
  'auth-service/src/passwords.js': `const crypto = require('crypto');
// Password reset links: hashes the reset secret.
function resetDigest(secret) {
  return crypto.createHash('sha1').update(secret).digest('hex');
}
module.exports = { resetDigest };
`,
  'records-service/app/exchange.py': `"""Shares patient medical records and diagnosis history with partner hospitals."""
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from cryptography.hazmat.primitives import hashes


def session_key(peer_public_key):
    private_key = ec.generate_private_key(ec.SECP384R1())
    shared = private_key.exchange(ec.ECDH(), peer_public_key)
    return HKDF(algorithm=hashes.SHA256(), length=16, salt=None, info=b"records").derive(shared)


def seal_record(key, patient_record: bytes, nonce: bytes):
    # 128-bit key from session_key()
    return AESGCM(key).encrypt(nonce, patient_record, None)
`,
  'messaging-service/internal/e2e/handshake.go': `// Package e2e sets up end-to-end encrypted chat between patients and clinicians.
package e2e

import (
	"crypto/ecdh"
	"crypto/rand"
)

func NewSession(peer *ecdh.PublicKey) ([]byte, error) {
	priv, err := ecdh.X25519().GenerateKey(rand.Reader)
	if err != nil {
		return nil, err
	}
	return priv.ECDH(peer)
}
`,
  'gateway/nginx.conf': `# Public gateway for the patient portal and partner APIs
server {
    listen 443 ssl;
    server_name portal.clinic.example;
    ssl_certificate     /etc/ssl/portal.crt;
    ssl_certificate_key /etc/ssl/portal.key;
    ssl_protocols TLSv1 TLSv1.1 TLSv1.2;
    ssl_ciphers HIGH:!aNULL:!MD5;
}
`,
  'backup-service/src/main/java/com/clinic/backup/ArchiveKeys.java': `package com.clinic.backup;

import javax.crypto.KEM;
import java.security.*;

/** Wraps nightly backup archive keys. Migrated to ML-KEM (JDK 24, JEP 496). */
public class ArchiveKeys {
    public KEM.Encapsulated wrap(PublicKey recipient) throws Exception {
        KEM kem = KEM.getInstance("ML-KEM");
        return kem.newEncapsulator(recipient).encapsulate();
    }

    public static KeyPair newRecipient() throws Exception {
        return KeyPairGenerator.getInstance("ML-KEM-768").generateKeyPair();
    }
}
`,
};
