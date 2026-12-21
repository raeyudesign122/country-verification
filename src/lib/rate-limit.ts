import { createHmac, randomBytes } from "node:crypto";

interface Bucket {
  count: number;
  resetAt: number;
}

const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 10;
const MAX_BUCKETS = 2_000;

// Ephemeral per-instance salt held only in memory; never persisted or logged.
const instanceSalt = randomBytes(32);
const buckets = new Map<string, Bucket>();

function deriveEphemeralKey(identifier: string): string {
  return createHmac("sha256", instanceSalt).update(identifier).digest("base64url");
}

function pruneExpired(now: number): void {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) {
      buckets.delete(key);
    }
  }
}

/**
 * In-memory, ephemeral rate limiter that hashes the visitor key with a
 * per-instance random salt so raw IP addresses are never stored even in RAM.
 */
export function checkRateLimit(
  identifier: string,
  options?: { maxRequests?: number; windowMs?: number; now?: number }
): { allowed: boolean } {
  const now = options?.now ?? Date.now();
  const maxRequests = options?.maxRequests ?? MAX_REQUESTS_PER_WINDOW;
  const windowMs = options?.windowMs ?? WINDOW_MS;

  if (buckets.size >= MAX_BUCKETS) {
    pruneExpired(now);
    if (buckets.size >= MAX_BUCKETS) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey !== undefined) {
        buckets.delete(oldestKey);
      }
    }
  }

  const key = deriveEphemeralKey(identifier);
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true };
  }

  if (existing.count >= maxRequests) {
    return { allowed: false };
  }

  existing.count += 1;
  return { allowed: true };
}

/**
 * Clears ephemeral in-memory buckets (intended for automated tests).
 */
export function resetRateLimiter(): void {
  buckets.clear();
}
