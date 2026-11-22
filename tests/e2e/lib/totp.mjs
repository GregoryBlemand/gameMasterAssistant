// Générateur TOTP minimal pour les suites e2e (RFC 6238, SHA-1, 6 chiffres).
import { createHmac } from 'node:crypto';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function decodeBase32(secret) {
  const value = String(secret).toUpperCase().replace(/[=\s-]/g, '');
  let buffer = 0;
  let bits = 0;
  const bytes = [];

  for (const char of value) {
    const index = ALPHABET.indexOf(char);
    if (index < 0) throw new Error(`Secret Base32 invalide : ${secret}`);
    buffer = (buffer << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
    buffer &= (1 << bits) - 1;
  }

  return Buffer.from(bytes);
}

function hotp(key, counter) {
  const message = Buffer.alloc(8);
  message.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  message.writeUInt32BE(counter >>> 0, 4);
  const hash = createHmac('sha1', key).update(message).digest();
  const offset = hash[19] & 0x0f;
  const value =
    ((hash[offset] & 0x7f) << 24) |
    (hash[offset + 1] << 16) |
    (hash[offset + 2] << 8) |
    hash[offset + 3];
  return String(value % 1_000_000).padStart(6, '0');
}

export function totp(secret, timestamp = Date.now()) {
  return hotp(decodeBase32(secret), Math.floor(timestamp / 1000 / 30));
}
