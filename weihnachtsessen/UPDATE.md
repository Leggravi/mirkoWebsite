# Update: neue Version einspielen (Stimmen bleiben erhalten)

Deine Abstimmungsdaten liegen in der Cloudflare-Datenbank (D1). Ein Upload auf GitHub und `wrangler deploy` fassen sie nicht an. Die neuen Tabellen für Vorschläge legt der Server beim ersten Aufruf selbst an. Du musst weder `schema.sql` noch `seed.sql` erneut ausführen.

In diesem Paket sind deine Adressen schon eingetragen: `config.js` (Worker-URL), `worker/wrangler.toml` (database_id und Seiten-Adresse `https://leggravi.github.io`). Das Admin-Passwort steht nirgends in den Dateien.

## 0. Sicherung (2 Minuten, empfohlen)
Im Ordner `worker`:
```
npx wrangler d1 export weihnachtsessen --remote --output=sicherung.sql
```
Das ist die komplette Datenbank als Datei.

## 1. Webseite hochladen
Im GitHub-Repository `mirkoWebsite` den Ordner `weihnachtsessen/` öffnen und **alle Dateien aus diesem Paket hineinziehen und überschreiben** (Add file, Upload files). Neu sind: `planner.js`, `plandata.js`, `shop.js`, `fun.js`, `ui-plan.js`, `ui-over.js`. Geänderte: `index.html`, `app.js`, `lib.js`, `styles.css`, `config.js`. Den Ordner `worker` nicht in die Seite hochladen müssen, er wird in Schritt 2 gebraucht. Nach etwa einer Minute ist die Seite aktualisiert (im Browser einmal hart neu laden).

## 2. Server aktualisieren
Im Ordner `worker`:
```
npx wrangler deploy
```
Passwort und Datenbank bleiben unverändert.

## 3. Tage einstellen (24. Dez bis 1. Jan)
Admin-Bereich, Einstellungen: Erster Tag `24.12.`, letzter Tag `01.01.` oder Knopf „24. Dez bis 1. Jan“, Speichern. Vorher gab der Server nur 7 Tage her, das war der Fehler mit dem 30. Dez. Bereits abgegebene Wunschtage bleiben erhalten, sofern der Tag weiter im Zeitraum liegt.

## Das ist neu
- **Planer** (Tab für alle nach der Abgabe): Jede Person macht einen Vorschlag, alle sehen sie, geben ein Herz (mit Namen) und kommentieren. „Als Grundlage nehmen“ kopiert einen Vorschlag zum Weiterbauen. Der Admin veröffentlicht den Favoriten.
- **Intelligenter Plan**: berücksichtigt Beliebtheit, Wunschtage (zählen immer), Abwechslung bei Fleisch und Beilagen, Festliches an den Feiertagen, Mitmach-Essen an Heiligabend und Silvester, passende Suppe und Nachtisch, Salate, gute Gerichte auch am Ende, geschlossene Läden. Mit Begründung pro Tag, Qualitätswert, „Neu würfeln“, „Varianten vergleichen“, Sperren (🔒).
- **Von Hand ändern**: Gerichte werden getauscht (nichts doppelt, nichts geht verloren), Suppe, Nachtisch und Salat der betroffenen Tage passen sich an. „Noch nicht verplant“ listet den Rest.
- **Überblick**: Suche, Filter, Sortierung, wer wie gestimmt hat (auch als Tabelle), Rezepte, Wunschtage mit Namen.
- **Geschmacksanalyse**: Profil pro Person, Geschmackszwillinge, Streitapfel und Auszeichnungen.
- **Einkaufsliste**: gleiche Zutaten zusammengezählt, nach Einkaufstouren (Feiertage, geschlossene Läden), Vorrat-Block, Rezept per Tipp auf den Gerichtsnamen.
- **Drucken**: kein Tag wird mehr zerschnitten. **Design** neu, Schneeflocken bleiben.
- **Daten sichern**: im Admin-Bereich als Download.

## Hinweis zum Passwort
Das Admin-Passwort stand im Chat. Wenn du es ändern willst: im Ordner `worker` `npx wrangler secret put ADMIN_TOKEN`.


---
# Update 2 (Planer-Alternativen, Push, Schnee)

Ablauf wie oben: Sicherung, alle Dateien aus dem Paket ins Repo (Ordner `weihnachtsessen/`) hochladen und überschreiben, dann im Ordner `worker` `npx wrangler deploy`. Die Datenbank bleibt unverändert, neue Tabellen legt der Server selbst an. Neu zum Hochladen: `ui-push.js`, `sw.js`, `manifest.webmanifest` und der Ordner `icons/`.

## Neu
- **Schnee** läuft jetzt auch auf Handys mit „Bewegung reduzieren“. Oben der Schalter ❄ zum Ausschalten. Dazu eine Lichterkette.
- **Planer**: Unbeliebte Gerichte (Ø unter 0 oder viele Dagegen-Stimmen, z. B. die Maissuppe) kommen nur noch im Notfall in den Plan. An Tagen ohne passende Suppe gibt es Vorspeisen als Alternative (Brühe mit Flädle, Bruschetta, Lachs-Crostini, Ziegenkäse-Crostini).
- **Alternativen**: Unter jedem Feld „Alternativen“. Zeigt mehrere Optionen mit Bewertung (wie viel besser oder schlechter der Plan wird), Pro und Contra und was dafür verschoben wird. „Nehmen“ übernimmt sie.
- **Noch nicht berücksichtigt**: Liste mit Wünschen, die nicht klappen, unbeliebten Gerichten, Wiederholungen, zu schweren Tagen, Haltbarkeit und beliebten Gerichten, die fehlen.
- **Push-Benachrichtigungen** (🔔 oben, pro Gerät): „Das Menü steht“ beim Veröffentlichen, morgens 8 Uhr „Heute gibt es …“, Erinnerung an alle, die vor Ende der Abstimmung noch nicht abgegeben haben. Im Admin-Bereich: Nachricht sofort senden, Erinnerungen zu einer Uhrzeit anlegen und per Knopf Einkaufs-Erinnerungen aus dem Plan erzeugen.

## Push einrichten
1. `npx wrangler deploy` registriert den Zeitplan (alle 30 Minuten) automatisch, `wrangler.toml` enthält ihn schon. Schlüssel erzeugt der Server selbst, du musst nichts eintragen.
2. **Android/PC**: Seite öffnen, 🔔 antippen, erlauben.
3. **iPhone/iPad**: In Safari Teilen, „Zum Home-Bildschirm“, die Seite von dort öffnen, dann 🔔 antippen. Geht erst ab iOS 16.4.
4. Jede Person muss das auf ihrem Gerät selbst einschalten.
