/* ============================================================
   Zeitplanung — horizontaler Zeitbalken (Gantt-artig), Fenster immer
   "heute .. heute + 2 Jahre" (rollend, nicht ein festes Kalenderjahr).

   Zeilen von oben nach unten:
   - Mitarbeitende (aus der zentralen config.json, siehe shared/common.js) --
     hier werden Ferien/Frei eingetragen (immer grau dargestellt). Ferien
     erscheinen NUR in der Zeile der betreffenden Person -- die früheren
     zeilenübergreifenden Ferienstreifen sind weg, sie verdeckten die
     Projektbalken, ohne etwas zu sagen, was nicht auch in der
     Personenzeile steht.
   - Projekte (aus derselben zentralen config.json) -- aufklappbar. Balken
     (Start+Ende) und Termine/Meilensteine (ein Datum, als Raute) liegen
     DIREKT im Projekt (projekte[].eintraege) und werden automatisch auf so
     wenige Spuren verteilt, dass sich nichts überdeckt. Eine Ebene
     "Aufgabe" gibt es seit Dezember 2026 nicht mehr -- alte Dateien werden
     beim Laden migriert, siehe migriereZeitplan().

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
// Feste Palette: die Farbe eines Projekts wird beim Anlegen der Reihe nach
// vergeben und IM PROJEKT gespeichert (Feld "farbe"). Vorher kam sie aus
// einem Namens-Hash -- dabei bekamen zwei Projekte leicht fast dieselbe
// Farbe, und ein Umbenennen färbte das Projekt um.
const PROJECT_COLOR_PALETTE = ["#C97960", "#8F9A85", "#4F7089", "#8C8171", "#626F68", "#7A95A6"];
const VACATION_COLOR = "#B7AFA0";

const DAY_MS = 86400000;
let DAY_WIDTH = 8; // px pro Tag -- veränderlich, siehe Zoom (onScrollWheel())
const DAY_WIDTH_MIN = 1.2; // "2 J" am Stück braucht sehr schmale Tage
const DAY_WIDTH_MAX = 32;
// Die drei Stufen der Anwesenheitsdarstellung (und damit auch der
// Tages-Kopfzeile), umgeschaltet nach der Tagesbreite:
//   Stufe 1 (< 10px)  eine Zelle pro Woche
//   Stufe 2 (10-24px) jeder Tag ein Feld, ohne Zahl, Kopfzeile mit Initialen
//   Stufe 3 (>= 24px) zusätzlich die Zahl im Feld, Kopfzeile Wochentag+Datum
const ANWESENHEIT_TAGE_MIN_WIDTH = 10;
const ANWESENHEIT_DETAIL_MIN_WIDTH = 24;
const DAY_GRID_MIN_WIDTH = 10; // ab dieser Tagesbreite wird auch das Tagesraster gezeichnet
const LABEL_WIDTH = 200; // px, sticky linke Spalte

// Feste Zoomstufen der Werkzeugleiste: so viele Tage sollen nebeneinander
// ins Fenster passen. Cmd + Scrollrad zoomt daneben weiterhin stufenlos.
const ZOOM_STUFEN = [
  { label: "6 Wo", tage: 42 },
  { label: "3 Mt", tage: 92 },
  { label: "6 Mt", tage: 183 },
  { label: "12 Mt", tage: 365 },
  { label: "2 J", tage: 730 }
];

// Jedem Projekt ohne eigene Farbe die nächste noch freie aus der Palette
// geben (läuft beim Laden, siehe migriereZeitplan()).
function weiseProjektfarbenZu(projekte) {
  const benutzt = new Set(projekte.map((p) => p.farbe).filter(Boolean));
  projekte.forEach((proj, i) => {
    if (proj.farbe) return;
    proj.farbe = PROJECT_COLOR_PALETTE.find((c) => !benutzt.has(c)) ||
      PROJECT_COLOR_PALETTE[i % PROJECT_COLOR_PALETTE.length];
    benutzt.add(proj.farbe);
  });
}
function projectColor(proj) {
  return (proj && proj.farbe) || PROJECT_COLOR_PALETTE[0];
}
// Aufeinanderfolgende Balken desselben Projekts wechseln leicht in der
// Tönung, damit die Grenze zwischen zwei Phasen sichtbar bleibt.
function mischeMitWeiss(hex, anteil) {
  const n = parseInt(hex.slice(1), 16);
  const kanal = (v) => Math.round(v + (255 - v) * anteil);
  return `rgb(${kanal((n >> 16) & 255)}, ${kanal((n >> 8) & 255)}, ${kanal(n & 255)})`;
}
function balkenFarbe(basis, folge) {
  return folge % 2 === 0 ? basis : mischeMitWeiss(basis, 0.18);
}

function blankZeitplan() {
  return {
    mitarbeiterEintraege: {}, // { [personKey]: [{id,titel,start,ende}] }
    // { [personKey]: {regeln:[{wochentag(0=Mo..6=So),intervall(1|2),anker?}],
    //                  ausnahmen:[isoDate,...] (Schema-Tage, die NICHT gelten),
    //                  zusatz:[isoDate,...] (einzelne Tage AUSSERHALB des Schemas, die zusätzlich gelten)} }
    mitarbeiterSchema: {},
    // [{id,titel,aufgeklappt,eintraege:[{id,typ,titel,start,ende,pensum?:{personKey:prozent},gruppe?}]}]
    // pensum nur bei Projekt-Einträgen (nicht bei Mitarbeiter-/Ferien-Balken), siehe totalEntryHours().
    // gruppe = Name der FRÜHEREN Aufgabe, nur aufbewahrt, nicht angezeigt.
    projekte: [],
    updatedAt: null,
    updatedBy: null
  };
}

// Auch der lokale Zwischenspeicher kann noch im alten Format liegen (er ist
// beim Start und offline der Ausgangsstand) -- deshalb läuft die Migration
// über JEDEN geladenen Stand, nicht nur über die Datei von Nextcloud.
let zeitplan = migriereZeitplan(loadJSON(LS_KEYS.cache, blankZeitplan()));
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
// Das Fenster reicht von einem JAHR VOR heute bis zwei Jahre danach, jeweils
// an Montagen ausgerichtet (52 Wochen vor dem Montag der aktuellen Woche bis
// 730 Tage danach): damit fallen Wochenlinien und Tagesraster immer
// zusammen. Geladen wird trotzdem bei heute (siehe zeigeHeute()) -- die
// Vergangenheit liegt links davon, man scrollt nur hin, wenn man sie
// braucht.
const TAGE_RUECKBLICK = 364; // 52 Wochen
const TAGE_VORAUS = 730;
function computeRange() {
  const now = new Date();
  const montagDieserWoche = startOfWeek(new Date(now.getFullYear(), now.getMonth(), now.getDate()));
  rangeStartDate = addDays(montagDieserWoche, -TAGE_RUECKBLICK);
  rangeEndDate = addDays(montagDieserWoche, TAGE_VORAUS);
  totalDays = TAGE_RUECKBLICK + TAGE_VORAUS + 1;
  totalWidth = dayToX(totalDays);
}
// Montag als Wochenbeginn (wie im Zeiterfassungs-Dashboard).
function startOfWeek(d) {
  const diff = (d.getDay() + 6) % 7;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - diff);
}
// Kalenderwoche nach ISO 8601 (Woche 1 ist die mit dem ersten Donnerstag).
function kalenderwoche(d) {
  const t = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  t.setDate(t.getDate() + 3 - ((t.getDay() + 6) % 7)); // Donnerstag dieser Woche
  const jahresStart = new Date(t.getFullYear(), 0, 4);
  return 1 + Math.round((daysBetween(startOfWeek(jahresStart), startOfWeek(t))) / 7);
}

// 0=Montag..6=Sonntag (dieselbe Zählweise wie startOfWeek()), passend zu
// den Wochenschema-Regeln (mitarbeiterSchema).
function weekdayIndexMonday(d) {
  return (d.getDay() + 6) % 7;
}
// Tagesindex von HEUTE -- bewusst ohne Uhrzeit: daysBetween() rundet, mit
// der laufenden Uhrzeit landete "heute" ab Mittag auf morgen.
function heuteIndex() {
  const jetzt = new Date();
  return daysBetween(rangeStartDate, new Date(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate()));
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

function isWeekendDate(date) {
  const dow = date.getDay();
  return dow === 0 || dow === 6;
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

// Optionales Stundenbudget eines Balkens (ganze Stunden). Fehlt das Feld,
// verhält sich alles wie bisher. Termine haben kein Budget.
function entryBudget(entry) {
  const b = Number(entry && entry.budget);
  return entry && entry.typ !== "meilenstein" && b > 0 ? Math.round(b) : 0;
}
// "53 h" bzw. "53 / 80 h", sobald ein Budget gesetzt ist.
function stundenText(geplant, budget) {
  return budget ? `${geplant} / ${budget} h` : `${geplant} h`;
}

// Gesamtstunden eines Balkens/Meilensteins über alle zugewiesenen Personen,
// auf ganze Stunden gerundet (siehe Todo: "+/-1h gerundet").
function totalEntryHours(entry) {
  const pensum = entry.pensum || {};
  const sum = Object.entries(pensum).reduce((acc, [key, pct]) => acc + personHoursForEntry(entry, key, pct), 0);
  return Math.round(sum);
}

// Summe aller einer Person an einem Tag zugewiesenen Pensum-Prozente, über
// alle Projekte hinweg (mehrere sich überschneidende Balken zählen
// zusammen).
function bookedPensumPercent(personKey, iso) {
  let sum = 0;
  zeitplan.projekte.forEach((proj) => {
    (proj.eintraege || []).forEach((entry) => {
      const pct = entry.pensum && entry.pensum[personKey];
      if (!pct) return;
      const ende = entry.ende || entry.start;
      if (iso >= entry.start && iso <= ende) sum += pct;
    });
  });
  return sum;
}

// Was ist das für ein Tag? Eine Antwort für die ganze Darstellung der
// Mitarbeiter-Zeile (siehe anwesenheitHtml()) -- dieselbe Logik wie
// isAttendanceDay(), aber mit Begründung statt nur ja/nein:
//   "ferien"     durch einen Ferien/Frei-Balken abgedeckt
//   "ausnahme"   Schema-Tag, an dem die Person ausnahmsweise fehlt
//   "anwesend"   Anwesenheitstag (gebucht = verplantes Pensum in %)
//   "ueber"      Anwesenheitstag mit mehr als 100% verplant
//   "wochenende" kein Arbeitstag, aber Samstag/Sonntag
//   "frei"       kein Arbeitstag unter der Woche
function tagInfo(personKey, iso) {
  const schema = getSchema(personKey);
  const date = parseISO(iso);
  if (isVacationCovered(personKey, iso)) return { art: "ferien" };
  const patternMatch = schema.regeln.some((r) => matchesRegel(r, date));
  if (patternMatch && (schema.ausnahmen || []).includes(iso)) return { art: "ausnahme" };
  const istZusatz = (schema.zusatz || []).includes(iso);
  if (patternMatch || istZusatz) {
    const gebucht = Math.round(bookedPensumPercent(personKey, iso));
    return { art: gebucht > 100 ? "ueber" : "anwesend", gebucht, zusatz: istZusatz };
  }
  return { art: isWeekendDate(date) ? "wochenende" : "frei" };
}

// Wochenschema in Kurzform unter dem Namen, z.B. "Mo Di · Fr 14-tägl."
function schemaKurzform(personKey) {
  const regeln = getSchema(personKey).regeln || [];
  const tage = (intervall) => regeln
    .filter((r) => (r.intervall || 1) === intervall)
    .sort((a, b) => a.wochentag - b.wochentag)
    .map((r) => WEEKDAY_LABELS[r.wochentag]);
  const jede = tage(1);
  const zwei = tage(2);
  const teile = [];
  if (jede.length) teile.push(jede.join(" "));
  if (zwei.length) teile.push(`${zwei.join(" ")} 14-tägl.`);
  return teile.join(" · ");
}

// ---------- Migration: Aufgaben-Ebene -> Einträge direkt im Projekt -----
//
// Bis Dezember 2026 lagen Balken/Termine unter projekte[].aufgaben[].eintraege[].
// Die Aufgabe war fast immer nur eine Wiederholung des Eintragstitels und
// kostete eine eigene Zeile. Neu liegen die Einträge direkt im Projekt.
//
// Die Migration läuft beim LADEN (nicht als einmaliger Lauf von aussen) und
// ist idempotent: ein bereits migrierter Stand wird nicht nochmals
// angefasst, und schreibt eine noch offene alte Fassung die Datei im alten
// Format zurück, wird sie beim nächsten Laden einfach wieder migriert.
function migriereZeitplan(data) {
  if (!data || !Array.isArray(data.projekte)) return data;
  data.projekte.forEach((proj) => {
    if (!Array.isArray(proj.eintraege)) proj.eintraege = [];
    const schonDa = new Set(proj.eintraege.map((e) => e.id));
    (proj.aufgaben || []).forEach((aufgabe) => {
      (aufgabe.eintraege || []).forEach((entry) => {
        if (schonDa.has(entry.id)) return;
        schonDa.add(entry.id);
        // Der Aufgabenname geht nicht verloren, sondern bleibt unsichtbar am
        // Eintrag stehen -- bei einigen Aufgaben ("Termine", "Team") gruppiert
        // er Einträge, die sonst nichts verbindet.
        if (aufgabe.titel && !entry.gruppe) entry.gruppe = aufgabe.titel;
        proj.eintraege.push(entry);
      });
    });
    // Leeres Feld bewusst BEHALTEN statt löschen: ein noch offener Tab mit
    // der alten Fassung ruft proj.aufgaben.forEach() auf und stürzt ohne
    // das Feld ab. Er zeigt dann zwar keine Einträge mehr an, schreibt beim
    // Speichern aber proj.eintraege unverändert mit (er stringifyt das ganze
    // geladene Objekt) -- es geht also nichts verloren, bis das Auto-Update
    // überall durch ist.
    proj.aufgaben = [];
  });
  weiseProjektfarbenZu(data.projekte);
  uebernimmTitelBudgets(data);
  return data;
}

// Stundenangabe am ENDE des Titels in Klammern, z.B. "Vorprojekt (ca. 80h)",
// "Baueingabe (25)", "Ausschreibung (offeriert 40h)". Bewusst eng gefasst:
// "(abzuklären)" oder "(3-4 Mt.)" passen NICHT und bleiben unangetastet.
const BUDGET_IM_TITEL = /^(.*?)\s*\(\s*(?:ca\.?|rund|offeriert|budget)?\s*(\d{1,4})\s*(h|std\.?|stunden)?\s*\)\s*$/i;

// Liefert {titel, budget}, wenn aus dem Titel eines Balkens ein Budget
// herausgelöst werden kann -- sonst null.
function budgetAusTitel(entry) {
  if (!entry || entry.typ === "meilenstein" || entry.budget) return null;
  const treffer = BUDGET_IM_TITEL.exec(entry.titel || "");
  if (!treffer) return null;
  const [, rest, zahl, einheit] = treffer;
  const stunden = Number(zahl);
  // Ohne ausgeschriebene Einheit nur kleine Zahlen: "(2026)" ist eine
  // Jahrzahl, kein Budget.
  if (!stunden || (!einheit && stunden > 1000)) return null;
  if (!rest.trim()) return null; // der Titel darf nicht leer werden
  return { titel: rest.trim(), budget: stunden };
}

// EINMALIGE Übernahme der von Hand in die Titel geschriebenen Budgets ins
// Feld `budget` (Dezember 2026, vom Nutzer so entschieden). Danach merkt
// sich die Datei das in `budgetsAusTitelnUebernommen` -- was jemand später
// selbst in einen Titel schreibt, bleibt damit stehen.
function uebernimmTitelBudgets(data) {
  if (data.budgetsAusTitelnUebernommen) return;
  data.projekte.forEach((proj) => {
    (proj.eintraege || []).forEach((entry) => {
      const treffer = budgetAusTitel(entry);
      if (!treffer) return;
      entry.titel = treffer.titel;
      entry.budget = treffer.budget;
    });
  });
  data.budgetsAusTitelnUebernommen = true;
}

function hatTitelBudgets(data) {
  if (!data || data.budgetsAusTitelnUebernommen || !Array.isArray(data.projekte)) return false;
  return data.projekte.some((p) =>
    [...(p.eintraege || []), ...(p.aufgaben || []).flatMap((a) => a.eintraege || [])].some(budgetAusTitel)
  );
}

function istAltesFormat(data) {
  return !!(data && Array.isArray(data.projekte) && data.projekte.some((p) => Array.isArray(p.aufgaben) && p.aufgaben.length));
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
  return text.trim() ? { data: JSON.parse(text), text } : null;
}

// Einmalige Sicherungskopie, bevor zum ersten Mal im neuen Format
// gespeichert wird -- unverändert, Byte für Byte so wie sie auf Nextcloud
// lag. Scheitert sie, läuft die Migration trotzdem weiter (Nextcloud hat
// zusätzlich seine eigene Versionierung).
const ZEITPLANUNG_BACKUP_PREFIX = "zeitplanung_vor-umbau_";
async function sichereVorMigration(rohtext) {
  const name = `${ZEITPLANUNG_BACKUP_PREFIX}${toISO(new Date())}.json`;
  const relPath = davPath([...zeitplanungSegments(), name].join("/"));
  try {
    const da = await proxyFetch(relPath, { method: "GET", headers: authHeader() });
    if (da.ok) return; // heute schon gesichert
    await proxyFetch(relPath, {
      method: "PUT",
      headers: { ...authHeader(), "Content-Type": "application/json" },
      body: rohtext
    });
    console.info("Sicherungskopie vor der Migration angelegt:", name);
  } catch (err) {
    console.warn("Sicherungskopie vor der Migration fehlgeschlagen:", err);
  }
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
    const datei = await fetchZeitplanFile();
    if (datei) {
      if (istAltesFormat(datei.data) || hatTitelBudgets(datei.data)) await sichereVorMigration(datei.text);
      zeitplan = migriereZeitplan(datei.data);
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
  if (!proj.eintraege) proj.eintraege = [];
  return proj.eintraege;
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

// Wochenspalten: eine dünne Kopfzeile mit der Kalenderwoche als Zahl, plus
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
      const label = kalenderwoche(monday);
      return `<div class="tp-week-tick" style="left:${x}px"><span class="tp-week-label">${label}</span></div>`;
    })
    .join("");
  return weeks;
}

function anwesenheitStufe() {
  if (DAY_WIDTH < ANWESENHEIT_TAGE_MIN_WIDTH) return 1;
  return DAY_WIDTH < ANWESENHEIT_DETAIL_MIN_WIDTH ? 2 : 3;
}

// Dritte, feinste Kopfzeile: in Stufe 2 nur die Initiale des Wochentags, in
// Stufe 3 Wochentag und Datum. In Stufe 1 (Wochen) bleibt sie weg -- dort
// wären die Zahlen ohnehin nicht lesbar.
function renderDayHeader() {
  const track = document.getElementById("tpDayTrack");
  const stufe = anwesenheitStufe();
  track.style.display = stufe >= 2 ? "" : "none";
  if (stufe < 2) {
    track.innerHTML = "";
    return;
  }
  track.style.width = totalWidth + "px";
  track.style.height = stufe === 3 ? "26px" : "14px";
  let html = "";
  for (let d = 0; d < totalDays; d++) {
    const date = addDays(rangeStartDate, d);
    const wd = WEEKDAY_LABELS[weekdayIndexMonday(date)];
    const links = dayToX(d);
    const inhalt = stufe === 3 ? `${wd}<br>${date.getDate()}.` : wd.slice(0, 1);
    html += `<div class="tp-day-tick${isWeekendDate(date) ? " tp-day-tick-we" : ""}" style="left:${links}px; width:${dayToX(d + 1) - links}px;">${inhalt}</div>`;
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

// ---------- Spuren (automatisches Stapeln im Projekttopf) ----------

const BAR_LANE_H = 28;   // Höhe einer Balkenspur (Balken 22px + Luft)
const MS_LANE_H = 20;    // Höhe einer Termin-Spur (Raute 14px + Luft)
const DRAW_LANE_H = 16;  // immer freie Spur unten zum Zeichnen
const ROW_MIN_H = 34;
const MS_DIAMOND = 14;

// Stabile Reihenfolge: nach Start, bei Gleichstand nach id -- damit die
// Spuren beim Bearbeiten nicht unnötig springen.
function sortiereStabil(liste) {
  return liste.slice().sort((a, b) =>
    a.start < b.start ? -1 : a.start > b.start ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  );
}

// Textbreite für die Kollision von Termin-Beschriftungen. Gemessen mit der
// echten Schrift der Seite; solange der Webfont noch lädt, ist das eine
// Schätzung (init() rendert nach document.fonts.ready nochmals).
let messCtx = null;
function textBreite(text, cssFont) {
  if (!messCtx) messCtx = document.createElement("canvas").getContext("2d");
  messCtx.font = cssFont;
  return messCtx.measureText(text || "").width;
}
function labelFont() {
  return `11px ${getComputedStyle(document.body).fontFamily || "sans-serif"}`;
}

// Balken: nach Start sortiert, dann jeweils in die erste Spur, in der nichts
// überlappt -- aufeinanderfolgende Phasen landen dadurch hintereinander auf
// EINER Spur, nur zeitlich Überlappendes weicht nach unten aus.
// Termine: eigene, schmalere Spuren UNTER den Balken, wobei für die
// Kollision die Raute samt Beschriftung zählt (zwei nahe Termine kommen
// also untereinander statt übereinander).
function layoutProjekt(proj) {
  const eintraege = proj.eintraege || [];

  const balkenSpuren = [];
  const balken = [];
  sortiereStabil(eintraege.filter((e) => e.typ !== "meilenstein")).forEach((entry, i) => {
    const von = dayIndexOf(entry.start);
    const bis = Math.max(von, dayIndexOf(entry.ende || entry.start));
    let spur = balkenSpuren.findIndex((s) => s.bis < von);
    if (spur < 0) spur = balkenSpuren.push({ bis }) - 1;
    balkenSpuren[spur].bis = bis;
    // Platz bis zum nächsten Balken derselben Spur: wird erst gesetzt, wenn
    // dieser nächste feststeht (die Liste ist nach Start sortiert).
    if (balkenSpuren[spur].letzter) balkenSpuren[spur].letzter.platzRechts = dayToX(von) - dayToX(balkenSpuren[spur].letzterBis + 1);
    const eintragSpur = { entry, spur, folge: i, platzRechts: Infinity };
    balkenSpuren[spur].letzter = eintragSpur;
    balkenSpuren[spur].letzterBis = bis;
    balken.push(eintragSpur);
  });

  const font = labelFont();
  const terminSpuren = [];
  const termine = [];
  sortiereStabil(eintraege.filter((e) => e.typ === "meilenstein")).forEach((entry) => {
    const mitte = meilensteinMitteX(entry);
    const vonPx = mitte - MS_DIAMOND;
    const bisPx = mitte + MS_DIAMOND + textBreite(entry.titel, font);
    let spur = terminSpuren.findIndex((s) => s.bis < vonPx);
    if (spur < 0) spur = terminSpuren.push({ bis: bisPx }) - 1;
    terminSpuren[spur].bis = bisPx;
    termine.push({ entry, spur });
  });

  const balkenHoehe = balkenSpuren.length * BAR_LANE_H;
  const hoehe = Math.max(ROW_MIN_H, balkenHoehe + terminSpuren.length * MS_LANE_H + DRAW_LANE_H);
  return { balken, termine, balkenHoehe, hoehe, zeichenTop: hoehe - DRAW_LANE_H };
}

// dateToX() liefert die LINKE Kante der Tagesspalte -- die Raute soll aber
// in deren Mitte sitzen, nicht an der Kante kleben.
function meilensteinMitteX(entry) {
  const idx = dayIndexOf(entry.start);
  return Math.round((dayToX(idx) + dayToX(idx + 1)) / 2);
}

// Soviele ganze WÖRTER wie passen, plus "…" -- ein Titel wird nicht mehr
// mitten im Wort abgeschnitten, wenn es sich vermeiden lässt.
function kuerzeAufWortgrenze(titel, maxBreite, font) {
  const woerter = (titel || "").split(" ");
  let text = "";
  for (const w of woerter) {
    const versuch = text ? `${text} ${w}` : w;
    if (textBreite(versuch + " …", font) > maxBreite) break;
    text = versuch;
  }
  return text ? `${text} …` : "";
}

// opt: {top, kompakt, platzRechts} -- top ist die Spur innerhalb der Zeile,
// kompakt gilt für das zugeklappte Projekt (flacher, ohne Beschriftungen),
// platzRechts ist der freie Platz bis zum nächsten Balken derselben Spur.
function renderEntryHtml(entry, loc, color, opt = {}) {
  const top = opt.top || 0;
  const locAttr = escapeHtml(JSON.stringify(loc));
  const titleAttr = escapeHtml(entry.titel || "");
  const hours = totalEntryHours(entry);
  // Ferien/Frei: schraffiert statt flächig grau, einmal beschriftet -- in
  // der Personenzeile ist das die einzige Stelle, an der Ferien auftauchen.
  const ferienKlasse = loc.type === "mitarbeiter" && isFreiTitle(entry.titel) ? " tp-bar-ferien" : "";
  if (entry.typ === "meilenstein") {
    const x = dateToX(entry.start);
    if (x < 0 || x > totalWidth) return ""; // ausserhalb des sichtbaren Fensters
    const center = meilensteinMitteX(entry);
    const groesse = opt.kompakt ? 10 : MS_DIAMOND;
    const raute = `<div class="tp-milestone" style="left:${center - groesse / 2}px; top:${top}px; width:${groesse}px; height:${groesse}px; background:${color};" data-entry-id="${entry.id}" data-loc='${locAttr}' title="${titleAttr}">
        ${opt.kompakt ? "" : `<span class="tp-milestone-day">${parseISO(entry.start).getDate()}</span>`}
      </div>`;
    if (opt.kompakt) return raute;
    return raute + `<div class="tp-milestone-label" style="left:${center + MS_DIAMOND}px; top:${top}px;">${titleAttr}</div>`;
  }
  const { left, width, offscreen } = visibleBarRect(entry);
  if (offscreen) return "";
  if (opt.kompakt) {
    return `<div class="tp-bar tp-bar-kompakt" style="left:${left}px; width:${width}px; top:${top}px; height:14px; background:${color};" data-entry-id="${entry.id}" data-loc='${locAttr}' title="${titleAttr}"></div>`;
  }

  // Stunden und Titel teilen sich die Balkenbreite. Passt der Titel nicht
  // hinein, steht er rechts neben dem Balken -- sofern dort Platz ist,
  // sonst bleibt nur der Tooltip (title-Attribut).
  const font = labelFont();
  const budget = entryBudget(entry);
  const stunden = hours || budget ? stundenText(hours, budget) : "";
  const stundenBreite = stunden ? textBreite(stunden, font) + 10 : 0;
  const ueberzogen = budget && hours > budget;
  const platzInnen = width - 14 - (stundenBreite <= width - 40 ? stundenBreite : 0);
  const vollBreite = textBreite(entry.titel, font);
  let innenText = "";
  let aussenHtml = "";
  if (vollBreite <= platzInnen) innenText = titleAttr;
  else if ((opt.platzRechts || 0) >= vollBreite + 12) {
    aussenHtml = `<div class="tp-bar-aussen-label" style="left:${left + width + 6}px; top:${top}px;">${titleAttr}</div>`;
  } else {
    // Passt nicht einmal ein ganzes Wort, bleibt die harte Kürzung per CSS
    // ("…" am Ende) -- immer noch besser als gar keine Beschriftung.
    const gekuerzt = kuerzeAufWortgrenze(entry.titel, platzInnen, font);
    innenText = gekuerzt ? escapeHtml(gekuerzt) : titleAttr;
  }
  const stundenHtml = stunden && stundenBreite <= width - 40
    ? `<span class="tp-bar-hours${ueberzogen ? " tp-ueber-budget" : ""}">${stunden}</span>` : "";
  return `<div class="tp-bar${ferienKlasse}" style="left:${left}px; width:${width}px; top:${top}px; height:22px; background:${color};" data-entry-id="${entry.id}" data-loc='${locAttr}' title="${titleAttr}">
    <span class="tp-bar-handle" data-handle="left"></span>
    <span class="tp-bar-label">${innenText}</span>
    ${stundenHtml}
    <span class="tp-bar-handle" data-handle="right"></span>
  </div>${aussenHtml}`;
}

// trackLoc (Mitarbeiter-/Projektzeile) macht die leere Fläche der Zeile
// interaktiv -- Klick erzeugt einen Termin, Ziehen einen Balken, siehe
// onRowsPointerDown(). zeichenTop markiert die immer freie unterste Spur.
function renderRowHtml({ labelHtml, trackLoc, items, cls, bgHtml, hoehe, zeichenTop }) {
  const zeichenSpur = zeichenTop == null ? "" : `<div class="tp-draw-lane" style="top:${zeichenTop}px; height:${DRAW_LANE_H}px;"></div>`;
  const trackHtml = (bgHtml || "") + zeichenSpur +
    items.map(({ entry, loc, color, opt }) => renderEntryHtml(entry, loc, color, opt)).join("");
  const locAttr = trackLoc ? ` data-loc='${escapeHtml(JSON.stringify(trackLoc))}'` : "";
  const hoeheStil = hoehe ? `height:${hoehe}px;` : "";
  return `<div class="tp-row${cls ? " " + cls : ""}" style="${hoeheStil}">
    <div class="tp-label-cell">${labelHtml}</div>
    <div class="tp-track"${locAttr} style="width:${totalWidth}px;${hoeheStil}">${trackHtml}</div>
  </div>`;
}

// Anwesenheit in der Mitarbeiter-Zeile, HINTER den Ferienbalken derselben
// Zeile (daher als bgHtml, siehe renderRowHtml()). Statt grüner Abstufungen
// ist jeder Tag ein Feld, dessen Füllung von unten dem verplanten Pensum
// entspricht (auf 100% gedeckelt). Ferientage bleiben leer -- dort liegt
// ohnehin der schraffierte Ferienbalken mit seiner Beschriftung, ein
// zweites Mal schraffieren wäre doppelt.
const ATT_TOP = 5;
const ATT_H = 22;
const ATT_WOCHE_H = 14; // Zelle in Stufe 1, darunter die Wochentagspunkte

function tagTooltip(date, info) {
  const datum = `${WEEKDAY_LABELS[weekdayIndexMonday(date)]} ${date.getDate()}.${date.getMonth() + 1}.`;
  if (info.art === "ausnahme") return `${datum}: Ausnahme, nicht da`;
  const frei = ((100 - info.gebucht) / 100) * STUNDEN_PRO_TAG;
  const rest = frei < 0 ? `${chNumber(-frei)} h über` : `${chNumber(frei)} h frei`;
  return `${datum}: ${info.gebucht} % verplant, ${rest}${info.zusatz ? " · Zusatztag" : ""}`;
}

function tagFeldHtml(personKey, d, stufe) {
  const date = addDays(rangeStartDate, d);
  const info = tagInfo(personKey, toISO(date));
  if (info.art === "ferien" || info.art === "frei") return "";
  const links = dayToX(d);
  const breite = dayToX(d + 1) - links;
  if (breite < 2) return "";
  const stil = `left:${links + 1}px; width:${Math.max(1, breite - 2)}px; top:${ATT_TOP}px; height:${ATT_H}px;`;
  if (info.art === "wochenende") return `<div class="tp-tag tp-tag-wochenende" style="${stil}"></div>`;
  if (info.art === "ausnahme") {
    return `<div class="tp-tag tp-tag-ausnahme" style="${stil}" title="${escapeHtml(tagTooltip(date, info))}"></div>`;
  }
  const fuellung = Math.min(100, Math.max(0, info.gebucht));
  // Ein unverplanter Tag bleibt bewusst zahlenfrei -- eine "0" in jedem
  // freien Feld wäre nur Rauschen, das helle Feld sagt dasselbe.
  const zahl = stufe === 3 && breite >= 18 && info.gebucht ? `<span class="tp-tag-zahl">${info.gebucht}</span>` : "";
  const punkt = info.zusatz && breite >= 8 ? `<span class="tp-tag-zusatz"></span>` : "";
  return `<div class="tp-tag${info.art === "ueber" ? " tp-tag-ueber" : ""}" style="${stil}" title="${escapeHtml(tagTooltip(date, info))}">
    <span class="tp-tag-fuell" style="height:${fuellung}%;"></span>${zahl}${punkt}</div>`;
}

// Stufe 1: eine Zelle je Person und Woche. Zahl/Füllung zeigen das
// durchschnittlich verplante Pensum über die ANWESENHEITSTAGE dieser Woche,
// darunter steht ein Punkt je Wochentag -- so sieht man das Schema (z.B. Fr
// 14-täglich) schon in der Übersicht.
function wochenFeldHtml(personKey, startIdx) {
  const tage = [];
  for (let i = 0; i < 7 && startIdx + i < totalDays; i++) {
    const date = addDays(rangeStartDate, startIdx + i);
    tage.push({ date, info: tagInfo(personKey, toISO(date)) });
  }
  const anwesend = tage.filter((t) => t.info.art === "anwesend" || t.info.art === "ueber");
  const links = dayToX(startIdx);
  const breite = dayToX(startIdx + tage.length) - links;
  if (!anwesend.length || breite < 4) return "";

  const schnitt = Math.round(anwesend.reduce((sum, t) => sum + t.info.gebucht, 0) / anwesend.length);
  const ueber = schnitt > 100;
  const kw = kalenderwoche(tage[0].date);
  const tip = `KW ${kw}: ${anwesend.length} Anwesenheitstag${anwesend.length === 1 ? "" : "e"}, Ø ${schnitt} % verplant`;
  const zelleStil = `left:${links + 1}px; width:${Math.max(1, breite - 2)}px; top:${ATT_TOP}px; height:${ATT_WOCHE_H}px;`;
  const zahl = breite >= 20 && schnitt ? `<span class="tp-tag-zahl">${schnitt}</span>` : "";

  // Punkte: gefüllt = anwesend, leer = Ausnahme/Ferien, rot = überbucht.
  // Ein Wochenendtag erscheint nur, wenn dort ein Zusatztag liegt.
  let punkte = "";
  if (breite >= 30) {
    const sichtbar = tage.filter((t) => !isWeekendDate(t.date) || t.info.zusatz);
    punkte = `<div class="tp-woche-punkte" style="left:${links + 1}px; width:${Math.max(1, breite - 2)}px; top:${ATT_TOP + ATT_WOCHE_H + 1}px;">` +
      sichtbar.map((t) => {
        const art = t.info.art === "ueber" ? " tp-punkt-ueber" : (t.info.art === "anwesend" ? " tp-punkt-voll" : "");
        return `<span class="tp-punkt${art}"></span>`;
      }).join("") + "</div>";
  }
  return `<div class="tp-tag${ueber ? " tp-tag-ueber" : ""}" style="${zelleStil}" title="${escapeHtml(tip)}">
    <span class="tp-tag-fuell" style="height:${Math.min(100, schnitt)}%;"></span>${zahl}</div>${punkte}`;
}

function anwesenheitHtml(personKey) {
  const stufe = anwesenheitStufe();
  let html = "";
  if (stufe === 1) {
    // rangeStartDate ist immer ein Montag, die Wochen beginnen also bei 0.
    for (let d = 0; d < totalDays; d += 7) html += wochenFeldHtml(personKey, d);
    return html;
  }
  for (let d = 0; d < totalDays; d++) html += tagFeldHtml(personKey, d, stufe);
  return html;
}

function projektTotalHours(proj) {
  return (proj.eintraege || []).reduce((sum, entry) => sum + totalEntryHours(entry), 0);
}
// Das Budget summiert NUR Balken, bei denen eines gesetzt ist -- sonst
// stünde die geplante Summe des ganzen Projekts einem Teilbudget gegenüber.
function projektTotalBudget(proj) {
  return (proj.eintraege || []).reduce((sum, entry) => sum + entryBudget(entry), 0);
}
// Nur anzeigen, wenn tatsächlich irgendwo ein Pensum oder Budget zugewiesen
// ist -- sonst stünde bei jedem Projekt eine bedeutungslose "0h".
function hoursBadgeHtml(hours, budget) {
  if (!hours && !budget) return "";
  const ueber = budget && hours > budget;
  return `<span class="tp-row-hours${ueber ? " tp-ueber-budget" : ""}">${stundenText(hours, budget)}</span>`;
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
    ${hoursBadgeHtml(projektTotalHours(proj), projektTotalBudget(proj))}
    <span class="tp-row-tools">
      <button type="button" class="tp-move-btn" data-action="move-projekt" data-projekt="${proj.id}" data-direction="-1" title="Nach oben verschieben"${canUp ? "" : " disabled"}>▲</button>
      <button type="button" class="tp-move-btn" data-action="move-projekt" data-projekt="${proj.id}" data-direction="1" title="Nach unten verschieben"${canDown ? "" : " disabled"}>▼</button>
      <button type="button" class="tp-delete-btn" data-action="delete-projekt" data-projekt="${proj.id}" title="Projekt aus der Zeitplanung entfernen">×</button>
    </span>`;
}

function renderRows() {
  const container = document.getElementById("tpRows");
  let html = "";

  html += `<div class="tp-section-label"><span class="tp-section-sticky">Mitarbeitende</span></div>`;
  personen.forEach((p) => {
    const loc = { type: "mitarbeiter", key: p.key };
    const eintraege = zeitplan.mitarbeiterEintraege[p.key] || [];
    html += renderRowHtml({
      labelHtml: `<span class="tp-person-cell">
          <span class="tp-row-title">${escapeHtml(p.name)}</span>
          <span class="tp-person-schema">${escapeHtml(schemaKurzform(p.key))}</span>
        </span>
        <button type="button" class="tp-schema-btn" data-action="edit-schema" data-person="${p.key}" title="Wochenschema bearbeiten">🗓</button>`,
      trackLoc: loc,
      items: eintraege.map((entry) => ({ entry, loc, color: VACATION_COLOR, opt: { top: 6 } })),
      bgHtml: anwesenheitHtml(p.key)
    });
  });

  html += `<div class="tp-section-label"><span class="tp-section-sticky">Projekte</span></div>`;
  zeitplan.projekte.forEach((proj, projIdx) => {
    const color = projectColor(proj);
    const loc = { type: "projekt", projektId: proj.id };
    const labelHtml = projectRowLabelHtml(proj, projIdx, zeitplan.projekte.length);

    // Zugeklappt: eine einzige flache Zeile mit allen Einträgen
    // übereinander, ohne Beschriftungen und ohne Zeichenfläche.
    if (!proj.aufgeklappt) {
      html += renderRowHtml({
        labelHtml,
        cls: "tp-row-projekt tp-row-kompakt",
        items: (proj.eintraege || []).map((entry) => ({ entry, loc, color, opt: { top: 10, kompakt: true } }))
      });
      return;
    }

    const spuren = layoutProjekt(proj);
    const items = [
      ...spuren.balken.map(({ entry, spur, folge, platzRechts }) => ({
        entry, loc, color: balkenFarbe(color, folge), opt: { top: spur * BAR_LANE_H + 3, platzRechts }
      })),
      ...spuren.termine.map(({ entry, spur }) => ({ entry, loc, color, opt: { top: spuren.balkenHoehe + spur * MS_LANE_H + 3 } }))
    ];
    html += renderRowHtml({
      labelHtml,
      cls: "tp-row-projekt",
      trackLoc: loc,
      items,
      hoehe: spuren.hoehe,
      zeichenTop: spuren.zeichenTop
    });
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

// Rote Heute-Linie durch alle Zeilen (eigene Ebene ÜBER den Balken, aber
// unter der sticky Namensspalte). Sie steht in der MITTE der heutigen
// Tagesspalte, damit man sie nicht für eine Tagesgrenze hält.
function renderTodayMarker() {
  const layer = document.getElementById("tpTodayLayer");
  const idx = heuteIndex();
  if (idx < 0 || idx >= totalDays) {
    layer.innerHTML = "";
    return;
  }
  const x = Math.round((dayToX(idx) + dayToX(idx + 1)) / 2);
  layer.style.width = totalWidth + "px";
  layer.innerHTML = `<div class="tp-today-line" style="left:${x}px;"></div>`;
}

// Der Name des links angeschnittenen Monats wandert mit, statt halb unter
// der Namensspalte zu verschwinden -- wie ein Balkentitel, der am Rand
// stehen bleibt. Die Namensspalte ist sticky und liegt INNERHALB des
// Scrollbereichs: die linke Kante der sichtbaren Zeitachse entspricht
// deshalb genau scrollLeft im Koordinatensystem der Spur.
function aktualisiereMonatsBeschriftung() {
  const x = document.getElementById("tpScroll").scrollLeft;
  const ticks = [...document.querySelectorAll("#tpHeaderTrack .tp-month-tick")];
  ticks.forEach((tick, i) => {
    const label = tick.firstElementChild;
    const links = parseFloat(tick.style.left) || 0;
    const naechste = i + 1 < ticks.length ? parseFloat(ticks[i + 1].style.left) : totalWidth;
    if (x <= links || x >= naechste) {
      label.style.transform = "";
      return;
    }
    const platz = naechste - links - label.getBoundingClientRect().width - 10;
    label.style.transform = `translateX(${Math.max(0, Math.min(x - links, platz))}px)`;
  });
}

// Beim allerersten Aufbau wird auf "heute" gestellt -- erst HIER, nicht
// schon in init(): dort steht noch keine einzige Zeile, der Inhalt ist
// entsprechend schmal und ein scrollLeft würde auf 0 gekappt.
let ersterAufbau = true;
function renderAll() {
  // Neu zeichnen (nach dem Speichern, Abgleich oder Auto-Update) darf die
  // Ansicht nicht verschieben.
  const scrollEl = document.getElementById("tpScroll");
  const scrollVorher = scrollEl ? scrollEl.scrollLeft : 0;
  computeRange();
  renderHeader();
  const weeks = renderWeekHeader();
  renderDayHeader();
  renderRows();
  renderWeekGridOverlay(weeks);
  renderTodayMarker();
  if (scrollEl) {
    if (ersterAufbau && document.querySelectorAll("#tpRows .tp-row").length) {
      ersterAufbau = false;
      zeigeHeute();
    } else if (scrollEl.scrollLeft !== scrollVorher) {
      scrollEl.scrollLeft = scrollVorher;
    }
  }
  aktualisiereMonatsBeschriftung();
}

// ---------- Bearbeiten-Dialog (Balken/Meilenstein) ----------

function applyEntryTypVisibility() {
  const typ = document.getElementById("entryTyp").value;
  document.getElementById("entryEndeGroup").style.display = typ === "meilenstein" ? "none" : "";
  // Ein Termin hat kein Stundenbudget.
  document.getElementById("entryBudgetRow").style.display =
    typ === "meilenstein" || !editingEntryLocation || editingEntryLocation.type !== "projekt" ? "none" : "";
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
  if (!editingEntryLocation || editingEntryLocation.type !== "projekt") { previewEl.textContent = ""; return; }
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
  const budget = Math.round(Number(document.getElementById("entryBudget").value) || 0);
  if (!rounded && !budget) { previewEl.textContent = ""; previewEl.classList.remove("tp-ueber-budget"); return; }
  previewEl.textContent = budget
    ? `≈ ${rounded} / ${budget} h (geplant / Budget)`
    : `≈ ${rounded}h gesamt (Anwesenheitstage × 8h × Pensum)`;
  previewEl.classList.toggle("tp-ueber-budget", !!budget && rounded > budget);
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

  document.getElementById("entryBudget").value = entry && entry.budget ? entry.budget : "";
  document.getElementById("entryStart").value = entry ? entry.start : (prefill && prefill.start) || toISO(new Date());
  document.getElementById("entryEnde").value = entry
    ? entry.ende || entry.start
    : (prefill && (prefill.ende || prefill.start)) || toISO(addDays(new Date(), 6));
  applyEntryTypVisibility();

  // Pensum nur bei Projekt-Einträgen -- Ferien/Frei-Balken der
  // Mitarbeiter-Zeile sind keine Projektarbeit.
  const isProjekt = loc.type === "projekt";
  document.getElementById("entryPensumGroup").style.display = isProjekt ? "" : "none";
  document.getElementById("entryPensumRows").innerHTML = isProjekt ? pensumRowsHtml(entry && entry.pensum) : "";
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

  const budget = Math.max(0, Math.round(Number(document.getElementById("entryBudget").value) || 0));

  let pensum = null;
  if (editingEntryLocation.type === "projekt") {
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
    if (budget && typ !== "meilenstein") e.budget = budget; else delete e.budget;
  } else {
    const neu = { id: uid(), titel, typ, start, ende };
    if (pensum) neu.pensum = pensum;
    if (budget && typ !== "meilenstein") neu.budget = budget;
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
// Nur auf Zeilen mit data-loc (Mitarbeiter/Projekt, nicht ein zugeklapptes
// Projekt). Ausnahme Mitarbeiter-Zeile: dort gibt es keine
// Meilensteine per Klick -- Ferien/Frei-Balken entstehen bewusst nur per
// Ziehen (siehe Hinweistext), ein einfacher Klick schaltet stattdessen die
// Anwesenheit für den angeklickten Tag um (toggleAttendance()).
const TRACK_DRAG_THRESHOLD_PX = 4;

// Die Vorschau liegt in der Spur, in der man zu ziehen begonnen hat --
// unterhalb der belegten Spuren in der freien Zeichenspur. top/height
// müssen gesetzt werden: seit dem Umbau stehen sie nicht mehr in der
// CSS-Regel .tp-bar, sondern inline an jedem Balken -- die Vorschau war
// deshalb 0px hoch und schlicht unsichtbar.
const VORSCHAU_H = 22;
function vorschauTop(loc, yImTrack) {
  if (loc.type !== "projekt") return 6;
  const proj = zeitplan.projekte.find((p) => p.id === loc.projektId);
  if (!proj) return 6;
  const spuren = layoutProjekt(proj);
  if (yImTrack < spuren.balkenHoehe) return Math.floor(yImTrack / BAR_LANE_H) * BAR_LANE_H + 3;
  return Math.max(0, spuren.hoehe - VORSCHAU_H - 3);
}

// "3.–14.5. · 12 T" bzw. "3.4.–14.5. · 42 T" über Monatsgrenzen hinweg.
function zeitraumKurz(vonIdx, bisIdx) {
  const a = addDays(rangeStartDate, vonIdx);
  const b = addDays(rangeStartDate, bisIdx);
  const kurz = (d) => `${d.getDate()}.${d.getMonth() + 1}.`;
  if (vonIdx === bisIdx) return kurz(a);
  const gleicherMonat = a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
  return `${gleicherMonat ? `${a.getDate()}.` : kurz(a)}–${kurz(b)} · ${bisIdx - vonIdx + 1} T`;
}

function onRowsTrackPointerDown(e, track) {
  e.preventDefault();
  const loc = JSON.parse(track.dataset.loc);
  const rect = track.getBoundingClientRect();
  const spurTop = vorschauTop(loc, e.clientY - rect.top);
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
      previewEl.style.top = spurTop + "px";
      previewEl.style.height = VORSCHAU_H + "px";
      track.appendChild(previewEl);
    }
    previewEl.style.left = dayToX(lo) + "px";
    previewEl.style.width = dayToX(hi + 1) - dayToX(lo) + "px";
    previewEl.textContent = zeitraumKurz(lo, hi);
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
      // Umgeschaltet wird nur in der Detailstufe -- in den gröberen Stufen
      // trifft man den einzelnen Tag gar nicht sicher, dort zoomt ein Klick
      // stattdessen auf diese Stelle hinein.
      if (anwesenheitStufe() === 3) toggleAttendance(loc.key, clickIso);
      else zoomeAufTag(startDayIdx);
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

    const sameEntryBars = document.querySelectorAll(
      `.tp-bar[data-entry-id="${entryId}"], .tp-milestone[data-entry-id="${entryId}"]`
    );
    if (entry.typ === "meilenstein") {
      const x = meilensteinMitteX(entry);
      sameEntryBars.forEach((el) => { el.style.left = x - MS_DIAMOND / 2 + "px"; });
      const label = bar.nextElementSibling;
      if (label && label.classList.contains("tp-milestone-label")) label.style.left = x + MS_DIAMOND + "px";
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
  const deleteProjektBtn = e.target.closest('[data-action="delete-projekt"]');
  if (deleteProjektBtn) {
    if (!confirm("Projekt wirklich aus der Zeitplanung entfernen (inkl. aller Balken und Termine)?")) return;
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
// Projektliste stehen). Beide Wege landen in derselben Struktur und
// bekommen die nächste freie Farbe der Palette fest zugewiesen.
function addProjekt(titel) {
  const clean = (titel || "").trim();
  if (!clean) return;
  // aufgaben: [] ist reines Kompatibilitätsfeld für noch offene alte Tabs,
  // siehe migriereZeitplan().
  zeitplan.projekte.push({ id: uid(), titel: clean, aufgeklappt: true, eintraege: [], aufgaben: [] });
  weiseProjektfarbenZu(zeitplan.projekte);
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
  markiereZoomStufe();

  const newCursorXInContent = LABEL_WIDTH + dayUnderCursor * DAY_WIDTH;
  scrollEl.scrollLeft += newCursorXInContent - cursorXInContent;
}

// ---------- Werkzeugleiste (Heute, feste Zoomstufen) ----------

// Die Namensspalte ist sticky und liegt INNERHALB des Scrollbereichs: Tag d
// steht genau dann am linken Rand der sichtbaren Zeitachse, wenn
// scrollLeft === dayToX(d) ist -- OHNE LABEL_WIDTH. Mit dem Zuschlag lag
// jeder Sprung um 200px daneben ("3 Mt" landete im übernächsten Monat).
function tagAmLinkenRand() {
  return clampDayIdx(xToDayIndex(document.getElementById("tpScroll").scrollLeft));
}
function scrolleZuTag(idx, abstandPx = 0) {
  document.getElementById("tpScroll").scrollLeft = Math.max(0, dayToX(idx) - abstandPx);
}
function sichtbareBreite() {
  return Math.max(200, document.getElementById("tpScroll").clientWidth - LABEL_WIDTH);
}
// Feste Zoomstufe: so viele Tage nebeneinander, wie der Knopf verspricht.
// Der Tag am linken Rand bleibt dabei stehen.
function setzeZoomStufe(tage) {
  const linkerTag = tagAmLinkenRand();
  DAY_WIDTH = Math.max(DAY_WIDTH_MIN, Math.min(DAY_WIDTH_MAX, sichtbareBreite() / tage));
  renderAll();
  scrolleZuTag(linkerTag);
  markiereZoomStufe();
}
// Der Knopf, dessen Zeitraum am ehesten der aktuellen Tagesbreite
// entspricht, wird hervorgehoben -- auch nach stufenlosem Zoomen.
function markiereZoomStufe() {
  const tageSichtbar = sichtbareBreite() / DAY_WIDTH;
  let beste = null;
  ZOOM_STUFEN.forEach((stufe) => {
    const abstand = Math.abs(Math.log(stufe.tage / tageSichtbar));
    if (!beste || abstand < beste.abstand) beste = { tage: stufe.tage, abstand };
  });
  document.querySelectorAll("#tpZoomGroup .tp-zoom-btn").forEach((btn) => {
    btn.classList.toggle("aktiv", beste && Number(btn.dataset.tage) === beste.tage && beste.abstand < 0.2);
  });
}
// Auf die Detailstufe hineinzoomen und den angeklickten Tag mittig stellen.
function zoomeAufTag(idx) {
  DAY_WIDTH = Math.max(DAY_WIDTH, ANWESENHEIT_DETAIL_MIN_WIDTH + 2);
  renderAll();
  markiereZoomStufe();
  scrolleZuTag(idx, Math.round(sichtbareBreite() / 2));
}

function zeigeHeute() {
  scrolleZuTag(Math.max(0, heuteIndex()));
}

function initToolbar() {
  const gruppe = document.getElementById("tpZoomGroup");
  gruppe.innerHTML = ZOOM_STUFEN.map((z) =>
    `<button type="button" class="tp-zoom-btn" data-tage="${z.tage}">${z.label}</button>`
  ).join("");
  gruppe.addEventListener("click", (e) => {
    const btn = e.target.closest(".tp-zoom-btn");
    if (btn) setzeZoomStufe(Number(btn.dataset.tage));
  });
  document.getElementById("todayBtn").addEventListener("click", zeigeHeute);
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
  document.getElementById("tpScroll").addEventListener("scroll", aktualisiereMonatsBeschriftung, { passive: true });

  document.getElementById("closeEntryDialog").addEventListener("click", closeEntryDialog);
  document.getElementById("cancelEntryBtn").addEventListener("click", closeEntryDialog);
  document.getElementById("saveEntryBtn").addEventListener("click", saveEntryDialog);
  document.getElementById("deleteEntryBtn").addEventListener("click", deleteEntryDialog);
  document.getElementById("entryTyp").addEventListener("change", () => { applyEntryTypVisibility(); updateEntryHoursPreview(); });
  document.getElementById("entryStart").addEventListener("input", updateEntryHoursPreview);
  document.getElementById("entryEnde").addEventListener("input", updateEntryHoursPreview);
  document.getElementById("entryPensumRows").addEventListener("input", updateEntryHoursPreview);
  document.getElementById("entryBudget").addEventListener("input", updateEntryHoursPreview);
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

  initToolbar();
  refreshAppData();
  if (isConfigured()) refreshZeitplan();
  else renderAll();
  markiereZoomStufe();

  // Die Spurvergabe der Termine misst die Breite ihrer Beschriftung -- vor
  // dem Laden des Webfonts fällt sie anders aus als danach.
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(renderAll);

  registerServiceWorkerWithAutoUpdate();
}

document.addEventListener("DOMContentLoaded", init);
