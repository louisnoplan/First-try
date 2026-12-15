import type { Deps } from './handler.js';
import { reminderApi } from './reminderApi.js';
import { reminderId, storeFromEnv, vapidFromEnv, webPushSender } from './pushServer.js';

/** Erinnerungs-Endpunkte zählen nicht gegen das KI-Limit (kein KI-Aufruf). */
export const reminderDeps = (): Deps => ({ accessCode: process.env.APP_ACCESS_CODE, limiter: () => ({ hit: async () => {} }) });

export const reminderApiFromEnv = () =>
  reminderApi({ store: () => storeFromEnv(), sender: () => webPushSender(vapidFromEnv()), id: reminderId });
