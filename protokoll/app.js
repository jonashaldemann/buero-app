/* ============================================================
   Protokoll — Sitzungsprotokolle (Aktennotizen) erfassen: Header
   (Titel/Projekt/Datum/Zeit/Ort), Teilnehmende (mit optionalem Kürzel
   für Pendenzen -- Büro-Personen bekommen automatisch ihre Initialen),
   Hauptteil als einfache Liste aus Zwischentiteln und Bullet Points
   (analog zu Phasen/Modulen bei den Offerten). Ein Bullet Point mit
   Kürzel einer BÜRO-Person wird beim Speichern automatisch als
   Pendenz in die Pendenzenliste übernommen (siehe syncInternePendenzen()).

   Struktur (ein File pro Protokoll, Liste + Editor) bewusst analog zu
   Offerten gehalten. PDF-Export kommt aus pdf.js (exportProtokollPdf()).

   Nextcloud-Login, proxyFetch/authHeader/davPath, Einstellungen-UI usw.
   kommen aus ../shared/common.js (gemeinsam mit den anderen Modulen).
   ============================================================ */

const LS_KEYS = {
  cache: "protokoll_cache"
};

const PROTOKOLL_TARGET_FOLDER_PATH = appModuleFolderPath("Protokolle");

// Pendenzen-Speicherort -- Kopie aus pendenzen/app.js: für die automatische
// Pendenz-Erfassung aus internen Bullet Points (siehe syncInternePendenzen()).
const PENDENZEN_TARGET_FOLDER_PATH = appModuleFolderPath("Pendenzen");
const PENDENZEN_FILENAME = "pendenzen.json";

let protokolle = loadJSON(LS_KEYS.cache, []); // { filename, data }
// Projekte + Mitarbeitende aus der zentralen config.json (siehe
// shared/common.js, refreshAppConfig()).
let projectList = appConfig.projekte;
let personen = appConfig.mitarbeitende; // Büro-Personen für Teilnehmende/Kürzel

let editingProtokoll = null;
let editingFilename = null;
let editingBaselineUpdatedAt = null;

let draggedRow = null; // beim Drag&Drop der Hauptteil-Zeilen (siehe renderAbschnitte())

// ---------- Zentrale Konfiguration (Mitarbeitende + Projekte) ----------

async function refreshAppData() {
  await refreshAppConfig();
  projectList = appConfig.projekte;
  personen = appConfig.mitarbeitende;
  renderProjektSelect();
}

// Beim Protokoll gelten Projektnummer UND Projektname (anders als bei
// Zeiterfassung/Pendenzen, die nur den Namen zeigen) -- "021 – Neubau
// Werkhof" statt nur "Neubau Werkhof". Baut bewusst aus den am Protokoll
// SELBST gespeicherten Feldern (projekt/projektName, siehe
// readHeaderFieldsIntoProtokoll()) statt aus einer erneuten Live-Suche in
// projectList -- sonst wäre bei einer mehrfach vergebenen Nummer (z.B.
// "000" für mehrere interne Kategorien) nicht mehr rekonstruierbar, welcher
// der gleichnummerigen Einträge tatsächlich gemeint war.
function projectLabel(protokoll) {
  if (!protokoll.projekt) return "";
  return protokoll.projektName ? `${protokoll.projekt} – ${protokoll.projektName}` : protokoll.projekt;
}

// Optionen-Werte sind der Array-Index in projectList, NICHT die Nummer --
// die zentrale Liste erlaubt dieselbe Nummer mehrfach (siehe README,
// "Projektnamen zentral verwalten"), z.B. "000 Büro Allgemein" und
// "000 Akquisition"; über die Nummer allein liessen sich zwei solche
// Optionen im Dropdown nicht auseinanderhalten. Nummer UND Name jeder
// Option stehen deshalb als data-Attribute, siehe readHeaderFieldsIntoProtokoll().
function renderProjektSelect() {
  const select = document.getElementById("inputProjekt");
  if (!select) return;
  const currentId = editingProtokoll ? editingProtokoll.projekt : "";
  const currentName = editingProtokoll ? editingProtokoll.projektName : "";

  // Bevorzugt eine Option, die sowohl in Nummer ALS AUCH Name übereinstimmt
  // (disambiguiert eine doppelt vergebene Nummer); ohne Namens-Treffer (z.B.
  // bei noch nicht gespeicherten alten Protokollen ohne projektName) reicht
  // die Nummer allein.
  let matchIndex = projectList.findIndex((p) => p.id === currentId && p.name === currentName);
  if (matchIndex === -1) matchIndex = projectList.findIndex((p) => p.id === currentId);

  let options = projectList.map(
    (p, i) => `<option value="${i}" data-id="${escapeHtml(p.id)}" data-name="${escapeHtml(p.name)}">${escapeHtml(p.id)} – ${escapeHtml(p.name)}</option>`
  );
  if (currentId && matchIndex === -1) {
    options = [
      `<option value="-1" data-id="${escapeHtml(currentId)}" data-name="${escapeHtml(currentName)}">${escapeHtml(currentId)} – ${escapeHtml(currentName)} (nicht mehr in der Liste)</option>`,
      ...options
    ];
  }
  select.innerHTML = '<option value="">– kein Projekt –</option>' + options.join("");
  select.value = currentId ? String(matchIndex) : "";
}

