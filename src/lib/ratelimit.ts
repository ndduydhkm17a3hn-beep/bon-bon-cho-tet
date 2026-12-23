import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

export interface RateLimitResult {
  success: boolean;
  remaining: number;
  reset: number;
}

const LOCKET_MAX_REQUESTS = 5;
const LOCKET_WINDOW_MS = 15 * 60 * 1000;

let cachedUpstashLimiter: Ratelimit | null = null;

function getUpstashLimiter(): Ratelimit | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    return null;
  }

  if (!cachedUpstashLimiter) {
    const redis = new Redis({ url, token });
    cachedUpstashLimiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(LOCKET_MAX_REQUESTS, "15 m"),
      prefix: "tet-recap:locket-sync",
    });
  }

  return cachedUpstashLimiter;
}

const globalForRateLimit = globalThis as typeof globalThis & {
  __tetLocketRateLimitMap?: Map<string, number[]>;
};

function getMemoryStore(): Map<string, number[]> {
  if (!globalForRateLimit.__tetLocketRateLimitMap) {
    globalForRateLimit.__tetLocketRateLimitMap = new Map<string, number[]>();
  }
  return globalForRateLimit.__tetLocketRateLimitMap;
}

function checkInMemoryRateLimit(identifier: string): RateLimitResult {
  const store = getMemoryStore();
  const now = Date.now();
  const cutoff = now - LOCKET_WINDOW_MS;

  // Opportunistic cleanup to keep memory bounded in long-lived dev processes
  if (store.size > 1000) {
    for (const [key, timestamps] of store.entries()) {
      const fresh = timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) {
        store.delete(key);
      } else {
        store.set(key, fresh);
      }
    }
  }

  const existing = (store.get(identifier) ?? []).filter((ts) => ts > cutoff);

  if (existing.length >= LOCKET_MAX_REQUESTS) {
    const oldest = existing[0] ?? now;
    store.set(identifier, existing);
    return {
      success: false,
      remaining: 0,
      reset: oldest + LOCKET_WINDOW_MS,
    };
  }

  existing.push(now);
  store.set(identifier, existing);

  return {
    success: true,
    remaining: Math.max(0, LOCKET_MAX_REQUESTS - existing.length),
    reset: (existing[0] ?? now) + LOCKET_WINDOW_MS,
  };
}

/**
 * Sliding-window rate limit for Locket sync requests: 5 requests / 15 minutes.
 * Uses Upstash Redis when configured, falling back to an in-memory Map in local dev.
 */
export async function checkLocketRateLimit(
  identifier: string
): Promise<RateLimitResult> {
  const normalizedKey = identifier.trim() || "anonymous";
  const upstashLimiter = getUpstashLimiter();

  if (upstashLimiter) {
    try {
      const result = await upstashLimiter.limit(normalizedKey);
      return {
        success: result.success,
        remaining: result.remaining,
        reset: result.reset,
      };
    } catch {
      // Fall back to in-memory limiter if Upstash is temporarily unreachable
      return checkInMemoryRateLimit(normalizedKey);
    }
  }

  return checkInMemoryRateLimit(normalizedKey);
}
