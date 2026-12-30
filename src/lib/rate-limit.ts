import { randomUUID } from "node:crypto";

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
};

const memoryBuckets = new Map<string, number[]>();

export function resetRateLimiterForTests() {
  memoryBuckets.clear();
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

function checkMemoryRateLimit(
  key: string,
  limit: number,
  windowSec: number,
  now = Date.now(),
): RateLimitResult {
  const windowMs = windowSec * 1000;
  const cutoff = now - windowMs;

  if (memoryBuckets.size > 5000) {
    for (const [k, stamps] of memoryBuckets.entries()) {
      const kept = stamps.filter((t) => t > cutoff);
      if (kept.length === 0) memoryBuckets.delete(k);
      else memoryBuckets.set(k, kept);
    }
  }

  const existing = (memoryBuckets.get(key) ?? []).filter((t) => t > cutoff);
  if (existing.length >= limit) {
    const oldest = existing[0] ?? now;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000),
    );
    memoryBuckets.set(key, existing);
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  existing.push(now);
  memoryBuckets.set(key, existing);
  return {
    allowed: true,
    remaining: Math.max(0, limit - existing.length),
    retryAfterSec: 0,
  };
}

export async function checkRateLimit(
  key: string,
  limit: number,
  windowSec: number,
): Promise<RateLimitResult> {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (url && token) {
    try {
      const now = Date.now();
      const windowMs = windowSec * 1000;
      const redisKey = `rl:${key}`;
      const member = `${now}-${randomUUID()}`;
      const res = await fetch(`${url.replace(/\/$/, "")}/pipeline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          ["ZREMRANGEBYSCORE", redisKey, "-inf", String(now - windowMs)],
          ["ZADD", redisKey, String(now), member],
          ["ZCARD", redisKey],
          ["EXPIRE", redisKey, String(windowSec + 10)],
        ]),
      });
      if (res.ok) {
        const results = (await res.json()) as { result?: number }[];
        const count = Number(results[2]?.result ?? 0);
        if (count > limit) {
          return {
            allowed: false,
            remaining: 0,
            retryAfterSec: Math.max(1, Math.ceil(windowSec / 2)),
          };
        }
        return {
          allowed: true,
          remaining: Math.max(0, limit - count),
          retryAfterSec: 0,
        };
      }
    } catch {
      // Fall back to in-memory limiter if Upstash is temporarily unreachable
    }
  }

  return checkMemoryRateLimit(key, limit, windowSec);
}

export function rateLimitExceededResponse(retryAfterSec: number) {
  return Response.json(
    {
      error: "Too many requests. Please wait a moment and try again.",
    },
    {
      status: 429,
      headers: {
        "Cache-Control": "no-store",
        "Retry-After": String(retryAfterSec),
        "X-RateLimit-Remaining": "0",
      },
    },
  );
}