// ---------- Personen (Büro-Personen für Teilnehmende/Kürzel) ----------

// Kürzel für Büro-Personen: automatisch die Initialen (wie bei den
// Personen-Kürzeln in Pendenzen) -- externe Teilnehmende bekommen ihr
// Kürzel stattdessen frei eingetragen (siehe renderTeilnehmende()).
function personInitials(name) {
  return (name || "")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

// ---------- Nextcloud: Protokolle ----------

function protokollSegments() {
  return ncSegments(PROTOKOLL_TARGET_FOLDER_PATH);
}
function ensureProtokollFolder() {
  return ensureFolderPath(protokollSegments());
}
function pingRelPath() {
  return davPath([...protokollSegments(), "_ping"].join("/"));
}

const PROPFIND_LIST_BODY =
  '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:displayname/></d:prop></d:propfind>';

async function listProtokollFilenames() {
  const relPath = davPath(protokollSegments().join("/") + "/");
  const res = await proxyFetch(relPath, {
    method: "PROPFIND",
    headers: { ...authHeader(), Depth: "1", "Content-Type": "application/xml" },
    body: PROPFIND_LIST_BODY
  });
  if (!res.ok) throw new Error(`Ordnerinhalt lesen fehlgeschlagen (${res.status})`);
  const xmlText = await res.text();
  const doc = new DOMParser().parseFromString(xmlText, "application/xml");
  const hrefs = Array.from(doc.getElementsByTagNameNS("DAV:", "href")).map((el) => el.textContent);
  return hrefs
    .map((href) => decodeURIComponent(href.replace(/\/$/, "").split("/").pop() || ""))
    .filter((name) => name.toLowerCase().endsWith(".json"));
}

async function fetchProtokollFile(filename) {
  const relPath = davPath([...protokollSegments(), filename].join("/"));
  const res = await proxyFetch(relPath, { method: "GET", headers: authHeader() });
  if (!res.ok) throw new Error(`${filename}: Status ${res.status}`);
  const text = await res.text();
  return JSON.parse(text);
}

async function putProtokollFile(filename, data) {
  const relPath = davPath([...protokollSegments(), filename].join("/"));
  const res = await proxyFetch(relPath, {
    method: "PUT",
    headers: { ...authHeader(), "Content-Type": "application/json" },
    body: JSON.stringify(data, null, 2)
  });
  if (!res.ok) throw new Error(`Speichern fehlgeschlagen (${res.status})`);
}

async function deleteProtokollFile(filename) {
  const relPath = davPath([...protokollSegments(), filename].join("/"));
  const res = await proxyFetch(relPath, { method: "DELETE", headers: authHeader() });
  if (!res.ok && res.status !== 404) throw new Error(`Löschen fehlgeschlagen (${res.status})`);
}

async function refreshProtokolle() {
  const line = document.getElementById("syncLine");
  if (!isConfigured()) {
    line.textContent = "Nextcloud noch nicht eingerichtet · Einstellungen ⚙";
    renderList();
    return;
  }
  if (!navigator.onLine) {
    line.textContent = "Offline · zeige zuletzt geladenen Stand";
    renderList();
    return;
  }
  line.textContent = "Lädt…";
  try {
    await ensureProtokollFolder();
    const filenames = await listProtokollFilenames();
    const loaded = await Promise.all(
      filenames.map(async (filename) => {
        try {
          const data = await fetchProtokollFile(filename);
          if (!data || typeof data !== "object") throw new Error("ungültiger/leerer Inhalt");
          return { filename, data };
        } catch (err) {
          console.warn("Konnte Protokoll nicht laden:", filename, err);
          return null;
        }
      })
    );
    protokolle = loaded.filter(Boolean);
    saveJSON(LS_KEYS.cache, protokolle);
    line.textContent = "Synchronisiert";
  } catch (err) {
    console.warn("Protokolle konnten nicht geladen werden:", err);
    line.textContent = "Fehler beim Laden · zeige zuletzt geladenen Stand";
  }
  renderList();
}

function sanitizeJsonFilename(name) {
  let clean = name.trim().replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, " ").trim();
  if (!clean) clean = `protokoll-${uid()}`;
  if (!clean.toLowerCase().endsWith(".json")) clean += ".json";
  return clean;
}

function uniqueFilename(base) {
  const known = new Set(protokolle.map((p) => p.filename));
  if (!known.has(base)) return base;
  const stem = base.replace(/\.json$/i, "");
  let n = 2;
  let candidate;
  do {
    candidate = `${stem} (${n}).json`;
    n++;
  } while (known.has(candidate));
  return candidate;
}

// ---------- Formatierung ----------

function chDate(dateStr) {
  if (!dateStr) return "–";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
  if (!m) return dateStr;
  return `${m[3]}.${m[2]}.${m[1]}`;
}
function chDateTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// ---------- Rendering: Liste ----------

