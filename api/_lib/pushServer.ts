import { createHash, timingSafeEqual } from 'node:crypto';
import { Redis } from '@upstash/redis';
import { sendNotification } from 'web-push';
import { ApiError } from './http.js';
import type { PushSender, ReminderStore, StoredReminder } from './reminders.js';

const HASH_KEY = 'push:reminders';

/** Kennung einer Anmeldung: Hash des Push-Endpunkts (der Endpunkt selbst ist geheim genug, nicht loggen). */
export const reminderId = (endpoint: string) => createHash('sha256').update(endpoint).digest('hex').slice(0, 32);

export function redisFromEnv(env = process.env): Redis | undefined {
  const url = env.UPSTASH_REDIS_REST_URL ?? env.KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN ?? env.KV_REST_API_TOKEN;
  return url && token ? new Redis({ url, token }) : undefined;
}

export function redisStore(redis: Redis): ReminderStore {
  return {
    async get(id) {
      return (await redis.hget<StoredReminder>(HASH_KEY, id)) ?? undefined;
    },
    async put(r) {
      await redis.hset(HASH_KEY, { [r.id]: r });
    },
    async remove(id) {
      await redis.hdel(HASH_KEY, id);
    },
    async list() {
      const all = await redis.hgetall<Record<string, StoredReminder>>(HASH_KEY);
      return all ? Object.values(all) : [];
    },
    count: () => redis.hlen(HASH_KEY),
  };
}

export function storeFromEnv(env = process.env): ReminderStore {
  const redis = redisFromEnv(env);
  if (!redis) throw new ApiError('not_configured', 'Für Erinnerungen braucht der Server Upstash Redis (siehe Anleitung).');
  return redisStore(redis);
}

export function vapidFromEnv(env = process.env) {
  const publicKey = env.VAPID_PUBLIC_KEY;
  const privateKey = env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) throw new ApiError('not_configured', 'Für Erinnerungen fehlen auf dem Server die VAPID-Schlüssel (siehe Anleitung).');
  return { publicKey, privateKey, subject: env.VAPID_SUBJECT || 'mailto:admin@example.com' };
}

/** Optionen für jede Nachricht: 4 h gültig (danach ist die Erinnerung sinnlos). */
export const pushOptions = (vapid: ReturnType<typeof vapidFromEnv>) => ({ vapidDetails: vapid, TTL: 4 * 3600, timeout: 10_000 });

export function webPushSender(vapid: ReturnType<typeof vapidFromEnv>, send: typeof sendNotification = sendNotification): PushSender {
  return {
    async send(subscription, payload) {
      try {
        await send(subscription, JSON.stringify(payload), pushOptions(vapid));
        return 'ok';
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) return 'gone';
        console.error('Push fehlgeschlagen', status ?? e);
        return 'error';
      }
    },
  };
}

/** Prüft „Authorization: Bearer <CRON_SECRET>“ (so ruft auch Vercel Cron auf). */
export function checkCronSecret(request: Request, expected: string | undefined) {
  if (!expected) throw new ApiError('not_configured', 'CRON_SECRET ist auf dem Server nicht gesetzt.');
  const got = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const a = createHash('sha256').update(got).digest();
  const b = createHash('sha256').update(expected).digest();
  if (!timingSafeEqual(a, b)) throw new ApiError('unauthorized', 'Falscher Schlüssel.');
}
