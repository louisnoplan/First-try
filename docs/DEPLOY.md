# Veröffentlichen (Deploy) – Gesamtübersicht

Diese Seite führt dich in der richtigen Reihenfolge durch alles, was nötig ist, damit die App unter einer eigenen Adresse läuft. Die Details zu einzelnen Teilen stehen in:

- [`KI-EINRICHTUNG.md`](KI-EINRICHTUNG.md) – API-Schlüssel, Zugangscode, Kosten
- [`ERINNERUNGEN.md`](ERINNERUNGEN.md) – Push-Benachrichtigungen und Zeitdienst
- [`PLAY-STORE.md`](PLAY-STORE.md) – optional: die App in den Google Play Store bringen

> **Grundregel:** Geheime Werte (API-Schlüssel, privater Push-Schlüssel, `CRON_SECRET`, Zugangscode) kommen **nur** in die Vercel-Einstellungen. Nie ins Repository, nie in die App, nie in einen Chat.

## Checkliste

| # | Schritt | Pflicht? | Dauer |
|---|---|---|---|
| 1 | Code auf den Branch bringen, den Vercel veröffentlicht | ja | 2 Min. |
| 2 | Projekt in Vercel anlegen | ja | 5 Min. |
| 3 | Umgebungsvariablen eintragen | ja (für KI) | 5 Min. |
| 4 | Upstash Redis verbinden | empfohlen, für Erinnerungen Pflicht | 3 Min. |
| 5 | Deployen und prüfen | ja | 3 Min. |
| 6 | Auf dem Handy installieren und freischalten | ja | 2 Min. |
| 7 | Erinnerungen einrichten | optional | 15 Min. |
| 8 | Play Store | optional | einige Stunden + 14 Tage Testphase |

## 1. Branch

Vercel veröffentlicht standardmäßig den Branch **`main`**. Die App liegt derzeit auf `claude/elegant-franklin-sl4q4v`. Zwei Möglichkeiten:

- **Empfohlen:** Auf GitHub einen Pull Request von `claude/elegant-franklin-sl4q4v` nach `main` erstellen und mergen.
- **Oder:** In Vercel unter *Settings → Git → Production Branch* den Branch-Namen eintragen.

## 2. Projekt in Vercel anlegen

1. <https://vercel.com> → mit GitHub anmelden (kostenloser *Hobby*-Plan).
2. **Add New… → Project** → Repository `First-try` → **Import**. Als *Project Name* z. B. `explain-it` eintragen – daraus wird die Adresse `https://explain-it….vercel.app`.
3. Framework **Vite** wird erkannt. Build Command (`npm run build`) und Output (`dist`) nicht ändern.

## 3. Umgebungsvariablen

*Settings → Environment Variables* (für *Production*, bei Bedarf auch *Preview*):

