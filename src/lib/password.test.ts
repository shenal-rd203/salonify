import test from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verifyPassword } from "./password";

test("hashes and verifies matching passwords", () => {
  const hash = hashPassword("Salonify123!");
  assert.ok(hash.startsWith("scrypt$"));
  assert.equal(verifyPassword("Salonify123!", hash), true);
});

test("rejects wrong passwords", () => {
  const hash = hashPassword("Salonify123!");
  assert.equal(verifyPassword("WrongPassword", hash), false);
  assert.equal(verifyPassword("", hash), false);
});

test("rejects malformed hashes safely", () => {
  assert.equal(verifyPassword("Salonify123!", ""), false);
  assert.equal(verifyPassword("Salonify123!", "plain-text"), false);
  assert.equal(verifyPassword("Salonify123!", "bcrypt$salt$hash"), false);
  assert.equal(verifyPassword("Salonify123!", "scrypt$salt$nothex!"), false);
  assert.equal(verifyPassword("Salonify123!", "scrypt$salt$abcd"), false);
});

test("uses unique salts per hash", () => {
  const hash1 = hashPassword("SamePassword!");
  const hash2 = hashPassword("SamePassword!");
  assert.notEqual(hash1, hash2);
  assert.equal(verifyPassword("SamePassword!", hash1), true);
  assert.equal(verifyPassword("SamePassword!", hash2), true);
});