function renderList() {
  document.getElementById("countLabel").textContent = String(protokolle.length);
  const body = document.getElementById("protokollBody");

  if (protokolle.length === 0) {
    body.innerHTML = '<tr><td colspan="5">Noch keine Protokolle geladen.</td></tr>';
    return;
  }

  const sorted = protokolle
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => p && p.data)
    .sort((a, b) => String(b.p.data.datum || "").localeCompare(String(a.p.data.datum || "")));

  body.innerHTML = sorted
    .map(({ p, i }) => {
      const d = p.data;
      return `<tr data-clickable data-index="${i}">
        <td>${escapeHtml(chDate(d.datum))}</td>
        <td>${escapeHtml(d.titel || "–")}</td>
        <td>${escapeHtml(projectLabel(d) || "–")}</td>
        <td>${escapeHtml(d.ort || "–")}</td>
        <td>${(d.teilnehmende || []).length}</td>
      </tr>`;
    })
    .join("");

  body.querySelectorAll("tr[data-clickable]").forEach((tr) => {
    tr.addEventListener("click", () => {
      const idx = parseInt(tr.dataset.index, 10);
      openEditor(protokolle[idx].data, protokolle[idx].filename);
    });
  });
}

// ---------- Editor: Grunddaten ----------

// Aktuelle Uhrzeit, auf die nächstgelegenen 15 Minuten gerundet (auf- oder
// abgerundet, je nachdem was näher liegt) -- wie beim Datum ein sinnvoller
// Vorschlag für ein neues Protokoll statt einer leeren Zeit. setMinutes()
// rollt bei 60 automatisch auf die nächste Stunde über.
function roundedTimeNow() {
  const d = new Date();
  const rounded = Math.round(d.getMinutes() / 15) * 15;
  d.setMinutes(rounded, 0, 0);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function blankProtokoll() {
  return {
    titel: "",
    projekt: "",
    projektName: "", // siehe renderProjektSelect() -- zur Disambiguierung, falls dieselbe Nummer mehrfach vergeben ist
    datum: formatDate(new Date()),
    zeitVon: roundedTimeNow(),
    zeitBis: "",
    ort: "",
    teilnehmende: [],
    abschnitte: [{ typ: "bullet", id: uid(), text: "", kuerzel: [] }],
    syncedPendenzIds: [],
    updatedAt: null,
    updatedBy: null
  };
}

function openEditor(protokoll, filename) {
  editingProtokoll = protokoll ? JSON.parse(JSON.stringify(protokoll)) : blankProtokoll();
  editingFilename = filename || null;
  editingBaselineUpdatedAt = editingProtokoll.updatedAt || null;

  document.getElementById("editorTitle").textContent = filename ? "Protokoll bearbeiten" : "Neues Protokoll";
  document.getElementById("inputTitel").value = editingProtokoll.titel || "";
  renderProjektSelect();
  document.getElementById("inputDatum").value = editingProtokoll.datum || formatDate(new Date());
  document.getElementById("inputZeitVon").value = editingProtokoll.zeitVon || "";
  document.getElementById("inputZeitBis").value = editingProtokoll.zeitBis || "";
  document.getElementById("inputOrt").value = editingProtokoll.ort || "";
  document.getElementById("editorResult").textContent = "";
  document.getElementById("editorResult").className = "test-result";
  document.getElementById("deleteProtokollBtn").style.display = filename ? "" : "none";

  renderTeilnehmende();
  renderAbschnitte();
  document.getElementById("editorOverlay").classList.remove("hidden");
}

function closeEditor() {
  document.getElementById("editorOverlay").classList.add("hidden");
  editingProtokoll = null;
  editingFilename = null;
  editingBaselineUpdatedAt = null;
}

function readHeaderFieldsIntoProtokoll() {
  editingProtokoll.titel = document.getElementById("inputTitel").value.trim();
  const projektSelect = document.getElementById("inputProjekt");
  const projektOpt = projektSelect.options[projektSelect.selectedIndex];
  editingProtokoll.projekt = (projektOpt && projektOpt.dataset.id) || "";
  editingProtokoll.projektName = (projektOpt && projektOpt.dataset.name) || "";
  editingProtokoll.datum = document.getElementById("inputDatum").value || formatDate(new Date());
  editingProtokoll.zeitVon = document.getElementById("inputZeitVon").value || "";
  editingProtokoll.zeitBis = document.getElementById("inputZeitBis").value || "";
  editingProtokoll.ort = document.getElementById("inputOrt").value.trim();
}

// ---------- Editor: Teilnehmende ----------

// Kürzel-Änderungen an einer Büro-Person sind nicht erlaubt (immer die
// automatisch berechneten Initialen) -- nur bei extern eingetragenen
// Teilnehmenden ist das Kürzel-Feld frei editierbar.
function renderTeilnehmende() {
  const list = document.getElementById("teilnehmendeList");
  const teilnehmende = editingProtokoll.teilnehmende;

  list.innerHTML = teilnehmende
    .map((t, i) => {
      const kuerzelField = t.personKey
        ? `<input type="text" value="${escapeHtml(t.kuerzel)}" disabled title="Automatisch aus dem Namen">`
        : `<input type="text" data-field="kuerzel" data-index="${i}" placeholder="Kürzel" value="${escapeHtml(t.kuerzel || "")}" maxlength="6">`;
      // Freitext-Name steckt in einem eigenen Wrapper, damit die
      // Vorschlagsliste darunter (position:absolute) verankert ist, ohne
      // die Grid-Zeile selbst höher zu machen -- siehe renderNameSuggestions().
      const nameField = t.personKey
        ? `<span class="teilnehmer-name">${escapeHtml(t.name)}</span>`
        : `<div class="teilnehmer-name-wrap">
            <input type="text" class="teilnehmer-name-input" data-field="name" data-index="${i}" placeholder="Name (Vorschläge aus früheren Protokollen)" value="${escapeHtml(t.name || "")}" autocomplete="off">
            <div class="mod-search-results hidden" data-suggest="${i}"></div>
          </div>`;
      return `<div class="teilnehmer-row" data-index="${i}">
        ${nameField}
        ${kuerzelField}
        <button type="button" class="mod-delete" data-action="delete-teilnehmer" data-index="${i}" aria-label="Entfernen">${TRASH_SVG}</button>
      </div>`;
    })
    .join("");

  list.querySelectorAll('[data-field="name"]').forEach((el) => {
    const idx = parseInt(el.dataset.index, 10);
    el.addEventListener("input", () => {
      teilnehmende[idx].name = el.value;
      renderNameSuggestions(idx, el.value);
    });
    // Enter/Tab übernimmt den ersten (bestpassenden) Vorschlag samt Kürzel --
    // gibt es keinen Treffer, bleibt der eingetippte Name als neue, freie
    // Person stehen und Tab/Enter verhalten sich normal.
    el.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== "Tab") return;
      const results = searchExterneTeilnehmende(el.value, idx);
      if (results.length === 0) return;
      e.preventDefault();
      applySuggestionToRow(idx, results[0]);
    });
    el.addEventListener("blur", () => {
      // Kurze Verzögerung, damit ein Klick auf einen Vorschlag (der sonst
      // vor dem Click-Event schon ausgeblendet würde) noch ankommt.
      setTimeout(() => renderNameSuggestions(idx, ""), 150);
    });
  });
  list.querySelectorAll('[data-field="kuerzel"]').forEach((el) => {
    el.addEventListener("input", () => {
      teilnehmende[parseInt(el.dataset.index, 10)].kuerzel = el.value.trim();
      renderAbschnitte(); // Kürzel-Auswahl in den Bullet Points aktualisieren
    });
  });
  list.querySelectorAll('[data-action="delete-teilnehmer"]').forEach((btn) => {
    btn.addEventListener("click", () => {
      teilnehmende.splice(parseInt(btn.dataset.index, 10), 1);
      renderTeilnehmende();
      renderAbschnitte();
    });
  });

  renderPersonQuickAdd();
}

