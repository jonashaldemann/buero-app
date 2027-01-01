# Büro-Apps

Zwölf kleine PWAs für den Büroalltag, alle im gleichen Repo, alle einzeln als
App auf dem Homescreen installierbar:

- **[Zeiterfassung](zeiterfassung/)** — Zeit pro Projekt erfassen, Sync auf Nextcloud.
- **[Quittung](quittung/)** — Belege fotografieren/hochladen, für Nextcloud + Banana aufbereiten.
- **[Wettbewerbsprogramme](wettbewerbsprogramme/)** — Architekturwettbewerbe (JSON) hochladen und vergleichen.
- **[Offerten](offerten/)** — Offerten aus Modulen zusammenstellen, Kosten berechnen, auf Nextcloud sichern.
- **[Adressliste](adressliste/)** — Adressen filtern, Ansichten speichern, auf Nextcloud sichern.
- **[Pendenzen](pendenzen/)** — To-do-Liste nach Projekt und Person filterbar, auf Nextcloud sichern.
- **[Protokoll](protokoll/)** — Sitzungsprotokolle erfassen, PDF-Export, automatische Pendenzen.
- **[Timeline](timeline/)** — Terminplanung als horizontaler Zeitbalken (Gantt-artig).
- **[Finanzplanung](finanzplanung/)** — Liquiditätsplanung pro Kalenderjahr.
- **[Abschreibungen](abschreibungen/)** — Abschreibungstabelle für Bürogeräte und Büromobiliar, Abschreibungswert und Restwert pro Jahr.
- **[Baukosten](baukosten/)** — Kostenschätzung nach BKP, mit Unterpositionen, Ausmassen und zwei Bemerkungsspalten.
- **[Modellviewer](modellviewer/)** — 3D-Modelle hochladen und Kunden über einen passwortgeschützten Link zeigen (ohne Nextcloud-Zugang).

Die **Startseite** (`index.html` im Repo-Root) ist nur ein Launcher: ein
App-Icon-Raster wie auf dem Smartphone-Homescreen (Icon + kurzes Label,
Beschreibung nur noch als Tooltip) statt einer langen Liste mit
Beschreibungstext. Jede App hat ihr eigenes `manifest.json` und ihren eigenen
`service-worker.js` — man kann also entweder die Startseite installieren
(Icon-Raster) **oder** direkt auf einer Unterseite "Zum Home-Bildschirm
hinzufügen" tippen, dann landet nur diese eine App als eigenes Icon auf dem
Homescreen.

### Wie eine neue Fassung beim Nutzer ankommt

Das war lange der wunde Punkt: nach einem Deploy sah man die Änderung oft
nicht, und geholfen hat nur "Webseite vergessen" im Browser — was den
`localStorage` mitlöscht und damit die Nextcloud-Zugangsdaten. Drei Dinge
greifen jetzt ineinander:

1. **Versionierte Adressen.** Jede Seite verweist auf ihre eigenen Dateien
   mit `?v=<nummer>` (`app.js?v=41`). Eine neue Nummer ist eine neue
   Adresse, die in keinem Cache liegen kann. Das ist der entscheidende
   Punkt: GitHub Pages liefert alles mit `Cache-Control: max-age=600`, und
   der Browser bedient sich bis zu zehn Minuten aus seinem **eigenen
   HTTP-Cache — ohne den Service Worker überhaupt zu fragen** (so gemessen,
   siehe CLAUDE.md). Gegen diesen Cache hilft weder ein neuer CACHE_NAME
   noch irgendeine Einstellung im Worker.
2. **Die Service Worker holen netz-zuerst.** Der Cache ist nur noch der
   Rückfall fürs Offline-Arbeiten und wird bei jeder Antwort nachgeführt.
   Vorher war es umgekehrt — die App kam aus dem Cache, und eine neue
   Fassung musste erst einen ganzen Installations- und Aktivierungszyklus
   durchlaufen.
3. **Auto-Update.** Wird im Hintergrund doch ein neuer Worker aktiv, lädt
   die Seite sich einmal selbst neu. Ein wartender Worker wird dabei
   ausdrücklich angestossen, sonst bliebe er hängen, bis alle Tabs
   geschlossen sind — und alle zwölf Module liegen auf derselben Adresse.

Beim Entwickeln gehört deshalb zu jeder Änderung **`node version.mjs
<modul>`** (bzw. `--alle` nach einer Änderung an `shared/common.js` oder
`css/style.css`). Das Skript zählt den CACHE_NAME hoch und stempelt
dieselbe Nummer auf alle Adressen in den HTML-Dateien des Moduls.

Beim Installieren holt jeder Worker seine Dateien zusätzlich mit
`cache: "reload"` — sonst legte er bis zu zehn Minuten alte Dateien in
seinen eigenen, frischen Cache.

**Dialoge** (Einstellungen, Bearbeiten, Hilfe, Drucken …) sind auf dem
**Handy** ein Bottom-Sheet: sie fahren von unten herein, wo der Daumen ist.
Auf **Tablet und Desktop** (ab 700 px Fensterbreite) stehen dieselben
Dialoge **mittig**, rundum abgerundet und mit Luft nach oben und unten; ist
der Inhalt länger als das Fenster, scrollt er innerhalb des Dialogs, die
Knöpfe unten bleiben erreichbar. Beides steckt in einer einzigen Regel in
`css/style.css` und gilt damit für alle Apps.

Gemeinsamer Code (Nextcloud-Login, WebDAV-Zugriff, Einstellungen-Dialog,
zentrale Konfiguration) liegt in `shared/common.js` und wird von allen Apps
eingebunden. `localStorage` ist pro Domain (nicht pro Unterordner) gültig —
einmal in **irgendeiner** App unter dem Zahnrad-Symbol eingerichtet, gelten
Benutzername/App-Passwort automatisch auch in den anderen.

## Demomodus (ohne Login)

Solange **keine Zugangsdaten gespeichert** sind, laufen alle Apps im
Demomodus: statt der Nextcloud antwortet eine kleine Attrappe mit
Beispieldaten eines erfundenen Büros ("Muster Architektur"), und ein
gelbes Band oben weist darauf hin. So lässt sich jedes Modul anschauen und
ausprobieren, ohne echte Bürodaten zu sehen.

