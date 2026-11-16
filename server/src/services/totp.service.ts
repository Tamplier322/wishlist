import crypto from 'node:crypto';
import {
  deleteTotp,
  getTotp,
  setTotpEnabled,
  upsertTotp,
} from '../repositories/totp.repository';
import { badRequest } from '../utils/errors';

const DIGITS = 6;
const STEP_SECONDS = 30;
const WINDOW = 1;
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const ISSUER = 'Wishlist';

function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

function base32Decode(input: string): Buffer {
  const clean = input.replace(/=+$/, '').toUpperCase().replace(/\s/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of clean) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index === -1) continue;
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function hotp(secret: Buffer, counter: number): string {
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', secret).update(buffer).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return (binary % 10 ** DIGITS).toString().padStart(DIGITS, '0');
}

export function generateTotp(secret: string, timeMs = Date.now()): string {
  const counter = Math.floor(timeMs / 1000 / STEP_SECONDS);
  return hotp(base32Decode(secret), counter);
}

export function verifyTotp(secret: string, code: string, timeMs = Date.now()): boolean {
  const normalized = code.replace(/\s/g, '');
  if (!/^\d{6}$/.test(normalized)) return false;
  const key = base32Decode(secret);
  const counter = Math.floor(timeMs / 1000 / STEP_SECONDS);
  for (let offset = -WINDOW; offset <= WINDOW; offset += 1) {
    if (hotp(key, counter + offset) === normalized) return true;
  }
  return false;
}

export function otpauthUri(secret: string, account: string): string {
  const label = encodeURIComponent(`${ISSUER}:${account}`);
  const params = new URLSearchParams({
    secret,
    issuer: ISSUER,
    algorithm: 'SHA1',
    digits: String(DIGITS),
    period: String(STEP_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

export async function isTotpEnabled(userId: string): Promise<boolean> {
  const record = await getTotp(userId);
  return record?.enabled === true;
}

export async function getTotpStatus(userId: string): Promise<{ enabled: boolean }> {
  return { enabled: await isTotpEnabled(userId) };
}

export async function beginTotpSetup(
  userId: string,
  account: string,
): Promise<{ secret: string; otpauthUri: string }> {
  const secret = base32Encode(crypto.randomBytes(20));
  await upsertTotp(userId, secret, false);
  return { secret, otpauthUri: otpauthUri(secret, account) };
}

export async function enableTotp(userId: string, code: string): Promise<void> {
  const record = await getTotp(userId);
  if (!record) throw badRequest('Сначала начните настройку двухфакторной аутентификации');
  if (!verifyTotp(record.secret, code)) throw badRequest('Неверный код подтверждения');
  await setTotpEnabled(userId, true);
}

export async function disableTotp(userId: string, code: string): Promise<void> {
  const record = await getTotp(userId);
  if (!record || !record.enabled) return;
  if (!verifyTotp(record.secret, code)) throw badRequest('Неверный код подтверждения');
  await deleteTotp(userId);
}

export async function verifyUserTotp(userId: string, code: string): Promise<boolean> {
  const record = await getTotp(userId);
  if (!record || !record.enabled) return false;
  return verifyTotp(record.secret, code);
}
