/* ============================================================
   Abschreibungen -- Abschreibungstabelle für Bürogeräte und Büromobiliar.

   Ersetzt eine Excel-Tabelle: pro Gegenstand Kaufbetrag, Kaufjahr und
   Abschreibungsdauer in Jahren, daraus pro Kalenderjahr der
   ABSCHREIBUNGSWERT (der Betrag, der in diesem Jahr abgeschrieben wird --
   das ist die Zahl für die Steuererklärung) und der RESTWERT per Ende Jahr.
   Die beiden Sichten sind oben umschaltbar; die Spalten sind die Jahre.

   Linear abgeschrieben, aber nie unter CHF 1.00: ein praktisch
   abgeschriebenes Gerät bleibt mit einem Franken in der Tabelle, bis es
   entsorgt und hier gelöscht wird (so hat man die Übersicht, was im Büro
   noch steht). Der Franken Restwert ist also kein Rundungsrest, sondern
   Absicht -- siehe berechne().

   Zwei getrennte Tabellen (Bürogeräte, Büromobiliar), jede mit Titel und
   eigener Summenzeile unten. Bewusst KEIN Gesamttotal über beide (Dezember
   2026, ausdrücklich so gewünscht) -- für die Steuererklärung zählen die
   Kategorien einzeln.

   Alle Gegenstände liegen in EINER JSON-Datei auf Nextcloud
   (Buero/Admin/App/Abschreibungen/abschreibungen.json). Speichern wie bei
   der Finanzplanung: jede Änderung ist eine reine Funktion (mutateFn), die
   sofort auf den lokalen Stand (optimistisch, fürs UI) und danach, seriell
   in einer Warteschlange, auf einen frisch vom Server geholten Stand
   angewendet wird. Zwei Geräte überschreiben sich so nicht gegenseitig.

   Nextcloud-Login, proxyFetch/authHeader/davPath/ncSegments/
   appModuleFolderPath/ensureFolderPath, Einstellungen-UI, chNumber, uid()
   usw. kommen aus ../shared/common.js.
   ============================================================ */

const LS_CACHE_KEY = "abschreibungen_cache";
const LS_ANSICHT_KEY = "abschreibungen_ansicht";

const ABSCHREIBUNGEN_TARGET_FOLDER_PATH = appModuleFolderPath("Abschreibungen");
const ABSCHREIBUNGEN_FILENAME = "abschreibungen.json";

// Unter diesen Wert wird nie abgeschrieben (in Rappen) -- siehe Kopf.
const MIN_RESTWERT_RP = 100;

// Reihenfolge hier = Reihenfolge der Abschnitte in der Tabelle.
// jahreVorschlag: Vorbelegung der Abschreibungsdauer beim Anlegen, nach
// dem ESTV-Merkblatt A (linear: EDV/Büromaschinen 20% = 5 Jahre,
// Büromobiliar 12.5% = 8 Jahre) -- nur ein Vorschlag, frei änderbar.
const SECTIONS = [
  { key: "geraete", label: "Bürogeräte", einzahl: "Gerät", jahreVorschlag: 5 },
  { key: "mobiliar", label: "Büromobiliar", einzahl: "Möbel", jahreVorschlag: 8 }
];

const ANSICHTEN = {
  abschreibung: { label: "Abschreibungswert", spalte: "Abschreibung" },
  restwert: { label: "Restwert", spalte: "Restwert Ende Jahr" }
};

function blankData() {
  return { geraete: [], mobiliar: [], updatedAt: null, updatedBy: null };
}
function normalizeData(data) {
  if (!data || typeof data !== "object") return blankData();
  SECTIONS.forEach((sec) => { if (!Array.isArray(data[sec.key])) data[sec.key] = []; });
  return data;
}

let appData = normalizeData(loadJSON(LS_CACHE_KEY, null));
let ansicht = localStorage.getItem(LS_ANSICHT_KEY) === "restwert" ? "restwert" : "abschreibung";
// Erste Jahresspalte. Standard: das Vorjahr -- die Steuererklärung wird
// im Frühling fürs vergangene Jahr gemacht, und das laufende Jahr steht
// gleich daneben. Mit ‹ › verschiebbar, damit man auch weit zurück oder
// nach vorn schauen kann.
let startJahr = new Date().getFullYear() - 1;

