# Hinweise für Claude Code: `pendenzen/` (Pendenzen)

Diese Datei wird nur geladen, wenn Claude mit Dateien in diesem Ordner
arbeitet -- sie hält die Eckpunkte fest, die NUR dieses Modul betreffen.
Was für alle Module gilt (Demomodus, `shared/common.js`, Worker-Proxy,
Nextcloud-Pfade, Service Worker und `?v=`), steht weiterhin in der
`CLAUDE.md` im Repo-Root; das Nutzerverhalten steht in der `README.md`.

**Diese Datei aktuell halten**: Ändert sich hier etwas Wichtiges, wird sie
im selben Zug angepasst -- modulspezifische Eckpunkte gehören hierher, nicht
in die Root-Datei.

## Architektur-Eckpunkte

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
