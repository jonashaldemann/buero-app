# Hinweise für Claude Code: `quittung/` (Spesen- und Kilometer-Quittungen)

Diese Datei wird nur geladen, wenn Claude mit Dateien in diesem Ordner
arbeitet -- sie hält die Eckpunkte fest, die NUR dieses Modul betreffen.
Was für alle Module gilt (Demomodus, `shared/common.js`, Worker-Proxy,
Nextcloud-Pfade, Service Worker und `?v=`), steht weiterhin in der
`CLAUDE.md` im Repo-Root; das Nutzerverhalten steht in der `README.md`.

**Diese Datei aktuell halten**: Ändert sich hier etwas Wichtiges, wird sie
im selben Zug angepasst -- modulspezifische Eckpunkte gehören hierher, nicht
in die Root-Datei.

## Architektur-Eckpunkte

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
- **`kategorien.txt` hat DREI Gruppen** (Dezember 2026): neben "ERLÖSE" und
  "AUFWÄNDE" auch "KONTEN" -- Konten, die auch als Gegenbuchung vorkommen
  (z.B. Postkonto -> Modelldepot). Die Erfolgsgruppe richtet sich weiterhin
  nach Einnahme/Ausgabe, die Gruppe "Konten" kommt in BEIDEN Fällen dazu:
  je nach Richtung ist dieselbe Umbuchung eine Ausgabe oder eine Einnahme.
  Stehen zwei Gruppen zur Auswahl, trennt `renderReceiptKategorieOptions()`
  sie per `<optgroup>`; bei nur einer bleibt die Liste flach wie zuvor. Eine
  Überschrift, die in `KATEGORIEN_GROUP_LABELS` fehlt, wird NICHT zur Gruppe
  -- ihre Zeilen landen still in der zuvor geöffneten (so lagen im
  Demo-Seed die Aufwände unter "AUFWAND" jahrelang in "Erlöse").
- **Konto/Kategorie sind suchbare Felder** (`macheSuchbar()` in `app.js`,
  Dezember 2026): sichtbar ist ein Textfeld mit Trefferliste, das `<select>`
  bleibt per CSS ausgeblendet im DOM und ist weiterhin die Quelle der
  Wahrheit -- `saveReceiptEntry()` liest unverändert `.value`. Wer das
  `<select>` von aussen ändert (neue Optionen, `.value = ""`), muss
  `syncCombo()` nachziehen; die beiden `render*`-Funktionen und
  `openReceiptEntry()` tun das bereits. Playwright kann diese beiden Felder
  darum NICHT mehr mit `selectOption()` bedienen (Element unsichtbar) --
  stattdessen ins `input.combo-input` tippen und Enter drücken.
  Zwei Fallstricke, die der Test gefunden hat: nach Escape behält das Feld
  den Fokus, das Öffnen hängt deshalb auch am `click` und nicht nur am
  `focus`; und die Trefferliste wird per `pointerdown` + `preventDefault()`
  gewählt, sonst schnappt das `blur` den Tipp auf dem Handy weg.
- **Exportdateien für fremde Programme mit BOM**: `quittung/buchungen.txt`
  (Banana-Import) wird als UTF-8 **mit** BOM geschrieben, sonst rät Banana
  beim Import auf ANSI/UTF-16 und zerlegt die Umlaute. Beim Anhängen wird
  ein vorhandenes BOM zuerst entfernt (`stripBom()`), damit es genau einmal
  am Dateianfang steht. Gleiches gilt, falls je weitere Dateien für externe
  Buchhaltungs-/Tabellenprogramme erzeugt werden.
