# Hinweise für Claude Code: `modellviewer/` (3D-Modelle für Kunden)

Diese Datei wird nur geladen, wenn Claude mit Dateien in diesem Ordner
arbeitet -- sie hält die Eckpunkte fest, die NUR dieses Modul betreffen.
Was für alle Module gilt (Demomodus, `shared/common.js`, Worker-Proxy,
Nextcloud-Pfade, Service Worker und `?v=`), steht weiterhin in der
`CLAUDE.md` im Repo-Root; das Nutzerverhalten steht in der `README.md`.

**Diese Datei aktuell halten**: Ändert sich hier etwas Wichtiges, wird sie
im selben Zug angepasst -- modulspezifische Eckpunkte gehören hierher, nicht
in die Root-Datei.

## Architektur-Eckpunkte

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
- **IFC wird beim Hochladen zu .glb, nie angezeigt** (Dezember 2026,
  `ifc.js`, web-ifc in `vendor/web-ifc/`): Variante "beim Anschauen
  parsen" wurde bewusst verworfen -- jeder Kunde zahlte das Parsen bei
  jedem Öffnen, auf dem Handy Minuten, und bekäme das Fachmodell. Deshalb
  liest `speichere()` in `app.js` ein `.ifc` VOR dem Hochladen, tauscht es
  gegen das `.glb` und lädt nur dieses hoch; `.ifc` steht darum NICHT in
  `MODELL_ENDUNGEN` (`istIfcDatei()` daneben). Je Farbe ein Mesh
  (`mergeGeometries`), die Vertex-Arrays von web-ifc zeigen in den
  WASM-Speicher und MÜSSEN kopiert werden. web-ifc gibt Y-oben aus, das
  zUp-Häkchen wird nach dem Umwandeln abgeräumt. `ifc.js` und
  `vendor/web-ifc/*` stehen absichtlich nicht in den Service-Worker-ASSETS
  (8 MB, derselbe Worker gilt für die Kundenseite). Getestet mit einem
  handgeschriebenen IFC4 (Wand + Bodenplatte, eine rote Fläche) über eine
  nachgestellte Nextcloud -- im Demomodus speichert `demoFetch()` Blobs
  nicht, dort liesse sich das .glb nach dem Hochladen nicht öffnen.
- **OBJ: auf die Beidateien warten** (`warteAufBeidateien()` in `viewer.js`):
  der OBJLoader meldet "fertig", sobald die Geometrie steht -- die Texturen
  aus der `.mtl` laufen dann noch, und das Modell erscheint so lange SCHWARZ
  (zugewiesener, aber leerer Bildspeicher). Der glTF-Weg wartet selbst.
