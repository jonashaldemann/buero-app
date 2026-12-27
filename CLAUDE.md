# Hinweise für Claude Code in diesem Repo

Büro-Apps für ein Architekturbüro — zwölf kleine statische PWAs ohne
Build-Schritt, gehostet auf GitHub Pages (Branch `main`). Was die
Apps jeweils tun, steht ausführlich in `README.md` — diese Datei hier ist
bewusst kein Duplikat davon, sondern hält fest, **wie** wir zusammenarbeiten
und ein paar Architektur-Eckpunkte, die man sonst erst mühsam zusammensuchen
müsste.

**Diese Datei aktuell halten**: Sobald sich etwas Wichtiges ändert (neue
Architektur-Entscheidung, neue/geänderte Konvention im Arbeitsablauf, ein
Punkt aus "Bekannte offene Ideen" wird umgesetzt oder verworfen o.Ä.), diese
Datei im selben Zug anpassen — nicht erst auf Nachfrage warten.

## Arbeitsablauf mit dem Nutzer

- Der Nutzer sammelt Wünsche/Bugs auf Deutsch in einer **untracked**
  Scratch-Datei `.temp/claude_todos.txt` (seit Dezember 2026 dort; vorher
  lag sie im Repo-Root, und davor war sie versehentlich versioniert -- sie
  enthält Prompts mit Projekt- und Programmnamen; `.temp/` ist von
  `.gitignore` erfasst) und sagt dann sinngemäss "Nächste Todos?" / "geh
  die Todos durch" / "schau dir claude_todos an".
- Jedes Todo wird umgesetzt **und per Playwright getestet**, bevor es als
  erledigt gilt (siehe Testvorgehen unten).
- **ECHTE DATEIEN SIND TABU** (November 2026, nachdem eine Kostenschätzung
  auf Nextcloud abgeschnitten wurde): Es wird NIE an einer bestehenden
  Datei des Nutzers herumprobiert -- weder auf Nextcloud noch in `.temp/`.
  Zum Testen immer eine EIGENE, unabhängige Datei anlegen (Demomodus oder
  eine nachgestellte Nextcloud über `page.route`), nie die des Nutzers
  öffnen, speichern, umbenennen oder löschen. Der Nutzer arbeitet in diesen
  Dateien, oft gleichzeitig.
- Nach erfolgreicher Umsetzung: `README.md` aktualisieren (es ist die
  einzige Quelle der Wahrheit für Nutzerverhalten, immer aktuell halten),
  in `claude_todos.txt` die erledigten Zeilen entfernen (bei einem
  mehrzeiligen Todo reicht es, Zeile für Zeile zu streichen sobald sie
  erledigt ist — nicht erst am Schluss die ganze Datei leeren; ein
  "Später:"-Abschnitt sowie noch offene Zeilen bleiben dabei unverändert
  stehen), dann committen.
- **Grössere Aufträge kommen als Prompt von Claude Chat** in einem Ordner
  unter `Claude outputs/` (untracked über `.git/info/exclude`): eine
  `*_Prompt.md` plus Zielbilder und Referenz-HTML. Der Nutzer sagt dann
  sinngemäss "schau dir den Prompt für X an". Die Vorlagen enthalten oft
  echte Projektnamen und Beträge -- nichts davon ins Repo. **Sobald ein
  Prompt umgesetzt und committet ist, wird sein Ordner samt Bildern
  gelöscht** (Dezember 2026, ausdrücklich so gewünscht) -- nicht liegen
  lassen und nicht nachfragen. Was in `Claude outputs/` liegt, ist damit
  immer offen.
- **Gearbeitet wird auf `main`** (Stand November 2026, ausdrücklich so
  gewünscht) — ein anderer Branch nur, wenn der Nutzer ihn in genau diesem
  Auftrag verlangt. `development` existiert weiterhin, liegt aber brach.
- **Pushen macht der Nutzer selbst** (seit November 2026, ausdrücklich so
  gewünscht — von Hand geht es schneller): also committen und fertig, nicht
  pushen und auch nicht danach fragen. Nur wenn der Nutzer in genau dieser
  Runde "push mal"/"ja" sagt, wird gepusht — eine frühere Zustimmung gilt
  nicht automatisch für die nächste.
