/* ============================================================
   Zeiterfassung — Auswertungs-Dashboard
   Liest die Zeiterfassungs-CSVs aus dem Nextcloud-Ordner der
   angemeldeten Person und stellt sie filterbar dar.

   WICHTIG, frühere Fassung: dieses Dashboard las die CSVs über einen
   ÖFFENTLICHEN Nextcloud-Freigabelink, dessen Token hier im (öffentlichen)
   Repo stand -- damit konnte jeder, der das Repo fand, die Zeitdaten des
   Büros lesen. Seit die übrigen Module auf Login umgestellt wurden (siehe
   README, "Zentrale Konfiguration"), war das Dashboard die letzte Ausnahme.
   Jetzt läuft es wie alle anderen über ../../shared/common.js:
   angemeldet -> echte Daten, nicht angemeldet -> Demo-Beispieldaten.

   ============================================================ */

// Gleiche Palette wie die Haupt-App, für konsistente Farben pro Projekt.
const PROJECT_COLOR_PALETTE = ["#4F7089", "#8F9A85", "#C97960", "#626F68", "#8C8171", "#7A95A6"];

let allRows = []; // alle geladenen Zeilen (über alle Personen), ungefiltert

// ---------- CSV-Parsing (gleiche Logik wie Haupt-App) ----------

function parseCsvLine(line) {
  const result = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inQuotes) {
      if (c === '"') {
        if (line[i + 1] === '"') { cur += '"'; i++; } else { inQuotes = false; }
      } else {
        cur += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      result.push(cur);
      cur = "";
    } else {
      cur += c;
    }
  }
  result.push(cur);
  return result;
}

function parseCsvRows(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.length > 0);
  return lines.slice(1).map((line) => {
    const [date, project, durationMin, comment, person, projectId] = parseCsvLine(line);
    return {
      date,
      project,
      durationMin: parseFloat(durationMin) || 0,
      comment: comment || "",
      person: person || "",
      projectId: projectId || ""
    };
  });
}

// ---------- Datenladen ----------
//
// proxyFetch/authHeader/davPath/ncSegments/appModuleFolderPath kommen aus
// ../../shared/common.js -- dieselbe Schicht wie in der Haupt-App. Ohne
// gespeicherte Zugangsdaten antwortet dort die Demo-Attrappe mit
// Beispieldaten, das Dashboard braucht dafür keinen eigenen Sonderfall.

const ZEITERFASSUNG_FOLDER_PATH = appModuleFolderPath("Zeiterfassung");

function zeitSegments() {
  return ncSegments(ZEITERFASSUNG_FOLDER_PATH);
}

const PROPFIND_LIST_BODY =
  '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:displayname/></d:prop></d:propfind>';

// Alle CSV-Dateien im Zeiterfassungs-Ordner. Die Haupt-App legt pro Jahr
// eine Datei an (zeiterfassung_2026.csv); gelesen wird der ganze Ordner,
// damit auch von Hand abgelegte oder anders benannte CSVs mitkommen.
async function listCsvFilenames() {
  const relPath = davPath(zeitSegments().join("/") + "/");
  const res = await proxyFetch(relPath, {
    method: "PROPFIND",
    headers: { ...authHeader(), Depth: "1", "Content-Type": "application/xml" },
    body: PROPFIND_LIST_BODY
  });
  if (!res.ok) throw new Error(`Ordnerinhalt lesen fehlgeschlagen (${res.status})`);
  const doc = new DOMParser().parseFromString(await res.text(), "application/xml");
  return Array.from(doc.getElementsByTagNameNS("DAV:", "href"))
    .map((el) => decodeURIComponent(el.textContent.replace(/\/$/, "").split("/").pop() || ""))
    .filter((name) => name.toLowerCase().endsWith(".csv"));
}

async function fetchCsv(filename) {
  const relPath = davPath([...zeitSegments(), filename].join("/"));
  const res = await proxyFetch(relPath, { method: "GET", headers: authHeader() });
  if (res.status === 404) return "";
  if (!res.ok) throw new Error(`${filename}: Status ${res.status}`);
  return await res.text();
}

async function loadAllData(year) {
  const statusLine = document.getElementById("statusLine");
  statusLine.textContent = "Lädt…";
  allRows = [];

  try {
    const alle = await listCsvFilenames();
    // Zu einem Jahr gehören alle Dateien, deren Name die Jahreszahl trägt;
    // Dateien ohne Jahreszahl werden immer mitgelesen und danach über die
    // Datumsspalte gefiltert.
    const passend = alle.filter((n) => n.includes(String(year)) || !/\d{4}/.test(n));
    const texte = await Promise.all(passend.map(fetchCsv));
    const rows = [];
    texte.forEach((t) => {
      if (t) rows.push(...parseCsvRows(t));
    });
    allRows = rows.filter((r) => (r.date || "").startsWith(String(year)));

    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const quelle = istDemo() ? "Beispieldaten" : "Stand";
    statusLine.textContent = `${quelle}: ${hh}:${mm} · ${allRows.length} Einträge geladen`;
  } catch (err) {
    console.warn("Auswertung konnte nicht geladen werden:", err);
    statusLine.textContent = navigator.onLine
      ? "Daten konnten nicht geladen werden."
      : "Offline – keine Daten geladen.";
  }
}

