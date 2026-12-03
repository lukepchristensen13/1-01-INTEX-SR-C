// Multi-factor authentication with 6-digit codes from an authenticator app
// (Google Authenticator, Microsoft Authenticator, Authy). Standard TOTP, RFC 6238.
// Uses only Node's built-in crypto, so there's nothing extra to install.
const crypto = require('crypto');

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Encode(buf) {
  let bits = 0; let value = 0; let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(str) {
  const clean = String(str).toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0; let value = 0; const out = [];
  for (const ch of clean) {
    value = (value << 5) | ALPHABET.indexOf(ch); bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

function newSecret() {
  return base32Encode(crypto.randomBytes(20));
}

function codeAt(secret, counter) {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', base32Decode(secret)).update(buf).digest();
  const offset = h[h.length - 1] & 15;
  const num = ((h[offset] & 127) << 24) | (h[offset + 1] << 16) | (h[offset + 2] << 8) | h[offset + 3];
  return String(num % 1e6).padStart(6, '0');
}

// Accepts the current code or one 30 seconds either side (phone clocks drift)
function verify(secret, code) {
  const c = String(code || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(c) || !secret) return false;
  const now = Math.floor(Date.now() / 1000 / 30);
  return [-1, 0, 1].some((d) => crypto.timingSafeEqual(Buffer.from(codeAt(secret, now + d)), Buffer.from(c)));
}

function otpauthUrl(secret, email) {
  const label = encodeURIComponent(`Solomon Rise & Care:${email}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=Solomon%20Rise%20%26%20Care&digits=6&period=30`;
}

module.exports = { newSecret, verify, otpauthUrl };