- Commits: neue Commits statt amend, Message auf Deutsch, endet mit
  `Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>`.
- Bei grösseren, riskanten Umbauten (z.B. die Nextcloud-Ordner-Reorg) lohnt
  sich vorher ein Plan, den der Nutzer absegnet, statt direkt loszulegen.
- Bei offenen/konzeptionellen Fragen (z.B. "sollen wir Google Calendar
  syncen?") erst eine kurze Einschätzung mit Haupt-Trade-off geben und auf
  Zustimmung warten, nicht direkt implementieren.

## Testvorgehen

- Lokaler Server: `python3 -m http.server <port> --directory <repo-root>`,
  danach über Playwright ansteuern (Skripte im Scratchpad-Verzeichnis dieser
  Session ablegen, nicht im Repo).
- `browser.newContext({ serviceWorkers: "block" })`, damit der echte Service
  Worker beim Testen nicht dazwischenfunkt.
- Alle Nextcloud/Worker-Calls über `page.route("**://zeit-proxy.haldejonas.workers.dev/**", ...)`
  mocken (inkl. `Buero/.../App/config.json` und `.../App/projekte.txt`,
  siehe unten).
- Vor jedem Testlauf `node --check <datei>.js` auf alle geänderten
  JS-Dateien. Für die ES-Module in `modellviewer/` stattdessen
  `node --input-type=module --check < <datei>.js` -- `node --check` kennt
  `import` nicht und meldet dort immer einen Fehler.
- **3D-Viewer testen**: Chromium braucht `args: ["--enable-unsafe-swiftshader"]`,
  sonst gibt es kein WebGL. Geprüft wird nicht per Screenshot-Vergleich,
  sondern mit `gl.readPixels()` über die ganze Leinwand: DECKENDE Pixel
  (Alpha > 200) sind das Modell, teildeckende das Raster (0.55) und die
  eingeblendete Schnittfläche (0.1) -- mit einer Schwelle von 10 misst man
  die mit und sieht den Schnitt nicht mehr. Für HELLIGKEIT taugt der
  Mittelwert nicht: das Demomodell ist fast weiss und liegt im oberen,
  flachen Teil der ACES-Kurve, da bewegt selbst die ganze Sonne nur ein paar
  Stufen. Perzentile über die deckenden Pixel nehmen (p25 = Innenraum und
  Schattenseite, p90 = besonnte Flächen) und für Innenraum-Fragen ein
  eigenes OBJ+MTL-Testmodell bauen -- die Phong-Materialien sind genau der
  dunkle Fall. Damit lässt sich exakt prüfen,
  dass ein Schnitt am Rand das Modell auf 0 bringt und "umkehren" es
  zurückholt. Texturen sind erst nach `warteAufBeidateien()` da (siehe
  unten) -- misst man zu früh, ist das Modell schwarz.
- **Nach JEDER Änderung an ausgelieferten Dateien `node version.mjs <modul>`
  laufen lassen** (mehrere Module als Liste, `--alle` nach einer Änderung an
  `shared/common.js` oder `css/style.css`). Das Skript zählt den CACHE_NAME
  des Service Workers hoch UND stempelt dieselbe Nummer als `?v=` auf jede
  eigene `.js`/`.css`-Adresse in den HTML-Dateien des Moduls. Von Hand
  bumpen ist damit erledigt -- beides muss zusammenpassen, siehe den
  Eckpunkt zum HTTP-Cache unten.
- Server danach beenden: `lsof -ti:<port> -sTCP:LISTEN | xargs -r kill`.
- **Echte Büro-Daten zum Testen liegen in `.temp/`** (von `.gitignore`
  erfasst, gehören NIE ins Repo): der Export der Preisliste und echte
  Projektdateien. Gegen die lässt sich wirklichkeitsnah testen -- über
  `page.route` als Nextcloud-Antwort ausliefern. Die Norm
  `_vorlage_bkp_katalog.json` liegt nicht dabei; für einen Lauf mit vollständigem
  Katalog lässt sie sich aus den BKP-Knoten des Preislisten-Baums nachbilden
  (923 Nummern gegenüber 920 der Norm). **Weder KUNDEN- und PROJEKTNAMEN noch
  die Namen der benutzten FREMDPROGRAMME gehören ins Repo** -- nicht in den
  Code, nicht in Kommentare, nicht in README oder CLAUDE.md, nicht in
  Commit-Meldungen. Ein Dateiname wie der einer echten Projektdatei verrät
  schon genug. Die Preisdatenbank heisst im Code und in der Oberfläche
  darum schlicht **Preisliste**.

## Architektur-Eckpunkte

Die Eckpunkte, die nur EIN Modul betreffen, stehen in dessen eigener
`CLAUDE.md` -- sie wird geladen, sobald Claude mit Dateien in jenem Ordner
arbeitet, und kostet sonst nichts: `baukosten/CLAUDE.md`,
`modellviewer/CLAUDE.md`, `quittung/CLAUDE.md`, `pendenzen/CLAUDE.md`,
`protokoll/CLAUDE.md`, `finanzplanung/CLAUDE.md`, `adressliste/CLAUDE.md`,
`timeline/CLAUDE.md`, `abschreibungen/CLAUDE.md`.
**Neue modulspezifische Eckpunkte gehören dorthin, nicht hierher** -- hier
steht nur, was für mehrere Module zugleich gilt.

- **Module**: `zeiterfassung/`, `quittung/`, `wettbewerbsprogramme/`,
  `offerten/`, `adressliste/`, `pendenzen/`, `protokoll/`, `timeline/`
  (hiess früher "Zeitplanung"/`zeitplanung/` — unter der alten Adresse liegt
  bewusst ein Redirect-Stub, damit alte Lesezeichen/Home-Icons nicht ins
  Leere laufen), `finanzplanung/` (Liquiditätsplanung pro Kalenderjahr, ein
  File pro Jahr statt einer gemeinsamen Datei — siehe README),
  `abschreibungen/` (Abschreibungstabelle für Bürogeräte und Mobiliar,
  eine Datei, nie unter CHF 1.00 -- siehe README),
  `baukosten/` (Kostenschätzung nach BKP, ein File pro Schätzung; der
  BKP-Katalog ist für alle Schätzungen gleich und liegt auf Nextcloud,
  siehe unten -- die Datei enthält nur das tatsächlich Erfasste),
  `modellviewer/` (3D-Modelle für Kunden, ein ORDNER pro Modell).
- **`demoFetch()` kennt Unterordner** (seit dem Modellviewer, der pro Modell
  einen Ordner anlegt): PROPFIND liefert im Demomodus jetzt auch
  Collections und `getcontentlength`. Die übrigen Module filtern ihre
  Ordnerlisten nach Endung und merken davon nichts -- gegen eine echte
  Nextcloud bekamen sie Unterordner ohnehin schon immer zu sehen.
- **Umbenennen auf Nextcloud**: der Worker-Proxy lässt nur
  GET/PUT/MKCOL/PROPFIND/DELETE durch (kein MOVE, kein Destination-Header).
  Eine Datei umbenennen heisst deshalb überall: erst die neue schreiben,
  dann die alte löschen (`planeUmbenennen()` in `baukosten/app.js`) — in
  dieser Reihenfolge, damit ein Abbruch höchstens eine Kopie hinterlässt.
- **Kein öffentlicher Freigabelink mehr**: ALLE Module (seit neuem auch
  `zeiterfassung/dashboard/`, die Auswertung) lesen und schreiben
  ausschliesslich über den angemeldeten Zugang. Die Auswertung war die
  letzte Ausnahme und hatte einen Share-Token im öffentlichen Repo stehen.
  Falls je wieder ein Freigabelink erwogen wird: nicht ins Repo.
- **Demomodus**: ohne gespeicherte Zugangsdaten antwortet statt des
  Worker-Proxys eine Attrappe (`demoFetch()` in `shared/common.js`, Daten
  aus `demo/seed.json`), Änderungen landen im `localStorage`. Der
  Einstiegspunkt sitzt bewusst auf Höhe von `proxyFetch()` — kein Modul
  kennt den Demomodus, alle zwölf funktionieren unverändert. `isConfigured()`
  ist deshalb im Demomodus `true`. Siehe README. EINZIGE Ausnahme:
  `zeigeFreigabe()` in `modellviewer/app.js` fragt `istDemo()` ab und
  blendet das Freigeben aus -- eine Nextcloud-Freigabe lässt sich nicht
  nachbilden, und ein Fehlerdialog wäre dort die schlechtere Antwort.
- **Dialoge sind nur auf dem HANDY ein Bottom-Sheet** (`.overlay`/`.sheet`
  in `css/style.css`, Dezember 2026 gemeldet: "einige kleben ganz unten oder
  rutschen halb unten raus"): `align-items: flex-end` plus eckige untere
  Ecken sind für den Daumen gedacht -- auf einem hohen Bildschirm klebt ein
  kurzer Dialog damit auf der Unterkante und sieht aus, als rutsche er
  heraus. Nachgemessen über alle Module: 32 von 33 Overlays endeten exakt
  auf der Unterkante. Ab `min-width: 700px` stehen sie deshalb mittig,
  rundum abgerundet, `max-height: calc(100vh - 48px)` und mit `margin: 24px`.
  Wer ein neues Overlay baut, braucht dafür NICHTS zu tun -- es muss nur
  `.overlay` > `.sheet` sein. Lokale Sonderfälle (das Druckfenster in
  `baukosten/`, die Vollbild-Vorschau im `modellviewer/`) überschreiben das
  weiterhin per ID.
- **Gemeinsamer Code**: `shared/common.js` (Nextcloud-Login/WebDAV,
  Einstellungen-Dialog, zentrale Konfiguration, Service-Worker-Registrierung
  mit Auto-Update). `localStorage` ist Origin-weit gültig — einmal
  eingeloggt gilt es in allen Modulen.
- **Startseite = Launcher + Desktop-Übersicht** (Dezember 2026, `start.js`
  im Root): ab 1024 px Breite kommen Karten dazu (Stunden, Zähler,
  Pendenzen, Demnächst, Zuletzt bearbeitet), darunter bleibt alles wie
  vorher und es wird NICHTS davon geladen. Drei Dinge daran betreffen
  andere Module:
  - `zeiterfassung/zeit-core.js` ist der aus `app.js` herausgelöste Kern
    (Zustand, `handleButton()`, CSV, `trySync()`), OHNE DOM -- die
    Oberfläche hängt sich über `zeitHooks` an. Startseite und Zeiterfassung
    laden dieselbe Datei; wer den Zähler ändert, ändert ihn für beide. Beide
    Service Worker führen die Datei. Alles, was `trySync()` braucht, muss
    IM Kern stehen (gemerkt an `projectLabel()`: in `app.js` zurückgelassen
    war es auf der Startseite ein ReferenceError, und die CSV wurde nie
    geschrieben).
  - `meineMitarbeiterin()` in `common.js`: Anzeigename ⚙ gegen
    `mitarbeitende[].name` -- der einzige Ort, der den freien Anzeigenamen
    auf einen Kürzel-Key abbildet. Im Demomodus die erste Person.
  - `?datei=<name>` öffnet in `baukosten/`, `offerten/`, `protokoll/` die
    Datei direkt (`oeffneAusAdresse()`), `?zeitraum=` wählt in der
    Auswertung den Zeitraum vor.
  Bewusst KEIN Soll und kein Saldo in der Stundenkarte (ausdrücklich so
  gewünscht) -- nur Ist-Zeit.
- **CORS-Proxy**: `worker.js` (separat auf Cloudflare deployt, kein Teil des
  Repo-Builds) reicht Requests an die Nextcloud durch. `PROXY_URL` in
  `shared/common.js` zeigt darauf.
- **Nextcloud-Ordnerstruktur**: alle Modul-Daten zentral unter
  `Buero/Admin/App/<Modul>` (`appModuleFolderPath()` in `shared/common.js`).
  Ausnahme: die eigentlichen Quittungs-Belege bleiben unter
  `Buero/Admin/Finanzen` (nur die vertraulichen Stammdaten liegen in
  `App/Finanzen`), Unterschriften-Bilder bleiben unter `Buero/Admin/KLG und
  Rechtliches/Unterschriften`.
- **Zentrale Konfiguration**: Mitarbeitende + Büro-Name + Büro-Anschrift in
  `Buero/Admin/App/config.json` (`{ bueroName, bueroZusatz, adresse: {strasse,
  plz, ort}, email, mitarbeitende: [{key, name, datei}] }` -- die Anschrift
  steht VERSCHACHTELT in `adresse`, E-Mail und Zusatz daneben), Projekte bewusst separat als Klartext in
  `Buero/Admin/App/projekte.txt` (ein Projekt pro Zeile, optional "NNN
  Titel") — wird oft von Hand bearbeitet, dafür ist JSON unpraktisch. Beide
  werden unabhängig geladen (`refreshAppConfig()`/`appConfig` in
  `shared/common.js`); schlägt eine Datei fehl, bleibt für die andere Hälfte
  der letzte bekannte Stand erhalten. Beides erfordert Login, kein
  öffentlicher Freigabelink mehr.
- **Die Kopfzeile des Protokoll-PDF kommt aus `config.json`**
  (`bueroAdressZeilen()` in `shared/common.js`, November 2026): rechts oben
  auf der ersten Seite, HÖCHSTENS ZWEI ZEILEN (ausdrücklich so gewünscht) --
  "Büro-Name · Zusatz" und "Strasse · PLZ Ort · E-Mail". Als fünf einzelne
  Zeilen wurde daraus ein Briefkopf, der den Titel nach unten drückte.
  Passt eine Zeile nicht auf die Seitenbreite, setzt `drawHeader()` die
  Kopfzeile eine Stufe kleiner, statt sie über den Rand laufen zu lassen. Vorher las
  `protokoll/pdf.js` dafür `../offerten/absender.json` -- die Datei steht
  aber in `.gitignore` und war auf GitHub Pages darum nie da, die Kopfzeile
  fehlte also im ausgelieferten Stand und nur lokal nicht. Die Offerten
  behalten ihre `_absender.json` auf Nextcloud (sie brauchen zusätzlich
  Telefon/Website/IBAN für den QR-Einzahlungsschein); doppelt gepflegt wird
  damit nur die Anschrift selbst.
- **Auto-Update**: `registerServiceWorkerWithAutoUpdate()` in
  `shared/common.js` lädt die Seite automatisch neu, sobald im Hintergrund
  eine neue Service-Worker-Version aktiv wird (wichtig, damit niemand
  nach einem Nextcloud-Pfad-Umzug versehentlich mit einer alten, gegen
  nicht mehr existierende Pfade laufenden Version weiterarbeitet).
- **Versionierte Adressen (`?v=<nummer>`) sind das EINZIGE, was gegen den
  HTTP-Cache hilft** (November 2026, gemessen): GitHub Pages liefert alles
  mit `Cache-Control: max-age=600`, und der Browser bedient sich daraus,
  OHNE den Service Worker zu fragen. Nachgewiesen mit einem Server, der
  diese Header nachstellt: beim Neuladen sieht der Worker nur die
  Nextcloud-Aufrufe -- `index.html`, `app.js` und `common.js` tauchen in
  seinem `fetch`-Ereignis gar nicht auf. Derselbe Versuch mit `no-store`
  liefert sofort die neue Fassung. Deshalb half dem Nutzer nach einem Push
  nur noch "Webseite vergessen" im Browser -- und das löscht den
  `localStorage` mit, also die Zugangsdaten. Weder ein neuer CACHE_NAME
  noch `cache: "no-cache"` IM Worker ändern daran etwas, weil der Worker
  nicht gefragt wird. `version.mjs` erledigt das Stempeln; eine neue Nummer
  ist eine neue Adresse, die in keinem Cache liegen kann.
  NICHT erfasst sind Dateien, die erst aus JavaScript nachgeladen werden
  (`import("./viewer.js")` im Modellviewer, die Import-Map auf
  `vendor/three...`): die bleiben bis zu zehn Minuten alt, aber nie länger.
- **Die Service Worker holen NETZ ZUERST** (seit November 2026), Cache nur
  als Rückfall fürs Offline-Arbeiten. Vorher war es umgekehrt, und eine
  frisch deployte Fassung kam erst nach Installation, Aktivierung und
  einem Neuladen durch -- ging davon etwas schief, blieb die alte Fassung
  unbegrenzt stehen. Der Rückfall sucht mit `ignoreSearch: true`, weil die
  Seiten mit `?v=` verweisen und der Vorrat ohne Query angelegt wird.
  `registerServiceWorkerWithAutoUpdate()` stösst zusätzlich einen
  WARTENDEN Worker per `postMessage("skipWaiting")` an: liegt eine ältere
  Fassung ohne `skipWaiting()` aktiv, bliebe der neue sonst hängen, bis
  alle Tabs zu sind -- und auf derselben Adresse liegen zwölf Module.
- **`cache: "reload"` beim Install JEDES Service Workers** (nicht
  wegoptimieren): `cache.addAll()` holt die Dateien sonst durch den
  HTTP-Cache, und GitHub Pages liefert alles mit
  `Cache-Control: max-age=600`. Ein frisch deployter Worker legte dadurch
  bis zu zehn Minuten alte Dateien in seinen eigenen, neuen Cache und
  servierte sie anschliessend cache-first weiter -- eine neue Version kam
  trotz Reload und trotz Auto-Update nicht an (genau so gemessen, siehe
  unten). Mit `new Request(pfad, { cache: "reload" })` kommt sie sofort.
  Getestet wird das mit einem kleinen Server, der die GitHub-Pages-Header
  nachstellt: Seite laden, Dateien auf dem Server ändern, neu laden, prüfen
  ob die neue Fassung läuft. Ohne `cache: "reload"` schlägt dieser Test
  fehl, obwohl der neue Worker aktiv ist und der alte Cache gelöscht wurde.
  (`updateViaCache: "none"` bei `register()` wurde ebenfalls probiert und
  wieder verworfen -- es betrifft nur die Worker-Datei selbst und änderte
  im Test nichts.)

## Bekannte offene Ideen (noch nicht umgesetzt)

- Im Demomodus fehlen noch Beispieldaten für die **Quittung** (dort nur
  Kontenplan/Kategorien, keine Belege) — das Modul startet leer, man kann
  aber Einträge anlegen. (Wettbewerbsprogramme haben seit Dezember 2026
  drei Demo-Programme, zwei davon mit Abgabe in der Zukunft -- für das
  Badge auf der Startseite.) (Der Modellviewer hat seit
  November 2026 ein Beispielmodell: ein `.gltf` mit eingebetteter Geometrie
  direkt in `demo/seed.json`, also reiner Text wie alle Demodaten.)
- Schnittflächen im `modellviewer/` füllen (Stencil-Verfahren), damit ein
  Schnitt nicht hohl aussieht — bei beliebigen CAD-Exporten fehleranfällig,
  deshalb bewusst zurückgestellt.
- Freigaben im `modellviewer/` nach PROJEKT statt nach Modell bündeln (ein
  Link und ein Passwort je Kunde, Modelle lägen in `Modellviewer/<Projekt>/
  <Modell>`) — besprochen im November 2026, bewusst zurückgestellt: mit dem
  Knopf "Freigeben" ist eine Freigabe je Modell ein Klick, und so behält
  jedes Modell eigenes Passwort, eigenen Ablauf und eigenen Widerruf. Den
  ganzen Modellviewer-Ordner EINMAL freizugeben ist dagegen keine Option:
  eine Nextcloud-Freigabe hat genau ein Passwort, und jeder Kunde sähe die
  Modelle aller anderen.
- Google-Kalender-Sync für Ferien/Abwesenheiten in der Timeline (Vorschlag:
  privater iCal-Link pro Person statt volle Calendar-API/OAuth, über den
  Worker proxyen) — besprochen, aber bewusst zurückgestellt.
