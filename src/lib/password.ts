import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const KEY_LENGTH = 64;
const PREFIX = "scrypt";

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derivedKey = scryptSync(password, salt, KEY_LENGTH).toString("hex");
  return `${PREFIX}$${salt}$${derivedKey}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  if (typeof password !== "string" || typeof stored !== "string") return false;
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== PREFIX) return false;
  const [, salt, storedHex] = parts;
  if (!salt || !storedHex || !/^[0-9a-f]+$/i.test(storedHex)) return false;

  const storedBuf = Buffer.from(storedHex, "hex");
  if (storedBuf.length !== KEY_LENGTH) return false;

  const derivedBuf = scryptSync(password, salt, KEY_LENGTH);
  if (derivedBuf.length !== storedBuf.length) return false;

  return timingSafeEqual(derivedBuf, storedBuf);
}
