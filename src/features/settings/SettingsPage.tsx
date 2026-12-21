import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { PageHeader } from '@/components/PageHeader';
import { Icon, type IconName } from '@/components/Icon';
import { useTheme, type ThemePreference } from '@/lib/theme';
import { requestPersistentStorage } from '@/data/db';
import { setAppSetting, useAppSetting } from '@/data/appSettings';
import { AiSettings } from './AiSettings';
import { Segmented } from '@/components/Segmented';
import { ReminderSettings } from './ReminderSettings';
import { BackupSettings } from './BackupSettings';
import { BulkImportSheet } from '@/features/io/BulkImportSheet';
import { Button } from '@/components/Button';
import { Switch } from '@/components/Switch';

const themeOptions: { value: ThemePreference; label: string; icon: IconName }[] = [
  { value: 'light', label: 'Hell', icon: 'sun' },
  { value: 'dark', label: 'Dunkel', icon: 'moon' },
  { value: 'system', label: 'System', icon: 'monitor' },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-6">
      <h2 className="mb-2 px-1 text-sm font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400">{title}</h2>
      <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">{children}</div>
    </section>
  );
}

function StorageStatus() {
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [usage, setUsage] = useState<string>('');

  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted);
    void navigator.storage?.estimate?.().then((e) => {
      if (e.usage !== undefined) setUsage(`${(e.usage / 1024 / 1024).toLocaleString("de-DE", { maximumFractionDigits: 1 })} MB belegt`);
    });
  }, []);

  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <p className="font-medium">Daten auf diesem Gerät</p>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {persisted ? 'Dauerhaft gespeichert' : 'Browser darf bei Speichermangel löschen'}
          {usage && ` · ${usage}`}
        </p>
      </div>
      {persisted === false && (
        <button
          type="button"
          className="min-h-12 rounded-xl px-3 text-sm font-medium text-primary-600 hover:bg-primary-50 dark:text-primary-400 dark:hover:bg-slate-800"
          onClick={() => void requestPersistentStorage().then(setPersisted)}
        >
          Absichern
        </button>
      )}
    </div>
  );
}

function ImportSettings() {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="font-medium">Dateien importieren</p>
        <p className="text-sm text-slate-500 dark:text-slate-400">Vokabeln und Begriffe – mehrere Dateien auf einmal. Die App sortiert sie selbst ein.</p>
      </div>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Dateien importieren
      </Button>
      <BulkImportSheet open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

function GrammarSettings() {
  const de = useAppSetting('grammarExplainDe');
  return (
    <Switch
      label="Erklärungen auf Deutsch"
      hint="Regeln, Tipps und Begründungen in den Grammatik-Lektionen auf Deutsch. Die Beispielsätze bleiben Englisch."
      checked={de}
      onChange={(v) => void setAppSetting('grammarExplainDe', v)}
    />
  );
}

function StudySettings() {
  const size = useAppSetting('sessionSize');
  const ratio = useAppSetting('deToEnPerCycle');
  return (
    <div className="flex flex-col gap-6">
      <Segmented
        label="Abfragen pro Runde"
        value={size}
        options={[10, 20, 30, 50].map((n) => ({ value: n, label: String(n) }))}
        onChange={(v) => void setAppSetting('sessionSize', v)}
      />
      <Segmented
        label="Abfragerichtung Vokabeln"
        hint="Wie oft Deutsch → Englisch gefragt wird, bevor einmal Englisch → Deutsch kommt."
        value={ratio}
        options={[
          { value: 1, label: '1 : 1' },
          { value: 2, label: '2 : 1' },
          { value: 3, label: '3 : 1' },
        ]}
        onChange={(v) => void setAppSetting('deToEnPerCycle', v)}
      />
    </div>
  );
}

export function SettingsPage() {
  const [theme, setTheme] = useTheme();

  return (
    <>
      <PageHeader title="Einstellungen" />
      <div className="mx-auto max-w-xl px-4">
        <Section title="Grammatik">
          <GrammarSettings />
        </Section>
        <Section title="Darstellung">
          <div role="radiogroup" aria-label="Farbschema" className="grid grid-cols-3 gap-2">
            {themeOptions.map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={theme === o.value}
                onClick={() => setTheme(o.value)}
                className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl text-sm font-medium ring-1 transition ${
                  theme === o.value
                    ? 'bg-primary-50 text-primary-700 ring-primary-500 dark:bg-slate-800 dark:text-primary-400'
                    : 'ring-slate-200 hover:bg-slate-50 dark:ring-slate-700 dark:hover:bg-slate-800'
                }`}
              >
                <Icon name={o.icon} className="size-5" />
                {o.label}
              </button>
            ))}
          </div>
        </Section>
        <Section title="Importieren">
          <ImportSettings />
        </Section>
        <Section title="Lernen">
          <StudySettings />
        </Section>
        <Section title="KI">
          <AiSettings />
        </Section>
        <Section title="Erinnerungen">
          <ReminderSettings />
        </Section>
        <Section title="Speicher">
          <div className="flex flex-col gap-5">
            <StorageStatus />
            <BackupSettings />
          </div>
        </Section>
        <p className="pb-4 text-center text-xs text-slate-500 dark:text-slate-400">
          Explain It · Version {__APP_VERSION__} ·{' '}
          <Link to="/datenschutz" className="underline hover:text-slate-600 dark:hover:text-slate-300">
            Datenschutz
          </Link>
        </p>
      </div>
    </>
  );
}