| Variable | Wofür | Pflicht | Geheim |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | Claude API (KI-Bewertung, Assistent) | für KI | **ja** |
| `APP_ACCESS_CODE` | dein selbstgewählter Zugangscode | für KI | **ja** |
| `CLAUDE_MODEL` | anderes Modell, Standard `claude-haiku-5-5` | nein | nein |
| `CLAUDE_MODEL_ASSISTANT` | eigenes Modell nur für den Assistenten | nein | nein |
| `RATE_LIMIT_PER_MINUTE` / `RATE_LIMIT_PER_DAY` | KI-Anfragen begrenzen (Standard 30 / 500) | nein | nein |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` | Upstash Redis (trägt Vercel in Schritt 4 selbst ein) | s. Schritt 4 | **ja** |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | Push-Erinnerungen | für Erinnerungen | privater Schlüssel **ja** |
| `CRON_SECRET` | Schutz des Zeitdienst-Aufrufs | für Erinnerungen | **ja** |
| `VITE_CONTACT_NAME` / `VITE_CONTACT_EMAIL` | Kontakt in der Datenschutzerklärung (`/datenschutz`) | für Play Store | nein (öffentlich sichtbar) |
| `TWA_PACKAGE_NAME` / `TWA_SHA256_FINGERPRINTS` | Verknüpfung mit der Play-Store-App | nur Play Store | nein |
| `GRAMMAR_GUEST_ACCESS` | `true` = auch Gast-Codes dürfen die Grammatik-Bibliothek laden (Standard: aus, nur Hauptcode) | nein | nein |

Eine Vorlage aller Namen ohne Werte steht in [`.env.example`](../.env.example).

**Grammatik-Bibliothek und Gäste:** Kapitel laden (`/api/grammar/*`) darf standardmäßig nur der Hauptcode. Gäste bekommen 403 („Die Grammatik-Bibliothek ist nur mit dem Hauptcode verfügbar.“) und sehen in der App einen freundlichen Hinweis; schon geladene Kapitel bleiben nutzbar. Mit `GRAMMAR_GUEST_ACCESS=true` (danach Redeploy) dürfen auch gültige Gast-Codes laden. Abgelaufene oder falsche Codes bekommen weiter 401. Die Regel steht an einer Stelle: `api/_lib/grammarAccess.ts`.

**Grammatik-Inhalte ändern:** Die Kapitel liegen in `api/_content/grammar/` und werden nur von der Serverfunktion gelesen, nicht in die App gebaut. Nach einer Änderung `version` im Kapitel erhöhen, `npm run check:content` laufen lassen und pushen – Vercel deployt neu, die App bietet dann „Aktualisieren“ an. Ein Redeploy ist nur für geänderte Variablen nötig.

> Variablen mit `VITE_` landen beim Bauen in der App und sind öffentlich. Dort nie etwas Geheimes eintragen. Nach jeder Änderung an Variablen: **Deployments → … → Redeploy**.

## 4. Upstash Redis

*Storage → Create Database → Upstash for Redis* → kostenloser Plan, Region **Frankfurt** → mit dem Projekt verbinden. Damit gilt das Rate-Limit zuverlässig, und die Erinnerungen werden gespeichert.

## 5. Deployen und prüfen

Nach dem Deploy bekommst du eine Adresse wie `https://first-try-xyz.vercel.app`. Prüfe:

- [ ] Die Startseite lädt, und unten ist die Navigation zu sehen.
- [ ] `https://…/datenschutz` zeigt deine Kontaktdaten (sonst `VITE_CONTACT_*` setzen und neu deployen).
- [ ] In der App unter *Einstellungen → KI* den Zugangscode eintragen → **Prüfen** → „Verbunden“.
- [ ] Optional: eine Lernrunde mit einer getippten Antwort, bei der die KI bewertet.

## 6. Auf dem Handy installieren

- **Android (Chrome):** Adresse öffnen → Menü ⋮ → **App installieren** bzw. **Zum Startbildschirm hinzufügen**.
- **iPhone (Safari):** Teilen → **Zum Home-Bildschirm**.

Die App läuft danach im Vollbild und funktioniert auch offline (Lernen, Multiple Choice, Durchblättern). Wenn du wieder online bist, bewertet die KI offline gegebene Antworten nach.

**Wichtig: Deine Karten liegen nur auf dem Gerät.** Unter *Einstellungen → Speicher* kannst du:

- **Absichern** antippen, damit der Browser die Daten nicht bei Speichermangel löscht.
- Ab und zu eine **Sicherung** exportieren, z. B. nach Google Drive. Mit **Wiederherstellen** holst du alles auf ein neues Handy.

## 7. Erinnerungen

Siehe [`ERINNERUNGEN.md`](ERINNERUNGEN.md): Push-Schlüssel erzeugen, Variablen setzen, cron-job.org einrichten, in der App einschalten.

## Updates

Jeder Push auf den Production-Branch löst automatisch einen neuen Deploy aus. Die installierte App zeigt dann unten **„Eine neue Version ist verfügbar.“** mit dem Knopf **Aktualisieren**. Deine Daten bleiben dabei erhalten.

Rückgängig machen: *Deployments* → älteren Deploy → **Promote to Production**.

## Eigene Domain (optional)

*Settings → Domains* → Domain eintragen und den DNS-Eintrag bei deinem Domain-Anbieter setzen, wie Vercel es anzeigt. Achtung: Die App unter einer neuen Adresse hat **eigene, leere** Daten. Exportiere vorher eine Sicherung und stelle sie unter der neuen Adresse wieder her. Push-Erinnerungen musst du dort neu einschalten.

## Kosten

| Dienst | Kosten |
|---|---|
| Vercel Hobby | kostenlos (für private, nicht-kommerzielle Nutzung) |
| Upstash Redis | kostenlos im Rahmen des Free-Plans |
| cron-job.org | kostenlos |
| Claude API (Haiku) | grob 0,02–0,03 Cent pro Bewertung, 0,2–0,5 Cent pro Karten-Erstellung aus Folien – Details in `KI-EINRICHTUNG.md` |
| Google Play (optional) | einmalig 25 US-$ |

Tipp: In der Claude Console unter *Limits* ein monatliches Ausgabenlimit setzen.

## Fehlerbehebung

| Problem | Ursache / Lösung |
|---|---|
| Build schlägt fehl | Unter *Deployments* das Build-Log öffnen. Meist ist eine falsche Node-Version eingestellt: unter *Settings → General → Node.js Version* die neueste LTS wählen. |
| „No more than 12 Serverless Functions“ | Der Hobby-Plan erlaubt höchstens 12 Functions. Die App nutzt 7 (`grade/[kind]`, `grammar/[name]` und `reminders/[action]` bündeln mehrere Endpunkte). Neue Endpunkte deshalb in eine dieser Dateien aufnehmen statt neue Dateien unter `api/` anzulegen. |
| „Der Server ist noch nicht eingerichtet“ | `ANTHROPIC_API_KEY` bzw. `APP_ACCESS_CODE` fehlt oder es wurde nicht neu deployt. |
| „Der Zugangscode stimmt nicht“ | Tippfehler; Groß-/Kleinschreibung beachten. |
| KI antwortet nicht / „nicht erreichbar“ | In der Claude Console Guthaben und Schlüssel prüfen; *Vercel → Logs* ansehen. |
| Alte Version wird angezeigt | App schließen und neu öffnen bzw. auf „Aktualisieren“ tippen. |
| Seite bleibt weiß | *Einstellungen* des Browsers → Website-Daten **nicht** löschen (sonst sind die Karten weg). Erst „Neu laden“ versuchen und die Vercel-Logs prüfen. |
