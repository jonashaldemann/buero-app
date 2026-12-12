/* ============================================================
   Modellviewer -- IFC in .glb umwandeln (nur Büro-Seite).

   Ein IFC wird NICHT als Modell abgelegt, sondern beim Hochladen hier im
   Browser einmal gelesen (web-ifc, WebAssembly) und als .glb gespeichert;
   danach läuft alles wie bei jedem anderen glTF -- die Kundenseite kennt
   kein IFC, lädt keinen Parser, und der Kunde sieht nur die Hülle, nie das
   Fachmodell. Deshalb wird nur dieses Modul dynamisch geladen, und nur in
   app.js (speichere()).

   Was dabei übrig bleibt: die Geometrie und die Oberflächenfarben aus den
   IfcSurfaceStyles (keine Texturen, die hat ein IFC praktisch nie). Je
   Farbe entsteht EIN Mesh -- ein Fachmodell hat tausende Bauteile, als
   einzelne Meshes würde der Viewer daran ersticken. Bauteil-Namen,
   Geschosse und Eigenschaften gehen verloren; für die Kundenansicht sind
   sie unnötig, und wer sie je braucht, hängt sie hier als Gruppen an.

   web-ifc gibt die Geometrie bereits Y-oben aus (IFC selbst ist Z-oben),
   das Häkchen "Z-Achse oben" bleibt für umgewandelte IFCs also AUS.
   ============================================================ */

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { IfcAPI } from "./vendor/web-ifc/web-ifc-api.js";

// Nur Dreiecksnetze; Linien und Punkte (Achsen, Hilfsgeometrie) kämen im
// Viewer ohnehin nicht an.
const GEOM_TRIANGLES = 0;

// puffer: ArrayBuffer der .ifc. fortschritt: Text für den Dialog.
// Liefert { glb: Blob, bauteile, meshes }.
export async function wandleIfcZuGlb(puffer, fortschritt = () => {}) {
  fortschritt("IFC-Parser wird geladen …");
  const api = new IfcAPI();
  // Die .wasm liegt neben der API-Datei im vendor-Ordner -- absolut
  // auflösen, der Modul-Pfad ist nicht der Seiten-Pfad.
  api.SetWasmPath(new URL("./vendor/web-ifc/", import.meta.url).href, true);
  await api.Init();

  let modellId = -1;
  const nachFarbe = new Map(); // "r,g,b,a" -> { farbe, geometrien }
  let bauteile = 0;
  try {
    fortschritt("IFC wird gelesen …");
    modellId = api.OpenModel(new Uint8Array(puffer), { COORDINATE_TO_ORIGIN: true });
    api.StreamAllMeshes(modellId, (mesh, index, total) => {
      let hatGeometrie = false;
      for (let i = 0; i < mesh.geometries.size(); i++) {
        const platziert = mesh.geometries.get(i);
        if (platziert.geometryType !== undefined && platziert.geometryType !== GEOM_TRIANGLES) continue;
        const roh = api.GetGeometry(modellId, platziert.geometryExpressID);
        const vertices = api.GetVertexArray(roh.GetVertexData(), roh.GetVertexDataSize());
        const indizes = api.GetIndexArray(roh.GetIndexData(), roh.GetIndexDataSize());
        roh.delete();
        if (!indizes.length) continue;

        // web-ifc liefert die Punkte verschränkt: x y z nx ny nz je Vertex.
        // Die Arrays zeigen in den WebAssembly-Speicher und werden beim
        // nächsten Aufruf überschrieben -- deshalb hier KOPIEREN.
        const n = vertices.length / 6;
        const position = new Float32Array(n * 3);
        const normale = new Float32Array(n * 3);
        for (let k = 0, j = 0; k < vertices.length; k += 6, j += 3) {
          position[j] = vertices[k];
          position[j + 1] = vertices[k + 1];
          position[j + 2] = vertices[k + 2];
          normale[j] = vertices[k + 3];
          normale[j + 1] = vertices[k + 4];
          normale[j + 2] = vertices[k + 5];
        }
        const geometrie = new THREE.BufferGeometry();
        geometrie.setAttribute("position", new THREE.BufferAttribute(position, 3));
        geometrie.setAttribute("normal", new THREE.BufferAttribute(normale, 3));
        geometrie.setIndex(new THREE.BufferAttribute(new Uint32Array(indizes), 1));
        // Die Lage des Bauteils gleich einrechnen (spaltenweise 4x4) -- so
        // lassen sich alle Teile einer Farbe zu einem Mesh verschmelzen.
        geometrie.applyMatrix4(new THREE.Matrix4().fromArray(platziert.flatTransformation));

        const c = platziert.color;
        const schluessel = [c.x, c.y, c.z, c.w].map((x) => Math.round(x * 255)).join(",");
        if (!nachFarbe.has(schluessel)) nachFarbe.set(schluessel, { farbe: { r: c.x, g: c.y, b: c.z, a: c.w }, geometrien: [] });
        nachFarbe.get(schluessel).geometrien.push(geometrie);
        hatGeometrie = true;
      }
      if (hatGeometrie) bauteile++;
      if (index % 200 === 0) fortschritt(`IFC wird gelesen … ${index + 1} von ${total} Bauteilen`);
    });
  } finally {
    if (modellId >= 0) api.CloseModel(modellId);
  }
  if (!bauteile) throw new Error("Im IFC steckt keine darstellbare Geometrie.");

  fortschritt(`Baue Modell … ${bauteile} Bauteile, ${nachFarbe.size} Farben`);
  const wurzel = new THREE.Group();
  wurzel.name = "IFC";
  nachFarbe.forEach(({ farbe, geometrien }) => {
    const zusammen = mergeGeometries(geometrien, false);
    geometrien.forEach((g) => g.dispose());
    if (!zusammen) return;
    const material = new THREE.MeshStandardMaterial({
      // IFC-Farben sind Anzeigefarben (sRGB) -- so deklarieren, dann
      // schreibt der Exporter den richtigen linearen Wert ins glTF.
      color: new THREE.Color().setRGB(farbe.r, farbe.g, farbe.b, THREE.SRGBColorSpace),
      roughness: 0.85,
      metalness: 0,
      transparent: farbe.a < 1,
      opacity: farbe.a,
      side: THREE.DoubleSide
    });
    wurzel.add(new THREE.Mesh(zusammen, material));
  });

  fortschritt("Schreibe .glb …");
  const exporter = new GLTFExporter();
  const glb = await exporter.parseAsync(wurzel, { binary: true });
  wurzel.traverse((o) => {
    if (o.isMesh) {
      o.geometry.dispose();
      o.material.dispose();
    }
  });
  return { glb: new Blob([glb], { type: "model/gltf-binary" }), bauteile, meshes: wurzel.children.length };
}
