import { useLiveQuery } from 'dexie-react-hooks';
import { settings } from './repositories';
import { SRS } from '@/domain/srs/config';

/** Einstellungen mit Standardwerten. */
export const APP_SETTINGS: { sessionSize: number; deToEnPerCycle: number; accessCode: string; aiGrading: boolean } = {
  /** Abfragen pro Lernrunde */
  sessionSize: 20,
  /** DE→EN-Abfragen je EN→DE-Abfrage */
  deToEnPerCycle: SRS.deToEnPerCycle,
  /** Selbstgewählter Zugangscode für die KI-Funktionen (steht nur auf diesem Gerät) */
  accessCode: '',
  /** KI-Bewertung verwenden (sonst Selbsteinschätzung) */
  aiGrading: true,
};

export type AppSettingKey = keyof typeof APP_SETTINGS;
type Value<K extends AppSettingKey> = (typeof APP_SETTINGS)[K];

export const getAppSetting = <K extends AppSettingKey>(key: K): Promise<Value<K>> =>
  settings.get<Value<K>>(key, APP_SETTINGS[key]);

export const setAppSetting = <K extends AppSettingKey>(key: K, value: Value<K>): Promise<void> => settings.set(key, value);

export function useAppSetting<K extends AppSettingKey>(key: K): Value<K> {
  return useLiveQuery(() => getAppSetting(key), [key]) ?? APP_SETTINGS[key];
}
