# Die App in den Google Play Store bringen (TWA)

Die App ist eine Web-App (PWA). Für den Play Store wird sie in eine **Trusted Web Activity (TWA)** verpackt: eine kleine Android-App, die deine Vercel-Adresse im Vollbild öffnet, ohne Browser-Adressleiste. Inhalt und Updates kommen weiter von Vercel. Du musst die Android-App also nur selten neu hochladen.

> **Brauchst du den Play Store überhaupt?** Für dich allein nicht. Die installierte PWA (Chrome → *App installieren*) kann dasselbe: Vollbild, offline, Benachrichtigungen. Der Play Store lohnt sich, wenn andere die App einfach finden und installieren sollen. Er kostet einmalig 25 US-$ und eine Testphase, siehe unten.

Voraussetzung: Die App läuft auf Vercel (siehe [`DEPLOY.md`](DEPLOY.md)), und `https://deine-app.vercel.app/datenschutz` zeigt deine Kontaktdaten.

---

## Überblick

1. Google-Play-Entwicklerkonto anlegen und verifizieren
2. Android-Paket (AAB) mit **PWABuilder** (im Browser) oder **Bubblewrap** (Kommandozeile) erzeugen
3. App in der Play Console anlegen, Store-Eintrag und Formulare ausfüllen
4. Geschlossenen Test starten (bei neuen privaten Konten Pflicht: mind. 12 Tester, 14 Tage)
5. Digital Asset Links über Vercel-Variablen setzen, damit keine Adressleiste erscheint
6. Produktion beantragen

## 1. Entwicklerkonto

