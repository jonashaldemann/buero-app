# Hinweise für Claude Code: `finanzplanung/` (Liquiditätsplanung)

Diese Datei wird nur geladen, wenn Claude mit Dateien in diesem Ordner
arbeitet -- sie hält die Eckpunkte fest, die NUR dieses Modul betreffen.
Was für alle Module gilt (Demomodus, `shared/common.js`, Worker-Proxy,
Nextcloud-Pfade, Service Worker und `?v=`), steht weiterhin in der
`CLAUDE.md` im Repo-Root; das Nutzerverhalten steht in der `README.md`.

**Diese Datei aktuell halten**: Ändert sich hier etwas Wichtiges, wird sie
im selben Zug angepasst -- modulspezifische Eckpunkte gehören hierher, nicht
in die Root-Datei.

## Architektur-Eckpunkte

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