// ---------- Nextcloud ----------

function abschreibungenSegments() {
  return ncSegments(ABSCHREIBUNGEN_TARGET_FOLDER_PATH);
}
function ensureAbschreibungenFolder() {
  return ensureFolderPath(abschreibungenSegments());
}
function pingRelPath() {
  return davPath([...abschreibungenSegments(), "_ping"].join("/"));
}
function dateiRelPath() {
  return davPath([...abschreibungenSegments(), ABSCHREIBUNGEN_FILENAME].join("/"));
}
async function fetchDatei() {
  const res = await proxyFetch(dateiRelPath(), { method: "GET", headers: authHeader() });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Status ${res.status}`);
  const text = await res.text();
  return text.trim() ? normalizeData(JSON.parse(text)) : null;
}
async function putDatei(data) {
  const res = await proxyFetch(dateiRelPath(), {
    method: "PUT",
    headers: { ...authHeader(), "Content-Type": "application/json" },
    body: JSON.stringify(data, null, 2)
  });
  if (!res.ok) throw new Error(`Speichern fehlgeschlagen (${res.status})`);
}

// ---------- Laden ----------

async function refresh() {
  render();
  const line = document.getElementById("syncLine");
  if (!isConfigured()) {
    line.textContent = "Nextcloud noch nicht eingerichtet · Einstellungen ⚙";
    return;
  }
  if (!navigator.onLine) {
    line.textContent = "Offline · zeige zuletzt geladenen Stand";
    return;
  }
  line.textContent = "Lädt…";
  try {
    await ensureAbschreibungenFolder();
    const serverData = await fetchDatei();
    appData = serverData || blankData();
    saveJSON(LS_CACHE_KEY, appData);
    line.textContent = serverData ? "Synchronisiert" : "Noch keine Tabelle (wird beim ersten Eintrag angelegt)";
  } catch (err) {
    console.warn("Abschreibungen konnten nicht geladen werden:", err);
    line.textContent = "Fehler beim Laden · zeige zuletzt geladenen Stand";
  }
  render();
}

// ---------- Speichern (siehe Kopf-Kommentar) ----------

let syncQueue = Promise.resolve();

function mutate(mutateFn) {
  appData = mutateFn(appData) || appData;
  saveJSON(LS_CACHE_KEY, appData);
  render();
  syncQueue = syncQueue.then(() => persist(mutateFn));
  return syncQueue;
}

async function persist(mutateFn) {
  const line = document.getElementById("syncLine");
  if (!isConfigured()) {
    line.textContent = "Nextcloud noch nicht eingerichtet · Einstellungen ⚙";
    return;
  }
  if (!navigator.onLine) {
    line.textContent = "Offline · Änderungen nur lokal gespeichert";
    return;
  }
  line.textContent = "Speichert…";
  try {
    await ensureAbschreibungenFolder();
    const serverData = (await fetchDatei()) || blankData();
    const merged = mutateFn(serverData) || serverData;
    merged.updatedAt = new Date().toISOString();
    merged.updatedBy = personName();
    await putDatei(merged);
    appData = merged;
    saveJSON(LS_CACHE_KEY, merged);
    line.textContent = "Gespeichert";
  } catch (err) {
    console.warn("Abschreibungen konnten nicht gespeichert werden:", err);
    line.textContent = "Fehler beim Speichern";
  }
  render();
}

// ---------- Berechnung ----------

function rappen(betrag) {
  return Math.round((Number(betrag) || 0) * 100);
}
function jahreVon(item) {
  return Math.max(1, Math.round(Number(item.jahre) || 1));
}
function kaufjahrVon(item) {
  return Math.round(Number(item.kaufjahr) || 0);
}

// Abschreibung und Restwert eines Gegenstands für das Kalenderjahr `jahr`
// (Stand ENDE Jahr), beides in Rappen. Vor dem Kaufjahr gibt es nichts
// (restwert null -- die Zelle bleibt leer, nicht "0").
//
// Linear: Kaufbetrag ÷ Jahre, auf den Rappen gerundet, in jedem Jahr der
// Dauer gleich -- nur das LETZTE Jahr nimmt den Rest bis auf CHF 1.00,
// damit Rundungsreste nicht als "noch ein Jahr mit 2 Rappen" übrigbleiben.
// Unter CHF 1.00 geht es nie (MIN_RESTWERT_RP): der Franken bleibt stehen,
// bis der Gegenstand entsorgt und gelöscht wird. Ein Kaufbetrag von CHF 1.00
// (oder weniger) wird darum gar nicht abgeschrieben.
// Gerechnet wird in ganzen Rappen, damit sich keine Fliesskomma-Reste
// aufsummieren.
function berechne(item, jahr) {
  const kaufjahr = kaufjahrVon(item);
  if (!kaufjahr || jahr < kaufjahr) return { abschreibung: 0, restwert: null };
  const betrag = Math.max(0, rappen(item.kaufbetrag));
  const jahre = jahreVon(item);
  const rate = Math.round(betrag / jahre);
  const letztes = kaufjahr + jahre - 1;
  let rest = betrag;
  let abschreibung = 0;
  for (let j = kaufjahr; j <= jahr; j++) {
    let ziel;
    if (rest <= MIN_RESTWERT_RP || j > letztes) ziel = rest;
    else if (j === letztes) ziel = MIN_RESTWERT_RP;
    else ziel = Math.max(rest - rate, MIN_RESTWERT_RP);
    abschreibung = rest - ziel;
    rest = ziel;
  }
  return { abschreibung, restwert: rest };
}

// modus: "abschreibung" oder "restwert" -- die Oberfläche zeigt die gewählte
// Ansicht (globales `ansicht`), der Ausdruck baut IMMER beide (renderDruck()).
function wertFuerAnsicht(item, jahr, modus = ansicht) {
  const w = berechne(item, jahr);
  return modus === "restwert" ? w.restwert : w.abschreibung;
}

// Letztes Jahr, in dem noch etwas abgeschrieben wird -- bestimmt, wie weit
// die Spalten nach rechts reichen.
function letztesJahr(item) {
  return kaufjahrVon(item) + jahreVon(item) - 1;
}
function alleItems(data) {
  return SECTIONS.flatMap((sec) => data[sec.key] || []);
}
function jahresSpalten(data) {
  const heute = new Date().getFullYear();
  let ende = Math.max(startJahr + 4, heute + 1);
  alleItems(data).forEach((item) => { ende = Math.max(ende, letztesJahr(item)); });
  const jahre = [];
  for (let j = startJahr; j <= ende; j++) jahre.push(j);
  return jahre;
}

function chRappen(rp) {
  return chNumber(rp / 100);
}
// Beträge immer mit zwei Nachkommastellen (chNumber lässt "272.2" stehen).
function chBetrag(n) {
  if (n === undefined || n === null || n === "") return "";
  const num = Number(n);
  if (isNaN(num)) return String(n);
  return num.toLocaleString("de-CH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function chBetragRp(rp) {
  return chBetrag(rp / 100);
}

// ---------- Rendering ----------

function findItem(data, id) {
  for (const sec of SECTIONS) {
    const item = (data[sec.key] || []).find((r) => r.id === id);
    if (item) return { item, section: sec.key };
  }
  return null;
}

function jahresZellenHtml(item, jahre, heute, modus) {
  return jahre.map((jahr) => {
    const w = berechne(item, jahr);
    const klassen = ["ab-jahr"];
    if (jahr === heute) klassen.push("ab-heute");
    let text = "";
    if (w.restwert !== null) {
      if (modus === "restwert") {
        text = chBetragRp(w.restwert);
        // Nur noch der Franken: dezent, damit das Aktive heraussticht.
        if (w.restwert <= MIN_RESTWERT_RP && jahr > letztesJahr(item)) klassen.push("ab-fertig");
      } else {
        text = w.abschreibung ? chBetragRp(w.abschreibung) : "";
      }
    }
    return `<td class="${klassen.join(" ")}">${text}</td>`;
  }).join("");
}

// druck: ohne Klick-Elemente (Aktionen, "+"-Zeile) -- der Druckbereich
// ist reine Darstellung.
function rowHtml(sec, item, index, count, jahre, heute, modus, druck) {
  const canUp = index > 0;
  const canDown = index < count - 1;
  const aktionen = druck ? "" : `<td class="ab-row-actions">
      <button type="button" class="row-action" data-action="move" data-id="${item.id}" data-direction="-1" title="Nach oben verschieben"${canUp ? "" : " disabled"}>▲</button>
      <button type="button" class="row-action" data-action="move" data-id="${item.id}" data-direction="1" title="Nach unten verschieben"${canDown ? "" : " disabled"}>▼</button>
      <button type="button" class="row-action" data-action="delete" data-id="${item.id}" title="Löschen (entsorgt)">×</button>
    </td>`;
  const titel = druck
    ? escapeHtml(item.bezeichnung)
    : `<span class="ab-row-title" data-action="edit" data-id="${item.id}" title="Klicken zum Bearbeiten">${escapeHtml(item.bezeichnung)}</span>`;
  return `<tr class="ab-row" data-id="${item.id}">
    <td class="ab-bezeichnung">${titel}</td>
    <td class="ab-zahl">${chBetrag(item.kaufbetrag)}</td>
    <td class="ab-zahl">${kaufjahrVon(item) || ""}</td>
    <td class="ab-zahl">${jahreVon(item)}</td>
    <td class="ab-bemerkung" title="${escapeHtml(item.bemerkung || "")}">${escapeHtml(item.bemerkung || "")}</td>
    ${jahresZellenHtml(item, jahre, heute, modus)}
    ${aktionen}
  </tr>`;
}

// Summen einer Liste von Gegenständen: Kaufbeträge und je Jahr der Wert
// der aktuellen Ansicht (in Rappen).
function summen(items, jahre, modus) {
  const kauf = items.reduce((s, it) => s + rappen(it.kaufbetrag), 0);
  const proJahr = jahre.map((jahr) => items.reduce((s, it) => s + (wertFuerAnsicht(it, jahr, modus) || 0), 0));
  return { kauf, proJahr };
}

function summenZellenHtml(sum, jahre, heute, klasse) {
  return jahre.map((jahr, idx) => {
    const v = sum.proJahr[idx];
    return `<td class="${klasse} ab-jahr${jahr === heute ? " ab-heute" : ""}">${v ? chBetragRp(v) : ""}</td>`;
  }).join("");
}

// Eine Tabelle je Kategorie: Titel darüber, Spaltenkopf, Zeilen, "+"-Knopf,
// Summenzeile unten. Die Summenzeile ist die der Kategorie -- ein Total
// über beide gibt es bewusst nicht (siehe Kopf).
function kopfHtml(jahre, heute, modus, druck) {
  const spalte = ANSICHTEN[modus].spalte;
  const jahrKoepfe = jahre.map((j) => `<th class="ab-jahr${j === heute ? " ab-heute" : ""}" title="${spalte} ${j}">${j}</th>`).join("");
  return `<thead><tr>
    <th>Bezeichnung</th>
    <th class="ab-zahl">Kaufbetrag</th>
    <th class="ab-zahl">Kaufjahr</th>
    <th class="ab-zahl">Jahre</th>
    <th>Bemerkung</th>
    ${jahrKoepfe}
    ${druck ? "" : "<th></th>"}
  </tr></thead>`;
}

function summenZeileHtml(sec, items, jahre, heute, modus, druck) {
  const sum = summen(items, jahre, modus);
  return `<tr class="ab-summe-row">
    <td>Total ${escapeHtml(sec.label)}</td>
    <td class="ab-zahl">${sum.kauf ? chBetragRp(sum.kauf) : ""}</td>
    <td></td><td></td><td></td>
    ${summenZellenHtml(sum, jahre, heute, "ab-zahl")}
    ${druck ? "" : "<td></td>"}
  </tr>`;
}

function sectionHtml(sec, data, jahre, heute, modus, druck) {
  const items = data[sec.key] || [];
  let zeilen = "";
  items.forEach((item, idx) => { zeilen += rowHtml(sec, item, idx, items.length, jahre, heute, modus, druck); });
  if (!druck) {
    zeilen += `<tr class="ab-add-row"><td colspan="${6 + jahre.length}"><button type="button" class="ab-link-btn" data-action="add" data-section="${sec.key}">+ ${escapeHtml(sec.einzahl)}</button></td></tr>`;
  }
  zeilen += summenZeileHtml(sec, items, jahre, heute, modus, druck);
  return `<section class="ab-block" data-section="${sec.key}">
    <h2 class="ab-block-titel">${escapeHtml(sec.label)}</h2>
    <div class="table-block"><div class="table-wrap table-scroll">
      <table class="ab-table">${kopfHtml(jahre, heute, modus, druck)}<tbody>${zeilen}</tbody></table>
    </div></div>
  </section>`;
}

// Der Ausdruck hat IMMER zwei Seiten (Dezember 2026, ausdrücklich so
// gewünscht): eine mit dem Abschreibungswert, eine mit dem Restwert --
// unabhängig davon, welche Ansicht gerade am Bildschirm steht. Der
// Druckbereich #abDruck ist am Bildschirm unsichtbar und wird bei jedem
// render() mitgebaut, damit er beim Drucken immer den aktuellen Stand hat.
function renderDruck(jahre, heute) {
  const seiten = Object.keys(ANSICHTEN).map((modus) => `<section class="ab-druckseite">
    <h1>Abschreibungen</h1>
    <p class="ab-druck-ansicht">${ANSICHTEN[modus].label} · Stand ${heute}</p>
    ${SECTIONS.map((sec) => sectionHtml(sec, appData, jahre, heute, modus, true)).join("")}
  </section>`);
  document.getElementById("abDruck").innerHTML = seiten.join("");
}

function render() {
  const heute = new Date().getFullYear();
  const jahre = jahresSpalten(appData);
  document.querySelectorAll("[data-ansicht]").forEach((btn) => {
    btn.classList.toggle("aktiv", btn.dataset.ansicht === ansicht);
  });
  document.getElementById("startJahrLabel").textContent = `ab ${startJahr}`;
  document.getElementById("abTabellen").innerHTML = SECTIONS.map((sec) => sectionHtml(sec, appData, jahre, heute, ansicht, false)).join("");
  renderDruck(jahre, heute);
}

// ---------- Bearbeiten-Dialog ----------

let editId = null;

function oeffneDialog(item, section) {
  editId = item ? item.id : null;
  document.getElementById("editTitel").textContent = item ? "Bearbeiten" : "Neu";
  document.getElementById("inputBezeichnung").value = item ? item.bezeichnung || "" : "";
  document.getElementById("inputKategorie").value = section;
  document.getElementById("inputKaufbetrag").value = item ? item.kaufbetrag ?? "" : "";
  document.getElementById("inputKaufjahr").value = item ? kaufjahrVon(item) || "" : new Date().getFullYear();
  const sec = SECTIONS.find((s) => s.key === section);
  document.getElementById("inputJahre").value = item ? jahreVon(item) : sec.jahreVorschlag;
  document.getElementById("inputBemerkung").value = item ? item.bemerkung || "" : "";
  document.getElementById("deleteBtn").hidden = !item;
  document.getElementById("editOverlay").classList.remove("hidden");
  document.getElementById("inputBezeichnung").focus();
}
function schliesseDialog() {
  document.getElementById("editOverlay").classList.add("hidden");
  editId = null;
}

function speichereDialog() {
  const bezeichnung = document.getElementById("inputBezeichnung").value.trim();
  if (!bezeichnung) { document.getElementById("inputBezeichnung").focus(); return; }
  const section = document.getElementById("inputKategorie").value;
  const kaufbetrag = Math.round((Number(document.getElementById("inputKaufbetrag").value) || 0) * 100) / 100;
  const kaufjahr = Math.round(Number(document.getElementById("inputKaufjahr").value) || 0);
  const jahre = Math.max(1, Math.round(Number(document.getElementById("inputJahre").value) || 1));
  const bemerkung = document.getElementById("inputBemerkung").value.trim();
  if (!kaufjahr) { document.getElementById("inputKaufjahr").focus(); return; }
  const id = editId || uid();
  const neu = { id, bezeichnung, kaufbetrag, kaufjahr, jahre, bemerkung };
  schliesseDialog();
  // Wechselt die Kategorie, zieht der Gegenstand in den anderen Abschnitt
  // (ans Ende); sonst bleibt er an seinem Platz.
  mutate((data) => {
    const bisher = findItem(data, id);
    if (bisher && bisher.section === section) {
      const arr = data[section];
      arr[arr.indexOf(bisher.item)] = neu;
    } else {
      if (bisher) data[bisher.section] = data[bisher.section].filter((r) => r.id !== id);
      if (!data[section]) data[section] = [];
      data[section].push(neu);
    }
    return data;
  });
}

function loesche(id) {
  const gefunden = findItem(appData, id);
  if (!gefunden) return;
  if (!confirm(`"${gefunden.item.bezeichnung}" aus der Tabelle löschen?\n\nDamit verschwindet auch der Restwert -- gedacht für entsorgte Gegenstände.`)) return;
  schliesseDialog();
  mutate((data) => {
    SECTIONS.forEach((sec) => { data[sec.key] = (data[sec.key] || []).filter((r) => r.id !== id); });
    return data;
  });
}

// ---------- Interaktion ----------

function onTableClick(e) {
  const edit = e.target.closest('[data-action="edit"]');
  if (edit) {
    const gefunden = findItem(appData, edit.dataset.id);
    if (gefunden) oeffneDialog(gefunden.item, gefunden.section);
    return;
  }
  const add = e.target.closest('[data-action="add"]');
  if (add) { oeffneDialog(null, add.dataset.section); return; }

  const del = e.target.closest('[data-action="delete"]');
  if (del) { loesche(del.dataset.id); return; }

  const move = e.target.closest('[data-action="move"]');
  if (move) {
    const { id, direction } = move.dataset;
    const dir = Number(direction);
    mutate((data) => {
      const gefunden = findItem(data, id);
      if (!gefunden) return data;
      const arr = data[gefunden.section];
      const idx = arr.indexOf(gefunden.item);
      const swapIdx = idx + dir;
      if (swapIdx < 0 || swapIdx >= arr.length) return data;
      [arr[idx], arr[swapIdx]] = [arr[swapIdx], arr[idx]];
      return data;
    });
  }
}

function setzeAnsicht(neu) {
  ansicht = neu === "restwert" ? "restwert" : "abschreibung";
  localStorage.setItem(LS_ANSICHT_KEY, ansicht);
  render();
}

// ---------- Init ----------

function init() {
  initSettingsUI({
    checkRelPath: pingRelPath,
    ensureFolderFn: ensureAbschreibungenFolder,
    onSaved: refresh
  });

  document.querySelectorAll("[data-ansicht]").forEach((btn) => {
    btn.addEventListener("click", () => setzeAnsicht(btn.dataset.ansicht));
  });
  document.getElementById("prevJahrBtn").addEventListener("click", () => { startJahr--; render(); });
  document.getElementById("nextJahrBtn").addEventListener("click", () => { startJahr++; render(); });

  document.getElementById("abTabellen").addEventListener("click", onTableClick);

  document.getElementById("editForm").addEventListener("submit", (e) => { e.preventDefault(); speichereDialog(); });
  document.getElementById("closeEdit").addEventListener("click", schliesseDialog);
  document.getElementById("deleteBtn").addEventListener("click", () => { if (editId) loesche(editId); });

  document.getElementById("printBtn").addEventListener("click", () => window.print());
  document.getElementById("helpBtn").addEventListener("click", () => document.getElementById("helpOverlay").classList.remove("hidden"));
  document.getElementById("closeHelp").addEventListener("click", () => document.getElementById("helpOverlay").classList.add("hidden"));

  window.addEventListener("online", refresh);
  window.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") refresh();
  });

  refresh();

  registerServiceWorkerWithAutoUpdate();
}

document.addEventListener("DOMContentLoaded", init);
