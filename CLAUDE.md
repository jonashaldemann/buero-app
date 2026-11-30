# Hinweise für Claude Code in diesem Repo

Büro-Apps für ein Architekturbüro — elf kleine statische PWAs ohne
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
  Scratch-Datei `claude_todos.txt` im Repo-Root (seit November 2026 von
  `.gitignore` erfasst -- sie war vorher versehentlich versioniert und
  enthält Prompts mit Projekt- und Programmnamen) und sagt dann sinngemäss
  "Nächste Todos?" / "geh die Todos durch".
- Jedes Todo wird umgesetzt **und per Playwright getestet**, bevor es als
  erledigt gilt (siehe Testvorgehen unten).
- Nach erfolgreicher Umsetzung: `README.md` aktualisieren (es ist die
  einzige Quelle der Wahrheit für Nutzerverhalten, immer aktuell halten),
  in `claude_todos.txt` die erledigten Zeilen entfernen (bei einem
  mehrzeiligen Todo reicht es, Zeile für Zeile zu streichen sobald sie
  erledigt ist — nicht erst am Schluss die ganze Datei leeren; ein
  "Später:"-Abschnitt sowie noch offene Zeilen bleiben dabei unverändert
  stehen), dann committen.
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
  `_bkp_katalog.json` liegt nicht dabei; für einen Lauf mit vollständigem
  Katalog lässt sie sich aus den BKP-Knoten des Preislisten-Baums nachbilden
  (923 Nummern gegenüber 920 der Norm). **Weder KUNDEN- und PROJEKTNAMEN noch
  die Namen der benutzten FREMDPROGRAMME gehören ins Repo** -- nicht in den
  Code, nicht in Kommentare, nicht in README oder CLAUDE.md, nicht in
  Commit-Meldungen. Ein Dateiname wie der einer echten Projektdatei verrät
  schon genug. Die Preisdatenbank heisst im Code und in der Oberfläche
  darum schlicht **Preisliste**.

## Architektur-Eckpunkte

- **Module**: `zeiterfassung/`, `quittung/`, `wettbewerbsprogramme/`,
  `offerten/`, `adressliste/`, `pendenzen/`, `protokoll/`, `timeline/`
  (hiess früher "Zeitplanung"/`zeitplanung/` — unter der alten Adresse liegt
  bewusst ein Redirect-Stub, damit alte Lesezeichen/Home-Icons nicht ins
  Leere laufen), `finanzplanung/` (Liquiditätsplanung pro Kalenderjahr, ein
  File pro Jahr statt einer gemeinsamen Datei — siehe README),
  `baukosten/` (Kostenschätzung nach BKP, ein File pro Schätzung; der
  BKP-Katalog ist für alle Schätzungen gleich und liegt auf Nextcloud,
  siehe unten -- die Datei enthält nur das tatsächlich Erfasste),
  `modellviewer/` (3D-Modelle für Kunden, ein ORDNER pro Modell).
- **Bearbeitungsfenster `baukosten/` ist ein Overlay** (`#detailPanel`,
  `renderPanel()`), kein Fenster rechts mehr: in der Kapitelansicht gäbe es
  dafür keinen Platz. Es öffnet nur ABSICHTLICH -- über "⋯" in der
  Tabellenzeile oder einen Klick auf eine Position in der Kapitelansicht;
  der Fokus in ein Feld öffnet es bewusst nicht mehr (das störte beim
  schnellen Erfassen). "+ Zeile" öffnet es NUR in der Kapitelansicht (dort
  gibt es keine Eingabefelder in der Liste); in der Tabelle würde es die
  neue Zeile zudecken, in die man gerade tippt. Geschlossen wird mit ✕/Esc/Klick daneben, gespeichert
  dabei automatisch (`schliessePanel()` ruft `uebernimmOffeneEingabe()`).
  z-index 70, also über Kopfblock (30) und Dialogen (60). Es ist modal:
  solange es offen ist, ist die Toolbar nicht bedienbar -- Tests müssen es
  vorher schliessen.
- **Dialoge `baukosten/`**: dieses Modul hat als einziges klebende Ebenen
  (Kopfblock `z-index: 30`, Spaltentitel und Gesamttotal `20`). Die lagen
  über den Dialogen (`.overlay` in `css/style.css` hat 20) und verdeckten
  deren oberen Rand samt Schliessen-Knopf — deshalb hebt `baukosten/`
  `.overlay` lokal auf `z-index: 60`. Bei neuen klebenden Ebenen daran
  denken. Die Vorlagen-Auswahl geht AUS dem Bearbeitungsfenster auf und lag
  mit diesen 60 hinter dessen 70 -- sichtbar war nur ein Streifen unten;
  `#vorlagenOverlay` liegt deshalb auf 80. Tests müssen dort mit einem
  ECHTEN Klick arbeiten (`elementFromPoint`), ein `el.click()` aus dem
  Skript merkt eine Verdeckung nie.