// "+ Max"/"+ Erika"-Knöpfe für noch nicht hinzugefügte Büro-Personen.
function renderPersonQuickAdd() {
  const container = document.getElementById("personQuickAdd");
  const already = new Set(editingProtokoll.teilnehmende.map((t) => t.personKey).filter(Boolean));
  const remaining = personen.filter((p) => !already.has(p.key));
  container.innerHTML = remaining
    .map((p) => `<button type="button" class="add-mod-btn" data-action="quick-add" data-key="${escapeHtml(p.key)}">+ ${escapeHtml(p.name)}</button>`)
    .join("");
  container.querySelectorAll('[data-action="quick-add"]').forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = personen.find((x) => x.key === btn.dataset.key);
      if (!p) return;
      editingProtokoll.teilnehmende.push({ name: p.name, kuerzel: personInitials(p.name), personKey: p.key });
      renderTeilnehmende();
    });
  });
}

function addFreierTeilnehmer() {
  editingProtokoll.teilnehmende.push({ name: "", kuerzel: "", personKey: null });
  renderTeilnehmende();
}

// ---------- Externe Teilnehmende aus früheren Protokollen vorschlagen ----------
//
// Analog zur Modul-Suche bei den Offerten (siehe dort, allKnownModules()):
// bewusst keine separate Personen-Library -- durchsucht einfach die schon
// geladenen Protokolle live, direkt im Namensfeld einer neuen Person (kein
// separates Suchfeld -- Eingeben und Auswählen ist derselbe Schritt). Nur
// EXTERNE Teilnehmende (personKey null), Büro-Personen haben ja bereits
// ihre eigenen "+ Name"-Knöpfe oben (renderPersonQuickAdd()).
function allKnownExterneTeilnehmende() {
  const byName = new Map(); // Name (lowercase) -> {name, kuerzel, datum}
  protokolle.forEach((p) => {
    (p.data.teilnehmende || []).forEach((t) => {
      if (t.personKey || !t.name || !t.name.trim()) return;
      const key = t.name.trim().toLowerCase();
      const bestehend = byName.get(key);
      // Neuestes Protokoll gewinnt, falls sich das Kürzel mal geändert hat.
      if (!bestehend || String(p.data.datum || "") > String(bestehend.datum)) {
        byName.set(key, { name: t.name.trim(), kuerzel: t.kuerzel || "", datum: p.data.datum || "" });
      }
    });
  });
  return [...byName.values()];
}

// excludeIndex: die gerade bearbeitete Zeile selbst nicht als "schon
// hinzugefügt" zählen -- sonst würde ein exakter Treffer (eingetippter
// Name entspricht bereits einem früheren Namen) durch die eigene, live
// mitgeschriebene Zeile fälschlich herausgefiltert.
function searchExterneTeilnehmende(query, excludeIndex) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const already = new Set(
    editingProtokoll.teilnehmende
      .filter((_, i) => i !== excludeIndex)
      .map((t) => (t.name || "").trim().toLowerCase())
  );
  return allKnownExterneTeilnehmende()
    .filter((t) => t.name.toLowerCase().includes(q) && !already.has(t.name.toLowerCase()))
    .sort((a, b) => String(b.datum).localeCompare(String(a.datum)))
    .slice(0, 8);
}

