# Hinweise für Claude Code: `baukosten/` (Kostenschätzung nach BKP)

Diese Datei wird nur geladen, wenn Claude mit Dateien in diesem Ordner
arbeitet -- sie hält die Eckpunkte fest, die NUR dieses Modul betreffen.
Was für alle Module gilt (Demomodus, `shared/common.js`, Worker-Proxy,
Nextcloud-Pfade, Service Worker und `?v=`), steht weiterhin in der
`CLAUDE.md` im Repo-Root; das Nutzerverhalten steht in der `README.md`.

**Diese Datei aktuell halten**: Ändert sich hier etwas Wichtiges, wird sie
im selben Zug angepasst -- modulspezifische Eckpunkte gehören hierher, nicht
in die Root-Datei.

## Architektur-Eckpunkte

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
- **Fragen (?) und Notizen (!) `baukosten/`** (`fragen` und `notizen`, je
  `{ "<nr>": { von, text } }`, `MARKER`/`markerHtml()`/`markerEintrag()`
  mit `art` = "frage"|"notiz" als Schalter, Dezember 2026): die beiden
  runden Felder neben dem Kästchen. Die Frage ist ein Hinweis an die andere
  Person (rot), die Notiz ein Hinweis zur Position für beide (blau,
  `.bk-notiz`; auf der dunkelblauen L1-Zeile umgekehrt heller Kreis). Beide
  hängen wie das Häkchen an der NUMMER, nicht an der Zeile -- gefragt wird
  zu einer Position, nicht zu jeder Zeile im Bearbeitungsfenster. Eine
  GRUPPE darf einen eigenen Eintrag tragen, der sich NICHT nach unten
  vererbt; angezeigt wird zusätzlich, wie viele im Ast offen sind
  (`--frage-staerke`, voll ab `FRAGEN_VOLL`). Ein Eintrag ist UNABHÄNGIG
  vom Häkchen -- deshalb hat der Fortschrittsbalken bewusst KEIN rotes
  Segment, es würde dieselbe Position zweimal zählen. Alles, was die Frage
  kennt (`statusBerechnen()`: `eigeneNotiz`/`notizen`/`notizenListe` neben
  `eigeneFrage`/`fragen`/`fragenListe`; `migriere()`, Umhängen und Löschen
  von Nummern, `ohneStand()`, `standUnterschied()`/`standMeldung()`,
  `panelStandText()`), kennt die Notiz mit -- wer einen dieser Orte
  anfasst, fasst beide Töpfe an. `aktualisiereStandAnzeige()` räumt vor dem
  `outerHTML`-Tausch ALLE `.bk-frage`-Geschwister weg, nicht nur eines.
- **Ein Klick ÖFFNET den Dialog** (`#markerOverlay`, `oeffneMarkerDialog()`,
  `setzeMarker()`, Dezember 2026) -- vorher nahm er eine bestehende Frage
  samt Wortlaut weg (`prompt()` beim Stellen, Löschen beim zweiten Klick),
  und so gingen Notizen verloren. Jetzt: Text drin = Zeichen leuchtet, leer
  gespeichert oder "Entfernen" = Eintrag weg. Ändern darf jede Person, der
  URHEBER (`von`) bleibt dabei der bisherige -- nur ein neuer Eintrag
  bekommt `meinKuerzel()`. z-index 85: über Bearbeitungsfenster (70) und
  Vorlagen-Auswahl (80), unter dem Fragen-Kasten (90). Esc schliesst
  zuerst diesen Dialog (`markerDialog` ist dann gesetzt), erst danach die
  übrigen. Gelesen wird über `markerEintrag()`, das die ALTE Form (nur das
  Kürzel als String) weiterhin annimmt; `migriere()` schreibt sie um, die
  Datei heilt sich beim nächsten Speichern selbst. `markerKennung()`
  vergleicht Kürzel UND Text -- seit dem Dialog ist "umformuliert" im
  Live-Takt der Normalfall, nicht mehr die Ausnahme.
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
  Kennung von `_app_anwesenheit.json`; `listFilenames()` baut jetzt darauf auf.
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
- **Anwesenheit `baukosten/`** (`_app_anwesenheit.json`, `zeigePraesenz()`): die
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
- **Stammdateien heissen `_vorlage_<was>.json` und `_app_anwesenheit.json`**
  (Dezember 2026, ausdrücklich so gewünscht: "für später verständlich", und
  die Anwesenheitsdatei soll sich sichtbar von den Vorlagen unterscheiden).
  `_vorlage_` = die vier Kalkulationsgrundlagen, die das Büro pflegt;
  `_app_` = schreibt die App selbst, niemand fasst es an. Alte Namen:
  `_bkp_katalog`, `_preisliste`, `_buerovorlagen`, `_kennwerte_grob`,
  `_praesenz`. `fetchStammdatei()` liest bei 404 noch den alten Namen
  (`STAMMDATEI_ALT`), damit das Umbenennen auf Nextcloud von Hand und zu
  einem beliebigen Zeitpunkt passieren kann; geschrieben wird nur noch
  neu. Die App benennt auf Nextcloud NICHTS um (echte Dateien sind tabu).
  Den Übergang nach ein paar Wochen entfernen -- `.gitignore` führt beide
  Namensfamilien, damit keine Arbeitskopie ins Repo rutscht.
- **Vorlagen aus der Preisliste `baukosten/` liegen ebenfalls auf NEXTCLOUD**
  (`_vorlage_preisliste.json`, `ladePreislisteBeiBedarf()`): die
  Preisdatenbank des Büros, gehört so wenig ins Repo wie die Norm
  (`.gitignore` fängt eine Arbeitskopie ab). Sie erscheint NUR angemeldet:
  im Demomodus wird sie bewusst nicht geladen -- dort gilt weiter der grobe
  Grundkatalog aus bkp.js mit den Demodaten. FREIWILLIG: fehlt sie,
  verschwindet nur der Vorlage-Block im Bearbeitungsfenster -- jede andere
  Stelle muss ohne sie weiterfunktionieren.
