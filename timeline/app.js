/* ============================================================
   Zeitplanung — horizontaler Zeitbalken (Gantt-artig), Fenster immer
   "heute .. heute + 2 Jahre" (rollend, nicht ein festes Kalenderjahr).

   Zeilen von oben nach unten:
   - Mitarbeitende (aus der zentralen config.json, siehe shared/common.js) --
     hier werden Ferien/Frei eingetragen (immer grau dargestellt). Jeder Tag,
     an dem mindestens eine Person "Frei"/"Ferien" hat, wird als heller
     grauer Streifen über ALLE Zeilen gelegt (siehe renderVacationOverlay())
     -- je mehr Personen frei haben, desto dunkler der Streifen.
   - Projekte (aus derselben zentralen config.json) -- aufklappbar, die
     Projektzeile selbst zeigt als Übersicht alle Balken/Meilensteine ihrer
     Aufgaben zusammen.
     - Aufgaben (frei benannt) -- je Aufgabe eine eigene Zeile, darin
       beliebig viele Balken (Start+Ende) und/oder Meilensteine (ein Datum,
       als dicker Punkt) hintereinander.

   Balken/Meilensteine sind direkt mit der Maus verschiebbar (ganzer Balken)
   bzw. an den Enden ziehbar (Start/Ende einzeln) -- ein Klick ohne Ziehen
   öffnet stattdessen den Bearbeiten-Dialog mit Datumsfeldern.

   Rein browserbasiert (kein PDF-Export). Speicherung: EINE gemeinsame Datei
   auf Nextcloud (wie bei den Pendenzen), siehe ZEITPLANUNG_TARGET_FOLDER_PATH.
   Bewusst ohne Feld-Merge beim Speichern (anders als Offerten/Adressliste)
   -- letzter Speicherstand gewinnt, siehe README "Bekannte Grenzen".

   Nextcloud-Login, proxyFetch/authHeader/davPath, Einstellungen-UI usw.
   kommen aus ../shared/common.js.
   ============================================================ */

const LS_KEYS = {
  cache: "zeitplanung_cache"
};

const ZEITPLANUNG_TARGET_FOLDER_PATH = appModuleFolderPath("Timeline");
const ZEITPLANUNG_FILENAME = "zeitplanung.json";

// Projekte/Mitarbeitende kommen aus der zentralen config.json (siehe
// shared/common.js, refreshAppConfig()) -- Projekte werden hier wie in
// Zeiterfassung/Pendenzen über den NAMEN identifiziert/eingefärbt, nicht
// über die Nummer (siehe README, "Zentrale Konfiguration").
const PROJECT_COLOR_PALETTE = ["#4F7089", "#8F9A85", "#C97960", "#626F68", "#8C8171", "#7A95A6"];
const VACATION_COLOR = "#B7AFA0";

const DAY_MS = 86400000;
let DAY_WIDTH = 8; // px pro Tag -- veränderlich, siehe Zoom (onScrollWheel())
const DAY_WIDTH_MIN = 3;
const DAY_WIDTH_MAX = 32;
const DAY_HEADER_MIN_WIDTH = 20; // ab dieser Tagesbreite lohnt sich eine eigene Tages-Kopfzeile
const DAY_GRID_MIN_WIDTH = 10; // ab dieser Tagesbreite wird auch das Tagesraster gezeichnet
const LABEL_WIDTH = 200; // px, sticky linke Spalte

function stringHash(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}
function projectColor(name) {
  if (!name) return "#8C8171";
  return PROJECT_COLOR_PALETTE[stringHash(name) % PROJECT_COLOR_PALETTE.length];
}

function blankZeitplan() {
  return {
    mitarbeiterEintraege: {}, // { [personKey]: [{id,titel,start,ende}] }
    // { [personKey]: {regeln:[{wochentag(0=Mo..6=So),intervall(1|2),anker?}],
    //                  ausnahmen:[isoDate,...] (Schema-Tage, die NICHT gelten),
    //                  zusatz:[isoDate,...] (einzelne Tage AUSSERHALB des Schemas, die zusätzlich gelten)} }
    mitarbeiterSchema: {},
    // [{id,titel,aufgeklappt,aufgaben:[{id,titel,eintraege:[{id,typ,titel,start,ende,pensum?:{personKey:prozent}}]}]}]
    // pensum nur bei Aufgaben-Einträgen (nicht bei Mitarbeiter-/Ferien-Balken), siehe totalEntryHours().
    projekte: [],
    updatedAt: null,
    updatedBy: null
  };
}

let zeitplan = loadJSON(LS_KEYS.cache, blankZeitplan());
let personen = appConfig.mitarbeitende;
let projectNames = [...new Set(appConfig.projekte.map((p) => p.name))]; // für "+ Projekt"

let rangeStartDate, rangeEndDate, totalDays, totalWidth;

let editingEntryLocation = null;
let editingEntryId = null;

// ---------- Datum-Helfer ----------

function toISO(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function parseISO(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function addDays(d, n) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}
function daysBetween(a, b) {
  return Math.round((b - a) / DAY_MS);
}
function clampToRange(d) {
  if (d < rangeStartDate) return new Date(rangeStartDate);
  if (d > rangeEndDate) return new Date(rangeEndDate);
  return d;
}
// EINZIGE Umrechnung Tag -> Pixel, bewusst ganzzahlig: DAY_WIDTH ist nach
// stufenlosem Zoomen fast nie eine ganze Zahl, und ein Balken bei
// x=227.4px bekommt vom Browser eine andere Pixelgrenze als die Linie
// daneben -- gemessen lagen dabei ALLE Balkenkanten und 39 von 40
// Wochenlinien auf Bruchteilen von Pixeln, was als "um ein Pixel versetzt"
// sichtbar wird. Breiten werden deshalb immer als Differenz zweier
// dayToX() berechnet (dayToX(ende+1) - dayToX(start)), nie als n * DAY_WIDTH
// -- sonst summieren sich die Rundungen über die Breite wieder auf.
function dayToX(idx) {
  return Math.round(idx * DAY_WIDTH);
}
function dayIndexOf(iso) {
  return daysBetween(rangeStartDate, parseISO(iso));
}
function dateToX(iso) {
  return dayToX(dayIndexOf(iso));
}
// Pixel -> Tagesspalte (Umkehrung von dayToX): Tagesspalte d reicht von
// dayToX(d) bis dayToX(d+1), ein Klick irgendwo darin gehört zu d.
function xToDayIndex(x) {
  return Math.floor(x / DAY_WIDTH);
}
// Fenster beginnt am MONTAG der aktuellen Woche (nicht bei "heute"):
// damit fallen Wochenlinien und Tagesraster immer zusammen, und die erste
// Spalte ist ein voller Wochenanfang. Die Heute-Linie steht weiterhin auf
// dem heutigen Tag.
function computeRange() {
  const now = new Date();
  rangeStartDate = startOfWeek(new Date(now.getFullYear(), now.getMonth(), now.getDate()));
  rangeEndDate = addDays(rangeStartDate, 730);
  totalDays = 731;
  totalWidth = dayToX(totalDays);
}
// Montag als Wochenbeginn (wie im Zeiterfassungs-Dashboard).
function startOfWeek(d) {
  const diff = (d.getDay() + 6) % 7;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - diff);
}
// 0=Montag..6=Sonntag (dieselbe Zählweise wie startOfWeek()), passend zu
// den Wochenschema-Regeln (mitarbeiterSchema).
function weekdayIndexMonday(d) {
  return (d.getDay() + 6) % 7;
}
function clampDayIdx(idx) {
  return Math.max(0, Math.min(totalDays - 1, idx));
}