function renderNameSuggestions(index, query) {
  const box = document.querySelector(`[data-suggest="${index}"]`);
  if (!box) return;
  if (!query.trim()) {
    box.classList.add("hidden");
    box.innerHTML = "";
    return;
  }
  const results = searchExterneTeilnehmende(query, index);
  if (results.length === 0) {
    box.classList.add("hidden");
    box.innerHTML = "";
    return;
  }
  box.classList.remove("hidden");
  box.innerHTML = results
    .map(
      (t, i) => `<div class="mod-search-result" data-index="${i}">
        <span class="msr-title">${escapeHtml(t.name)}</span>
        <span class="msr-meta">${t.kuerzel ? escapeHtml(t.kuerzel) : "kein Kürzel"}</span>
      </div>`
    )
    .join("");
  box.querySelectorAll(".mod-search-result").forEach((el) => {
    el.addEventListener("mousedown", (e) => {
      // mousedown statt click, damit das vorherige blur-Ausblenden des
      // Feldes den Klick nicht schon wegschnappt (siehe renderTeilnehmende()).
      e.preventDefault();
      applySuggestionToRow(index, results[parseInt(el.dataset.index, 10)]);
    });
  });
}

function applySuggestionToRow(index, t) {
  editingProtokoll.teilnehmende[index] = { name: t.name, kuerzel: t.kuerzel || "", personKey: null };
  renderTeilnehmende();
  // Fokus aufs (neu gerenderte) Kürzel-Feld derselben Zeile -- direkt
  // nachkontrollierbar/anpassbar, ohne extra Klick.
  const kuerzelInput = document.querySelector(`[data-field="kuerzel"][data-index="${index}"]`);
  if (kuerzelInput) kuerzelInput.focus();
}

// ---------- Editor: Hauptteil (Zwischentitel + Bullet Points) ----------

const DRAG_HANDLE_SVG =
  '<svg viewBox="0 0 24 24" width="16" height="16"><rect x="6" y="6" width="12" height="2.4" rx="1.2" fill="currentColor"/><rect x="6" y="10.8" width="12" height="2.4" rx="1.2" fill="currentColor"/><rect x="6" y="15.6" width="12" height="2.4" rx="1.2" fill="currentColor"/></svg>';
const TRASH_SVG =
  '<svg viewBox="0 0 24 24" width="15" height="15"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" fill="currentColor"/></svg>';

// Ein Bullet Point kann MEHRERE Personen tragen: `kuerzel` ist ein Array
// `["JH", "MM"]`. Ältere Protokolle haben dort einen einzelnen String --
// gelesen wird über kuerzelListe(), das beides akzeptiert, geschrieben
// wird immer das Array (bestehende Dateien wandern beim nächsten Speichern
// von selbst mit, wie die Bemerkungen in der Adressliste).
function kuerzelListe(abschnitt) {
  const k = abschnitt ? abschnitt.kuerzel : null;
  if (Array.isArray(k)) return k.filter(Boolean);
  return k ? [k] : [];
}
function kuerzelText(abschnitt) {
  return kuerzelListe(abschnitt).join(", ");
}

// Kürzel-Auswahl in einem Bullet Point: nur Teilnehmende mit gesetztem
// Kürzel stehen zur Wahl -- die Auswahl selbst markiert den Punkt als
// Pendenz (kein separates Häkchen nötig, siehe blankProtokoll()-Kommentar
// im Todo). Als anklickbare Chips statt als Auswahlliste, damit mehrere
// Personen mit je einem Klick getaggt werden können.
function kuerzelChipsHtml(abschnitt) {
  const withKuerzel = editingProtokoll.teilnehmende.filter((t) => t.kuerzel);
  if (withKuerzel.length === 0) {
    return '<span class="kuerzel-leer">Kürzel bei Teilnehmenden setzen</span>';
  }
  const gewaehlt = kuerzelListe(abschnitt);
  return withKuerzel
    .map(
      (t) =>
        `<button type="button" class="kuerzel-chip${gewaehlt.includes(t.kuerzel) ? " an" : ""}" data-kuerzel="${escapeHtml(t.kuerzel)}" aria-pressed="${gewaehlt.includes(t.kuerzel)}" title="${escapeHtml(t.name)}">${escapeHtml(t.kuerzel)}</button>`
    )
    .join("");
}

