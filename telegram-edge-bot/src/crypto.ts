const textEncoder = new TextEncoder();

async function deriveAesKey(secret: string): Promise<CryptoKey> {
  const keyHash = await crypto.subtle.digest('SHA-256', textEncoder.encode(secret));
  return crypto.subtle.importKey('raw', keyHash, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlToBytes(token: string): Uint8Array | null {
  if (!token || token.length > 64) return null;
  let b64 = token.trim().replace(/-/g, '+').replace(/_/g, '/');
  const mod = b64.length % 4;
  if (mod === 1) return null;
  if (mod === 2) b64 += '==';
  if (mod === 3) b64 += '=';
  try {
    const binary = atob(b64);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

/**
 * Encrypts a TelegramSourceFiles row ID using the exact wire layout shared with ASP.NET Core:
 * [nonce: 12B][ciphertext of (ver:1B + id:8B LE + salt:4B): 13B][GCM tag: 16B] => 41B => 55 chars Base64Url.
 */
export async function encryptSourceId(sourceFileId: number, secret: string): Promise<string> {
  if (!Number.isInteger(sourceFileId) || sourceFileId <= 0) {
    throw new Error('sourceFileId must be a positive integer');
  }
  const plaintext = new Uint8Array(13);
  plaintext[0] = 1;
  new DataView(plaintext.buffer).setBigInt64(1, BigInt(sourceFileId), true);
  crypto.getRandomValues(plaintext.subarray(9, 13));

  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(secret);
  const encryptedBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce, tagLength: 128 }, key, plaintext);
  const encrypted = new Uint8Array(encryptedBuf);

  const combined = new Uint8Array(12 + encrypted.length);
  combined.set(nonce, 0);
  combined.set(encrypted, 12);
  return bytesToBase64Url(combined);
}

export async function decryptSourceId(token: string, secret: string): Promise<number | null> {
  if (!token || !secret) return null;
  const raw = base64UrlToBytes(token);
  if (!raw || raw.length !== 41) return null;

  const nonce = raw.subarray(0, 12);
  const cipherAndTag = raw.subarray(12, 41);

  try {
    const key = await deriveAesKey(secret);
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: nonce, tagLength: 128 },
      key,
      cipherAndTag,
    );
    const plain = new Uint8Array(plainBuf);
    if (plain.length !== 13 || plain[0] !== 1) return null;

    const idBig = new DataView(plain.buffer).getBigInt64(1, true);
    if (idBig <= 0n || idBig > 2147483647n) return null;
    return Number(idBig);
  } catch {
    return null;
  }
}

export function timingSafeEqual(a: string, b: string): boolean {
  const aBytes = textEncoder.encode(a);
  const bBytes = textEncoder.encode(b);
  if (aBytes.length !== bBytes.length) return false;
  let diff = 0;
  for (let i = 0; i < aBytes.length; i++) {
    diff |= aBytes[i] ^ bBytes[i];
  }
  return diff === 0;
}
