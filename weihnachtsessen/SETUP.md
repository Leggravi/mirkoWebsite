# Weihnachtsessen: Einrichtung Schritt für Schritt

Dauer: etwa 30 Minuten. Alles ist kostenlos (GitHub Pages und der Gratis-Tarif von Cloudflare reichen für eure Familie locker).

So hängt es zusammen:

- **GitHub Pages** zeigt die Webseite (`index.html` und die Dateien daneben).
- **Cloudflare Worker** (`worker/`) ist das Backend. Er nimmt Stimmen und Kommentare entgegen.
- **Cloudflare D1** ist die Datenbank, in der alles gespeichert wird.

Du brauchst: deinen GitHub-Account, einen kostenlosen Cloudflare-Account und [Node.js](https://nodejs.org) (die LTS-Version, einfach installieren).

---

## 1. Seite auf GitHub Pages stellen

1. Auf GitHub ein neues Repository anlegen, z. B. `weihnachtsessen` (public).
2. Alle Dateien aus diesem Ordner hochladen: **Add file → Upload files**, Ordner und Dateien hineinziehen, **Commit changes**.
   Wichtig: `index.html` muss direkt im obersten Ordner des Repositorys liegen.
3. **Settings → Pages → Build and deployment**: Source auf *Deploy from a branch*, Branch `main`, Ordner `/ (root)`, speichern.
4. Nach ein bis zwei Minuten ist die Seite erreichbar unter `https://DEINNAME.github.io/weihnachtsessen/`. Sie zeigt noch „Fast fertig“, weil der Server fehlt. Das kommt jetzt.

## 2. Cloudflare-Konto und Anmeldung im Terminal

1. Kostenloses Konto anlegen: <https://dash.cloudflare.com/sign-up>
2. Terminal öffnen (Windows: PowerShell, Mac: Terminal) und in den Ordner `worker` dieses Projekts wechseln, z. B.
   ```
   cd Pfad/zu/weihnachtsessen/worker
   ```
3. Bei Cloudflare anmelden:
   ```
   npx wrangler login
   ```
   Der Browser öffnet sich, dort auf **Allow** klicken. (Beim ersten Mal fragt npx, ob es Wrangler laden darf: mit `y` bestätigen.)

## 3. Datenbank anlegen

1. Datenbank erstellen:
   ```
   npx wrangler d1 create weihnachtsessen
   ```
2. In der Ausgabe steht eine Zeile `database_id = "…"`. Diese ID in die Datei `worker/wrangler.toml` bei `database_id` eintragen (die Platzhalter-Zeile ersetzen).
3. Tabellen anlegen und die 49 Gerichte einspielen (weiter im Ordner `worker`):
   ```
   npx wrangler d1 execute weihnachtsessen --remote --file=../schema.sql
   npx wrangler d1 execute weihnachtsessen --remote --file=../seed.sql
   ```
   Bei der Nachfrage mit `y` bestätigen.

## 4. Server veröffentlichen und Admin-Passwort setzen

1. Veröffentlichen:
   ```
   npx wrangler deploy
   ```
   Am Ende steht eine Adresse wie `https://weihnachtsessen-api.DEINNAME.workers.dev`. **Kopiere sie.**
2. Admin-Passwort festlegen (das brauchst nur du):
   ```
   npx wrangler secret put ADMIN_TOKEN
   ```
   Passwort eintippen (es wird nicht angezeigt) und Enter. Nimm etwas, das man nicht errät.
3. Test: Öffne `https://weihnachtsessen-api.DEINNAME.workers.dev/api/ping` im Browser. Es muss `{"ok":true}` erscheinen.

## 5. Seite und Server verbinden

1. In `config.js` die Worker-Adresse eintragen (ohne `/` am Ende):
   ```js
   window.APP_CONFIG = {
     API_BASE: "https://weihnachtsessen-api.DEINNAME.workers.dev",
   };
   ```
   Auf GitHub: Datei öffnen, Stift-Symbol, ändern, **Commit changes**.
2. Nach ca. einer Minute die Seite neu laden. Es erscheint die Anmeldung.

## 6. Absichern (empfohlen)

Damit nur deine Seite mit dem Server sprechen darf, in `worker/wrangler.toml` bei `ALLOWED_ORIGIN` statt `"*"` eintragen:

```
ALLOWED_ORIGIN = "https://DEINNAME.github.io"
```

Ohne Pfad und ohne `/` am Ende. Danach erneut `npx wrangler deploy`.

---

## Lokale Vorschau aus einer Sicherung

Für die schreibgeschützte Vorschau `start_lokal.sh` starten und die heruntergeladene JSON-Sicherung im Dateiauswahldialog auswählen. Das Skript startet den lokalen Webserver, öffnet den Browser und entfernt die temporäre Sicherung wieder, sobald die Vorschau beendet wird.

Voraussetzungen: Python 3, Zenity und `xdg-open` unter Linux. Die Vorschau liest Menü, Stimmen und Kommentare aus der Sicherung; Schreibzugriffe werden blockiert und der Cloudflare-Server wird nicht angesprochen. Sicherungsdateien enthalten private Abstimmungsdaten und einen Push-Schlüssel und dürfen nicht ins öffentliche Repository hochgeladen werden.

---

## Benutzung

**Teilnehmende:** Name eingeben, Gerichte bewerten, Wunschtag antippen, abgeben. Mehrere Leute können dasselbe Handy benutzen: oben auf **Wechseln** tippen.

**Regeln, die der Server erzwingt:**
- Nach der Abgabe sind Bewertungen und Wunschtage final.
- Kommentare kann jede Person jederzeit schreiben, ändern und löschen, auch nach der Abgabe und nach dem Ende der Abstimmung.
- Neue Ideen können auch nach einer Abgabe noch bewertet werden (einmalig, dann sind sie ebenfalls final).
- Die Übersicht ist erst nach der eigenen Abgabe sichtbar.

**Du als Admin:** Ganz unten auf der Seite auf **Admin-Bereich** tippen und das Passwort eingeben. Dort kannst du:
- ein Menü automatisch vorschlagen lassen (nach Punkten und Wunschtagen) und von Hand ändern,
- die Abstimmung beenden und das Menü veröffentlichen (dann folgt die Türchen-Auflösung mit Einkaufsliste und Kochplan),
- Bilder zu Gerichten hinterlegen,
- Abgaben zurücksetzen, falls jemand sich vertippt hat,
- das Ergebnis ins Archiv legen und nächstes Jahr mit „Neue Runde starten“ von vorn beginnen.

Wenn du den Admin-Bereich benutzt und danach auf „Wechseln“ tippst, wird der Admin-Zugang auf diesem Gerät beendet. So kann die nächste Person nicht aus Versehen alles sehen.

**Bilder:** Im Admin-Bereich unter „Gerichte & Bilder“ einen Bild-Link (`https://…`) eintragen, z. B. von Wikimedia Commons (Rechtsklick auf das Bild, „Bildadresse kopieren“) oder Unsplash. Ohne Link zeigt die Karte ein Emoji auf Farbverlauf.

---

## Wenn etwas nicht klappt

| Problem | Ursache und Lösung |
|---|---|
| Seite zeigt „Fast fertig“ | `API_BASE` in `config.js` ist leer oder die Seite noch im Cache. Eintragen, einige Minuten warten, neu laden. |
| „Keine Verbindung zum Server“ | Adresse in `config.js` falsch, oder `ALLOWED_ORIGIN` passt nicht zur Seite (genau `https://DEINNAME.github.io`, ohne Pfad und ohne `/`). |
| `/api/ping` liefert Fehler | `npx wrangler deploy` im Ordner `worker` erneut ausführen und auf Fehlermeldungen achten. |
| `database_id` Fehler beim Deploy | Die ID aus Schritt 3 steht noch nicht in `worker/wrangler.toml`. |
| Admin-Passwort wird nicht angenommen | Mit `npx wrangler secret put ADMIN_TOKEN` neu setzen. |

## Dateien

| Datei | Zweck |
|---|---|
| `index.html`, `styles.css`, `app.js`, `lib.js`, `extras.js`, `config.js` | die Webseite |
| `worker/src/index.js`, `worker/wrangler.toml` | das Backend |
| `schema.sql` | Datenbank-Tabellen |
| `seed.sql` | die 49 Gerichte mit Rezepten (erzeugt aus `data/*.json` mit `node tools/make-seed.mjs`) |
| `data/desserts.json`, `data/mains.json` | die Rezepte für 6 Personen zum Nachlesen und Ändern |

Rezepte ändern: `data/*.json` bearbeiten, `node tools/make-seed.mjs` ausführen und `seed.sql` erneut einspielen (bestehende Gerichte werden dabei nicht überschrieben, Änderungen an einzelnen Gerichten gehen deshalb am einfachsten im Admin-Bereich oder per Neuanlage der Datenbank vor dem Start).