function renderAbschnitte() {
  const list = document.getElementById("abschnitteList");
  const abschnitte = editingProtokoll.abschnitte;

  list.innerHTML = abschnitte
    .map((a, i) => {
      const handle = `<span class="drag-handle" draggable="true" title="Ziehen zum Verschieben">${DRAG_HANDLE_SVG}</span>`;
      if (a.typ === "titel") {
        return `<div class="phase-row" data-index="${i}">
          ${handle}
          <input type="text" class="phase-titel" data-field="text" placeholder="Zwischentitel, z.B. Entscheide" value="${escapeHtml(a.text || "")}">
          <button type="button" class="mod-delete" data-action="delete" aria-label="Zwischentitel löschen">${TRASH_SVG}</button>
        </div>`;
      }
      return `<div class="bullet-row" data-index="${i}">
        ${handle}
        <textarea class="bullet-text" data-field="text" rows="1" placeholder="Stichpunkt">${escapeHtml(a.text || "")}</textarea>
        <div class="bullet-kuerzel" title="Kürzel antippen, falls dieser Punkt eine Pendenz ist – mehrere möglich">${kuerzelChipsHtml(a)}</div>
        <button type="button" class="mod-delete" data-action="delete" aria-label="Punkt löschen">${TRASH_SVG}</button>
      </div>`;
    })
    .join("");

  list.querySelectorAll(".bullet-row, .phase-row").forEach((row) => {
    const index = parseInt(row.dataset.index, 10);
    row.__abschnittRef = abschnitte[index];

    row.querySelectorAll("[data-field]").forEach((el) => {
      const field = el.dataset.field;
      el.addEventListener("input", () => {
        row.__abschnittRef[field] = el.value;
      });
      if (el.tagName === "SELECT") {
        el.addEventListener("change", () => {
          row.__abschnittRef[field] = el.value;
        });
      }
    });

    row.querySelectorAll(".kuerzel-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const abschnitt = row.__abschnittRef;
        const kuerzel = chip.dataset.kuerzel;
        const gewaehlt = kuerzelListe(abschnitt);
        const idx = gewaehlt.indexOf(kuerzel);
        if (idx === -1) gewaehlt.push(kuerzel);
        else gewaehlt.splice(idx, 1);
        abschnitt.kuerzel = gewaehlt;
        const an = idx === -1;
        chip.classList.toggle("an", an);
        chip.setAttribute("aria-pressed", String(an));
      });
    });

    row.querySelector('[data-action="delete"]')?.addEventListener("click", () => removeAbschnitt(abschnitte.indexOf(row.__abschnittRef)));

    const handleEl = row.querySelector(".drag-handle");
    handleEl.addEventListener("dragstart", (e) => {
      draggedRow = row;
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", "");
      row.classList.add("dragging");
    });
    handleEl.addEventListener("dragend", () => {
      row.classList.remove("dragging");
      draggedRow = null;
      editingProtokoll.abschnitte = Array.from(list.children).map((el) => el.__abschnittRef);
      renderAbschnitte();
    });
    row.addEventListener("dragover", (e) => {
      if (!draggedRow || draggedRow === row) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      const rect = row.getBoundingClientRect();
      const before = e.clientY - rect.top < rect.height / 2;
      row.parentNode.insertBefore(draggedRow, before ? row : row.nextSibling);
    });
  });
}

function wireAbschnitteListEndDrop() {
  const list = document.getElementById("abschnitteList");
  list.addEventListener("dragover", (e) => {
    if (!draggedRow) return;
    e.preventDefault();
    const rows = Array.from(list.children).filter((el) => el !== draggedRow);
    const last = rows[rows.length - 1];
    if (last && e.clientY > last.getBoundingClientRect().bottom) {
      list.appendChild(draggedRow);
    }
  });
}

function removeAbschnitt(index) {
  const abschnitte = editingProtokoll.abschnitte;
  abschnitte.splice(index, 1);
  if (abschnitte.length === 0) abschnitte.push({ typ: "bullet", id: uid(), text: "", kuerzel: [] });
  renderAbschnitte();
}

// ---------- Interne Pendenzen (aus Bullet Points mit Büro-Kürzel) ----------

function pendenzenSegments() {
  return ncSegments(PENDENZEN_TARGET_FOLDER_PATH);
}
function ensurePendenzenFolder() {
  return ensureFolderPath(pendenzenSegments());
}
async function fetchPendenzenFile() {
  const relPath = davPath([...pendenzenSegments(), PENDENZEN_FILENAME].join("/"));
  const res = await proxyFetch(relPath, { method: "GET", headers: authHeader() });
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`Status ${res.status}`);
  const text = await res.text();
  if (!text.trim()) return [];
  const data = JSON.parse(text);
  return Array.isArray(data) ? data : [];
}
async function putPendenzenFile(list) {
  const relPath = davPath([...pendenzenSegments(), PENDENZEN_FILENAME].join("/"));
  const res = await proxyFetch(relPath, {
    method: "PUT",
    headers: { ...authHeader(), "Content-Type": "application/json" },
    body: JSON.stringify(list, null, 2)
  });
  if (!res.ok) throw new Error(`Speichern fehlgeschlagen (${res.status})`);
}

// Sind ALLE aktuellen Mitarbeitenden zuständig, trägt die Pendenz keinen
// persönlichen Tag mehr (null) -- identisch zu normalisierePersonen() in
// pendenzen/app.js, bewusst kopiert wie der ganze Pendenzen-Zugriff hier.
function normalisierePersonen(keys) {
  const liste = [...new Set((keys || []).filter(Boolean))];
  if (!liste.length) return null;
  if (personen.length && personen.every((m) => liste.includes(m.key))) return null;
  return liste;
}

