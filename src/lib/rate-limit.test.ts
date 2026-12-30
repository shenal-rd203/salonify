import test from "node:test";
import assert from "node:assert/strict";
import { checkRateLimit, resetRateLimiterForTests } from "./rate-limit";

test("allows up to limit, blocks excess with Retry-After, and isolates keys", async () => {
  resetRateLimiterForTests();

  const r1 = await checkRateLimit("ip:1.1.1.1", 2, 60);
  const r2 = await checkRateLimit("ip:1.1.1.1", 2, 60);
  const r3 = await checkRateLimit("ip:1.1.1.1", 2, 60);
  const other = await checkRateLimit("ip:2.2.2.2", 2, 60);

  assert.equal(r1.allowed, true);
  assert.equal(r1.remaining, 1);
  assert.equal(r2.allowed, true);
  assert.equal(r2.remaining, 0);
  assert.equal(r3.allowed, false);
  assert.ok(r3.retryAfterSec >= 1);
  assert.equal(other.allowed, true);
  assert.equal(other.remaining, 1);
});

test("allows requests again after sliding window expires", async () => {
  resetRateLimiterForTests();
  await checkRateLimit("short", 1, 1);
  const blocked = await checkRateLimit("short", 1, 1);
  assert.equal(blocked.allowed, false);

  await new Promise((resolve) => setTimeout(resolve, 1050));
  const after = await checkRateLimit("short", 1, 1);
  assert.equal(after.allowed, true);
});