- **Durchgeh-Status `baukosten/`** färbt NUR das Kästchen vor der Nummer,
  nie die ganze Zeile (das überdeckte die Ebenenfarben und machte die
  Tabelle unruhig). Seit November 2026 setzt JEDE PERSON IHR EIGENES
  Häkchen, und niemand kann das der anderen entfernen -- damit ist das
  Vieraugenprinzip keine Regel mehr, die man prüfen muss, sondern folgt aus
  der Datenstruktur: zwei Häkchen sind immer zwei Leute.
  `haken: { "<nr>": ["JH","MV"] }`, höchstens ZWEI (`HAKEN_MAX`); hat eine
  Position schon zwei, kann eine dritte Person weder setzen noch
  wegnehmen. Welche zwei es sind, entscheidet sich an der Position selbst
  (die ersten zwei, die dort klicken) -- bewusst ohne Einstellung in den
  Kopfdaten, "tritt der Fall ein, reden wir miteinander".
  GELB wird nie gespeichert: es heisst "hat einen Betrag, aber kein
  Häkchen" und fällt in `statusBerechnen()` an. Der frühere gemeinsame
  `status` (offen/pendent/erledigt/verifiziert) samt `geprueft` ist weg;
  `migriere()` wandelt `geprueft` in `haken` um, lässt "pendent" ersatzlos
  fallen und RÄUMT DIE ALTEN FELDER WEG (selbstheilend beim nächsten
  Speichern, wie bei den Jahres-Dateien der Finanzplanung). Ein
  `erledigt` OHNE Namen ginge dabei verloren -- es gibt laut Nutzer keine
  solchen Dateien mehr, die Demodaten sind umgeschrieben.
  Das Kürzel sind IMMER die INITIALEN des Namens (`initialen()`: erstes und
  letztes Wort), nie `mitarbeitende[].key` -- der Schlüssel in
  `config.json` ist eine interne Kennung und darf beliebig lang sein
  ("jonas"), im Kästchen stünde dann "JONAS". Genau das ist passiert: in
  den DEMODATEN sind die Schlüssel zufällig zweistellig ("an", "tb"),
  deshalb fiel es im Test nicht auf -- Testdaten tragen deshalb jetzt lange
  Schlüssel.
  Über einer GRUPPE steht, WER durch alles darunter durch ist: der
  DURCHSCHNITT der Kürzel über die mitzählenden Teile, nicht das Minimum
  der ANZAHLEN (`gemeinsam` in `statusBerechnen()`, November 2026 als
  "manchmal schreibt es keine Initialen rein" gemeldet). Die beiden fallen
  auseinander, sobald verschiedene Leute verschiedene Äste abgehakt haben,
  und dort war das Minimum irreführend: das Kürzel erschien nur, wenn ALLE
  Kinder genau dasselbe meldeten -- sonst stand da ein grünes Kästchen OHNE
  Kürzel --, und es konnte grün sein, obwohl NIEMAND alles angeschaut hatte
  (ein Ast nur von MV, der andere nur von JH, Minimum 1). Mit dem
  Durchschnitt gilt: grün heisst "diese Person war überall darunter durch",
  `anzahl` ist genau die Länge des Kürzels, und ein grünes Kästchen trägt
  IMMER eines. Ein Klick aufs
  Gruppen-Kästchen setzt MEIN Häkchen auf den Knoten selbst UND AUF ALLES
  DARUNTER -- Unterkapitel wie Blätter, leer oder nicht (`hakenZiele()`,
  November 2026 ausdrücklich so gewünscht: "man sollte auf jeder Ebene
  abhaken können und immer werden die Unterkapitel entsprechend
  überschrieben"). Noch einer nimmt es überall weg; die Häkchen der anderen
  Person bleiben. Kurzzeitig war das enger gefasst (nur Knoten mit Inhalt),
  um die Datei klein zu halten -- dabei blieben die Unterkapitel beim Klick
  aufs Überkapitel weiss, und genau das wurde als Fehler gemeldet. Der
  Preis ist bekannt und in Kauf genommen: ein Klick weit oben schreibt für
  jede Nummer darunter einen Eintrag (mit der Gliederung der Preisliste
  also tausende, rund 30 Bytes je Eintrag).
  ACHTUNG FÜR TESTS: ein Gruppenklick nimmt seinen ganzen Ast mit. Zwei
  Klicks auf Gruppe-dann-Blatt-darunter NEHMEN das Häkchen am Blatt wieder
  WEG. Jeder unabhängige Fall braucht deshalb einen frischen Stand -- und
  der muss über `mutate()` laufen, nicht bloss `offen.haken = {}`, sonst
  kennt die nachgestellte Nextcloud den alten Stand weiter und der
  Live-Takt holt ihn zurück. Ein Stand, der von Hand nur AUF DEN KNOTEN
  geschrieben wird (ohne seinen Ast), ist über die Oberfläche gar nicht
  erreichbar und taugt nicht als Vorbedingung.
  Ins Minimum gehen NUR die MITZÄHLENDEN Knoten ein (`zaehlt` aus
  `statusBerechnen()`: an ihm oder unter ihm steht eine Zeile oder ein
  Häkchen) -- November 2026, als Bug gemeldet und behoben. Davor zählte der
  leere Rest des Katalogs mit: unter einer Position hängen acht Gattungen,
  unter einer Gattung hunderte Knoten der Preisliste, erfasst ist ein
  Bruchteil -- das Minimum stand auf ewig bei 0 und eine Position wurde NIE
  grün, obwohl alles Erfasste darunter abgehakt war. Umgekehrt schrieb ein
  Klick auf eine Hauptgruppe hunderte leerer Nummern in die Datei (mit
  Preisliste tausende). "Noch nicht angeschaut" heisst also: etwas ist
  erfasst, aber niemand war dran -- nicht: diese Katalognummer ist leer.
  Ein Knoten mit EIGENEN ZEILEN bringt zusätzlich seinen eigenen
  `hakenVon(nr)` ins Minimum ein: ein Knoten darf Zeilen und Unterkapitel
  gleichzeitig haben, und für seine eigenen Zeilen liesse sich sonst
  nirgends ein Häkchen setzen.
  **Ein Knoten, unter dem (noch) NICHTS erfasst ist, verhält sich wie ein
  BLATT** (`wieBlatt` in `statusBerechnen()`, November 2026 als Folgefehler
  der obigen Korrektur gemeldet): sein eigenes Häkchen gilt. Ohne das
  passierte beim Klick aufs Kästchen eines leeren Preislisten-Ordners GAR
  NICHTS -- `hakenZiele()` fand keine mitzählenden Blätter und
  `setzeHaken()` brach wortlos ab. Dabei ist "durchgegangen, hier kommt
  nichts" beim Durchgehen des Katalogs der häufigste Fall. Sobald darunter
  etwas erfasst ist, zählt wieder das Minimum der Kinder.
  `statusBerechnen()` führt je Knoten `zaehlt` UND `eigen` mit
  (`LEERER_STAND` hat beides): `eigen` heisst "hier liegt ein Stand in
  `haken`" und ist genau die Zielmenge eines Gruppenklicks
  (`hakenZiele()` filtert auf `zaehlt && eigen`) -- Klick und Anzeige
  laufen also über DIESELBE Definition. `eigen` ist auch gesetzt, wenn
  bloss ein Häkchen darin steht, das für die Anzeige gerade keine Rolle
  spielt: sonst bliebe ein einmal abgehaktes leeres Kapitel unerreichbar
  liegen und tauchte wieder auf, sobald sein Inhalt verschwindet.
- **Fragen `baukosten/`** (`fragen: { "<nr>": { von, text } }`,
  `frageHtml()`): das runde Feld neben dem Kästchen ist ein Hinweis an die
  andere Person. Es hängt wie das Häkchen an der NUMMER, nicht an der Zeile
  -- gefragt wird zu einer Position, nicht zu jeder Zeile im
  Bearbeitungsfenster. Eine GRUPPE darf eine eigene Frage tragen, die sich
  NICHT nach unten vererbt; angezeigt wird zusätzlich, wie viele Fragen in
  ihrem Ast offen sind (`--frage-staerke`, voll ab `FRAGEN_VOLL`).
  Wegnehmen darf jede Person, auch wer sie nicht gestellt hat. Eine Frage
  ist UNABHÄNGIG vom Häkchen -- deshalb hat der Fortschrittsbalken bewusst
  KEIN rotes Segment, es würde dieselbe Position zweimal zählen.
- **Eine Frage trägt seit November 2026 ihren WORTLAUT** (`setzeFrage()`,
  `zeigeFrageTip()`): beim Stellen fragt ein `prompt()` nach dem Text (VOR
  `mutate()` -- mutateFn läuft zweimal und würde sonst zweimal fragen),
  beim Wegnehmen geht er mit weg. Umformulieren gibt es nicht: wegnehmen
  und neu stellen. Gelesen wird über `frageEintrag()`, das die ALTE Form
  (nur das Kürzel als String) weiterhin annimmt; `migriere()` schreibt sie
  um, die Datei heilt sich beim nächsten Speichern selbst. `frageKennung()`
  vergleicht Kürzel UND Text, sonst bliebe eine umformulierte Frage im
  Live-Takt unbemerkt.
- **Der Wortlaut steht in einem EIGENEN Kasten beim Überfahren**
  (`.bk-frage-tip`, `zeigeFrageTip()`/`platziereFrageTip()`): der eingebaute
  `title` zeigte mehrere Fragen als einen Block grauen Text, ohne Kürzel und
  ohne die Nummer dazu, und erst nach gut einer Sekunde. Wo es Fragen gibt,
  TRITT der Kasten AN DIE STELLE des `title` (sonst klappt nach einer
  Sekunde ein zweiter Kasten daneben auf); der Wortlaut geht als
  `aria-label` mit. `statusBerechnen()` führt dafür je Knoten `fragenListe`
  (`[{ nr, von, text }]`, EIGENE Frage zuvorderst, dann der ganze Ast) --
  `fragen` ist nur noch deren Länge, und `panelStandText()` nimmt den
  eigenen Text aus `fragenListe[0]`, NICHT über `von` (das fände die
  gleichnamige Frage eines Unterkapitels). Die Liste hängt als
  `data-fragen` (JSON) AM KNOPF: so findet der Kasten sie auch an den
  Knöpfen wieder, die `aktualisiereStandAnzeige()` per `outerHTML`
  ausgetauscht hat. `position: fixed` und z-index 90 (über dem
  Bearbeitungsfenster 70 und der Vorlagen-Auswahl 80); beim Scrollen wird
  er NACHGEFÜHRT statt weggenommen -- ein Mausrad-Stupser beim Lesen soll
  ihn nicht schliessen. ACHTUNG FÜR TESTS: Playwrights `hover()` scrollt
  erst und bewegt dann die Maus, das Scroll-Ereignis trifft danach ein.
- **Zu zweit an einer Schätzung `baukosten/`**: `persist()` legt jede
  Änderung auf einen frisch geholten Serverstand, verschiedene Zeilen
  überschreiben sich also nicht. Gesehen wird der fremde Stand über
  `holeFremdenStand()` -- und der vergleicht den INHALT
  (`inhaltsKennung()`, ohne updatedAt/updatedBy), nicht den Zeitstempel:
  speichert nach der anderen Person auch diese hier, trägt die Datei deren
  Namen und Zeit, die fremden Zeilen stünden aber trotzdem nur auf dem
  Server (`persist()` ersetzt den lokalen Stand bewusst nicht). Vorher
  läuft `await syncQueue`; bei gescheitertem Speichern
  (`letzteSpeicherungOk`) wird NICHT nachgeladen, sonst überschriebe der
  Server das nur lokal Vorhandene. Offen bleibt bewusst: dasselbe Feld
  gleichzeitig (der Letzte gewinnt) und das Fenster zwischen Holen und
  Schreiben -- ein `If-Match` bräuchte einen Worker-Deploy, `worker.js`
  reicht weder `If-Match` hinein noch `ETag` heraus.
- **Live-Takt `baukosten/`** (`liveTakt()`, seit November 2026): solange
  eine Schätzung offen und der Tab sichtbar ist,
  wird `ordnerEintraege()` gerufen -- ein PROPFIND mit
  `getetag` (ersatzweise `getlastmodified`) auf den ORDNER, also ein paar
  hundert Bytes statt einer Schätzung von hunderten Kilobyte. Erst eine
  geänderte Kennung löst den GET aus. Dieselbe Anfrage liefert nebenbei die
  Kennung von `_praesenz.json`; `listFilenames()` baut jetzt darauf auf.
  Nach dem EIGENEN Speichern ändert sich die Kennung auch -- der nächste
  Takt holt die Datei einmal unnötig und stellt Gleichheit fest. Das ist
  Absicht: die neue Kennung schon beim Speichern zu merken ginge nur mit
  einer zweiten Anfrage danach, und hätte die andere Person dazwischen
  geschrieben, wäre GENAU DEREN Änderung für immer als "gesehen" abgehakt.
  Liefert der Server gar keine Kennung, schaltet sich der Takt ab
  (`console.info`) statt alle acht Sekunden die ganze Datei zu ziehen.
  Im Demomodus läuft er nicht (`liveMoeglich()`): dort gibt es keine zweite
  Person, und die Attrappe kennt keine ETags -- `visibilitychange` fällt
  dann auf den bisherigen `holeFremdenStand()` zurück.
- **Der Takt PASST SICH AN** (`liveTaktZeit()`, seit November 2026):
  `LIVE_TAKT_SCHNELL` 3000, solange in den letzten `LIVE_AKTIV_MS` (2 min)
  etwas passiert ist, sonst `LIVE_TAKT_RUHIG` 15000. Eine Schätzung liegt
  oft stundenlang offen, ohne dass jemand anders drin ist -- dort ist jede
  Anfrage verschenkt; beim gemeinsamen Durchgehen sind drei Sekunden
  dagegen praktisch sofort. Unterm Strich WENIGER Anfragen als mit einem
  festen Takt. `letzteAktivitaet` setzen: `mutate()` (eigene Änderung, über
  `beschleunigeLive()`, das einen ruhig eingeplanten Takt vorzieht), die
  beiden Übernahme-Zweige von `holeFremdenStand()` und `starteLive()`.
  Deshalb KEIN `setInterval` mehr, sondern eine Schleife aus `setTimeout`
  (`planeLive()`/`liveSchleife()`) mit `liveLauf` als Generationszähler --
  eine Schleife aus einem früheren Durchgang darf sich nicht selbst wieder
  einplanen. "Läuft der Takt?" ist `liveAn`, NICHT `liveTimer`: während
  eines laufenden Durchgangs ist `liveTimer` null, und der
  `visibilitychange`-Rückfall auf `holeFremdenStand()` würde sonst doppelt
  holen. Unter ein bis zwei Sekunden lohnt es sich nicht -- dort liegt
  schon der Roundtrip Browser -> Worker -> Nextcloud.
- **Der Live-Takt baut NICHT neu** (`aktualisiereStandAnzeige()`): sind nur
  `haken`/`fragen` anders (`nurStandGeaendert()`, Vergleich ohne diese
  beiden Felder), werden die Kästchen einzeln per `outerHTML` ersetzt --
  `statusHtml()` liefert Kästchen UND Fragezeichen, das alte Fragezeichen
  muss deshalb zuerst weg. Mitgeführt werden die `.bk-kap-balken` der
  Kapitelansicht und `.bk-panel-stand-text` (dafür ist `panelStandText()`
  aus `panelStandHtml()` herausgelöst). Grund ist derselbe wie bei
  `aktualisierePanelZahlen()`: `renderTabelleErhalten()` nähme mitten im
  Tippen den Fokus weg, und das alle acht Sekunden. Aus demselben Grund
  ruft der sanfte Weg `uebernimmOffeneEingabe()` NICHT -- er schriebe sonst
  einen halb getippten Wert weg. Ändert sich MEHR als die Kästchen, wird
  der Neuaufbau aufgeschoben, solange ein Feld den Fokus hat
  (`eingabeImFokus()`, `standAusstehend`); ein `focusout` holt ihn nach.
  Der fremde Stand wird dabei bewusst NICHT aufbewahrt, sondern neu geholt:
  bis zum Anwenden wäre er veraltet und überschriebe das eben Getippte.
  Deshalb gibt `holeFremdenStand()` zurück, OB übernommen wurde -- nur dann
  darf der Takt die Kennung als gesehen merken.
- **Der Takt darf einen Serverstand nur übernehmen, wenn seither NICHTS
  EIGENES dazugekommen ist** (`lokaleAenderungen`, November 2026 als
  "Häkchen verschwinden wieder" gemeldet): `offen = neu` ersetzt den
  lokalen Stand vollständig. Dazwischen lagen ZWEI offene Fenster, die bei
  einem Takt alle paar Sekunden ständig getroffen wurden (beim früheren
  `visibilitychange` nie):
  1. `await syncQueue` erwischt nur den Stand von VORHIN -- `mutate()`
     hängt während des Wartens weiter an. Deshalb wird jetzt in einer
     (gedeckelten) Schleife gewartet, bis `syncQueue` sich nicht mehr
     ändert.
  2. Zwischen dem Eintreffen der Antwort und `offen = neu` kann geklickt
     worden sein. Deshalb zählt `mutate()` `lokaleAenderungen` hoch, und
     `holeFremdenStand()` bricht ab, wenn der Zähler sich während des
     Holens bewegt hat.
  Der übersprungene Takt wird nachgeholt, weil die Kennung nur bei
  erfolgreicher Übernahme gemerkt wird. OHNE das verschwand ein eben
  gesetztes Häkchen lokal wieder (der Server hatte es, die Ansicht nicht) --
  und wer dann nochmals klickte, nahm es damit auch dort weg. Nachgestellt
  mit zwei Klienten und gebremstem GET; der Fehler heilte innert eines
  Takts von selbst, weshalb ein zu spät gesetzter Messpunkt ihn NICHT
  sieht.
- **Ein Klick aufs Statuskästchen bleibt nie wortlos wirkungslos**
  (`setzeHaken()`): ohne Kürzel (kein Anzeigename) und wenn dort schon zwei
  andere abgehakt haben, sagt es die Sync-Zeile. Im zweiten Fall wird
  bewusst GAR NICHT gespeichert -- ein Schreibvorgang ohne Wirkung
  überschriebe die Erklärung sofort mit "Gespeichert". "Ich klicke und es
  passiert nichts" ist von aussen nicht von einem Fehler zu unterscheiden,
  und genau so wurde zweimal ein Bug gemeldet.
- **Anwesenheit `baukosten/`** (`_praesenz.json`, `zeigePraesenz()`): die
  EINZIGE Stelle im Repo, die im Hintergrund regelmässig SCHREIBT -- alle
  30 Sekunden ein paar hundert Bytes, und nur solange eine Schätzung offen
  und der Tab sichtbar ist. Inhalt `{ "<kuerzel>": { name, datei, at } }`,
  geschrieben auf einen frisch geholten Stand (sonst trägt man die andere
  Person aus); scheitert das Lesen, wird GAR NICHT geschrieben -- ein
  leerer Stand würde alle anderen löschen. Angezeigt wird, wer dieselbe
  `datei` offen hat und sich in den letzten `PRAESENZ_FRISCH_MS` (75 s)
  gemeldet hat; geprüft wird die Frische bei JEDEM Takt, nicht nur beim
  Lesen -- sonst bliebe ein Kürzel stehen, sobald niemand mehr schreibt
  (dann ändert sich auch die Kennung nicht mehr). `zurueckZurListe()` ruft
  `meldeAbwesend()` VOR `stoppeLive()`, solange `offenFilename` noch steht.
  `.bk-praesenz` setzt eigenes `display` und braucht darum die
  `[hidden]`-Zeile (wie `.form-group` im Modellviewer).
- **Startsicht `baukosten/` ist, wo man zuletzt war** (`merkeSicht()`/
  `stelleSichtHer()`, `LS_KEYS.sicht`, seit November 2026): Modus, offenes
  Kapitel, Ebene und Scrollposition werden JE SCHÄTZUNG im `localStorage`
  gemerkt -- es ist die Sicht dieser Person auf ihrem Gerät, nicht etwas
  für die Datei auf Nextcloud. Davor öffnete eine Schätzung bewusst immer
  auf Ebene 1 im Überblick; seit die Gliederung der Preisliste im Baum
  hängt, ist der Weg zurück an die Arbeitsstelle zu weit. Beim ERSTEN
  Öffnen gilt weiter Tabelle/Ebene 1.
  Kapitel und Scrollposition werden erst gesetzt, wenn der Baum FERTIG ist
  (`preislisteLaedt()`) -- die Preisliste kommt nachträglich und schiebt
  alles nach unten; deshalb ruft auch `ladePreislisteBeiBedarf()` am Ende
  `stelleSichtHer()`. Ein gemerktes Kapitel, das es nicht mehr gibt, führt
  in den Überblick statt auf eine leere Seite. `merkeSicht()` wird NUR aus
  Nutzeraktionen gerufen, nie aus `setzeEbene()` selbst -- das läuft auch
  beim Öffnen und beim Nachladen und überschriebe das Gemerkte, bevor es
  wiederhergestellt ist. Tests, die an tiefere Zeilen wollen, rufen weiter
  `setzeEbene(4)`; Tests, die den Startzustand prüfen, müssen den
  `localStorage` leeren.
- **Der Fortschrittsbalken `baukosten/` zeigt ALLE Stände** (`balkenHtml()`):
  drei Abschnitte in den Farben der Statuskästchen (zwei Häkchen / eines /
  gelb), der freie Rest ist das noch gar nicht Erfasste. Vorher war es ein
  einziger grüner Balken ab "erledigt" -- damit sah man nicht, ob der Rest
  angefangen oder unberührt war (genau so gemeldet). Gezählt wird über die
  BLÄTTER, nicht über die abgeleiteten Gruppenstände. Fragen kommen NICHT
  in den Balken, siehe oben.
- **Ansicht "Kapitel" `baukosten/`** (`ansichtModus`/`kapitelKnoten` in
  `app.js`, `renderKapitel()`): zeigt eine Ebene des Baums auf einmal, wie
  ein Steuerformular. Links der Pfad als Knöpfe, in der Mitte die direkten
  Kinder UND (falls vorhanden) die eigenen Positionen des Knotens, unten
  Weiter/Zurück durch die BLÄTTER des Baums. Sie hat den früheren Modus
  "Schritt für Schritt" (`wizard`) ersetzt. Alles rechnet über
  `alleKnoten()`/`kinderMap()`, NICHT über feste Ebenen -- Modus und
  offener Knoten werden wie die Ebene je Schätzung gemerkt (siehe
  Startsicht). Die Kapitelzeilen sind EINZEILIG: der frühere Untertitel mit
  den ersten drei Unterkapiteln ("Vorstudien · Grundstückserwerb · …")
  machte die Liste doppelt so hoch, ohne eine Frage zu beantworten -- wer
  wissen will, was drinsteckt, geht hinein. `.bk-kap-zeile-sub` gibt es nur
  noch bei den POSITIONSzeilen, dort steht die Bemerkung darunter.
  Der KOPF (`#kapKopf`) trägt das Statuskästchen des OFFENEN Kapitels
  (`.bk-kap-stand`, November 2026 als "bei einigen Positionen geht das
  Abkreuzen nicht" gemeldet): vorher liess sich ein Kapitel nur aus der
  Liste des ELTERNS abhaken -- war man hineingegangen, gab es nichts mehr
  zum Anklicken, und in einem BLATT-Kapitel (nur Positionszeilen) nirgends.
  Die Positionszeilen (`.bk-kap-pos`) tragen bewusst KEIN eigenes Kästchen:
  das Häkchen hängt an der NUMMER, nicht an der Zeile. In der Übersicht
  (kein Kapitel offen) bleibt das Kästchen weg -- die ganze Schätzung hakt
  niemand ab. Diagnose-Hinweis für den nächsten Fall: die Sync-Zeile stand
  auf "Synchronisiert" (die Meldung von `refreshAlle()`), also hatte seit
  dem Öffnen NICHTS geschrieben -- der Klick erreichte `setzeHaken()` gar
  nie, weil es dort kein Kästchen gab.
- **Vorlagen aus der Preisliste `baukosten/` liegen ebenfalls auf NEXTCLOUD**
  (`_preisliste.json`, `ladePreislisteBeiBedarf()`): die
  Preisdatenbank des Büros, gehört so wenig ins Repo wie die Norm
  (`.gitignore` fängt eine Arbeitskopie ab). Sie erscheint NUR angemeldet:
  im Demomodus wird sie bewusst nicht geladen -- dort gilt weiter der grobe
  Grundkatalog aus bkp.js mit den Demodaten. FREIWILLIG: fehlt sie,
  verschwindet nur der Vorlage-Block im Bearbeitungsfenster -- jede andere
  Stelle muss ohne sie weiterfunktionieren.
- **Die Vorlage wird beim ANLEGEN gewählt, nicht im Bearbeitungsfenster**
  (`oeffneVorlagenWahl()`, `#vorlagenOverlay`): "+ Zeile" fragt zuerst "Was
  soll dazu?" -- Vorlage oder leere Zeile --, danach geht es im Fenster nur
  noch um die Zahlen. Dort steht bloss noch die Herkunft und ein Knopf
  "Andere Vorlage". Grund: beides zusammen war zu dicht, und die Auswahl
  gehört zur Frage "was erfasse ich hier", nicht zu "wie viel davon".
  Geladen wird der Export deshalb beim Öffnen der AUSWAHL, nicht beim
  Öffnen des Fensters -- wer nur eine Zahl tippt, zieht keine 6 MB.
- **Ohne Vorlagen-Datei bleibt "+ Zeile" wie früher**: die Auswahl geht
  zwar auf (vorher weiss niemand, ob es Vorlagen gibt), schliesst sich aber
  beim 404 von selbst wieder und legt die Zeile direkt an. Beim WECHSELN
  einer bestehenden Zeile bleibt stattdessen "Keine Vorlagen vorhanden"
  stehen -- dort wäre Anlegen keine sinnvolle Antwort.
- **Ein gescheitertes Laden wird im Fenster GEMELDET** (`preislisteFehler`,
  mit Knopf "Nochmals versuchen"): ohne das sieht ein Netzfehler genauso
  aus wie "es gibt keine Vorlagen-Datei", und niemand kommt darauf,
  es nochmals zu versuchen. Nur der 404 bleibt still (so soll es sein) --
  er landet aber als `console.info` mit dem erwarteten Pfad.
- **Der Zustand der Gliederung gehört an den BAUM, nicht nur ins Fenster**
  (`renderGliederungHinweis()`, `#preislisteHinweis`, November 2026 als
  Inkonsistenz gemeldet): die Knoten unterhalb der BKP-Nummer sind
  VIRTUELL und entstehen JE GERÄT aus `_preisliste.json`. Scheitert das
  Laden, fehlen genau diese Kapitel -- und "lädt noch" / "geladen" /
  "gescheitert" sahen im Baum identisch aus, gemeldet wurde ein Fehler nur
  im Vorlagen-Block INNERHALB des Bearbeitungsfensters. Zwei Leute sahen
  so strukturell verschiedene Bäume, ohne es zu merken ("bei mir sind
  Positionen aufgetaucht, die mein Kollege nicht hat"). Nachgemessen mit
  zwei Klienten auf einer Datei: 9 Knoten gegenüber 4. Es ist eine reine
  ANZEIGE-Sache -- der Klient ohne Gliederung speichert nachweislich ohne
  Verlust (eigenePositionen, Zeilen und `zeile.vorlage` bleiben). Der 404
  bleibt still: keine Vorlagen-Datei ist ein gültiger Zustand, dann sehen
  alle dasselbe. Immer alle 5422 Kapitel in jede Schätzung zu schreiben
  bleibt verworfen.
- **Ein Netzfehler wird VON SELBST wiederholt**
  (`versucheGliederungNochmals()`, aus `liveSchleife()`, höchstens alle
  `GLIEDERUNG_WIEDER_MS` = 60 s): vorher half nur das nächste ÖFFNEN der
  Schätzung -- die liegt aber stundenlang offen. Nur bei NETZfehlern
  (`preislisteWiederholbar`): eine Datei ohne Baum wird durchs Wiederholen
  nicht besser, und der Export ist 6 MB.
- **Der Export der Preisliste wird ERST beim Öffnen des Bearbeitungsfensters
  geholt und NIE im `localStorage` abgelegt**: der echte Export ist rund
  6 MB (4242 Positionen, 12620 Optionen). Beim Start wäre das bei jedem
  Aufruf ein unnötiger Download, und im `localStorage` würde er den Platz
  sprengen, den die Schätzungen selbst fürs Offline-Arbeiten brauchen
  (`LS_KEYS.cache`). Offline gibt es deshalb keine Vorlagen -- bereits
  übernommene Optionen stehen in der Schätzung und rechnen weiter. Während
  des Ladens steht im Fenster ein Hinweis; fertig geladen zieht NUR
  `#panelVorlage` nach, nicht das ganze Fenster (sonst wäre der Fokus aus
  dem Beschrieb weg).
- **Die Gliederung der Preisliste IST der Baum unterhalb der BKP-Nummer**
  (`preislisteKnoten()`): "211.5 Beton- und Stahlbetonarbeiten" > "Wände" >
  "Innenwände" > "Wandstärke 18 cm" -- 5422 Knoten, bis acht Ebenen unter
  der Nummer. Sie sind VIRTUELL: sie stehen in keiner Schätzungsdatei, bis
  dort etwas erfasst wird (`materialisiereKnoten()` schreibt dann die
  ganze Kette als eigene Kapitel). Kennung `<eltern>.<lfd>` ab **1000** --
  von Hand angelegte Unterteilungen zählen ab 10, Gattungen sind .0-.9, so
  kollidiert nichts (`naechsteUnterteilung()` weiss davon).
  `alleKnoten()` lässt einen virtuellen Knoten weg, wenn unter demselben
  Elter schon ein Kapitel mit demselben TITEL steht -- das ist derselbe,
  nur bereits festgehalten, und behält seine Kennung, auch wenn der Export
  später umsortiert wird.
- **Die Suche hat einen DECKEL und eine PAUSE `baukosten/`** (`SUCHE_MAX`
  200 in `sichtbarDurchSuche()`, `SUCHE_PAUSE` 160 ms in `sucheSpaeter()`,
  November 2026 als "Suchbefehl laggt beim Eingeben" gemeldet): seit die
  Gliederung der Preisliste im Baum hängt, trifft ein einzelner Buchstabe
  fast jeden der rund 6000 Knoten -- gemessen 600 ms je Tastendruck und
  3 Sekunden für ein getipptes Wort, mit beidem 24 ms bzw. 56 ms. Der
  DECKEL macht den einzelnen Durchgang schnell (gezählt wird weiter alles,
  gezeichnet nur die ersten 200 in Baumreihenfolge samt ihren
  Überkapiteln), die PAUSE spart die unnötigen Durchgänge -- erst beides
  zusammen tippt sich flüssig, und darum ist die Suche NICHT auf Enter
  umgestellt worden (der Nutzer wollte das nur als Rückfall). `Enter` ruft
  `sucheJetzt()` ohne Wartezeit; ein `blur`-Zweig daneben wäre falsch --
  der Neuaufbau nähme genau die Tabellenzeile weg, auf die gerade geklickt
  wird. Jede Stelle, die `suche` zurücksetzt, MUSS über `sucheLeeren()`
  gehen, sonst holt ein noch geplanter Durchgang den eben gelöschten Text
  zurück. Der Hinweistext neben dem Feld entsteht nur in
  `renderSucheHinweis()` aus `letzteSuche` (von `renderTabelle()` gefüllt)
  -- er stand vorher doppelt im Code.
- **Leere Kapitel der Preisliste starten ZUGEKLAPPT** (`setzeEbene()`): sonst
  stünden bei "Alles" über sechstausend Zeilen in der Tabelle. Was Zeilen
  enthält, bleibt offen -- sonst wären die eigenen Erfassungen plötzlich
  versteckt. Gemessen: 2450 Zeilen und 273 ms bei "Alles".
- **Eine Position der Preisliste mit GENAU EINER Erfassung ist die Zeile
  selbst** (`unterpositionHtml(..., stattKnoten)`): ohne das stünde
  "Wandstärke 18 cm" zweimal untereinander -- einmal als Kapitel, einmal
  als Zeile darin. Die Zeile übernimmt Einzug und Status-Kästchen des
  Knotens. Erst ab der ZWEITEN Erfassung ("Innenwände EG" / "OG") kommt die
  Kapitelzeile zurück, dann gibt es dort wirklich eine Liste. In der
  Kapitelansicht gilt dasselbe: hineingehen lohnt sich erst ab zwei Zeilen.
- **"Optionen" heissen in der Oberfläche PREISPOSITIONEN**: um eine
  18-cm-Betonwand zu erstellen, braucht es Beton, Betonstahl, Schalung,
  Abschalung -- das sind keine Optionen, sondern die Posten, aus denen sich
  der Preis zusammensetzt. Der Schlüssel in den Dateien bleibt `optionen`
  (wie `verifiziert`/"Vieraugenprinzip"), sonst müsste jede bestehende
  Schätzung umgeschrieben werden.
- **Ohne Ausmass zählt eine Zeile mit PREISPOSITIONEN nichts**
  (`ausmassFehlt()`): deren Kennwert ist ein Einheitspreis, ohne Ausmass ist
  nicht gesagt, wie viel davon gebaut wird -- sonst legte schon das
  Anklicken einer Position in der Preisliste Geld in die Schätzung, bloss
  weil dort Häkchen gesetzt sind (genau so gemeldet). Sie zeigt dann "–",
  trägt `bk-ohne-mass` und steht ausgegraut da; in der Kapitelansicht ist
  die Position ebenso grau, und eine Kapitelzeile wird erst schwarz, wenn
  unter ihr wirklich ein Betrag steht (vorher hing das bloss daran, ob eine
  Zeile existiert). VON HAND erfasste Zeilen bleiben, wie sie waren: dort
  heisst ein leeres Ausmass weiterhin "einmal" (Pauschale, siehe
  Dateikopf) -- jede bestehende Schätzung rechnet also unverändert weiter.
  `refreshSummen()` führt Zelle UND Klasse nach, sonst bliebe die Zeile
  grau, während jemand das Ausmass tippt.
- **Ein Klick auf eine POSITION der Preisliste öffnet das Fenster**
  (`erfassePreislistePosition()`), statt auf- und zuzuklappen: dort wird
  erfasst. Gibt es noch keine Zeile, entsteht eine mit Einheit, Beschrieb
  und Optionen der Position (`uebernimmVorlage(..., { verschieben: false })`
  -- sie steht ja schon am richtigen Platz). Gilt in der Tabelle wie in der
  Kapitelansicht.
- **Die Gliederung wird beim ÖFFNEN einer Schätzung geholt** (`oeffne()`),
  nicht erst beim Erfassen: sie gehört zum Baum. In der LISTE passiert
  nichts -- wer nur schaut, lädt keine 6 MB.
- **Die Ordner einer Vorlage werden zu eigenen UNTERKAPITELN**
  (`kapitelFuerPfad()`, `vorlageOrdner()`): unterhalb der Gattung hört die
  Norm auf, dort gliedert die Preisliste weiter -- und genauso gliedert die
  Schätzung. Übernommen wird der Pfad UNTERHALB des passenden BKP-Knotens;
  die Zeile hängt im tiefsten Ordner, nicht flach unter der Nummer. Gibt es
  ein Kapitel mit demselben Titel schon, wird es wiederverwendet. Stammt
  die Vorlage aus einem anderen BKP-Ast, steht ihr GANZER Pfad als
  Gliederung da -- sonst wüsste niemand, woher sie kommt; in der Auswahl
  ist sie zusätzlich als "anderer Bereich" angeschrieben.
  `kapitelFuerPfad()` läuft INNERHALB von `mutate()` und sucht über den
  TITEL, vergibt eine Nummer nur für ein wirklich neues Kapitel: beide
  Durchläufe (lokal und auf dem Serverstand) landen so beim selben Kapitel,
  auch wenn die interne Kennung einmal abweicht -- sichtbar ist sie
  nirgends (`knotenLabel()`).
- **Rund 600 der 4242 Position der Preislisteen haben GAR KEINE Optionen**
  (reine Platzhalter wie "Machbarkeitsstudien"). Eine solche Vorlage setzt
  den Kennwert NICHT auf 0, sondern lässt ihn stehen und räumt nur die
  Felder der vorherigen Vorlage weg; in der Liste steht "ohne Preis" statt
  einer Zahl. Ebenso überschreibt eine leere Einheit der Vorlage keine
  vorhandene. Beim Übernehmen werden Einheit, Beschrieb und
  Optionen als KOPIE in die Zeile geschrieben, danach hängt die Schätzung
  nicht mehr an der Datei. Der passende Knoten wird über die tiefste
  BKP-Nummer gesucht, die der Baum führt, und von dort über die
  BEZEICHNUNG weiter (`preislisteKnotenFuer()`) -- unterhalb der Gattung hat
  die Preisliste Ordner mit denselben Titeln wie der Katalog. Das Suchfeld sucht
  dagegen im ganzen Baum, bewusst: wer tippt, sucht etwas Bestimmtes.
- **Die Vorlagenliste ist nach ORDNERN gegliedert und hoch genug**: unter
  einer Gattung hängen bis zu 145 Positionen in einem Dutzend Ordnern, bis
  vier Ebenen tief. Flach und in einem 260px-Kasten sah man vier davon --
  der Rest wirkte schlicht nicht vorhanden (genau so gemeldet). Die Höhe ist
  deshalb `min(440px, 46vh)`, die Ordnerzeile klebt oben, und die Zahl der
  Vorlagen steht in der Quellenzeile. Der Deckel `VORLAGEN_MAX` (150) greift
  praktisch nur beim Suchen über alles.
- **Preispositionen `baukosten/` sind EINE Liste mit Häkchen** (seit
  November 2026): eine Zeile je Position, ein `data-opt-wahl` entscheidet,
  ob sie zählt (`optionZaehlt()` ist nur noch `!!opt.aktiv`). Bis dahin trug
  jede zusätzlich eine ART (Variante/Bestandteil/Zuschlag) und die Liste war
  danach in aufklappbare Gruppen geteilt -- man sah nie alle Posten auf
  einmal, obwohl genau das die Frage ist ("woraus setzt sich der Preis
  zusammen?"). Das Feld `typ` steht in älteren Dateien noch, wird aber nicht
  mehr gelesen; `migriere()` hakt einen früheren "bestandteil" an, denn der
  zählte auch ohne Häkchen. Abgehakte Zeilen bleiben SICHTBAR (Klasse `aus`)
  samt Betrag -- so sieht man, was eine Zuschaltung kostete. Die Liste ist
  ein Raster (`.bk-opt-liste > li`, sechs Spalten) und das Fenster dafür
  860px breit, damit keine Zeile umbricht. Der Kennwert ist die Summe
  Preis × Menge über alles Angehakte -- und wird NUR nachgeführt, solange
  `kennwertManuell` falsch ist. Ein von Hand getippter Kennwert setzt das
  Flag (auch aus der TABELLE, siehe `setzeFeld()`), sonst wäre er beim
  nächsten Klick auf eine Option wieder weg. Die Option-Felder laufen
  bewusst NICHT über `setzeFeld()`/`data-feld`, sondern über
  `data-opt-feld`/`aendereOption()`: sie hängen an keiner Tabellenzeile.
  `uebernimmOffeneEingabe()` kennt sie trotzdem, sonst ginge ein offenes
  Preisfeld beim Schliessen verloren.
- **Das Bearbeitungsfenster ist bewusst knapp gehalten `baukosten/`**: die
  Preispositionen tragen KEINE Überschrift (die Kopfzeile "Position ·
  Preis · Menge · Betrag" sagt dasselbe), und der Knopf
  "Von Hand überschreiben" steht IN der Zeile mit Ausmass/Einheit/Kennwert
  (`kennwertKnopfHtml()`, viertes Feld im `.bk-panel-dreispalt`). Die
  früheren Marken "rechnet aus den Preispositionen" / "von Hand gesetzt"
  sind ersatzlos weg -- grau+schreibgeschützt bzw. gelb umrandet sagt das
  Feld selbst. Bei "Kosten" steht links neben dem grossen Betrag heller und
  nicht fett derselbe OHNE MwSt (`panelKostenText()`, `.bk-kosten-netto`);
  ohne MwSt-Satz entfällt er.
- **Das Bearbeitungsfenster wird beim Tippen in Preispositionen NICHT neu
  gebaut** (`aktualisierePanelZahlen()` führt nur Zahlen, Klassen und den
  Vorlagepreis-Hinweis nach): `renderPanel()` würde den Fokus mitten im
  Preisfeld wegnehmen. Seit die Liste flach ist, wird sie GAR NICHT mehr neu
  gezeichnet -- ein Häkchen ändert nichts an der Reihenfolge. Deshalb muss
  alles, was sich beim Tippen ändern kann, IMMER im Baum stehen und nur
  ein-/ausgeblendet werden.
- **Der BKP-Katalog liegt auf NEXTCLOUD, nicht im Repo**: die vollständige
  Norm SN 506 500:2017 (920 Nummern) ist urheberrechtlich geschützt (CRB)
  und steht als `_bkp_katalog.json` in `Buero/Admin/App/Baukosten`, neben
  den Kostenschätzungen. `ladeKatalog()` holt sie nach dem Anmelden und
  legt sie im `localStorage` ab (Offline). Sie darf NIE ins Repo --
  `.gitignore` fängt eine Arbeitskopie ab. Format: `{ norm, ..., katalog:
  [[nr, titel], ...] }`, also dieselbe flache Liste wie `BKP_KATALOG`.
  Dateien mit `_` am Anfang werden in diesem Ordner nicht als Schätzung
  aufgelistet (`listFilenames()`), wie `_optionen.json`/`_absender.json` --
  hier ausserdem `_preisliste.json` und `_praesenz.json`.
- **`baukosten/bkp.js` ist nur der GRUNDKATALOG** (876 Nummern, Ausgabe
  2017, aus öffentlichen Quellen zusammengesetzt -- sein Dateikopf sagt
  woher und was bereinigt wurde). Er gilt im Demomodus (dort bewusst, die
  Demodaten passen dazu) und beim allerersten Start ohne Netz; dann warnt
  die Sync-Zeile. Er ist nachweislich ungenauer als die Norm (ihm fehlen
  57/58/59 und rund 60 Gattungen, dafür hat er die Luzerner 415.1-416.7,
  die es gar nicht gibt). Änderungen am Katalog gehören auf Nextcloud.
- **Ohne die Norm wird NICHT migriert** (`katalogIstVollstaendig()`):
  `migriereAuf2017()` würde sonst Zeilen in eigene Unterkapitel umhängen,
  bloss weil die Datei gerade fehlt. Sichtbar bleiben sie trotzdem --
  `unbekannteKnoten()` hängt jede Nummer mit Zeilen in den Baum, notfalls
  mit Ersatztitel. Dieses Sicherheitsnetz speichert nichts.
- **Ebene 4, die Gattung** ("211.5 Beton- und Stahlbetonarbeiten"), gehört
  zum Katalog und ist nicht mehr Büro-Eigenes (seit November 2026, davor
  lief alles auf der Ausgabe 1991).
- **Bestehende Schätzungen fängt `migriereAuf2017()` auf** (app.js, läuft
  aus `migriere()` bei jedem Öffnen, idempotent): Zeilen unter 2017
  gestrichenen Nummern werden zu eigenen Unterkapiteln mit ihrem alten
  Titel, eigene Unterteilungen, deren Nummer der Katalog heute selbst führt
  ("211.1"), rücken auf eine freie Kennung. `BKP_ENTFALLEN_1991` in bkp.js
  liefert die alten Titel. Nicht erkennbar und deshalb nur in der README
  dokumentiert: die sechs Nummern mit anderer BEDEUTUNG (113, 245, 248,
  257, 196/296, 298).
- **Eigene Unterkapitel `baukosten/` tragen KEINE Nummer**: unterhalb der
  Gattung hört die Norm auf, dort gliedert das Büro frei ("Wände" >
  "Innenwände", wie im Printscreen der Preisliste). "+ Unterkapitel" fragt nur
  nach dem Namen, die Kennung vergibt `naechsteUnterteilung()` -- ab **10**
  aufwärts, damit sie nie mit einer Gattung (`.0`-`.9`) kollidiert, auch
  wenn der Katalog wächst. Angezeigt wird sie nirgends: `knotenLabel()` ist
  die einzige Stelle, die entscheidet, ob eine Nummer vor dem Titel steht
  (`istEigen()`). Neue Anzeigeorte müssen darüber laufen.
- **Nummern NICHT lexikografisch vergleichen** (`nummerVergleich()`): der
  Stamm ist Text ("2" < "21" < "211"), die Abschnitte hinter den Punkten
  sind ZAHLEN -- sonst landet ".10" vor ".2", und genau dort beginnt die
  eigene Nummerierung.
- **Baumtiefe `baukosten/` ist offen**: `knotenEbene()` ist drei Stellen
  plus eine Ebene je Punkt ("211.5.10" = Ebene 5), `elterNummer()` schneidet
  entsprechend. "+ Zeile" UND "+ Unterkapitel" gibt es auf JEDER Ebene ab
  der dreistelligen Position -- in der Tabelle wie in der Kapitelansicht
  (`kapitelAktionen()`); ein Knoten darf eigene Zeilen und Unterkapitel
  gleichzeitig haben. Ein neues Unterkapitel entsteht OHNE erste Zeile (nur
  Gliederung), Löschen nimmt alles darunter mit. Die Einrückung in der
  Tabelle setzt app.js als Stil statt über feste `bk-indent-*`-Klassen (ab
  Ebene 6 gedeckelt, sonst läuft die 112px-Spalte über). Nichts darf wieder
  gegen eine feste maximale Ebene programmiert werden.
- **Ebenen-Umschalter `baukosten/` ist 1/2/3/4/Alles**, wobei "Alles" den
  Wert **9** trägt (nicht 4): 4 ist die tiefste Ebene des Katalogs, 9 heisst
  "auch die eigenen Unterkapitel".
- **Druck `baukosten/` unterscheidet nach `eigenstaendig()`**, nicht nach
  Ebene: Katalogknoten (inkl. Gattung) werden immer eigenständig gedruckt,
  eigene Unterkapitel nur mit der Option. `zeilenDavon()` zieht deshalb nur
  die Zeilen von Nachfahren hoch, die NICHT selber gedruckt werden -- sonst
  stünde dieselbe Zeile zweimal da.
- **Keine Spaltentitel am Bildschirm `baukosten/`**: die Breiten tragen
  `<col>`-Elemente (`#bkCols`), und die Tabelle braucht dafür zwingend
  `table-layout: fixed` -- ohne Kopfzeile sind `<col>`-Breiten sonst nur
  Vorschläge und die `colspan`-Gruppenzeilen ziehen die Spalten krumm.
  Was in ein Feld gehört, steht als Platzhalter darin (`label` in
  `spalten()` ist der Platzhaltertext). Der AUSDRUCK behält seine Titel.
  Achtung bei neuen Zellen: `css/style.css` setzt `td { white-space:
  nowrap }` -- Text, der umbrechen soll, braucht `white-space: normal`
  (siehe `.bk-bem-zusammen`).
- **Layout-Ausnahme `baukosten/`**: als einziges Modul bewusst NICHT im
  Karten-Layout der übrigen Apps, sondern Kennzahlen oben + dichte Tabelle
  (nur feine horizontale Trennlinien) + einblendbares Detailfenster rechts
  — eine Kostenschätzung ist eine sehr lange, zahlenlastige Liste. Die
  SCHRIFTEN bleiben die gemeinsamen aus `css/style.css`, die Farben
  stammen aus derselben Palette, werden hier aber kräftiger eingesetzt
  (Akzentblau für Hauptgruppen, weisse Eingabefelder) — bei 500+ Zeilen
  gibt durchgehendes Beige zu wenig Struktur. Dort scrollt die SEITE
  (nicht ein innerer Container): Seitenkopf + Sync-Zeile scrollen weg,
  der Block darunter klebt oben; seine gemessene Höhe steht in der
  CSS-Variable `--bk-sticky-h`, an der die Spaltentitel einrasten.
- **Druckansicht `baukosten/`**: wird als eigene Tabelle nach `#printView`
  gerendert statt die Bildschirmansicht zu drucken — die Druckregeln (alle
  Hauptgruppen, aber nur verwendete Positionen; Unterpositionen
  zusammengefasst) sind bewusst unabhängig von der eingestellten Ansicht.
  `druckSeite(opt, modul)` rendert eine Seite: ohne Modul die ganze
  Schätzung, mit Modul dieselbe Tabelle nur mit dessen Zeilen (Option "Je
  Modul eine eigene Seite"). Der Filter läuft über `summenMit()` und
  `verwendeteKnoten(filter)` — keine zweite Rendering-Logik.
- **`modellviewer/` hat ZWEI Seiten mit verschiedenem Zugang**:
  `index.html`+`app.js` ist Büro-Seite mit Nextcloud-Login wie jedes andere
  Modul; `ansicht.html`+`ansicht.js` ist die Kundenseite und lädt
  `shared/common.js` BEWUSST NICHT (sonst hätte ein Kunde den
  Einstellungen-Dialog und im Demofall das gelbe Demo-Band vor sich).
  Deshalb steht `PROXY_URL` dort ein zweites Mal -- ändert sich die Adresse
  des Proxys, muss sie an beiden Stellen nach. Gemeinsam sind nur
  `viewer.js` (rendert, baut die Bedienleiste, holt NICHTS aus dem Netz --
  `ladeModell()` bekommt eine fertige Map Dateiname -> ArrayBuffer) und
  `dateien.js` (PROPFIND/GET über eine INJIZIERTE Hole-Funktion). Diese
  Trennung ist der Grund, warum beide Seiten identisch aussehen.
- **Kundenzugang über passwortgeschützten Freigabelink** (November 2026):
  pro Modell ein Nextcloud-Freigabelink mit Passwort auf den Modellordner;
  gelesen wird mit `Authorization: Basic base64(<token>:<freigabepasswort>)`
  gegen `public.php/dav/files/<token>/`, `public.php/webdav/` und
  `remote.php/dav/public-files/<token>/` (`oeffneFreigabe()` in
  `dateien.js`). Durchprobiert werden sie AUCH NACH EINEM 401 -- `public.php`
  ist ein Front-Controller und antwortet auf einen Pfad, den diese Version
  nicht kennt, mit 401 statt 404. Genau daran scheiterte die erste Fassung
  gegen die echte Nextcloud: richtiges Passwort, Meldung "Passwort stimmt
  nicht". "Passwort falsch" gilt erst, wenn irgendwo ein 401 steht und sonst
  nur 404 (`FreigabeFehler.passwortFalsch`). Basic Auth muss UTF-8 kodieren
  (`btoa()` allein wirft bei einem Passwort mit Umlaut). Nirgends liegen
  dafür Zugangsdaten.
- **Die Kundenseite fragt NICHT auf Verdacht nach dem Passwort**
  (`starte()` in `ansicht.js`): sie versucht es immer zuerst mit leerem
  Passwort. Nur wenn das mit `GRUND.passwort` scheitert, erscheint die
  Abfrage -- eine Freigabe ohne Passwort öffnet so direkt, und eine
  unbekannte Kennung meldet sich sofort, statt den Kunden erst tippen zu
  lassen.
- **Drei Gründe statt "Passwort falsch"** (`GRUND` in `dateien.js`): bevor
  die Kundenseite etwas behauptet, fragt sie ohne Zugangsdaten `s/<token>`
  ab -- 404 heisst "diese Kennung gibt es nicht" (häufigster Fall: im Feld
  steht nicht die echte Kennung). Antwortet Nextcloud mit `MaxDelayReached`
  (als HTTP 500, Ausnahme-Name steht nur im ANTWORTKÖRPER, deshalb trägt
  `HttpFehler` ihn mit), greift die Bremse gegen Passwortraten -- und die
  zählt die IP des WORKER-PROXYS, nicht die des Kunden: ein paar
  Fehlversuche bremsen also kurz alle. Erst wenn beides ausscheidet, ist es
  wirklich das Passwort.
- **"Prüfen" im Freigabe-Dialog** geht bewusst denselben Weg wie die
  Kundenseite (`oeffneFreigabe()` mit `PROXY_URL`, ohne Login) und meldet im
  Fehlerfall die Statuscodes aller Versuche. Alles andere im Modul läuft
  über den angemeldeten Zugang und kann funktionieren, während der
  Kundenweg scheitert -- eine Prüfung darüber wäre wertlos. Die Alternative
  (Worker bekommt ein eigenes App-Passwort und prüft selbst) wurde
  verworfen: Nextcloud-App-Passwörter lassen sich nicht auf einen Ordner
  einschränken, ein Worker-Fehler wäre Vollzugriff gewesen. Das weicht
  bewusst von "kein öffentlicher Freigabelink mehr" ab -- der Unterschied:
  dort stand ein Token IM REPO, hier steht die Kennung nur im Link an den
  Kunden und ist ohne Passwort wertlos. Tokens gehören weiterhin NIE ins
  Repo.
- **Freigaben legt das Modul selbst an** (OCS, `modellviewer/app.js`): die
  einzige Stelle im Repo, die nicht WebDAV spricht
  (`ocs/v2.php/apps/files_sharing/api/v1/shares`, `?format=json`, Erfolg ist
  `ocs.meta.statuscode` 100 ODER 200). Dafür musste `worker.js` POST und den
  Header `OCS-APIRequest` zulassen -- ohne den Header lehnt Nextcloud jeden
  OCS-Aufruf ab. **`worker.js` wird von Hand deployt**: läuft noch die alte
  Fassung, kommt beim Freigeben ein 405 zurück, und `freigabeFehlerText()`
  erklärt genau das. Der Pfad für `path=` ist der Pfad AB dem persönlichen
  Dateibereich (`/Buero/Admin/App/...`), nicht der DAV-Pfad -- `ncSegments()`
  mit dem Benutzernamen wäre hier falsch.
- **Freigabepasswörter stehen in `_passwoerter.json`** im MODULORDNER, also
  eine Ebene über den Modellordnern und damit ausserhalb jeder Freigabe --
  ein Kunde kann sie nicht lesen. Das ist nötig, weil Nextcloud
  Freigabepasswörter nur als Hash hält und nie wieder herausgibt; ohne diese
  Datei könnte das Büro ein einmal gesetztes Passwort nirgends nachschlagen.
  Beim Löschen eines Modells muss der Eintrag mit weg (die Freigabe selbst
  verschwindet mit dem Ordner von allein). Das Passwort ist FREIWILLIG (seit
  November 2026, ausdrücklich so gewünscht): leeres Feld = Freigabe ohne
  Passwort, `freigabeAnlegen()` lässt das Feld dann ganz weg. Gewürfelt wird
  nichts mehr. Eine Änderung wirkt beim `change`-Ereignis wie das
  Ablaufdatum; das Feld zu LEEREN entfernt den Schutz und fragt deshalb
  vorher nach (`confirm()` in `passwortUebernehmen()`). Die Statuszeile
  benennt den Zustand ausdrücklich ("Freigegeben OHNE Passwort ..."), weil
  man ihn der Freigabe sonst nicht ansieht -- Nextcloud gibt das Feld
  `password` nicht in jeder Version zurück, deshalb zählt dort auch das
  gemerkte Passwort; verlässlich ist nur "Prüfen".
- **Mindestlänge des Passworts gehört NEXTCLOUD**, nicht der App: die
  Passwortrichtlinie (Verwaltung → Sicherheit) lehnt zu kurze Passwörter mit
  OCS-Status 400/403 ab. Vom Browser aus ist das nicht umgehbar -- die App
  schreibt deshalb KEINE eigene Mindestlänge vor und zeigt stattdessen
  Nextclouds Wortlaut samt Herkunft an (`freigabeFehlerText()`). Wer kürzere
  Passwörter will, ändert die Richtlinie dort.
- **`.form-group[hidden]` braucht eine eigene CSS-Zeile** (modellviewer/,
  wie die `.bk-*[hidden]`-Regeln in baukosten/): `.form-group` aus
  `css/style.css` setzt `display: flex` und schlägt damit die eingebaute
  Browser-Regel `[hidden] { display: none }` -- ein ausgeblendeter Block
  bleibt sonst sichtbar. Gilt für jede neue Klasse mit eigenem `display`.
- **`modellviewer/app.js` ist ein ES-Modul**, läuft aber nach dem klassischen
  `shared/common.js` -- dessen `const`/`function` auf oberster Ebene sind in
  Modulen ganz normal sichtbar. Nur so lassen sich `dateien.js`/`viewer.js`
  importieren, ohne den gemeinsamen Code anzufassen. `viewer.js` (und damit
  three.js, rund 2 MB) wird erst beim Öffnen der Vorschau dynamisch geladen.
- **three.js liegt als Kopie im Repo** (`modellviewer/vendor/`, MIT; dazu der
  Draco-Decoder, Apache 2.0): kein Build-Schritt, offlinefähig, und die
  Kundenseite meldet beim Öffnen nichts an fremde Server. Aufgelöst werden
  die Importe über eine Import-Map in BEIDEN HTML-Dateien. Herkunft und
  Update-Anleitung: `modellviewer/vendor/HERKUNFT.md`. Kommt eine
  Zusatzdatei dazu, muss sie auch in `modellviewer/service-worker.js`.
- **Schnitt `modellviewer/` clippt LOKAL, nicht global**: die Ebenen hängen
  an den Materialien (`renderer.localClippingEnabled`), nicht am Renderer --
  mit globalem Clipping würde die eingeblendete Schnittfläche sich selbst
  wegschneiden, sie liegt ja genau auf der Ebene. Dazu gehört
  `material.clipShadows = true`, sonst wirft ein halbiertes Haus weiter den
  Schatten des ganzen Baukörpers. Das Bodenraster wird mitgeschnitten, der
  Boden ebenso. Die Lage des Schnitts wird in `schnittPos` MITGEFÜHRT und
  nicht aus `plane.constant` zurückgerechnet (Vorzeichenfalle: die Normale
  dreht beim Umkehren mit).
- **Norden ist -Z im `modellviewer/`** (Osten +X, oben +Y): daran hängt der
  gerechnete Sonnenstand (`sonnenstand()` in `viewer.js`, Verfahren der
  NOAA, Ort fest Zürich, Sommerzeit selbst gerechnet statt über die
  Zeitzone des Browsers -- ein Kunde kann anderswo sitzen). Die Konvention
  ist nicht frei gewählt: glTF ist auf Y-oben mit -Z nach vorne festgelegt,
  und die Z-oben-Drehung (-90° um X) macht aus dem in Schweizer Plänen nach
  Norden zeigenden +Y genau -Z. Start ist der 21. Juni, 15 Uhr -- dort steht
  die Sonne fast genau dort, wo sie früher fest eingebaut war (rund 60° hoch
  aus Südwesten); ein festes Datum statt "heute", sonst geht ein Modell im
  Dezember im Streiflicht auf. Die Einstellungen leben nur in der Sitzung,
  nichts davon steht in `modell.json`.
- **Der Schieber "Aufhellung" hängt am HIMMELSLICHT, nicht an
  `scene.environment`**: die Umgebung wirkt in three.js nur auf
  `MeshStandardMaterial` (`material.isMeshStandardMaterial ? scene.environment
  : null` im Renderer), also auf glTF. Ein OBJ bekommt vom `MTLLoader`
  Phong-Material und sieht von ihr nichts -- dort hing alles Licht
  ausserhalb der Sonne am Himmelslicht mit 0.35, und Innenräume waren
  praktisch schwarz (gemessen: Grauwert 37 von 255). Es steht deshalb neu
  bei 1.28. Wer die Helligkeit anders verteilen will, muss diesen
  Unterschied mitdenken, sonst wirkt eine Änderung nur bei der Hälfte der
  Modelle.
- **Z-oben wird NICHT geraten** (`zUp` in `modell.json`): an den blossen
  Abmessungen sind ein hohes Haus und ein liegender Baukörper nicht zu
  unterscheiden. Das Büro setzt das Häkchen beim Hochladen, glTF ist auf
  Y-oben festgelegt, viele CAD-Exporte auf Z.
- **OBJ: auf die Beidateien warten** (`warteAufBeidateien()` in `viewer.js`):
  der OBJLoader meldet "fertig", sobald die Geometrie steht -- die Texturen
  aus der `.mtl` laufen dann noch, und das Modell erscheint so lange SCHWARZ
  (zugewiesener, aber leerer Bildspeicher). Der glTF-Weg wartet selbst.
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
- **Eine Pendenz, mehrere Zuständige**: `person` in `pendenzen.json` ist
  eine LISTE von Keys (ältere Dateien: ein einzelner Key -- `personenListe()`
  in `pendenzen/app.js` akzeptiert beides, geschrieben wird immer eine Liste
  oder `null`). Eine Pendenz wird NIE je Person dupliziert: es gibt einen
  Eintrag und ein Häkchen. `null` heisst "geht alle an" -- sind alle
  aktuellen Mitarbeitenden getaggt, normalisiert `normalisierePersonen()`
  genau darauf, und die Pendenz zeigt dann keinen Kürzel-Tag. `null`
  erscheint deshalb in JEDEM Personenfilter, nicht nur unter "Alle", und im
  Bearbeiten-Modus stehen alle Kürzel als gewählt da (`pendenzPersonen()`).
  "Niemand" und "alle" sind derselbe Zustand -- bewusst, eine leere Auswahl
  gibt es nicht.
- **Pendenzen aus `protokoll/`**: ein Stichpunkt trägt in `kuerzel` eine
  LISTE von Kürzeln (ältere Protokolle einen einzelnen String --
  `kuerzelListe()` akzeptiert beides, geschrieben wird immer das Array).
  Daraus entsteht GENAU EINE Pendenz je Stichpunkt mit allen Zuständigen,
  ID `protokoll:<datei>:<bullet>`. `normalisierePersonen()` ist dafür aus
  `pendenzen/app.js` kopiert (wie der ganze Pendenzen-Zugriff dort).
  `syncInternePendenzen()` führt die kurzlebigen IDs `...:<personKey>` aus
  einer Zwischenfassung wieder zusammen (erledigt nur, wenn alle es waren)
  -- diese Migration darf nicht wegfallen, solange noch `pendenzen.json`
  aus jener Fassung im Umlauf sind. `protokoll/pdf.js` bleibt eigenständig
  und normalisiert die Kürzel-Liste selbst (`kuerzelZeile()`).
- **Kilometer-Quittung `quittung/km.js`** nutzt OpenStreetMap (Nominatim,
  OSRM, OSM-Kacheln), NICHT Google Maps: die Google-APIs brauchen einen
  Schlüssel (der hier im öffentlichen Repo stünde) plus Billing, und vor
  allem käme von einem eingebetteten Google-Fenster gar kein Bild ins PDF.
  Die drei OSM-Dienste schicken CORS-Header -- nur deshalb lässt sich das
  Canvas mit `crossOrigin="anonymous"`-Kacheln auslesen (`toDataURL`). Die
  Karte wird selbst gezeichnet statt über eine Kartenbibliothek, damit genau
  das Bildschirmbild ins PDF wandert. Die Quellenangabe gehört aufs Bild
  (Lizenz). Fahrzeuge/Ansätze kommen aus `config.json` (`fahrzeuge`), mit
  eingebautem Fallback. Die Fahrt ist eine PUNKTFOLGE (`kmOrte`: Start,
  beliebig viele Zwischenstopps, Ziel) -- `routeSuchen()` nimmt die ganze
  Liste. OSRM liefert Alternativen nur bei genau zwei Punkten und auch dann
  nur, wenn es wirklich eine ähnlich gute zweite Strecke gibt (gemessen:
  Zürich -> Bönigen hat auch mit `alternatives=3` genau eine). Eine andere
  Strecke erzwingt man deshalb über einen Zwischenstopp, nicht über mehr
  Alternativen. Kurzadressen für Dateiname/Verwendungszweck kommen aus
  Nominatims `addressdetails=1` (`kurzAdresse()`) -- aus `display_name` zu
  raten geht schief, dessen erster Teil ist die Hausnummer. Tests mocken die drei Dienste -- die Mocks MÜSSEN
  CORS-Header mitschicken, sonst ist das Canvas tainted und der PDF-Teil
  schlägt fehl; zusätzlich gibt es einen Lauf gegen die echten Dienste.
- **Exportdateien für fremde Programme mit BOM**: `quittung/buchungen.txt`
  (Banana-Import) wird als UTF-8 **mit** BOM geschrieben, sonst rät Banana
  beim Import auf ANSI/UTF-16 und zerlegt die Umlaute. Beim Anhängen wird
  ein vorhandenes BOM zuerst entfernt (`stripBom()`), damit es genau einmal
  am Dateianfang steht. Gleiches gilt, falls je weitere Dateien für externe
  Buchhaltungs-/Tabellenprogramme erzeugt werden.
- **Kein öffentlicher Freigabelink mehr**: ALLE Module (seit neuem auch
  `zeiterfassung/dashboard/`, die Auswertung) lesen und schreiben
  ausschliesslich über den angemeldeten Zugang. Die Auswertung war die
  letzte Ausnahme und hatte einen Share-Token im öffentlichen Repo stehen.
  Falls je wieder ein Freigabelink erwogen wird: nicht ins Repo.
- **Abgeschlossene Monate `finanzplanung/`** (`istSaldo: { monat, betrag }`,
  `abgeschlossenBis()`): was vorbei ist, ist keine Planung mehr -- dort
  zählt der tatsächliche Kontostand. Der Knopf trägt den bis dahin
  berechneten Saldo als Istwert im laufenden Monat ein und löscht die
  Beträge aller Monate bis und mit diesem. `berechneSalden()` liefert davor
  deshalb `null` (nicht 0): die Beträge sind weg, eine gerechnete Zahl wäre
  erfunden -- jede neue Anzeigestelle muss das abfangen. Es gibt GENAU
  EINEN solchen Punkt pro Jahr, nicht einen je Monat: zwei Istwerte würden
  sich widersprechen, sobald dazwischen noch etwas geplant ist. Monatliche
  Zeilen tragen nur EINEN Betrag für alle zwölf Monate und lassen sich gar
  nicht teilweise löschen -- sie werden in den abgeschlossenen Monaten
  bloss nicht mehr gezeigt und nicht gezählt; `rowJahresTotal()` zählt
  darum nur die offenen Monate. Der Knopf gilt nur fürs LAUFENDE Jahr (in
  einem vergangenen hiesse "bis heute" das ganze Jahr). Monat und Betrag
  werden VOR dem `mutate()` festgehalten, sonst täte mutateFn in seinen
  zwei Durchläufen Verschiedenes.
- **Prozent-Zeilen `baukosten/`**: eine Unterposition kann statt
  "Ausmass × Kennwert" ein Prozentsatz der Baukosten sein (fürs
  Architektenhonorar). Es gibt bewusst nur EINE Bemessungsgrundlage
  (`BASIS_ART`): BKP 1–9 ohne die Honorargruppen x9x. Prozent-Zeilen zählen
  NIE in ihre eigene Grundlage — BKP 291 liegt selbst in Hauptgruppe 2,
  sonst gäbe es einen Zirkelschluss (`basisBetrag()`). Ebenfalls draussen:
  Hauptgruppe 0.
- **MwSt UND Rundung `baukosten/` sitzen an GENAU einer Stelle**
  (`zeilenKosten()`): Kennwerte werden exklusive erfasst, die Kostenspalte
  und alle Summen zeigen inklusive und auf 100 Fr. gerundet. Alles darunter
  (`einfacheKosten`, `zeilenNetto`, `basisBetrag`) rechnet netto und
  ungerundet, alles darüber ist inklusive und gerundet. Der Satz steht
  pro Schätzung in den Kopfdaten (`data.mwst`, neue Schätzungen 8.1);
  Dateien ohne das Feld bekommen 0, weil dort die Kennwerte noch inklusive
  erfasst waren.
- **JEDE POSITION wird auf 100 Fr. gerundet** (`aufHundert()`, November
  2026): eine Kostenschätzung ist nie frankengenau, "CHF 616" täuscht eine
  Genauigkeit vor, die es nicht gibt. Gerundet wird der Betrag INKLUSIVE
  MwSt -- genau die Zahl der Kostenspalte --, damit sind auch jede
  Gruppensumme, die Modulsummen, das Gesamttotal und der Ausdruck
  Vielfache von 100 und das Total ist exakt die Summe der angezeigten
  Zeilen. Die Bandbreiten-Kachel rundet ebenfalls (sonst stünde "219'075"
  neben lauter Hunderterzahlen). Eine Zeile unter 50 Fr. wird damit zu 0
  und zeigt eine leere Kostenzelle -- ausdrücklich so gewünscht, solche
  Positionen gibt es in einer Baukostenschätzung nicht. Neue Anzeigestellen
  MÜSSEN über `zeilenKosten()` laufen, sonst stehen gerundete und
  ungerundete Zahlen nebeneinander.
- **Zeilen aus der Preisliste werden NICHT gelöscht `baukosten/`**
  (`ausVorlage()`, November 2026): kein "Zeile löschen" im
  Bearbeitungsfenster und kein × in der Tabellenzeile; `loescheZeile()`
  hat denselben Riegel, damit kein anderer Weg daran vorbeiführt.
  Stattdessen "Vorlage lösen" (`loeseVorlage()`): das entfernt NUR
  `zeile.vorlage`, Beschrieb/Einheit/Preispositionen bleiben stehen, und
  danach ist es eine Zeile von Hand wie jede andere. Ohne diesen Ausweg
  wäre ein Fehlklick auf eine Position der Preisliste für immer in der
  Datei -- `erfassePreislistePosition()` legt mit EINEM Klick eine Zeile
  an.
- **Dasselbe Feld an zwei Orten braucht ZWEI Attribute `baukosten/`**
  (`modulSelectHtml(zeile, klasse, imPanel)`, November 2026 als Bug
  gemeldet): die Tabelle liest ihre Felder über `data-feld` plus die
  umgebende `tr.bk-sub` (`onBodyChange()`), das Bearbeitungsfenster über
  `data-panel-feld` (`onPanelChange()`) -- dort gibt es keine Zeile darum
  herum. Das Modul-Dropdown trug an BEIDEN Orten `data-feld`; im Fenster
  fiel die Auswahl damit durch beide Wege, auch durch
  `uebernimmOffeneEingabe()` (findet ohne `tr.bk-sub` kein Ziel), und war
  beim nächsten `renderPanel()` wieder auf "–". Jedes neue Feld, das in
  beiden Ansichten steht, muss das Attribut vom Ort abhängig setzen.
- **Module `baukosten/` werden separat ausgewiesen**: ein Modul ist ein
  separat zu ENTSCHEIDENDER Teilbereich ("Küche ersetzen"), nicht eine
  Aufteilung der ganzen Schätzung -- der Hauptteil der Kosten trägt kein
  Modul. Unter der Tabelle steht deshalb das Total der Positionen OHNE
  Modul, darunter je Modul eine Zeile, zuletzt das Gesamttotal; die
  Kennzahl-Kacheln stehen in derselben Reihenfolge. Die Beträge im Baum (Positions- und
  Gruppenzeilen) bleiben dagegen vollständig — die Aufteilung passiert nur
  im Fuss, in den Kacheln und in den optionalen Modulspalten. Die frühere
  Unterscheidung "Im Total"/"Zusätzlich" samt violettem "+" ist entfernt;
  alle Module sind gleich.
- **Bemerkungen `adressliste/` sind ein Verlauf**: `bemerkungen` ist ein
  Array `[{ at, von, text }]`, neueste zuoberst -- kein Freitextfeld mehr.
  Gelesen wird über `bemerkungenListe()`, das den FRÜHEREN Freitext-String
  weiterhin akzeptiert und als einen Eintrag liefert (Datum/Person aus
  `updatedAt`/`updatedBy`); bestehende Dateien wandern beim nächsten
  Speichern von selbst ins neue Format, es muss keine angefasst werden.
  Tabelle, Filter und CSV-Export gehen über `bemerkungenText()`.
- **Demomodus**: ohne gespeicherte Zugangsdaten antwortet statt des
  Worker-Proxys eine Attrappe (`demoFetch()` in `shared/common.js`, Daten
  aus `demo/seed.json`), Änderungen landen im `localStorage`. Der
  Einstiegspunkt sitzt bewusst auf Höhe von `proxyFetch()` — kein Modul
  kennt den Demomodus, alle elf funktionieren unverändert. `isConfigured()`
  ist deshalb im Demomodus `true`. Siehe README. EINZIGE Ausnahme:
  `zeigeFreigabe()` in `modellviewer/app.js` fragt `istDemo()` ab und
  blendet das Freigeben aus -- eine Nextcloud-Freigabe lässt sich nicht
  nachbilden, und ein Fehlerdialog wäre dort die schlechtere Antwort.
- **Gemeinsamer Code**: `shared/common.js` (Nextcloud-Login/WebDAV,
  Einstellungen-Dialog, zentrale Konfiguration, Service-Worker-Registrierung
  mit Auto-Update). `localStorage` ist Origin-weit gültig — einmal
  eingeloggt gilt es in allen Modulen.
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
  alle Tabs zu sind -- und auf derselben Adresse liegen elf Module.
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

- Im Demomodus fehlen noch Beispieldaten für **Wettbewerbsprogramme** und
  **Quittung** (dort nur Kontenplan/Kategorien, keine Belege) — die Module
  starten leer, man kann aber Einträge anlegen. (Der Modellviewer hat seit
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