// Ein Bullet Point mit Kürzeln von BÜRO-Personen (personKey gesetzt --
// externe Teilnehmende lösen keine Pendenz aus) wird zu GENAU EINER
// Pendenz. Sind mehrere zuständig, trägt diese eine Pendenz sie alle; sie
// wird nie je Person dupliziert. Die ID ist über Protokoll- und Bullet-ID
// stabil, ein erneutes Speichern aktualisiert also denselben Eintrag.
// `altIds` sind die kurzlebigen IDs je Person aus der Fassung davor, siehe
// syncInternePendenzen().
function internePendenzKandidaten(protokoll, filename) {
  const byKuerzel = new Map(protokoll.teilnehmende.filter((t) => t.kuerzel).map((t) => [t.kuerzel, t]));
  return protokoll.abschnitte
    .filter((a) => a.typ === "bullet" && a.text && a.text.trim())
    .map((a) => ({
      abschnitt: a,
      keys: [
        ...new Set(
          kuerzelListe(a)
            .map((kuerzel) => byKuerzel.get(kuerzel))
            .filter((t) => t && t.personKey)
            .map((t) => t.personKey)
        )
      ]
    }))
    .filter((x) => x.keys.length)
    .map(({ abschnitt, keys }) => ({
      id: `protokoll:${filename}:${abschnitt.id}`,
      altIds: keys.map((key) => `protokoll:${filename}:${abschnitt.id}:${key}`),
      text: abschnitt.text.trim(),
      person: normalisierePersonen(keys)
    }));
}

// Best-effort-Sync (kein Merge mit gleichzeitigen Änderungen aus der
// Pendenzen-App selbst wie bei syncPendenzen() dort -- Protokolle werden
// deutlich seltener gespeichert als einzelne Pendenzen bearbeitet). Bereits
// erledigte/verschobene Pendenzen bleiben beim Aktualisieren unangetastet
// (nur text/projekt/person werden nachgeführt), nur wirklich neue Punkte
// bekommen einen frischen Eintrag. Nicht mehr gewünschte, vom selben
// Protokoll früher angelegte Pendenzen werden entfernt.
async function syncInternePendenzen(protokoll, filename) {
  const kandidaten = internePendenzKandidaten(protokoll, filename);
  const desiredIds = kandidaten.map((k) => k.id);
  const previouslyOwned = new Set(protokoll.syncedPendenzIds || []);

  try {
    await ensurePendenzenFolder();
    const serverList = await fetchPendenzenFile();
    const byId = new Map(serverList.map((p) => [p.id, p]));
    const now = new Date().toISOString();

    // Kurzzeitig entstand je zuständiger Person eine eigene Pendenz
    // (`...:<personKey>`). Die werden hier wieder zu der einen Pendenz des
    // Stichpunkts zusammengeführt statt gelöscht und neu angelegt -- sonst
    // stünde derselbe Punkt mehrfach in der Liste und ein bereits
    // gesetztes Häkchen ginge verloren. Erledigt ist der Punkt nur, wenn
    // er es in ALLEN Einzeleinträgen war.
    kandidaten.forEach((k) => {
      const einzeln = k.altIds.map((id) => byId.get(id)).filter(Boolean);
      if (!einzeln.length) return;
      const bestehend = byId.get(k.id);
      const alle = bestehend ? [bestehend, ...einzeln] : einzeln;
      const erledigt = alle.every((p) => p.erledigt);
      byId.set(k.id, {
        ...(bestehend || einzeln[0]),
        id: k.id,
        erledigt,
        erledigtAt: erledigt ? alle.map((p) => p.erledigtAt).filter(Boolean).sort().pop() || null : null,
        order: Math.min(...alle.map((p) => p.order ?? 0)),
        createdAt: alle.map((p) => p.createdAt).filter(Boolean).sort()[0] || null
      });
      k.altIds.forEach((id) => byId.delete(id));
    });

    kandidaten.forEach((k) => {
      const existing = byId.get(k.id);
      if (existing) {
        byId.set(k.id, { ...existing, text: k.text, projekt: protokoll.projektName || null, person: k.person, updatedAt: now, updatedBy: personName() });
      } else {
        const minOrder = serverList.filter((p) => !p.erledigt).reduce((min, p) => Math.min(min, p.order ?? 0), 0);
        byId.set(k.id, {
          id: k.id,
          text: k.text,
          projekt: protokoll.projektName || null,
          person: k.person,
          erledigt: false,
          erledigtAt: null,
          order: minOrder - 1,
          createdAt: now,
          updatedAt: now,
          updatedBy: personName()
        });
      }
    });

    previouslyOwned.forEach((id) => {
      if (!desiredIds.includes(id)) byId.delete(id);
    });

    await putPendenzenFile(Array.from(byId.values()));
  } catch (err) {
    console.warn("Interne Pendenzen konnten nicht synchronisiert werden:", err);
  }
  protokoll.syncedPendenzIds = desiredIds;
}

// ---------- Speichern/Löschen ----------

