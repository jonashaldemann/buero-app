# Hinweise für Claude Code: `abschreibungen/` (Abschreibungstabelle)

Diese Datei wird nur geladen, wenn Claude mit Dateien in diesem Ordner
arbeitet -- sie hält die Eckpunkte fest, die NUR dieses Modul betreffen.
Was für alle Module gilt (Demomodus, `shared/common.js`, Worker-Proxy,
Nextcloud-Pfade, Service Worker und `?v=`), steht weiterhin in der
`CLAUDE.md` im Repo-Root; das Nutzerverhalten steht in der `README.md`.

**Diese Datei aktuell halten**: Ändert sich hier etwas Wichtiges, wird sie
im selben Zug angepasst -- modulspezifische Eckpunkte gehören hierher, nicht
in die Root-Datei.

## Architektur-Eckpunkte

- **Nie unter CHF 1.00** (`MIN_RESTWERT_RP` in `berechne()`, Dezember 2026,
  ausdrücklich so gewünscht): ein abgeschriebenes Gerät bleibt mit einem
  Franken in der Tabelle, bis es entsorgt und gelöscht wird -- so sieht
  man, was im Büro noch steht. Der Franken ist Absicht, kein Rundungsrest.
  Daraus folgt: das LETZTE Jahr der Dauer nimmt den Rest bis auf 1.00
  (die Jahre davor sind gleich gross, auf den Rappen gerundet), ein
  Kaufbetrag von 1.00 oder weniger wird gar nicht abgeschrieben, und in
  der Restwert-Ansicht steht der Franken nach dem Ende in jeder weiteren
  Spalte (dezent, `.ab-fertig`) -- nicht leer, sonst wäre er unsichtbar.
- **Gerechnet wird in Rappen** (ganze Zahlen), nicht in Franken: über
  mehrere Jahre summieren sich Fliesskomma-Reste sonst sichtbar auf.
  `chBetrag()` zeigt immer zwei Nachkommastellen -- `chNumber()` aus
  `common.js` liesse "272.2" stehen, was in einer Steuertabelle falsch
  aussieht.
- **Restwert heisst Stand ENDE Jahr** (nach der Abschreibung dieses
  Jahres), beide Ansichten gehören damit zur selben Spalte. Die
  Excel-Vorlage des Nutzers zeigte in der Restwert-Sicht den Wert zu
  Jahresbeginn; der Wunsch war ausdrücklich "für Ende Jahr".
- **Erste Jahresspalte = Vorjahr** (`startJahr`), nicht das Kaufjahr des
  ältesten Gegenstands: die Steuererklärung wird im Frühling fürs
  vergangene Jahr gemacht, und alte Geräte würden sonst zehn leere
  Spalten nach links aufmachen. ‹ › verschieben; die letzte Spalte ist das
  späteste Ende aller Dauern (mindestens vier Spalten).
- **Eine Datei, mutate-Muster wie die Finanzplanung**: `mutate(fn)` wendet
  die Änderung lokal und danach auf den frisch geholten Serverstand an.
  Löschen ist deshalb ein echtes Entfernen (kein Tombstone wie bei den
  Pendenzen) -- die Funktion läuft ja auf dem Serverstand, nicht ein
  veralteter lokaler Stand wird zurückgeschrieben.
- **Zwei Tabellen, kein Gesamttotal** (Dezember 2026, ausdrücklich so
  gewünscht): je Kategorie ein eigener `.ab-block` mit Titel und
  Summenzeile unten; die Summen stehen also NICHT wie in der Finanzplanung
  in der obersten Zeile. Im Ausdruck ist das laufende Jahr als ganze Spalte
  in dunkel-türkiser Schrift (`#0F6B6B`) hervorgehoben statt hinterlegt --
  Hintergründe druckt kaum ein Browser.
- **Der Ausdruck hat IMMER zwei Seiten** (Abschreibungswert, Restwert;
  Dezember 2026, ausdrücklich so gewünscht): gedruckt wird nicht `main`,
  sondern der am Bildschirm unsichtbare `#abDruck`, den `renderDruck()`
  bei jedem `render()` für beide Modi baut (`sectionHtml(..., modus,
  druck)` ohne Klick-Elemente). Deshalb tragen die HTML-Bauer einen
  `modus`-Parameter statt nur das globale `ansicht` zu lesen.
- **Kategoriewechsel im Dialog** zieht den Gegenstand ans Ende des anderen
  Abschnitts; innerhalb desselben Abschnitts bleibt er an seinem Platz
  (`speichereDialog()`). Reihenfolge ist Handarbeit (▲▼), nicht sortiert.