1. <https://play.google.com/console> → Konto erstellen. Als Privatperson wählst du den Typ **Persönlich**.
2. Einmalige Gebühr von **25 US-$** und **Identitätsprüfung** (Ausweis). Google führt 2026/27 zusätzlich eine allgemeine Entwickler-Verifizierung ein, die Play Console führt dich durch die nötigen Schritte.
3. Für neue persönliche Konten gilt (Stand Dezember 2026): Bevor die App öffentlich werden darf, muss ein **geschlossener Test mit mindestens 12 Testern über 14 Tage am Stück** laufen. Plane das ein, z. B. mit Freundinnen und Freunden oder Kommilitonen. Prüfe die aktuelle Regel in der [Play-Console-Hilfe](https://support.google.com/googleplay/android-developer/answer/14151465).

## 2. Android-Paket erzeugen

### Variante A: PWABuilder (empfohlen, ohne Installation)

1. <https://www.pwabuilder.com> → deine Vercel-Adresse eingeben → **Start**.
2. PWABuilder prüft das Manifest. Die App bringt alles mit: Icons inkl. „maskable“, Screenshots, Service Worker, Offline-Funktion, Shortcuts.
3. **Package For Stores → Android → Generate Package**. Einstellungen:
   - **Package ID:** z. B. `de.deinname.explainit`. Wähle sie mit Bedacht: Sie lässt sich später **nicht** ändern.
   - **App name:** `Explain It`, **Short name:** `Explain It`
   - **Display mode:** Standalone, **Notification delegation:** an. Benachrichtigungen erscheinen dann als App-Benachrichtigungen.
   - **Signing key:** *Create new*. PWABuilder erzeugt einen Signaturschlüssel.
4. Du bekommst eine ZIP-Datei mit der `.aab`-Datei, einer `.apk` zum Ausprobieren, dem Schlüssel (`signing.keystore`), den Passwörtern (`signing-key-info.txt`) und einer `assetlinks.json`.

> **Den Signaturschlüssel und seine Passwörter sicher aufbewahren** (Passwort-Manager plus Backup). Sie gehören nicht ins Repository. Ohne sie kannst du keine Updates mehr hochladen. Google bewahrt bei *Play App Signing* den eigentlichen App-Schlüssel auf; dein Schlüssel ist dann der „Upload-Schlüssel“.

### Variante B: Bubblewrap (Kommandozeile)

Bubblewrap braucht Node.js. Beim ersten Start bietet es an, Java und das Android SDK selbst herunterzuladen.

```bash
npm i -g @bubblewrap/cli
mkdir explain-it-twa && cd explain-it-twa
bubblewrap init --manifest https://deine-app.vercel.app/manifest.webmanifest
#   Fragen beantworten (Package ID, App-Name, Farben übernehmen, neuen Schlüssel erzeugen)
bubblewrap build
#   ⇒ app-release-bundle.aab (für Play) und app-release-signed.apk (zum Testen)
```

Diesen Ordner **nicht** in dieses Repository legen: Er enthält den Schlüssel.

## 3. App in der Play Console anlegen

**Alle Apps → App erstellen:** Name `Explain It`, Standardsprache Deutsch, *App*, *Kostenlos*.

### Store-Eintrag (Hauptinhalt)

| Feld | Vorschlag |
|---|---|
| Kurzbeschreibung (max. 80 Zeichen) | `Vokabeln, Grammatik & Fachbegriffe lernen – mit Spaced Repetition und KI` |
| App-Symbol (512×512) | `public/icons/icon-512.png` |
| Vorstellungsgrafik (1024×500) | `docs/store/feature-graphic.png` |
| Telefon-Screenshots (9:16, 1080×1920) | `public/screenshots/1-start.png` … `4-assistent.png` |
| Kategorie | Lernen (Education) |
| Kontakt-E-Mail | deine E-Mail |
| Datenschutzerklärung | `https://deine-app.vercel.app/datenschutz` |

**Vollständige Beschreibung** (anpassen nach Geschmack):

```text
Explain It hilft dir, Sprachen und Fachbegriffe wirklich zu behalten.

VOKABELN (Englisch, Französisch, Spanisch … – du legst die Sprachen selbst an)
• Erst Multiple Choice, dann selbst schreiben – die Karte steigt auf, wenn du sie sicher kannst
• Häufiger Deutsch → Fremdsprache, weil das schwerer ist (einstellbar)
• Synonyme zählen, Rechtschreibung auch
• Optional Umschreibungen, die die KI sinngemäß bewertet

GRAMMATIK
• Deine eigenen Regeln als Datei hochladen
• Kennenlernen → Zuordnen → Übersetzen → Wiederholen
• Die KI prüft deine Übersetzung – inklusive der richtigen Zeitform

FACHBEGRIFFE
• Karten umdrehen, Multiple Choice oder die Erklärung selbst schreiben
• Die KI vergibt 0–10 Punkte und sagt dir, was fehlt

LERNEN MIT SYSTEM
• Spaced Repetition: Was du gut kannst, kommt seltener
• Zieldatum pro Stapel, z. B. die Klausur – die App plant mit
• Lernserie, Statistik und tägliche Erinnerung

KI-ASSISTENT
• Vorlesungsfolien (PDF) oder Fotos hochladen und Karten vorschlagen lassen
• Leere Felder per Knopfdruck ergänzen

PRIVAT
• Deine Karten bleiben auf deinem Gerät – kein Konto, keine Werbung, kein Tracking
• Lernen funktioniert auch offline
• Import/Export als JSON und komplette Sicherung
```

> Die KI-Funktionen brauchen einen Zugangscode für **deinen** Server. Willst du die App anderen anbieten, denk an die Kosten: Jeder, der den Code kennt, nutzt deinen API-Schlüssel. Ohne Code funktioniert alles außer der KI. Dann schätzt man sich bei Freitext-Antworten selbst ein.

### Formulare unter „App-Inhalte“

| Formular | Antwort |
|---|---|
| **Datenschutzerklärung** | `https://deine-app.vercel.app/datenschutz` |
| **App-Zugriff** | „Alle Funktionen sind ohne besonderen Zugriff verfügbar“ gilt **nicht** ganz, weil die KI einen Zugangscode braucht. Wähle *Einige Funktionen sind eingeschränkt* und gib für die Prüfung den Zugangscode mit kurzer Anleitung an: *Einstellungen → KI → Zugangscode → Prüfen*. Ändere den Code nach der Prüfung, wenn du magst. |
| **Werbung** | Nein |
| **Einstufung des Inhalts** | Fragebogen: Kategorie *Bildung/Referenz*, keine Gewalt usw. Fragen nach nutzergenerierten Inhalten: Nutzer können **keine** Inhalte mit anderen teilen. |
| **Zielgruppe** | 18+ (oder 16+). Bei Kindern gelten strengere Regeln. |
| **Nachrichten-App / Finanzen / Gesundheit / Regierungs-App** | Nein |
| **Datensicherheit** | siehe unten |

### Datensicherheit (Data safety)

Nach bestem Wissen über den Code dieser App. **Du** bist für die Angaben verantwortlich. Gleiche sie mit `/datenschutz` ab.

- **Werden Daten erhoben oder geteilt?** Ja, *erhoben* (übertragen an deinen Server und Dienstleister, die in deinem Auftrag arbeiten). *Geteilt* mit Dritten zu eigenen Zwecken: **nein**.
- **Verschlüsselt bei der Übertragung:** Ja (HTTPS).
- **Löschung anfordern:** Ja. Erinnerungen ausschalten löscht die Server-Daten, sonst per E-Mail.
- Datentypen, alle **optional** und nur für **App-Funktionen**:
  - *App-Aktivitäten → Sonstige nutzergenerierte Inhalte*: Antworten und Karteninhalte, die zur KI-Bewertung gesendet werden (nicht gespeichert, nur verarbeitet)
  - *Dateien und Dokumente*: hochgeladene PDFs/Bilder für den Assistenten (nur verarbeitet)
  - *Geräte- oder andere IDs*: Push-Adresse für Erinnerungen
  - *App-Aktivitäten → Sonstige Aktionen*: letzter Lerntag, Serie, Zahl fälliger Karten (für Erinnerungen)
- Kein Standort, keine Kontakte, keine Kontoinformationen, keine Analyse, keine Werbung.

## 4. Geschlossener Test

1. **Testen → Geschlossene Tests → Track erstellen** → Tester per E-Mail-Liste oder Google-Gruppe hinzufügen (mind. 12).
2. **Neuer Release** → die `.aab`-Datei hochladen. Bei der ersten Veröffentlichung *Play App Signing* akzeptieren.
3. Prüfen lassen, dann den Test-Link an die Tester schicken. Sie müssen über den Link beitreten und die App installieren.
4. 14 Tage laufen lassen. Bitte die Tester, die App wirklich zu öffnen und Feedback zu geben. Google achtet auf echte Nutzung.

## 5. Digital Asset Links (keine Adressleiste)

Damit Android der App vertraut und **keine Browser-Adressleiste** anzeigt, muss deine Website bestätigen, dass die App zu ihr gehört. Diese App liefert `/.well-known/assetlinks.json` automatisch aus zwei Vercel-Variablen aus. Du musst also keine Datei hochladen:

1. Play Console → **Testen und veröffentlichen → App-Integrität → App-Signatur**. Dort stehen zwei **SHA-256**-Fingerabdrücke: *App-Signaturschlüssel* (von Google) und *Upload-Schlüssel* (deiner).
2. Vercel → *Settings → Environment Variables*:
   - `TWA_PACKAGE_NAME` = deine Package ID, z. B. `de.deinname.explainit`
   - `TWA_SHA256_FINGERPRINTS` = **beide** Fingerabdrücke, mit Komma getrennt, im Format `AB:CD:…` (32 Paare)
3. **Redeploy**, dann `https://deine-app.vercel.app/.well-known/assetlinks.json` öffnen. Dort muss jetzt deine Package ID mit den Fingerabdrücken stehen, nicht `[]`.
4. App auf dem Testhandy neu öffnen (eventuell vorher den Chrome-Cache löschen). Die Adressleiste ist dann weg.

Prüfen lässt sich die Verknüpfung auch mit Googles *Statement List Tester*: <https://developers.google.com/digital-asset-links/tools/generator>

## 6. Produktion

Nach den 14 Tagen in der Play Console **Produktionszugriff beantragen**. Google fragt nach dem Testverlauf. Nach der Freigabe den Release von *Geschlossener Test* nach *Produktion* übernehmen.

## Updates

- **Inhalt und Funktionen:** kommen automatisch über Vercel. Kein neuer Upload nötig.
- **Neue Android-Hülle** ist nur nötig, wenn sich App-Name, Symbol, Package-Einstellungen ändern oder Google eine neuere Android-Ziel-API verlangt (die Play Console warnt rechtzeitig): in PWABuilder bzw. mit `bubblewrap update && bubblewrap build` neu bauen, die **versionCode** erhöhen und mit **demselben Schlüssel** signieren.

## Häufige Probleme

| Problem | Lösung |
|---|---|
| Adressleiste oben sichtbar | `assetlinks.json` prüfen (Schritt 5): beide Fingerabdrücke, exakter Paketname, Redeploy. |
| „Paketname bereits vergeben“ | Andere Package ID wählen, z. B. mit deinem Namen. |
| Benachrichtigungen kommen nicht | Android-Einstellungen → Apps → Explain It → Benachrichtigungen erlauben; in der App unter *Einstellungen → Erinnerungen* einmal aus- und einschalten. |
| Upload-Schlüssel verloren | In der Play Console unter *App-Signatur* einen neuen Upload-Schlüssel beantragen. Das geht nur mit Play App Signing. |
| Daten aus der Browser-PWA fehlen in der Play-App | Die TWA nutzt Chrome. Meist sind die Daten dieselben (gleiche Adresse). Falls nicht: in der Browser-Version *Einstellungen → Speicher → Sichern*, in der Play-App *Wiederherstellen*. |

## Quellen

- Chrome: [Trusted Web Activities – Quick Start](https://developer.chrome.com/docs/android/trusted-web-activity/quick-start)
- web.dev: [Using a PWA in your Android app](https://web.dev/articles/using-a-pwa-in-your-android-app)
- Google Codelab: [Adding Your PWA to Google Play](https://developers.google.com/codelabs/pwa-in-play)
- Play-Console-Hilfe: [Testanforderungen für neue persönliche Konten](https://support.google.com/googleplay/android-developer/answer/14151465)
- Android: [Developer verification](https://developer.android.com/developer-verification/guides)
