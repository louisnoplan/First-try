# Lernerinnerungen einrichten (Push-Nachrichten)

Die App kann dich täglich zu einer festen Uhrzeit ans Lernen erinnern, aber **nur an Tagen, an denen du noch nicht gelernt hast**. Der Text passt sich an, z. B. „🔥 9 Tage in Folge – mach weiter! … 12 Karten sind fällig.“

Voraussetzung: Die App läuft schon auf Vercel und der Zugangscode funktioniert (siehe [`KI-EINRICHTUNG.md`](KI-EINRICHTUNG.md), Schritte 1–5). Dauer: etwa 15 Minuten.

## So funktioniert es

1. Dein Handy meldet sich beim Push-Dienst des Browsers an (Google bzw. Apple). Dein Server speichert diese Anmeldung in **Upstash Redis**, zusammen mit Uhrzeit, Zeitzone und deinem letzten Lernstand: gelernt am, Serie und Zahl der fälligen Karten. Die Karten selbst bleiben auf dem Gerät.
2. Ein kostenloser **Zeitdienst** (cron-job.org) ruft alle 15 Minuten `https://deine-app.vercel.app/api/reminders/cron` auf.
3. Der Server prüft, ob deine Uhrzeit erreicht ist und du heute noch nicht gelernt hast. Wenn ja, schickt er **eine** Erinnerung. Pro Tag kommt höchstens eine.

## 1. Upstash Redis verbinden

Hast du in `KI-EINRICHTUNG.md` Schritt 4 schon erledigt, kannst du diesen Schritt überspringen. Für Erinnerungen ist Redis **Pflicht**:
Vercel-Projekt → **Storage → Create Database → Upstash for Redis** → kostenlos, Region Frankfurt → mit dem Projekt verbinden.

## 2. Schlüssel für Push-Nachrichten erzeugen (VAPID)

Push-Nachrichten werden mit einem Schlüsselpaar signiert. Erzeuge es selbst, so bleibt der private Schlüssel nur bei dir.

**Variante A, ohne Installation (Browser):**
1. Deine App `https://deine-app.vercel.app` im **Computer-Browser** öffnen (Chrome, Edge oder Firefox).
2. Mit **F12** die Entwicklertools öffnen und zum Reiter **Console** wechseln. Bei Chrome musst du eventuell zuerst `allow pasting` eintippen.
3. Diesen Code einfügen und Enter drücken:

   ```js
   (async () => {
     const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
     const pub = new Uint8Array(await crypto.subtle.exportKey('raw', k.publicKey));
     const b64 = (a) => btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
     console.log('VAPID_PUBLIC_KEY=' + b64(pub) + '\nVAPID_PRIVATE_KEY=' + (await crypto.subtle.exportKey('jwk', k.privateKey)).d);
   })();
   ```
4. Die zwei ausgegebenen Zeilen kopierst du direkt nach Vercel (Schritt 3). Speichere sie nirgends sonst.

**Variante B, mit Node.js:** `npx web-push generate-vapid-keys`

> Den **privaten** Schlüssel niemals ins Repository, in die App oder in einen Chat kopieren. Er gehört nur in Vercel.

## 3. Umgebungsvariablen in Vercel

Vercel-Projekt → **Settings → Environment Variables**:

| Name | Wert |
|---|---|
| `VAPID_PUBLIC_KEY` | öffentlicher Schlüssel aus Schritt 2 |
| `VAPID_PRIVATE_KEY` | privater Schlüssel aus Schritt 2 |
| `VAPID_SUBJECT` | `mailto:` + deine E-Mail-Adresse, z. B. `mailto:name@example.com`. Die Push-Dienste melden sich dort nur bei Problemen. |
| `CRON_SECRET` | ein langes, zufälliges Passwort für den Zeitdienst, mind. 32 Zeichen (z. B. aus einem Passwort-Manager) |

Danach **Deployments → … → Redeploy**, damit die Variablen gelten.

## 4. Zeitdienst einrichten (cron-job.org, kostenlos)

> Vercels eigene Cron-Jobs laufen im kostenlosen Plan nur **einmal am Tag** und taugen daher nicht für eine frei wählbare Uhrzeit.

1. Auf <https://cron-job.org> kostenlos registrieren → **Create cronjob**.
2. **URL:** `https://deine-app.vercel.app/api/reminders/cron`
3. **Execution schedule:** *Every 15 minutes*.
4. Reiter **Advanced** → **Headers** → *Add header*:
   - Key: `Authorization`
   - Value: `Bearer ` + dein `CRON_SECRET` (mit Leerzeichen nach „Bearer“)
5. Speichern. Mit **Test run** prüfen: Die Antwort sollte so aussehen: `{"checked":0,"sent":0,"removed":0,"failed":0}`. `401` bedeutet, der Header stimmt nicht. `500` mit „not_configured“ bedeutet, dass eine Variable fehlt oder noch nicht neu deployt wurde.

## 5. In der App einschalten

1. **Android:** Die App über Chrome öffnen, am besten installiert (Menü → *Zum Startbildschirm hinzufügen*).
   **iPhone/iPad (ab iOS 16.4):** In Safari **Teilen → Zum Home-Bildschirm**. Push funktioniert auf iOS **nur** in der installierten App.
2. **Einstellungen → Erinnerungen**: Uhrzeit wählen → **Tägliche Erinnerung** einschalten → Benachrichtigungen erlauben.
3. **Testnachricht senden**: Die Nachricht sollte nach wenigen Sekunden erscheinen.

Jedes Gerät meldet sich einzeln an. Möchtest du auf Handy und Tablet erinnert werden, schalte es auf beiden ein.

## Fehlerbehebung

| Problem | Lösung |
|---|---|
| „Für Erinnerungen fehlen … die VAPID-Schlüssel“ | Variablen aus Schritt 3 eintragen und **neu deployen**. |
| „… braucht der Server Upstash Redis“ | Schritt 1. |
| Testnachricht kommt, die tägliche nicht | Zeitdienst prüfen (Schritt 4, *History* in cron-job.org). Hast du an dem Tag schon gelernt, kommt absichtlich keine. Die Nachricht kommt nur innerhalb von 3 Stunden nach der gewählten Uhrzeit. |
| „Benachrichtigungen sind blockiert“ | In den Handy-Einstellungen bei Chrome bzw. der App Benachrichtigungen erlauben, App neu öffnen. |
| iPhone: Schalter fehlt | App über *Zum Home-Bildschirm* installieren und von dort öffnen. |
| Nach Neuinstallation keine Nachrichten | Erinnerung in den Einstellungen einmal aus- und wieder einschalten. |

Datenschutz: Gespeichert werden nur die Push-Adresse des Geräts, Uhrzeit, Zeitzone, das Datum des letzten Lerntags, die Serie und die Zahl der fälligen Karten. Beim Ausschalten wird der Eintrag gelöscht. Abgelaufene Anmeldungen entfernt der Server automatisch.