- **Wie realistisch die Daten sind**: die Beispiel-Kostenschätzung ist
  einmal ganz durchgegangen (siehe "Durchgehen zu zweit"): erfasste und
  geprüfte Positionen tragen beide Kürzel (dunkelgrün, "AN/TB"), für das
  Projekt nicht relevante leere Positionen eines (hellgrün, "AN"), und weiss
  bzw. gelb bleibt, was noch offen ist — Elektro, Heizung, Sanitär, ein paar
  Ausbaupositionen, das Geländer und der Honorarsatz. Drei Positionen tragen
  ein **Fragezeichen** mit Wortlaut ("Anzahl Steckdosen mit der Bauherrschaft
  nochmals anschauen.") und zwei eine **Notiz** ("Richtofferte Baumeister
  vom 03.11. liegt im Projektordner"), damit auch das zu sehen ist.
  Auch die **Module** sind so gesetzt, wie sie gemeint sind: rund 80%
  der Kosten tragen keines, und die beiden Module ("Dachterrasse", "Ersatz
  Küche") sind separat zu entscheidende Teilbereiche. Jede Zeile mit einem
  Betrag trägt ausserdem eine **Bemerkung** ("Ziegel wie bestehend",
  "Dämmung U-Wert 0.17 W/m²K") — so sieht man im Demomodus sofort, wie der
  Zusammenzug auf der dreistelligen Positionszeile und im Ausdruck
  aussieht.
- **Woher die Daten kommen**: `demo/seed.json` im Repo — ein Objekt
  `{ "<Nextcloud-Pfad>": <Inhalt> }`. JSON-Dateien stehen dort als echte
  Objekte (lesbar), Textdateien wie `projekte.txt` als String. Neue
  Beispieldaten ergänzt man einfach als weiteren Schlüssel.
- **Wo das sitzt**: in `shared/common.js` auf Höhe von `proxyFetch()` —
  also ganz unten in der Schicht, genau dort, wo sonst der Worker-Proxy
  angesprochen wird (`demoFetch()`). GET, PUT, DELETE, MKCOL und PROPFIND
  werden nachgebildet. **Kein Modul kennt den Demomodus**: Laden,
  Speichern, Ordner auflisten und Löschen funktionieren unverändert. Genau
  eine Ausnahme gibt es: der Modellviewer blendet das Freigeben aus, weil
  eine Nextcloud-Freigabe nichts ist, was sich nachbilden liesse.
- **Änderungen** landen ausschliesslich im `localStorage` dieses Browsers
  (Schlüssel `demo_overlay`) und überleben einen Reload. "Beispieldaten
  zurücksetzen" im Band verwirft sie. Hochgeladene Bilder/PDFs
  (Quittungs-Belege) werden bewusst nicht gespeichert — nur der Dateiname
  erscheint in der Ordnerliste, damit die Belegnummern weiterzählen.
- **Beim Anmelden** wird der `localStorage` komplett geleert (Demo-Daten
  und Modul-Caches) und die Seite neu geladen. Danach sind die
  Beispieldaten nicht mehr erreichbar: sie liegen unter einem eigenen
  Benutzer `demo` und einem eigenen Schlüssel, und die bereits gerenderte
  Demo-Ansicht ist durch den Reload weg.
- **Abschaltbar**: `DEMO_ENABLED = false` in `shared/common.js` stellt das
  frühere Verhalten wieder her ("Nextcloud noch nicht eingerichtet").

---

## Ersteinrichtung (einmalig, für alle Apps zusammen)

1. In Nextcloud: **Einstellungen → Sicherheit → App-Passwörter** → neues
   App-Passwort erstellen (z.B. Name "Büro-App").
2. In einer der Apps (egal welche) auf das Zahnrad-Symbol tippen:
   - **Benutzername**: euer Nextcloud-Login
   - **App-Passwort**: das eben erstellte
3. "Verbindung testen" klicken, bei Erfolg "Speichern". Ab jetzt sind die
   Zugangsdaten in allen Apps auf diesem Gerät nutzbar.

Kein eigenes Anzeigename-Feld (mehr) — der Name, der z.B. in der
Zeiterfassungs-CSV als "Person" erscheint, wird automatisch aus dem
Benutzernamen abgeleitet (`deriveDisplayName()` in `shared/common.js`): bei
einer E-Mail-Adresse der Teil vor dem "@", sonst der ganze Benutzername,
erster Buchstabe gross (z.B. `max` → "Max", `max@firma.ch` → "Max").

**Sicherheitshinweis:** Das App-Passwort wird ausschliesslich lokal im
Browser gespeichert (localStorage) und niemals ins Repo committet.

Jede Person macht das auf ihrem eigenen Gerät mit ihrem eigenen Login — jeder
Account hat seinen eigenen, komplett getrennten Nextcloud-Dateibereich.

## CORS-Proxy (Cloudflare Worker)

Die Managed Nextcloud bei hosting.de schickt bei Cross-Origin-Requests
(Browser → Nextcloud von einer anderen Domain aus) keine
`Access-Control-Allow-Origin`-Header — der Browser blockiert deshalb den
direkten Zugriff. Deshalb sprechen alle Apps nicht direkt mit Nextcloud,
sondern über einen kleinen **Cloudflare Worker** als Proxy (`worker.js`,
gemeinsam für alle Apps). Der Worker läuft server-seitig, hat also kein
CORS-Problem beim Weiterleiten, und ergänzt in der Antwort die fehlenden
Header. Er speichert nichts — die Daten liegen weiterhin ausschliesslich auf
eurer eigenen Nextcloud.

**Wichtig:** `worker.js` wird nicht automatisch mit dem Repo veröffentlicht;
nach Änderungen daran muss der Worker von Hand neu deployt werden (siehe
unten). Zuletzt geändert im November 2026 für den Modellviewer: POST und der
Header `OCS-APIRequest` kommen dazu, damit das Modul Kundenfreigaben anlegen
kann.

### Worker deployen (einmalig, ca. 10 Minuten)

1. Kostenloses Konto auf [dash.cloudflare.com](https://dash.cloudflare.com)
   erstellen (Free Plan reicht völlig, keine Kreditkarte nötig).
2. Im Dashboard: **Workers & Pages → Create → Create Worker**.
3. Einen Namen vergeben (z.B. `zeit-proxy`) → **Deploy** (legt erstmal einen
   Platzhalter an).
4. Auf **Edit Code** klicken, den kompletten Inhalt von `worker.js` einfügen,
   **Deploy** klicken.
5. Cloudflare zeigt euch jetzt eure Worker-URL, z.B.
   `https://zeit-proxy.euer-name.workers.dev`.
6. Diese URL bei `PROXY_URL` in `shared/common.js` eintragen (eine einzige
   Stelle, gilt für alle Apps), committen, pushen.

**Falls der Worker schon läuft:** Bei jeder Erweiterung der App (neue
HTTP-Methode, neuer Header) muss der Code in `worker.js` erneut im
Cloudflare-Dashboard eingefügt und deployed werden — Copy-Paste, kein
CLI-Tool nötig. Aktuell braucht der Worker `GET`, `POST`, `PUT`, `MKCOL`,
`PROPFIND` und `DELETE` sowie die durchgereichten Header `Authorization`,
`Content-Type`, `Depth` und `OCS-APIRequest`. `POST` und `OCS-APIRequest`
kamen im November 2026 für den Modellviewer dazu (Kundenfreigaben anlegen);
ohne sie funktioniert alles andere weiter, nur der Knopf "Freigeben"
nicht.

### Falls hosting.de doch noch CORS aktiviert

Falls der Support meldet, dass CORS-Header für die Nextcloud-Instanz
aktiviert wurden, könnten die Apps auch direkt gegen Nextcloud laufen (ohne
Worker) — das wäre ein kleiner Rückbau in `shared/common.js`. Bis dahin ist
der Worker die zuverlässigere Lösung.

## Nextcloud-Ordnerstruktur

Alle App-Daten liegen zentral gebündelt unter `Buero/Admin/App/`, ein
Unterordner pro Modul (`appModuleFolderPath()` in `shared/common.js`):

| Modul | Ordner |
|---|---|
| Adressliste | `Buero/Admin/App/Adressen` (Ansichten in `.../Adressen/Ansichten`) |
| Offerten | `Buero/Admin/App/Offerten und Rechnungen` |
| Pendenzen | `Buero/Admin/App/Pendenzen` |
| Protokoll | `Buero/Admin/App/Protokolle` |
| Zeiterfassung | `Buero/Admin/App/Zeiterfassung` |
| Wettbewerbsprogramme | `Buero/Admin/App/Wettbewerbe` |
| Timeline | `Buero/Admin/App/Timeline` |
| Finanzplanung | `Buero/Admin/App/Finanzplanung` (ein File pro Jahr) |
| Abschreibungen | `Buero/Admin/App/Abschreibungen` (eine Datei `abschreibungen.json` für beide Kategorien) |
| Baukosten | `Buero/Admin/App/Baukosten` (ein File pro Kostenschätzung; dazu die vier **Vorlagen**, die das Büro pflegt: `_vorlage_bkp_katalog.json` (BKP nach SN 506 500:2017), `_vorlage_preisliste.json` (Einheitspreise mit Bestandteilen), `_vorlage_buero.json` (eigene Fassungen dazu), `_vorlage_kennwerte_grob.json` (Richtwerte je Hauptgruppe); und `_app_anwesenheit.json`, das die App selbst schreibt, siehe "Stammdateien" beim Modul) |
| Modellviewer | `Buero/Admin/App/Modellviewer` (ein ORDNER pro Modell, darin die Modelldatei(en) und `modell.json`; dazu `_passwoerter.json` mit den Freigabepasswörtern) |
| Finanzen-Stammdaten (Kontenplan `kontenplan.txt`, vertraulich) | `Buero/Admin/App/Finanzen` |
| Zentrale Konfiguration: Mitarbeitende + Büro-Name | `Buero/Admin/App/config.json` |
| Zentrale Konfiguration: Projekte | `Buero/Admin/App/projekte.txt` |

**Ausnahme:** die eigentlichen Quittungen/Rechnungsbelege (Fotos/PDFs) bleiben
unter `Buero/Admin/Finanzen` (ausserhalb von `App/`) — nur der vertrauliche
Kontenplan liegt in `App/Finanzen`, siehe Abschnitt "Quittung" unten. Die Unterschriften-Bilder für den PDF-Export
bleiben ebenfalls an ihrem bisherigen Ort (`Buero/Admin/KLG und Rechtliches/
Unterschriften`), da sie auch von anderen Workflows verwendet werden.

Mitarbeitende kommen zentral aus `Buero/Admin/App/config.json`, Projekte aus
`Buero/Admin/App/projekte.txt`, siehe Abschnitt "Zentrale Konfiguration"
unter "Zeiterfassung" unten.

---

## Zeiterfassung

Zeit per Knopfdruck erfassen (ein Knopf pro Projekt, Stop, Nachtragen), Einträge werden
automatisch als CSV auf Nextcloud synchronisiert. Läuft offline und
synchronisiert, sobald wieder Netz da ist.

### Funktionsweise

Zustand, Zustandsautomat (Starten/Wechseln/Stoppen), CSV-Helfer und die
Synchronisation liegen in `zeiterfassung/zeit-core.js`; `app.js` ist nur
noch die Oberfläche. Die Startseite (Karte „Jetzt erfassen") lädt dieselbe
Kern-Datei — beide sehen damit garantiert denselben Zähler.

- Klick auf **P1/P2/P3** beendet den aktuell laufenden Zähler (falls einer
  läuft) und startet sofort einen neuen für das geklickte Projekt.
- Klick auf **Stop** beendet den aktuellen Zähler, startet aber keinen neuen
  (Pause wie Tagesende). Einen separaten "Pause"-Knopf gab es früher, er tat
  exakt dasselbe wie "Stop" und ist deshalb entfallen.
- **Nachtragen**: Zeit für ein beliebiges (auch vergangenes) Datum manuell
  eintragen, falls mal vergessen wurde zu starten/stoppen.
- In der "Heute"-Liste lässt sich jeder Eintrag über das Stift-Symbol (✎)
  bearbeiten: Dauer und Kommentar für diesen Tag/dieses Projekt anpassen
  (überschreibt die bisherige Summe) oder über "Löschen" komplett entfernen
  (inkl. Kommentar, mit Rückfrage).
- Jeder abgeschlossene Zeitabschnitt wird als eine Zeile in eine CSV-Datei
  auf eurer Nextcloud geschrieben — pro Person eine eigene Datei.
- Alles läuft lokal im Browser (localStorage), auch offline. Nicht
  synchronisierte Einträge werden automatisch nachgeliefert, sobald Internet
  verfügbar ist (Retry alle 30s + sofort bei "online"-Event).

Zielordner: `TARGET_FOLDER_PATH` in `zeiterfassung/app.js` (Standard
`Buero/Admin/App/Zeiterfassung`, siehe Abschnitt "Nextcloud-Ordnerstruktur"
oben), wird bei Bedarf automatisch angelegt.

### Zentrale Konfiguration (`config.json` + `projekte.txt`)

Mitarbeitende und Projekte werden zentral von der Büroleitung verwaltet, in
**zwei getrennten** Dateien auf Nextcloud — bewusst nicht in einer
gemeinsamen JSON-Datei, weil die Projektliste von beiden Personen oft
bearbeitet wird und eine reine Textdatei dafür praktischer ist (kein
JSON-Syntaxrisiko durch Kommas/Anführungszeichen). Alle Module laden beide
über dieselbe Funktion (`refreshAppConfig()` in `shared/common.js`) — beim
Start (nach dem Login), nach dem Speichern der Einstellungen sowie danach
alle 60 Sekunden/beim Zurückkehren in den Tab. Ein Login (Benutzer +
App-Passwort) ist dafür zwingend nötig — es gibt keinen öffentlichen,
zugangsdatenfreien Lesezugriff mehr. Beide Dateien werden unabhängig
voneinander geladen: ist eine (noch) nicht erreichbar, bleibt für die
jeweils andere trotzdem der letzte bekannte Stand erhalten.

**`Buero/Admin/App/config.json`** — Mitarbeitende, Büro-Name, Fahrzeuge:
```json
{
  "bueroName": "Muster Architekten",
  "bueroZusatz": "Architekten ETH SIA",
  "adresse": {
    "strasse": "Musterweg 7",
    "plz": "8000",
    "ort": "Musterstadt"
  },
  "email": "info@muster-architekten.ch",
  "mitarbeitende": [
    { "key": "max", "name": "Max Muster", "datei": "Unterschrift_Max_Muster.png" },
    { "key": "erika", "name": "Erika Muster", "datei": "Unterschrift_Erika_Muster.png" }
  ],
  "fahrzeuge": [
    { "name": "VW-Bus", "satz": 0.70 },
    { "name": "Citroën", "satz": 0.45 }
  ]
}
```
`bueroName` erscheint als Titel auf der Startseite (Dashboard) sowie im
Browser-Tab, anstelle des sonst fest hinterlegten "Büro" — fehlt das Feld
(oder ist noch nicht eingeloggt), bleibt es beim generischen "Büro" als
Fallback. `key` (interner Schlüssel, z.B. für Kürzel/Zuordnung), `name`
(Anzeigename), `datei` (Dateiname der Unterschrift auf Nextcloud, siehe
Abschnitt "Unterschriften" bei den Offerten — nur dort gebraucht, kann bei
anderen Einträgen weggelassen werden).

`bueroZusatz` (Namenszusatz, z.B. die Rechtsform), das Unterobjekt
`adresse` mit `strasse`/`plz`/`ort` sowie `email` sind die Anschrift des
Büros — alle optional. Sie stehen als Kopfzeile oben rechts auf dem
**Protokoll-PDF**, zusammengefasst auf **höchstens zwei Zeilen**
(`bueroAdressZeilen()` in `shared/common.js`): oben "Büro-Name · Zusatz",
darunter "Strasse · PLZ Ort · E-Mail". Was fehlt, fällt weg; fehlt alles,
bleibt die Kopfzeile ganz aus. Dieselben zwei Zeilen stehen auf jedem Blatt
des **Baukosten-Ausdrucks** im oberen Rand (Name links, Anschrift rechts,
siehe dort). Die
Offerten/Rechnungen nutzen dafür weiterhin ihre eigene `_absender.json`
(siehe dort) — die trägt zusätzlich Telefon, Website und IBAN für den
QR-Einzahlungsschein.

`fahrzeuge` (optional) sind die Geschäftsfahrzeuge mit ihrem
Kilometeransatz in Franken — gebraucht von der Kilometer-Quittung in der
Quittungs-App. Der Ansatz gehört dem Büro, nicht dem Programm: so lässt er
sich ändern, ohne dass etwas deployt werden muss. Fehlt das Feld, gelten
VW-Bus 0.70 und Citroën 0.45 aus dem Code.

**`Buero/Admin/App/projekte.txt`** — Projekte, ein Eintrag pro Zeile,
optional mit **dreistelliger Projektnummer, Leerschlag, Projekttitel** (der
Titel darf selbst Leerschläge enthalten; eine Zeile ohne führende Nummer ist
ebenso gültig und besteht dann nur aus dem Titel):
```
021 Neubau Werkhof
014 Umbau Altstetten
003 Verwaltung
```

**Zeiterfassung, Pendenzen und Timeline** ordnen Einträge, filtern und
weisen Farben **über den Projektnamen** zu, nicht über die Nummer — eine
Nummer ist dort rein kosmetisch (wird beim Anzeigen aus der Zeile
herausgeparst, taucht aber nirgends in der App auf) und darf durchaus
mehrfach vergeben sein, z.B. für mehrere interne/nicht-projektbezogene
Kategorien:
```
000 Büro Allgemein
000 Akquisition
```
"Büro Allgemein" und "Akquisition" bekommen hier trotz identischer Nummer
"000" unterschiedliche Farben und werden beim Filtern korrekt auseinander-
gehalten (Farbe = String-Hash des Namens, siehe `stringHash()` in
`zeiterfassung/app.js`/`pendenzen/app.js`/`zeiterfassung/dashboard/js/
dashboard.js`). Einzige Einschränkung: der **Name** muss eindeutig sein — zwei
Zeilen mit demselben Namen wären für Zeiterfassung/Pendenzen/Timeline nicht
unterscheidbar. Ein Projekt umzubenennen trennt bestehende Einträge vom
"neuen" Namen (kein stabiler ID-Bezug wie bei einer reinen Nummer) — dafür
sind Nummern-Dopplungen (s.o.) unproblematisch, was in der Praxis öfter
vorkommt als eine Umbenennung.

**Protokoll und Rechnungen** (bei den Offerten) hingegen wählen ein Projekt
über ein Dropdown mit **Nummer UND Name gemeinsam** (siehe jeweiliger
Abschnitt unten). Auch hier ist eine mehrfach vergebene Nummer unproblematisch:
die Dropdown-Optionen selbst sind intern über ihre Position in der Liste
(nicht über die Nummer) eindeutig identifizierbar, sodass sich zwei
gleichnummerierte Projekte trotzdem sauber auseinanderhalten lassen —
sowohl beim Auswählen als auch beim späteren Wiederöffnen eines
gespeicherten Protokolls/einer Rechnung (die richtige Option bleibt
vorausgewählt, nicht z.B. die erste mit derselben Nummer).

Später ändern: einfach die jeweilige Datei in Nextcloud bearbeiten und
speichern — alle Geräte übernehmen die Änderung automatisch (spätestens
nach 60s bzw. beim nächsten Tab-Wechsel), kein Code-Update nötig.

### Datenformat

Pro Person und Jahr eine Datei (im jeweils eigenen Nextcloud-Account):
```
/Buero/Admin/Zeiterfassung/zeiterfassung_2026.csv
```

Spalten:
```
Datum,Projekt,Dauer_Min,Kommentar,Person
2026-08-13,Projekt Nord,105.30,Vormittag Konzept, Nachmittag Umsetzung,Max
2026-08-13,Projekt Süd,12.45,Kurzes Telefonat,Max
```

Es gibt **eine Zeile pro Tag und Projekt**, nicht eine Zeile pro
Start/Stop-Wechsel — mehrere Wechsel zum selben Projekt am selben Tag werden
zu einer Summe zusammengefasst. Beim Sync wird die passende Zeile gesucht und
aktualisiert; nur wirklich neue Tag/Projekt-Kombinationen werden angehängt.

- `Dauer_Min` ist auf 2 Nachkommastellen genau.
- `Kommentar` lässt sich in der App unter "Heute" pro Projekt eintragen,
  bezieht sich auf die Tagessumme, nur für den **heutigen** Tag editierbar.
- `Person` kommt aus dem Anzeigename, der automatisch aus dem Benutzernamen
  abgeleitet wird (siehe "Ersteinrichtung" oben).
- Klicks unter 5 Sekunden werden ignoriert (Schutz vor Versehen-Klicks).

### Auswertung (zeiterfassung/dashboard/)

Filterbare Auswertung der erfassten Zeiten (nach Jahr, Zeitraum, Projekt,
Person) mit Summe, Balken pro Projekt und pro Tag sowie der Einzelliste.

- **Datenquelle**: die Jahres-CSVs im Nextcloud-Ordner der angemeldeten
  Person (`Buero/Admin/App/Zeiterfassung/`), gelesen über dieselbe Schicht
  wie alle anderen Module (`shared/common.js`). Der Ordner wird per PROPFIND
  aufgelistet und alle passenden `.csv` werden zusammengeführt — die
  Spalte "Person" hält die Leute auseinander.
- **Ohne Login** zeigt die Auswertung wie alle Module **Demo-Beispieldaten**
  (siehe Abschnitt "Demomodus"), nicht die echten Zahlen. Die Statuszeile
  sagt dann "Beispieldaten" statt "Stand".
- **Exportieren** (Pfeil-Symbol oben rechts, seit Dezember 2026): ein
  kleines Sheet zeigt den gerade aktiven Filter (Zeitraum, Projekt, Person,
  Anzahl Einträge) und bietet zwei Wege:
  - **Ansicht als Bild speichern** -- ein langes JPG mit Summe, den beiden
    Diagrammen und der **ganzen** Einträge-Liste untereinander, so lang wie
    nötig (kein Scrollen, kein Abschneiden; lange Kommentare umbrechen).
    Oben rechts stehen Filter und Erstellungszeit ("Stand" bzw.
    "Beispieldaten" im Demomodus). Das Bild wird nicht vom Bildschirm
    abfotografiert, sondern eigens gezeichnet, darum sieht es auf dem Handy
    gleich aus wie am Desktop und läuft ohne Fremdbibliothek. Normalerweise
    doppelt aufgelöst (1600 Punkte breit); bei sehr vielen Zeilen (ganzes
    Jahr, mehrere Personen) geht die Auflösung zurück, weil iPhone/Safari
    pro Bild höchstens rund 16 Millionen Pixel zulassen.
  - **Liste als CSV exportieren** -- nur die Einträge, in derselben
    Reihenfolge wie die Tabelle (neueste zuerst), Spalten `Datum, Projekt,
    Person, Dauer_Min, Dauer, Kommentar` (`Dauer_Min` als Zahl zum
    Weiterrechnen, `Dauer` lesbar wie in der Tabelle). Komma-getrennt und
    UTF-8 mit BOM, wie der Export der Adressliste.
  Beides gilt immer für den **aktuellen Filter**. Der Dateiname nennt den
  Zeitraum und, falls gefiltert, Projekt und Person:
  `auswertung_2026-12-01_bis_2026-12-31_Anna-Nussbaumer.jpg`.
- **Früher** las dieses Dashboard als einziges Modul über einen
  **öffentlichen Nextcloud-Freigabelink**, dessen Token im (öffentlichen)
  Repo stand — jeder, der das Repo fand, konnte die Zeitdaten lesen. Das ist
  entfernt; der Freigabelink selbst muss in Nextcloud zusätzlich
  **widerrufen** werden, da der alte Token in der Git-Historie bleibt.

---

## Quittung

Belege (Foto oder PDF) erfassen, nach Nextcloud hochladen und als Buchung für
Banana vorbereiten. Die kurze Bedienungsanleitung steht nicht mehr fest auf
der Seite, sondern hinter dem ?-Symbol ("Hilfe") neben Startseite/
Einstellungen oben rechts.

1. Foto aufnehmen oder Datei (Bild/PDF) auswählen. Nur bei einer
   **Umbuchung** ist das freiwillig — dafür gibt es oft kein Dokument.
2. Datum, Art (Ausgabe / Einnahme / Umbuchung, Vorauswahl Ausgabe), Betrag,
   die beiden Konten, MwSt/USt-Code und einen Verwendungszweck eingeben.

   **Zwei Konten statt Konto + Kategorie** (seit 2027 wird doppelt gebucht):
   jede Buchung hat ein Soll- und ein Haben-Konto. Wer Belege erfasst, muss
   davon nichts verstehen — die Felder fragen in Alltagssprache, "Soll" und
   "Haben" stehen nur klein daneben. Soll steht immer links, Haben immer
   rechts, und zur Auswahl stehen nur die Konten, die zur gewählten Art
   passen (Gruppen in dieser Reihenfolge, mit Überschriften getrennt):

   | Art | Links (Soll) | Rechts (Haben) |
   |---|---|---|
   | **Ausgabe** | "Wofür ausgegeben?": Aufwände, Weitere Konten | "Womit bezahlt?": Geldkonten |
   | **Einnahme** | "Wo eingegangen?": Geldkonten | "Wofür erhalten?": Erlöse, Weitere Konten, Aufwände (Rückerstattung) |
   | **Umbuchung** | "Wohin?": Geldkonten, Weitere Konten, Aufwände | "Woher?": Geldkonten, Weitere Konten |

   Aufwände bei einer Einnahme sind eine Rückerstattung (die Untermiete wird
   als Einnahme auf Mietzins gebucht); Aufwände bei einer Umbuchung braucht
   es für Abschreibungen (Wohin = Abschreibungen, Woher = Bürogeräte). Drei
   Beispiele stehen auch im Hilfe-Dialog: Büromaterial mit der
   Geschäftskarte = Ausgabe, Wofür Büromaterial, Womit Postkonto; Zugbillett
   privat bezahlt = Ausgabe, Wofür Reisespesen, Womit eigenes Privatkonto;
   Auslagen zurückbezahlt = Umbuchung, Wohin eigenes Privatkonto, Woher
   Postkonto. Soll und Haben dürfen nicht dasselbe Konto sein; die
   Fehlermeldungen sagen es in denselben Worten ("Bitte wählen, womit
   bezahlt wurde."). Beim Wechsel zwischen Ausgabe und Einnahme wandert das
   gewählte Geldkonto auf die andere Seite mit, das andere Feld wird geleert;
   beim Wechsel von oder zu Umbuchung werden beide geleert. Die Zuordnung
   steht als kleine Tabelle `BELEG_ARTEN` in `quittung/app.js`.

   **Beide Kontofelder haben ein Suchfeld**: antippen und tippen filtert
   die Liste sofort — nach Kontonummer *und* Bezeichnung, mehrere Begriffe in
   beliebiger Reihenfolge ("6500 mat" wie "mat 6500"), Umlaute egal ("büro",
   "buro" und "buero" finden dasselbe). Der am weitesten vorne passende
   Treffer steht oben und wird mit Enter übernommen; Pfeiltasten bewegen die
   Auswahl, Escape schliesst nur die Liste. Art und MwSt/USt-Code bleiben
   gewöhnliche Auswahlfelder — die sind kurz genug.

   **MwSt/USt-Code**: erste Option ist "Kein MwSt-Code" (leer), vorgewählt
   bleibt `M81` bei Ausgabe bzw. `V81` bei Einnahme (Umsatzsteuer-Codes `V*`
   bei Einnahme, Vorsteuer-Codes `M*`/`I*` bei Ausgabe). Wird im Wofür-Feld
   ein Konto gewählt, dessen Nummer mit 2 beginnt (MWST), springt die
   Auswahl auf "Kein MwSt-Code" und bleibt danach von Hand änderbar. Bei
   einer Umbuchung ist das Feld ausgeblendet, es wird nie ein Code
   geschrieben. Kommt der Beleg aus der Kilometer-Quittung, ist ebenfalls
   "Kein MwSt-Code" vorgewählt (auf der Kilometerpauschale steht keine
   Mehrwertsteuer).
3. Beim Speichern:
   - Zielordner ist `RECEIPT_TARGET_FOLDER_PATH` (Standard
     `Buero/Admin/Finanzen` in `quittung/app.js`) **plus automatisch das
     aktuelle Jahr** als letzte Ebene, z.B. `Buero/Admin/Finanzen/2026`.
   - **Belegnummer-Schema:** `[JJ]-[A|E|U][NNN]`, z.B. `26-A003` — `JJ` =
     aktuelles Jahr (2-stellig), `A`/`E`/`U` = Ausgabe/Einnahme/Umbuchung,
     `NNN` = dreistellig fortlaufend, **getrennt gezählt pro Jahr und Art**.
     Die App liest den Zielordner per WebDAV (`PROPFIND`) und zählt weiter.
     Eine Umbuchung **ohne** Datei bekommt keine Nummer: es wird nur die
     Buchung geschrieben (`Doc` ist `-`), nichts hochgeladen. Mit Datei
     bekommt sie ihre eigene `U`-Reihe (`27-U001`) und wird wie jeder andere
     Beleg abgelegt.
   - **Fotos werden automatisch in ein PDF umgewandelt** (echte PDF-Uploads
     bleiben unverändert) — damit landen im Ordner einheitlich nur PDFs. Die
     Umwandlung passiert komplett im Browser, ohne externe Bibliothek: das
     Foto wird auf ein `<canvas>` gezeichnet, als JPEG re-encodiert und roh
     (`DCTDecode`) in ein von Hand zusammengesetztes Ein-Seiten-PDF
     eingebettet (A4, Bild zentriert/eingepasst, Hoch- oder Querformat je
     nach Seitenverhältnis) — siehe `imageFileToPdfBlob()`/
     `buildSingleImagePdf()` in `quittung/app.js`.
   - Die Datei wird als `[Belegnummer] [Verwendungszweck, max. 60
     Zeichen].pdf` in diesen Ordner hochgeladen, z.B.
     `26-A003 KUARIO Quittung.pdf`.
   - Zusätzlich wird die Buchung als Zeile an `buchungen.txt` im selben
     (Jahres-)Ordner angehängt — die Datei wird **vor** dem Hochladen des
     Belegs geprüft und vorbereitet (siehe "Banana-Import-Format"), damit
     bei einem Abbruch kein PDF ohne Buchung liegen bleibt.

**Wichtig:** Diese Funktion braucht zwingend eine Internetverbindung (die
nächste Belegnummer wird live aus dem Ordnerinhalt ermittelt) — kein
Offline-Modus.

Unter dem Button zeigen zwei Listen ("Letzte Ausgaben"/"Letzte Einnahmen",
je Nummer/Bezeichnung) die letzten 5 bzw. 2 Belege (Umbuchungen `U`
erscheinen bewusst nicht) — anhand der
tatsächlich im Zielordner liegenden Belegdateien ermittelt (Dateiname
`[Belegnummer] [Bezeichnung].ext`), nicht aus `buchungen.txt` (die kann
z.B. nach einem Banana-Import geleert werden, während die Beleg-PDFs
bleiben), neueste zuerst. **Bewusst ohne Betragsspalte**: der Betrag steht
nur in `buchungen.txt` und wäre gerade für ältere Belege oft nicht (mehr)
auffindbar — Nummer und Bezeichnung reichen als schneller Überblick.
Aktualisiert sich nach jedem gespeicherten Beleg sowie beim Zurückkehren in
die App.

### Kilometer-Quittung

Das **Auto-Symbol** in der Kopfzeile öffnet ein Fenster, das aus einer
gefahrenen Strecke einen Spesenbeleg macht:

1. **Start- und Zieladresse** eingeben und suchen — die Treffer erscheinen
   als Liste zum Anklicken (eine Adresse ist selten eindeutig). Mit
   **"+ Zwischenstopp"** lassen sich beliebig viele Punkte dazwischen
   setzen, **"Start und Ziel tauschen"** dreht die ganze Fahrt um (die
   Zwischenstopps in umgekehrter Reihenfolge — der Rückweg).
2. Die App holt die **Route**, je nach Strecke mehrere Varianten ("Route 1 ·
   124.3 km · 90 min"). Ein Klick wechselt die Variante; die Karte zeigt
   immer die gewählte. Kommt nur eine Route zurück, sagt ein Hinweis warum:
   der Routendienst kennt auf dieser Strecke keine zweite, ähnlich schnelle
   Variante (Zürich – Bönigen etwa hat nur eine; alles andere ist deutlich
   länger). Wer trotzdem den tatsächlich gefahrenen Weg abrechnen will,
   setzt einen **Zwischenstopp** auf dieser Strecke — dann fährt die Route
   garantiert dort durch. Alternativen gibt es nur bei genau zwei Punkten:
   mit Zwischenstopps ist die Strecke ja vorgegeben.
3. **Strecke, Fahrzeug, Datum**: die Kilometer kommen aus der Route, lassen
   sich aber überschreiben — gefahren wird selten genau die vorgeschlagene
   Variante. "Hin- und Rückfahrt" verdoppelt sie. Darunter steht laufend
   `124 km × 0.70 = CHF 86.80`.
4. **PDF herunterladen** oder **als Beleg erfassen**. Letzteres öffnet die
   normale Belegmaske mit dem PDF als Datei, dem Datum, dem Betrag und dem
   Verwendungszweck ("Fahrt Rautistrasse 12, Zürich – Campingstrasse 7,
   Bönigen über Bahnhofplatz 1, Luzern, 124 km × 0.70 (VW-Bus)"); Wofür und
   Womit (Soll und Haben) wählt man dort wie bei jedem anderen Beleg, "Kein
   MwSt-Code" ist vorgewählt (auf der Kilometerpauschale steht keine
   Mehrwertsteuer), und der Beleg bekommt wie üblich seine Nummer, landet
   auf Nextcloud und als Zeile in `buchungen.txt`.

Das **PDF** ist A4 hoch: Titel mit Datum und Person, Von/Nach (und, falls
gesetzt, "Über" mit den Zwischenstopps), darunter die Karte mit der
eingezeichneten Route (Start grün, Zwischenstopps blau, Ziel rot), unten die
Abrechnung Strecke / Ansatz / Total.

**Fahrzeuge und Ansätze** stehen in der zentralen `config.json` als
`fahrzeuge: [{ name, satz }]` (siehe "Zentrale Konfiguration") — so lässt
sich ein Ansatz ändern, ohne etwas zu deployen. Fehlt das Feld, gelten
VW-Bus 0.70 und Citroën 0.45 Fr./km aus dem Code.

#### Warum OpenStreetMap und nicht Google Maps

Karte, Adresssuche und Route kommen von **OpenStreetMap**: Adresse →
Koordinaten über **Nominatim**, die Route über **OSRM** (liefert auch
Alternativen), die Kacheln von **tile.openstreetmap.org**. Drei Gründe:

- Die Google-Maps-APIs brauchen alle einen **Schlüssel**, der in diesem
  öffentlichen Repo stünde, plus ein Konto mit Kreditkarte.
- Vom eingebetteten Google-Fenster käme **kein Bild ins PDF**: ein
  Canvas-Export ist durch Cross-Origin-Inhalte gesperrt, und Googles
  Bedingungen verbieten das Abgreifen der Kartendarstellung.
- Die drei OSM-Dienste schicken **CORS-Header**. Nur deshalb lassen sich die
  Kacheln auf ein Canvas zeichnen und von dort als JPEG ins PDF übernehmen —
  ohne das wäre das Canvas "tainted" und nicht auslesbar.

Die Karte wird bewusst **selbst auf ein Canvas gezeichnet** (Kacheln,
Routenlinie, Start-/Zielpunkt, Quellenangabe) statt über eine
Kartenbibliothek: so wandert genau das Bild ins PDF, das am Bildschirm
steht, und es braucht keine weitere Abhängigkeit. Die
Quellenangabe "© OpenStreetMap-Mitwirkende" steht auf dem Bild selbst, wie
die Lizenz es verlangt. Die Dienste sind für gelegentliche Nutzung gedacht
und erlauben sie ausdrücklich — ein paar Quittungen pro Woche sind das.
Ohne Internet funktioniert dieses Fenster nicht (der Rest der App schon).

Für das PDF kommt **pdf-lib** dazu (wie bei Offerten und Etiketten, per
CDN): der kleine PDF-Schreiber in `quittung/app.js` kann nur ein Bild ohne
Text. Der Code steht in `quittung/km.js`.

### Banana-Import-Format (buchungen.txt)

Banana Buchhaltung importiert kein CSV, sondern nur sein eigenes generisches
Tab-getrenntes TXT-Format. Seit 2027 führen wir die Buchhaltung **doppelt**
(Soll/Haben), die Datei hat deshalb diese Kopfzeile (Bananas interne
englische Spaltennamen, siehe
[Doku](https://www.banana.ch/doc/en/node/9947) und
[Spalten](https://www.banana.ch/doc/en/node/9966)):

```
Date	Description	Doc	AccountDebit	AccountCredit	Amount	VatCode
2027-01-15	Druckerpapier	27-A003	6500	1010	45.90	M81
2027-01-20	Untermiete Februar	27-E001	1010	6000	247.20	
2027-01-31	Auslagen zurückbezahlt	-	2001	1010	120.00	
```

(`Date` im Format `yyyy-mm-dd`, Beträge mit Punkt als Dezimaltrennzeichen,
kein Tausendertrennzeichen.) Die drei Zeilen sind eine Ausgabe, eine
Einnahme und eine Umbuchung ohne Beleg. Die Spalten werden so befüllt:

| Datei-Spalte | Quelle |
|---|---|
| `Date` | Datum aus dem Formular |
| `Description` | Verwendungszweck (voller Text, nicht gekürzt) |
| `Doc` | Belegnummer, z.B. `27-A003`; `-` bei einer Umbuchung ohne Datei |
| `AccountDebit` | Soll (das linke Feld) |
| `AccountCredit` | Haben (das rechte Feld) |
| `Amount` | Betrag, immer positiv |
| `VatCode` | MwSt/USt-Code; leer bei "Kein MwSt-Code" und immer leer bei einer Umbuchung |

Die Datei wird als **UTF-8 mit BOM** geschrieben (die drei Bytes `EF BB BF`
am Dateianfang). Banana erwartet laut Doku UTF-8, erkennt das ohne BOM aber
nicht zuverlässig und liest die Datei dann je nach System als ANSI oder
UTF-16 — aus `ä/ö/ü` werden dabei Kauderwelsch-Zeichen. Das BOM ist die
Kennzeichnung in der Datei selbst; Banana (wie auch Excel oder Notepad)
entfernt es beim Lesen wieder, es taucht also nirgends als Text auf.

**Beim Anhängen schaut die App die vorhandene Datei an** (vor dem Hochladen
des Belegs):

- **Leer** (z.B. nach dem Import geleert) oder nicht vorhanden: die
  Kopfzeile wird zuerst geschrieben.
- **Heutige Kopfzeile**: die Zeile wird einfach angehängt.
- **Alte Kopfzeile** (`Income`/`Expenses`/`Category`/`Account`, bis Ende
  2026): es werden nie neue Zeilen unter den alten Kopf gehängt. Die Datei
  wird unverändert als `buchungen_alt.txt` daneben gesichert, dann werden
  die alten Zeilen umgerechnet (bei `Expenses`: Soll = `Category`, Haben =
  `Account`; bei `Income`: Soll = `Account`, Haben = `Category`) und unter
  dem neuen Kopf neu geschrieben. Gibt es `buchungen_alt.txt` schon oder
  schlägt die Sicherung fehl, bricht die App mit einer verständlichen
  Meldung ab und lädt nichts hoch — dann hat jemand den Umbau angefangen
  und nicht zu Ende gebracht, das soll ein Mensch anschauen.
- **Unbekannte Kopfzeile**: Abbruch mit Meldung, nichts wird hochgeladen.

`buchungen.txt` ist bewusst **nicht** direkt die Banana-Buchhaltungsdatei
(deren `.ac2`/natives Format ist proprietär), sondern eine Warteschlange zum
Import: in Banana über **Datei → Import → Bewegungen importieren** einlesen.

### Kontenplan und MwSt/USt-Codes pflegen

Kontenplan und MwSt/USt-Codes werden **nicht** in `quittung/app.js` hart
hinterlegt, sondern zur Laufzeit aus zwei Textdateien geladen —
**unterschiedlich abgelegt**, je nachdem ob sie Projekt-/Kundennamen
enthalten:

- **`mwst.txt`**: reine, nicht auftragsbezogene Banana-Referenzliste der
  MwSt/USt-Codes — liegt im `quittung/`-Ordner im Repo, vom gleichen Origin
  wie die App selbst ausgeliefert (GitHub Pages), reicht ein einfacher
  `fetch()` (kein Nextcloud-Proxy nötig, kein CORS-Thema).
- **`kontenplan.txt`** (seit Januar 2027 **eine** Datei, sie ersetzt
  `konten.txt` und `kategorien.txt`): enthält Kontonummern mit
  Projekt-/Kundenbezug (z.B. Projektnummern laufender Aufträge in den Erlös-
  und Aufwandkonten) — liegt deshalb **vertraulich auf Nextcloud** unter
  `Buero/Admin/App/Finanzen/` statt im (öffentlichen!) Repo, per
  Nextcloud-Proxy geladen (braucht deshalb ein Login, siehe unten). Lokal
  bei dir darf sie als Arbeitskopie `quittung/kontenplan.txt` liegen (in
  `.gitignore` eingetragen, damit sie nicht versehentlich committet wird).
  **Fehlt die Datei auf Nextcloud**, sagt das Beleg-Formular das sichtbar
  (statt still die eingebaute Ersatzliste zu zeigen). Die alten
  `konten.txt`/`kategorien.txt` liest die App nicht mehr; auf Nextcloud
  dürfen sie liegen bleiben.

**Format** (beide Dateien gleich): Tab-getrennte Zeilen `Code<TAB>Bezeichnung`,
ein Eintrag pro Zeile — exakt der Export aus Banana (**Datei → Export →
Daten für Excel/Open Office/…**, Tabellen "Accounts"/"VatCodes", dort die
Beträge-Spalten weglassen/löschen). Zeilen ohne Code (Leerzeilen,
Total-Zeilen) werden beim Einlesen übersprungen. In `kontenplan.txt` bilden
**vier Überschriften ohne Nummer** die Gruppen, und jedes Konto steht genau
einmal darin:

| Überschrift | Inhalt |
|---|---|
| `GELDKONTEN` | Postkonto und Privatkonten |
| `WEITERE KONTEN` | z.B. Modelldepot, Bürogeräte, MWST |
| `ERLÖSE` | Honorare usw. |
| `AUFWÄNDE` | Büromaterial, Miete usw. |

Welche Gruppen bei welcher Art in welchem Feld stehen, zeigt die Tabelle
unter "Quittung" oben. Eine Überschrift, die auf keine der vier passt, wird
ignoriert; ihre Zeilen landen dann in der zuvor geöffneten Gruppe.

**Ändert sich der Kontenplan in Banana:**
- `mwst.txt`: Datei in Banana neu exportieren, Beträge-Spalten entfernen,
  `quittung/mwst.txt` ersetzen, committen und pushen — die App übernimmt die
  Änderung automatisch (alle 60s sowie beim Öffnen des Beleg-Formulars),
  **ohne Code-Update**.
- `kontenplan.txt`: Datei in Banana neu exportieren, Beträge-Spalten
  entfernen, die vier Überschriften setzen, und die Datei direkt in
  Nextcloud unter `Buero/Admin/App/Finanzen/` hochladen (ersetzen) — **kein
  Commit/Push nötig**, die App lädt beim nächsten Öffnen/alle 60s die
  Nextcloud-Version neu.

`MWST_EINNAHME_CODES`/`MWST_AUSGABE_CODES` in `quittung/app.js` legen fest,
welche Codes aus `mwst.txt` überhaupt zur Auswahl stehen (aktuell nur die
gültigen Sätze 0/2.6/3.8/8.1%) — das ändert sich praktisch nie und bleibt
deshalb hart hinterlegt; nur die Beschreibungstexte kommen live aus
`mwst.txt`.

Für den allerersten Start ohne Internet/Login gibt es zusätzlich
`FALLBACK_KONTENPLAN`/`FALLBACK_MWST_CODES` in `quittung/app.js` als
Fallback (danach übernimmt der localStorage-Cache der zuletzt erfolgreich
geladenen Dateien diese Rolle) — bewusst **ohne** die auftragsspezifischen
Zeilen und mit erfundenen Namen für die Privatkonten, da dieser Fallback im
(öffentlichen) Quellcode steht.

**Sicherheitshinweis:** Ein roher Banana-Export (mit Beträgen) enthält reale
Umsatz-/Aufwandszahlen pro Konto — **so eine Datei niemals ins Repo
committen**, da dieses Repo öffentlich auf GitHub liegt (GitHub Pages braucht
ein öffentliches Repo). `*.jcsv`-Dateien sind deshalb in `.gitignore`
eingetragen — vor jedem Export sicherstellen, dass in
`kontenplan.txt`/`mwst.txt` wirklich nur Code und Bezeichnung stehen, keine
Beträge-Spalten.

---

## Wettbewerbsprogramme

Mehrere strukturierte JSON-Zusammenfassungen von
Architekturwettbewerbs-Ausschreibungen hochladen, auf Nextcloud sichern
(geräteübergreifend verfügbar) und tabellarisch vergleichen.

- **JSON hochladen**: eine oder mehrere `.json`-Dateien auswählen. Jede muss
  mindestens ein Feld `projektname` haben, sonst wird sie mit Fehlermeldung
  übersprungen. Erwartetes Schema: Felder wie `auftraggeber`, `bausumme`,
  `groesse`, `termine`, `preisgeld`, `sachjury`, `fachjury`,
  `verfahrenssekretariat`, …
- **Tabelle**: eine Zeile pro Wettbewerb (Projekt, Auftraggeber, Bausumme,
  HNF/GF, Preisgeld, Abgabetermin, Anzahl Preise). Klick auf eine Zeile öffnet
  die Detailansicht mit allen weiteren Feldern (Jury, Verfahrenssekretariat,
  Aufgabe, Experten) sowie einem Löschen-Button.
- **Speicherort**: Zielordner `WETTBEWERB_TARGET_FOLDER_PATH` (Standard
  `Buero/Admin/App/Wettbewerbe` in `wettbewerbsprogramme/app.js`), kein
  Jahresordner (Wettbewerbe sind nicht zwingend jahresgebunden). Jede Datei
  wird unter ihrem (bereinigten) Originaldateinamen abgelegt; erneutes
  Hochladen derselben Datei überschreibt die bestehende Version.
- Lokaler `localStorage`-Cache des zuletzt geladenen Datensatzes als
  Offline-Fallback; Refresh automatisch alle 60s sowie beim Zurückkehren in
  den Tab, oder manuell über "Aktualisieren".

Diese Funktion braucht (wie Quittung) `DELETE` als erlaubte HTTP-Methode im
Cloudflare Worker — siehe Abschnitt "Worker deployen" oben.

---

## Offerten

Offerten **und Rechnungen** (gleiches Formular/Datenmodell, unterschieden
durch das Feld "Typ") aus einzelnen Positionen (Phasen-Überschriften und
Module) zusammenstellen, beliebig hoch-/runterschieben, Zwischentotal / MWST
/ Total automatisch berechnen, auf Nextcloud sichern und als PDF exportieren.
Offerten/Rechnungen lassen sich duplizieren, um für ähnliche Aufträge nicht
alles neu erfassen zu müssen.

- **Liste**: alle gespeicherten Offerten/Rechnungen (Nr., Datum, Typ,
  Projekt, Empfänger, Total, Status), neueste zuerst, mit PDF- (📄) und
  Duplizieren-Button (⧉) pro Zeile. "+ Neu" öffnet den Editor leer (Typ
  "Offerte" vorausgewählt, im Editor umschaltbar), Klick auf eine Zeile
  öffnet ihn zum Bearbeiten. Die **Status**-Spalte ganz rechts ist als
  einziges Feld direkt in der Liste editierbar (Dropdown, ohne den Editor zu
  öffnen) und speichert die Änderung sofort auf Nextcloud.
- **Status**: rein interner Vermerk, taucht **nicht** im PDF auf — nur zur
  eigenen Übersicht, editierbar im Editor (vierte Spalte neben Typ/Nr./
  Datum) oder direkt in der Liste. Rechnungen kennen alle drei Werte (In
  Bearbeitung / Versendet / Bezahlt, siehe `STATUS_LABELS`/
  `statusKeysForTyp()` in `offerten/app.js`) — Offerten dagegen bewusst nur
  zwei (In Bearbeitung / Versendet, kein "Bezahlt": man bezahlt kein
  Angebot). Da "Versendet" bei einer Offerte damit bereits der Endzustand
  ist, erscheint es dort grün (wie "Bezahlt" bei Rechnungen), während es bei
  Rechnungen weiterhin neutral-blau bleibt (dort ist ja erst "Bezahlt" der
  Abschluss). Beim Umschalten des Typs im Editor bleibt eine gültige
  Status-Auswahl erhalten, eine bei Rechnung gesetzte "Bezahlt"-Auswahl
  fällt beim Wechsel zu Offerte auf "In Bearbeitung" zurück.
- **Typ**: Offerte oder Rechnung, jederzeit im Editor umschaltbar (gleiches
  Formular für beide) — "Offert-Nr." heisst dann "Rechnungs-Nr.", und im PDF
  erscheint unterhalb der Summen zusätzlich fix der Satz
  "Zahlbar innert 30 Tagen" (bewusst kein eigenes Feld dafür, kein Datum und
  kein IBAN/QR-Zahlteil — der wird separat übers E-Banking erstellt). Eine
  bestehende Offerte per Typ-Wechsel + Speichern direkt in eine Rechnung
  umzuwandeln, überschreibt dieselbe Datei (kein automatisches "Original
  behalten + neue Rechnung erzeugen") — dafür zuerst **Duplizieren**, dann
  am Duplikat den Typ auf Rechnung stellen.
- **Sprache**: bei **Rechnungen** zusätzlich ein Dropdown Deutsch/
  Französisch — übersetzt alle fixen Textbausteine im PDF (Spaltenköpfe,
  "Zwischentotal"/"MWST"/"Total", "Zahlbar innert 30 Tagen", Datum
  ausgeschrieben, Seitentitel usw., siehe `PDF_I18N` in `offerten/pdf.js`).
  Betreff und Brieftext bleiben freier Text und werden **nicht** automatisch
  übersetzt — bei einer französischen Rechnung selbst auf Französisch
  verfassen. Offerten bleiben immer Deutsch (kein Feld dafür).
- **Editor** — Kopfdaten: Typ, Offert-/Rechnungs-Nr. (optional, frei), Datum
  und Status nebeneinander in der ersten Zeile, darunter Projekt, Empfänger,
  Adresse, dann Stundensatz (Fr./h) und MWST-Satz (%) nebeneinander (beide
  ohne Zähler-Pfeile, reine Eingabefelder) — alles für **diese** Offerte/
  Rechnung. Dazu Betreff und ein freier Brieftext fürs PDF-Anschreiben auf
  der ersten Seite. Der Absender-Ort fürs "Ort, Datum" in der
  Brief-Datumszeile kommt zentral aus `absender.json` (siehe unten), kein
  eigenes Feld pro Offerte/Rechnung. Darunter die **Unterschrift(en)**
  (siehe eigener Abschnitt unten).
- **Projekt**: bei **Offerten** zwei frei eingebbare Felder, Projektnummer
  (optional) und Projekt(-name) — beide unabhängig von der zentral
  verwalteten Projektliste, weil aus einer Offerte nicht immer ein Projekt
  mit eigener Nummer entsteht. Bei **Rechnungen** stattdessen ein Dropdown
  mit derselben zentral verwalteten Projektliste wie Zeiterfassung/
  Pendenzen/Protokoll (siehe Abschnitt "Zentrale Konfiguration"
  oben) — eine Rechnung betrifft praktisch immer ein bereits laufendes,
  nummeriertes Projekt; Auswahl übernimmt Nummer und Name automatisch in
  dieselben (bei Rechnungen nur versteckten) Felder. Liste und PDF zeigen
  "Nummer – Name", sofern eine Projektnummer gesetzt ist. Letzte Option im
  Dropdown ist immer "✎ Eigenes/altes Projekt eingeben…" — blendet dieselben
  Freitextfelder wie bei Offerten ein, für ein altes/abgeschlossenes Projekt,
  das nicht (mehr) in der zentralen Liste steht. Verschwindet ein Projekt
  später aus der zentralen Liste, bleiben bereits gespeicherte Rechnungen
  davon unberührt (Nummer/Name sind beim Speichern als reiner Text
  übernommen worden, keine Live-Verknüpfung) — beim erneuten Öffnen einer
  solchen Rechnung öffnet sich automatisch der Freitext-Modus mit der alten
  Nummer/dem alten Namen vorausgefüllt, damit es nicht aussieht, als sei das
  Projekt verloren gegangen, und eine unabsichtliche Neuauswahl die alten
  Werte nicht überschreibt.
- **Automatische Nummerierung**: Checkbox oberhalb der Positionsliste, pro
  Offerte/Rechnung. Aus wirkt sofort (auch ohne zu speichern) und blendet
  die `1)`/`2)`/… vor den Modultiteln aus — im Web-Formular wie im PDF.
- **Phasen**: freie Zwischenüberschrift innerhalb der Positionsliste (z.B.
  "Vorprojekt", "Bauprojekt"), über "+ Phase hinzufügen". Zählt nicht in die
  Modul-Nummerierung und hat keine Stunden/Kosten.
- **Module**: pro Modul ein Titel (automatische Nummerierung `1)`, `2)`, …
  nach Position unter den Modulen, nicht Teil der Daten, abschaltbar siehe
  oben) mit Kurzbeschrieb darunter — **ein Punkt pro Zeile** im Textfeld,
  gespeichert als Liste für eine Bulletpoint-Darstellung im PDF —, Stunden
  (Zahlenfeld ohne Zähler-Pfeile, Einheit "Std." direkt daneben) und daraus
  berechnete Kosten = Stunden × Stundensatz. Über "+ Modul hinzufügen"
  ergänzen. Die Spaltenbeschriftung ("Modul"/"Stunden"/"Kosten") ist im
  Web-Formular bewusst weggelassen (selbsterklärend); im PDF steht sie
  weiterhin da.
- **Pauschal** (pro Modul, Checkbox neben Stunden): rechnet dieses Modul mit
  einem fest eingegebenen Betrag statt Stunden × Stundensatz ab — im
  Web-Formular wie im PDF erscheint dort "Pauschal" statt einer Stundenzahl.
  Sind in einer Offerte/Rechnung **alle** Module pauschal (keines nach
  Stunden), verschwindet im PDF zusätzlich die ganze Stunden-Spalte
  (Modul/Kosten bleiben zweispaltig), die Zeile "Stundentotal" sowie der
  Hinweissatz "Der mittlere Stundensatz beträgt …" — sinnlos, wenn gar keine
  Stunden verrechnet werden. Enthält die Liste auch nur ein einziges
  Stunden-Modul, bleibt alles wie gewohnt sichtbar. Siehe
  `allePositionenPauschal()`/`ctx.hideStunden` in `offerten/pdf.js`.
- **Bemerkung** (pro Modul, Checkbox "Bemerkung" unter dem Kurzbeschrieb):
  blendet ein zusätzliches Textfeld ein. Erscheint im PDF kursiv, **ohne**
  Bulletpoint, direkt nach den Stichpunkten — z.B. "Besprechungen vor Ort,
  4 Std." als Modul mit Bemerkung "Wegstrecken werden nicht verrechnet".
  Das Häkchen steuert nur, ob das Feld gedruckt wird (`bemerkungAktiv`);
  der Text selbst (`bemerkung`) bleibt beim Abwählen erhalten, falls man
  ihn später wieder einblenden will.
- **Modul-Suche**: Suchfeld unter der Positionsliste durchsucht live Titel
  und Kurzbeschrieb aller bereits geladenen Offerten (Titel, Herkunfts-
  projekt/-datum als Treffer angezeigt) und übernimmt einen Treffer per
  Klick als neues Modul (Stunden danach anpassbar). Bewusst **keine**
  separate Modul-Library — die Offerten sind für die Liste ohnehin schon
  geladen, das spart eine zweite, separat zu pflegende Datenquelle. Siehe
  `allKnownModules()`/`searchModules()` in `offerten/app.js`.
- Phasen und Module liegen in einer gemeinsamen, beliebig sortierbaren Liste
  — am Griff-Symbol (☰) per Drag & Drop frei an eine beliebige Position
  ziehen, mit dem Papierkorb-Symbol entfernen. Eine Phase lässt sich also
  zwischen beliebige Module schieben. Beim Ziehen wird die Zeile live an die
  neue Stelle verschoben (nicht nur ein Rahmen/Schatten als Vorschau) —
  direktes visuelles Feedback wie in üblichen Reorder-Listen; die
  eigentlichen Daten werden erst beim Loslassen aus der finalen Reihenfolge
  übernommen. Siehe `renderPositionen()` in `offerten/app.js`.
- **Summen** unten: Nebenkostenpauschale (fixer, frei eingegebener Betrag,
  "Fr." direkt daneben — nur wenn ungleich null, zählt in Zwischentotal und
  damit auch in die MWST-Berechnung mit hinein), Zwischentotal exkl. MWST
  (Summe aller Modul-Kosten + Nebenkostenpauschale, Phasen zählen nicht
  mit), MWST-Betrag (Zwischentotal × Satz), Total inkl. MWST. Ab
  Zwischentotal werden alle Beträge auf 5 Rappen gerundet (übliche
  Schweizer Rundung) und immer mit 2 Nachkommastellen angezeigt (z.B.
  "10.75 Fr.") — einzelne Modul-Kosten bleiben unverändert/ungerundet.
  Siehe `chFrRounded()`/`chFrRoundedPdf()`.
- **Duplizieren**: im Editor (nur bei einer bereits gespeicherten Offerte)
  oder direkt per ⧉-Button in der Liste. Übernimmt alle Kopf- und
  Positionsdaten in eine neue, noch nicht gespeicherte Offerte; Datum wird
  auf heute gesetzt, Offert-Nr. geleert (bewusst nicht automatisch neu
  vergeben, da frei/optional).
- **Stundensatz-Vorgabe**: Feld auf der Listen-Seite (lokal in
  `localStorage`, `offerten_stundensatz`), wird nur als Vorschlag für
  **neue** Offerten verwendet. Der tatsächlich verwendete Satz wird pro
  Offerte mitgespeichert — ändert sich später die Vorgabe, bleiben bereits
  gespeicherte Offerten unverändert (keine rückwirkende Neuberechnung).
- **Speicherort**: Zielordner `OFFERTEN_TARGET_FOLDER_PATH` (Standard
  `Buero/Admin/App/Offerten und Rechnungen` in `offerten/app.js`), kein
  Jahresordner. Neue Offerten werden als `[Datum] [Projekt].json` abgelegt;
  beim Bearbeiten einer bestehenden Offerte bleibt der Dateiname unverändert
  (Überschreiben statt Duplikat), auch wenn sich Datum/Projekt ändern.

Diese Funktion braucht (wie Quittung und Wettbewerbsprogramme) `DELETE` als
erlaubte HTTP-Methode im Cloudflare Worker — siehe Abschnitt
"Worker deployen" oben.

### Absenderadresse

Enthält echte Geschäftsdaten (Name, Adresse, PLZ/Ort, Ort fürs "Ort, Datum"
in der Brief-Datumszeile, Telefon, E-Mail, Website) — liegt deshalb
**vertraulich auf Nextcloud** statt im (öffentlichen!) Repo, analog zu
`kontenplan.txt` bei Quittung. Bewusst **nicht** pro
Offerte/Rechnung erfasst, da praktisch immer gleich.

**`Buero/Admin/App/Offerten und Rechnungen/_absender.json`** anlegen (im
selben Ordner wie die Offerten-Dateien selbst, aber kein eigener
Offerten-Datensatz — wird beim Auflisten der Offerten ausdrücklich
ausgeschlossen, siehe `ABSENDER_FILENAME`):
```json
{
  "name": "Muster Architekten AG",
  "adresse": "Musterstrasse 12",
  "plz_ort": "8000 Zürich",
  "ort": "Zürich",
  "telefon": "+41 44 000 00 00",
  "email": "office@muster-architekten.ch",
  "website": "www.muster-architekten.ch",
  "iban": "CH93 0076 2011 6238 5295 7"
}
```
Die App lädt die Datei zur Laufzeit per Login (`proxyFetch`, siehe
`loadAbsender()` in `offerten/app.js`) und hält den zuletzt geladenen Stand
zusätzlich in `localStorage` als Offline-Fallback. Fehlt die Datei (noch)
auf Nextcloud, bleibt der Briefkopf im PDF einfach leer, statt dass der
Export fehlschlägt. Wird für den PDF-Briefkopf verwendet (`absender` in
`offerten/app.js`). `iban` ist optional und wird ausschliesslich für die
QR-Rechnung gebraucht (siehe nächster Abschnitt) — ohne dieses Feld
entstehen Offerten/Rechnungen weiterhin normal, nur eben ohne QR-Rechnung-
Seite.

Der Absender erscheint im PDF als Block oben rechts auf der ersten Seite
(Name/Adresse/Telefon/E-Mail/Website), kein zusätzlicher Absender über dem
Empfänger.

### QR-Rechnung

Bei **Rechnungen** wird dem PDF automatisch eine zusätzliche, eigene Seite
mit der Schweizer QR-Rechnung (Empfangsschein + Zahlteil, 210×105mm,
flächenbündig am unteren Seitenrand) angehängt — vorausgesetzt, `iban` ist
in der `_absender.json` gesetzt (siehe oben); fehlt sie, erscheint beim
Export eine Warnung statt eines stillen Fehlens, der Rest des PDFs entsteht
trotzdem normal. Offerten bekommen nie eine QR-Rechnung-Seite.

- **Betrag**: identisch zur gedruckten Summenzeile "Rechnungsbetrag inkl.
  MWST" (`computeTotals()` in `offerten/pdf.js`, von beiden Stellen
  gemeinsam verwendet, damit sie nie auseinanderlaufen können).
- **Referenznummer**: bewusst immer "ohne Referenz" (reine IBAN-Zahlung,
  Typ "NON") — entspricht der bisher vom Büro genutzten Vorlage. Als
  Mitteilung wird stattdessen automatisch "Rechnung \<Nr.\>" (oder der
  Projektname, falls keine Nummer gesetzt ist) mitgegeben.
- **"Zahlbar durch"**: bleibt bewusst immer leer (Feld inkl. Beschriftung
  "Zahlbar durch (Name/Adresse)" zum Selbst-ausfüllen) — Empfänger/Adresse
  der Rechnung sind freier Text ohne Längenbeschränkung und liefen bei
  langen Adressen im Empfangsschein/Zahlteil (feste Spaltenbreite, kein
  Zeilenumbruch) bis in die QR-Code-Fläche hinein.
- **Sprache**: folgt der Sprache der Rechnung (siehe Abschnitt "Sprache"
  oben) — auf Französisch erscheinen auch die Beschriftungen der
  QR-Rechnung französisch (die amtlich vorgeschriebenen SIX-Begriffe, nicht
  frei übersetzt).
- Verwendet aus technischen/rechtlichen Gründen (von SIX für die
  QR-Rechnung vorgeschriebene Standardschrift) bewusst **nicht** die
  Hausschrift Nudica, sondern Helvetica (in pdf-lib fest eingebaut).
- QR-Code-Erzeugung über `qrcode-generator` (CDN, siehe `offerten/index.html`),
  das reine Zahlungs-Textformat ("Swiss Payments Code") wird in
  `buildSpcPayload()` in `offerten/pdf.js` zusammengestellt.

### Unterschriften

Wählbare Unterzeichner (Checkboxen im Editor, nach dem Brieftext, Mehrfach-
auswahl möglich) kommen aus `mitarbeitende` in der zentralen
`Buero/Admin/App/config.json` (siehe Abschnitt "Zentrale Konfiguration" oben)
— dieselbe Liste, die auch bei den Pendenzen fürs Zuordnen/Filtern verwendet
wird (eine Person einmal pflegen statt pro Modul zu duplizieren).

`datei` (die Unterschrift-PNG) wird nur von den Offerten verwendet, alle
anderen Module ignorieren dieses Feld einfach.

Beim PDF-Export werden die PNGs der ausgewählten Personen live von Nextcloud
geladen (Ordner `SIGNATURE_FOLDER_PATH` in `offerten/pdf.js`, Standard
`Buero/Admin/KLG und Rechtliches/Unterschriften`, **im Nextcloud-Konto der
gerade angemeldeten Person**) und auf Seite 1 unter dem Brieftext eingefügt
— Bild und Name nebeneinander, an der Unterkante ausgerichtet. Damit eine
Person auch die Unterschrift der anderen einfügen kann, muss die
entsprechende Datei unter demselben Pfad in **beide** Nextcloud-Konten
gelegt werden (jedes Konto ist ja komplett getrennt, siehe oben) — das ist
manuell zu pflegen, es gibt keinen automatischen Abgleich. Schlägt der
Abruf einer einzelnen Datei fehl (falscher Dateiname, Datei fehlt), wird
das nur als Warnung nach dem Erstellen angezeigt; das PDF entsteht trotzdem,
einfach ohne diese Unterschrift.

**Sicherheitsüberlegung:** Der Abruf läuft über denselben authentifizierten
Kanal (App-Passwort) wie alle anderen Dokumente dieser App, ist also nicht
unsicherer als der Rest. Das eigentliche Risiko liegt woanders: Ein Bild
einer Unterschrift lässt sich, sobald es in einem verschickten PDF steckt,
von praktisch jedem Empfänger wieder herauskopieren und auf andere
Dokumente einfügen — das gilt für jede Stempel-/Bild-Unterschrift,
unabhängig von Nextcloud oder dieser App. Für Offerten/Rechnungen ist das
gängige Praxis, ersetzt aber keine rechtsverbindliche Unterschrift für
Dokumente mit höheren Formanforderungen (z.B. Verträge).

### PDF-Export

"PDF erstellen" (im Editor, oder 📄 pro Zeile in der Liste) erzeugt ein
zweiseitiges (bzw. mehrseitiges, je nach Länge) PDF und lädt es direkt im
Browser herunter:

- **Seite 1 — Anschreiben**: Absenderblock oben rechts, Empfänger-Adressblock
  links (kein wiederholter Absender darüber), Ort/Datum rechtsbündig (z.B.
  "Zürich, 7. September 2026", Ort kommt aus `absender.json`), Betreff,
  Brieftext (mit Zeilenumbruch = Absatz, automatischem Zeilenumbruch bei
  langen Zeilen), danach optional die gewählten Unterschriften (Bild + Name
  nebeneinander, siehe Abschnitt "Unterschriften" oben).
- **Seite 2 (garantiert eigene Seite, auch bei kurzem Brief) — Offerte/
  Rechnung**: Titel ("OFFERTE"/"RECHNUNG"), Projekt, Empfänger, Offert-/
  Rechnungs-Nr., Datum, dann die Positionsliste (Phasen als
  Zwischenüberschrift, Module mit Kurzbeschrieb als Bulletpoints und
  optionaler kursiver Bemerkung danach, Stunden/Kosten-Spalten, Nummerierung
  je nach Einstellung). Vor den Summen ein fixer Hinweis mit dem tatsächlich
  verwendeten Stundensatz dieser Offerte/Rechnung — bei Offerte "Der
  mittlere Stundensatz beträgt [Stundensatz] Fr. Das Honorar wird nach
  effektivem Zeitaufwand abgerechnet, dabei gilt der total geschätzte
  Stundenaufwand als Kostendach.", bei Rechnung nur der erste Satz ("Der
  mittlere Stundensatz beträgt [Stundensatz] Fr.", ohne Kostendach-Klausel,
  da bei der Rechnung bereits abgerechnet wird) — dann die Summen; bei
  Rechnung zusätzlich fix der Satz "Zahlbar innert 30 Tagen" darunter (kein
  eigenes Feld, kein IBAN/QR-Zahlteil — siehe oben). Läuft die
  Positionsliste über eine Seite hinaus, folgen weitere Seiten automatisch
  (mit wiederholtem Spaltenkopf).
- Schrift: die echten Nudica-Schnitte (`fonts/Nudica-Light.otf` /
  `Nudica-Medium.otf` / `Nudica-LightItalic.otf` für Bemerkungen, **nicht**
  die woff/woff2 fürs Web-UI), eingebettet ohne Subsetting — mit Subsetting
  erzeugt die verwendete Bibliothek (pdf-lib + fontkit) mit diesen
  Schriften eine von manchen PDF-Readern abgelehnte Einbettung.
- Technik: `offerten/pdf.js` (nutzt nichts aus `app.js` selbst — die
  Unterzeichner-Konfiguration wird als Parameter übergeben statt dort
  geladen — aber wie `app.js` proxyFetch/davPath/ncSegments/authHeader aus
  `../shared/common.js` fürs Laden der Unterschriften-PNGs), gebaut mit
  [pdf-lib](https://pdf-lib.js.org/) + `@pdf-lib/fontkit` (siehe
  `<script>`-Tags in `index.html`, Version dort gepinnt). Läuft komplett im
  Browser, kein Server/Backend nötig.
- **Bewusst nicht umgesetzt**: die offizielle Schweizer QR-Rechnung
  (Zahlteil mit Swiss-QR-Code, IBAN/Referenznummer-Validierung nach den
  Financial-Standards) — die wird separat übers E-Banking erstellt. Falls
  eine bank-/Postfinance-konforme QR-Rechnung direkt aus der App gebraucht
  wird, ist das ein eigenes, deutlich grösseres Vorhaben.
- **Offline**: Liste/Bearbeiten/Speichern funktionieren wie gewohnt offline;
  "PDF erstellen" braucht (zumindest beim ersten Mal pro Browser-Cache)
  Internet, da pdf-lib/fontkit von einem CDN geladen werden und bewusst
  nicht im Service-Worker vorgecacht sind (siehe Kommentar in
  `offerten/service-worker.js`) — ein einzelner fehlgeschlagener
  Cross-Origin-Fetch soll nicht die ganze App-Shell offline unbrauchbar
  machen.

---

## Adressliste

Firmen- und Personenadressen filtern, in benannten Ansichten speichern und auf
Nextcloud sichern. Nur für den Desktop-Browser gedacht (keine mobile
Breitenbeschränkung wie bei den anderen Apps) — die Tabelle ist so breit wie
das Browserfenster.

- **Speicherort**: jeder Kontakt ist eine eigene JSON-Datei im
  Nextcloud-Ordner `Buero/Admin/App/Adressen` (wie bei den Offerten: ein File pro
  Datensatz statt einer grossen Liste). Diese Funktion braucht deshalb PUT,
  GET, PROPFIND, MKCOL und DELETE — siehe `ALLOWED_METHODS` in `worker.js`.
- **Filtern**: jede Spalte hat ihr eigenes Filterfeld direkt unter dem
  Spaltentitel (Freitext, Gross-/Kleinschreibung egal; bei Weihnachtskarte
  ein Alle/Ja/Nein-Dropdown). Es lässt sich also nach jeder beliebigen
  Kombination von Spalten gleichzeitig filtern. Kopf- und Filter-Zeile
  bleiben beim Scrollen sichtbar (die Tabelle hat eine eigene, auf ca. 62%
  der Fensterhöhe begrenzte Scroll-Fläche).
- **Sortieren**: auf einen Spaltentitel klicken sortiert danach (nochmals
  klicken kehrt die Richtung um) — funktioniert für jede Spalte.
- **Spalten**: welche Spalten sichtbar sind, lässt sich über die Checkboxen
  oberhalb der Tabelle einstellen. Die Reihenfolge der sichtbaren Spalten
  lässt sich direkt in der Tabelle per Drag & Drop am Spaltentitel ändern.
- **Distanz-Spalte**: eine reine 4-stellige Schweizer PLZ (z.B. "8000") ins
  Filterfeld der Spalte "Ort" eingegeben wird als Distanz-Referenz
  verstanden statt als Text-Suche (dort als Textfilter ohnehin nutzlos —
  würde nur Zeilen zeigen, deren "Ort"-Feld diese PLZ wörtlich enthält).
  Die Spalte "Distanz" blendet sich dadurch automatisch ein (falls noch
  nicht sichtbar) und zeigt für jeden Kontakt die Luftlinien-Distanz ab
  dieser PLZ (`adressliste/plz-data.js`, Koordinaten pro PLZ-Zentrum von
  GeoNames, CC BY 4.0); die Liste sortiert sich gleich danach (nicht
  auflösbare Einträge bleiben dabei immer am Ende, unabhängig von der
  Sortierrichtung). Die Spalte "Distanz" hat zusätzlich ihr eigenes
  Eingabefeld für dieselbe Referenz-PLZ — beide schreiben denselben Wert
  (`currentView.filters.distanz`, landet darum automatisch mit in
  gespeicherten Ansichten), blenden aber bewusst keine Zeilen aus: die
  Liste wird sortiert, nicht eingeschränkt. Einmal gesetzt, bleibt die
  Referenz-PLZ bestehen, auch wenn im "Ort"-Filter danach wieder normal
  nach einem Ortsnamen gesucht wird (z.B. "nur Kontakte mit 'Muster AG' im
  Ort, sortiert nach Distanz ab 8000") — zum Ändern/Löschen ist danach die
  Distanz-Spalte selbst die massgebliche Stelle. Das Feld "Ort" wird als
  "PLZ Ortsname" gelesen; fehlt die PLZ (ältere Einträge haben teils nur
  den Ortsnamen), wird der Ortsname gegen dieselbe Liste nachgeschlagen —
  bei mehrdeutigen Ortsnamen (z.B. gleichnamige Orte in verschiedenen
  Kantonen) nicht zwingend der richtige Treffer, ein bewusst in Kauf
  genommenes Limit dieser Heuristik. Nicht auflösbare Einträge (leeres oder
  unbekanntes "Ort"-Feld) zeigen "?" statt einer Distanz.
- **Kategorie, Status**: kommen aus einem gemeinsam verwalteten Optionen-Set
  (`_optionen.json`, im selben Nextcloud-Ordner) statt aus freiem Text —
  Dropdowns statt Textfelder, sowohl im Editor als auch direkt in der
  Tabelle (zusammen mit Kontaktperson und Weihnachtskarte lassen sich diese
  vier Felder ändern, ohne den Editor zu öffnen). Neue Werte lassen sich
  über "+ neu…" in jedem Dropdown oder über den Button "⚙ Optionen"
  hinzufügen; Entfernen über "⚙ Optionen" löscht nur aus der Auswahlliste,
  nicht aus bereits gespeicherten Kontakten mit diesem Wert. Beim
  allerersten Start werden die Listen automatisch aus den schon
  vorhandenen Kontakten befüllt. `_optionen.json` liegt im selben Ordner wie
  die Kontakt-Dateien und wird beim Laden der Kontaktliste ausdrücklich
  ausgeschlossen (`OPTIONS_FILENAME`-Filter in `refreshContacts()`) — sonst
  würde sie selbst als leerer Phantom-Kontakt mit allen Status-Werten
  angezeigt.
- **Kontaktperson**: dagegen KEIN frei verwaltetes Optionen-Set, sondern ein
  Dropdown direkt aus den Mitarbeitenden der zentralen `config.json` (siehe
  Abschnitt "Zentrale Konfiguration" oben) — kein "+ neu…", keine Verwaltung
  über "⚙ Optionen". Ein gespeicherter Wert, der zu niemandem in der
  aktuellen Mitarbeitenden-Liste mehr passt (z.B. nach einem Namenswechsel),
  bleibt trotzdem als Option erhalten statt zu verschwinden.
- **Ansichten speichern**: die aktuelle Kombination aus Spalten (inkl.
  Reihenfolge), Filtern und Sortierung lässt sich unter einem Namen speichern
  (z.B. "Weihnachtskarten" = nur Firma/Vorname/Name/Weihnachtskarte, gefiltert
  auf Weihnachtskarte = Ja). Jede Ansicht ist — wie die Kontakte selbst —
  eine eigene JSON-Datei, im Unterordner `Buero/Admin/App/Adressen/Ansichten`,
  also für alle Personen mit Zugriff auf diesen Ordner gleich sichtbar. Ist
  gerade eine gespeicherte Ansicht aktiv und man klickt "Ansicht speichern"
  mit demselben Namen, wird diese Ansicht überschrieben; gibt man dagegen
  einen anderen, noch nicht vergebenen Namen ein, entsteht eine **neue**
  Ansicht (die ursprüngliche bleibt unverändert erhalten) — nur bei einem
  Namen, der bereits einer anderen Ansicht gehört, fragt die App vor dem
  Überschreiben nach.
- **Bemerkungen sind ein Verlauf**, kein Freitextfeld: jeder Eintrag hält
  fest, **wann** und von **wem** er stammt. Im Editor steht oben ein Feld für
  die neue Bemerkung ("+ Eintrag"), darunter die bisherigen als
  Bulletpoints, **neueste zuoberst** ("04.11.2026, 10:15 · Anna — Vorprojekt
  besprochen"). Wer etwas ergänzt, überschreibt damit nichts — bei einem
  Adressbuch, in dem zwei Leute über Jahre Notizen hinterlassen ("Offerte
  angefragt", "zieht um"), ist genau das der Zweck. Ein kleines "×" entfernt
  einen Eintrag wieder (Vertipper sollen sich korrigieren lassen). Steht
  beim Speichern noch Text im Eingabefeld, wird er automatisch als Eintrag
  übernommen, damit nichts verloren geht.
  - In der **Tabelle**, im **Filter** und im **CSV-Export** erscheinen die
    Texte einzeilig hintereinander (neueste zuerst, mit " · " getrennt) —
    dort ist kein Platz für Datum und Person, der Text bleibt aber
    durchsuchbar.
  - **Gespeichert** wird ein Array `[{ at, von, text }]`. Eine frühere
    Freitext-Bemerkung wird weiterhin gelesen und als ein Eintrag gezeigt
    (mit `updatedAt`/`updatedBy` als bester Näherung für Datum und Person);
    beim nächsten Speichern wandert sie von selbst ins neue Format
    (`bemerkungenListe()` in `adressliste/app.js`). Es muss also keine
    bestehende Datei angefasst werden.
- **Gleichzeitige Bearbeitung**: weil jeder Kontakt eine eigene Datei ist,
  können zwei Personen problemlos gleichzeitig verschiedene Einträge
  bearbeiten. Für den selteneren Fall, dass zwei Personen genau denselben
  Eintrag gleichzeitig öffnen, trägt jeder Kontakt `updatedAt`/`updatedBy`
  (Zeitstempel + Anzeigename der zuletzt speichernden Person, sichtbar im
  Editor und optional als Spalte "Zuletzt geändert"). Vor dem Speichern eines
  bestehenden Kontakts wird der Stand auf Nextcloud nochmals frisch geladen
  und mit dem Stand beim Öffnen verglichen — weicht er ab, warnt die App
  (wer hat wann geändert) und lässt die Wahl zwischen Überschreiben und
  neu laden. Das ist kein echtes Locking (dafür bräuchte es einen Server),
  verhindert aber, dass eine fremde Änderung stillschweigend verloren geht.
- **CSV-Import**: am Ende der Seite lässt sich eine CSV-Datei importieren
  (Spalten Kategorie, Status, Kontaktperson, Vorname, Name, Firma, Strasse,
  Ort, Tel, Mail, Website, Bemerkungen, Projekte, Weihnachtskarte; eine
  importierte Bemerkung wird zum ersten Verlaufseintrag, mit dem
  Importdatum und der importierenden Person). Jede
  Zeile wird als **neuer** Kontakt angelegt, ohne Abgleich mit bestehenden
  Einträgen — für den einmaligen Start mit einer bestehenden Liste gedacht,
  nicht für wiederholte Abgleiche.
- **CSV-Export**: daneben exportiert "Aktuelle Ansicht als CSV exportieren"
  — anders als der Import — genau das, was die Tabelle gerade zeigt:
  sichtbare Spalten in ihrer aktuellen Reihenfolge, gefiltert und sortiert
  wie die aktuelle Ansicht (z.B. nur die Weihnachtskarten-Liste, oder nur
  Landschaftsarchitekten sortiert nach Status).
- **Etiketten-PDF**: "Aktuelle Ansicht als Etiketten-PDF" legt genau wie der
  CSV-Export für jeden gerade sichtbaren (gefilterten) Kontakt ein
  Adressetikett an (`adressliste/etiketten.js`, nutzt pdf-lib wie die
  PDF-Exporte bei Offerten/Protokoll) — pro Etikett Firma, Vorname/Name,
  Strasse, Ort, jeweils nur falls vorhanden; Kontakte ganz ohne eine dieser
  Angaben werden übersprungen (Hinweis danach, wie viele). A4-Bogen mit 3
  Spalten × 7 Zeilen (21 Etiketten, je ca. 6.3×3.7cm) — ein generisches,
  selbst berechnetes Raster statt eines bestimmten Etiketten-Produkts; bei
  bereits vorgeschnittenen Bögen vorher einen Probedruck gegenprüfen.

---

## Pendenzen

Einfache To-do-Liste, nach Projekt und Person filterbar.

- **Speicherort**: anders als Offerten/Adressliste (eine Datei pro
  Datensatz) liegen alle Pendenzen in **einer** gemeinsamen Datei
  `Buero/Admin/App/Pendenzen/pendenzen.json` — bei kurzen, oft schnell
  angehakten/ergänzten Texten wäre eine Datei pro Pendenz nur Overhead.
- **Gleichzeitige Bearbeitung**: da alle Pendenzen eine Datei teilen, würde
  ein einfaches Überschreiben Änderungen einer anderen Person verlieren.
  Beim Speichern wird deshalb der aktuelle Serverstand nochmals geholt und
  pro Pendenz (per id) gemergt — die jeweils neuere `updatedAt` gewinnt, nur
  lokal oder nur serverseitig bekannte Pendenzen bleiben in jedem Fall
  erhalten. Anders als bei den Offerten (Feld-Merge) ist das ein Merge auf
  Ebene ganzer Listeneinträge, ohne Nachfrage-Dialog. Endgültiges Löschen
  (siehe unten) markiert deshalb nur `geloescht:true` statt den Eintrag
  sofort aus der Liste zu entfernen — ein Gerät mit veraltetem lokalem Stand
  (z.B. ein lange nicht geöffneter Tab) kennt eine echte Entfernung sonst
  nicht und würde die längst gelöschte Pendenz beim nächsten Speichern über
  die "nur lokal bekannt bleibt erhalten"-Regel wieder zurückschreiben —
  genau das sorgte vor der Umstellung auf Tombstones gelegentlich dafür,
  dass alte erledigte Pendenzen plötzlich wieder auftauchten. Als
  `geloescht` markierte Pendenzen werden überall ausgeblendet und nach 30
  Tagen beim nächsten Sync endgültig aus der Datei entfernt, damit sie nicht
  für immer Spuren hinterlassen.
- **Projekte & Farben**: kommen aus derselben zentralen `projekte.txt` wie die
  Zeiterfassung, damit ein Projekt überall gleich heisst und gleich aussieht
  — Zuordnung/Filter/Farbe erfolgen dabei über den **Projektnamen** (siehe
  Abschnitt "Zentrale Konfiguration" oben), eine Pendenz speichert im Feld
  `projekt` also den Namen,
  nicht eine Nummer. Ein Klick auf einen Projekt-Button
  filtert die Liste; eine neue Pendenz wird automatisch dem gerade
  ausgewählten Projekt zugeordnet ("Alle" → Pendenz ohne Projekt). Die ganze
  Zeile nimmt die Projektfarbe als Hintergrund an (nicht nur ein schmaler
  Rand) — der Projektname steht bewusst nicht zusätzlich als Text daneben,
  die Farbe reicht zum Erkennen, Platzgründe. Text/Icons wechseln je nach
  Helligkeit der Farbe automatisch zwischen Weiss und der normalen
  Textfarbe (`isDarkColor()` in `pendenzen/app.js`, grobe Luma-Schwelle,
  keine volle WCAG-Kontrastprüfung).
- **Personen**: die (aktuell 2) Personen für die Personen-Filterknöpfe
  kommen aus `mitarbeitende` in derselben `config.json` (gemeinsam mit den
  Offerten, siehe Abschnitt "Unterschriften" dort — eine Person einmal
  pflegen statt pro Modul zu duplizieren). Ein eigenes Personen-Dropdown beim
  Erfassen gibt es
  bewusst nicht (mehr): wie beim Projekt kommt die Person rein aus dem
  aktiven Personen-Filter, das deckt den Bedarf schon ab. In der Zeile
  selbst erscheint nur das Kürzel (Initialen), der volle Name als Tooltip
  bzw. im Bearbeiten-Modus.
- **Mehrere Zuständige**: eine Pendenz kann auf mehrere Personen laufen.
  Im Bearbeiten-Modus (Pendenz antippen) stehen dafür die Kürzel aller
  Mitarbeitenden als Knöpfe — antippen schaltet eine Person dazu oder weg;
  in der Zeile erscheint je zuständiger Person ein Kürzel. Es gibt nur eine
  Pendenz und ein Häkchen: wer sie abhakt, hakt sie für alle ab (Pendenzen
  werden deshalb auch aus Protokollen nie je Person dupliziert).
- **Alle zuständig = kein Tag**: sind ALLE aktuellen Mitarbeitenden
  angetippt, trägt die Pendenz bewusst keinen persönlichen Tag mehr — in
  einem kleinen Büro unterscheiden Kürzel, die ohnehin alle nennen, nichts
  und kosten nur Platz. Gespeichert wird dann `person: null`. Umgekehrt
  gilt: eine Pendenz ohne Tag geht alle an und erscheint deshalb in **jedem**
  Personenfilter, nicht nur unter "Alle". Im Bearbeiten-Modus stehen bei
  einer solchen Pendenz alle Kürzel als gewählt da; ein Klick nimmt eines
  weg und macht daraus wieder eine persönliche Zuweisung. "Niemand
  zuständig" und "alle zuständig" sind damit derselbe Zustand.
- **Erfassen**: Enter im Textfeld erfasst direkt -- ein `<form>` mit
  submit-Event deckt Klick auf "+" und Enter am Desktop ab, zusätzlich ein
  eigener keydown-Handler ausschliesslich fürs Textfeld: in als
  Home-Bildschirm-App installierten PWAs auf iOS löst die Eingabetaste/das
  Häkchen der virtuellen Tastatur das native Form-Submit bekanntermassen
  nicht zuverlässig aus (WebKit-Eigenheit nur im Standalone-Modus, in einem
  normalen Safari-Tab funktioniert es). Zusätzlich `type="search"` statt
  `"text"` fürs Eingabefeld (ein weiterer bekannter, risikoarmer Kniff dafür
  -- Suchfelder haben in Safari eine eigene, verlässlichere native
  Tastatur-Behandlung). **Unverifiziert auf echtem iPhone** (im Entwicklungs-
  Setup nicht testbar) -- falls es dort immer noch nicht zuverlässig
  funktioniert, ist "+" antippen die verlässliche Alternative, dafür bleibt
  der Button bewusst bestehen.
- **Erledigen & Löschen**: Abhaken verschiebt eine Pendenz optisch in den
  Abschnitt "Erledigt" weiter unten (durchgestrichen), lässt sich dort
  jederzeit wieder zurückholen (Häkchen entfernen). "🗑 erledigte löschen"
  löscht endgültig nur die erledigten Pendenzen, die im **aktuell aktiven**
  Projekt-/Personen-Filter sichtbar sind — nicht alle erledigten überhaupt.
- **Nachträglich ändern**: eine offene Pendenz anklicken (der Text, nicht
  die Checkbox) aktiviert den Bearbeiten-Modus für Text, Projekt und Person
  (Projekt/Person auch wieder entfernbar) — kein separates Symbol nötig, die
  Checkbox schaltet unabhängig davon nur ab/an. Die Auswahllisten speichern
  sofort, der Text beim Verlassen des Feldes bzw. mit Enter (ein leeres
  Textfeld wird ignoriert, der bisherige Text bleibt erhalten).
- **Reihenfolge**: der Ziehgriff (☰) an einer offenen Pendenz verschiebt sie
  per Drag & Drop frei innerhalb der aktuell sichtbaren (gefilterten)
  Liste — über Pointer Events verdrahtet (nicht die HTML5-Drag&Drop-API,
  die auf Touchscreens praktisch nicht funktioniert), deckt also Maus,
  Touch und Stift einheitlich ab; die Anwählfläche des Griffs ist bewusst
  grosszügiger als das sichtbare Symbol. Die Reihenfolge bleibt über
  Filter- und Geräte-Wechsel hinweg erhalten. Neue Pendenzen landen immer
  zuoberst. Der Erledigt-Bereich hat keine manuelle Reihenfolge (sortiert
  nach Erledigt-Zeitpunkt).
- **Sync-Warteschlange**: mehrere Änderungen (z.B. der allererste
  Ladevorgang beim Öffnen der App und direkt danach eine neu erfasste
  Pendenz) laufen serialisiert nacheinander statt parallel überlappend --
  sonst könnte ein noch laufender älterer Ladevorgang eine zwischenzeitlich
  bereits gespeicherte neue Pendenz beim Zurückschreiben wieder verlieren.

---

## Protokoll

Sitzungsprotokolle (Aktennotizen) erfassen: Header (Sitzungstitel, Projekt,
Datum/Zeit, Ort), Teilnehmende mit optionalem Kürzel, Hauptteil als einfache
Liste aus Zwischentiteln und Stichpunkten (Struktur analog zu Phasen/Modulen
bei den Offerten), PDF-Export, auf Nextcloud gesichert (ein File pro
Protokoll, wie bei den Offerten).

- **Speicherort**: `Buero/Admin/App/Protokolle`, ein JSON pro Protokoll.
- **Datum/Zeit vorausgefüllt**: ein neues Protokoll schlägt automatisch das
  heutige Datum sowie "Zeit von" als aktuelle Uhrzeit vor, auf die
  nächstgelegenen 15 Minuten gerundet (`roundedTimeNow()` in
  `protokoll/app.js`) — beides lässt sich wie gewohnt anpassen.
- **Projekt**: Dropdown aus derselben zentralen `projekte.txt` wie
  Zeiterfassung/Pendenzen (siehe Abschnitt "Zentrale Konfiguration" oben).
  Anders als bei Zeiterfassung/Pendenzen (nur der Name) zeigen Auswahl,
  Liste und PDF hier **Projektnummer UND Name** ("021 – Neubau Werkhof").
- **Teilnehmende & Kürzel**: Büro-Personen (aus `mitarbeitende` in derselben
  `config.json`) lassen sich per "+ Name"-Knopf hinzufügen und bekommen ihr Kürzel
  automatisch (Initialen, nicht änderbar); externe Teilnehmende werden über
  "+ Teilnehmer/in" als freie Zeile angelegt.
- **Vorschläge beim Eintippen**: im Namensfeld einer neu angelegten externen
  Person erscheinen live Vorschläge aus den schon geladenen, früheren
  Protokollen (analog zur Modul-Suche bei den Offerten, bewusst keine
  separate Personen-Liste oder ein zusätzliches Suchfeld — Eintippen und
  Auswählen sind derselbe Schritt). **Enter** oder **Tab** übernimmt direkt
  den bestpassenden Vorschlag samt zuletzt verwendetem Kürzel; ohne Treffer
  bleibt der eingetippte Name einfach als neue, freie Person stehen. Bereits
  im aktuellen Protokoll vorhandene sowie Büro-Personen (die eigene
  "+ Name"-Knöpfe haben) erscheinen nicht als Vorschlag.
- **Hauptteil**: Zwischentitel und Stichpunkte lassen sich wie die
  Phasen/Module bei den Offerten per Ziehgriff neu anordnen. Rechts an jedem
  Stichpunkt stehen die Kürzel aller Teilnehmenden als Knöpfe: angetippt
  wird der Punkt zur Pendenz dieser Person — das markiert ihn zugleich als
  Pendenz (kein separates Häkchen nötig). Es lassen sich **mehrere Personen**
  antippen; der Punkt läuft dann auf alle.
- **Automatische Pendenzen**: ist ein angetipptes Kürzel das einer
  **Büro**-Person (externe Teilnehmende lösen nichts aus), wird beim
  Speichern automatisch ein Eintrag in
  `Buero/Admin/App/Pendenzen/pendenzen.json` angelegt/aktualisiert (Person und
  Text aus dem Protokoll; als Projekt wird der reine **Name** des im Protokoll
  gewählten Projekts übernommen, nicht die Nummer — Pendenzen ordnet Projekte
  namensbasiert zu, siehe Abschnitt "Zentrale Konfiguration" oben). Sind
  mehrere Büro-Personen angetippt, entsteht trotzdem **genau eine** Pendenz —
  sie trägt dann alle Zuständigen (und, falls das alle Mitarbeitenden sind,
  gar keinen Tag mehr; siehe "Pendenzen" oben). Derselbe Punkt steht also nie
  mehrfach in der Liste. Die
  Pendenz-ID ist über Protokoll- und Stichpunkt-ID stabil: ein erneutes
  Speichern aktualisiert denselben Eintrag (Textänderungen werden
  übernommen), statt zu duplizieren, und ein in der Pendenzen-App bereits
  gesetztes Häkchen bzw. eine manuell geänderte Reihenfolge bleiben dabei
  erhalten. Wird ein Kürzel wieder abgewählt oder der Stichpunkt gelöscht,
  verschwindet die zugehörige, vom Protokoll selbst angelegte Pendenz auch
  wieder. Pendenzen, die in einer Zwischenfassung kurzzeitig je Person
  angelegt wurden, führt der nächste Sync wieder zu der einen Pendenz des
  Stichpunkts zusammen (erledigt bleibt sie nur, wenn sie es in allen
  Einzeleinträgen war) — ein längst erledigter Punkt kommt also nicht als
  offen zurück, und nichts wird gelöscht und neu angelegt. Kein Merge mit gleichzeitigen Änderungen aus der Pendenzen-App
  selbst (anders als deren eigener Sync) — Protokolle werden dafür deutlich
  seltener gespeichert als einzelne Pendenzen bearbeitet.
- **Gleichzeitige Bearbeitung**: wie bei der Adressliste — vor dem Speichern
  eines bestehenden Protokolls wird der Serverstand nochmals verglichen,
  bei einer Abweichung warnt die App und lässt die Wahl zwischen
  Überschreiben und neu laden.
- **PDF-Export**: eine durchgehende Seite (kein Brief/Positionen-Split wie
  bei den Offerten) mit der Büro-Anschrift als Kopfzeile oben rechts, Titel,
  Meta-Infos, Teilnehmenden und dem Hauptteil; die Kopfzeile kommt aus der
  zentralen `config.json` (`bueroName`, `bueroZusatz`, `adresse` mit
  `strasse`/`plz`/`ort`, `email` — siehe Abschnitt "Zentrale Konfiguration"
  oben), steht auf höchstens zwei Zeilen und nur auf der ersten Seite; bei
  den **Teilnehmenden** steht das Kürzel in Klammern hinter dem Namen
  ("Anna Bächler (AB)"), damit sich die Kürzel neben den Stichpunkten
  zuordnen lassen — wer kein Kürzel hat, steht nur mit Namen da; rechts neben jedem Stichpunkt bleibt eine schmale Spalte
  frei, in der — falls gesetzt — die Kürzel der zuständigen Personen stehen
  ("AN, TB").
  Nutzt dieselbe pdf-lib-Infrastruktur wie die Offerten (`protokoll/pdf.js`,
  eigenständig gehalten).

---

## Timeline

Terminplanung als horizontaler Zeitbalken (Gantt-artig), rein browserbasiert
(kein PDF-Export). Der Ordner heisst `timeline/` (das Modul hiess früher
"Zeitplanung"/`zeitplanung/`). Unter der alten Adresse `.../zeitplanung/`
liegt bewusst ein minimaler Redirect-Stub (`zeitplanung/index.html` +
eigener `service-worker.js`), damit bestehende Lesezeichen/Home-Bildschirm-
Icons nicht ins Leere laufen, sondern automatisch nach `../timeline/`
weitergeleitet werden — inkl. eigener Service-Worker-Aktualisierung, damit
das auch für bereits offene alte Tabs zuverlässig funktioniert (siehe
Abschnitt "Bekannte Grenzen"/`registerServiceWorkerWithAutoUpdate()` in
`shared/common.js`). Die ausführliche Bedienungsanleitung steht nicht mehr
fest auf der Seite, sondern hinter dem ?-Symbol ("Hilfe") neben Startseite/
Einstellungen oben rechts. Das Zeitfenster reicht von **einem Jahr vor
heute** (52 Wochen vor dem Montag der aktuellen Woche) bis **zwei Jahre
danach** — rollend, kein festes Kalenderjahr; beim erneuten Öffnen
verschiebt es sich also automatisch mit. Dass es an einem Montag beginnt,
ist Absicht: so fallen Wochenlinien und Tagesraster immer zusammen.
**Geladen wird trotzdem bei heute**: die Ansicht steht so, dass der heutige
Tag die erste sichtbare Spalte direkt neben der Namensspalte ist — die
Vergangenheit liegt links davon, man scrollt nur hin, wenn man sie braucht.

- **Speicherort**: EINE gemeinsame Datei
  `Buero/Admin/App/Timeline/zeitplanung.json` (wie bei den Pendenzen) statt
  einer Datei pro Projekt/Aufgabe.
- **Zeilen von oben nach unten**:
  - **Mitarbeitende** (aus `mitarbeitende` in der zentralen `config.json`,
    siehe Abschnitt "Zentrale Konfiguration" oben) — hier Ferien/Frei
    eintragen (Balken immer grau). Frei/Ferien-Balken entstehen bewusst nur
    durch **Ziehen** (immer mehrtägig, kein Termin per Klick wie bei
    Projekten). Erkannt werden sie am Titel: **"ferien"**, **"frei"**,
    **"weg"** oder **"abwesend"** als Teilstring, nicht nur exakt — also auch
    z.B. "Weihnachtsferien" (`isFreiTitle()` in `timeline/app.js`). Sie
    erscheinen **nur in der Zeile der betreffenden Person**; die früheren
    zeilenübergreifenden Ferienstreifen über alle Zeilen sind weg, sie
    verdeckten die Projektbalken, ohne etwas zu zeigen, was nicht auch in der
    Personenzeile steht.

    Über das 🗓-Symbol neben dem Namen lässt sich pro Person ein
    **Wochenschema** hinterlegen (an welchen Wochentagen sie regulär da ist,
    wahlweise "jede Woche" oder "jede 2. Woche" ab einem gewählten
    Ankerdatum); in Kurzform steht es unter dem Namen, z.B. "Mo Di · Fr
    14-tägl.".

    **Anwesenheit als Füllstand** (`anwesenheitHtml()`/`tagInfo()` in
    `timeline/app.js`): Jeder Anwesenheitstag ist ein helles Feld, das von
    unten so weit gefüllt ist, wie der Tag **verplant** ist (Summe aller
    Pensen dieses Tages über alle Projekte, auf 100% gedeckelt). Überbucht
    wird das Feld rötlich mit rotem Strich oben, ein Zusatztag bekommt einen
    kleinen blauen Punkt oben rechts, eine Ausnahme einen gestrichelten
    Rahmen ohne Füllung. Tage ohne Arbeit bleiben leer, Samstag/Sonntag nur
    leicht getönt. Ferientage bekommen bewusst **kein** eigenes Feld — dort
    liegt ohnehin der schraffierte Ferienbalken mit seiner Beschriftung.

    Die Darstellung hat **drei Stufen**, umgeschaltet nach der Tagesbreite
    (`ANWESENHEIT_TAGE_MIN_WIDTH`/`ANWESENHEIT_DETAIL_MIN_WIDTH`):

    | Stufe | ab | Darstellung |
    |---|---|---|
    | 1 · Wochen | < 10 px/Tag | eine Zelle je Person und Woche: Füllung/Zahl = Ø verplantes Pensum über die Anwesenheitstage dieser Woche, darunter ein Punkt je Wochentag (gefüllt = anwesend, leer = Ausnahme/Ferien, rot = überbucht; Wochenendtage nur, wenn dort ein Zusatztag liegt) |
    | 2 · Tage kompakt | 10–24 px/Tag | jeder Tag ein eigenes Feld ohne Zahl, Kopfzeile mit den Initialen der Wochentage |
    | 3 · Tage im Detail | ab 24 px/Tag | zusätzlich das verplante Pensum als Zahl im Feld (ohne "%"), Kopfzeile mit Wochentag und Datum |

    Die Zahl steht nur, wo tatsächlich etwas verplant ist — ein freier Tag
    bleibt zahlenfrei. Jedes Feld hat einen Tooltip, der "%" ausschreibt
    (z.B. "Di 8.12.: 90 % verplant, 0.8 h frei", in der Woche "KW 50: 3
    Anwesenheitstage, Ø 90 % verplant").

    **Umschalten** (Ausnahme bzw. Zusatztag) geht nur in Stufe 3: ein Klick
    auf einen Schema-Tag macht ihn zur **Ausnahme** (z.B. ein einzelner
    freier Montag ohne eigenen Ferien-Eintrag), ein Klick auf einen nicht
    markierten Tag zum einzelnen **Zusatztag** — nochmaliges Anklicken macht
    es rückgängig. In Stufe 1 und 2 zoomt ein Klick stattdessen auf diese
    Stelle hinein, statt blind den falschen Tag zu treffen.
  - **Projekte** — entweder per Dropdown aus derselben zentralen `projekte.txt`
    wie Zeiterfassung/Pendenzen (siehe Abschnitt "Zentrale Konfiguration"
    oben; Zuordnung/Farbe über den Namen, nicht die Nummer) oder frei benannt
    über das Textfeld daneben — für Vorhaben, die (noch) nicht in der
    offiziellen Liste stehen. Auf Klick auf den Projekttitel lässt er sich
    frei umbenennen; die Pfeile ▲▼ (erscheinen beim Überfahren der Zeile)
    verschieben ein Projekt nach oben/unten. Auf-/zuklappbar.

    Balken (Start–Ende) und Termine (ein einzelnes Datum, als Raute) liegen
    **direkt im Projekt** — eine Ebene "Aufgabe" gibt es seit Dezember 2026
    nicht mehr (siehe "Migration" unten). Sie werden automatisch auf so wenige
    **Spuren** verteilt, dass sich nichts überdeckt: aufeinanderfolgende
    Phasen landen hintereinander auf einer Spur, nur zeitlich Überlappendes
    weicht eine Spur tiefer aus. Termine bekommen eigene, schmalere Spuren
    unter den Balken, wobei für die Kollision die Raute **samt Beschriftung**
    zählt — zwei nahe beieinanderliegende Termine kommen also untereinander
    statt übereinander. Die Reihenfolge ist stabil (nach Start, bei
    Gleichstand nach `id`), und während des Ziehens wird **nicht** neu
    gestapelt, erst beim Loslassen (`layoutProjekt()` in `timeline/app.js`).
    Unter den belegten Spuren steht immer eine leere, gestrichelt markierte
    Spur zum Zeichnen — so findet man auch dann Platz, wenn die Spuren darüber
    voll sind. Zugeklappt zeigt ein Projekt alle Einträge flach auf einer
    einzigen Zeile, halbtransparent und ohne Beschriftungen.

    Im Bearbeiten-Dialog lässt sich pro Person ein **Pensum in %** eintragen
    (ein Termin zählt dabei als eintägiger Balken) — daraus wird automatisch
    die Gesamtstundenzahl errechnet (Anwesenheitstage der Person im Zeitraum
    laut Wochenschema × 8h × Pensum, auf ganze Stunden gerundet) und am
    Balken angezeigt, mit Live-Vorschau schon im Dialog. Die **Projektsumme**
    steht rechtsbündig neben dem Projektnamen und bleibt weg, wo nirgends ein
    Pensum zugewiesen ist.

    Wie stark eine Person an einem Tag verplant ist, zeigt sich direkt in
    ihrer Zeile — siehe "Anwesenheit als Füllstand" oben
    (`bookedPensumPercent()` in `timeline/app.js`).
- **Migration (Dezember 2026)**: Dateien im alten Format
  (`projekte[].aufgaben[].eintraege[]`) werden **beim Laden** nach
  `projekte[].eintraege[]` umgestellt (`migriereZeitplan()`), nicht durch
  einen einmaligen Lauf von aussen: derselbe Code migriert auch den lokalen
  Zwischenspeicher und heilt eine Datei wieder, die ein noch offener alter
  Tab im alten Format zurückgeschrieben hat. Die Migration ist idempotent
  (gleiche `id`, gleicher Titel, gleiches Pensum; bereits migrierte Einträge
  werden nicht nochmals angefasst). Der Name der bisherigen Aufgabe bleibt
  unsichtbar als Feld `gruppe` am Eintrag stehen. Vor dem ersten Speichern im
  neuen Format legt die App einmalig eine unveränderte Sicherungskopie
  `zeitplanung_vor-umbau_<Datum>.json` daneben. Gespeichert wird mit einem
  leeren `aufgaben: []` je Projekt — damit ein noch offener Tab mit der alten
  Fassung nicht an `proj.aufgaben.forEach()` abstürzt; er zeigt dann zwar
  keine Einträge, schreibt `eintraege` beim Speichern aber unverändert mit.
- **Kopfzeile**: Monate, darunter eine feinere Zeile mit der
  **Kalenderwoche als Zahl** (Montag als Wochenbeginn), samt durchgehenden
  vertikalen Trennlinien über alle Zeilen; ab ca. 10 px pro Tag kommt ein
  dezentes **Tagesraster** dazu, ab ca. 20 px eine dritte Zeile mit dem Datum
  jedes Tages. Eine rote **Heute-Linie** läuft durch alle Zeilen, und zwar
  durch die **Mitte** der heutigen Tagesspalte, damit man sie nicht für eine
  Tagesgrenze hält.
- **Namensspalte**: links steht eine feste, deckende Spalte von 200 px, die
  beim seitlichen Scrollen stehen bleibt — samt den Abschnittstiteln
  "Mitarbeitende"/"Projekte". Ein langer Projektname kürzt sich mit "…", die
  Stundenangabe bleibt immer ganz sichtbar, und ▲▼× erscheinen beim
  Überfahren über dem rechten Rand der Spalte. (Die Breite ist mit
  `min-width: 0; max-width: 200px` festgenagelt: als Flex-Element wuchs die
  Spalte vorher auf die Mindestbreite ihres Inhalts — mit Stundenbudget bis
  auf 443 px — und schob die ganze Zeitspur dieser Zeile nach rechts, wodurch
  die Balken schief sassen.) Der Name des links angeschnittenen Monats wandert
  mit und bleibt am Rand der Zeitachse stehen.
- **Werkzeugleiste**: Knopf **"Heute"** (stellt heute wieder an den linken
  Rand, wie beim Laden), daneben feste **Zoomstufen** (6 Wo / 3 Mt / 6 Mt /
  12 Mt / 2 J — so viele Tage passen dann nebeneinander ins Fenster; der
  passende Knopf ist auch nach stufenlosem Zoomen hervorgehoben). Beim
  Umschalten bleibt der Tag am linken Rand stehen, und Neuzeichnen (nach
  Speichern, Abgleich oder Auto-Update) behält die Scrollposition. "Aktualisieren" ist ein kleiner Knopf
  neben der Speicheranzeige rechts.
- **Projektfarben** sind fest und werden **im Projekt gespeichert** (Feld
  `farbe`): jedes neue Projekt bekommt der Reihe nach die nächste noch freie
  Farbe aus der Palette. Vorher kam die Farbe aus einem Namens-Hash — dabei
  sahen zwei Projekte fast gleich aus, und Umbenennen färbte um.
  Aufeinanderfolgende Balken desselben Projekts wechseln leicht in der
  Tönung, damit die Grenze zwischen zwei Phasen sichtbar bleibt.
- **Balkentitel**: passt der Titel nicht in den Balken, steht er rechts
  **neben** dem Balken, sofern dort Platz bis zum nächsten Balken derselben
  Spur ist; sonst wird er an einer **Wortgrenze** gekürzt (nicht mitten im
  Wort), und wenn nicht einmal ein ganzes Wort passt, bleibt der Tooltip.
- **Stundenbudget pro Balken** (optional, Feld `budget`, ganze Stunden;
  Termine haben keines): im Bearbeiten-Dialog unter dem Pensum einzutragen.
  Ist eines gesetzt, steht am Balken "53 / 80 h" statt nur "53 h" und neben
  dem Projektnamen die Summe "geplant / Budget" — rötlich, sobald die
  geplanten Stunden darüber liegen. Das Projektbudget summiert nur Balken,
  bei denen ein Budget gesetzt ist. Ohne Budget bleibt alles wie bisher.

  Budgets, die früher von Hand **in den Titel** geschrieben wurden
  ("Vorprojekt (ca. 80h)", "Baueingabe (25)", "… (offeriert 40h)"), werden
  **einmalig** ins Feld übernommen und aus dem Titel entfernt
  (`uebernimmTitelBudgets()` in `timeline/app.js`). Das Muster ist bewusst
  eng: eine Klammer am Titelende mit einer Zahl und wahlweise "h" — Klammern
  wie "(abzuklären)", "(3-4 Mt.)" oder "(2 Besuche)" bleiben unangetastet,
  ebenso Termine. Danach merkt sich die Datei das in
  `budgetsAusTitelnUebernommen`, womit eine Stundenangabe, die später jemand
  selbst in einen Titel tippt, stehen bleibt.
- **Zoom**: **Strg/Cmd + Scrollrad** (bzw. Zwei-Finger-Pinch am Trackpad) auf
  dem Zeitplan zoomt stufenlos rein/raus, um den Tag unter dem Mauszeiger
  herum — normales Scrollen bzw. Umschalt+Scrollen bleibt dem Browser fürs
  native seitliche Verschieben überlassen. Alle Positionen laufen über eine
  einzige, ganzzahlige Umrechnung (`dayToX()` in `timeline/app.js`): Balken,
  Raster und Kopfzeile liegen damit bei jeder Zoomstufe auf derselben
  Tagesgrenze.
- Beginnt ein Balken vor "heute" (im rollenden Fenster kann das mit der Zeit
  passieren), bleibt sein Titel am linken Rand des sichtbaren Bereichs
  stehen, statt vor dessen Anfang zu verschwinden — die linke Kante wird
  dafür bei der Darstellung auf den Fensteranfang geklemmt, das rechte Ende
  (echtes Enddatum) bleibt unverändert (`visibleBarRect()`).
- **Neue Balken/Termine anlegen**: direkt auf der leeren Fläche einer
  Mitarbeiter-/Projektzeile (ein zugeklapptes Projekt ist nicht
  bearbeitbar) — **ziehen** legt einen neuen Balken an (Start/Ende = Anfang/
  Ende der Ziehbewegung), ein **Klick ohne Ziehen** einen neuen Termin am
  angeklickten Tag. Während des Ziehens zeigt eine Vorschau in der Spur, in
  der man angefangen hat, den Zeitraum an ("3.–14.5. · 12 T") und rastet auf
  ganze Tage ein. Beides
  öffnet danach den Bearbeiten-Dialog zur Titel-Eingabe/Kontrolle, statt
  sofort zu speichern. Kein "+"-Knopf mehr nötig. Der Cursor steht dabei
  direkt im Titelfeld (markiert vorausgewählt), damit man ohne Extra-Klick
  lostippen kann — beim Bearbeiten eines bestehenden Eintrags nicht, um den
  vorhandenen Titel nicht versehentlich zu überschreiben.
- **Bearbeiten**: ein bestehender Balken/Termin lässt sich direkt mit
  der Maus verschieben (ganzen Balken ziehen) bzw. an den Enden ziehen
  (Start/Ende einzeln anpassen) — verschoben wird nach dem **Tag unter dem
  Cursor**, der Balken bewegt sich also genau dann, wenn der Cursor eine
  Tagesgrenze überquert — ein Klick **ohne**
  Ziehen öffnet stattdessen den Bearbeiten-Dialog mit Datumsfeldern (Titel,
  Typ, Start, Ende). Balken lassen sich nicht über das sichtbare
  Jahresfenster hinaus ziehen.
- **Speichern**: bewusst **kein** Feld-/Item-Merge wie bei Offerten/
  Pendenzen — letzter Speicherstand gewinnt (bei zwei Personen, die
  gleichzeitig arbeiten, könnte eine die Änderung der anderen überschreiben,
  siehe "Bekannte Grenzen" unten). Wird erst am Ende einer Aktion
  synchronisiert (z.B. beim Loslassen nach dem Ziehen), nicht bei jeder
  Zwischenposition.
- **Erster Wurf**: die Projektverwaltung ist bewusst einfach gehalten
  (Umbenennen über ein simples `prompt()`-Fenster statt eines eigenen
  Dialogs) — gedacht zum Ausprobieren, danach gezielt verfeinern.

---

## Finanzplanung

Liquiditätsplanung pro Kalenderjahr (fest, nicht rollend wie die Timeline) —
Anfangssaldo, monatlich wiederkehrende und einmalige Ausgaben, Einnahmen,
Auszahlungen (Gewinnausschüttungen an die Gesellschafter), daraus laufend
berechnet der Saldo pro Monat.

- **Speicherort**: ein Jahr = eine eigene JSON-Datei auf Nextcloud
  (`Buero/Admin/App/Finanzplanung/<Jahr>.json`) — ein Jahr ist in sich
  geschlossen, beim Jahreswechsel wird ohnehin komplett neu geladen, keine
  Merge-Logik über Jahre hinweg nötig (anders als bei den Pendenzen).
- **Jahres-Navigation**: `‹ Jahr ›` oben, freie Navigation in beide
  Richtungen ohne Begrenzung.
- **Drei Abschnitte** (von oben nach unten): Ausgaben, Einnahmen,
  Auszahlungen (Gewinnausschüttungen). Beträge werden immer **positiv**
  eingegeben — ob ein Betrag den Saldo erhöht oder verringert, ergibt sich
  allein aus dem Abschnitt, nicht aus einem Vorzeichen (`SECTIONS` in
  `finanzplanung/app.js`).
  - **Ausgaben** und **Auszahlungen** fassen beide Zeilentypen bewusst in
    EINER Liste mit einer einzigen Summe zusammen (übersichtlicher als zwei
    getrennte Abschnitte), unterscheidbar am Icon vor der Bezeichnung:
    - 🔁 **monatlich** ("+ monatlich"): ein Betrag pro Zeile, gilt für alle
      12 Monate gleich — Klick auf eine beliebige Monatszelle öffnet ein
      Eingabefeld, das den Betrag für die ganze Zeile ändert.
    - 📌 **einmalig** ("+ einmalig"): Betrag an einzelnen Monaten. Klick
      auf eine Monatszelle öffnet direkt ein Eingabefeld für genau diesen
      einen Monat (0 oder leer entfernt den Eintrag) — kein Markieren
      mehrerer Zellen nötig.
  - **Einnahmen** sind immer vom Typ "einmalig" (bei einem Architekturbüro
    erfahrungsgemäss nie monatlich wiederkehrend) — eigener "+ Zeile"-Knopf
    statt der beiden Knöpfe bei Ausgaben/Auszahlungen. Zusätzlich lässt sich
    zu jedem Monatsbetrag eine kurze Info hinterlegen (z.B. "Bauprojekt",
    "Vorprojekt", um z.B. mehrere Phasen desselben Projekts auseinanderzuhalten)
    — nach Eingabe des Betrags fragt ein zweites `prompt()`-Fenster danach
    (leer lassen = keine Info). Erscheint als Tooltip beim Überfahren der
    Zahl, zusätzlich per gepunkteter Unterstreichung auch ohne Hover
    erkennbar.
  - Titel UND Summe (Monats-Subtotale sowie "Total"-Spalte mit der
    Jahressumme) stehen gemeinsam in der OBERSTEN Zeile jedes Abschnitts —
    keine separate Summen-Zeile am Ende, man sieht die Zahlen sofort ohne
    an den Zeilen vorbeizuscrollen. Darunter die einzelnen Zeilen, danach
    die "+"-Knöpfe.
  - **Zeilen bearbeiten**: auf die Bezeichnung klicken benennt sie um; ▲▼
    verschieben eine Zeile innerhalb ihres Abschnitts nach oben/unten
    (am Rand deaktiviert); × löscht sie (mit Rückfrage).
- **Saldo-Zeile** ganz unten: wird laufend für jeden Monat berechnet
  (`berechneSalden()`), rötlich eingefärbt bei negativem Saldo.
- **Vergangene Monate abschliessen**: was vorbei ist, ist keine Planung
  mehr — dort zählt der tatsächliche Kontostand. Der Knopf oben rechts
  ("Monate bis und mit \<Monat\> abschliessen") trägt den bis dahin
  berechneten Saldo als **Istwert** im laufenden Monat ein und löscht die
  Beträge aller Monate bis und mit diesem. Danach:
  - stehen diese Monate in der Tabelle leer und abgesetzt da und sind nicht
    mehr anklickbar — es gibt dort nichts mehr zu planen;
  - zeigt die Saldo-Zeile vor dem Abschlussmonat gar nichts (die Beträge
    sind weg, eine gerechnete Zahl wäre dort erfunden), im Abschlussmonat
    den umrandeten Istwert, danach rechnet sie von diesem aus weiter;
  - zählen "Total"-Spalte und Monats-Subtotale nur noch die offenen Monate
    — eine monatliche Zeile mit 12 × 2'000 neben elf leeren Zellen wäre
    schlicht falsch;
  - zählt der **Anfangssaldo** nicht mehr (er steht abgeblendet da).
  Die Zahl ist jederzeit korrigierbar: auf die umrandete Saldo-Zelle
  klicken. Dasselbe geht in jedem anderen Monat — man trägt den
  tatsächlichen Stand ein und schliesst damit alles bis dorthin ab. Eine
  **leere Eingabe hebt den Abschluss auf** (gelöschte Beträge bleiben
  gelöscht). Es gibt **genau einen** solchen Punkt pro Jahr
  (`istSaldo: { monat, betrag }`, bei älteren Dateien schlicht nicht
  vorhanden): zwei Istwerte im selben Jahr würden sich widersprechen,
  sobald dazwischen noch etwas geplant ist. **Monatliche Zeilen** tragen
  nur EINEN Betrag für alle zwölf Monate und lassen sich gar nicht
  teilweise löschen — sie gelten weiter, werden in den abgeschlossenen
  Monaten aber weder gezeigt noch gezählt.
- **Jahres-Übertrag**: öffnet man ein Jahr, für das noch keine Datei
  existiert, wird der Anfangssaldo mit dem berechneten Endsaldo des
  Vorjahres vorbefüllt (nur falls dessen Datei existiert) — bleibt aber ein
  ganz normales editierbares Feld, falls die effektiven Finanzen leicht von
  der Prognose abweichen.
- **Speichern**: wie bei den Offerten (`updateOfferStatus()` in
  `offerten/app.js`) wird jede Änderung als reine Funktion sowohl sofort
  lokal (optimistisch) als auch, seriell in einer Warteschlange, auf einen
  frisch vom Server geholten Stand angewendet — kein Vergleichs-/
  Konflikt-Dialog nötig, da die Teiländerung gezielt nachgetragen wird statt
  den ganzen Stand zu überschreiben. Jahr und Anfangssaldo-Vorschlag werden
  dabei beim Auslösen der Änderung eingefroren (nicht erst beim
  tatsächlichen Schreiben gelesen) — sonst würde ein noch hängender
  Speichervorgang beim schnellen Weiterklicken aufs nächste Jahr versehentlich
  dort landen.

---

## Abschreibungen

Abschreibungstabelle für **Bürogeräte** und **Büromobiliar** — der Ersatz
für die bisherige Excel-Tabelle. Pro Gegenstand: Bezeichnung, Kaufbetrag,
Kaufjahr, Abschreibungsdauer in Jahren und eine Bemerkung (z.B. "Occasion,
darum 3 Jahre"). Daraus rechnet die Tabelle für jedes Kalenderjahr linear
beide Zahlen, die man für die Steuererklärung braucht; oben umschaltbar:

- **Abschreibungswert**: was in diesem Jahr abgeschrieben wird.
- **Restwert**: der Buchwert per **Ende** Jahr, also nach der Abschreibung
  dieses Jahres. (Die Excel-Tabelle zeigte in der Restwert-Sicht den Wert
  zu Jahresbeginn — hier gehören beide Sichten zur selben Spalte.)

Eckpunkte:

- **Nie unter CHF 1.00**: ein praktisch abgeschriebener Gegenstand bleibt
  mit einem Franken in der Tabelle, bis er entsorgt und mit × gelöscht wird
  — so sieht man, was im Büro noch steht. Der Franken ist Absicht, kein
  Rundungsrest. Die Jahre der Dauer sind gleich gross (Kaufbetrag ÷ Jahre,
  auf den Rappen gerundet); nur das **letzte Jahr** nimmt den Rest bis auf
  CHF 1.00, damit kein Rundungsrest als weiteres Jahr übrigbleibt. Ein
  Kaufbetrag von CHF 1.00 (z.B. privat eingebrachtes Gerät zum
  Erinnerungswert) wird gar nicht abgeschrieben. In der Restwert-Ansicht
  steht der Franken nach dem Ende in jeder weiteren Spalte, dezent
  abgesetzt; in der Abschreibungs-Ansicht bleiben diese Zellen leer.
- **Spalten = Jahre**: die erste Spalte ist standardmässig das **Vorjahr**
  (die Steuererklärung wird im Frühling fürs vergangene Jahr gemacht), die
  Spalte des laufenden Jahres ist hinterlegt, die letzte Spalte ist das
  späteste Ende aller Dauern. Mit ‹ › verschiebt sich die erste Spalte in
  beide Richtungen, z.B. um alte Käufe nachzusehen.
- **Zwei getrennte Tabellen**: Bürogeräte und Büromobiliar, jede mit
  Titel darüber und eigener Summenzeile unten (Kaufbeträge und pro Jahr).
  Bewusst **kein Gesamttotal** über beide — für die Steuererklärung zählen
  die Kategorien einzeln. Kein Filter nötig, man sieht beides
  untereinander.
- **Erfassen und bearbeiten**: "+ Gerät" bzw. "+ Möbel" öffnet den
  Dialog (Kaufjahr vorbelegt mit dem laufenden Jahr, Dauer mit **5 Jahren**
  für Geräte und **8 Jahren** für Mobiliar — die linearen Sätze aus dem
  ESTV-Merkblatt A, 20% bzw. 12.5%; nur ein Vorschlag, frei änderbar).
  Klick auf die Bezeichnung bearbeitet einen Eintrag; dort lässt sich auch
  die Kategorie wechseln (der Eintrag wandert dann ans Ende des anderen
  Abschnitts). ▲▼ verschieben eine Zeile innerhalb ihres Abschnitts, ×
  löscht sie (mit Rückfrage — gedacht für entsorgte Gegenstände, der
  Restwert verschwindet damit aus der Tabelle). Die Bemerkung steht als
  eigene Spalte neben "Jahre" und wird bei Platzmangel abgeschnitten
  (vollständig als Tooltip).
- **Drucken** (Symbol oben): gibt **immer zwei Seiten** aus (A4 quer),
  eine mit dem Abschreibungswert und eine mit dem Restwert — unabhängig
  davon, welche Ansicht gerade am Bildschirm steht; jede Seite trägt Titel
  und Ansicht oben. Gedruckt wird ein eigener, am Bildschirm unsichtbarer
  Druckbereich, der bei jeder Änderung mitgebaut wird (`renderDruck()`),
  nicht die Bildschirmansicht. Jede Kategorie ist ein eigener Block mit Linie unter dem Titel und über
  der Summenzeile und wird nicht über den Seitenumbruch gerissen. Die
  **Spalte des laufenden Jahres** steht als ganze Spalte (Kopf, Zeilen,
  Summe) in dunkel-türkiser Schrift — Hintergründe druckt kaum ein Browser,
  darum Farbe statt Hinterlegung.
- **Speicherort**: eine Datei `Buero/Admin/App/Abschreibungen/
  abschreibungen.json` (`{ geraete: [...], mobiliar: [...] }`, pro Eintrag
  `id, bezeichnung, kaufbetrag, kaufjahr, jahre, bemerkung`). Speichern
  wie bei der Finanzplanung: jede Änderung wird als reine Funktion sofort
  lokal und danach, seriell, auf den frisch vom Server geholten Stand
  angewendet — zwei Geräte überschreiben sich so nicht gegenseitig.
- **Demomodus**: neun Beispiel-Gegenstände, darunter ein Occasionskauf mit
  verkürzter Dauer, ein längst abgeschriebener Plotter (nur noch der
  Franken) und ein zum Erinnerungswert eingebrachtes Tablet.

---

## Baukosten

Kostenschätzung nach **BKP** (Baukostenplan, Ausgabe 2017) — der Ersatz für
die bisherige Excel-Vorlage des Büros. Die Gliederung ist vierstufig:
1-stellig Hauptgruppe ("2 Gebäude"), 2-stellig Elementgruppe ("22 Rohbau 2"),
3-stellig Position ("224 Bedachungsarbeiten"), 4-stellig Gattung
("211.5 Beton- und Stahlbetonarbeiten"). Darunter gliedert man **frei
weiter**, ohne Nummern — siehe "Eigene Unterkapitel".

- **Speicherort**: eine Kostenschätzung = eine JSON-Datei auf Nextcloud
  (`Buero/Admin/App/Baukosten/<Projekt> <Titel>.json`), Liste + Editor wie
  bei den Offerten/Protokollen.
- **Aufbau: "Detailliert" oder "Grob"** (Feld `aufbau`, beim Anlegen zu
  wählen und in den Kopfdaten zu wechseln) — worauf die Schätzung beruht:
  - **Detailliert** ("BKP-Katalog mit Preisliste (Benchmarks)") ist das
    Übliche: der volle BKP-Katalog bis zur Gattung, darunter die Gliederung
    der Preisliste mit ihren Einheitspreisen. Die Preisliste wird beim
    Öffnen der Schätzung nachgeladen (rund 6 MB, siehe "Vorlagen aus der
    Preisliste") -- bis sie da ist, zeigt der Baum nur den Katalog.
    Schätzungen ohne das Feld (alle bestehenden) gelten als detailliert und
    verhalten sich unverändert.
  - **Grob** ("Hauptgruppen 0–9 mit Kennwerten") sind nur die einstelligen
    **Hauptgruppen 0–9**. Darunter werden
    einzelne Zeilen frei erfasst, typischerweise über Kennwerte
    ("Gebäudevolumen nach SIA 416 · 4'500 m³ × 850.–") — der übliche
    Detailgrad in einer **Vorstudie**. "+ Zeile" gibt es dort direkt auf der
    Hauptgruppe; eigene Unterkapitel entfallen, und statt der Vorlagen aus
    der Preisliste (deren 6 MB gar nicht erst geladen werden) fragt
    "+ Zeile" nach einem **Kennwert** — siehe unten. Der
    Ebenen-Umschalter ist ausgeblendet — der Baum ist eine Ebene tief; die
    **Kapitelansicht** bleibt und zeigt die zehn Hauptgruppen zum
    Hineingehen. Häkchen, Fragen, Fortschritt, Module, MwSt und Rundung
    funktionieren unverändert, nur eben auf den Hauptgruppen. Im Ausdruck
    ist die Gliederungstiefe fest 1 (der Umschalter fällt weg);
    "Unterpositionen einzeln" zeigt die erfassten Zeilen.
  - **Prozent-Zeilen** (Honorar) rechnen auch im groben Aufbau auf "BKP 1–9
    ohne Honorargruppen x9x". Weil dort alles direkt auf der Hauptgruppe
    liegt, heisst das in der Praxis: **jede Zeile ausser Prozent-Zeilen und
    Hauptgruppe 0** zählt in die Grundlage — die Regel ist dieselbe, nur
    greift der x9x-Teil nicht mehr.
  - **Kennwerte** (`_vorlage_kennwerte_grob.json`, neben den Schätzungen auf
    Nextcloud, beginnt wie die übrigen Stammdaten mit `_`): eine kleine
    Liste von Richtwerten je Hauptgruppe. "+ Zeile" zeigt die Einträge
    dieser Hauptgruppe samt Richtwert und Bandbreite ("850 (750–950) / m³")
    zur Auswahl, darüber "Leere Zeile". Übernommen werden Beschrieb,
    Einheit und Richtwert; das **Ausmass bleibt leer** und bekommt den
    Fokus — wie viel gebaut wird, weiss nur der Mensch. Ein Eintrag mit
    `"prozent": true` wird eine Prozent-Zeile (Honorar). Format je Eintrag:
    `{ gruppe, bezeichnung, einheit, kennwert, von, bis, gebaeudetyp,
    bemerkung, prozent? }`, wobei `kennwert`/`von`/`bis` leer bleiben
    dürfen — dann steht "ohne Richtwert" und man tippt ihn selbst. Die
    Datei ist **freiwillig**: fehlt sie, legt "+ Zeile" wie bisher direkt
    eine leere Zeile an. Sie gehört so wenig ins Repo wie die Preisliste —
    es sind die Kalkulationsgrundlagen des Büros.
  - **Wechseln**: Grob → Detailliert geht immer; die Zeilen bleiben auf
    ihrer Hauptgruppe stehen, sind im vollen Baum weiterhin sichtbar und
    zählen unverändert. Detailliert → Grob nur, solange unterhalb der
    Hauptgruppen **nichts** erfasst ist (keine Zeilen, keine eigenen
    Unterkapitel) — sonst lehnt die App mit einer Meldung ab und hängt
    nichts automatisch um. In der Liste trägt eine grobe Schätzung die Marke
    "Grober Aufbau".
- **Der BKP-Katalog ist für alle Schätzungen derselbe**, die Datei einer
  Schätzung enthält nur, was tatsächlich erfasst wurde. Dadurch bleiben die
  Dateien klein, und eine Korrektur am Katalog gilt sofort für alle
  bestehenden Schätzungen. Wo der Katalog liegt, steht gleich unten — kurz:
  die **vollständige Norm auf Nextcloud**, ein gröberer **Grundkatalog im
  Repo** als Rückfall.
- **Eigenes Layout**: Dieses Modul weicht bewusst vom Karten-Layout der
  übrigen Apps ab — Kennzahlen oben, darunter eine dichte Tabelle mit nur
  feinen horizontalen Trennlinien; eine Zeile lässt sich in einem
  Bearbeitungsfenster gross öffnen.
  Eine Kostenschätzung ist eine sehr lange, sehr zahlenlastige Liste, bei
  der die sonst verwendeten abgerundeten Karten die Lesbarkeit eher stören.
  Farbpalette und Schriften bleiben dieselben wie überall
  (`css/style.css`).

#### Woher der Katalog stammt

Es gibt **zwei** Kataloge, und die App nimmt immer den besseren, den sie
kriegen kann:

1. **Die Norm selbst** (SN 506 500:2017, 920 Nummern) liegt als
   `_vorlage_bkp_katalog.json` auf Nextcloud **neben** den Kostenschätzungen, in
   `Buero/Admin/App/Baukosten`. Sie ist urheberrechtlich geschützt (CRB) und
   gehört deshalb **nicht ins Repo** — `.gitignore` fängt eine versehentlich
   hereinkopierte Arbeitskopie ab. `ladeKatalog()` holt sie nach dem
   Anmelden und legt sie zusätzlich im `localStorage` ab, damit sie auch
   offline steht. Dateien mit `_` am Anfang gelten in diesem Ordner nicht als
   Kostenschätzung (gleiche Konvention wie `_optionen.json` in der
   Adressliste).
2. **Der Grundkatalog** `baukosten/bkp.js` im Repo (876 Nummern) springt
   ein, wenn die Norm fehlt: im **Demomodus** immer (dort soll bewusst der
   öffentliche Katalog gelten), sonst beim allerersten Start ohne Netz. Er
   ist gröber und weicht an ein paar Stellen ab; läuft die App auf ihm,
   **sagt das die Sync-Zeile**.

**Solange nur der Grundkatalog da ist, schreibt die App eine Schätzung nicht
um** (`migriereAuf2017()` tut dann nichts) — sonst landeten Zeilen in eigenen
Unterkapiteln, bloss weil die Norm gerade fehlt. Sichtbar bleiben sie
trotzdem: jede Nummer, unter der Zeilen hängen, bekommt einen Knoten im Baum,
notfalls mit Ersatztitel "BKP 354.2" (`unbekannteKnoten()`).

Format der Nextcloud-Datei: `{ norm, titel, herausgeber, quelle, hinweis,
ebenen, katalog }`, wobei `katalog` dieselbe flache Liste von
`[Nummer, Bezeichnung]` ist wie `BKP_KATALOG` in `bkp.js` — von Hand
ergänzbar, Reihenfolge beibehalten.

##### Woher der Grundkatalog im Repo stammt

Die Norm ist kostenpflichtig, deshalb ist `bkp.js` aus zwei öffentlichen
Quellen zusammengesetzt (der Dateikopf von `bkp.js` sagt im Detail, was
bereinigt wurde):

- **Hauptgruppe 1 und 2** aus der Ausgabe 2017, abgeglichen gegen einen
  Scan des Verzeichnisses (Kap. 5.1) — die verlässlichste Quelle.
- **Hauptgruppe 0, 3, 4, 5 und 9** aus dem Gesamtkatalog "BKP cbr 2017"
  der Dienststelle Immobilien Luzern. Das ist ein Hauskatalog, kein
  Normabdruck: seine Spital-Belegung von Hauptgruppe 7 und 8 ist nicht
  übernommen (die bleiben wie 6 "Reserve"), seine leeren
  Platzhalter-Gattungen und seine eigene Gliederung unter Hauptgruppe 9
  ebenfalls nicht.
- **Aus der Ausgabe 1991 behalten**: die Übergangspositionen (`x_0`) ab
  Hauptgruppe 3 und die Elementgruppe **58** (Rückstellungen, Reserven für
  Teuerung und Unvorhergesehenes) — der Luzerner Katalog führt sie nicht,
  ohne sie liesse sich keine Kostenschätzung abschliessen. **Nicht**
  übernommen sind dagegen 57 (MWSt — die rechnet die App selber, siehe
  unten) und 59 (Übergangskonten für Honorare, reine Buchhaltung).

Der Grundkatalog ist also an mehreren Stellen nachweislich ungenau: die
Norm **hat** 57, 58 und 59, sie kennt die Luzerner Unterteilungen 415.1
bis 416.7 **nicht**, und sie führt rund 60 Gattungen mehr (354.1
Kaltwasserleitungen, 003.1 Baugrund, 397.x Honorar-Spezialisten …). Genau
deshalb ist er nur der Rückfall und nicht die Grundlage.

**Bestehende Schätzungen** werden beim Öffnen automatisch nachgeführt
(`migriereAuf2017()`): Zeilen unter Nummern, die es 2017 nicht mehr gibt
(18, 241, 243, 267, 57x, 59x …), bleiben als eigenes Unterkapitel mit ihrem
alten Titel und der alten Nummer im Namen stehen statt zu verschwinden.
Eigene Unterteilungen, deren Nummer der Katalog heute selbst führt
("211.1" war von Hand gemacht, heute ist es die Gattung "Gerüste"), rücken
mit Titel und Zeilen daneben — ob dasselbe gemeint war, entscheidet man von
Hand. Achtung bei **sechs Nummern, die 2017 anders belegt sind**: 113
(Demontagen → Sanierung Altlasten), 245 (Klimaanlagen → Rauch- und
Wärmeabzugsanlagen), 248 (Dämmungen HLK → Gebäudeautomation), 257
(Elektro-/Pneumatiktafeln → Löschanlagen), 196/296 (Spezialisten →
Landschaftsarchitekt) und 298 (Gebäudeautomationsingenieur →
Spezialisten 2). Dort stehen alte Zeilen plötzlich unter einem neuen Titel;
das merkt die App nicht.

### Startsicht und Ansicht

- **Beim Öffnen landet man wieder dort, wo man war**: gleiche Ansicht
  (Tabelle oder Kapitel), gleiches Kapitel, gleiche Ebene und dieselbe
  Stelle in der Tabelle. Eine Kostenschätzung ist gross, und man arbeitet
  tagelang an derselben Stelle — der Weg zurück dorthin war über die
  Gliederung der Preisliste zu weit. Gemerkt wird **je Schätzung** und nur
  auf diesem Gerät (`localStorage`, nicht in der Datei: zwei Leute sind an
  derselben Schätzung an verschiedenen Stellen). Beim **ersten** Öffnen
  einer Schätzung gilt weiterhin der Überblick: Tabelle, Ebene 1, nur die
  zehn Hauptgruppen.
  Wurde das gemerkte Kapitel inzwischen gelöscht, öffnet die Schätzung im
  Überblick statt auf einer leeren Seite. Die Stelle in der Tabelle wird
  erst gesetzt, wenn die Gliederung der Preisliste geladen ist — sie kommt
  nachträglich und würde alles verschieben.
  Die Einstellungen "Nur verwendete", Bemerkungsspalten und Dichte gelten
  weiterhin für **alle** Schätzungen gleich. Leere Gruppen sind grau
  abgesetzt.
- **Ebene 1 / 2 / 3 / 4 / Alles** klappt den ganzen Baum auf diese Tiefe
  auf. "3" zeigt die Positionen, "4" zusätzlich die Gattungen (die tiefste
  Ebene, die der Katalog führt); "Alles" auch die eigenen Unterkapitel und
  die Unterpositionen. Zusätzlich klappt ein **Klick irgendwo auf eine Gruppen- oder
  Positionszeile** genau diese auf und zu — in der Zeile selbst gibt es
  sonst nichts anzuklicken, deshalb braucht es keine eigenen
  Klapp-Dreiecke. Die Ebenen-Knöpfe sind nur eine Ausgangslage, die ein
  einzelner Klick für diese eine Zeile wieder aufhebt.
- **"Nur verwendete"** blendet alles aus, worin noch nichts erfasst ist.
- **Keine Spaltentitel**: die Tabelle hat am Bildschirm bewusst keine
  Kopfzeile. Bei einer Liste, die man den ganzen Tag vor sich hat, sind
  Titel nach dem zweiten Blick Dekoration — was in ein Feld gehört, steht
  stattdessen als **Platzhalter darin** ("Beschrieb der Arbeiten",
  "Ausmass", "Einheit", "Kennwert exkl.", "Notizen", "Bemerkungen"), also
  genau dort, wo man hinschaut, und nur solange das Feld leer ist. Die
  Spaltenbreiten tragen seither `<col>`-Elemente, und die Tabelle läuft auf
  `table-layout: fixed` — ohne Kopfzeile wären die `<col>`-Breiten nur
  Vorschläge, und die Gruppenzeilen (mit ihrem `colspan` über den
  Beschrieb) zögen die Spalten krumm. Im **Ausdruck** gibt es weiterhin
  Spaltentitel: dort liest jemand die Tabelle zum ersten Mal.
- Die **Suche** (<kbd>⌘K</kbd> bzw. <kbd>Ctrl K</kbd>; BKP-Nummer oder
  Stichwort, auch im Beschrieb und in den Bemerkungen) setzt Filter und
  Ein-/Ausklappen bewusst aus und zeigt auch noch leere Positionen — genau
  so wird eine Position gefunden und in Gebrauch genommen.
  Gesucht wird **während des Tippens**, aber erst nach einer kurzen Pause
  (gut einer Zehntelsekunde): sonst rechnete jeder einzelne Tastendruck
  eine eigene Trefferliste, und die ersten ein, zwei Buchstaben eines
  Wortes sind genau die teuersten. <kbd>Enter</kbd> wartet diese Pause
  nicht ab, <kbd>Esc</kbd> leert das Feld.
  Gezeichnet werden höchstens **200 Treffer** (ihre Überkapitel kommen
  dazu, damit kein Treffer in der Luft hängt); neben dem Feld steht, wie
  viele es insgesamt sind — "5400 Treffer – die ersten 200 sind zu sehen,
  bitte genauer suchen". Seit die Gliederung der Preisliste im Baum hängt,
  trifft ein einzelner Buchstabe fast jeden der rund 6000 Knoten, und eine
  Liste mit 5400 Treffern beantwortet ohnehin keine Frage. Gemessen: ohne
  Deckel rund 600 ms je Tastendruck und 3 Sekunden für ein getipptes Wort,
  mit Deckel und Pause 24 ms bzw. 56 ms.
- **Kennzahlen oben**: Total, Bandbreite (aus der Prozentangabe im Feld
  "Genauigkeit" gerechnet, z.B. ±25% → "217'623 – 362'705"; beide Grenzen
  gleich gross, es ist eine Spanne und keine Zahl mit Zusatz), danach
  "Baukosten ohne Module" und je Modul eine Kachel. Die Modul-Kacheln sind
  **anklickbar** und schalten die Modulsicht ein (siehe "Module:
  Teilbereiche"). Bewusst **keine**
  Zählkacheln ("erfasste Positionen", "durchgegangen"): sie sagen über eine
  Kostenschätzung nichts, was man nicht ohnehin an den Beträgen und den
  Statuskästchen sieht, und nahmen den Beträgen den Platz.
- **Beim Scrollen bleiben stehen**: der Block aus Titelzeile, Kennzahlen
  und Werkzeugleiste, direkt darunter die Spaltentitel, und unten das
  Gesamttotal. Der Seitenkopf (App-Titel, Icons, Sync-Zeile) scrollt
  dagegen bewusst weg — er wird beim Arbeiten nicht gebraucht und kostet
  sonst dauerhaft Höhe. Die Höhe des klebenden Blocks ändert sich mit der
  Fensterbreite und der Zahl der Modul-Kacheln; sie wird deshalb gemessen
  und als CSS-Variable `--bk-sticky-h` gesetzt (`messeSticky()`), damit die
  Spaltentitel exakt darunter einrasten.
- **Farbgebung**: Hauptgruppen stehen auf dem Akzentblau der Palette (weisse
  Schrift), Elementgruppen auf einer stark aufgehellten Variante davon,
  Positionen auf dem normalen Hintergrund. Bei 500+ Zeilen gibt das
  durchgehende Beige der übrigen Apps zu wenig Struktur. Eingabefelder sind
  weiss mit feinem Rand — man sieht also, was sich bearbeiten lässt.
- **"+ Position"** (bzw. "+ Zeile" in einer Position) erscheint erst, wenn die Maus auf einer Positionszeile
  steht — bei über 400 sichtbaren Positionen wäre ein dauerhafter Knopf auf
  jeder davon das Auffälligste auf dem Bildschirm. Solange noch nichts
  erfasst ist, erklärt stattdessen ein Hinweis unter der Werkzeugleiste den
  Einstieg.

### Ansicht "Kapitel"

Oben rechts schaltet **[Tabelle] [Kapitel]** zwischen zwei Ansichten
derselben Schätzung um. Die **Kapitelansicht** geht sie durch wie ein
Steuerformular: man sieht immer nur **eine Ebene** und klickt sich hinein.

- **Links der Pfad als Knöpfe** untereinander, alle gleich breit und ohne
  Einrückung: "Übersicht", "2 Gebäude", "21 Rohbau 1", … Jeder zeigt links
  Nummer und Bezeichnung, rechts die Summe dieser Stufe; der aktuelle
  Knoten ist der letzte und blau gefüllt. Es erscheinen **nur die Stufen
  des Pfads** — keine Nachbarn, keine Unterkapitel (die stehen in der
  Mitte).
- **Rechts** Titel und Summe des aktuellen Knotens, darüber eine Zeile wie
  "Kapitel 22 · 10 Unterkapitel · 3 verwendet".
- **Darunter die direkten Kinder**, eine Zeile pro Kind: Statuskästchen
  (dieselbe Logik wie in der Tabelle, anklickbar), Nummer und Bezeichnung,
  ein Fortschrittsbalken, die Summe und ein "›". Ein Klick auf die Zeile
  zoomt hinein, ein Klick aufs Kästchen schaltet nur den Stand. Die Zeile
  ist **einzeilig und schlank**: früher stand darunter klein noch ein
  Anriss der nächsten Ebene ("Vorstudien · Grundstückserwerb · …") bzw. die
  Zahl der Positionen — das machte die Liste doppelt so hoch, ohne eine
  Frage zu beantworten. Wer wissen will, was drinsteckt, geht hinein.
- Der **Fortschrittsbalken** zeigt alle Stände der Positionen darunter in
  drei Abschnitten, in den Farben der Statuskästchen: dunkelgrün (beide
  Häkchen), hellgrün (ein Häkchen), gelb (erfasst, aber noch keines). Was
  frei bleibt, ist noch gar nicht erfasst — vorher füllte ein einziger
  grüner Balken alles ab "erledigt", und ob der Rest angefangen oder
  unberührt war, sah man nicht. Der Tooltip zählt die vier Stände aus. Die
  **Fragen stehen nicht im Balken** (eine Position kann durchgegangen sein
  *und* eine Frage tragen); dafür steht das Fragezeichen neben der Zeile.
- Auf einem **Blatt** (Position oder Gattung ohne eigenes Unterkapitel,
  oder ein eigenes Unterkapitel wie "Wände") stehen dort die
  **Unterpositionen** — Beschrieb, Bemerkung, Ausmass, Summe. Ein Klick
  öffnet das Bearbeitungsfenster.
- Unter der Liste stehen **"+ Position"** und **"+ Unterkapitel"** (siehe
  unten) — auch auf einem Knoten, der schon Unterkapitel hat. In einer
  Position selbst (Preislisten-Position oder eigene Position mit mehreren
  Zeilen) steht stattdessen **"+ Zeile"**. Ein eigenes Unterkapitel lässt
  sich hier mit **"Unterkapitel löschen"** auch wieder entfernen.
- Hat ein Knoten **beides** (Unterkapitel *und* eigene Positionen, z.B.
  "211.5" mit einer eigenen Zeile und dem Unterkapitel "Wände"), stehen
  beide Listen untereinander — sonst wären die eigenen Zeilen hier
  unsichtbar.
- **Unten** "‹ Zurück" und "Weiter ›" mit dem Namen des vorherigen bzw.
  nächsten Kapitels und "Schritt x von y". Beide laufen der Reihe nach
  durch die **Blätter** des Baums (Tiefensuche — die Nummern sind
  lexikografisch sortiert, das ist genau diese Reihenfolge). Ist "Nur
  verwendete" an, überspringen sie die leeren Blätter; sonst klickt man
  sich durch 450 leere Positionen.
- Leere Knoten sind grau wie in der Tabelle, "Nur verwendete" wirkt auch
  hier. Unter etwa 900 px Breite rücken die Pfadknöpfe als Zeile über die
  Liste.
- Eine **Suche** schaltet zurück in die Tabelle — dort steht die
  Trefferliste.
- Ansichtsmodus und offener Knoten werden wie die Ebene **je Schätzung
  gemerkt** (siehe "Startsicht und Ansicht") — wer in der Kapitelansicht
  aufhört, steigt dort wieder ein.

Die Navigation rechnet durchgehend über den Baum (`alleKnoten()`,
`kinderMap()`), nicht über feste Ebenen 1–4 — eigene Unterkapitel dürfen
beliebig tief werden (siehe unten). Diese Ansicht hat den früheren Modus
"Schritt für Schritt" abgelöst, der immer eine ganze zweistellige Gruppe
zeigte.

### Durchgehen zu zweit (Status)

Damit beim gemeinsamen Durchgehen nichts vergessen geht, trägt jede
BKP-Nummer links ein Kästchen — und daneben ein rundes Feld für Fragen.

**Jede Person setzt ihr eigenes Häkchen.** Ein Klick setzt es, der nächste
nimmt es wieder weg; das Häkchen der anderen Person kann niemand entfernen.
Damit ist das Vieraugenprinzip keine Regel mehr, die geprüft werden muss,
sondern folgt aus den Daten: zwei Häkchen sind immer zwei Leute.

| Kästchen | heisst |
|---|---|
| weiss | noch nichts erfasst |
| **gelb** | erfasst, aber noch niemand durchgegangen |
| **hellgrün** mit einem Kürzel ("JH") | einmal durchgegangen, die zweite Person fehlt |
| **dunkelgrün** mit beiden ("JH/MV") | Vieraugenprinzip |

**Gelb wird gerechnet, nicht geklickt**: es heisst schlicht "hier steht ein
Betrag, aber noch kein Häkchen". Dadurch sieht man auf einen Blick, was neu
dazugekommen und noch von niemandem angeschaut ist. Einen gespeicherten
Zwischenstand "pendent" gibt es nicht mehr.

**Mehr als zwei Häkchen gibt es nicht.** Hat eine Position schon zwei, kann
eine dritte Person nichts mehr setzen und nichts mehr wegnehmen. Welche zwei
es sind, entscheidet sich an der Position selbst — die ersten zwei, die dort
klicken. Bewusst ohne Einstellung: tritt der Fall je ein, redet man
miteinander (besprochen im November 2026).

Das Kürzel sind die **Initialen des Namens** — erster Buchstabe des ersten
und des letzten Wortes ("Jonas Haldemann" → JH, "Anna von Gunten" → AG); ein
einzelnes Wort gibt seine ersten zwei Buchstaben her. Bewusst **nicht** der
Schlüssel aus `config.json`: der ist eine interne Kennung und darf beliebig
lang sein ("jonas" → stünde als "JONAS" im Kästchen). `config.json` wird nur
gebraucht, um die volle Schreibweise des Namens zu finden, wenn man mit einem
Benutzernamen angemeldet ist.

Der Stand färbt **nur das Kästchen, nie die ganze Zeile**. Ganze Zeilen in
Gelb/Grün haben die Tabelle bei 500 Zeilen unruhig gemacht und die
Ebenenfarben (Haupt-/Elementgruppe) überdeckt — die Struktur ging verloren,
und das ist beim Durchgehen das Wichtigere. Dass im Kästchen zusätzlich die
Kürzel stehen, hat denselben Grund: hell- gegen dunkelgrün allein wäre ein zu
feiner Unterschied, wenn nur ein 34 × 15 Pixel grosses Kästchen den Stand
zeigt. Die Breite ist fest — mitwachsend stünden die BKP-Nummern von Zeile zu
Zeile woanders.

Gespeichert wird an den **Blättern** (dreistellige Positionen, Gattungen,
eigene Unterkapitel) in `haken: { "<BKP-Nr>": ["JH", "MV"] }` — und
zusätzlich an jedem Knoten, der **eigene Zeilen** trägt: ein Kapitel darf
Zeilen und Unterkapitel gleichzeitig haben, und seine eigenen Zeilen hängen
an seiner Nummer.

Eine **Gruppe rechnet ihren Stand aus den Kindern**, und zwar nach der
Frage: **wer ist durch alles darunter durch?** (`statusBerechnen()`). Im
Kästchen stehen genau die Kürzel der Personen, die unter dieser Gruppe
*jede* Position abgehakt haben — und die Farbe folgt daraus: ein Kürzel
hellgrün, zwei dunkelgrün, keines weiss bzw. gelb. Das Kästchen einer
Elementgruppe wird also grün, sobald jemand jede Position darunter
abgehakt hat, und das einer Hauptgruppe, sobald das für all ihre
Elementgruppen gilt — genau das macht sichtbar, wo noch niemand war.

Daraus folgt: **ein grünes Kästchen trägt immer ein Kürzel.** Haben zwei
Personen verschiedene Äste abgehakt — JH den einen, MV den anderen —, ist
*niemand* überall durch, und die Gruppe bleibt entsprechend ungrün. Früher
stand dort ein grünes Kästchen ohne Beschriftung, was beides verwischte.

Gezählt werden dabei **nur die Nummern, unter denen etwas steht** (eine
Zeile oder ein Häkchen). Das ist entscheidend: unter einer Position hängen
acht Gattungen des Katalogs, unter einer Gattung hunderte Knoten der
Preisliste — erfasst ist davon immer nur ein Bruchteil. Zählte der leere
Rest mit, stünde das Minimum jeder Gruppe auf ewig bei null und eine
Position würde nie grün, obwohl alles Erfasste darunter abgehakt ist.
"Noch nicht angeschaut" heisst hier also: *es ist etwas erfasst, aber
niemand war dran* — nicht: *diese Katalognummer existiert und ist leer*.

**Ein Kapitel, unter dem noch gar nichts steht, lässt sich trotzdem
abhaken** — und zwar für sich selbst, als "durchgegangen, hier kommt
nichts". Beim systematischen Durchgehen des Katalogs ist das der häufigste
Fall: die allermeisten Nummern bleiben leer, und genau das will man
festhalten. Gespeichert wird dabei ein einziger Eintrag, nicht einer je
leerer Nummer darunter. Sobald später doch etwas erfasst wird, zählt wieder
der Stand des Inhalts — das Kapitel ist dann nicht mehr leer und gehört neu
angeschaut.

In der **Kapitelansicht** steht das Kästchen des gerade offenen Kapitels
**links neben dem Titel** — dort hakt man ab, während man das Kapitel
anschaut. Die Positionszeilen darunter haben bewusst keines: das Häkchen
hängt an der BKP-Nummer, nicht an der einzelnen Zeile.

**Abgehakt wird auf jeder Ebene**, und ein Klick nimmt immer **alles
darunter** mit: das Kästchen einer Gruppe setzt mein Häkchen auf sie selbst
und auf jedes Unterkapitel und jede Position darunter, leer oder nicht. Ein
weiterer Klick nimmt es überall wieder weg. Eine fertig besprochene
Elementgruppe ist so mit einem Klick erledigt statt Zeile für Zeile, und die
Unterkapitel zeigen danach denselben Stand. Die Häkchen der anderen Person
bleiben dabei unberührt — hat sie ihren Ast schon abgehakt, steht danach
überall *beides*. Der **restliche Teil der Zeile klappt weiterhin auf und
zu** — nur das Kästchen selbst setzt das Häkchen.

Ein Klick weit oben schreibt damit für jede Nummer darunter einen Eintrag
in die Datei; mit der Gliederung der Preisliste können das einige tausend
sein. Das ist bewusst in Kauf genommen — die Alternative wäre, dass die
Unterkapitel beim Klick aufs Überkapitel weiss bleiben.

#### Fragen und Notizen

Neben dem Kästchen stehen zwei runde Felder: **?** stellt der anderen Person
eine Frage ("schau dir das bitte genauer an") und wird **rot**; **!** ist
eine Notiz zur Position, ein Hinweis für beide ("Richtofferte liegt im
Projektordner"), und wird **blau**. Beide funktionieren gleich.

**Ein Klick öffnet den Text in einem Dialog** (seit Dezember 2026): bei
einem bestehenden Eintrag steht der Wortlaut drin und der Titel nennt, von
wem er stammt; sonst ist das Feld leer. Speichern mit dem Knopf oder
⌘/Ctrl+Enter, Esc schliesst ohne zu speichern. **Solange Text drinsteht,
leuchtet das Zeichen; leer gespeichert (oder "Entfernen") ist der Eintrag
weg.** Ändern darf jede und jeder, auch wer den Eintrag nicht geschrieben
hat — wer eine Frage beantwortet hat, soll sie schliessen können. Der
**Urheber bleibt** dabei stehen, auch wenn die andere Person nur einen
Tippfehler korrigiert. Vorher nahm ein Klick eine bestehende Frage samt Text
weg — wer nur nachlesen oder ergänzen wollte, hatte sie damit gelöscht.

**Was drinsteht, steht auch beim Überfahren mit der Maus** — Kürzel und
Wortlaut in einem kleinen Kasten unter dem Zeichen (rot beschriftet bei
Fragen, blau bei Notizen). Am Zeichen einer **Gruppe** stehen alle Einträge
ihres Astes untereinander, jeder mit dem Kapitel, zu dem er gehört: von oben
sieht man, was weiter unten offen ist, ohne aufzuklappen. Im
Bearbeitungsfenster stehen Frage und Notiz zusätzlich als Klartext neben dem
Statuskästchen ("Frage von MV: Kennwert wirkt hoch · Notiz von AN: …").

Fragen und Notizen hängen wie die Häkchen an der **BKP-Nummer**, nicht an
der einzelnen Zeile (`fragen: { "<BKP-Nr>": { "von": "MV", "text": "…" } }`,
`notizen` genauso): gefragt wird
zu einer Position ("Spenglerarbeiten"), nicht zu jeder Zeile im
Bearbeitungsfenster. Sie lassen sich auf **jeder Ebene** stellen — auch auf
einer Gruppe, ohne dass die Positionen darunter etwas davon abbekommen.
Umgekehrt färbt sich das Fragezeichen einer Gruppe nach dem, was in ihrem Ast
offen ist: je mehr Fragen, desto kräftiger das Rot (ab fünf ist es voll
ausgefärbt). Ältere Schätzungen, in denen dort nur das Kürzel stand
(`"232.0": "TB"`), werden beim Öffnen umgeschrieben; ihre Fragen stehen dann
eben "ohne Text" da.

Eine Frage ist **unabhängig vom Häkchen**: eine Position kann durchgegangen
sein und trotzdem eine Frage tragen. Deshalb gibt es im Fortschrittsbalken
auch **kein rotes Segment** — es würde dieselbe Position zweimal zählen.

### Unterpositionen, Ausmass, Kennwert

- Eine Position kann **beliebig viele Unterpositionen** haben, die
  automatisch zur Positionssumme zusammengezählt werden; die Summen laufen
  weiter auf Element-, Hauptgruppe und Gesamttotal hoch.
- **Ausmass und Kennwert dürfen gerechnet werden**: "2x4x2" ergibt 16,
  "105*1.15+30*0.8" ergibt 144.75. Angezeigt wird das Resultat; die eingetippte Rechnung erscheint wieder
  im Feld, sobald man hineinklickt, und hängt zusätzlich als Tooltip daran —
  so bleibt nachvollziehbar, woher eine Zahl kommt. Gespeichert wird deshalb
  der eingetippte Text, nicht das Resultat. (Eine Zeit lang stand die Rechnung
  zusätzlich klein unter dem Feld; bei hunderten Zeilen war das zu unruhig.)
  Erlaubt sind die vier Grundrechenarten mit Klammern; "x"/"×" gelten als Mal,
  Komma als Dezimaltrennzeichen, Apostrophe (Tausender) werden ignoriert.
  Lässt sich eine Eingabe nicht rechnen, bleibt sie stehen und wird rot
  markiert statt kommentarlos verworfen.
- **Kosten = Ausmass × Kennwert.** Bei einer von Hand erfassten Zeile zählt
  ein leeres Ausmass als 1 — eine Pauschale/Budgetposition braucht also nur
  den Kennwert und z.B. die Einheit "Pausch." (in der Excel stand dafür
  immer ein Pseudo-Ausmass "1 Pl").
- **Eine Zeile mit Bestandteilen braucht dagegen ein Ausmass.** Deren
  Kennwert ist ein Einheitspreis (CHF pro m², m³, Stk): ohne Ausmass ist
  noch gar nicht gesagt, wie viel davon gebaut wird. Solange das Feld leer
  ist, steht in der Kostenspalte **"–"**, die Zeile ist **ausgegraut** und
  zählt nirgends mit — in der Kapitelansicht bleibt die Position ebenfalls
  grau. Ohne diese Regel legte schon das Anklicken einer Position in der
  Preisliste Geld in die Schätzung, bloss weil dort Häkchen gesetzt sind.
  Sobald eine Zahl im Ausmass steht, zählt die Zeile normal; löscht man sie
  wieder, geht es zurück auf "–".
- **Einheit** ist ein freies Feld mit Vorschlagsliste (Stk, m², m³, m, lfm,
  kg, t, h, Tag, Pausch., %).

#### MwSt: Kennwerte exklusive, Kosten inklusive

Kennwerte kommen aus Richtofferten und Kennwert-Sammlungen und werden
deshalb **exklusive MwSt** erfasst. Die Spalte **"Kosten inkl."** und alle
Summen darüber (Positions-, Gruppen- und Gesamttotal, Kennzahl-Kacheln,
Modulsummen, Ausdruck) zeigen dagegen den Betrag **inklusive** — der
Bauherr will wissen, was er am Schluss zahlt. Die Spaltentitel sagen das
("Kennwert exkl." / "Kosten inkl."), ebenso die Total-Zeile ("Total ±25%
inkl. 8.1% MwSt") und der Kopf des Ausdrucks.

Der **Satz steht in den Kopfdaten** und gehört damit zur einzelnen
Schätzung, nicht zum Programm — er gehört zum Kostenstand und ändert sich
über die Jahre. Neue Schätzungen starten mit **8.1%**; **0** lässt die
Schätzung durchgehend exklusive MwSt (dann heissen die Spalten wieder
schlicht "Kennwert"/"Kosten" und die Total-Zeile sagt "exkl. MwSt").

Der Zuschlag sitzt an genau einer Stelle (`zeilenKosten()` in
`baukosten/app.js`): alles darunter rechnet netto, alles darüber ist
inklusive. Das ist auch der Grund, warum die **Bemessungsgrundlage der
Prozent-Zeilen netto bleibt** — das Architektenhonorar wird auf die
Netto-Baukosten gerechnet und dann selbst versteuert, nicht auf einen
Betrag, in dem die MwSt schon steckt.

#### Jede Position wird auf 100 Franken gerundet

Eine Kostenschätzung ist nie frankengenau — "CHF 616" täuscht eine
Genauigkeit vor, die es nicht gibt. **Jede Position** wird deshalb auf die
nächsten 100 Franken gerundet, auf oder ab, je nachdem was näher liegt:
aus 12 m² × 47.50 (570 netto, 616.15 inkl. 8.1%) wird **CHF 600**.

Gerundet wird derselbe Betrag, der in der Kostenspalte steht — also
**inklusive MwSt**, an derselben einen Stelle (`zeilenKosten()`). Damit
sind auch jede Gruppensumme, die Modulsummen, das Gesamttotal, die
Bandbreiten-Kachel und der Ausdruck Vielfache von 100, und das Total ist
exakt die Summe der angezeigten Zeilen. Ungerundet bleibt alles darunter:
die Kennwerte selbst, die Bestandteile und die Bemessungsgrundlage der
Prozent-Zeilen.

Eine Position unter 50 Franken wird damit zu 0 und zeigt eine leere
Kostenzelle — in einer Baukostenschätzung gibt es keine Positionen dieser
Grössenordnung.

**Bestehende Dateien** (vor dieser Änderung) bekommen beim Öffnen **0%**,
nicht 8.1%: dort waren die Kennwerte inklusive erfasst, ein automatischer
Zuschlag würde die Schätzung still um 8.1% aufblähen. Wer eine solche
Schätzung umstellt, setzt den Satz in den Kopfdaten und prüft die
Kennwerte.

#### Honorar als Prozentsatz der Baukosten

Im Bearbeitungsfenster lässt sich die **Berechnung** einer Unterposition von
"Ausmass × Kennwert" auf einen **Prozentsatz der Baukosten** umstellen —
gedacht fürs Architektenhonorar (BKP 291), das sich damit automatisch
mitbewegt, wenn sich die Schätzung ändert. Die übrigen Honorare
(Bauingenieur, Spezialisten) werden weiterhin pauschal erfasst.

Die Zeile hält dann den **Prozentsatz** im Ausmass-Feld, die Einheit wird
auf "%" gesetzt, und statt eines Kennwerts zeigt die Zeile ihre
**Bemessungsgrundlage** — damit nachvollziehbar bleibt, worauf sich der
Prozentsatz bezieht.

Die Grundlage ist immer dieselbe: die **Baukosten BKP 1–9 ohne Honorare**.
Eine zweite Variante (mit Honoraren) gab es kurz, sie ist aber nicht
gebräuchlich — ein Honorar auf Honorare zu rechnen will niemand, und die
Wahl war nur eine Stolperstelle. Bestehende Zeilen mit der alten Variante
rechnen beim Öffnen auf dieser Grundlage weiter (`migriere()`).

**Nicht** in der Grundlage enthalten sind:

- die **Honorar-Elementgruppen** (09, 19, 29, … 99),
- die **Hauptgruppe 0** (Grundstück ist keine Baukost),
- **alle anderen Prozent-Zeilen**. Das ist kein Detail, sondern notwendig:
  BKP 291 liegt selbst in Hauptgruppe 2 und wäre sonst Teil seiner eigenen
  Bemessungsgrundlage — ein Zirkelschluss. Weil Prozent-Zeilen generell
  draussen bleiben, sehen auch mehrere davon dieselbe Grundlage und
  beeinflussen sich nicht gegenseitig (`basisBetrag()` in
  `baukosten/app.js`).
- **Eigene Unterkapitel**: Der Katalog hört bei der vierstelligen Gattung
  auf ("211.5 Beton- und Stahlbetonarbeiten"). Darunter gliedert man frei:
  "+ Unterkapitel" fragt nur nach einem **Namen** — "Wände", darunter
  "Innenwände", "Aussenwände" und so weiter, **beliebig tief**. Das gilt nur
  für diese eine Kostenschätzung.
  - **Diese Kapitel tragen keine Nummer.** Intern hat jedes eine (sonst
    liesse es sich nicht einhängen), angezeigt wird sie nirgends —
    unterhalb der Norm gibt es nichts zu nummerieren, und eine erfundene
    Nummer sähe aus wie eine echte. Gezählt wird intern ab 10, damit eine
    eigene Gliederung nie mit einer Gattung (`.0` bis `.9`) kollidiert,
    auch wenn der Katalog später wächst.
  - **"+ Position" und "+ Unterkapitel" stehen auf jeder Ebene ab der
    dreistelligen Position nebeneinander** (`ergaenzenKnoepfe()`). Auf
    Haupt- und Elementgruppen gibt es beides nicht — deren Gliederung gibt
    die Norm vor. Jeder Ast kann so auf seiner eigenen Tiefe enden: "Dach
    anheben" direkt unter 214.1, "Carport in Holz" daneben drei Ebenen
    tiefer.
  - **"+ Position"** fragt nach dem Namen und dann (mit Vorlagen-Datei),
    ob eine Vorlage dazukommt — erste Wahl ist "Ohne Vorlage". Erst danach
    entsteht in EINEM Schritt eine **eigene Endposition**: ein Unterkapitel
    samt genau einer Zeile mit demselben Beschrieb (`legeEndpositionAn()`).
    Wer abbricht, hinterlässt nichts. Mit Vorlage bleibt die Position, wo
    sie angelegt wurde, und behält ihren Namen; die Vorlage bringt Einheit
    und Bestandteile.
  - Eine eigene Endposition verhält sich wie eine Preislisten-Position: Sie
    steht neben "Planung (Grundarbeiten)" und Co., trägt Häkchen und Frage,
    und ein Klick öffnet direkt das Bearbeitungsfenster statt das Kapitel.
    In der Tabelle ist der Knoten die Zeile selbst. **Name und Beschrieb
    sind dasselbe**: Ändert man den Beschrieb, zieht der Name mit, solange es
    die einzige Zeile ist. **"Position löschen"** im Fenster nimmt die
    ganze Position weg, nicht bloss die Zeile. Mit "+ Zeile" bekommt sie
    eine zweite Zeile ("EG" / "OG") und ist ab dann wieder ein Kapitel zum
    Hineingehen (`istEigeneEndposition()`, `istPositionsKnoten()`).
  - **"+ Unterkapitel"** ist nur noch für die Gliederung ("Wände" ›
    "Innenwände"). Es wird **ohne Zeile** angelegt; in der Kapitelansicht
    springt die Ansicht gleich hinein.
  - Ältere Dateien mit **losen Zeilen** direkt unter einem Kapitel bleiben,
    wie sie sind, und funktionieren weiter.
  - **Löschen nimmt alles darunter mit** (Zeilen und Enkelkapitel) und fragt
    vorher nach — ein stehengelassenes Enkelkapitel wäre im Baum nicht mehr
    erreichbar.
  - Die Ebene rechnet sich aus der Nummer (`knotenEbene()`: drei Stellen
    plus eine Ebene je Punkt), nirgends steht eine feste maximale Tiefe.
  Eine Nummer mit Punkt ist im BKP ein **Teil** der dreistelligen Position,
  nicht deren Nachbar — sie bekommt deshalb eine eigene Ebene 4 und hängt
  unter "211": ihre Kosten zählen in 211 hinein, von dort in 21 und 2
  (`elterNummer()`/`vorfahren()`).

### Bearbeitungsfenster und Bemerkungen

- Eine Unterposition lässt sich in einem **zentrierten Fenster** gross
  bearbeiten: Pfad klein oben, Beschrieb, Berechnung,
  Ausmass/Einheit/Kennwert bzw. Prozentsatz, Kosten, Modul,
  Status, Notizen und Bemerkungen. Dadurch darf die Tabelle selbst schmal
  und ruhig bleiben; beide Seiten schreiben in dieselbe Zeile und werden
  gegenseitig nachgeführt (`setzeFeld()`).
  - **Geöffnet** wird es absichtlich: über das **"⋯"** in der Zeile
    (Tabelle) oder einen Klick auf die Position (Kapitelansicht). Der Fokus
    in ein Feld öffnet es bewusst **nicht** — in der Tabelle wird getippt,
    und ein Fenster, das dabei aufspringt, stört genau dann.
  - **Geschlossen** wird mit ✕, Esc oder einem Klick neben das Fenster;
    **gespeichert wird dabei automatisch** (jede Änderung läuft ohnehin über
    `setzeFeld()`/`mutate()`, beim Schliessen holt `uebernimmOffeneEingabe()`
    noch das gerade offene Feld ab). Kein Speichern-Knopf, keine Rückfrage —
    unten steht "Änderungen werden beim Schliessen gespeichert".
  - Unten rechts führen **"‹ vorherige · nächste ›"** zur Nachbarzeile
    derselben Position, ohne zu schliessen.
  - Bei **Kosten** steht rechts gross der Betrag inklusive MwSt (gerundet,
    siehe oben) und links daneben heller und nicht fett derselbe Betrag
    **ohne MwSt** — den braucht man beim Vergleich mit einer Offerte. Ohne
    MwSt-Satz in den Kopfdaten entfällt er, dort stünde zweimal dasselbe.
  - **Zeilen aus der Preisliste lassen sich nicht löschen**: statt "Zeile
    löschen" steht unten **"Vorlage lösen"**. Das nimmt nur die Herkunft
    weg — Beschrieb, Einheit und Bestandteile bleiben stehen —, danach
    ist es eine von Hand erfasste Zeile und lässt sich wie jede andere
    löschen (auch über das "×" in der Tabelle, das bei Vorlagen-Zeilen
    fehlt). So bleibt eine versehentlich angeklickte Position aus der
    Preisliste nicht für immer in der Schätzung.
  - Es ist **modal**: es liegt über der ganzen Seite (z-index 70, also auch
    über den Dialogen), die Werkzeugleiste ist solange nicht bedienbar. Der
    Tabulator läuft im Fenster im Kreis, beim Öffnen steht der Fokus im
    Beschrieb. Auf dem Telefon nimmt es die ganze Breite und sitzt unten.
- Zwei Textfelder pro Unterposition: **Notizen** (Annahmen, offene Fragen,
  Notizen aus Sitzungen — erscheinen **nie** im Ausdruck) und
  **Bemerkungen** (für den Bauherrn, erscheinen im Ausdruck). Ein kleiner
  Punkt in der Beschrieb-Spalte zeigt an, dass etwas hinterlegt ist
  (grau = Notiz, blau = Bemerkung). Intern heissen die Felder weiterhin
  `intern`/`extern` — die Dateien bleiben dadurch unverändert lesbar.
- Wer beides lieber direkt in der Tabelle hat, schaltet
  **"Bemerkungsspalten"** ein — dann erscheinen beide als eigene Spalten.
- **Zusammenzug auf der Positionszeile**: die dreistellige Zeile zeigt in
  der Spalte "Bemerkungen" die Bemerkungen aller ihrer Unterpositionen
  kommagetrennt hintereinander ("Zumauern Türöffnungen, Neue Trennwände,
  Zumauern Fensteröffnungen") — man sieht also auch zugeklappt, was in der
  Position steckt. Die Kosten eines eigenen Unterkapitels ("Wände") zählen
  in den Knoten darüber hinein, ihre Bemerkungen deshalb auch. Nur die **Bemerkungen**
  werden zusammengezogen, nie die Notizen; derselbe Text steht im Ausdruck
  in der zusammengefassten Positionszeile (`bemerkungenZusammen()`).

### Stammdateien neben den Schätzungen

Im Baukosten-Ordner liegen neben den Schätzungen fünf Dateien mit `_` am
Anfang (der Unterstrich hält sie aus der Liste heraus). Vier davon sind
**Vorlagen**, die das Büro pflegt, eine schreibt die App selbst:

| Datei | Rolle | Pflege |
|---|---|---|
| `_vorlage_bkp_katalog.json` | BKP-Katalog nach SN 506 500:2017, die Gliederung im detaillierten Aufbau | Büro, selten |
| `_vorlage_preisliste.json` | Preisliste: Einheitspreise mit Bestandteilen (die Benchmarks), rund 6 MB | Büro, Export aus dem Kalkulationsprogramm |
| `_vorlage_buero.json` | Bürovorlagen: eigene Fassungen zu Preislisten-Positionen | App, aus dem Bearbeitungsfenster heraus |
| `_vorlage_kennwerte_grob.json` | Richtwerte je Hauptgruppe für den groben Aufbau | Büro |
| `_app_anwesenheit.json` | wer gerade welche Schätzung offen hat (alle 30 s geschrieben) | **nur die App**, nie von Hand anfassen |

Bis Dezember 2026 hiessen sie `_bkp_katalog`, `_preisliste`,
`_buerovorlagen`, `_kennwerte_grob` und `_praesenz`. **Umbenannt wird auf
Nextcloud von Hand**; bis dahin liest die App bei einem fehlenden neuen
Namen noch den alten. Geschrieben wird nur noch unter dem neuen Namen: die
Bürovorlagen landen beim ersten Speichern vollständig in `_vorlage_buero.json`,
die alte Datei bleibt als veraltete Kopie liegen und kann gelöscht werden.
Die Anwesenheitsdatei legt die App unter dem neuen Namen selbst neu an, die
alte kann weg.

### Vorlagen aus der Preisliste

Das Büro pflegt seine Einheitspreise in einem eigenen Programm. Liegt ein
Export davon als `_vorlage_preisliste.json` neben den Kostenschätzungen
auf Nextcloud, lässt sich im Bearbeitungsfenster eine Position als
**Vorlage** übernehmen, statt den Kennwert von Hand zusammenzusuchen.

Die Datei ist die Preisdatenbank des Büros und gehört so wenig ins
öffentliche Repo wie die Norm — `.gitignore` fängt eine Arbeitskopie ab.
**Die Vorlagen erscheinen nur angemeldet**: im Demomodus wird die Datei
bewusst nicht geladen, dort gilt weiterhin der grobe Grundkatalog mit den
Demodaten. **Alles daran ist freiwillig**: fehlt sie, verschwindet nur der
Vorlage-Block, sonst ist das Modul exakt das von vorher.

Geholt wird sie **erst beim ersten Öffnen des Bearbeitungsfensters**, nicht
beim Start: der Export des Büros ist rund 6 MB (4242 Positionen mit 12 620
Optionen), und die meisten Sitzungen brauchen ihn nie. Aus demselben Grund
liegt er **nicht** im Zwischenspeicher des Browsers — 6 MB dort würden den
Platz sprengen, den die Schätzungen selbst fürs Offline-Arbeiten brauchen.
Offline gibt es deshalb keine Vorlagen; bereits übernommene Optionen stehen
in der Schätzung und rechnen weiter. Geht das Laden schief, **sagt es das
Fenster** und bietet "Nochmals versuchen" an — ein Netzfehler sah sonst
genauso aus wie "es gibt keine Vorlagen".

Die Liste ist **nach Ordnern gegliedert** und zeigt die Vorlagen in der
Reihenfolge des Preislisten-Baums — unter einer Gattung hängen gern achtzig
Positionen in einem Dutzend Ordnern ("Büro, WC, Aufenthalts-, Wohn- und
Lagerraum", "Materialcontainer", "Baukran"), bis vier Ebenen tief. Die
Ordnerzeile klebt beim Scrollen oben, damit man weiss, wo man gerade ist,
und die Anzahl steht in der Zeile darüber.

**Angeboten** werden die Positionen unter dem passenden Knoten der Preisliste:
die tiefste BKP-Nummer, die der Baum selbst führt. Liegt die Katalognummer
tiefer (ein eigenes Unterkapitel unter 201.0), wird von dort über die
**Bezeichnung** weitergesucht — die Preisliste gliedert unterhalb der Gattung in
Ordnern, die gleich heissen wie die Kapitel hier. Das **Suchfeld** sucht
dagegen im **ganzen Baum**: wer tippt, sucht etwas Bestimmtes, und das steht
oft unter einer anderen Nummer.

Gewählt wird die Vorlage **beim Anlegen**: "+ Position" (nach dem Namen)
bzw. "+ Zeile" fragt zuerst *"Was soll dazu?"* — eine Vorlage oder ohne
Vorlage; oder man klickt die Position gleich im Baum an. Danach geht
es im Bearbeitungsfenster nur noch um die Zahlen; dort steht bloss noch,
woher die Zeile stammt. (Den Knopf "Andere Vorlage" gibt es seit Dezember
2026 nicht mehr: seit die Gliederung der Preisliste im Baum steht, klickt
man die richtige Position einfach an. Nur eine von Hand erfasste Zeile
bietet noch "Vorlage wählen".) Ohne Vorlagen-Datei entsteht die Position
bzw. Zeile direkt.

#### Die Gliederung steht im Baum

Unterhalb der BKP-Nummer hört die Norm auf — dort gliedert die Preisliste
weiter, und **genau diese Gliederung zeigt der Baum**, gleich organisiert
wie der nummerierte Teil darüber, nur ohne Nummern:

```
211.5 Beton- und Stahlbetonarbeiten
      Bodenplatte / Fundamente / Unterlagen
      Wände
          Innenwände
              Wandstärke 18 cm        ← Klick öffnet das Fenster
              Wandstärke 20 cm
              Wandstärke 25 cm
          Brüstungen innen
          Aussenwände wasserdicht
      Stützen
      Treppen und Podeste
```

Ein Klick auf die unterste Stufe ("Wandstärke 18 cm") öffnet das
Bearbeitungsfenster mit **Einheit und Bestandteilen** — bei Wandstärke
18 cm sind das m², Einheitspreis 154.74 aus fünf Bestandteilen (Beton
240/m³ × 0.18, Betonstahl 153/m³ × 0.18, Schalung, Abschalung,
Nebenarbeiten) und drei zuschaltbaren Zuschlägen. Eingetragen wird dort nur
noch das Ausmass.

Die erfasste Position steht danach **als Zeile an ihrer eigenen Stelle** im
Baum — nicht als Kapitel mit einer gleichnamigen Zeile darin:

```
Wände                                      20'073
    Innenwände                             20'073
        Wandstärke 18 cm  120  m²  154.74  20'073
        Wandstärke 20 cm
        Wandstärke 25 cm
```

Erst wenn man unter derselben Position eine **zweite** Zeile anlegt
("Innenwände EG" und "OG"), kommt die Kapitelzeile mit der Summe zurück.

Diese Kapitel stehen in **keiner Schätzungsdatei**, solange nichts darin
erfasst ist — sonst hätte jede Schätzung über fünftausend leere Kapitel.
Erst wer etwas einträgt, schreibt seine Kette hinein. Leere Kapitel starten
deshalb auch **zugeklappt**, auch bei "Alles"; was benutzt wird, bleibt
offen. Geholt wird die Gliederung beim Öffnen einer Schätzung, nicht in der
Liste.

##### Fehlt die Gliederung, steht das über der Tabelle

Weil diese Kapitel nicht in der Datei stehen, entstehen sie **auf jedem
Gerät neu** aus `_vorlage_preisliste.json`. Kommt die Datei nicht an (Netzfehler),
fehlen genau sie — und man sieht dann weniger als die andere Person, ohne
dass sich an der Schätzung etwas geändert hätte. Genau so wurde es
gemeldet: "bei mir sind Positionen aufgetaucht, die mein Kollege nicht
hat".

Deshalb steht der Zustand jetzt **über der Tabelle**, nicht mehr nur im
Bearbeitungsfenster: "Gliederung der Preisliste wird geladen …" während
des Ladens, und bei einem Fehler in Rot "… die Kapitel unterhalb der
BKP-Nummern fehlen hier, andere sehen an dieser Schätzung mehr" mit einem
Knopf **Nochmals versuchen**. Zusätzlich wird ein Netzfehler von selbst
wiederholt, höchstens einmal pro Minute — vorher half nur, die Schätzung
zu schliessen und neu zu öffnen. Gibt es gar keine Vorlagen-Datei (404),
bleibt alles still: dann sehen ohnehin alle dasselbe.

Es ist eine reine **Anzeigesache**. Wer ohne Gliederung arbeitet, kann
bedenkenlos weiterarbeiten: Zeilen, Kapitel und der Vorlagen-Bezug einer
Zeile bleiben beim Speichern vollständig erhalten (mit zwei Klienten an
einer Datei nachgemessen).

**Beim Übernehmen einer Vorlage über die Suche** werden ihre Ordner
ebenfalls zu Unterkapiteln:

```
211.0 Baustelleneinrichtung                       20'571
      Gesamte Einrichtung für EFH                  8'853
      Individuelle Baustelleneinrichtung           3'502
          Materialcontainer                        3'502
              Materialcontainer 3.00 m …           1'686
              Materialcontainer 4.00 m …           1'816
```

Diese Kapitel sind dieselben frei benannten Unterkapitel wie die von Hand
angelegten: ohne Nummer, aber sonst gleich organisiert wie der nummerierte
Baum darüber — mit Summe, zum Ein- und Ausklappen, mit "+ Position" und
"+ Unterkapitel". Gibt es ein Kapitel mit demselben Titel schon, wird es
wiederverwendet statt verdoppelt. Stammt eine Vorlage aus einem **anderen
BKP-Bereich** (das Suchfeld sucht überall), ist sie in der Auswahl so
angeschrieben, und ihr ganzer Pfad wird zur Gliederung — sonst stünde sie
unerklärt mitten in einem fremden Kapitel.

**Beim Übernehmen** werden Einheit, Beschrieb und Optionen als **Kopie** in
die Zeile geschrieben (ein bereits getippter Beschrieb wird dabei ersetzt;
eine leere Einheit der Vorlage überschreibt keine vorhandene). Danach hängt
die Schätzung nicht mehr an der Datei — die Optionen rechnen auch ohne sie
weiter. Woher die Zeile stammt, bleibt als Pfad vermerkt
(`vorlage: { quelle: "preisliste", pfad: "…" }`).

Rund 600 der 4242 Positionen sind in der Preisliste **reine Platzhalter ohne
Preisoptionen** ("Machbarkeitsstudien", "Baugrund"). In der Liste stehen sie
mit **"ohne Preis"** statt einer Zahl; übernimmt man eine, kommen Beschrieb
und Einheit mit, der **Kennwert bleibt stehen** (ihn auf 0 zu setzen wäre
das Gegenteil von hilfreich).

#### Bestandteile

Um eine 18-cm-Betonwand zu erstellen, braucht es Beton, Betonstahl,
Schalung, Abschalung — das sind die **Bestandteile**, aus denen sich der
Kennwert zusammensetzt: die **Summe aus Preis × Menge** über alles, was
**angehakt** ist. (Bis Dezember 2026 hiessen sie "Preispositionen"; der
Name wurde geändert, weil die Zeile im Baum schon die *Position* ist und
die beiden Ebenen nicht gleich heissen sollen — beim Baukran ist die
Position der Kran, seine Bestandteile sind Aufstellen und Monatsmiete.)

Sie stehen alle in **einer Liste**, eine Zeile je Bestandteil. Eine
Überschrift darüber gibt es nicht — die Kopfzeile "Bestandteil · Preis ·
Menge · Betrag" sagt schon, was dort steht:

| Häkchen | Bestandteil | Preis | × | Menge | Betrag |
| --- | --- | --- | --- | --- | --- |
| ☑ | Beton für Wände | 230 CHF/m3 | × | 0.18 m3/m2 | 41.40 |
| ☐ | Zuschlag Sichtbeton | 35 CHF/m2 | × | 1 m2/m2 | 35.00 |

Das Häkchen entscheidet, ob ein Bestandteil zählt; abgehakte Zeilen bleiben
abgeblendet stehen, samt ihrem Betrag — man sieht also, was eine Zuschaltung
kosten würde. Unten steht der Kennwert als Summe. Übernommen wird aus der
Preisliste, was dort angehakt ist.

**Preis und Menge** sind je Bestandteil änderbar (auch als Rechnung, wie Ausmass
und Kennwert). Weicht ein Preis vom Vorlagepreis ab, steht dieser klein
darunter — man sieht also, dass hier für diese Schätzung etwas anderes gilt.

**Der Kennwert rechnet dabei automatisch mit**; das Feld ist grau und
schreibgeschützt. Gleich daneben — **in derselben Zeile wie Ausmass,
Einheit und Kennwert** — steht "Von Hand überschreiben": damit wird es
schreibbar und gelb markiert, die automatische Berechnung ist dann aus, bis
man sie mit "Aus Bestandteilen (…)" wieder einschaltet. (Früher standen
dort zusätzlich die Marken "rechnet aus den Bestandteilen" bzw. "von Hand
gesetzt" auf einer eigenen Zeile; sie sagten nichts, was das Feld nicht
schon zeigt.) Dasselbe passiert, wenn man den Kennwert einer
solchen Zeile direkt in der **Tabelle** überschreibt — sonst wäre der Wert
beim nächsten Häkchen wieder weg.

Prozent-Zeilen (Honorar) haben keinen Kennwert und deshalb weder Vorlagen
noch Bestandteile.

#### Bürovorlage: eigene Bestandteile zu einer Position

Die Bestandteile aus der Preisliste sind, was sie sind: an- und abwählen,
Preis und Menge anpassen — aber keine neuen dazu und keine weg. Wer eine
Position **anders zusammenstellen** will (der Baukran mit Fundament, die
Wand mit anderer Schalung), nimmt sie in die **Bürovorlage** auf (seit
Dezember 2026): die eigene Fassung der Preisliste, **büroweit**, mit **je
Position genau einer** Büro-Fassung — ohne Namen, denn es gibt nur eine.

- Im Bearbeitungsfenster steht unter der Herkunft eine **Auswahl
  "Preisliste | Bürovorlage"**. Gibt es zu dieser Position noch keine
  Büro-Fassung, steht daneben **"In die Bürovorlage aufnehmen"**: nimmt die
  Bestandteile der Zeile, so wie sie gerade dastehen. Die Zeile hängt
  danach an der Bürovorlage.
- **Umschalten ersetzt** die Bestandteile — Preisliste oder Bürovorlage,
  nie beides gemischt (sonst vergleicht man Äpfel mit Birnen). Das
  Ausmass bleibt, der Kennwert rechnet neu. Beschrieb und Platz im Baum
  bleiben die der Position.
- In der **Büro-Fassung sind die Bestandteile bearbeitbar**: Text und
  Einheiten als Felder, **×** entfernt einen, **"+ Bestandteil"** ergänzt
  einen. Das ändert zunächst nur diese Zeile; **"Bürovorlage speichern"**
  schreibt die Bestandteile zurück, für alle Schätzungen. **"Aus der
  Bürovorlage entfernen"** nimmt die Büro-Fassung dieser Position wieder
  heraus.
- In der Auswahl **"Was soll dazu?"** steht die Büro-Fassung eingerückt
  **unter ihrem Original** mit der Marke "Bürovorlage" und ihrem Kennwert.
  Eine neue Zeile lässt sich so direkt mit der Bürovorlage anlegen.
- Eine Schätzung hält immer eine **Kopie**: eine später geänderte oder
  entfernte Büro-Fassung ändert keine bestehende Zeile. Nach dem Entfernen
  steht in der Auswahl "Bürovorlage (nicht mehr vorhanden)", die Zeile
  behält ihre Bestandteile, lässt sich erneut aufnehmen, und zurück zur
  Preisliste geht weiterhin.

Gespeichert ist die Bürovorlage in `_vorlage_buero.json` neben den
Schätzungen:

```json
{ "positionen": [ { "pfad": "Baustelleneinrichtung › Krane › Baukran", "einheit": "Mt",
                    "optionen": [ { "aktiv": true, "text": "Fundament Kran", "preis": 650,
                                    "preisEinheit": "CHF", "menge": 1, "mengeEinheit": "" } ],
                    "von": "AN", "geaendert": "2026-12-18T…" } ] }
```

`pfad` ist der Pfad der Preislisten-Position; in der Zeile einer Schätzung
steht dann `vorlage: { "quelle": "buero", "pfad": "…" }`. Beim Speichern
wird die Datei frisch gelesen, die eine Position eingesetzt und
zurückgeschrieben — so überschreibt niemand, was die andere Person eben
aufgenommen hat. Wie die Preisliste erscheint die Bürovorlage nur
angemeldet und nicht im groben Aufbau.

**Datenformat** (alles freiwillig, alte Dateien funktionieren unverändert):

```json
{ "id": "…", "beschrieb": "…", "ausmass": "120", "einheit": "m2", "kennwert": "22",
  "kennwertManuell": false,
  "vorlage": { "quelle": "preisliste", "pfad": "Gebäude › … › Plätze erstellen" },
  "optionen": [
    { "aktiv": true, "text": "Humus abtragen und lagern",
      "preis": 40, "preisEinheit": "CHF/m3", "menge": 0.3, "mengeEinheit": "m3/m2",
      "vorlagePreis": 40 }
  ] }
```

Zeilen ohne Vorlage bekommen die Felder **nicht** — die Dateien bleiben so
klein wie vorher.

### Module: Teilbereiche

In der alten Excel wurden Teilbereiche über zusätzliche Spalten
("Einsparpotential", "nur Dach", "UG & Fenster", "nur Wohnung") abgebildet,
in denen der Betrag ein zweites Mal stand. Hier wird nichts kopiert: **jede
Unterposition trägt höchstens eine Modul-Zuordnung**, die Teilsummen ergeben
sich daraus. Soll eine Position auf zwei Module verteilt werden, teilt man
sie in zwei Unterpositionen.

Ein Modul ist ein **separat zu entscheidender Teilbereich** — "Dachterrasse",
"Balkone vergrössern", "Küche ersetzen (die alte ist vielleicht noch gut)".
Der **Hauptteil der Kosten trägt deshalb gar kein Modul**: das ist, was so
oder so gebaut wird.

Module werden in den **Kopfdaten** als Liste gepflegt (nur der Name,
"+ Modul" legt eines an). **Zugewiesen** wird eine Zeile an zwei Orten,
beide gleichwertig: über die Spalte "Modul" in der Tabelle (sie erscheint,
sobald es mindestens ein Modul gibt) oder über das Dropdown im
Bearbeitungsfenster. Was an einem Ort gewählt wird, steht sofort auch am
anderen. **Jedes Modul wird separat gerechnet**: unter der
Tabelle steht zuerst das Total der Positionen *ohne* Modulzuordnung
("Total ±25% ohne Module"), darunter je Modul eine eigene Zeile mit "+",
zuletzt das Gesamttotal über alles. Dieselbe Reihenfolge haben die
Kennzahl-Kacheln oben: nach "Durchgegangen" zuerst "Baukosten ohne Module",
dann je Modul eine Kachel mit Betrag und Anteil am Total. Im Ausdruck werden
die Module ignoriert, als Spalten eingeblendet oder je Modul auf eine eigene
Seite gedruckt — eines von dreien, siehe "Ausdruck".

Die Beträge **im Baum bleiben vollständig**: eine Positions- oder
Gruppenzeile zeigt, was diese BKP-Nummer kostet — unabhängig davon, welchem
Modul die einzelnen Zeilen zugeordnet sind. Die Aufteilung passiert in der
Aufstellung unter der Tabelle, in den Kacheln und (optional) in den
Modulspalten. Ohne Modulzuordnungen erscheint die Aufstellung gar nicht,
dann steht wie früher nur eine Total-Zeile da.

**Nur ein Modul anschauen**: Ein Klick auf eine der Modul-Kacheln oben
blendet alles andere aus — der Baum zeigt dann nur noch die Positionen
dieses Moduls samt ihren Überkapiteln, alle Beträge und das Total sind die
des Moduls. Dasselbe gilt für die Kachel "Baukosten ohne Module": sie zeigt,
was so oder so gebaut wird. Die **Standardansicht zeigt weiterhin sämtliche
Module** — die Modulsicht ist nur eingeschaltet, solange eine Kachel
angewählt ist. Zurück geht es mit einem zweiten Klick auf dieselbe Kachel
oder über den Schalter "Nur Modul «…» ✕" in der Werkzeugleiste. Was dazu
noch zu wissen ist:

- Die **Kacheln selbst zeigen immer die ganze Schätzung** — sie sind der
  Weg zurück und müssten sich sonst selbst wegfiltern. Die angewählte ist
  umrandet und trägt den Zusatz "nur dieser Teil".
- Gilt in **Tabelle und Kapitelansicht** gleichermassen; in der
  Kapitelansicht laufen auch Weiter/Zurück nur noch durch die Positionen
  des Moduls. Stand man in einem Kapitel, in dem das Modul nichts hat,
  landet man beim Einschalten im Überblick.
- Die **Suche** sucht innerhalb des Moduls; Kapitel, die zum Modul gehören,
  werden beim Einschalten aufgeklappt und beim Ausschalten wieder so
  zugeklappt wie vorher.
- Eine in der Modulsicht **neu angelegte Zeile gehört gleich diesem Modul**
  — sonst wäre sie im selben Augenblick wieder ausgeblendet.
- Der Filter wird **nicht gespeichert**: beim Öffnen einer Schätzung sieht
  man immer alles. Wird das angewählte Modul in den Kopfdaten gelöscht,
  schaltet die Ansicht still auf "alles" zurück.

Die Zuordnungen hängen an einer **ID**, nicht am Namen — ein Modul
umbenennen behält sie, ein Modul löschen setzt die betroffenen Zuordnungen
zurück (`uebernimmKopfDialog()`).

Früher gab es **zwei Arten** Modul: "Im Total" (eine Aufteilung) und
"Zusätzlich" (eine noch nicht beschlossene Option, deren Positionen nicht
ins Total zählten und überall mit einem violetten "+" standen). Diese
Unterscheidung ist weg — alle Module werden gleich behandelt und separat
ausgewiesen. Bestehende Dateien verlieren das Merkmal beim Öffnen
(`migriere()`).

### Speichern wird nachgeprüft

Nach jedem Schreiben fragt die App beim Server nach, **wie gross die Datei
dort wirklich ist**, und vergleicht das mit dem, was sie gesendet hat.
Stimmt es nicht, gilt das Speichern als gescheitert: der lokale Stand
bleibt erhalten, der fremde Stand überschreibt ihn nicht, und die
Sync-Zeile nennt die Zahlen ("unvollständig geschrieben (352 von 587
Bytes)").

Das ist nötig, weil ein abgebrochener Upload (Netz weg, Tab geschlossen,
Seite im Hintergrund neu geladen) auf Nextcloud ein **Bruchstück**
hinterlässt — die Datei ist dann mitten im JSON abgeschnitten. Die
Server-Antwort allein verrät das nicht: sie kommt erst, wenn die Anfrage
durch ist.

Aus demselben Grund lädt das **Auto-Update die Seite nicht mehr neu,
solange ein Speichervorgang unterwegs ist** — vorher konnte eine neu
ausgelieferte Fassung einen laufenden Upload mitten entzwei schneiden.

### Wenn eine Datei sich nicht lesen lässt

Sie **verschwindet nicht**. Lässt sich eine Schätzung nicht laden (kaputtes
JSON, ein misslungener Zugriff), bleibt sie mit ihrem Dateinamen in der
Liste stehen und sagt, was los ist — "Lässt sich nicht lesen (…) — die
Datei liegt unverändert auf Nextcloud". Die Sync-Zeile meldet es ebenfalls,
statt "Synchronisiert" zu schreiben. Ein solcher Eintrag lässt sich **nicht
öffnen**: ohne gelesenen Inhalt gäbe es nichts zu zeigen, und ein Speichern
darüber würde die Datei auf Nextcloud überschreiben. Sein Dateiname bleibt
belegt, damit keine neue Schätzung ihn bekommt.

Früher fiel ein solcher Eintrag stillschweigend aus der Liste — es sah aus,
als sei die Berechnung weg, obwohl die Datei unberührt im Ordner lag.

### Ausdruck

Der Ausdruck ist **unabhängig von der Bildschirmansicht** und hat einen
eigenen Dialog ("Drucken …"); er rendert eine eigene Tabelle (`renderDruck()`
nach `#printView`) statt die Ansicht zu drucken, und **verteilt sie selbst
auf A4-Blätter** (siehe unten). Nur so lassen sich die folgenden Regeln
unabhängig von der gerade eingestellten Ebene umsetzen. Die Einstellungen
gehören zur Schätzung (nicht zum Gerät) und werden mitgespeichert.

Das Fenster ("Drucken · A4", rund 900 px breit) zeigt **links eine
Vorschau** und rechts die Einstellungen als **Liste aus Zeilen**: links die
Beschriftung, rechts das Bedienelement (Schalter oder Umschaltleiste). Die
Erklärung zu einer Zeile steht in einem dunklen Kasten, der beim Überfahren
des runden **?** erscheint. Unten links steht, was dieser Ausdruck wird
(**"2 Seiten · 31 Zeilen"**), und zwar schon *bevor* man ihn auslöst.
Kopfzeile und Fusszeile stehen fest, nur die Einstellungen scrollen.

**Die Vorschau** ist eine verkleinerte Seite des Ausdrucks (Blatt 300 px
breit, im Querformat gleich breit und entsprechend niedriger; die Fläche
bleibt so hoch wie ein Hochformat-Blatt, das Fenster behält beim Umschalten
seine Höhe). Sie zeigt **dieselben Blätter, die gedruckt werden** -- eine
Kopie dessen, was der Seitenumbruch erzeugt hat, kein nachgebautes Schema --
und folgt jeder Einstellung sofort. Sie dient dem Überblick, der Text muss
nicht lesbar sein; es gibt bewusst keine Vergrösserung und keinen Zoom.
Darunter "Seite 1 von 2" mit Pfeilen (bei einer einzigen Seite ohne; am
Anfang und am Ende ist der jeweilige Pfeil inaktiv). Nach einer Änderung
bleibt die Vorschau auf der gewählten Seite; gibt es die nicht mehr, springt
sie auf die letzte vorhandene. Bei niedrigen Fenstern wird das Blatt
kleiner, damit Kopf und "Drucken" sichtbar bleiben. Auf dem Handy steht die
Vorschau oben (Blatt 104 px), die Umschalter stehen in voller Breite unter
ihrer Beschriftung, und die Fusszeile bricht um.

Jede Änderung löst **genau einen Seitenumbruch** aus; Vorschau, Seitenzahl,
Zeilenzahl, der Hinweis "zu eng" und der Ausdruck selbst stammen aus diesem
einen Ergebnis. "Drucken" druckt den gezeigten Stand (läuft gerade noch ein
Umbruch, wartet es ihn ab). Bei schnellen Klicks gilt immer die letzte
Einstellung, bis das neue Bild bereit ist, bleibt das alte stehen. Gespeichert
wird erst mit "Drucken"; "Abbrechen" verwirft alles Ausprobierte.

| Option | Standard | Wirkung |
|---|---|---|
| **Gliederungstiefe** 1 / 2 / 3 / 4 | **3** | Bis zu welcher Stelle der BKP-Nummer eine eigene Zeile gedruckt wird: 1 = nur die Hauptgruppen 0–9, 2 = bis "10, 11, 12 …", 3 = bis "111, 112 …", 4 = bis zur Gattung "112.1". Tiefer führt der Katalog nicht. Ein **harter Deckel**: alles darunter wird in die gewählte Stufe **eingerechnet** — das Gesamttotal ist in jeder Tiefe dasselbe |
| **Leere Positionen** Keine / 1-stellige / bis 2-stellige / … | **1-stellige** | Welche Positionen **ohne Betrag** trotzdem gedruckt werden. "Keine": nur, wo ein Preis steht. "1-stellige": die Hauptgruppen 0–9 erscheinen auch leer, damit die Gliederung vollständig bleibt und nichts vergessen geht. "bis 2-stellige": zusätzlich leere Gruppen wie 21, 22 … usw. Es erscheinen nur Stufen bis zur gewählten Gliederungstiefe; wird die Tiefe kleiner, springt die Auswahl auf die höchste noch mögliche Stufe. Positionen **mit** Betrag erscheinen immer, und zu jeder gedruckten Position stehen alle übergeordneten Gruppen mit im Ausdruck (auch wenn deren Summe 0 ist, etwa weil sich Plus und Minus aufheben). Im groben Aufbau gibt es nur "Keine" und "1-stellige" |
| **Module**: Ignorieren / Spalten / Je eine Seite | Spalten | Ignorieren: alle Beträge in einer einzigen Kostenspalte, kein Modulname erscheint irgendwo. Spalten: je Modul eine Kostenspalte, zuerst die Beträge ohne Modul (ohne Spaltentitel), rechts das Total. Je eine Seite: siehe unten. Die Zeile erscheint nur, wenn es Module gibt |
| **Format**: Hoch / Quer | **Hoch** | Gilt für den ganzen Ausdruck, auch für die Modulseiten. Die App schaltet **nie von selbst** um — weder wegen Bemerkungen noch wegen der Anzahl Module. Reicht die Breite in der gewählten Ausrichtung nicht für alle Beträge (viele Modulspalten im Hochformat), steht im Fenster der Hinweis "Die Modulspalten haben im Hochformat nicht genug Platz"; Drucken bleibt trotzdem möglich. Bestehende Schätzungen ohne das Feld drucken hoch |
| Unterpositionen einzeln | **aus** | Aus: nur die Positionssummen; die Beschriebe der Unterpositionen werden in der Positionszeile zusammengefasst. An: jede Unterposition **mit Betrag** als eigene, eingerückte Zeile (Unterpositionen ohne Betrag nie, unabhängig von "Leere Positionen"). Ausmass/Einheit/Kennwert erscheinen auch dann nicht |
| Bemerkungen zu Positionen | an | Die Bemerkungen der Unterpositionen als **Fussnoten** unter der Tabelle (siehe unten). Die Spalte **Notizen** wird nie gedruckt — die ist intern. Unter dem Schalter steht der Hinweis: "Grundlagen und Bemerkungen aus den Kopfdaten werden immer gedruckt" |

**Jede gedruckte Zeile trägt ihre BKP-Nummer.** Eigene Unterkapitel haben
keine Nummer (sie sind frei benannte Gliederung unterhalb der Norm) und
bekommen deshalb **keine eigene Zeile im Ausdruck** — ihre Beträge rechnen
in den tiefsten gedruckten Katalogknoten hoch. Wer die einzelnen Zeilen
sehen will, schaltet "Unterpositionen einzeln" ein.

Bestehende Schätzungen werden beim Öffnen umgestellt (`migriere()` →
`heileDruck()`), die alten Felder verschwinden beim nächsten Speichern:
die früheren Schalter "Leere Hauptgruppen" und "Nur verwendete Positionen"
werden zu "Leere Positionen" (war "Nur verwendete" aus → "bis 4-stellige";
sonst war "Leere Hauptgruppen" aus → "Keine"; sonst "1-stellige"),
"Eigene Spalten"/"Je Modul eine Seite" zu "Spalten"/"Je eine Seite" (waren
beide oder keines gesetzt, bleiben die Spalten); eine fehlende Tiefe wird 3,
ein fehlendes Format "Hoch". Noch ältere Felder ("Eigene Unterkapitel
einzeln aufführen", "Als Aufstellung über dem Total") entfallen ersatzlos.

**Je eine Seite** gibt jedem Modul einen eigenen Abschnitt auf einem neuen
Blatt: gleiche Tabelle, gleiche Regeln, aber nur mit den Zeilen dieses
Moduls, mit dessen Summen auf allen Ebenen und einem eigenen Schluss ("Total
Modul Dach"). Gedacht für Teilbereiche, über die separat entschieden oder
abgerechnet wird — man kann das Blatt für sich weitergeben. Die Modulspalten
bleiben dort weg (eine Modulseite *ist* schon die Aufteilung), und Module
ohne eine einzige Zeile bekommen kein Blatt (`druckAbschnitt()` in
`baukosten/app.js`). Die Seitenzahl läuft über den ganzen Ausdruck durch.

#### Wie der Ausdruck aussieht

**Schwarz/Weiss und Graustufen** — kein Akzentblau, kein Beige. Und **eine
einzige Schriftgrösse** (8.6pt) für alles: Spaltentitel, Tabelle, Totalzeile,
Fussnoten, Fusszeile. Unterschieden wird nur über Nudica Light, Nudica Medium
und Grau. Einzige Ausnahme sind Titel und Gesamtpreis zuoberst (Medium, 15pt).
Eine Kostenschätzung geht an die Bauherrschaft: dort soll nichts bunt sein
und nichts wichtiger aussehen, als es ist.

**Ausmass, Einheit und Kennwert erscheinen NIE** — auch nicht bei
"Unterpositionen einzeln". Je Zeile steht nur der Betrag. Die Kennwerte sind
Arbeitsmaterial des Büros und gehen niemanden sonst etwas an.

- **Kopf** (nur auf dem ersten Blatt eines Abschnitts): links der Titel,
  rechts `CHF <Gesamttotal>`; darunter grau links "Genauigkeit ±25% · 027 –
  Dachausbau Lindenweg · Kostenstand Oktober 2026", rechts "Bandbreite
  219'100 – 365'100" (dieselbe Rechnung wie die Kachel). Dann eine
  1.2pt-Linie und die "Grundlagen" aus den Kopfdaten. Genauigkeit und
  MwSt-Satz stehen je **genau einmal** auf der Seite, keine Prozentanteile
  bei den Hauptgruppen.
- **Blatt**: A4 hoch (Ränder 15/14/16/18 mm) oder quer (13/15/15/15 mm,
  oben/rechts/unten/links), je nach "Format".
- **Büroname und Adresse im oberen Rand jedes Blatts** (auch auf
  Folgeseiten und bei "Je eine Seite"): links "Büro-Name · Zusatz" in
  Medium, rechts "Strasse · PLZ Ort · E-Mail" in Grau, eine Zeile ohne
  Linie, bündig mit Tabelle und Fusszeile (hoch 7 mm ab Blattkante, quer
  6 mm). Die Angaben kommen aus der zentralen `config.json` auf Nextcloud,
  dieselben wie auf dem Protokoll-PDF — nichts steht fest im Code, es gibt
  keinen Schalter dafür. Was in der Konfiguration fehlt, fällt weg (nur
  Name → nur links, nur Adresse → nur rechts); fehlt alles, entfällt die
  Zeile. Ein zu langer Name wird mit "…" gekürzt, die Adresse bleibt ganz.
  Die Zeile zählt nicht zum Inhalt: Seitenzahl und Umbruch sind mit und
  ohne Kopfzeile gleich.
- **Spalten**: `BKP | Bezeichnung | [ohne Modul | je Modul] | Total`, mit
  **festen Breiten**, damit sie auf allen Blättern fluchten. Mit
  Modulspalten kommt **immer zuerst** die Spalte "ohne Modul" (ohne
  Spaltentitel), dann je Modul eine. So rechnet jede Zeile von links nach
  rechts auf — auch die Totalzeile (235'700 + 28'300 + 28'100 = 292'100).
  Modulnamen und Bezeichnungen dürfen umbrechen, Beträge nie; Modulspalten
  ohne Betrag bleiben in allen Zeilen leer.
- **Hauptgruppen** stehen in Medium, mit 7pt Luft darüber und einer
  schwarzen Linie (0.8pt) darunter — keine grauen Balken mehr. Alles
  darunter steht in Light mit feiner grauer Linie. **Leere und volle Zeilen
  sehen gleich aus**: gleiche Schrift, Farbe, Höhe und Linien; der einzige
  Unterschied ist das "–" in der Spalte Total. Bei Tiefe 1 sind die Zeilen
  höher (×1.9), damit eine Seite mit elf Hauptgruppen nicht oben klebt.
- **Bemerkungen** — EIN Block unter der Totalzeile, nach einer feinen Linie,
  links eine 32-mm-Spalte, rechts der Text, in normaler Textfarbe:
  - Zuerst die **Bemerkungen aus den Kopfdaten** ("Bemerkungen am Schluss
    des Ausdrucks"), links "Bemerkungen" in Medium. Sie werden immer
    gedruckt, sobald das Feld Text hat — unabhängig vom Schalter.
    Zeilenumbrüche bleiben erhalten; Zeilen, die mit "- " beginnen, stehen
    mit hängendem Einzug. Nur auf der Gesamtschätzung, nicht auf den
    Modulseiten.
  - Danach die **Bemerkungen zu Positionen** als Fussnoten: hochgestellte
    Ziffer hinter der Bezeichnung, fortlaufend in Druckreihenfolge; unten
    links Ziffer und BKP-Nummer ("¹ BKP 21"), rechts der Text. Die Ziffer
    steht auf der untersten gedruckten Zeile (bei 2-stellig also auf "21"),
    mehrere Bemerkungen darunter werden mit " · " zusammengezogen. Bei
    "Unterpositionen einzeln" hat jede Unterposition mit Bemerkung ihre
    eigene Ziffer, unten steht die BKP-Nummer der Position. Auf den
    Modulseiten nur Bemerkungen aus Zeilen dieses Moduls, Zählung ab 1.
  - Fehlen die Kopfdaten-Bemerkungen, steht "Bemerkungen" als Titel über
    den Fussnoten. Ohne jeden Text entfällt der Block samt Linie.
- **Seitenumbruch macht die App selbst** (`umbrechen()`): die Zeilen werden
  am Bildschirm gemessen und auf Blätter verteilt, die genau eine
  Papierseite gross sind. Deshalb stimmt die Seitenzahl im Dialog mit dem
  PDF überein, und die **Fusszeile** (links Projekt und Titel, rechts das
  **Druckdatum** und "Seite 2 / 3", also "22.12.2026 · Seite 2 / 3", über
  den ganzen Ausdruck gezählt) steht in **jedem
  Browser** auf jedem Blatt — vorher lief sie über `@page`-Randfelder, die
  nur Chrome druckte. Der Tabellenkopf wiederholt sich auf jedem Blatt. Eine
  Hauptgruppe steht nie als letzte Zeile, wenn ihre erste Position erst auf
  dem nächsten Blatt folgt; die Totalzeile steht nie allein; der
  Bemerkungsblock bleibt zusammen und rückt sonst aufs nächste Blatt (ist er
  länger als ein Blatt, wird zwischen den Absätzen bzw. Fussnoten getrennt);
  lange Grundlagen werden zeilenweise umbrochen, nichts wird abgeschnitten.
  Der Umbruch ist schnell genug für die Vorschau: rund 80 ms bei 900 Zeilen,
  rund 230 ms bei 8000 Zeilen (sechs Module, je eine Seite, Tiefe 4).

Die Modulseiten tragen denselben Kopf mit dem Zusatz "— Modul Dach", ihr
eigenes Total und ihre eigene Bandbreite (ohne die "Grundlagen" und ohne die
"Bemerkungen am Schluss" — beides steht einmal auf der Gesamtschätzung, es
gilt für das Ganze).

### Kopfdaten und Varianten

- **Kopfdaten** (Knopf oben): Projekt (aus der zentralen Projektliste),
  Titel, Genauigkeit (z.B. "±25%", erscheint auch in der Total-Zeile und
  steuert die Bandbreiten-Kachel), Kostenstand (z.B. "September 2025"), der
  MwSt-Satz (siehe unten), die Modulliste und zwei Freitexte, die nur im
  Ausdruck erscheinen: "Grundlagen" (oben, unter dem Titel) und
  "Bemerkungen am Schluss des Ausdrucks" (unter der Totalzeile, siehe
  "Ausdruck"). Dort steckt auch das Löschen der ganzen Schätzung.
- **Varianten** (z.B. "Mini"/"Maxi" desselben Projekts) über
  **"Duplizieren"** in der Liste — die Kopie bekommt eigene Zeilen-IDs,
  die Ausgangsvariante bleibt unverändert; Module, Zuordnungen und
  Durchgeh-Status werden mitkopiert.
- **Umbenennen**: in der Liste neben der Schätzung ("Umbenennen"), oder in
  den Kopfdaten über Titel und Projekt. Die Datei auf Nextcloud wird
  mitbenannt (`planeUmbenennen()`). Weil der Worker-Proxy nur
  GET/PUT/MKCOL/PROPFIND/DELETE durchlässt, geht das nicht per WebDAV-MOVE,
  sondern als "neue Datei schreiben, dann alte löschen" — in dieser
  Reihenfolge kann ein Abbruch mittendrin höchstens eine Kopie hinterlassen,
  niemals die Schätzung verlieren. Offline wird nicht umbenannt (Hinweis in
  der Statuszeile).

### Speichern

Wie bei Offerten/Finanzplanung: jede Änderung ist eine reine Funktion, die
sofort lokal (optimistisch, fürs UI) und seriell in einer Warteschlange auf
einen frisch vom Server geholten Stand angewendet wird. Zwei Besonderheiten
gegenüber der Finanzplanung:

- Der lokale Stand wird nach dem Schreiben **nicht** durch den Serverstand
  ersetzt. Hier tippt man vier Felder einer Zeile schnell hintereinander;
  der gerade geschriebene Stand basiert auf dem Serverstand von vorhin und
  würde die inzwischen erfassten Felder wieder wegwerfen.
- Vor jedem strukturellen Neuaufbau der Tabelle wird die **offene Eingabe
  übernommen** (`uebernimmOffeneEingabe()`): `change` feuert erst beim
  Verlassen eines Feldes, und wer einen Kennwert tippt und direkt daneben
  das Modul auswählt, löst damit einen Neuaufbau aus — ohne diesen Schritt
  wäre der getippte Wert beim Neuzeichnen wieder weg.
- Eine neu hinzugefügte Zeile wird **einmal vor** der Änderungsfunktion
  erzeugt, nicht darin — die Funktion läuft zweimal (lokal und auf dem
  Serverstand), und mit einem `uid()` im Innern bekäme die Zeile dort eine
  andere ID, womit alle späteren Feldänderungen sie auf dem Server nicht
  mehr fänden.

### Zu zweit an derselben Schätzung

Das geht. Weil jede Änderung auf einen frisch geholten Serverstand gelegt
wird, überschreiben sich zwei Personen nicht, solange sie an
**verschiedenen Zeilen** arbeiten — und das ist der Normalfall, eine
Kostenschätzung hat hunderte davon.

#### Live: was die andere Person tut, erscheint von selbst

Solange eine Schätzung offen und das Fenster sichtbar ist, schaut die App
regelmässig nach, ob sich auf Nextcloud etwas getan hat. Geladen
wird dabei nicht die Schätzung — eine Anfrage nach dem Ordnerinhalt
genügt, das sind ein paar hundert Bytes statt hunderter Kilobyte. Erst
wenn die Datei sich wirklich geändert hat, wird sie geholt.

**Wie oft gefragt wird, richtet sich danach, ob gerade etwas läuft**: alle
**3 Sekunden**, solange in den letzten zwei Minuten eine Änderung kam
(eigene oder fremde) — dann sitzt ihr typischerweise zu zweit daran und
geht sie durch, und 3 Sekunden fühlen sich praktisch sofort an. Ist es
still, fällt der Takt auf **15 Sekunden** zurück; eine Schätzung liegt oft
stundenlang offen, ohne dass jemand anders drin ist. Eine eigene Änderung
weckt den schnellen Takt sofort wieder — die Antwort der anderen Person
kommt meist genau dann.

Danach kommt es darauf an, **was** sich geändert hat:

- **Nur Häkchen und Fragezeichen**: diese Kästchen werden einzeln
  ausgetauscht, Tabelle und Bearbeitungsfenster bleiben unberührt. Das
  geänderte Kästchen blitzt kurz blau auf, damit man es in hunderten
  Zeilen überhaupt findet, und die Sync-Zeile sagt, was passiert ist —
  "Anna Beispiel hat eine Frage gestellt bei 211.5" — der Wortlaut der
  neuen Frage steht beim Überfahren des Fragezeichens. Bei mehreren
  Änderungen auf einmal steht die Zahl da ("7 Häkchen gesetzt"). Das
  funktioniert auch **mitten im Tippen**: der Fokus bleibt im Feld, der
  getippte Text bleibt stehen.
- **Alles andere** (eine neue Zeile, ein geänderter Betrag) braucht einen
  Neuaufbau der Tabelle, und der nimmt den Fokus mit. Tippt gerade jemand,
  wird er deshalb aufgeschoben, bis das Feld verlassen ist. Scrollposition
  und offenes Bearbeitungsfenster bleiben dabei erhalten, die Sync-Zeile
  meldet "Stand von Anna Beispiel übernommen · 14:12".

**Das eigene Häkchen geht dabei nie verloren.** Der Takt übernimmt einen
Serverstand nur, wenn seit dem Holen nichts Eigenes dazugekommen ist —
sonst wird er verworfen und der nächste Takt holt frisch. Ohne das
verschwand ein eben gesetztes Häkchen kurz wieder aus der Ansicht (auf dem
Server stand es), und wer dann nochmals klickte, nahm es damit auch dort
weg. Ein Klick aufs Kästchen bleibt ausserdem nie wortlos wirkungslos: ist
kein Anzeigename hinterlegt oder haben dort schon zwei andere abgehakt,
steht der Grund in der Sync-Zeile.

Im Hintergrund (anderer Tab, weggelegtes Gerät) wird nicht gefragt;
beim Zurückkehren einmal sofort. Ist das eigene Speichern gescheitert,
wird gar nicht erst nachgeladen — sonst überschriebe der Serverstand das,
was nur hier steht. Im Demomodus gibt es keinen Live-Takt: dort ist man
allein.

#### Wer sonst noch dran ist

Oben im Kopf der Schätzung steht das Kürzel jeder anderen Person, die
dieselbe Schätzung gerade offen hat (mit einem leise pulsierenden Punkt).
Es erscheint innerhalb von rund einer halben Minute und verschwindet von
selbst, wenn sich jemand gut eine Minute nicht mehr gemeldet hat — beim
Zurück zur Liste sofort.

Dahinter steckt eine eigene kleine Datei `_app_anwesenheit.json` im
Baukosten-Ordner (der Unterstrich hält sie aus der Liste der Schätzungen
heraus, wie beim BKP-Katalog). Jede Person trägt dort alle 30 Sekunden
ein, welche Schätzung sie offen hat. Das ist die einzige Stelle in allen
Apps, die im Hintergrund regelmässig schreibt — deshalb nur solange eine
Schätzung offen und das Fenster sichtbar ist, und nur ein paar hundert
Bytes. Geht das Schreiben schief, ist nichts verloren: der Eintrag
veraltet von selbst.

Was bleibt:

- **Dasselbe Feld gleichzeitig** — der Letzte gewinnt. Das betrifft vor
  allem den Kopfdaten-Dialog, der den ganzen Block auf einmal schreibt.
- **Ein kleines Verlustfenster** zwischen "Serverstand holen" und
  "schreiben": dort liegt kein Schloss und kein ETag. Speichern beide in
  derselben Sekunde, fällt eine Änderung weg. Ein `If-Match` würde das
  schliessen, bräuchte aber einen neuen Worker-Deploy — `worker.js` reicht
  weder `If-Match` hinein noch `ETag` heraus.
- **Ein paar Sekunden Verzögerung**: es bleibt ein Takt, kein Push.
  Nextcloud kann den Browser nicht von sich aus anstupsen. Unter ein bis
  zwei Sekunden brächte es ohnehin nichts — dort liegt schon der Weg
  Browser → Worker → Nextcloud und zurück.

---

## Modellviewer

3D-Modelle im Browser anschauen — intern als Vorschau, und vor allem für
**Kunden**, die dafür weder ein Programm noch einen Nextcloud-Zugang
brauchen. Gedacht ist das für Volumenstudien, Varianten und
Projektierungsstände: der Kunde bekommt einen Link und ein Passwort, dreht
das Modell am Handy oder am Rechner und kann einen Schnitt hindurchlegen.

Das Modul hat als einziges **zwei Seiten mit völlig verschiedenem Zugang**:

| Seite | Wer | Zugang |
|---|---|---|
| `modellviewer/` (`index.html`) | Büro | Nextcloud-Login wie alle anderen Module |
| `modellviewer/ansicht.html#<Kennung>` | Kunde | nur das Passwort der Nextcloud-Freigabe |

Die Kundenseite lädt bewusst **nicht** `shared/common.js`: kein
Einstellungen-Dialog, kein Demo-Band, keine Zugangsdaten im Spiel. Sie trägt
ausserdem `noindex, nofollow` — der Link ist zwar passwortgeschützt, aber
auch die blosse Existenz eines Kundenmodells geht Suchmaschinen nichts an.
Gemeinsam ist beiden Seiten nur der Viewer selbst (`viewer.js`, rendert und
bringt seine Bedienleiste mit) und `dateien.js` (Ordner lesen, Dateien mit
Fortschritt holen) — Vorschau und Kundenansicht sehen deshalb garantiert
gleich aus.

### Ein Modell für einen Kunden freigeben

1. Im Modul **"+ Modell hochladen"**: Titel, Projekt, optional eine
   Bemerkung ("Stand 14.11.2026"), dann die Dateien wählen. Es entsteht ein
   eigener Ordner `Buero/Admin/App/Modellviewer/<titel-als-ordnername>`.
   Danach öffnet sich der Dialog gleich wieder — der nächste Schritt ist die
   Freigabe, und die braucht den fertigen Ordner.
2. Optional ein **Passwort** und ein **"Gültig bis"**-Datum eintragen, dann
   auf **"Freigeben"**. Die App legt die Nextcloud-Freigabe auf diesen
   Ordner an (nur Leserecht) und zeigt den **Kundenlink** an (und das
   Passwort, falls eines gesetzt ist); beides lässt sich mit einem Klick
   kopieren.
3. Link und Passwort **getrennt** verschicken (Link per Mail, Passwort per
   Telefon/SMS) — dann ist ein weitergeleitetes Mail allein nutzlos.

**Wo das Passwort steht:** Nextcloud speichert Freigabepasswörter nur als
Hash und zeigt sie nie wieder an. Damit man es trotzdem nachschlagen kann,
merkt die App es in `Buero/Admin/App/Modellviewer/_passwoerter.json` — also
im Modulordner, eine Ebene **über** den Modellordnern und damit ausserhalb
jeder Freigabe. Ein Kunde kann diese Datei nicht sehen; wer euren
Nextcloud-Zugang hat, schon. Öffnet man ein freigegebenes Modell wieder,
stehen Link und Passwort direkt da.

**Das Passwort ist freiwillig.** Lässt man das Feld leer, entsteht eine
Freigabe ohne Passwort: der Kunde klickt den Link an und sieht das Modell
sofort, ohne Abfrage. Bequem — aber dann ist der Link selbst der Schlüssel,
und ein weitergeleitetes Mail genügt. Für alles, was ein Kunde nicht
herumzeigen soll, gehört ein Passwort dazu; das Ablaufdatum ist in beiden
Fällen ein sinnvoller zweiter Schutz. Die Liste und die Statuszeile sagen
jeweils, woran man ist ("Freigegeben OHNE Passwort …").

Gewürfelt wird nichts — das Passwort setzt ihr selbst. **Wie kurz oder
einfach es sein darf, entscheidet eure Nextcloud, nicht diese App**: die
Passwortrichtlinie (Verwaltung → Sicherheit) schreibt üblicherweise eine
Mindestlänge vor, und manche Installationen erzwingen für Links überhaupt
ein Passwort. Lehnt Nextcloud etwas ab, zeigt die App deren Wortlaut im
Klartext an — vom Browser aus lässt sich die Regel nicht umgehen.

**Ändern und zurücknehmen:**

- Das **Passwortfeld** lässt sich jederzeit überschreiben: sobald du das
  Feld verlässt, geht das neue Passwort an Nextcloud und wird gemerkt. Der
  Link bleibt derselbe, das alte Passwort gilt sofort nicht mehr. Leert man
  das Feld, fällt der Passwortschutz weg — das fragt vorher nach, damit es
  nicht aus Versehen passiert.
- Das **Datum** wirkt sofort, sobald es geändert wird (eigener Knopf
  unnötig).
- **"Prüfen"** öffnet Link und Passwort genau so, wie es ein Kunde täte —
  über den Proxy und den öffentlichen WebDAV-Pfad, ohne unseren Login. Das
  ist die einzige Probe, die wirklich etwas aussagt; alles andere im Modul
  läuft über den angemeldeten Zugang und kann klappen, während der
  Kundenweg scheitert. Geht etwas schief, steht die technische Kurzfassung
  dabei ("dav 401, webdav 404").
- **"Aufheben"** löscht die Freigabe in Nextcloud. Ein verschickter
  Kundenlink ist danach tot; das Modell selbst bleibt liegen.
- Ein **Modell löschen** nimmt Ordner, Freigabe und Passwortnotiz mit.

Modelle ohne Freigabe stehen in der Liste mit dem Hinweis "noch nicht
freigegeben" — sonst verschickt man einen Link ins Leere.

**Von Hand geht es weiterhin:** Wer die Freigabe lieber in Nextcloud anlegt
(Teilen → "Link teilen" → beim Link ⋯ → Passwortschutz), fügt den Link
einfach ins Feld "Kennung der Freigabe" ein — das Feld nimmt die ganze
Adresse entgegen und zieht sich die Kennung selbst heraus. Das Passwort
kennt die App dann nicht und zeigt es auch nicht an.

### Warum ein Freigabelink und nicht unser Login

Die Kundenseite muss ohne unsere Zugangsdaten auskommen, und im Repo (es ist
öffentlich) darf nichts Geheimes stehen. Nextcloud kann eine
passwortgeschützte Freigabe per WebDAV ausliefern, wenn man die **Kennung
als Benutzernamen und das Freigabepasswort als Passwort** schickt — ohne
dass irgendwo Zugangsdaten hinterlegt werden müssten.

Die Kundenseite probiert **immer zuerst ohne Passwort** und fragt nur dann
danach, wenn die Freigabe eines verlangt. Eine Abfrage auf Verdacht wäre für
den Kunden eine unnötige Hürde.

**Wenn es klemmt**, unterscheidet die Seite drei Fälle, statt pauschal
"Passwort falsch" zu sagen:

- **Kennung unbekannt**: unter `s/<Kennung>` liegt keine Freigabe (geprüft
  ohne Zugangsdaten, zählt also nicht als Anmeldeversuch) → "Dieser Link ist
  nicht mehr gültig". Das ist der häufigste Fall: im Feld steht etwas
  anderes als die echte Kennung aus dem Freigabelink.
- **Nextcloud bremst**: nach mehreren Fehlversuchen antwortet der Server mit
  `MaxDelayReached` → "Bitte in ein paar Minuten nochmals". Wichtig: gezählt
  wird dabei die Adresse des **Worker-Proxys**, nicht die des Kunden — ein
  paar falsche Versuche bremsen also kurzzeitig alle.
- **Passwort falsch**: die Kennung gibt es, die Zugangsdaten werden
  abgelehnt.

Welcher Pfad dafür zuständig ist, hängt von der Nextcloud-Version ab.
Probiert werden deshalb der Reihe nach `public.php/dav/files/<Kennung>/`,
`public.php/webdav/` und `remote.php/dav/public-files/<Kennung>/` — und zwar
**auch nach einem 401**: `public.php` ist ein Front-Controller und
beantwortet einen Pfad, den es nicht kennt, durchaus mit 401 statt 404. Wer
dort abbricht, hält einen fehlenden Endpunkt für ein falsches Passwort.
"Passwort stimmt nicht" erscheint erst, wenn irgendein Weg mit 401 ablehnt
und die übrigen nur "gibt es nicht" sagen.

Die Alternative wäre gewesen, dem Cloudflare-Worker ein eigenes
Nextcloud-App-Passwort zu geben und ihn das Passwort prüfen zu lassen. Das
hätte kürzere Links ergeben, aber: App-Passwörter lassen sich in Nextcloud
**nicht** auf einen Ordner einschränken — ein Fehler im Worker wäre ein
Vollzugriff auf die ganze Nextcloud gewesen. So ist im schlimmsten Fall
genau ein Modellordner betroffen.

Das weicht bewusst von der Regel "kein öffentlicher Freigabelink mehr" ab
(siehe Abschnitt "Auswertung"): dort stand ein Token **im Repo** und schützte
gar nichts. Hier steht die Kennung nur im Link an den Kunden, und ohne das
Passwort nützt sie nichts.

Das Passwort tippt der Kunde einmal ein; es bleibt nur im `sessionStorage`
dieses Tabs (ein Neuladen fragt nicht nochmals, ein neuer Besuch schon) und
wird nirgends gespeichert.

### Freigaben anlegen braucht die neue Worker-Fassung

Angelegt und geändert werden die Freigaben über Nextclouds
**OCS-Schnittstelle** (`ocs/v2.php/apps/files_sharing/api/v1/shares`) — die
einzige Stelle im ganzen Repo, die nicht WebDAV spricht. Dafür muss der
Worker-Proxy zwei Dinge mehr durchlassen als früher: die Methode **POST**
und den Header **`OCS-APIRequest`** (ohne den lehnt Nextcloud jeden
OCS-Aufruf als CSRF-Versuch ab). Beides steht seit November 2026 in
`worker.js`.

Läuft noch die alte Fassung, sagt das Modul es im Klartext ("Dazu fehlt dem
Worker-Proxy noch die neue Fassung…") und man kann die Freigabe weiterhin
von Hand in Nextcloud anlegen. **Das Ansehen eines Modells ist davon nicht
betroffen** — die Kundenseite liest nur, und das konnte der Worker schon
immer.

### Dateiformate

- **`.glb` ist der empfohlene Weg**: eine einzige Datei, Material und
  Texturen eingebacken, und mit Draco-Komprimierung oft ein Bruchteil der
  Grösse. Fast jedes CAD exportiert es.
- **`.gltf`** (die Variante mit `.bin` und Texturen daneben) und
  **`.obj` + `.mtl` + Texturen** gehen ebenfalls — dann müssen beim
  Hochladen **alle** zugehörigen Dateien mit ausgewählt werden. Sie dürfen
  auch in Unterordnern liegen (OBJ-Exporte legen Texturen gern in
  `textures/`); gesucht wird nach Dateinamen, nicht nach Pfad.
- **`.ifc`** geht seit Dezember 2026 auch — aber anders: das IFC wird beim
  Hochladen **im Browser des Büros in ein `.glb` umgewandelt** (web-ifc,
  WebAssembly, liegt als Kopie im Repo) und nur das `.glb` landet im
  Modellordner. Die IFC-Datei selbst wird nie hochgeladen — die Freigabe
  teilt den ganzen Ordner, und einem Kunden gibt man selten das volle
  Fachmodell. Was ankommt: die Geometrie und die Oberflächenfarben aus den
  IFC-Stilen, je Farbe ein Mesh. Verloren gehen Bauteilnamen, Geschosse und
  Eigenschaften (für die Kundenansicht unnötig), Texturen hat ein IFC
  ohnehin keine. Der Fortschritt steht im Dialog; grosse Modelle brauchen
  Zeit und Speicher (Richtwert: 50 MB rund eine halbe Minute). Das Häkchen
  „Z-Achse oben" wird dabei abgeräumt — web-ifc liefert schon Y-oben.
- Nicht unterstützt: RVT, SKP, DWG. Solche Modelle müssen vorher
  exportiert werden.

### Z-Achse oben

Viele CAD-Programme (Rhino, ArchiCAD und andere) exportieren mit **Z nach
oben**, glTF ist dagegen auf Y festgelegt. Beim Hochladen gibt es deshalb
den Schalter "Z-Achse zeigt nach oben". Automatisch **geraten** wird das
bewusst nicht: an den blossen Abmessungen sind ein hohes Haus und ein
liegender Baukörper nicht zu unterscheiden, und ein falsch gedrehtes Modell
beim Kunden ist peinlicher als ein Häkchen beim Hochladen. Liegt das Modell
in der Vorschau falsch, Häkchen umstellen und neu speichern.

### Bedienung

- **Drehen** mit einem Finger bzw. der linken Maustaste, **Verschieben** mit
  zwei Fingern bzw. der rechten Maustaste, **Zoomen** mit Zwei-Finger-Geste
  bzw. Mausrad.
- **Ansichten**: "Alles" rückt das ganze Modell ins Bild; Axo, Vorne,
  Hinten, Links, Rechts, Oben springen auf feste Richtungen.
- **Perspektive / Parallel**: schaltet zwischen perspektivischer und
  Parallelprojektion um — Letztere ist das, was Architekten als Axonometrie
  gewohnt sind (keine Fluchten, Höhen bleiben vergleichbar).
- **Boden** blendet Bodenraster und Schlagschatten weg, **Sonne** klappt
  die Zeile für Sonnenstand und Helligkeit auf (siehe unten),
  **Drahtgitter** zeigt die Maschen, **Bild** speichert das aktuelle Bild
  als PNG (mitsamt dem Hintergrundverlauf), **Vollbild** nutzt den ganzen
  Bildschirm.
- Hervorgehoben ist ein Knopf immer dann, wenn er **nicht** im Normalzustand
  steht; was der nächste Klick tut, steht im Tooltip.

### Schnitt

X, Y oder Z legt eine Schnittebene quer zu dieser Achse mitten durchs
Modell. Verschieben geht auf drei Arten: die eingeblendete Schnittfläche
direkt im Bild ziehen, den Schieber benutzen oder (am Rechner) mit den
Pfeiltasten fein nachjustieren. "⇄" dreht um, welche Hälfte stehen bleibt,
"✕" nimmt den Schnitt wieder weg; ein zweiter Klick auf dieselbe Achse tut
dasselbe.

- Es gibt bewusst **eine** Schnittebene, und sie steht immer senkrecht zu
  einer Achse. Frei gekippte Schnitte wären am Handy kaum zu bedienen und
  für "zeig mir mal das Erdgeschoss" nicht nötig — ein waagrechter Schnitt
  (Y) ist genau der Grundriss.
- Der Schnitt gilt auch für den **Schlagschatten**: ohne das würfe ein
  halbiertes Haus weiter den Schatten des ganzen Baukörpers.
- Zieht man direkt im Bild, braucht es eine erkennbare Bildschirmrichtung
  der Achse — blickt man genau entlang der Schnittachse, passiert beim
  Ziehen nichts, dann hilft der Schieber.
- **Die Schnittfläche wird nicht gefüllt**: man schaut durch die Wand in den
  hohlen Baukörper, statt auf eine farbige Schnittfläche wie in einer
  Werkplanung. Das ist eine bewusste Grenze (siehe "Bekannte Grenzen").

### Sonnenstand und Helligkeit

Der Knopf **Sonne** klappt eine zweite Zeile auf; sie gilt in der Vorschau
wie in der Kundenansicht.

- **Datum** und **Uhrzeit** (Schieber über den ganzen Tag) setzen den
  **echten Sonnenstand über Zürich** — Höhe und Richtung werden nach dem
  Verfahren der NOAA gerechnet, inklusive Sommerzeit. Rechts steht, wie hoch
  die Sonne gerade steht; nachts "unter dem Horizont", dann wirft sie weder
  Licht noch Schatten. Der Ort ist fest Zürich (47.3769° N, 8.5417° O):
  innerhalb der Schweiz macht der Unterschied beim Sonnenstand weniger aus
  als eine halbe Stunde Uhrzeit.
- **Stärke** regelt, wie kräftig die Sonne scheint.
- **Aufhellung** regelt die Helligkeit **dort, wo keine Sonne hinkommt** —
  Schlagschatten und vor allem Innenräume. Ein Schatten wird nicht heller,
  indem man die Sonne dreht, sondern indem das übrige Licht (Himmel)
  zulegt. Steht sie hoch, wirkt das Bild flacher; steht sie tief, wird der
  Kontrast hart.
- Die Einstellungen gelten für die laufende Sitzung und werden nicht in
  `modell.json` gespeichert. Beim Öffnen steht die Sonne auf **21. Juni,
  15 Uhr** — ein festes Datum statt "heute", damit ein Modell im Dezember
  nicht im Streiflicht aufgeht.

Damit das stimmt, muss klar sein, wo Norden liegt: in der Szene ist **oben
+Y, Osten +X und Norden −Z**. Das passt zu beiden Wegen, auf denen ein
Modell hereinkommt — glTF ist auf Y-oben festgelegt (vorne ist dort −Z), und
ein Z-oben-Export wird um 90° gekippt, wodurch das in Schweizer Plänen nach
Norden zeigende +Y zu −Z wird. Ein verdreht exportiertes Modell bekommt
entsprechend eine verdrehte Sonne; gedreht wird es im CAD, nicht hier.

### Renderqualität

Die Beleuchtung kommt aus einer gerechneten Innenraum-Umgebung
(`RoomEnvironment`) plus einem Himmelslicht; die Sonne liefert Richtung und
Schlagschatten. Dazu ACES-Tonemapping und sRGB-Ausgabe, weiche Schatten und
ein Bodenschatten ohne sichtbaren Boden.

Das **Himmelslicht** steht seit November 2026 deutlich heller (1.28 statt
0.35) und hängt am Schieber "Aufhellung". Grund: die gerechnete Umgebung
wirkt nur auf Standardmaterial, also auf glTF-Modelle. Ein **OBJ mit
`.mtl`** bekommt von three.js Phong-Material und sieht von ihr nichts — dort
hing alles Licht ausserhalb der Sonne am Himmelslicht, und Innenräume waren
praktisch schwarz (gemessen: Grauwert 37 von 255, neu 90).

Alle Materialien werden beidseitig gerendert (`DoubleSide`). Viele
CAD-Exporte haben nach aussen gedrehte Einzelflächen, ohne das fehlen im
Modell scheinbar ganze Wände.

Beim OBJ-Weg wartet der Viewer, bis auch die Texturen aus der `.mtl`-Datei
geladen sind, bevor er das Modell zeigt — sonst erscheint es einen Moment
lang schwarz (zugewiesener, aber noch leerer Bildspeicher).

### three.js liegt im Repo

Der Viewer benutzt [three.js](https://threejs.org/) (MIT). Die Bibliothek
liegt als Kopie unter `modellviewer/vendor/` statt an einem CDN: die Apps
haben keinen Build-Schritt, sollen offline laufen und — das ist bei der
Kundenansicht der wichtigste Punkt — beim Öffnen eines Modells nichts an
fremde Server melden. Welche Dateien von wo stammen und wie man die Version
hochzieht, steht in `modellviewer/vendor/HERKUNFT.md`; die Lizenztexte
liegen daneben. Aufgelöst werden die Importe ohne Build-Schritt über eine
Import-Map in beiden HTML-Dateien.

### Ablage auf Nextcloud

Ein **Ordner je Modell** unter `Buero/Admin/App/Modellviewer` — nicht eine
Datei je Modell wie sonst, weil die Freigabe genau auf diesen Ordner zeigt:
so sieht ein Kunde ausschliesslich sein eigenes Modell. Darin liegen die
Modelldatei(en) und eine `modell.json`:

```json
{
  "titel": "Wohnhaus Müller, Vorprojekt",
  "projekt": "Wohnhaus Müller",
  "beschreibung": "Stand 14.11.2026",
  "hauptdatei": "haus.glb",
  "zUp": false,
  "token": "XyZ987abc",
  "bueroName": "...",
  "hochgeladen": "2026-11-14",
  "von": "Jonas"
}
```

`bueroName` steht hier mit drin, weil die zentrale `config.json` Login
verlangt — der Kunde könnte sie gar nicht lesen, soll aber sehen, von wem
das Modell kommt. Fehlt die `modell.json` ganz (Modell von Hand auf die
Nextcloud gelegt), funktioniert beides trotzdem: Liste und Kundenansicht
nehmen dann einfach die einzige Modelldatei im Ordner, und liegen mehrere
darin, fragt die Kundenansicht nach.

Ein Modell löschen entfernt den ganzen Ordner (und damit auch dessen
Freigabe). Hochladen in ein bestehendes Modell geht ebenfalls: einfach beim
Bearbeiten weitere Dateien wählen — gleiche Dateinamen werden überschrieben,
der Kundenlink bleibt derselbe.

### Im Demomodus

Ohne Login liegt ein kleines Beispielmodell bereit ("Dachausbau Lindenweg,
Volumenstudie"). Es steht als `.gltf` mit eingebetteter Geometrie direkt in
`demo/seed.json` — eine reine Textdatei, wie alle Demodaten. Einen
Kundenlink gibt es dafür nicht: der bräuchte eine echte Nextcloud-Freigabe.

---

## Bekannte Grenzen

- **Kein Konflikt-Schutz bei Gleichzeitigkeit**: Falls dieselbe Person eine
  App auf zwei Geräten gleichzeitig nutzt, kann beim Sync ein Eintrag
  verloren gehen (read-modify-write ohne Locking). Bei normalem Gebrauch (ein
  Gerät) ist das kein Thema. Ausnahmen: die Adressliste hat eine einfache
  Konflikt-Erkennung pro Kontakt eingebaut (siehe Abschnitt "Adressliste"),
  die Offerten mergen beim Speichern pro Feld (siehe Abschnitt "Offerten"),
  und die Pendenzen mergen ihre gemeinsame Liste pro Eintrag (siehe
  Abschnitt "Pendenzen").
- Läuft die Zeiterfassung über Stunden im Hintergrund/Tab geschlossen, wird
  der Zähler beim nächsten Öffnen korrekt weitergerechnet (kein
  Datenverlust), aber es gibt keine Push-Erinnerung, falls vergessen wird,
  auf Stop zu klicken.
- **Modellgrösse**: der Worker-Proxy puffert jede Antwort komplett im
  Speicher, bevor er sie weiterreicht — sehr grosse Modelle scheitern
  deshalb nicht am Browser, sondern am Proxy. Richtwert: bis etwa 100 MB
  geht, angenehm sind unter 30 MB. Ein `.glb` mit Draco-Komprimierung ist
  fast immer um ein Vielfaches kleiner als dasselbe Modell als OBJ; wer an
  die Grenze stösst, sollte dort ansetzen (und nicht Dreiecke zählen, die
  Grafikkarte stört das weniger als die Leitung).
- **Keine gefüllten Schnittflächen**: Ein Schnitt im Modellviewer zeigt den
  Baukörper hohl, nicht mit farbig gefüllter Schnittfläche wie eine
  Werkplanung. Das sauber zu machen (Stencil-Verfahren pro Material) ist bei
  beliebigen CAD-Exporten fehleranfällig — für "zeig mir das Erdgeschoss"
  reicht der offene Schnitt.
- **Freigabepasswörter liegen im Klartext** in
  `Buero/Admin/App/Modellviewer/_passwoerter.json`. Anders geht es nicht,
  wenn man sie nachschlagen können will — Nextcloud selbst gibt sie nie
  wieder heraus. Die Datei liegt ausserhalb jeder Freigabe, ist also nur mit
  eurem Nextcloud-Zugang lesbar, und es sind Passwörter zum Anschauen eines
  Modells, keine Konto-Passwörter.
- **Kein Messen, keine Anmerkungen im Modell**: der Viewer zeigt, er
  dokumentiert nicht. Masse gehören in den Plan, Rückmeldungen ins Protokoll.
- **App-Icons**: liegen unter `icons/home-*.png`, `icons/zeiterfassung-*.png`,
  `icons/quittung-*.png`, `icons/wettbewerb-*.png`, `icons/offerten-*.png`,
  `icons/adressliste-*.png`, `icons/pendenzen-*.png`, `icons/protokoll-*.png`,
  `icons/timeline-*.png`, `icons/finanzplanung-*.png`, `icons/abschreibungen-*.png`,
  `icons/baukosten-*.png`, `icons/modellviewer-*.png` (je 192px + 512px PNG).
  Zum Ändern einfach unter denselben Dateinamen ersetzen — keine
  Code-/Manifest-Änderung nötig.

## Lokal testen

```bash
python3 -m http.server 8080
# im Browser: http://localhost:8080 (Startseite)
# bzw. http://localhost:8080/zeiterfassung/, /quittung/, /wettbewerbsprogramme/,
# /offerten/, /adressliste/, /pendenzen/, /protokoll/, /timeline/,
# /finanzplanung/, /abschreibungen/, /baukosten/, /modellviewer/
```

## Auf GitHub veröffentlichen (GitHub Pages)

```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/<dein-user>/zeiterfassung.git
git push -u origin main
```

Danach im Repository unter **Settings → Pages**:
- Source: "Deploy from a branch"
- Branch: `main`, Ordner `/ (root)`

Nach 1–2 Minuten erreichbar unter `https://<dein-user>.github.io/zeiterfassung/`.

**Als eigene Apps installieren:** Auf dem Handy die gewünschte Unterseite
öffnen (`.../zeiterfassung/`, `.../quittung/` oder
`.../wettbewerbsprogramme/`) und dort "Zum Home-Bildschirm hinzufügen" —
jede landet als eigenes Icon mit eigenem Namen. Die Startseite
(`.../` ohne Unterordner) lässt sich zusätzlich/alternativ als
Kachel-Menü installieren.

**Falls vorher schon die alte (kombinierte) Version installiert war:** Das
bestehende Homescreen-Icon zeigt nach diesem Update auf die neue Startseite
statt direkt auf die Zeiterfassung, da Root jetzt der Launcher ist — altes
Icon löschen und die gewünschten Apps wie oben neu hinzufügen.
