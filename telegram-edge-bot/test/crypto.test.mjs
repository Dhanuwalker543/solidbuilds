import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';

// Exact JS implementation matching src/crypto.ts & C# TelegramBotService AES-256-GCM wire layout
const textEncoder = new TextEncoder();

async function encryptSourceId(sourceFileId, secret) {
  const keyHash = await crypto.webcrypto.subtle.digest('SHA-256', textEncoder.encode(secret));
  const key = await crypto.webcrypto.subtle.importKey('raw', keyHash, { name: 'AES-GCM' }, false, ['encrypt']);
  const plaintext = new Uint8Array(13);
  plaintext[0] = 1;
  new DataView(plaintext.buffer).setBigInt64(1, BigInt(sourceFileId), true);
  crypto.webcrypto.getRandomValues(plaintext.subarray(9, 13));
  const nonce = crypto.webcrypto.getRandomValues(new Uint8Array(12));
  const encrypted = new Uint8Array(
    await crypto.webcrypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce, tagLength: 128 }, key, plaintext),
  );
  const combined = new Uint8Array(12 + encrypted.length);
  combined.set(nonce, 0);
  combined.set(encrypted, 12);
  return Buffer.from(combined).toString('base64url');
}

async function decryptSourceId(token, secret) {
  if (!token || token.length > 64) return null;
  const raw = Buffer.from(token, 'base64url');
  if (raw.length !== 41) return null;
  try {
    const keyHash = await crypto.webcrypto.subtle.digest('SHA-256', textEncoder.encode(secret));
    const key = await crypto.webcrypto.subtle.importKey('raw', keyHash, { name: 'AES-GCM' }, false, ['decrypt']);
    const plain = new Uint8Array(
      await crypto.webcrypto.subtle.decrypt(
        { name: 'AES-GCM', iv: raw.subarray(0, 12), tagLength: 128 },
        key,
        raw.subarray(12, 41),
      ),
    );
    if (plain.length !== 13 || plain[0] !== 1) return null;
    const idBig = new DataView(plain.buffer).getBigInt64(1, true);
    return Number(idBig);
  } catch {
    return null;
  }
}

test('AES-256-GCM encrypted token matches Telegram 64-char Base64Url constraint and rejects tampering', async () => {
  const secret = 'test-secret-key-shared-with-csharp';
  const token = await encryptSourceId(42, secret);
  assert.match(token, /^[A-Za-z0-9_-]{55}$/);
  assert.equal(await decryptSourceId(token, secret), 42);

  // Tamper last char
  const bad = token.slice(0, -1) + (token.endsWith('A') ? 'B' : 'A');
  assert.equal(await decryptSourceId(bad, secret), null);
  assert.equal(await decryptSourceId(token, 'wrong-secret'), null);
});
