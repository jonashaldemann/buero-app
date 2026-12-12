# Fremder Code in diesem Ordner

Beide Bibliotheken liegen bewusst als Kopie im Repo statt an einem CDN: die
Büro-Apps haben keinen Build-Schritt, sollen offline laufen und -- das ist
bei der Kundenansicht (`ansicht.html`) der wichtigste Punkt -- beim Öffnen
eines Modells nichts an fremde Server melden.

## three.js 0.169.0 (MIT, `LIZENZ-three.txt`)

Aus dem npm-Paket `three@0.169.0`, unverändert übernommen:

| Datei hier | Quelle im Paket |
| --- | --- |
| `three.module.js` | `build/three.module.js` |
| `addons/controls/OrbitControls.js` | `examples/jsm/controls/OrbitControls.js` |
| `addons/loaders/GLTFLoader.js` | `examples/jsm/loaders/GLTFLoader.js` |
| `addons/loaders/DRACOLoader.js` | `examples/jsm/loaders/DRACOLoader.js` |
| `addons/loaders/OBJLoader.js` | `examples/jsm/loaders/OBJLoader.js` |
| `addons/loaders/MTLLoader.js` | `examples/jsm/loaders/MTLLoader.js` |
| `addons/utils/BufferGeometryUtils.js` | `examples/jsm/utils/BufferGeometryUtils.js` (von GLTFLoader gebraucht) |
| `addons/utils/TextureUtils.js` | `examples/jsm/utils/TextureUtils.js` (von GLTFExporter gebraucht) |
| `addons/exporters/GLTFExporter.js` | `examples/jsm/exporters/GLTFExporter.js` (nur fürs Umwandeln von IFC, `ifc.js`) |
| `addons/environments/RoomEnvironment.js` | `examples/jsm/environments/RoomEnvironment.js` |

Die Zusatzmodule importieren `three` als blanken Namen; aufgelöst wird das
ohne Build-Schritt über die Import-Map in `index.html` und `ansicht.html`.

## Draco-Decoder (Apache 2.0, `LIZENZ-draco.txt`)

`addons/libs/draco/gltf/` aus demselben three.js-Paket. Gebraucht nur für
glTF-Dateien mit Draco-Komprimierung (viele Exporte sind damit ein Vielfaches
kleiner). Die reine JavaScript-Notlösung `draco_decoder.js` (0,5 MB) ist
bewusst NICHT dabei -- sie greift nur ohne WebAssembly, das jeder Browser
seit 2017 kann.

## web-ifc 0.0.81 (MPL-2.0, `LIZENZ-web-ifc.txt`)

Aus dem npm-Paket `web-ifc@0.0.81`, unverändert übernommen:

| Datei hier | Quelle im Paket |
| --- | --- |
| `web-ifc/web-ifc-api.js` | `web-ifc-api.js` (ES-Modul, Browser-Fassung ohne Threads) |
| `web-ifc/web-ifc.wasm` | `web-ifc.wasm` |

Gebraucht NUR beim Hochladen eines IFC auf der Büro-Seite (`ifc.js`): das
IFC wird dort einmal gelesen und als `.glb` abgelegt. Die Kundenseite lädt
nichts davon. Die Mehrthread-Fassung (`web-ifc-mt.*`) ist bewusst nicht
dabei: sie bräuchte Cross-Origin-Isolation-Header, die GitHub Pages nicht
setzt. Der Pfad zur `.wasm` wird in `ifc.js` über `SetWasmPath()` gesetzt.
MPL-2.0 verlangt nur, dass die Lizenz mitkommt und Änderungen an den
Dateien selbst offengelegt würden -- geändert ist nichts.

## Aktualisieren

Version in allen Pfaden ersetzen, Dateien einzeln neu holen (`curl` von
`https://cdn.jsdelivr.net/npm/three@<version>/...`), danach die Imports der
Zusatzmodule prüfen (`grep -h "from '" addons/*/*.js`) -- kommt ein neues
Modul dazu, muss es hier UND in `modellviewer/service-worker.js` stehen.
