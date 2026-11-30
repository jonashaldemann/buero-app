# Hinweise für Claude Code: `adressliste/` (Adressliste)

Diese Datei wird nur geladen, wenn Claude mit Dateien in diesem Ordner
arbeitet -- sie hält die Eckpunkte fest, die NUR dieses Modul betreffen.
Was für alle Module gilt (Demomodus, `shared/common.js`, Worker-Proxy,
Nextcloud-Pfade, Service Worker und `?v=`), steht weiterhin in der
`CLAUDE.md` im Repo-Root; das Nutzerverhalten steht in der `README.md`.

**Diese Datei aktuell halten**: Ändert sich hier etwas Wichtiges, wird sie
im selben Zug angepasst -- modulspezifische Eckpunkte gehören hierher, nicht
in die Root-Datei.

## Architektur-Eckpunkte

- **Bemerkungen `adressliste/` sind ein Verlauf**: `bemerkungen` ist ein
  Array `[{ at, von, text }]`, neueste zuoberst -- kein Freitextfeld mehr.
  Gelesen wird über `bemerkungenListe()`, das den FRÜHEREN Freitext-String
  weiterhin akzeptiert und als einen Eintrag liefert (Datum/Person aus
  `updatedAt`/`updatedBy`); bestehende Dateien wandern beim nächsten
  Speichern von selbst ins neue Format, es muss keine angefasst werden.
  Tabelle, Filter und CSV-Export gehen über `bemerkungenText()`.