async function saveCurrentProtokoll() {
  const resultEl = document.getElementById("editorResult");
  readHeaderFieldsIntoProtokoll();

  if (!editingProtokoll.titel) {
    resultEl.textContent = "Bitte einen Sitzungstitel angeben.";
    resultEl.className = "test-result err";
    return;
  }
  if (!isConfigured()) {
    resultEl.textContent = "Bitte zuerst Nextcloud in den Einstellungen einrichten.";
    resultEl.className = "test-result err";
    return;
  }

  resultEl.textContent = "Speichert…";
  resultEl.className = "test-result";

  try {
    await ensureProtokollFolder();
    let filename = editingFilename;

    if (filename) {
      const serverData = await fetchProtokollFile(filename).catch(() => null);
      if (serverData && serverData.updatedAt && serverData.updatedAt !== editingBaselineUpdatedAt) {
        const proceed = confirm(
          `Dieses Protokoll wurde von ${serverData.updatedBy || "jemandem"} am ${chDateTime(serverData.updatedAt)} geändert, ` +
            `nachdem du es geöffnet hast.\n\nOK = trotzdem mit deiner Version überschreiben\nAbbrechen = neuere Version laden (deine Änderungen gehen dabei verloren)`
        );
        if (!proceed) {
          openEditor(serverData, filename);
          resultEl.textContent = "Neuere Version geladen. Bitte Änderungen erneut vornehmen.";
          resultEl.className = "test-result err";
          return;
        }
      }
    } else {
      filename = uniqueFilename(sanitizeJsonFilename(`${editingProtokoll.datum} ${editingProtokoll.titel}`));
    }

    await syncInternePendenzen(editingProtokoll, filename);

    editingProtokoll.updatedAt = new Date().toISOString();
    editingProtokoll.updatedBy = personName();

    await putProtokollFile(filename, editingProtokoll);
    editingFilename = filename;
    resultEl.textContent = "Gespeichert.";
    resultEl.className = "test-result ok";
    await refreshProtokolle();
    closeEditor();
  } catch (err) {
    resultEl.textContent = "Fehler: " + err.message;
    resultEl.className = "test-result err";
  }
}

async function deleteCurrentProtokoll() {
  if (!editingFilename) return;
  if (!confirm(`Protokoll "${editingProtokoll.titel || editingFilename}" wirklich löschen?`)) return;

  const deleteBtn = document.getElementById("deleteProtokollBtn");
  deleteBtn.disabled = true;
  try {
    // Vom Protokoll selbst angelegte interne Pendenzen ebenfalls entfernen
    // (leere Kandidatenliste = alles bisher Eigene wird gelöscht).
    await syncInternePendenzen({ ...editingProtokoll, abschnitte: [], teilnehmende: [] }, editingFilename);
    await deleteProtokollFile(editingFilename);
    protokolle = protokolle.filter((p) => p.filename !== editingFilename);
    saveJSON(LS_KEYS.cache, protokolle);
    closeEditor();
    renderList();
  } catch (err) {
    alert("Fehler beim Löschen: " + err.message);
  } finally {
    deleteBtn.disabled = false;
  }
}

// ---------- Init ----------

// Von der Startseite ("Zuletzt bearbeitet") kommt man mit ?datei=<name> her:
// die Datei geht direkt auf. Der Parameter wird danach aus der Adresse
// genommen, sonst ginge sie bei jedem Neuladen wieder auf.
function oeffneAusAdresse() {
  const name = new URLSearchParams(location.search).get("datei");
  if (!name) return;
  history.replaceState(null, "", location.pathname);
  const eintrag = protokolle.find((p) => p.filename === name);
  if (eintrag) openEditor(eintrag.data, eintrag.filename);
}

function init() {
  initSettingsUI({
    checkRelPath: pingRelPath,
    ensureFolderFn: ensureProtokollFolder,
    onSaved: () => { refreshProtokolle(); refreshAppData(); }
  });

  wireAbschnitteListEndDrop();

  document.getElementById("newProtokollBtn").addEventListener("click", () => openEditor(null, null));
  document.getElementById("refreshBtn").addEventListener("click", refreshProtokolle);
  document.getElementById("closeEditor").addEventListener("click", closeEditor);
  document.getElementById("saveProtokollBtn").addEventListener("click", saveCurrentProtokoll);
  document.getElementById("deleteProtokollBtn").addEventListener("click", deleteCurrentProtokoll);
  document.getElementById("addTeilnehmerBtn").addEventListener("click", addFreierTeilnehmer);
  document.getElementById("addBulletBtn").addEventListener("click", () => {
    editingProtokoll.abschnitte.push({ typ: "bullet", id: uid(), text: "", kuerzel: [] });
    renderAbschnitte();
  });
  document.getElementById("addTitelBtn").addEventListener("click", () => {
    editingProtokoll.abschnitte.push({ typ: "titel", id: uid(), text: "" });
    renderAbschnitte();
  });
  document.getElementById("pdfProtokollBtn").addEventListener("click", async () => {
    readHeaderFieldsIntoProtokoll();
    const resultEl = document.getElementById("editorResult");
    const btn = document.getElementById("pdfProtokollBtn");
    btn.disabled = true;
    resultEl.textContent = "Erstellt PDF…";
    resultEl.className = "test-result";
    try {
      await exportProtokollPdf(editingProtokoll);
      resultEl.textContent = "PDF erstellt.";
      resultEl.className = "test-result ok";
    } catch (err) {
      resultEl.textContent = "Fehler: " + err.message;
      resultEl.className = "test-result err";
    } finally {
      btn.disabled = false;
    }
  });

  window.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") refreshAppData();
  });
  setInterval(refreshAppData, 60000);

  refreshAppData().then(() => {
    if (editingProtokoll) renderTeilnehmende();
  });

  if (isConfigured()) refreshProtokolle().then(oeffneAusAdresse);
  else renderList();

  registerServiceWorkerWithAutoUpdate();
}

document.addEventListener("DOMContentLoaded", init);