// ---------- Filter-UI ----------

function populateFilters() {
  const projectSelect = document.getElementById("filterProject");
  const personSelect = document.getElementById("filterPerson");

  const projects = [...new Set(allRows.map((r) => r.project))].sort();
  const persons = [...new Set(allRows.map((r) => r.person))].sort();

  projectSelect.innerHTML =
    '<option value="">Alle Projekte</option>' +
    projects.map((p) => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join("");
  personSelect.innerHTML =
    '<option value="">Alle Personen</option>' +
    persons.map((p) => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join("");
}

// Erstes Jahr, für das überhaupt Zeiterfassungs-CSVs existieren -- ein
// fester Wert statt z.B. "letzte 3 Jahre", damit ältere Jahre nicht jedes
// Jahr aufs Neue aus der Auswahl rutschen (siehe Rückmeldung: 2023 war mit
// einem rollenden 3-Jahres-Fenster nicht mehr wählbar).
const EARLIEST_YEAR = 2023;

function populateYearFilter() {
  const yearSelect = document.getElementById("filterYear");
  const currentYear = new Date().getFullYear();
  const years = [];
  for (let y = currentYear; y >= EARLIEST_YEAR; y--) years.push(y);
  yearSelect.innerHTML = years.map((y) => `<option value="${y}">${y}</option>`).join("");
  yearSelect.value = String(currentYear);
}

// ---------- Zeitraum-Filter (Tag/Woche/Monat/frei, zusätzlich zum Jahr) ----------
//
// Die Jahres-CSV wird weiterhin komplett geladen (siehe loadAllData()); der
// Zeitraum-Filter schränkt die schon geladenen Zeilen zusätzlich per
// Datumsvergleich ein (r.date ist "YYYY-MM-DD", funktioniert darum auch als
// simpler String-Vergleich). "Heute"/"Diese Woche"/"Dieser Monat" beziehen
// sich immer auf das echte heutige Datum -- weicht das vom gerade gewählten
// Jahr ab, wird das Jahr automatisch mitgewechselt (siehe onZeitraumChange()/
// onFreiRangeChange()), sonst gäbe es scheinbar keine Treffer. Ein
// "frei wählbar"-Zeitraum, der über einen Jahreswechsel hinausgeht, ist NICHT
// unterstützt -- gezeigt wird dann nur der Teil im gerade geladenen Jahr.
function toISODate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
// new Date("YYYY-MM-DD") parst als UTC-Mitternacht -- in Zeitzonen westlich
// von UTC würde das lokal auf den Vortag zurückfallen. Hier bewusst mit den
// einzelnen Zahlen konstruiert, damit es immer der lokale Tag bleibt.
function parseISODate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function startOfWeek(d) {
  // Montag als Wochenbeginn.
  const diff = (d.getDay() + 6) % 7;
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - diff);
  return monday;
}
function computeZeitraumRange(zeitraum) {
  const now = new Date();
  if (zeitraum === "heute") {
    const iso = toISODate(now);
    return { von: iso, bis: iso };
  }
  if (zeitraum === "woche") {
    const monday = startOfWeek(now);
    const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
    return { von: toISODate(monday), bis: toISODate(sunday) };
  }
  if (zeitraum === "monat") {
    const first = new Date(now.getFullYear(), now.getMonth(), 1);
    const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return { von: toISODate(first), bis: toISODate(last) };
  }
  return null;
}

// Fehlt eine explizite Zeitraum-Eingabe (Filter "ganzes Jahr", oder "frei"
// mit nur einer gesetzten Seite), wird der Bereich auf das ganze geladene
// Jahr ergänzt -- beim gerade laufenden Jahr nur bis heute, damit der
// Tages-Balken (siehe groupByDay()) nicht mit leeren Balken für die Zukunft
// endet.
function effectiveRangeEnd(year) {
  const currentYear = new Date().getFullYear();
  if (Number(year) === currentYear) return toISODate(new Date());
  return `${year}-12-31`;
}
function getActiveRange() {
  const year = document.getElementById("filterYear").value;
  const zeitraum = document.getElementById("filterZeitraum").value;

  let von = null;
  let bis = null;
  if (zeitraum === "frei") {
    von = document.getElementById("filterVon").value || null;
    bis = document.getElementById("filterBis").value || null;
  } else if (zeitraum) {
    const range = computeZeitraumRange(zeitraum);
    von = range.von;
    bis = range.bis;
  }
  return { von: von || `${year}-01-01`, bis: bis || effectiveRangeEnd(year) };
}

function getFilteredRows() {
  const project = document.getElementById("filterProject").value;
  const person = document.getElementById("filterPerson").value;
  const { von, bis } = getActiveRange();

  return allRows.filter((r) => {
    if (project && r.project !== project) return false;
    if (person && r.person !== person) return false;
    if (r.date < von || r.date > bis) return false;
    return true;
  });
}

// Bei "Heute"/"Diese Woche"/"Dieser Monat" (immer bezogen aufs echte
// heutige Datum) bzw. beim "von"-Datum des freien Zeitraums: falls das
// implizierte Jahr nicht dem gerade geladenen entspricht, das Jahr
// mitwechseln und neu laden -- sonst zeigt der Filter scheinbar nichts an.
function syncYearToImpliedDate(isoDate) {
  if (!isoDate) return false;
  const impliedYear = isoDate.slice(0, 4);
  const yearSelect = document.getElementById("filterYear");
  const hasOption = Array.from(yearSelect.options).some((o) => o.value === impliedYear);
  if (hasOption && yearSelect.value !== impliedYear) {
    yearSelect.value = impliedYear;
    return true;
  }
  return false;
}

function onZeitraumChange() {
  const zeitraum = document.getElementById("filterZeitraum").value;
  document.getElementById("freiRangeRow").style.display = zeitraum === "frei" ? "" : "none";

  const range = zeitraum && zeitraum !== "frei" ? computeZeitraumRange(zeitraum) : null;
  if (range && syncYearToImpliedDate(range.von)) {
    refresh();
    return;
  }
  renderAll();
}

function onFreiRangeChange() {
  const von = document.getElementById("filterVon").value;
  if (syncYearToImpliedDate(von)) {
    refresh();
    return;
  }
  renderAll();
}

// ---------- Rendering ----------

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function formatHM(totalMin) {
  const h = Math.floor(totalMin / 60);
  const m = Math.round(totalMin % 60);
  return h > 0 ? `${h} h ${String(m).padStart(2, "0")} min` : `${m} min`;
}

// Wie in zeiterfassung/app.js: Farbe wird über einen String-Hash des
// Projektnamens bestimmt, nicht über die (in der zentralen Liste ggf.
// mehrfach vergebene, z.B. "000" für mehrere interne Kategorien) Nummer.
function stringHash(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}
function projectColorFor(projectName) {
  if (!projectName) return "#8C8171";
  return PROJECT_COLOR_PALETTE[stringHash(projectName) % PROJECT_COLOR_PALETTE.length];
}

function renderAll() {
  const rows = getFilteredRows();
  renderSummary(rows);
  renderBarChart("chartByProject", groupSum(rows, "project"), true);
  renderDayBarChart("chartByDay", groupByDay(rows, getActiveRange()));
  renderTable(rows);
}

function groupSum(rows, field) {
  const map = {};
  rows.forEach((r) => {
    const key = r[field] || "–";
    if (!map[key]) map[key] = { minutes: 0, projectId: r.projectId };
    map[key].minutes += r.durationMin;
  });
  return Object.entries(map)
    .map(([name, v]) => ({ name, minutes: v.minutes, projectId: v.projectId }))
    .sort((a, b) => b.minutes - a.minutes);
}

// Für "Nach Tag": Summe pro Kalendertag -- über den GANZEN sichtbaren
// Zeitraum (range), nicht nur über Tage mit tatsächlichen Einträgen. Tage
// ohne Eintrag landen mit minutes=0 trotzdem in der Liste, damit sie im
// Diagramm als eigene (sehr kleine) Lücke sichtbar bleiben, statt beim
// Rendern stillschweigend übersprungen zu werden -- sonst würden z.B. Montag
// und Mittwoch direkt nebeneinander erscheinen, wenn am Dienstag nichts
// erfasst wurde.
function groupByDay(rows, range) {
  const map = {};
  rows.forEach((r) => {
    map[r.date] = (map[r.date] || 0) + r.durationMin;
  });
  const result = [];
  const end = parseISODate(range.bis);
  for (let d = parseISODate(range.von); d <= end; d.setDate(d.getDate() + 1)) {
    const iso = toISODate(d);
    result.push({ date: iso, minutes: map[iso] || 0 });
  }
  return result;
}

function renderSummary(rows) {
  const totalMin = rows.reduce((sum, r) => sum + r.durationMin, 0);
  document.getElementById("summaryTotal").textContent = formatHM(totalMin);
  document.getElementById("summarySub").textContent = `${rows.length} Eintrag/Einträge im aktuellen Filter`;
}

function renderBarChart(containerId, grouped, colorByProject) {
  const container = document.getElementById(containerId);
  if (grouped.length === 0) {
    container.innerHTML = '<div class="bar-empty">Keine Daten für diesen Filter</div>';
    return;
  }
  const max = Math.max(...grouped.map((g) => g.minutes), 1);
  container.innerHTML = grouped
    .map((g) => {
      const pct = Math.max(4, Math.round((g.minutes / max) * 100));
      const color = colorByProject ? projectColorFor(g.name) : "#4F7089";
      return `<div class="bar-row">
        <div class="bar-row-label">
          <span class="bar-row-name">${escapeHtml(g.name)}</span>
          <span class="bar-row-value">${formatHM(g.minutes)}</span>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${color}"></div></div>
      </div>`;
    })
    .join("");
}

// Vertikale Balken nebeneinander, ein Balken pro Tag -- bewusst ohne
// Einzelbeschriftung (bei langen Zeiträumen wären das zu viele Labels);
// stattdessen Datum+Dauer als title-Tooltip beim Hovern/Antippen.
// Jeder Balken ist ein Flex-Item mit flex:1 1 0 (siehe CSS) -- dadurch
// teilen sich alle Balken IMMER die volle Breite des Containers, egal wie
// viele es sind (ganzes Jahr = bis zu 366). Kein horizontales Scrollen
// nötig, und bei einer Fenstergrösse-Änderung passt sich das von allein neu
// an (reines CSS, kein Resize-Listener nötig). Der Zwischenraum wird mit der
// Tagesanzahl kleiner, damit er bei vielen Tagen nicht unverhältnismässig
// viel von der verfügbaren Breite auffrisst.
function renderDayBarChart(containerId, grouped) {
  const container = document.getElementById(containerId);
  if (grouped.length === 0) {
    container.innerHTML = '<div class="bar-empty">Keine Daten für diesen Filter</div>';
    return;
  }
  const max = Math.max(...grouped.map((g) => g.minutes), 1);
  container.style.gap = grouped.length > 120 ? "1px" : grouped.length > 40 ? "2px" : "3px";
  container.innerHTML = grouped
    .map((g) => {
      const hasEntry = g.minutes > 0;
      const pct = hasEntry ? Math.max(4, Math.round((g.minutes / max) * 100)) : 0;
      const title = `${g.date}: ${hasEntry ? formatHM(g.minutes) : "keine Einträge"}`;
      const cls = hasEntry ? "vbar" : "vbar vbar-empty";
      return `<div class="${cls}" style="height:${pct}%" title="${escapeHtml(title)}"></div>`;
    })
    .join("");
}

function renderTable(rows) {
  const body = document.getElementById("entriesBody");
  if (rows.length === 0) {
    body.innerHTML = '<tr class="empty-row"><td colspan="5">Keine Einträge für diesen Filter</td></tr>';
    return;
  }
  const sorted = [...rows].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  body.innerHTML = sorted
    .map(
      (r) => `<tr>
        <td>${escapeHtml(r.date)}</td>
        <td>${escapeHtml(r.project)}</td>
        <td>${escapeHtml(r.person)}</td>
        <td>${formatHM(r.durationMin)}</td>
        <td class="comment-cell">${escapeHtml(r.comment)}</td>
      </tr>`
    )
    .join("");
}

// ---------- Export (Bild / CSV) ----------
//
// Beides nimmt GENAU die Zeilen, die gerade zu sehen sind (getFilteredRows()),
// in derselben Reihenfolge wie die Tabelle (neueste zuerst). Das Bild ist
// kein Screenshot des DOM -- dafür bräuchte es eine Fremdbibliothek, und die
// Tabelle wäre auf die Fensterbreite beschnitten --, sondern wird auf einer
// eigenen Leinwand nachgezeichnet: Summe, beide Diagramme und die GANZE
// Liste untereinander, so lang wie nötig. Farben kommen aus den CSS-Tokens,
// die Schriften sind dieselben Webfonts wie auf der Seite.

function sortedForExport(rows) {
  return [...rows].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

// "2026 · Dieser Monat (2026-12-01 – 2026-12-18) · Projekt X · Person Y" --
// steht im Sheet, im Kopf des Bilds und (verkürzt) im Dateinamen.
function filterBeschreibung() {
  const year = document.getElementById("filterYear").value;
  const zeitraumFeld = document.getElementById("filterZeitraum");
  const zeitraumText = zeitraumFeld.options[zeitraumFeld.selectedIndex]?.textContent || "Ganzes Jahr";
  const { von, bis } = getActiveRange();
  const project = document.getElementById("filterProject").value;
  const person = document.getElementById("filterPerson").value;
  const teile = [];
  if (!zeitraumFeld.value) teile.push(bis === `${year}-12-31` ? String(year) : `${year} (bis ${bis})`);
  else teile.push(`${zeitraumText.replace("…", "")} (${von === bis ? von : `${von} – ${bis}`})`);
  teile.push(project || "Alle Projekte");
  teile.push(person || "Alle Personen");
  return { teile, von, bis, project, person, year };
}

function slug(s) {
  return String(s)
    .replace(/[äÄ]/g, "ae").replace(/[öÖ]/g, "oe").replace(/[üÜ]/g, "ue").replace(/ß/g, "ss")
    .replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

function exportDateiname(endung) {
  const f = filterBeschreibung();
  const teile = ["auswertung", f.von === f.bis ? f.von : `${f.von}_bis_${f.bis}`];
  if (f.project) teile.push(slug(f.project));
  if (f.person) teile.push(slug(f.person));
  return teile.filter(Boolean).join("_") + "." + endung;
}

function ladeDatei(blob, dateiname) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = dateiname;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function zeigeExportErgebnis(text, klasse) {
  const el = document.getElementById("exportResult");
  el.textContent = text;
  el.className = "test-result" + (klasse ? " " + klasse : "");
}

function csvField(value) {
  const s = String(value ?? "");
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

// Komma als Trennzeichen und UTF-8 mit BOM, wie der Adresslisten-Export
// und die Zeiterfassungs-CSV selbst. Dauer_Min ist die Zahl zum
// Weiterrechnen, "Dauer" dieselbe Angabe lesbar wie in der Tabelle.
function exportCsv() {
  const rows = sortedForExport(getFilteredRows());
  const lines = ["Datum,Projekt,Person,Dauer_Min,Dauer,Kommentar"];
  rows.forEach((r) => {
    lines.push(
      [r.date, r.project, r.person, Math.round(r.durationMin * 100) / 100, formatHM(r.durationMin), r.comment]
        .map(csvField)
        .join(",")
    );
  });
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const name = exportDateiname("csv");
  ladeDatei(blob, name);
  zeigeExportErgebnis(`${name} gespeichert (${rows.length} Zeilen).`, "ok");
}

// --- Bild ---

function cssToken(name, fallback) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

function bildFarben() {
  return {
    bg: cssToken("--bg", "#F2EFEA"),
    surface: cssToken("--surface", "#FAF8F4"),
    surface2: cssToken("--surface-2", "#EAE6DC"),
    text: cssToken("--text", "#46433C"),
    muted: cssToken("--text-muted", "#A79C8C"),
    border: cssToken("--border", "#E3DED2"),
    accent: cssToken("--accent-primary", "#4F7089")
  };
}

const BILD_FONT_LIGHT = '"Nudica-Light", -apple-system, "Segoe UI", Roboto, sans-serif';
const BILD_FONT_MEDIUM = '"Nudica-Medium", -apple-system, "Segoe UI", Roboto, sans-serif';

function kuerzeText(ctx, text, maxBreite) {
  if (ctx.measureText(text).width <= maxBreite) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + "…").width > maxBreite) t = t.slice(0, -1);
  return t + "…";
}

function umbrecheText(ctx, text, maxBreite) {
  const zeilen = [];
  String(text || "")
    .split(/\r?\n/)
    .forEach((absatz) => {
      const woerter = absatz.split(/\s+/).filter(Boolean);
      if (!woerter.length) return;
      let zeile = "";
      woerter.forEach((w) => {
        const probe = zeile ? zeile + " " + w : w;
        if (ctx.measureText(probe).width <= maxBreite) {
          zeile = probe;
        } else {
          if (zeile) zeilen.push(zeile);
          // Ein einzelnes Wort, das breiter als die Spalte ist, wird hart
          // gekürzt statt über die Spalte hinauszulaufen.
          zeile = ctx.measureText(w).width <= maxBreite ? w : kuerzeText(ctx, w, maxBreite);
        }
      });
      if (zeile) zeilen.push(zeile);
    });
  return zeilen;
}

function rundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

// Zeichnet die ganze Auswertung. Läuft ZWEIMAL: erst mit messen=true auf
// einer Mini-Leinwand, um die nötige Höhe zu erfahren (die Kommentare
// umbrechen, die Tabelle wächst), dann richtig. Beide Läufe gehen durch
// denselben Code, damit Mass und Zeichnung nicht auseinanderlaufen.
function zeichneAuswertung(ctx, rows, breite, messen) {
  const F = bildFarben();
  const pad = 24;
  const innen = breite - 2 * pad;
  let y = pad;

  const text = (t, x, yy, font, farbe, align = "left") => {
    if (messen) return;
    ctx.font = font;
    ctx.fillStyle = farbe;
    ctx.textAlign = align;
    ctx.textBaseline = "alphabetic";
    ctx.fillText(t, x, yy);
  };
  const karte = (yy, h, radius = 14) => {
    if (messen) return;
    ctx.fillStyle = F.surface;
    rundRect(ctx, pad, yy, innen, h, radius);
    ctx.fill();
  };
  const abschnittTitel = (t) => {
    text(t.toUpperCase(), pad + 4, y + 12, `11px ${BILD_FONT_MEDIUM}`, F.muted);
    y += 20;
  };

  // Kopf: Titel links, Filter und Stand rechts.
  const f = filterBeschreibung();
  const now = new Date();
  const stand = `${istDemo() ? "Beispieldaten" : "Stand"} ${toISODate(now)} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  text("Auswertung", pad, y + 20, `20px ${BILD_FONT_MEDIUM}`, F.text);
  ctx.font = `12px ${BILD_FONT_LIGHT}`;
  text(kuerzeText(ctx, f.teile.join(" · "), innen - 130), pad + innen, y + 12, `12px ${BILD_FONT_LIGHT}`, F.muted, "right");
  text(stand, pad + innen, y + 28, `12px ${BILD_FONT_LIGHT}`, F.muted, "right");
  y += 46;

  // Summe
  const totalMin = rows.reduce((sum, r) => sum + r.durationMin, 0);
  karte(y, 92, 18);
  text(formatHM(totalMin), pad + innen / 2, y + 48, `32px ${BILD_FONT_MEDIUM}`, F.text, "center");
  text(`${rows.length} Eintrag/Einträge im aktuellen Filter`, pad + innen / 2, y + 74, `13px ${BILD_FONT_LIGHT}`, F.muted, "center");
  y += 92 + 18;

  // Nach Projekt
  abschnittTitel("Nach Projekt");
  const projekte = groupSum(rows, "project");
  const kPad = 16;
  if (!projekte.length) {
    karte(y, 44);
    text("Keine Daten für diesen Filter", pad + innen / 2, y + 27, `13px ${BILD_FONT_LIGHT}`, F.muted, "center");
    y += 44 + 18;
  } else {
    const zeileH = 34;
    const h = kPad * 2 + projekte.length * zeileH - 10;
    karte(y, h);
    const max = Math.max(...projekte.map((g) => g.minutes), 1);
    let yy = y + kPad;
    projekte.forEach((g) => {
      ctx.font = `13px ${BILD_FONT_LIGHT}`;
      const wert = formatHM(g.minutes);
      const wertBreite = ctx.measureText(wert).width;
      ctx.font = `13px ${BILD_FONT_MEDIUM}`;
      text(kuerzeText(ctx, g.name, innen - 2 * kPad - wertBreite - 12), pad + kPad, yy + 12, `13px ${BILD_FONT_MEDIUM}`, F.text);
      text(wert, pad + innen - kPad, yy + 12, `13px ${BILD_FONT_LIGHT}`, F.muted, "right");
      if (!messen) {
        const spurBreite = innen - 2 * kPad;
        ctx.fillStyle = F.surface2;
        rundRect(ctx, pad + kPad, yy + 18, spurBreite, 8, 4);
        ctx.fill();
        const pct = Math.max(4, Math.round((g.minutes / max) * 100));
        ctx.fillStyle = projectColorFor(g.name);
        rundRect(ctx, pad + kPad, yy + 18, (spurBreite * pct) / 100, 8, 4);
        ctx.fill();
      }
      yy += zeileH;
    });
    y += h + 18;
  }

  // Nach Tag
  abschnittTitel("Nach Tag");
  const tage = groupByDay(rows, getActiveRange());
  {
    const h = 140 + 18; // wie die Karte auf der Seite, plus eine Zeile für von/bis
    karte(y, h);
    const max = Math.max(...tage.map((g) => g.minutes), 1);
    const gap = tage.length > 120 ? 1 : tage.length > 40 ? 2 : 3;
    const plotBreite = innen - 2 * kPad;
    const balkenBreite = Math.min(10, (plotBreite - gap * (tage.length - 1)) / Math.max(tage.length, 1));
    const gesamt = tage.length * balkenBreite + gap * (tage.length - 1);
    const x0 = pad + kPad; // linksbündig wie auf der Seite
    const plotH = 140 - 2 * kPad;
    const boden = y + kPad + plotH;
    if (!messen) {
      tage.forEach((g, i) => {
        const hasEntry = g.minutes > 0;
        const pct = hasEntry ? Math.max(4, Math.round((g.minutes / max) * 100)) : 0;
        const bh = Math.max(2, (plotH * pct) / 100);
        ctx.fillStyle = hasEntry ? F.accent : F.surface2;
        const x = x0 + i * (balkenBreite + gap);
        rundRect(ctx, x, boden - bh, balkenBreite, bh, Math.min(3, balkenBreite / 2));
        ctx.fill();
      });
    }
    if (tage.length) {
      text(tage[0].date, pad + kPad, boden + 16, `11px ${BILD_FONT_LIGHT}`, F.muted);
      if (tage.length > 1) text(tage[tage.length - 1].date, pad + kPad + gesamt, boden + 16, `11px ${BILD_FONT_LIGHT}`, F.muted, "right");
    }
    y += h + 18;
  }

  // Einträge -- die ganze Liste, Kommentare umbrochen.
  abschnittTitel("Einträge");
  const sortiert = sortedForExport(rows);
  const zPad = 12;
  // Spaltenbreiten nach Inhalt: Datum, Person und Dauer so breit wie ihr
  // längster Wert, Projekt gedeckelt, der Rest gehört dem Kommentar (der
  // umbricht, die anderen werden notfalls mit "…" gekürzt).
  ctx.font = `13px ${BILD_FONT_LIGHT}`;
  const maxBreite = (werte, mindestens) =>
    Math.ceil(Math.max(mindestens, ...werte.map((w) => ctx.measureText(String(w)).width))) + 2 * zPad;
  const datumB = maxBreite(sortiert.map((r) => r.date), 48);
  const personB = Math.min(170, maxBreite(sortiert.map((r) => r.person), 48));
  const dauerB = maxBreite(sortiert.map((r) => formatHM(r.durationMin)), 44);
  const projektB = Math.min(Math.max(100, innen - datumB - personB - dauerB - 220), maxBreite(sortiert.map((r) => r.project), 60));
  const spalten = [
    { key: "date", titel: "Datum", breite: datumB },
    { key: "project", titel: "Projekt", breite: projektB },
    { key: "person", titel: "Person", breite: personB },
    { key: "dauer", titel: "Dauer", breite: dauerB },
    { key: "comment", titel: "Kommentar", breite: innen - datumB - projektB - personB - dauerB }
  ];
  const kopfH = 34;
  const zeilenH = 19;
  const zeilenPad = 9;

  // Erst die Höhe der Tabelle bestimmen (Kommentar-Umbrüche), dann die
  // Karte zeichnen, dann die Zeilen.
  ctx.font = `13px ${BILD_FONT_LIGHT}`;
  const kommentarBreite = spalten[4].breite - 2 * zPad;
  const zeilen = sortiert.map((r) => ({ r, kommentar: umbrecheText(ctx, r.comment, kommentarBreite) }));
  const tabelleH =
    kopfH +
    (zeilen.length
      ? zeilen.reduce((s, z) => s + Math.max(1, z.kommentar.length) * zeilenH + 2 * zeilenPad, 0)
      : 52) +
    4;
  karte(y, tabelleH);

  let x = pad;
  spalten.forEach((c) => {
    text(c.titel.toUpperCase(), x + zPad, y + 22, `11px ${BILD_FONT_MEDIUM}`, F.muted);
    x += c.breite;
  });
  if (!messen) {
    ctx.fillStyle = F.border;
    ctx.fillRect(pad, y + kopfH - 1, innen, 1);
  }
  let yy = y + kopfH;
  if (!zeilen.length) {
    text("Keine Einträge für diesen Filter", pad + innen / 2, yy + 30, `13px ${BILD_FONT_LIGHT}`, F.muted, "center");
  }
  zeilen.forEach((z, idx) => {
    const r = z.r;
    const zeilenAnzahl = Math.max(1, z.kommentar.length);
    const h = zeilenAnzahl * zeilenH + 2 * zeilenPad;
    const grund = yy + zeilenPad + 14;
    let xx = pad;
    ctx.font = `13px ${BILD_FONT_LIGHT}`;
    const werte = [r.date, r.project, r.person, formatHM(r.durationMin)];
    werte.forEach((w, i) => {
      text(kuerzeText(ctx, String(w), spalten[i].breite - 2 * zPad), xx + zPad, grund, `13px ${BILD_FONT_LIGHT}`, F.text);
      xx += spalten[i].breite;
    });
    z.kommentar.forEach((zeile, i) => {
      text(zeile, xx + zPad, grund + i * zeilenH, `13px ${BILD_FONT_LIGHT}`, F.muted);
    });
    if (!messen && idx < zeilen.length - 1) {
      ctx.fillStyle = F.border;
      ctx.fillRect(pad, yy + h - 1, innen, 1);
    }
    yy += h;
  });
  y += tabelleH + pad;

  return y;
}

async function exportBild() {
  const knopf = document.getElementById("exportBildBtn");
  knopf.disabled = true;
  zeigeExportErgebnis("Bild wird erstellt…", "");
  try {
    // Die Webfonts müssen geladen sein, sonst zeichnet die Leinwand mit der
    // Ersatzschrift -- und misst mit ihr auch die Umbrüche.
    if (document.fonts && document.fonts.load) {
      await Promise.all([document.fonts.load(`13px ${BILD_FONT_LIGHT}`), document.fonts.load(`13px ${BILD_FONT_MEDIUM}`)]);
    }
    const rows = getFilteredRows();
    const breite = 800;
    const mess = document.createElement("canvas").getContext("2d");
    const hoehe = Math.ceil(zeichneAuswertung(mess, rows, breite, true));

    // Doppelt aufgelöst für scharfe Schrift -- aber begrenzt: Safari lässt
    // höchstens rund 16 Millionen Pixel pro Leinwand zu, Chrome höchstens
    // 32767 Punkte Kantenlänge. Ein ganzes Jahr mit zwei Personen ist
    // rund 500 Zeilen und über 25'000 Punkte lang (gemessen) -- dann geht
    // die Auflösung auch unter 1:1, sonst käme auf dem iPhone ein leeres
    // Bild heraus. Darunter als 0.5 nie, das wäre unlesbar.
    const maxPixel = 16000000;
    const maxKante = 32000;
    const skala = Math.max(0.5, Math.min(2, Math.sqrt(maxPixel / (breite * hoehe)), maxKante / hoehe));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(breite * skala);
    canvas.height = Math.round(hoehe * skala);
    const ctx = canvas.getContext("2d");
    ctx.scale(skala, skala);
    ctx.fillStyle = bildFarben().bg;
    ctx.fillRect(0, 0, breite, hoehe);
    zeichneAuswertung(ctx, rows, breite, false);

    const blob = await new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Bild konnte nicht erzeugt werden"))), "image/jpeg", 0.9)
    );
    const name = exportDateiname("jpg");
    ladeDatei(blob, name);
    zeigeExportErgebnis(`${name} gespeichert (${rows.length} Einträge, ${canvas.width}×${canvas.height} Pixel).`, "ok");
  } catch (err) {
    console.warn("Bild-Export fehlgeschlagen:", err);
    zeigeExportErgebnis("Fehler: " + err.message, "err");
  } finally {
    knopf.disabled = false;
  }
}

function oeffneExport() {
  document.getElementById("exportFilter").textContent =
    "Enthält den aktuellen Filter: " + filterBeschreibung().teile.join(" · ") + ` · ${getFilteredRows().length} Einträge`;
  zeigeExportErgebnis("", "");
  document.getElementById("exportOverlay").classList.remove("hidden");
}
function schliesseExport() {
  document.getElementById("exportOverlay").classList.add("hidden");
}

// ---------- Init ----------

async function refresh() {
  const year = document.getElementById("filterYear").value;
  await loadAllData(year);
  populateFilters();
  renderAll();
}

function pingRelPath() {
  return davPath([...zeitSegments(), "_ping"].join("/"));
}

function init() {
  initSettingsUI({
    checkRelPath: pingRelPath,
    ensureFolderFn: () => ensureFolderPath(zeitSegments()),
    onSaved: refresh
  });

  populateYearFilter();

  document.getElementById("filterYear").addEventListener("change", refresh);
  document.getElementById("filterProject").addEventListener("change", renderAll);
  document.getElementById("filterPerson").addEventListener("change", renderAll);
  document.getElementById("filterZeitraum").addEventListener("change", onZeitraumChange);
  document.getElementById("filterVon").addEventListener("change", onFreiRangeChange);
  document.getElementById("filterBis").addEventListener("change", renderAll);
  document.getElementById("refreshBtn").addEventListener("click", refresh);
  document.getElementById("exportBtn").addEventListener("click", oeffneExport);
  document.getElementById("closeExport").addEventListener("click", schliesseExport);
  document.getElementById("exportOverlay").addEventListener("click", (ev) => {
    if (ev.target.id === "exportOverlay") schliesseExport();
  });
  document.getElementById("exportBildBtn").addEventListener("click", exportBild);
  document.getElementById("exportCsvBtn").addEventListener("click", exportCsv);

  // Von der Startseite kommt man mit ?zeitraum=woche|monat|jahr her (Klick
  // auf die Karte "Stundenauswertung") -- derselbe Zeitraum ist dann hier
  // schon gewählt. "jahr" ist der leere Wert "Ganzes Jahr".
  const vorwahl = new URLSearchParams(location.search).get("zeitraum");
  if (vorwahl) {
    const wert = vorwahl === "jahr" ? "" : vorwahl;
    const feld = document.getElementById("filterZeitraum");
    if ([...feld.options].some((o) => o.value === wert)) feld.value = wert;
  }

  refresh();
}

document.addEventListener("DOMContentLoaded", init);