// Erkennt Abwesenheiten grosszügig als Teilstring irgendwo im Titel, nicht
// nur bei exakt "Frei"/"Ferien" -- z.B. auch "Weihnachtsferien" (deutsche
// Komposita haben keine Wortgrenze vor "ferien", ein \b-Wortgrenzen-Check
// würde das verpassen), "Ferien Süden", "Weg" oder "Abwesend (Kurs)".
// Bewusst ein einfacher Teilstring-Test wie gewünscht -- dass das auch bei
// z.B. "Freitag" anspringt, ist in Kauf genommen.
function isFreiTitle(titel) {
  return /(ferien|frei|weg|abwesend)/i.test((titel || "").trim());
}

// ---------- Wochenschema (Anwesenheitstage) ----------

const WEEKDAY_LABELS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

function getSchema(personKey) {
  return (zeitplan.mitarbeiterSchema && zeitplan.mitarbeiterSchema[personKey]) || { regeln: [], ausnahmen: [], zusatz: [] };
}
function ensureSchema(personKey) {
  if (!zeitplan.mitarbeiterSchema) zeitplan.mitarbeiterSchema = {};
  if (!zeitplan.mitarbeiterSchema[personKey]) zeitplan.mitarbeiterSchema[personKey] = { regeln: [], ausnahmen: [], zusatz: [] };
  return zeitplan.mitarbeiterSchema[personKey];
}

// "jede 2. Woche" braucht einen Referenzpunkt (anker), da sonst unklar wäre,
// welche der beiden Wochen gemeint ist -- die Parität wird relativ zur
// Wochenstartdatum des Ankers gezählt, nicht global fix, damit der Nutzer
// frei wählen kann, in welcher Woche es losgeht.
function matchesRegel(regel, date) {
  if (regel.wochentag !== weekdayIndexMonday(date)) return false;
  const intervall = regel.intervall || 1;
  if (intervall === 2 && regel.anker) {
    const weeksDiff = Math.round(daysBetween(startOfWeek(parseISO(regel.anker)), startOfWeek(date)) / 7);
    return ((weeksDiff % 2) + 2) % 2 === 0;
  }
  return true;
}

function isVacationCovered(personKey, iso) {
  return (zeitplan.mitarbeiterEintraege[personKey] || []).some(
    (e) => isFreiTitle(e.titel) && iso >= e.start && iso <= (e.ende || e.start)
  );
}

// Anwesenheitstag = (Wochenschema trifft zu UND kein manuell ausgenommener
// Tag) ODER einzeln zusätzlich eingeschalteter Tag (ausserhalb des Schemas,
// z.B. ein einzelner Sonntag) -- UND in beiden Fällen nicht bereits durch
// einen Ferien/Frei-Eintrag abgedeckt (der wird schon als eigener Balken +
// grauem Streifen dargestellt -- Doppelmarkierung wäre verwirrend).
function isAttendanceDay(personKey, iso) {
  const schema = getSchema(personKey);
  const date = parseISO(iso);
  const patternMatch = schema.regeln.some((r) => matchesRegel(r, date));
  const isZusatz = (schema.zusatz || []).includes(iso);
  if (!patternMatch && !isZusatz) return false;
  if (patternMatch && (schema.ausnahmen || []).includes(iso)) return false;
  if (isVacationCovered(personKey, iso)) return false;
  return true;
}

// Klick auf einen Tag in der Mitarbeiter-Zeile: ein Plan-Tag wird zur
// Ausnahme (bzw. zurück), ein Nicht-Plan-Tag wird zum einzelnen Zusatz-Tag
// (bzw. zurück) -- je nachdem, ob er laut Wochenschema ohnehin ein
// Anwesenheitstag wäre.
function toggleAttendance(personKey, iso) {
  const schema = ensureSchema(personKey);
  if (!schema.ausnahmen) schema.ausnahmen = [];
  if (!schema.zusatz) schema.zusatz = [];
  const patternMatch = schema.regeln.some((r) => matchesRegel(r, parseISO(iso)));
  const list = patternMatch ? schema.ausnahmen : schema.zusatz;
  const idx = list.indexOf(iso);
  if (idx >= 0) list.splice(idx, 1);
  else list.push(iso);
  renderAll();
  scheduleSync();
}

function nextOccurrenceIso(wochentag, fromDate) {
  let d = new Date(fromDate);
  while (weekdayIndexMonday(d) !== wochentag) d = addDays(d, 1);
  return toISO(d);
}

// ---------- Pensum / Stunden pro Balken ----------

const STUNDEN_PRO_TAG = 8;

// Anwesenheitstage einer Person innerhalb eines Zeitraums (inkl. beider
// Enden) -- Grundlage für die Stundenberechnung pro Balken.
function attendanceDaysInRange(personKey, startIso, endeIso) {
  let count = 0;
  let d = parseISO(startIso);
  const end = parseISO(endeIso);
  while (d <= end) {
    if (isAttendanceDay(personKey, toISO(d))) count++;
    d = addDays(d, 1);
  }
  return count;
}

// Stunden einer Person auf einem Balken/Meilenstein: Anwesenheitstage im
// Zeitraum × 8h × Pensum-%. Ein Meilenstein zählt dabei als eintägiger
// Balken (Start = Ende).
function personHoursForEntry(entry, personKey, pct) {
  if (!pct) return 0;
  return attendanceDaysInRange(personKey, entry.start, entry.ende || entry.start) * STUNDEN_PRO_TAG * (pct / 100);
}

// Gesamtstunden eines Balkens/Meilensteins über alle zugewiesenen Personen,
// auf ganze Stunden gerundet (siehe Todo: "+/-1h gerundet").
function totalEntryHours(entry) {
  const pensum = entry.pensum || {};
  const sum = Object.entries(pensum).reduce((acc, [key, pct]) => acc + personHoursForEntry(entry, key, pct), 0);
  return Math.round(sum);
}

// Summe aller einer Person an einem Tag zugewiesenen Pensum-Prozente, über
// alle Projekte/Aufgaben hinweg (mehrere sich überschneidende Balken zählen
// zusammen).
function bookedPensumPercent(personKey, iso) {
  let sum = 0;
  zeitplan.projekte.forEach((proj) => {
    proj.aufgaben.forEach((aufgabe) => {
      aufgabe.eintraege.forEach((entry) => {
        const pct = entry.pensum && entry.pensum[personKey];
        if (!pct) return;
        const ende = entry.ende || entry.start;
        if (iso >= entry.start && iso <= ende) sum += pct;
      });
    });
  });
  return sum;
}

// Restpensum = 100% minus bereits verplantes Pensum an diesem Tag -- nur an
// Anwesenheitstagen sinnvoll (sonst null), negativ bei Überbuchung.
function restpensumPercent(personKey, iso) {
  if (!isAttendanceDay(personKey, iso)) return null;
  return Math.round(100 - bookedPensumPercent(personKey, iso));
}

// ---------- Zentrale Konfiguration (Mitarbeitende + Projekte) ----------

async function refreshAppData() {
  await refreshAppConfig();
  personen = appConfig.mitarbeitende;
  projectNames = [...new Set(appConfig.projekte.map((p) => p.name))];
  renderAll();
}

// ---------- Nextcloud ----------

function zeitplanungSegments() {
  return ncSegments(ZEITPLANUNG_TARGET_FOLDER_PATH);
}
function ensureZeitplanungFolder() {
  return ensureFolderPath(zeitplanungSegments());
}
function pingRelPath() {
  return davPath([...zeitplanungSegments(), "_ping"].join("/"));
}