- **Die Vorlage wird beim ANLEGEN gewählt, nicht im Bearbeitungsfenster**
  (`oeffneVorlagenWahl()`, `#vorlagenOverlay`): "+ Zeile" fragt zuerst "Was
  soll dazu?" -- Vorlage oder leere Zeile --, danach geht es im Fenster nur
  noch um die Zahlen. Dort steht bloss noch die Herkunft. Grund: beides
  zusammen war zu dicht, und die Auswahl gehört zur Frage "was erfasse ich
  hier", nicht zu "wie viel davon". Den Knopf "Andere Vorlage" gibt es
  seit Dezember 2026 NICHT mehr (ausdrücklich so gewünscht): seit die
  Gliederung der Preisliste im Baum steht, klickt man die richtige
  Position an. Nur eine Zeile OHNE Vorlage bietet "Vorlage wählen"
  (`vorlage-wechseln`), über denselben Dialog.
- **Bürovorlage `baukosten/`** (`_vorlage_buero.json`, `buerovorlageFuer()`,
  `schreibeZeileInBuerovorlage()`, `buerovorlagenZeileHtml()`, Dezember
  2026): die EIGENE Fassung der Preisliste -- je Preislisten-Position
  (`pfad`) HÖCHSTENS EINE Zusammenstellung der Bestandteile, OHNE Namen.
  Mehrere benannte Varianten je Position waren kurz gebaut und wurden auf
  Wunsch wieder auf eine reduziert ("Bürovorlage" ist das Ganze, nicht der
  einzelne Eintrag). In der Zeile `vorlage: { quelle: "buero", pfad }`;
  `ausVorlage()` bleibt wahr (Löschschutz). Umschalten über die Auswahl
  im Fenster geht durch `uebernimmVorlage(pfad, { buero })` und ERSETZT
  die Bestandteile -- nie gemischt (Äpfel und Birnen, ausdrücklich so
  gewünscht); Ausmass, Beschrieb und Platz im Baum bleiben. NUR im
  Büro-Stand sind Bestandteile bearbeitbar (`optionenBlockHtml()` mit
  Klasse `buero`: Text- und Einheitenfelder, `data-opt-weg`, "+ Bestandteil"
  -> `ergaenzeOption()`/`entferneOption()`); die der Preisliste bleiben
  an-/abwählbar mit Preis und Menge. Schreiben geht IMMER über
  `schreibeBuerovorlagen()`: Datei frisch lesen, die eine Position
  einsetzen, `putFile()` -- sonst überschreibt man die Position, die die
  andere Person eben aufgenommen hat. Die Schätzung hält eine KOPIE; eine
  entfernte Büro-Fassung lässt die Zeile verwaist zurück ("nicht mehr
  vorhanden" in der Auswahl, erneut aufnehmen möglich). Geladen wird die
  Datei mit der Preisliste (`ladePreislisteBeiBedarf()`), im Demomodus und
  im groben Aufbau gar nicht.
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
  VIRTUELL und entstehen JE GERÄT aus `_vorlage_preisliste.json`. Scheitert das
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
- **"Optionen" heissen in der Oberfläche BESTANDTEILE** (bis Dezember 2026
  "Preispositionen"): um eine 18-cm-Betonwand zu erstellen, braucht es
  Beton, Betonstahl, Schalung, Abschalung -- das sind keine Optionen,
  sondern die Posten, aus denen sich der Preis zusammensetzt. Umbenannt,
  weil "Position" schon die Zeile im Baum ist und die zwei Ebenen nicht
  denselben Namen tragen sollen (ausdrücklich so gewünscht). Der Schlüssel
  in den Dateien bleibt `optionen` (wie `verifiziert`/"Vieraugenprinzip"),
  sonst müsste jede bestehende Schätzung umgeschrieben werden -- und im
  Code heissen die Funktionen weiterhin `optionen…`.
- **Bürovorlagen `baukosten/`** (`_vorlage_buero.json` neben den
  Schätzungen, `{ varianten: [{ id, pfad, name, einheit, optionen, von,
  geaendert }] }`, Dezember 2026): eigene Zusammenstellungen von
  Bestandteilen zu einer Preislisten-Position, büroweit und in jeder
  Schätzung wählbar. `pfad` ist der Pfadtext der Position -- daran hängt
  die Bürovorlage, so taucht sie überall auf, wo die Position angeboten
  wird (Auswahl "Was soll dazu?" unter dem Original mit Marke
  `.bk-vorlage-buero`, Suche auch nach ihrem Namen; im Fenster die Auswahl
  `[data-buero-wahl]` "Preisliste | Bürovorlage: …"). In der Zeile steht
  `vorlage: { quelle: "buero", pfad, variante: <id> }`; `ausVorlage()`
  bleibt wahr (Löschschutz, Platz im Baum, Beschrieb wie beim Original).
  WECHSELN ERSETZT die Bestandteile (`uebernimmVorlage(pfad, { variante })`),
  nie mischen -- sonst vergleicht man Äpfel mit Birnen (so gewünscht); das
  Ausmass bleibt. Die Schätzung hält wie bei der Preisliste eine KOPIE:
  eine später geänderte Bürovorlage ändert keine bestehende Zeile, dafür
  gibt es "Bürovorlage speichern" (schreibt die Bestandteile der Zeile
  zurück und setzt `vorlagePreis` = `preis`). NUR im Bürovorlagen-Stand
  sind Bestandteile bearbeitbar (`.bk-opt-liste.buero`: Text und Einheiten
  als Felder, × und "+ Bestandteil", `ergaenzeOption()`/`entferneOption()`
  prüfen `istBuerovorlage()`); die der Preisliste sind, was sie sind.
  Schreiben geht IMMER über `schreibeBuerovorlagen()`: Datei frisch lesen,
  eine Änderung einsetzen, `putFile()` (mit Längenprüfung) -- sonst
  überschriebe man die Bürovorlage, die die andere Person eben angelegt
  hat. Löschen lässt Zeilen, die sie benutzen, mit ihrer Kopie stehen; die
  Auswahl sagt dort "nicht mehr vorhanden", die Knöpfe sind aus, zurück
  zur Preisliste geht weiter. Geladen wird sie mit der Preisliste
  (`ladePreislisteBeiBedarf()` ruft `ladeBuerovorlagen()`); 404 heisst
  "noch keine" und ist still. Namen werden per `prompt()` erfragt (wie
  Titel von Kapiteln), der Urheber ist `meinKuerzel()`.
- **Ohne Ausmass zählt eine Zeile mit BESTANDTEILEN nichts**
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
- **Nach dem PUT wird die LÄNGE geprüft** (`putFile()`/`dateiLaenge()`,
  November 2026, nachdem eine Schätzung auf Nextcloud abgeschnitten war):
  reisst ein PUT mitten im Hochladen ab (Netz weg, Tab zu, Seite neu
  geladen), behält Nextcloud das BRUCHSTÜCK -- die Datei ist dann irgendwo
  abgeschnitten und als JSON kaputt. `res.ok` sagt darüber nichts: die
  Antwort kommt erst, wenn die Anfrage durch ist; reisst sie vorher ab,
  wird `res.ok` gar nie gelesen. Deshalb danach ein PROPFIND mit
  `getcontentlength` (ein paar hundert Bytes, nicht die ganze Datei) und
  Vergleich mit `TextEncoder().encode(text).length`. Stimmt es nicht, wirft
  `putFile()`: `letzteSpeicherungOk` bleibt falsch, `holeFremdenStand()`
  überschreibt den lokalen Stand damit NICHT, und die Sync-Zeile nennt die
  Byte-Zahlen. Liefert der Server keine Länge, wird weder Erfolg behauptet
  noch Alarm geschlagen -- sonst stünde bei jedem Speichern ein falscher
  Fehler.
- **Das Auto-Update lädt NICHT neu, solange geschrieben wird**
  (`setReloadWaechter()` in `shared/common.js`, `laufendeSchreibvorgaenge`
  hier): `registerServiceWorkerWithAutoUpdate()` rief
  `window.location.reload()` bedingungslos, sobald ein neuer Service Worker
  übernahm -- lief gerade ein PUT, wurde er mitten im Hochladen abgebrochen.
  Gezählt wird ab dem EINREICHEN in `mutate()`, nicht erst wenn der PUT
  läuft: auch eine noch wartende Änderung darf nicht verloren gehen. Der
  Wächter ist auf 30 s gedeckelt, damit ein hängengebliebener Zähler das
  Update nicht für immer aufhält. Wer in einem ANDEREN Modul im Hintergrund
  schreibt, sollte denselben Wächter setzen.
- **Eine Datei, die sich nicht lesen lässt, VERSCHWINDET NICHT**
  (`refreshAlle()`, November 2026 als "meine Berechnung ist weg, obschon das
  json noch im Nextcloud-Ordner liegt" gemeldet): davor machte ein Fehler
  beim Laden aus dem Eintrag ein `null`, und `geladen.filter(Boolean)`
  nahm ihn aus der Liste UND aus dem Cache -- sichtbar war nur ein
  `console.warn`. Ein einziger misslungener GET (oder kaputtes JSON)
  genügte also, damit eine Schätzung spurlos aus der Oberfläche fiel,
  während die Datei unberührt auf Nextcloud lag.
  Jetzt bleibt der Eintrag als `{ filename, fehler }` stehen, die Liste
  zeigt ihn mit Dateiname und Grund (`.bk-list-kaputt`), und die Sync-Zeile
  sagt es statt "Synchronisiert". Er ist NICHT anklickbar (`oeffne()`
  bricht ab): ohne gelesenen Inhalt gäbe es nichts zu zeigen, und ein
  Speichern darüber würde die Datei auf Nextcloud überschreiben. Sein Name
  zählt in `uniqueFilename()` mit, damit keine neue Schätzung ihn bekommt.
  Wer `schaetzungen` anfasst, muss ab jetzt mit Einträgen OHNE `data`
  rechnen.
- **`migriere()` darf nicht werfen** (dieselbe Meldung): wirft es auch nur
  an einer Stelle, fällt die ganze Datei in den Fehlerzweig. Die Formen
  werden deshalb am Anfang zurechtgerückt (`positionen`, `module`,
  `eigenePositionen`, `haken`, `fragen`), und `positionen[nr]` wird auf ein
  Array gezwungen -- ein `.forEach` auf etwas anderem war die
  wahrscheinlichste Falle. Lieber ein Feld zurechtrücken als eine Schätzung
  verlieren.
- **Der BKP-Katalog liegt auf NEXTCLOUD, nicht im Repo**: die vollständige
  Norm SN 506 500:2017 (920 Nummern) ist urheberrechtlich geschützt (CRB)
  und steht als `_vorlage_bkp_katalog.json` in `Buero/Admin/App/Baukosten`, neben
  den Kostenschätzungen. `ladeKatalog()` holt sie nach dem Anmelden und
  legt sie im `localStorage` ab (Offline). Sie darf NIE ins Repo --
  `.gitignore` fängt eine Arbeitskopie ab. Format: `{ norm, ..., katalog:
  [[nr, titel], ...] }`, also dieselbe flache Liste wie `BKP_KATALOG`.
  Dateien mit `_` am Anfang werden in diesem Ordner nicht als Schätzung
  aufgelistet (`listFilenames()`), wie `_optionen.json`/`_absender.json` --
  hier ausserdem `_vorlage_preisliste.json` und `_app_anwesenheit.json`.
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
- **Der AUFBAU einer Schätzung** (`data.aufbau`, Dezember 2026):
  `"detailliert"` (der volle Katalog, bisheriges Verhalten) oder `"grob"`
  (nur die einstelligen Hauptgruppen 0-9, darunter frei erfasste
  Kennwert-Zeilen -- Detailgrad einer Vorstudie). `migriere()` setzt alles,
  was nicht genau `"grob"` ist, auf `"detailliert"`: eine bestehende Datei
  ohne das Feld bleibt damit exakt, wie sie ist, und ein Tippfehler nimmt
  nie den Baum weg.
  **NICHT "Vorlage" nennen** -- das Wort gehört den Positionen der
  Preisliste (`oeffneVorlagenWahl()`, `zeile.vorlage`); in Oberfläche und
  Code heisst es "Aufbau".
  Der Unterschied läuft über ZWEI Stellen, nicht über verstreute
  Ebenen-Schranken: `alleKnoten()` (im groben Aufbau nur die einstelligen
  Katalogknoten, keine Gliederung der Preisliste) und `darfZeilenTragen(nr)`
  -- im detaillierten Aufbau `knotenEbene(nr) >= 3`, im groben
  `knotenEbene(nr) === 1`. Jede neue "wo darf erfasst werden"-Frage gehört
  dorthin, nicht nochmals als `knotenEbene(...) < 3` in den Code.
  `ladePreislisteBeiBedarf()` und `vorlagenMoeglich()` steigen im groben
  Aufbau aus -- die 6 MB wären vollständig umsonst.
- **Kennwerte für den groben Aufbau** (`_vorlage_kennwerte_grob.json`,
  `ladeKennwerte()`/`oeffneKennwertWahl()`, Dezember 2026): das Gegenstück
  zur Preisliste, nur fürs Grobe -- eine Liste von Richtwerten je
  Hauptgruppe, aus der "+ Zeile" eine vorausgefüllte Zeile anbietet.
  Unterschiede zur Preisliste, bewusst:
  - sie ist ein paar KILOBYTE statt 6 MB und wird deshalb schon beim ÖFFNEN
    einer groben Schätzung geholt (nicht erst beim Erfassen);
  - sie hat keine Ordner, keine Preispositionen und kein
    `zeile.vorlage` -- übernommen werden Beschrieb, Einheit und Kennwert als
    KOPIE, danach ist es eine Zeile von Hand wie jede andere. Es gibt also
    auch nichts zu "lösen" und keinen Löschriegel.
  - eigener, kleiner Dialog (`#kennwertOverlay`) statt eines Zweigs in
    `oeffneVorlagenWahl()`: dort hängt alles an Ordnerbaum, Suche und
    Optionen, davon trifft hier nichts zu. Die LISTENSTILE
    (`.bk-vorlage-liste` usw.) sind wiederverwendet -- sie benutzen nur
    globale Farbtokens, nicht die auf `#editorView` erklärten.
  Das **Ausmass bleibt leer** und bekommt den Fokus: der Richtwert sagt, was
  ein m³ kostet, nicht wie viele es sind. Ein Eintrag mit `"prozent": true`
  wird eine Prozent-Zeile (`basis = BASIS_ART`, Richtwert als Prozentsatz).
  FREIWILLIG wie die Preisliste: beim 404 schliesst sich die Auswahl selbst
  und legt die Zeile direkt an (`kennwerteFehlt`), ein NETZfehler wird im
  Dialog gemeldet und lässt sich wiederholen.
- **Ob eine vorhandene Zeile ANGEZEIGT wird, hängt nie an der Ebene**
  (`renderTabelle()`, Dezember 2026): bis dahin zeigte die Tabelle die
  eigenen Zeilen eines Knotens nur ab `knotenEbene >= 3`. Eine Zeile auf
  einer Haupt- oder Elementgruppe war damit unsichtbar und zählte trotzdem
  ins Total -- im groben Aufbau wäre das JEDE Zeile, und nach einem Wechsel
  Grob -> Detailliert verschwänden alle bisherigen. Die Schranke gilt nur
  noch für die "+"-Knöpfe.
- **Der Aufbau lässt sich nur in EINE Richtung frei wechseln**
  (`uebernimmKopfDialog()`, `grobHindernisse()`): Grob -> Detailliert immer,
  Detailliert -> Grob nur, solange unterhalb der Hauptgruppen nichts steht.
  Umgehängt wird NICHTS -- wohin eine Zeile aus "211.5" gehört, darf die App
  nicht raten. Der Dialog bleibt bei der Ablehnung offen und speichert
  nichts.
- **Im groben Aufbau ist der Ebenen-Umschalter weg, die Kapitelansicht
  bleibt**: der Baum ist genau eine Ebene tief, jede Stufe ausser "Alles"
  klappte die Zeilen unter den Hauptgruppen zu (`setzeEbene()` erzwingt
  darum 9). Die Kapitelansicht dagegen rechnet ohnehin über
  `alleKnoten()`/`kinderMap()` und zeigt die zehn Hauptgruppen zum
  Hineingehen -- sie auszublenden wäre der zusätzliche Sonderfall gewesen,
  nicht sie zu behalten. Im Ausdruck ist `tiefe` fest 1
  (`druckOptionenLesen()`), der Umschalter im Druckfenster ist ausgeblendet.
- **`basisBetrag()` brauchte für den groben Aufbau KEINE Änderung**: die
  bestehende Regel schliesst `nr[0] === "0"` und `nr[1] === "9"` aus -- bei
  einer einstelligen Nummer gibt es kein `nr[1]`, womit dort genau "jede
  Zeile ausser Prozent-Zeilen und Hauptgruppe 0" in die Grundlage zählt. Das
  ist der Vorschlag, den der Nutzer selbst als Variante genannt hatte.
  Einziger Rest: ein Honorar, das im groben Aufbau NICHT als Prozent-Zeile,
  sondern als feste Zeile in Gruppe 2 steht, zählt in seine eigene
  Grundlage. Mit einer Prozent-Zeile (dem Normalfall) passiert das nicht.
- **Ebenen-Umschalter `baukosten/` ist 1/2/3/4/Alles**, wobei "Alles" den
  Wert **9** trägt (nicht 4): 4 ist die tiefste Ebene des Katalogs, 9 heisst
  "auch die eigenen Unterkapitel".
- **Die Drucktiefe ist ein HARTER DECKEL** (`eigenstaendig()` in
  `druckKnoten()`, November 2026 zweimal umgebaut -- die jetzige Fassung
  gilt): gedruckt wird NUR, was der KATALOG führt, und nur bis zur
  eingestellten `tiefe` (`katalogStufe(nr)`: "2"->1, "21"->2, "211"->3,
  Gattung "211.5"->4). Bei 2 also wirklich nur "10, 11, 12 ...".
  EIGENE Unterkapitel bekommen KEINE Zeile: sie tragen keine Nummer
  (`istEigen()`, `knotenLabel()`) und liegen beliebig tief. Damit trägt
  JEDE gedruckte Zeile ihre BKP-Nummer -- genau das war die Forderung.
  Die Zwischenfassung ("Eigenes erscheint IMMER") ist verworfen: dann
  standen bei 2-stellig sämtliche Unterpositionen ohne Nummer da.
  Wer die einzelnen Zeilen sehen will, schaltet "Unterpositionen einzeln"
  ein -- das ist der Detailgrad, nicht die Tiefe.
- **Leere Positionen hängen an EINEM Umschalter** (`leereBis` 0-4,
  Dezember 2026; davor die zwei unabhängigen Schalter `alleHauptgruppen` /
  `nurVerwendete`, die zusammen 36 leere 2-stellige ohne ihre Hauptgruppe
  stehen liessen): ein LEERER Katalogknoten wird gedruckt, wenn
  `katalogStufe(nr) <= min(leereBis, tiefe)`; ein Knoten MIT Betrag immer.
  "Leer" heisst im Ausdruck: kein PREIS (`summen[nr]` aus `summenMit()`,
  also genau die Zahl der Total-Spalte, gerundet inkl. MwSt). Am BILDSCHIRM
  heisst "verwendet" dagegen "hat eine Zeile" (`verwendeteKnoten()`) -- dort
  soll eine eben angelegte Zeile mit offenem Preis nicht verschwinden; auf
  dem Papier wäre sie ein "–" (November 2026 gemeldet: "scheinbar random
  Positionen, wo ich nichts drin habe"). Zusätzliche Zusage in
  `druckKnoten()`: zu jedem gedruckten Knoten kommen alle Katalog-Vorfahren
  mit, auch mit Summe 0 (Plus und Minus können sich aufheben).
  Unterpositionen (bei "einzeln") erscheinen nur mit Betrag, unabhängig
  von `leereBis`. Im Dialog zeigt `druckLeereAnpassen()` nur Stufen bis
  zur Tiefe; im groben Aufbau also nur Keine/1-stellige.
- **`heileDruck()` migriert VOR dem Mischen der Standardwerte** und liefert
  immer ein vollständiges Objekt: `migriere()` ruft
  `data.druck = heileDruck(data.druck)`. Früher wurden erst
  `DRUCK_DEFAULTS` eingemischt -- damit hätte der neue Standard `leereBis:
  1` die Migration der alten Felder überdeckt. Regeln: `nurVerwendete ===
  false` -> 4, sonst `alleHauptgruppen === false` -> 0, sonst 1;
  `modulSeiten && !modulSpalten` -> "seiten", sonst "spalten"; alte Felder
  werden gelöscht; `format` fehlt -> "hoch". Ungültige Werte fallen auf den
  Standard.
- **Eine Zeile gehört GENAU EINEM gedruckten Knoten** (`zeilenJeKnoten` in
  `druckKnoten()`): dem nächsten gedruckten VORFAHREN, sonst sich selbst.
  Die frühere Regel ("alle Nachfahren, die nicht selber gedruckt werden")
  hängte eine Zeile unter "211" bei Tiefe 2 an "21" UND an "2" -- mit
  "Unterpositionen einzeln" stand sie zweimal da (gemessen: 40 Unterzeilen
  bei Tiefe 2 gegenüber 20 bei Tiefe 3). Die SUMMEN stimmten trotzdem, weil
  sie aus `summenMit()` kommen: der Fehler war nur an der Zeilenzahl zu
  sehen. Der Test prüft deshalb, dass die Unterzeilen in JEDER Tiefe
  zusammen das Gesamttotal ergeben.
  Gebaut wird die Zuordnung EINMAL (ein Durchlauf über `positionen`), nicht
  je Knoten gesucht: mit der Preisliste stünden hunderte gedruckte Knoten
  tausenden Nummern gegenüber.
- **Seiten- und Zeilenzahl im Druckfenster kommen aus dem ECHTEN Umbruch**
  (`renderDruck()` liefert `{ seiten, zeilen, zuEng }`, Dezember 2026):
  `druckUmfangAnzeigen()` rendert den Ausdruck vollständig nach
  `#printView` und liest Blätter und Zeilen aus dem DOM -- keine zweite
  Zählfunktion mehr (`druckZeilenZahl()` ist weg; vorher rechnete der
  Dialog "1 Seite", das PDF hatte 4). Das ist asynchron (Schriften laden),
  deshalb der Zähler `druckLauf`: nur der jüngste Lauf schreibt, und
  `starteDruck()` zählt ihn hoch, damit kein Fusstext-Lauf den fertigen
  Ausdruck überschreibt. Kostet bei 876 Zeilen rund 250 ms, bei 30 Zeilen
  5 ms.
- **Das Druckfenster ist als SPALTE aufgebaut** (`.bk-druck` in
  `baukosten/index.html`, November 2026 als "klebt unten und rutscht raus"
  gemeldet): Kopf und Fusszeile stehen fest, nur `.bk-druck-body` scrollt --
  sonst wandert der Knopf "Drucken" aus dem Bild, und zwar genau dann, wenn
  das Fenster lang ist. Das ZENTRIEREN war hier zuerst lokal gelöst; seit
  Dezember 2026 macht das die gemeinsame Regel in `css/style.css` für alle
  Dialoge (ab 700px Fensterbreite). Lokal bleibt nur noch, was dieses
  Fenster darüber hinaus braucht -- unter anderem, dass es auch auf dem
  HANDY zentriert steht statt als Bottom-Sheet.
- **Die Modulfarben hängen an `#editorView`, die Dialoge stehen DANEBEN**
  (November 2026 beim Umbau des Druckfensters aufgefallen): `--l1-bg`,
  `--feld-rand`, `--st-erledigt` usw. sind auf `#editorView` erklärt, die
  Overlays sind Geschwister davon im DOM. Ein wiederverwendetes Bauteil
  (`.bk-seg`) stand darin weiss auf durchsichtig, weil `var(--l1-bg)` nicht
  auflöste -- ein ungültiges `var()` fällt stillschweigend zurück, es gibt
  keine Fehlermeldung. Deshalb steht `#druckOverlay` jetzt mit im Selektor.
  Wer ein weiteres Bauteil von drinnen in einem Dialog benutzt, muss den
  Dialog dort ebenfalls aufführen. Die übrigen Overlays sind NICHT
  aufgeführt -- sie sehen heute so aus, wie sie aussehen, und ein
  Blindumbau wäre eine unbeabsichtigte Umgestaltung.
- **Die Erklärungen im Druckfenster laufen über den Fragen-Kasten**
  (`zeigeHilfeTip()`, `.bk-frage-tip.dunkel`, `data-hilfe`): dieselbe
  Platzierung wie beim Fragezeichen, nur dunkel und mit blossem Text. KEIN
  natives `title` -- das kommt erst nach gut einer Sekunde und wäre beim
  Überfliegen von sechs Zeilen nutzlos. Die sechs `<small>`-Blöcke unter
  den früheren Häkchen sind damit weg; das Fenster ist eine Liste aus
  Zeilen (Beschriftung links, Schalter oder Umschaltleiste rechts).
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
- **Der Ausdruck ist SCHWARZ/WEISS und kennt EINE Schriftgrösse** (8.6pt,
  `.pr-*`-Regeln in `baukosten/index.html`, November 2026): unterschieden
  wird nur über Light/Medium und Grau, einzige Ausnahme sind Titel und
  Gesamtpreis (15pt). Er geht an die Bauherrschaft, nicht ans Büro.
  Layout "Variante C" (Dezember 2026): Hauptgruppen Medium mit 7pt Luft
  darüber und 0.8pt schwarzer Linie darunter, alles tiefere Light mit
  0.4pt `#e6e6e6`, Innenabstand 2.3pt, KEINE grauen Balken, KEINE
  Prozentanteile, `table-layout: fixed` mit `<colgroup>` in mm
  (`druckSpalten()`). Leere und volle Zeilen sehen GLEICH aus -- der Test
  vergleicht `getComputedStyle` -- einziger Unterschied ist das "–" im
  Total. Die `.pr-*`-Regeln stehen bewusst AUSSERHALB von `@media print`,
  weil der Umbruch am Bildschirm misst (siehe unten); `@media print`
  versteckt nur den Rest der Seite und holt `#printView` in den Fluss.
- **Ausmass, Einheit und Kennwert kommen NIE in den Ausdruck** -- auch
  nicht bei "Unterpositionen einzeln". Je Zeile nur `zeilenKosten()`. Die
  Kennwerte sind Arbeitsmaterial des Büros; wer eine Spalte dazunimmt,
  bricht diese Zusage. Der Test prüft das ZEILENWEISE (Ausmass/Einheit/
  Kennwert der Zeile dürfen in ihren Zellen nicht vorkommen) -- über den
  ganzen Seitentext zu suchen taugt nicht, ein Kennwert kann zufällig wie
  der Betrag einer anderen Zeile aussehen.
- **Die Vorschau im Druckfenster ist eine KOPIE des Druckblatts, keine
  zweite Darstellung** (`zeigeVorschau()`, Dezember 2026): das gewählte
  `.pr-blatt` aus `#printView` wird geklont, `inert` gesetzt und per
  `transform: scale()` in `#druckBlatt` gezeigt -- kein nachgebautes Schema,
  keine eigene Logik für Zeilen, Module oder Seiten. Der Test vergleicht
  Text UND Höhe (Kopie durch Massstab == Original) Seite für Seite. Damit
  die Kopie an anderer Stelle gleich aussieht, hängen Schrift, Farbe und
  `box-sizing` am `.pr-blatt` selbst, nicht an `#printView`. Die Kopie
  enthält keine ids und nichts Fokussierbares; die Bühne ist `aria-hidden`,
  Seitenzahl und Umfang stehen als Text mit `aria-live="polite"` daneben.
  Bewusst KEINE Vergrösserung (kein Klick, kein Zoom, kein Zeiger).
- **EIN Lauf, EIN Ergebnis** (`druckAktualisieren()`, `letzterLauf`,
  `druckLauf`): jede Änderung im Druckfenster startet genau einen Umbruch,
  und aus dem kommen Vorschau, "2 Seiten · 31 Zeilen", der Hinweis "zu
  eng" und der Ausdruck. `starteDruck()` wartet den jüngsten Lauf ab statt
  neu zu rechnen und schreibt ERST DANN die Optionen in die Schätzung;
  "Abbrechen" verwirft sie. Bei schnellen Klicks zeichnet ein älterer Lauf
  gar nicht erst (Prüfung nach dem Schriften-Await), das alte Bild bleibt
  bis zum neuen stehen. `renderDruck()` ist nur noch `ladeDruckSchriften()`
  + `zeichneDruck()` für Tests und den Notfall ohne gültigen Lauf.
- **Massstab der Vorschau aus der HÖCHSTMÖGLICHEN Fensterhöhe rechnen**
  (`vorschauMassstab()`: `100vh - 48px` minus Kopf, Fusszeile, Abstände),
  NICHT aus der aktuellen Höhe der Vorschauspalte: die hängt selbst vom
  Blatt ab, und aus einem einmal verkleinerten Blatt käme man sonst nie
  mehr heraus (so gemessen: 225 statt 300 px bei 1400 x 1000). Die Bühne
  ist immer so hoch wie ein Hochformat-Blatt, `.bk-druck-seiten` hat eine
  feste Mindesthöhe -- sonst wächst das Fenster um die Pfeilhöhe, sobald
  eine zweite Seite dazukommt (gemessen: 627 -> 642 px). Handy (< 700 px):
  Blatt fest 104 px, Vorschau oben, die ganze Mitte scrollt.
- **Der Umbruch muss SCHNELL sein, weil er bei jedem Klick läuft** (Ziel
  aus dem Auftrag: unter 300 ms, sonst den Umbruch beschleunigen, nicht die
  Vorschau vereinfachen). Drei Massnahmen, zusammen von 416 auf 115 ms bei
  2228 Zeilen: (1) `fliesse()` hängt PORTIONSWEISE an (geschätzt aus dem
  vorigen Blatt x 1.3 + 5) statt alle restlichen Zeilen auf jedes Blatt --
  ein Layout über 60 Zeilen statt über tausende; der Bemerkungsblock nimmt
  `Infinity`, weil seine Regel die Höhe des ganzen Blocks braucht.
  (2) `.pr-quelle { display: none }`: der Parse-Behälter wird nicht erst
  einmal komplett gesetzt. (3) `.pr-blatt { contain: layout style paint }`:
  ein Blatt lässt die anderen unberührt. Gemessen (synthetische Schätzung,
  450 Nummern x 3 Zeilen, 6 Module): Tiefe 4 mit 876 Zeilen 75-85 ms, mit
  Unterpositionen 2228 Zeilen 165 ms, "Je eine Seite" 8384 Zeilen auf 357
  Blättern 230 ms. Wer hier etwas ändert, misst nach (Test 9 im Skript).
- **Büroname und Adresse stehen im oberen Rand JEDES Blatts** (`.pr-buero`,
  Dezember 2026), angehängt dort, wo auch `.pr-fuss` entsteht
  (`zeichneDruck()`), absolut positioniert -- sie zählen nicht zum Inhalt
  und verschieben nichts (Test: Seitenzahl und Blattinhalt mit und ohne
  Kopfzeile identisch). Quelle ist die zentrale `config.json` über
  `bueroNameZeile()` / `bueroAnschriftZeile()` in `shared/common.js` --
  die beiden Hälften von `bueroAdressZeilen()`, das das Protokoll-PDF
  benutzt. Bewusst die EINZELNEN Zeilen und nicht `bueroAdressZeilen()`:
  das lässt leere Zeilen weg, und mit nur einer Zeile wüsste man nicht,
  ob Name oder Adresse fehlt (ein Versuch, es am Präfix zu erkennen,
  schob einen Zusatz ohne Büronamen nach rechts). Keine zweite
  Datenquelle, nichts fest im Code, kein Schalter. Der Name wird per
  `text-overflow: ellipsis` gekürzt, die Adresse ist `flex: none`.
- **Hoch oder quer wählt allein der Nutzer** (`format` in den
  Druckoptionen, `druckQuer(opt)` ist nur noch `opt.format === "quer"`,
  Dezember 2026). Vorher schaltete die App bei Bemerkungen oder mehr als
  zwei Modulspalten selbst auf quer -- das war nicht vorhersehbar. Reicht
  die Breite nicht, schrumpfen die Betragsspalten gemeinsam bis die
  Bezeichnung noch 40 mm hat, Beträge überragen dann ihre Zelle
  (`scrollWidth > clientWidth`), und GENAU DAS misst `renderDruck()` als
  `zuEng` für den Hinweis im Dialog -- keine Schätzung über Zeichenzahlen.
  "Drucken" bleibt möglich. Im eigenen `<style>` steht nur noch
  `@page { size: A4 portrait|landscape; margin: 0 }`; die Ränder sitzen als
  Innenabstand im `.pr-blatt`. Im `@media print`-Block steht bewusst KEIN
  `@page`, sonst gewänne die feste Regel.
- **Die App bricht die Seiten SELBST um** (`umbrechen()`, Dezember 2026):
  ein `.pr-blatt` ist genau eine Papierseite (hoch 210 x 296.5 mm, quer
  297 x 209.5 mm -- 0.5 mm unter A4, sonst entstehen leere Folgeseiten),
  `overflow: hidden`, `break-before: page` zwischen den Blättern. Dafür
  wird am BILDSCHIRM gemessen: `#printView` ist nicht `display: none`,
  sondern `position: fixed; width: 0; height: 0; overflow: hidden` (so
  erzeugt es weder Scrollbalken noch Klickflächen, und `getBoundingClientRect()`
  liefert trotzdem Masse), und vor dem Messen werden beide Nudica-Schnitte
  mit `document.fonts.load()` geladen -- sonst misst man die Ersatzschrift.
  Verteilt wird je Gruppe (Grundlagen-Zeilen, Tabellenzeilen,
  Bemerkungs-Einträge) in EINEM Durchgang: alles ans Blatt hängen, erste
  überragende Einheit suchen, Rest aufs nächste Blatt -- ein Layout je
  Blatt statt je Zeile. Regeln (`zeilenRegel`/`notenRegel`): Totalzeile
  nie allein, Hauptgruppe nie als letzte Zeile vor ihrer ersten Position,
  Bemerkungsblock bleibt zusammen und rückt sonst aufs nächste Blatt
  (länger als ein Blatt -> zwischen Einträgen getrennt, Folgeblock ohne
  Linie). Kopf nur auf dem ersten Blatt eines Abschnitts, `<thead>` auf
  jedem Blatt mit Tabelle, Modulabschnitte beginnen auf einem neuen Blatt.
  Die **Fusszeile ist ein Element auf jedem Blatt** (`.pr-fuss`, absolut im
  unteren Rand): vorher lief sie über `@page`-Randfelder, die nur Chromium
  druckte -- in Firefox und Safari fehlte sie ersatzlos. Geprüft: Blätter ==
  Dialog == PDF-Seiten in Chromium (1 bis 57 Seiten, hoch und quer), gleiche
  Blattzahl und Fusszeilen in WebKit; Firefox ist lokal nicht installiert.
- **`html` trägt den beigen Hintergrund, nicht nur `body`** (`html, body`
  in `css/style.css`): der Hintergrund des WURZELelements färbt die
  Seitenleinwand, und `body { background: #fff }` deckte davon nur seinen
  eigenen Kasten ab -- unter der Tabelle blieb ein beiger Streifen im PDF.
  Im Druckblock werden deshalb BEIDE zurückgesetzt, samt `height: auto`.
  Das gelbe Demo-Band (`body > #demoBanner`, von `shared/common.js` als
  erstes Kind eingefügt) wurde aus demselben Grund mitgedruckt.
- **Jede Zeile des Ausdrucks rechnet von links nach rechts auf**: mit
  Modulspalten kommt IMMER ZUERST "ohne Modul" (ohne Spaltentitel), dann je
  Modul eine Spalte, dann das Total. `modulAnteileJeKnoten()` summiert je
  Knoten über den ganzen Ast -- genau wie `summenMit()` für die
  Gesamtsumme, und über `vorfahren()` statt über den Nummern-Anfang
  (`"211.100".startsWith("211.10")` wäre ein anderer Knoten). Der Test
  prüft die Aufrechnung in JEDER Zeile.
- **Unterpositionen werden auf JEDEM Knoten mit Zeilen gezeigt**, nicht nur
  auf Blättern: ein Knoten darf eigene Zeilen UND gedruckte Unterkapitel
  haben ("211" hat eine eigene Zeile und das Kapitel "211.1"). Der Entwurf
  des Nutzers liess die eigenen Zeilen solcher Knoten weg -- dann summieren
  sich die Detailzeilen nicht mehr auf den Betrag darüber (bei "211"
  fehlten 4'000 von 18'800). Bewusste Abweichung vom Entwurf: der Prompt
  sagt ausdrücklich, das Referenzskript sei "nur als Referenz für
  Masse/Farben -- die Logik in druckSeite() bleibt".
  Die Zeilenzahl im Dialog kommt seit Dezember 2026 aus dem gerenderten
  DOM, eine zweite Bedingung gibt es nicht mehr.
- **Bemerkungen zu Positionen sind FUSSNOTEN, keine Spalte** (Dezember
  2026): hochgestellte Ziffer hinter der Bezeichnung, fortlaufend in
  Druckreihenfolge je Abschnitt (Modulseiten zählen ab 1 und nur mit
  Zeilen des Moduls), unten "¹ BKP 21" und der Text. Die Ziffer hängt an
  der untersten gedruckten Zeile, OHNE Stellen-Schranke -- mit der Tiefe
  als hartem Deckel ist das der Ort fürs Detail, auch wenn es eine
  Hauptgruppe ist; mehrere Bemerkungen darunter werden mit " · "
  zusammengezogen. Bei "Unterpositionen einzeln" hat jede Unterposition
  ihre eigene Ziffer, unten steht die BKP der Position darüber.
  Der Bemerkungsblock ist EIN Raster (`.pr-noten` > `.pr-note`, 32 mm
  links): zuerst die Kopfdaten-Bemerkungen (`schlussZeilen()`: eine
  Rasterzeile je Textzeile, damit der Umbruch dazwischen trennen kann;
  "- " am Anfang wird zum hängenden Einzug), dann die Fussnoten. Die
  Kopfdaten-Bemerkungen kommen IMMER, unabhängig vom Schalter.
- **Druckansicht `baukosten/`**: wird als eigene Tabelle nach `#printView`
  gerendert statt die Bildschirmansicht zu drucken — die Druckregeln sind
  bewusst unabhängig von der eingestellten Ansicht.
  `druckAbschnitt(opt, modul)` rendert einen Abschnitt: ohne Modul die
  ganze Schätzung, mit Modul dieselbe Tabelle nur mit dessen Zeilen
  (`modulArt: "seiten"`). Der Filter läuft über `summenMit()` und
  `druckKnoten(opt, filter)` — keine zweite Rendering-Logik.
  `modulArt` ist GENAU EINES von `ignorieren | spalten | seiten`
  (Dezember 2026; davor die zwei Booleans `modulSpalten`/`modulSeiten`,
  "ignorieren" gab es nicht): "ignorieren" druckt eine einzige
  Kostenspalte und keinen Modulnamen, die Beträge sind identisch mit der
  Total-Spalte bei "spalten" (getestet). Die frühere Aufstellung über dem
  Total (`modulSummen`) gibt es im Druck nicht mehr -- am BILDSCHIRM steht
  sie weiterhin, dafür ist `modulAufstellung()` noch da.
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
- **Zwei Freitexte im Ausdruck, an zwei Enden** (`grundlagen` oben unter
  dem Kopf, `schlussbemerkung` unter der Totalzeile, Dezember 2026):
  beide kommen aus den Kopfdaten, beide stehen NUR auf der Gesamtseite
  (`druckAbschnitt(opt, null)`), nie auf den Modulseiten -- sie gelten für
  das Ganze. `schlussbemerkung` wird beim Übernehmen getrimmt, damit ein leeres
  Feld den Block samt Linie weglässt; `grundlagen` bleibt wie es war.
  Wer einen dritten Text braucht, hängt ihn an dieselbe Stelle, nicht an
  `renderDruck()` -- dort gibt es nur Abschnittsliste, `@page` und Umbruch.
  Beide Texte sind ZEILENWEISE gerendert (ein `div` je Zeile), damit
  `umbrechen()` auch einen langen Text nicht abschneidet.
- **Die Modulsicht hängt an EINEM Zeilenfilter** (`zeilenFilter()`,
  Dezember 2026): ein Klick auf eine Modul-Kachel setzt `modulFilter`, und
  alles Weitere ergibt sich daraus -- `sichtSummen()` rechnet über
  `summenMit(filter)`, `gefilterteZeilen()` liefert die sichtbaren Zeilen,
  `verwendeteKnoten(filter)` bestimmt, WELCHE Knoten der Baum überhaupt
  noch zeigt. Genau dieselben zwei Bausteine benutzt der Ausdruck für "Je
  Modul eine eigene Seite" (`druckKnoten(opt, filter)`); eine zweite
  Rechnung daneben wäre unweigerlich auseinandergelaufen. Wer eine neue
  Stelle baut, die Zeilen zeigt oder summiert, nimmt diese beiden -- NICHT
  `zeilenVon()`/`alleSummen()`.
  Drei Dinge rechnen bewusst weiter über ALLES: die Kennzahl-Kacheln (sie
  sind der Schalter und der Weg zurück, gefiltert zeigten sie sich selbst
  weg), `statusBerechnen()` (Häkchen hängen an der NUMMER, nicht am Modul)
  und `anzahlErfassterPositionen()` (der Einstiegshinweis soll nicht
  auftauchen, bloss weil ein Modul leer ist).
  In der Modulsicht ist der Baum auf `verwendeteKnoten(filter)` beschränkt
  -- "Nur verwendete" wirkt dort also ohnehin schon, und `kapitelSchritte()`
  nimmt die Blätter des SICHTBAREN Baums statt die des vollen Katalogs
  (dessen Blätter gehören fast nie selbst zu einem Modul, Weiter/Zurück
  wäre sonst tot). `neueZeile()` erbt das gefilterte Modul, sonst wäre eine
  frisch angelegte Zeile sofort wieder unsichtbar.
  Der Filter ist reiner Ansichtszustand: NICHT in `merkeSicht()`, nicht im
  `localStorage` -- beim Öffnen einer Schätzung sieht man immer alles
  (`oeffne()` setzt ihn zurück). `aktivesModul()` heilt eine Kennung, deren
  Modul in den Kopfdaten gelöscht wurde, still auf "alles".
