import { Redis } from '@upstash/redis';
import { ApiError } from './http.js';

export interface RateLimiter {
  /** Zählt eine Anfrage; wirft ApiError('rate_limited'), wenn ein Limit erreicht ist. */
  hit(): Promise<void>;
}

export interface Limits {
  perMinute: number;
  perDay: number;
}

type Counter = (key: string, ttlSeconds: number) => Promise<number>;

function limiter(count: Counter, limits: Limits, now: () => Date): RateLimiter {
  return {
    async hit() {
      const d = now();
      const minuteKey = `rl:m:${d.toISOString().slice(0, 16)}`;
      const dayKey = `rl:d:${d.toISOString().slice(0, 10)}`;
      const [m, day] = await Promise.all([count(minuteKey, 120), count(dayKey, 2 * 86400)]);
      if (m > limits.perMinute) throw new ApiError('rate_limited', 'Zu viele Anfragen – bitte kurz warten.');
      if (day > limits.perDay) throw new ApiError('rate_limited', 'Das Tageslimit für KI-Anfragen ist erreicht. Morgen geht es weiter.');
    },
  };
}

/** Upstash Redis (über Vercel-Marketplace oder direkt). Zählt global für die ganze App. */
export function redisLimiter(redis: Redis, limits: Limits, now = () => new Date()): RateLimiter {
  return limiter(
    async (key, ttl) => {
      const n = await redis.incr(key);
      if (n === 1) await redis.expire(key, ttl);
      return n;
    },
    limits,
    now,
  );
}

/** Notlösung ohne Redis: zählt nur innerhalb einer laufenden Funktionsinstanz. */
export function memoryLimiter(limits: Limits, now = () => new Date()): RateLimiter {
  const counts = new Map<string, number>();
  return limiter(
    async (key) => {
      const n = (counts.get(key) ?? 0) + 1;
      counts.set(key, n);
      if (counts.size > 1000) counts.clear();
      return n;
    },
    limits,
    now,
  );
}

let shared: RateLimiter | undefined;

export function limiterFromEnv(env = process.env): RateLimiter {
  if (shared) return shared;
  const limits: Limits = {
    perMinute: Number(env.RATE_LIMIT_PER_MINUTE) || 30,
    perDay: Number(env.RATE_LIMIT_PER_DAY) || 500,
  };
  const url = env.UPSTASH_REDIS_REST_URL ?? env.KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN ?? env.KV_REST_API_TOKEN;
  if (url && token) shared = redisLimiter(new Redis({ url, token }), limits);
  else {
    console.warn('Kein Upstash Redis konfiguriert – Rate-Limit gilt nur pro Funktionsinstanz.');
    shared = memoryLimiter(limits);
  }
  return shared;
}