async function fetchZeitplanFile() {
  const relPath = davPath([...zeitplanungSegments(), ZEITPLANUNG_FILENAME].join("/"));
  const res = await proxyFetch(relPath, { method: "GET", headers: authHeader() });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Status ${res.status}`);
  const text = await res.text();
  return text.trim() ? JSON.parse(text) : null;
}

async function putZeitplanFile(data) {
  const relPath = davPath([...zeitplanungSegments(), ZEITPLANUNG_FILENAME].join("/"));
  const res = await proxyFetch(relPath, {
    method: "PUT",
    headers: { ...authHeader(), "Content-Type": "application/json" },
    body: JSON.stringify(data, null, 2)
  });
  if (!res.ok) throw new Error(`Speichern fehlgeschlagen (${res.status})`);
}

async function refreshZeitplan() {
  const line = document.getElementById("syncLine");
  if (!isConfigured()) {
    line.textContent = "Nextcloud noch nicht eingerichtet · Einstellungen ⚙";
    renderAll();
    return;
  }
  if (!navigator.onLine) {
    line.textContent = "Offline · zeige zuletzt geladenen Stand";
    renderAll();
    return;
  }
  line.textContent = "Lädt…";
  try {
    await ensureZeitplanungFolder();
    const data = await fetchZeitplanFile();
    if (data) {
      zeitplan = data;
      saveJSON(LS_KEYS.cache, zeitplan);
    }
    line.textContent = "Synchronisiert";
  } catch (err) {
    console.warn("Zeitplanung konnte nicht geladen werden:", err);
    line.textContent = "Fehler beim Laden · zeige zuletzt geladenen Stand";
  }
  renderAll();
}

// Bewusst kein Feld-/Item-Merge wie bei Offerten/Pendenzen -- letzter
// Speicherstand gewinnt (siehe README, "Bekannte Grenzen"). Änderungen
// (auch beim Ziehen eines Balkens) werden erst am ENDE einer Aktion
// synchronisiert, nicht während jeder Zwischenposition.
async function scheduleSync() {
  saveJSON(LS_KEYS.cache, zeitplan);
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
    await ensureZeitplanungFolder();
    zeitplan.updatedAt = new Date().toISOString();
    zeitplan.updatedBy = personName();
    await putZeitplanFile(zeitplan);
    line.textContent = "Gespeichert";
  } catch (err) {
    console.warn("Zeitplanung konnte nicht gespeichert werden:", err);
    line.textContent = "Fehler beim Speichern";
  }
}

// ---------- Daten-Helfer ----------

function resolveEintraegeArray(loc) {
  if (loc.type === "mitarbeiter") {
    if (!zeitplan.mitarbeiterEintraege[loc.key]) zeitplan.mitarbeiterEintraege[loc.key] = [];
    return zeitplan.mitarbeiterEintraege[loc.key];
  }
  const proj = zeitplan.projekte.find((p) => p.id === loc.projektId);
  const aufgabe = proj.aufgaben.find((a) => a.id === loc.aufgabeId);
  return aufgabe.eintraege;
}

// ---------- Rendering ----------

const MONTHS = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];

function renderHeader() {
  const track = document.getElementById("tpHeaderTrack");
  track.style.width = totalWidth + "px";
  const ticks = [];
  let d = new Date(rangeStartDate.getFullYear(), rangeStartDate.getMonth(), 1);
  if (d < rangeStartDate) d = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  while (d <= rangeEndDate) {
    ticks.push(new Date(d));
    d = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  }
  track.innerHTML = ticks
    .map((m) => {
      const x = dayToX(daysBetween(rangeStartDate, m));
      return `<div class="tp-month-tick" style="left:${x}px"><span class="tp-month-label">${MONTHS[m.getMonth()]} ${m.getFullYear()}</span></div>`;
    })
    .join("");
}

// Wochenspalten: eine dünne Kopfzeile mit dem Montagsdatum jeder Woche, plus
// -- über renderWeekGridOverlay() -- durchgehende vertikale Trennlinien
// über alle Zeilen. Die allererste (meist unvollständige) Woche ab "heute"
// bekommt bewusst keine eigene Beschriftung/Linie, weil ihr Montag vor dem
// sichtbaren Fenster läge.
function renderWeekHeader() {
  const track = document.getElementById("tpWeekTrack");
  track.style.width = totalWidth + "px";
  const weeks = [];
  let w = startOfWeek(rangeStartDate);
  if (w < rangeStartDate) w = addDays(w, 7);
  while (w <= rangeEndDate) {
    weeks.push(new Date(w));
    w = addDays(w, 7);
  }
  track.innerHTML = weeks
    .map((monday) => {
      const x = dayToX(daysBetween(rangeStartDate, monday));
      const label = `${String(monday.getDate()).padStart(2, "0")}.${String(monday.getMonth() + 1).padStart(2, "0")}.`;
      return `<div class="tp-week-tick" style="left:${x}px"><span class="tp-week-label">${label}</span></div>`;
    })
    .join("");
  return weeks;
}

// Dritte, feinste Kopfzeile mit dem Datum jedes einzelnen Tages -- lohnt
// sich erst, wenn genug hineingezoomt wurde (siehe onScrollWheel()), sonst
// wären die Zahlen ohnehin nicht lesbar; bleibt bis dahin leer/versteckt.
function renderDayHeader() {
  const track = document.getElementById("tpDayTrack");
  const show = DAY_WIDTH >= DAY_HEADER_MIN_WIDTH;
  track.style.display = show ? "" : "none";
  if (!show) {
    track.innerHTML = "";
    return;
  }
  track.style.width = totalWidth + "px";
  let html = "";
  for (let d = 0; d < totalDays; d++) {
    const date = addDays(rangeStartDate, d);
    html += `<div class="tp-day-tick" style="left:${dayToX(d)}px; width:${dayToX(d + 1) - dayToX(d)}px;">${date.getDate()}</div>`;
  }
  track.innerHTML = html;
}

// Dieselben Wochengrenzen wie renderWeekHeader() als durchgehende, dezente
// vertikale Linien über alle Zeilen (nicht nur im Kopf) -- macht "Wochen als
// Spalten" auch optisch im Zeitplan selbst sichtbar.
function renderWeekGridOverlay(weeks) {
  const layer = document.getElementById("tpWeekGridLayer");
  layer.style.width = totalWidth + "px";
  layer.innerHTML = weeks
    .map((monday) => {
      const x = dayToX(daysBetween(rangeStartDate, monday));
      return `<div class="tp-week-gridline" style="left:${x}px;"></div>`;
    })
    .join("") + dayGridlinesHtml();
}

// Dezentes Tagesraster, sobald ein Tag breit genug ist, dass einzelne Tage
// überhaupt unterscheidbar sind -- die Wochenlinien bleiben kräftiger.
// Gezeichnet als 1px breite Fläche GENAU auf der Tagesgrenze (nicht als
// border-left eines 0px-Elements, das lag im Pixel rechts daneben und damit
// neben der Balkenkante statt auf ihr).
function dayGridlinesHtml() {
  if (DAY_WIDTH < DAY_GRID_MIN_WIDTH) return "";
  let html = "";
  for (let d = 0; d < totalDays; d++) {
    if (weekdayIndexMonday(addDays(rangeStartDate, d)) === 0) continue; // Montag: schon Wochenlinie
    html += `<div class="tp-day-gridline" style="left:${dayToX(d)}px;"></div>`;
  }
  return html;
}

function isWeekendDate(date) {
  const dow = date.getDay();
  return dow === 0 || dow === 6;
}

// Ein Balken, der schon vor "heute" beginnt (rollendes Fenster -- ein
// älterer Start rutscht mit der Zeit vor den sichtbaren Bereich), würde
// sonst mitsamt seinem Titel weit im nicht sichtbaren Minusbereich
// beginnen. Die linke Kante wird deshalb an x=0 geklemmt (das rechte Ende
// bleibt exakt beim echten Enddatum) -- der Titel steht dadurch immer am
// linken Rand des sichtbaren Bereichs, nicht vor dessen Anfang.
function visibleBarRect(entry) {
  const startIdx = dayIndexOf(entry.start);
  const endIdx = Math.max(startIdx, dayIndexOf(entry.ende || entry.start));
  const x = dayToX(startIdx);
  const rechts = dayToX(endIdx + 1);
  const left = Math.max(0, x);
  const width = Math.max(1, rechts - left);
  return { left, width, offscreen: rechts <= 0 || x >= totalWidth };
}

function renderEntryHtml(entry, loc, color) {
  const locAttr = escapeHtml(JSON.stringify(loc));
  const titleAttr = escapeHtml(entry.titel || "");
  const hours = totalEntryHours(entry);
  if (entry.typ === "meilenstein") {
    const x = dateToX(entry.start);
    if (x < 0 || x > totalWidth) return ""; // ausserhalb des sichtbaren Fensters
    const dayNum = parseISO(entry.start).getDate();
    // dateToX() liefert die LINKE Kante der Tagesspalte -- die Raute soll
    // aber in deren Mitte sitzen, nicht an der Kante kleben.
    const center = Math.round((x + dayToX(dayIndexOf(entry.start) + 1)) / 2);
    return `<div class="tp-milestone" style="left:${center - 7}px; background:${color};" data-entry-id="${entry.id}" data-loc='${locAttr}' title="${titleAttr}">
        <span class="tp-milestone-day">${dayNum}</span>
      </div>
      <div class="tp-milestone-label" style="left:${center + 9}px;">${titleAttr}${hours ? ` · ${hours}h` : ""}</div>`;
  }
  const { left, width, offscreen } = visibleBarRect(entry);
  if (offscreen) return "";
  return `<div class="tp-bar" style="left:${left}px; width:${width}px; background:${color};" data-entry-id="${entry.id}" data-loc='${locAttr}'>
    <span class="tp-bar-handle" data-handle="left"></span>
    <span class="tp-bar-label">${titleAttr}</span>
    ${hours ? `<span class="tp-bar-hours">${hours}h</span>` : ""}
    <span class="tp-bar-handle" data-handle="right"></span>
  </div>`;
}

// trackLoc (nur bei Mitarbeiter-/Aufgabe-Zeilen, nicht bei der
// Projekt-Übersichtszeile) macht die leere Fläche der Zeile selbst
// interaktiv -- Klick erzeugt einen Meilenstein, Ziehen einen Balken, siehe
// onRowsPointerDown(). Kein "+"-Knopf mehr nötig.
function renderRowHtml({ labelHtml, trackLoc, items, indent, summary, bgHtml }) {
  const trackHtml = (bgHtml || "") + items.map(({ entry, loc, color }) => renderEntryHtml(entry, loc, color)).join("");
  const locAttr = trackLoc ? ` data-loc='${escapeHtml(JSON.stringify(trackLoc))}'` : "";
  return `<div class="tp-row${indent ? " tp-row-indent" : ""}${summary ? " tp-row-summary" : ""}">
    <div class="tp-label-cell">${labelHtml}</div>
    <div class="tp-track"${locAttr} style="width:${totalWidth}px">${trackHtml}</div>
  </div>`;
}

// Ab dieser Tagesbreite lohnt sich eine eingeblendete Restpensum-Zahl im
// Streifen -- darunter wäre der Text ohnehin nicht lesbar (wie bei
// DAY_HEADER_MIN_WIDTH).
const RESTPENSUM_LABEL_MIN_WIDTH = 28;

// Anwesenheitstage aus dem Wochenschema als dezente Streifen HINTER den
// Balken/Meilensteinen derselben Zeile (daher als bgHtml vor den Einträgen
// eingefügt, siehe renderRowHtml()): grau bei Wochenende OHNE Anwesenheit
// (ersetzt das frühere, zeilenübergreifende Wochenend-Overlay), sonst
// grünlich gemäss Restpensum -- heller/Standardgrün ohne jede Buchung,
// dunkler mit zunehmender Buchung, rötlich bei Überbuchung (Restpensum <0).
// Ab RESTPENSUM_LABEL_MIN_WIDTH erscheint zusätzlich die Restpensum-Zahl im
// Streifen (nur wenn tatsächlich etwas gebucht ist -- ein unverplanter Tag
// bleibt bewusst zahlenfrei, siehe Todo "kompakt und grafisch clever").
function attendanceStripesHtml(personKey) {
  const runs = [];
  let cur = null;
  for (let d = 0; d < totalDays; d++) {
    const date = addDays(rangeStartDate, d);
    const iso = toISO(date);
    let kind = null;
    let value = null;
    if (isAttendanceDay(personKey, iso)) {
      value = restpensumPercent(personKey, iso);
      kind = value < 0 ? "over" : value === 0 ? "full" : value < 100 ? "partial" : "free";
    } else if (isWeekendDate(date)) {
      kind = "weekend";
    }
    if (!kind) { if (cur) { runs.push(cur); cur = null; } continue; }
    const runKey = kind + ":" + value;
    if (cur && cur.runKey === runKey) cur.end = d;
    else { if (cur) runs.push(cur); cur = { start: d, end: d, kind, value, runKey }; }
  }
  if (cur) runs.push(cur);

  const KIND_CLASS = { partial: " tp-attendance-partial", full: " tp-attendance-full", over: " tp-attendance-over" };
  return runs
    .map((r) => {
      const left = dayToX(r.start);
      const width = dayToX(r.end + 1) - left;
      if (r.kind === "weekend") return `<div class="tp-weekend-stripe" style="left:${left}px; width:${width}px;"></div>`;
      const cls = "tp-attendance-stripe" + (KIND_CLASS[r.kind] || "");
      const showLabel = r.kind !== "free" && DAY_WIDTH >= RESTPENSUM_LABEL_MIN_WIDTH;
      const label = showLabel ? `<span class="tp-restpensum-label" style="left:${width / 2}px;">${r.value}%</span>` : "";
      return `<div class="${cls}" style="left:${left}px; width:${width}px;" title="Restpensum: ${r.value}%">${label}</div>`;
    })
    .join("");
}

function aufgabeTotalHours(aufgabe) {
  return aufgabe.eintraege.reduce((sum, entry) => sum + totalEntryHours(entry), 0);
}
function projektTotalHours(proj) {
  return proj.aufgaben.reduce((sum, aufgabe) => sum + aufgabeTotalHours(aufgabe), 0);
}
// Nur anzeigen, wenn tatsächlich irgendwo ein Pensum zugewiesen ist --
// sonst stünde bei jeder Aufgabe/jedem Projekt ohne Pensum eine
// bedeutungslose "0h".
function hoursBadgeHtml(hours) {
  return hours ? `<span class="tp-row-hours">${hours}h</span>` : "";
}

// hoursBadgeHtml() steht bewusst NACH dem Titel (nicht davor): der Titel
// hat flex:1 und nimmt dadurch immer den ganzen verfügbaren Platz ein --
// die Stunden landen so automatisch rechtsbündig am Ende der Zeile, egal
// wie kurz der Titeltext ist.
function projectRowLabelHtml(proj, index, count) {
  const arrow = proj.aufgeklappt ? "▾" : "▸";
  const canUp = index > 0;
  const canDown = index < count - 1;
  return `<button type="button" class="tp-toggle-btn" data-action="toggle-projekt" data-projekt="${proj.id}" title="${proj.aufgeklappt ? "Zuklappen" : "Aufklappen"}">${arrow}</button>
    <span class="tp-row-title tp-row-title-strong" data-action="rename-projekt" data-projekt="${proj.id}" title="Klicken zum Umbenennen">${escapeHtml(proj.titel)}</span>
    ${hoursBadgeHtml(projektTotalHours(proj))}
    <button type="button" class="tp-move-btn" data-action="move-projekt" data-projekt="${proj.id}" data-direction="-1" title="Nach oben verschieben"${canUp ? "" : " disabled"}>▲</button>
    <button type="button" class="tp-move-btn" data-action="move-projekt" data-projekt="${proj.id}" data-direction="1" title="Nach unten verschieben"${canDown ? "" : " disabled"}>▼</button>
    <button type="button" class="tp-delete-btn" data-action="delete-projekt" data-projekt="${proj.id}" title="Projekt aus der Zeitplanung entfernen">×</button>`;
}
function aufgabeRowLabelHtml(proj, aufgabe) {
  return `<span class="tp-row-title" data-action="rename-aufgabe" data-projekt="${proj.id}" data-aufgabe="${aufgabe.id}" title="Klicken zum Umbenennen">${escapeHtml(aufgabe.titel)}</span>
    ${hoursBadgeHtml(aufgabeTotalHours(aufgabe))}
    <button type="button" class="tp-delete-btn" data-action="delete-aufgabe" data-projekt="${proj.id}" data-aufgabe="${aufgabe.id}" title="Aufgabe entfernen">×</button>`;
}

function renderRows() {
  const container = document.getElementById("tpRows");
  let html = "";

  html += `<div class="tp-section-label">Mitarbeitende</div>`;
  personen.forEach((p) => {
    const loc = { type: "mitarbeiter", key: p.key };
    const eintraege = zeitplan.mitarbeiterEintraege[p.key] || [];
    html += renderRowHtml({
      labelHtml: `<span class="tp-row-title">${escapeHtml(p.name)}</span>
        <button type="button" class="tp-schema-btn" data-action="edit-schema" data-person="${p.key}" title="Wochenschema bearbeiten">🗓</button>`,
      trackLoc: loc,
      items: eintraege.map((entry) => ({ entry, loc, color: VACATION_COLOR })),
      bgHtml: attendanceStripesHtml(p.key)
    });
  });

  html += `<div class="tp-section-label">Projekte</div>`;
  zeitplan.projekte.forEach((proj, projIdx) => {
    const color = projectColor(proj.titel);
    const summaryItems = proj.aufgaben.flatMap((a) =>
      a.eintraege.map((entry) => ({ entry, loc: { type: "aufgabe", projektId: proj.id, aufgabeId: a.id }, color }))
    );
    html += renderRowHtml({ labelHtml: projectRowLabelHtml(proj, projIdx, zeitplan.projekte.length), items: summaryItems, summary: true });

    if (proj.aufgeklappt) {
      proj.aufgaben.forEach((aufgabe) => {
        const loc = { type: "aufgabe", projektId: proj.id, aufgabeId: aufgabe.id };
        html += renderRowHtml({
          labelHtml: aufgabeRowLabelHtml(proj, aufgabe),
          trackLoc: loc,
          items: aufgabe.eintraege.map((entry) => ({ entry, loc, color })),
          indent: true
        });
      });
      html += `<div class="tp-row tp-row-indent tp-add-row">
        <div class="tp-label-cell"><button type="button" class="tp-link-btn" data-action="add-aufgabe" data-projekt="${proj.id}">+ Aufgabe</button></div>
        <div class="tp-track" style="width:${totalWidth}px"></div>
      </div>`;
    }
  });

  const already = new Set(zeitplan.projekte.map((p) => p.titel));
  const remaining = projectNames.filter((name) => !already.has(name));
  html += `<div class="tp-row tp-add-row">
    <div class="tp-label-cell tp-add-projekt-cell">
      <select id="addProjektSelect">
        <option value="">+ Projekt aus Liste…</option>
        ${remaining.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join("")}
      </select>
      <div class="tp-add-freitext-row">
        <input type="text" id="addProjektFreitext" placeholder="oder frei benennen…">
        <button type="button" id="addProjektFreitextBtn" title="Projekt hinzufügen">+</button>
      </div>
    </div>
    <div class="tp-track" style="width:${totalWidth}px"></div>
  </div>`;

  container.innerHTML = html;
}

function renderVacationOverlay() {
  const layer = document.getElementById("tpVacationLayer");
  layer.style.width = totalWidth + "px";

  const counts = new Array(totalDays).fill(0);
  personen.forEach((p) => {
    (zeitplan.mitarbeiterEintraege[p.key] || []).forEach((e) => {
      if (!isFreiTitle(e.titel)) return;
      const s = clampToRange(parseISO(e.start));
      const en = clampToRange(parseISO(e.ende || e.start));
      const startIdx = daysBetween(rangeStartDate, s);
      const endIdx = daysBetween(rangeStartDate, en);
      for (let d = startIdx; d <= endIdx; d++) counts[d]++;
    });
  });

  const totalPersonen = Math.max(personen.length, 1);
  const runs = [];
  let cur = null;
  for (let d = 0; d < totalDays; d++) {
    const c = counts[d];
    if (c === 0) {
      if (cur) { runs.push(cur); cur = null; }
      continue;
    }
    if (cur && cur.count === c) cur.end = d;
    else { if (cur) runs.push(cur); cur = { start: d, end: d, count: c }; }
  }
  if (cur) runs.push(cur);

  layer.innerHTML = runs
    .map((r) => {
      const alpha = Math.min(0.16 * r.count, 0.6);
      const x = dayToX(r.start);
      const w = dayToX(r.end + 1) - x;
      return `<div class="tp-vacation-stripe" style="left:${x}px; width:${w}px; background:rgba(60,50,40,${alpha});" title="${r.count} von ${totalPersonen} frei/Ferien"></div>`;
    })
    .join("");
}

function renderAll() {
  computeRange();
  renderHeader();
  const weeks = renderWeekHeader();
  renderDayHeader();
  renderRows();
  renderWeekGridOverlay(weeks);
  renderVacationOverlay();
}

// ---------- Bearbeiten-Dialog (Balken/Meilenstein) ----------

function applyEntryTypVisibility() {
  const typ = document.getElementById("entryTyp").value;
  document.getElementById("entryEndeGroup").style.display = typ === "meilenstein" ? "none" : "";
}

function pensumRowsHtml(pensum) {
  return personen
    .map((p) => {
      const pct = (pensum && pensum[p.key]) || "";
      return `<div class="pensum-row" data-person="${p.key}">
        <span class="pensum-name">${escapeHtml(p.name)}</span>
        <input type="number" class="pensum-pct" min="0" max="100" step="5" value="${pct}" placeholder="0">
        <span class="pensum-unit">%</span>
      </div>`;
    })
    .join("");
}

// Live-Vorschau der Gesamtstunden im Dialog, basierend auf den aktuellen
// (noch nicht gespeicherten) Formularwerten -- nicht auf dem Eintrag selbst,
// damit sich die Vorschau beim Tippen sofort aktualisiert.
function updateEntryHoursPreview() {
  const previewEl = document.getElementById("entryHoursPreview");
  if (!editingEntryLocation || editingEntryLocation.type !== "aufgabe") { previewEl.textContent = ""; return; }
  const typ = document.getElementById("entryTyp").value;
  const start = document.getElementById("entryStart").value;
  const ende = typ === "meilenstein" ? start : document.getElementById("entryEnde").value || start;
  if (!start || !ende) { previewEl.textContent = ""; return; }

  let total = 0;
  document.querySelectorAll("#entryPensumRows .pensum-row").forEach((row) => {
    const pct = Number(row.querySelector(".pensum-pct").value) || 0;
    if (pct > 0) total += attendanceDaysInRange(row.dataset.person, start, ende) * STUNDEN_PRO_TAG * (pct / 100);
  });
  const rounded = Math.round(total);
  previewEl.textContent = rounded ? `≈ ${rounded}h gesamt (Anwesenheitstage × 8h × Pensum)` : "";
}

// prefill (nur relevant für neue Einträge, entryId=null): {typ, start, ende}
// -- kommt vom Ziehen/Klicken auf der leeren Zeilenfläche, siehe
// onRowsPointerDown().
function openEntryDialog(loc, entryId, prefill) {
  editingEntryLocation = loc;
  editingEntryId = entryId || null;
  const entry = entryId ? resolveEintraegeArray(loc).find((e) => e.id === entryId) : null;

  document.getElementById("entryDialogTitle").textContent = entryId ? "Eintrag bearbeiten" : "Neuer Eintrag";
  document.getElementById("entryTitel").value = entry ? entry.titel : (loc.type === "mitarbeiter" ? "Ferien" : "");
  document.getElementById("entryTyp").value = entry ? entry.typ : (prefill && prefill.typ) || "balken";
  document.getElementById("entryStart").value = entry ? entry.start : (prefill && prefill.start) || toISO(new Date());
  document.getElementById("entryEnde").value = entry
    ? entry.ende || entry.start
    : (prefill && (prefill.ende || prefill.start)) || toISO(addDays(new Date(), 6));
  applyEntryTypVisibility();

  // Pensum nur bei Aufgaben-Einträgen -- Ferien/Frei-Balken der
  // Mitarbeiter-Zeile sind keine Projektarbeit.
  const isAufgabe = loc.type === "aufgabe";
  document.getElementById("entryPensumGroup").style.display = isAufgabe ? "" : "none";
  document.getElementById("entryPensumRows").innerHTML = isAufgabe ? pensumRowsHtml(entry && entry.pensum) : "";
  updateEntryHoursPreview();

  document.getElementById("deleteEntryBtn").style.display = entryId ? "" : "none";
  document.getElementById("entryResult").textContent = "";
  document.getElementById("entryOverlay").classList.remove("hidden");

  // Bei neu angelegten Einträgen (gezeichneter Balken/Meilenstein) steht
  // der Cursor direkt im Titelfeld, damit man ohne extra Klick lostippen
  // kann -- bei bestehenden Einträgen nicht, um den vorhandenen Titel nicht
  // ungewollt zu markieren, wenn man nur ein Datum ändern will.
  if (!entryId) {
    const titelInput = document.getElementById("entryTitel");
    titelInput.focus();
    titelInput.select();
  }
}

function closeEntryDialog() {
  document.getElementById("entryOverlay").classList.add("hidden");
  editingEntryLocation = null;
  editingEntryId = null;
}

function saveEntryDialog() {
  const resultEl = document.getElementById("entryResult");
  const titel = document.getElementById("entryTitel").value.trim();
  const typ = document.getElementById("entryTyp").value;
  const start = document.getElementById("entryStart").value;
  let ende = typ === "meilenstein" ? start : document.getElementById("entryEnde").value || start;

  if (!titel) { resultEl.textContent = "Bitte einen Titel angeben."; resultEl.className = "test-result err"; return; }
  if (!start) { resultEl.textContent = "Bitte ein Startdatum angeben."; resultEl.className = "test-result err"; return; }
  if (typ === "balken" && ende < start) { resultEl.textContent = "Ende darf nicht vor Start liegen."; resultEl.className = "test-result err"; return; }

  let pensum = null;
  if (editingEntryLocation.type === "aufgabe") {
    pensum = {};
    document.querySelectorAll("#entryPensumRows .pensum-row").forEach((row) => {
      const pct = Number(row.querySelector(".pensum-pct").value) || 0;
      if (pct > 0) pensum[row.dataset.person] = pct;
    });
  }

  const arr = resolveEintraegeArray(editingEntryLocation);
  if (editingEntryId) {
    const e = arr.find((x) => x.id === editingEntryId);
    Object.assign(e, { titel, typ, start, ende });
    if (pensum) e.pensum = pensum; else delete e.pensum;
  } else {
    const neu = { id: uid(), titel, typ, start, ende };
    if (pensum) neu.pensum = pensum;
    arr.push(neu);
  }
  closeEntryDialog();
  renderAll();
  scheduleSync();
}

function deleteEntryDialog() {
  const arr = resolveEintraegeArray(editingEntryLocation);
  const idx = arr.findIndex((x) => x.id === editingEntryId);
  if (idx >= 0) arr.splice(idx, 1);
  closeEntryDialog();
  renderAll();
  scheduleSync();
}

// ---------- Wochenschema-Dialog ----------

let editingSchemaPersonKey = null;

function openSchemaDialog(personKey) {
  editingSchemaPersonKey = personKey;
  const person = personen.find((p) => p.key === personKey);
  document.getElementById("schemaDialogTitle").textContent = `Wochenschema: ${person ? person.name : ""}`;

  const schema = getSchema(personKey);
  const rowsEl = document.getElementById("schemaRows");
  rowsEl.innerHTML = WEEKDAY_LABELS.map((label, wd) => {
    const regel = schema.regeln.find((r) => r.wochentag === wd);
    const intervall = regel ? regel.intervall || 1 : 1;
    const anker = (regel && regel.anker) || nextOccurrenceIso(wd, new Date());
    return `<div class="schema-row" data-wd="${wd}">
      <label class="schema-day"><input type="checkbox" class="schema-check" ${regel ? "checked" : ""}> ${label}</label>
      <select class="schema-intervall">
        <option value="1" ${intervall === 1 ? "selected" : ""}>jede Woche</option>
        <option value="2" ${intervall === 2 ? "selected" : ""}>jede 2. Woche</option>
      </select>
      <input type="date" class="schema-anker" value="${anker}" style="display:${intervall === 2 ? "" : "none"}">
    </div>`;
  }).join("");

  // Anker-Datumsfeld nur einblenden, solange "jede 2. Woche" gewählt ist.
  rowsEl.querySelectorAll(".schema-row").forEach((row) => {
    const sel = row.querySelector(".schema-intervall");
    const anker = row.querySelector(".schema-anker");
    sel.addEventListener("change", () => { anker.style.display = sel.value === "2" ? "" : "none"; });
  });

  document.getElementById("schemaOverlay").classList.remove("hidden");
}

function closeSchemaDialog() {
  document.getElementById("schemaOverlay").classList.add("hidden");
  editingSchemaPersonKey = null;
}

function saveSchemaDialog() {
  const regeln = [];
  document.querySelectorAll("#schemaRows .schema-row").forEach((row) => {
    if (!row.querySelector(".schema-check").checked) return;
    const intervall = Number(row.querySelector(".schema-intervall").value);
    const anker = row.querySelector(".schema-anker").value;
    const regel = { wochentag: Number(row.dataset.wd), intervall };
    if (intervall === 2 && anker) regel.anker = anker;
    regeln.push(regel);
  });
  ensureSchema(editingSchemaPersonKey).regeln = regeln;
  closeSchemaDialog();
  renderAll();
  scheduleSync();
}

// ---------- Verschieben/Grösse ändern per Maus/Touch ----------

// Auf leerer Zeilenfläche (kein bestehender Balken/Meilenstein getroffen):
// Ziehen legt einen neuen BALKEN an (Start/Ende = Anfang/Ende der
// Ziehbewegung, auf Tage gerundet), ein einfacher Klick ohne Ziehen einen
// neuen MEILENSTEIN am angeklickten Tag -- beides öffnet danach den
// Bearbeiten-Dialog zur Titel-Eingabe/Kontrolle statt sofort zu speichern.
// Nur auf Zeilen mit data-loc (Mitarbeiter/Aufgabe, nicht die
// Projekt-Übersichtszeile). Ausnahme Mitarbeiter-Zeile: dort gibt es keine
// Meilensteine per Klick -- Ferien/Frei-Balken entstehen bewusst nur per
// Ziehen (siehe Hinweistext), ein einfacher Klick schaltet stattdessen die
// Anwesenheit für den angeklickten Tag um (toggleAttendance()).
const TRACK_DRAG_THRESHOLD_PX = 4;

function onRowsTrackPointerDown(e, track) {
  e.preventDefault();
  const loc = JSON.parse(track.dataset.loc);
  const rect = track.getBoundingClientRect();
  const startClientX = e.clientX;
  // Math.floor (nicht .round!): Tagesspalte d umfasst [d*DAY_WIDTH,
  // (d+1)*DAY_WIDTH) -- ein Klick irgendwo in dieser Spalte, auch in ihrer
  // Mitte, muss auf d landen, nicht erst ab deren rechter Hälfte auf d+1.
  const startDayIdx = clampDayIdx(xToDayIndex(e.clientX - rect.left));

  let previewEl = null;
  let dragged = false;

  const onMove = (ev) => {
    if (!dragged && Math.abs(ev.clientX - startClientX) < TRACK_DRAG_THRESHOLD_PX) return;
    dragged = true;
    const curDayIdx = clampDayIdx(xToDayIndex(ev.clientX - rect.left));
    const lo = Math.min(startDayIdx, curDayIdx);
    const hi = Math.max(startDayIdx, curDayIdx);
    if (!previewEl) {
      previewEl = document.createElement("div");
      previewEl.className = "tp-bar tp-bar-preview";
      track.appendChild(previewEl);
    }
    previewEl.style.left = dayToX(lo) + "px";
    previewEl.style.width = dayToX(hi + 1) - dayToX(lo) + "px";
  };

  const onUp = (ev) => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    if (previewEl) previewEl.remove();

    const curDayIdx = clampDayIdx(xToDayIndex(ev.clientX - rect.left));
    const lo = Math.min(startDayIdx, curDayIdx);
    const hi = Math.max(startDayIdx, curDayIdx);

    if (dragged) {
      openEntryDialog(loc, null, {
        typ: "balken",
        start: toISO(addDays(rangeStartDate, lo)),
        ende: toISO(addDays(rangeStartDate, hi))
      });
      return;
    }

    const clickIso = toISO(addDays(rangeStartDate, startDayIdx));
    if (loc.type === "mitarbeiter") {
      toggleAttendance(loc.key, clickIso);
      return;
    }
    openEntryDialog(loc, null, { typ: "meilenstein", start: clickIso });
  };

  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
}

function onRowsPointerDown(e) {
  const bar = e.target.closest(".tp-bar, .tp-milestone");
  if (!bar) {
    const track = e.target.closest(".tp-track[data-loc]");
    if (track) onRowsTrackPointerDown(e, track);
    return;
  }
  e.preventDefault();

  const loc = JSON.parse(bar.dataset.loc);
  const entryId = bar.dataset.entryId;
  const arr = resolveEintraegeArray(loc);
  const entry = arr.find((x) => x.id === entryId);
  if (!entry) return;

  const handleEl = e.target.closest("[data-handle]");
  const mode = entry.typ === "meilenstein" ? "move" : handleEl ? handleEl.dataset.handle : "move";
  // Verschoben wird nach dem TAG UNTER DEM CURSOR (Tag beim Anfassen gegen
  // Tag jetzt), nicht nach gerundeter Pixel-Differenz: mit Math.round() auf
  // der Differenz sprang ein Balken schon bei einer halben Tagesbreite um
  // einen ganzen Tag, obwohl der Cursor dieselbe Tagesspalte nie verlassen
  // hatte (gemessen: 6px bei 11.37px/Tag = ein Tag Sprung).
  const trackRect = bar.closest(".tp-track").getBoundingClientRect();
  const grabDayIdx = xToDayIndex(e.clientX - trackRect.left);
  const originalStart = entry.start;
  const originalEnde = entry.ende;
  const durationDays = daysBetween(parseISO(originalStart), parseISO(originalEnde));
  let moved = false;

  const onMove = (ev) => {
    const deltaDays = xToDayIndex(ev.clientX - trackRect.left) - grabDayIdx;
    if (deltaDays !== 0) moved = true;

    if (mode === "move") {
      const newStart = clampToRange(addDays(parseISO(originalStart), deltaDays));
      entry.start = toISO(newStart);
      entry.ende = entry.typ === "meilenstein" ? entry.start : toISO(addDays(newStart, durationDays));
    } else if (mode === "left") {
      let newStart = addDays(parseISO(originalStart), deltaDays);
      if (newStart > parseISO(originalEnde)) newStart = parseISO(originalEnde);
      entry.start = toISO(clampToRange(newStart));
    } else if (mode === "right") {
      let newEnde = addDays(parseISO(originalEnde), deltaDays);
      if (newEnde < parseISO(entry.start)) newEnde = parseISO(entry.start);
      entry.ende = toISO(clampToRange(newEnde));
    }

    // Derselbe Eintrag wird doppelt gerendert -- einmal in seiner
    // Aufgaben-Zeile, einmal (dieselben Daten) in der Projekt-
    // Übersichtszeile (siehe renderRows()). Ohne diesen querySelectorAll
    // würde beim Ziehen nur der angefasste Balken live folgen, während sein
    // Gegenstück in der Projektzeile bis zum Loslassen (renderAll()) auf der
    // alten Position stehen bliebe -- sichtbar "nach hinten verschoben".
    const sameEntryBars = document.querySelectorAll(
      `.tp-bar[data-entry-id="${entryId}"], .tp-milestone[data-entry-id="${entryId}"]`
    );
    if (entry.typ === "meilenstein") {
      const idx = dayIndexOf(entry.start);
      const x = Math.round((dayToX(idx) + dayToX(idx + 1)) / 2);
      sameEntryBars.forEach((el) => { el.style.left = x - 7 + "px"; });
    } else {
      const { left, width } = visibleBarRect(entry);
      sameEntryBars.forEach((el) => {
        el.style.left = left + "px";
        el.style.width = width + "px";
      });
    }
  };

  const onUp = () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    if (moved) {
      renderAll();
      scheduleSync();
    } else if (!handleEl) {
      openEntryDialog(loc, entryId);
    }
  };

  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
}

function onRowsClick(e) {
  const schemaBtn = e.target.closest('[data-action="edit-schema"]');
  if (schemaBtn) {
    openSchemaDialog(schemaBtn.dataset.person);
    return;
  }
  const toggleBtn = e.target.closest('[data-action="toggle-projekt"]');
  if (toggleBtn) {
    const proj = zeitplan.projekte.find((p) => p.id === toggleBtn.dataset.projekt);
    proj.aufgeklappt = !proj.aufgeklappt;
    renderAll();
    scheduleSync();
    return;
  }
  const addAufgabeBtn = e.target.closest('[data-action="add-aufgabe"]');
  if (addAufgabeBtn) {
    const titel = prompt("Titel der neuen Aufgabe:");
    if (!titel || !titel.trim()) return;
    const proj = zeitplan.projekte.find((p) => p.id === addAufgabeBtn.dataset.projekt);
    proj.aufgaben.push({ id: uid(), titel: titel.trim(), eintraege: [] });
    renderAll();
    scheduleSync();
    return;
  }
  const renameBtn = e.target.closest('[data-action="rename-aufgabe"]');
  if (renameBtn) {
    const proj = zeitplan.projekte.find((p) => p.id === renameBtn.dataset.projekt);
    const aufgabe = proj.aufgaben.find((a) => a.id === renameBtn.dataset.aufgabe);
    const neu = prompt("Titel der Aufgabe:", aufgabe.titel);
    if (neu && neu.trim()) {
      aufgabe.titel = neu.trim();
      renderAll();
      scheduleSync();
    }
    return;
  }
  const deleteAufgabeBtn = e.target.closest('[data-action="delete-aufgabe"]');
  if (deleteAufgabeBtn) {
    if (!confirm("Aufgabe wirklich löschen (inkl. aller Balken/Meilensteine)?")) return;
    const proj = zeitplan.projekte.find((p) => p.id === deleteAufgabeBtn.dataset.projekt);
    proj.aufgaben = proj.aufgaben.filter((a) => a.id !== deleteAufgabeBtn.dataset.aufgabe);
    renderAll();
    scheduleSync();
    return;
  }
  const deleteProjektBtn = e.target.closest('[data-action="delete-projekt"]');
  if (deleteProjektBtn) {
    if (!confirm("Projekt wirklich aus der Zeitplanung entfernen (inkl. aller Aufgaben)?")) return;
    zeitplan.projekte = zeitplan.projekte.filter((p) => p.id !== deleteProjektBtn.dataset.projekt);
    renderAll();
    scheduleSync();
    return;
  }
  const renameProjektBtn = e.target.closest('[data-action="rename-projekt"]');
  if (renameProjektBtn) {
    const proj = zeitplan.projekte.find((p) => p.id === renameProjektBtn.dataset.projekt);
    const neu = prompt("Projektname:", proj.titel);
    if (neu && neu.trim()) {
      proj.titel = neu.trim();
      renderAll();
      scheduleSync();
    }
    return;
  }
  const moveProjektBtn = e.target.closest('[data-action="move-projekt"]');
  if (moveProjektBtn) {
    const idx = zeitplan.projekte.findIndex((p) => p.id === moveProjektBtn.dataset.projekt);
    const dir = Number(moveProjektBtn.dataset.direction);
    const swapIdx = idx + dir;
    if (idx === -1 || swapIdx < 0 || swapIdx >= zeitplan.projekte.length) return;
    [zeitplan.projekte[idx], zeitplan.projekte[swapIdx]] = [zeitplan.projekte[swapIdx], zeitplan.projekte[idx]];
    renderAll();
    scheduleSync();
    return;
  }
  const freitextBtn = e.target.closest("#addProjektFreitextBtn");
  if (freitextBtn) {
    const input = document.getElementById("addProjektFreitext");
    addProjekt(input.value);
    return;
  }
}

// Projekt hinzufügen -- entweder per Auswahl aus der zentralen Liste oder
// frei benannt (z.B. für Vorhaben, die noch nicht in der offiziellen
// Projektliste stehen). Beide Wege landen in derselben Struktur; ein frei
// benanntes Projekt bekommt seine Farbe wie überall sonst per Namens-Hash
// (siehe projectColor()), unabhängig davon, ob der Name in der zentralen
// Liste vorkommt.
function addProjekt(titel) {
  const clean = (titel || "").trim();
  if (!clean) return;
  zeitplan.projekte.push({ id: uid(), titel: clean, aufgeklappt: true, aufgaben: [] });
  renderAll();
  scheduleSync();
}

function onRowsChange(e) {
  if (e.target.id === "addProjektSelect" && e.target.value) {
    addProjekt(e.target.value);
  }
}

function onRowsKeyDown(e) {
  if (e.target.id === "addProjektFreitext" && e.key === "Enter") {
    e.preventDefault();
    addProjekt(e.target.value);
  }
}

// ---------- Init ----------

// Zoom per Strg/Cmd+Scrollrad (bzw. Pinch-Geste am Trackpad -- die meldet
// sich im "wheel"-Event ebenfalls mit ctrlKey=true) -- normales Scrollen
// bzw. Umschalt+Scrollen bleibt dem Browser für das native seitliche
// Verschieben von .tp-scroll überlassen. Zoomt um den Tag unter dem
// Mauszeiger herum, statt immer um den linken Rand -- dafür wird
// scrollLeft danach so nachgeführt, dass derselbe Tag unter dem Zeiger
// bleibt.
function onScrollWheel(e) {
  if (!(e.ctrlKey || e.metaKey)) return;
  e.preventDefault();

  const scrollEl = document.getElementById("tpScroll");
  const rect = scrollEl.getBoundingClientRect();
  const cursorXInContent = e.clientX - rect.left + scrollEl.scrollLeft;
  const dayUnderCursor = (cursorXInContent - LABEL_WIDTH) / DAY_WIDTH;

  // Faktor skaliert mit der tatsächlichen Scroll-Staerke (e.deltaY), nicht
  // pauschal pro Event -- sonst loest ein Trackpad, das pro Wisch-Geste
  // viele kleine Events (deltaY ~3-5) statt einem grossen Mausrad-Klick
  // (deltaY ~100) feuert, bei jedem einzelnen davon den vollen Sprung aus
  // und katapultiert so sofort bis ans Zoom-Limit statt sanft zu zoomen.
  // 1.0014^100 ~= 1.15, das entspricht also einem klassischen
  // Mausrad-Klick weiterhin ca. 15% Zoom pro Notch.
  const factor = Math.pow(1.0014, -e.deltaY);
  const oldDayWidth = DAY_WIDTH;
  DAY_WIDTH = Math.max(DAY_WIDTH_MIN, Math.min(DAY_WIDTH_MAX, DAY_WIDTH * factor));
  if (DAY_WIDTH === oldDayWidth) return;

  renderAll();

  const newCursorXInContent = LABEL_WIDTH + dayUnderCursor * DAY_WIDTH;
  scrollEl.scrollLeft += newCursorXInContent - cursorXInContent;
}

function init() {
  initSettingsUI({
    checkRelPath: pingRelPath,
    ensureFolderFn: ensureZeitplanungFolder,
    onSaved: () => { refreshZeitplan(); refreshAppData(); }
  });

  document.getElementById("tpRows").addEventListener("pointerdown", onRowsPointerDown);
  document.getElementById("tpRows").addEventListener("click", onRowsClick);
  document.getElementById("tpRows").addEventListener("change", onRowsChange);
  document.getElementById("tpRows").addEventListener("keydown", onRowsKeyDown);
  document.getElementById("tpScroll").addEventListener("wheel", onScrollWheel, { passive: false });

  document.getElementById("closeEntryDialog").addEventListener("click", closeEntryDialog);
  document.getElementById("cancelEntryBtn").addEventListener("click", closeEntryDialog);
  document.getElementById("saveEntryBtn").addEventListener("click", saveEntryDialog);
  document.getElementById("deleteEntryBtn").addEventListener("click", deleteEntryDialog);
  document.getElementById("entryTyp").addEventListener("change", () => { applyEntryTypVisibility(); updateEntryHoursPreview(); });
  document.getElementById("entryStart").addEventListener("input", updateEntryHoursPreview);
  document.getElementById("entryEnde").addEventListener("input", updateEntryHoursPreview);
  document.getElementById("entryPensumRows").addEventListener("input", updateEntryHoursPreview);
  document.getElementById("refreshBtn").addEventListener("click", refreshZeitplan);

  document.getElementById("closeSchemaDialog").addEventListener("click", closeSchemaDialog);
  document.getElementById("cancelSchemaBtn").addEventListener("click", closeSchemaDialog);
  document.getElementById("saveSchemaBtn").addEventListener("click", saveSchemaDialog);

  document.getElementById("helpBtn").addEventListener("click", () => document.getElementById("helpOverlay").classList.remove("hidden"));
  document.getElementById("closeHelp").addEventListener("click", () => document.getElementById("helpOverlay").classList.add("hidden"));

  window.addEventListener("online", refreshZeitplan);
  window.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") { refreshZeitplan(); refreshAppData(); }
  });
  setInterval(refreshAppData, 60000);

  refreshAppData();
  if (isConfigured()) refreshZeitplan();
  else renderAll();

  registerServiceWorkerWithAutoUpdate();
}

document.addEventListener("DOMContentLoaded", init);
