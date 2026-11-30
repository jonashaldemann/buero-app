# Hinweise für Claude Code: `protokoll/` (Sitzungsprotokolle)

Diese Datei wird nur geladen, wenn Claude mit Dateien in diesem Ordner
arbeitet -- sie hält die Eckpunkte fest, die NUR dieses Modul betreffen.
Was für alle Module gilt (Demomodus, `shared/common.js`, Worker-Proxy,
Nextcloud-Pfade, Service Worker und `?v=`), steht weiterhin in der
`CLAUDE.md` im Repo-Root; das Nutzerverhalten steht in der `README.md`.

**Diese Datei aktuell halten**: Ändert sich hier etwas Wichtiges, wird sie
im selben Zug angepasst -- modulspezifische Eckpunkte gehören hierher, nicht
in die Root-Datei.

## Architektur-Eckpunkte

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
