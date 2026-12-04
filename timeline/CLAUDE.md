# Hinweise für Claude Code: `timeline/`

Ergänzt die Root-`CLAUDE.md`. Was die Timeline für den Nutzer tut, steht in
`README.md` — hier stehen nur die Eckpunkte, die man sonst mühsam aus dem
Code zusammensuchen müsste.

## Geometrie: nur über `dayToX()`

- **`dayToX(idx) = Math.round(idx * DAY_WIDTH)` ist die EINZIGE Umrechnung
  Tag → Pixel.** Breiten ergeben sich als `dayToX(ende + 1) - dayToX(start)`,
  **nie** als `n * DAY_WIDTH` — sonst summieren sich die Rundungen über die
  Breite wieder auf. Gemessen (Dezember 2026, vorher): bei krummer
  Tagesbreite — nach stufenlosem Zoomen der Normalfall — lagen ALLE
  Balkenkanten und 39 von 40 Wochenlinien auf Bruchteilen von Pixeln, was
  als "um ein Pixel versetzt" sichtbar wird.
- Gitterlinien sind **1 px breite Flächen genau auf der Tagesgrenze**, nicht
  `border-left` eines 0px-Elements: letzteres liegt im Pixel RECHTS der
  Grenze, also neben der Kante eines dort beginnenden Balkens statt auf ihr.
- **Verschoben wird nach dem Tag unter dem Cursor** (`xToDayIndex()`), nicht
  nach gerundeter Pixel-Differenz. Mit `Math.round()` auf der Differenz
  sprang ein Balken schon bei einer halben Tagesbreite um einen ganzen Tag
  (gemessen: 6 px bei 11.37 px/Tag).
- Das Fenster beginnt am **Montag der aktuellen Woche** (`computeRange()`),
  damit Wochenlinien und Tagesraster zusammenfallen. Folge für Tests:
  Einträge, die vor diesem Montag enden, werden gar nicht gezeichnet
  (`visibleBarRect().offscreen`) — ein Testbalken muss im Fenster liegen.

## Datenmodell und Migration

- Balken/Termine liegen **direkt im Projekt** (`projekte[].eintraege[]`).
  Die frühere Ebene `aufgaben` ist weg; ihr Name lebt unsichtbar als Feld
  `gruppe` am Eintrag weiter.
- **Migriert wird beim LADEN** (`migriereZeitplan()`), nicht durch einen
  einmaligen Lauf von aussen — derselbe Code migriert auch den
  `localStorage`-Zwischenspeicher (er ist beim Start und offline der
  Ausgangsstand) und heilt eine Datei wieder, die ein noch offener alter Tab
  im alten Format zurückgeschrieben hat. Die Migration muss **idempotent**
  bleiben.
- Gespeichert wird mit **leerem `aufgaben: []`** je Projekt: ein alter Tab
  ruft `proj.aufgaben.forEach()` auf und stürzt ohne das Feld ab. Er zeigt
  dann keine Einträge, schreibt `eintraege` beim Speichern aber unverändert
  mit (er stringifyt das ganze geladene Objekt) — es geht nichts verloren.
  **Nicht wegoptimieren**, solange alte Tabs denkbar sind.
- Vor dem ersten Speichern im neuen Format legt die App einmalig
  `zeitplanung_vor-umbau_<Datum>.json` daneben (`sichereVorMigration()`).
  Das erwartete 404 beim Prüfen, ob die Sicherung schon existiert, taucht in
  der Browser-Konsole auf — in Tests herausfiltern.

## Spuren und Anwesenheit

- `layoutProjekt()` verteilt Balken und Termine auf möglichst wenige Spuren.
  Bei Terminen zählt für die Kollision die Raute **samt Beschriftung**,
  gemessen mit `textBreite()` — solange der Webfont noch lädt, ist das eine
  Schätzung, deshalb rendert `init()` nach `document.fonts.ready` nochmals.
- **Während des Ziehens wird nicht neu gestapelt** (nur `style.left/width`
  wandern mit), erst `renderAll()` beim Loslassen.
- Die Anwesenheit hat drei Stufen (`anwesenheitStufe()`), die sich allein
  nach `DAY_WIDTH` richten. `tagInfo()` ist die eine Stelle, die sagt, was
  ein Tag ist (ferien/ausnahme/anwesend/ueber/wochenende/frei) — dieselbe
  Logik wie `isAttendanceDay()`, aber mit Begründung.
- **Ferientage bekommen kein eigenes Feld**: dort liegt ohnehin der
  schraffierte Ferienbalken mit seiner Beschriftung, ein zweites Mal
  schraffieren wäre doppelt.

## Entschieden

- **Stundenbudgets aus bestehenden Titeln**: einmalig automatisch übernommen
  (Dezember 2026, vom Nutzer so entschieden) -- acht Balkentitel trugen die
  Stundenzahl in Klammern. `uebernimmTitelBudgets()` setzt `budget` und
  kürzt den Titel, `BUDGET_IM_TITEL` ist dabei bewusst eng gefasst
  ("(abzuklären)", "(3-4 Mt.)", "(2026)" passen nicht). Danach steht
  `budgetsAusTitelnUebernommen: true` in der Datei und es passiert nie
  wieder -- was jemand später selbst in einen Titel schreibt, bleibt stehen.
  **Diese Stelle nicht "allgemeiner" machen**: sie darf Titel nur dieses
  eine Mal verändern.
