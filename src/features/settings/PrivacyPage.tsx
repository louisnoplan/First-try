import type { ReactNode } from 'react';
import { PageHeader } from '@/components/PageHeader';

const name = import.meta.env.VITE_CONTACT_NAME?.trim();
const email = import.meta.env.VITE_CONTACT_EMAIL?.trim();

function H({ children }: { children: ReactNode }) {
  return <h2 className="mt-6 mb-2 text-lg font-semibold">{children}</h2>;
}

/**
 * Datenschutzerklärung – auch als öffentliche Adresse für den Play Store.
 * Kontaktdaten kommen aus VITE_CONTACT_NAME / VITE_CONTACT_EMAIL (Vercel).
 */
export function PrivacyPage() {
  return (
    <>
      <PageHeader title="Datenschutz" back="/einstellungen" />
      <article className="mx-auto max-w-xl px-4 pb-10 text-[0.95rem] leading-relaxed text-slate-700 dark:text-slate-300">
        <p className="text-sm text-slate-500 dark:text-slate-400">Stand: Dezember 2026</p>

        <H>Verantwortlich</H>
        {name || email ? (
          <p>
            {name}
            {name && email && <br />}
            {email && (
              <a className="text-primary-600 underline dark:text-primary-400" href={`mailto:${email}`}>
                {email}
              </a>
            )}
          </p>
        ) : (
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-amber-900 dark:bg-amber-950/50 dark:text-amber-100">
            Kontaktdaten fehlen noch: In Vercel die Variablen VITE_CONTACT_NAME und VITE_CONTACT_EMAIL setzen und neu deployen.
          </p>
        )}

        <H>Das Wichtigste in Kürze</H>
        <ul className="list-disc space-y-1 pl-5">
          <li>Deine Stapel, Karten, dein Lernstand und deine Statistik werden nur auf deinem Gerät gespeichert.</li>
          <li>Es gibt kein Benutzerkonto, keine Werbung, kein Tracking, keine Analyse-Dienste und keine Cookies.</li>
          <li>Nur wenn du KI-Funktionen oder Erinnerungen nutzt, werden die dafür nötigen Daten an den Server dieser App und von dort an die unten genannten Dienste übertragen.</li>
        </ul>

        <H>Speicherung auf deinem Gerät</H>
        <p>
          Die App speichert ihre Daten im Browser-Speicher (IndexedDB) deines Geräts. Sie verlassen das Gerät nur, wenn du sie selbst exportierst
          oder eine der folgenden Funktionen nutzt. Du kannst sie jederzeit löschen, indem du die App deinstallierst bzw. die Website-Daten im Browser
          löschst.
        </p>

        <H>Hosting</H>
        <p>
          Die App wird bei Vercel Inc. (USA) bereitgestellt. Beim Aufruf verarbeitet Vercel technisch notwendige Daten wie IP-Adresse, Zeitpunkt
          und Browsertyp, um die Seite auszuliefern und vor Missbrauch zu schützen (berechtigtes Interesse, Art. 6 Abs. 1 lit. f DSGVO). Die
          Übermittlung in die USA erfolgt auf Grundlage des EU-US Data Privacy Framework bzw. von Standardvertragsklauseln.
        </p>

        <H>KI-Bewertung und KI-Assistent</H>
        <p>
          Wenn du einen Zugangscode eingetragen hast und eine Antwort bewerten lässt, Felder vorschlagen lässt oder Karten aus einer Datei erstellst,
          werden die dafür nötigen Inhalte – die Karte, deine Antwort bzw. die hochgeladene Datei oder der Text – über den Server dieser App an
          Anthropic PBC (USA, Claude API) übermittelt und dort verarbeitet. Laut Anthropic werden Daten aus der API nicht zum Training von Modellen
          verwendet und nur begrenzte Zeit gespeichert. Lade deshalb keine Dateien mit sensiblen personenbezogenen Daten hoch. Rechtsgrundlage ist
          deine Nutzung der Funktion (Art. 6 Abs. 1 lit. b DSGVO). Ohne Zugangscode findet keine Übertragung statt.
        </p>
        <p className="mt-2">
          Um Missbrauch zu begrenzen, zählt der Server die Anfragen pro Minute und Tag (Upstash Redis). Dabei werden keine Inhalte und keine
          IP-Adressen gespeichert.
        </p>

        <H>Lernerinnerungen</H>
        <p>
          Schaltest du Erinnerungen ein, speichert der Server (Upstash Redis) die Push-Adresse deines Geräts, die gewählte Uhrzeit, deine Zeitzone,
          das Datum deines letzten Lerntags, deine Lernserie und die Zahl der fälligen Karten. Die Benachrichtigung wird über den Push-Dienst deines
          Browsers bzw. Betriebssystems zugestellt (z. B. Google Firebase Cloud Messaging, Apple Push Notification Service, Mozilla). Beim Ausschalten
          werden diese Daten gelöscht; ungültig gewordene Anmeldungen löscht der Server automatisch.
        </p>

        <H>Deine Rechte</H>
        <p>
          Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch sowie das
          Recht, dich bei einer Datenschutz-Aufsichtsbehörde zu beschweren. Da die App keine Konten kennt, sind die auf dem Server gespeicherten Daten
          nur über dein Gerät zuzuordnen – schalte Erinnerungen aus, um sie zu löschen, oder schreib an die oben genannte Adresse.
        </p>
      </article>
    </>
  );
}
