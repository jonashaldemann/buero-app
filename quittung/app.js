/* ============================================================
   Quittung — Beleg erfassen (Foto/PDF -> Nextcloud + Banana-Import)
   Anders als bei "Nachtragen" in der Zeiterfassung braucht dieser
   Ablauf zwingend eine Online-Verbindung: die nächste Belegnummer
   wird aus dem aktuellen Ordnerinhalt ermittelt (PROPFIND), es gibt
   also keine Offline-Queue.

   Nextcloud-Login, proxyFetch/authHeader/davPath, Einstellungen-UI
   usw. kommen aus ../shared/common.js (gemeinsam mit Zeiterfassung
   und Wettbewerbsprogramme).
   ============================================================ */

const LS_KEYS = {
  // Letzter bekannter Kontenplan (Offline-Fallback). Eigener Schlüssel seit
  // der Umstellung auf Soll/Haben (Januar 2027): vorher lagen Konten und
  // Kategorien getrennt unter "zeit_konten_cache"/"zeit_kategorien_cache",
  // und ein alter Zwischenspeicher soll hier nicht dazwischenfunken.
  kontenplanCache: "quittung_kontenplan_cache",
  mwstCache: "zeit_mwst_cache" // letzte bekannten MwSt/USt-Codes (Offline-Fallback)
};

// Zielordner für gescannte Belege (Quittungen/Rechnungen). Das aktuelle Jahr
// wird automatisch als letzte Ebene angehängt (siehe receiptDavSegments()),
// z.B. "Buero/Admin/Finanzen/2026".
const RECEIPT_TARGET_FOLDER_PATH = "Buero/Admin/Finanzen";

// Der Kontenplan enthält Projekt-/Kundennamen (z.B. Projektnummern laufender
// Aufträge in den Erlös- und Aufwandkonten) und liegt deshalb NICHT im
// (öffentlichen) Repo, sondern vertraulich auf Nextcloud unter
// MASTERDATA_FOLDER_PATH als kontenplan.txt -- siehe README, Abschnitt
// "Kontenplan und MwSt/USt-Codes pflegen". mwst.txt (reine, nicht
// auftragsbezogene Banana-Referenzliste der MwSt/USt-Codes) bleibt dagegen
// im Repo (gleicher Origin, simples fetch()), siehe refreshReceiptMasterData().
// FALLBACK_KONTENPLAN ist nur der Offline-/Erst-Start-Fallback (bewusst
// OHNE die auftragsspezifischen Zeilen aus der echten Liste), falls weder
// localStorage-Cache noch Nextcloud-Zugriff verfügbar sind.
const MASTERDATA_FOLDER_PATH = appModuleFolderPath("Finanzen");
const KONTENPLAN_DATEI = "kontenplan.txt";

// Die vier Gruppen von kontenplan.txt (seit Januar 2027 EINE Datei statt
// konten.txt + kategorien.txt; jedes Konto steht genau einmal darin):
// Überschrift in der Datei -> Name in der App. Eine Überschrift, die hier
// fehlt, wird NICHT zur Gruppe -- ihre Zeilen landen still in der zuvor
// geöffneten (siehe parseGroupedCodeList()).
const KONTENPLAN_GROUP_LABELS = {
  "GELDKONTEN": "Geldkonten",         // Postkonto und Privatkonten
  "WEITERE KONTEN": "Weitere Konten", // z.B. Modelldepot, Bürogeräte, MWST
  "ERLÖSE": "Erlöse",                 // Honorare usw.
  "AUFWÄNDE": "Aufwände"              // Büromaterial, Miete usw.
};

const FALLBACK_KONTENPLAN = {
  "Geldkonten": [
    ["1000", "Kasse"],
    ["1010", "Postkonto"],
    ["1020", "Bankkonto"],
    ["2001", "Privat Erika"],
    ["2002", "Privat Max"]
  ],
  "Weitere Konten": [
    ["1100", "Forderungen gegenüber Dritten"],
    ["1170", "Modelldepot Wettbewerbe"],
    ["1176", "Guthaben Verrechnungssteuer"],
    ["1500", "Maschinen und Apparate"],
    ["1510", "Mobiliar und Einrichtungen"],
    ["1520", "Bürogeräte"],
    ["2000", "Verbindlichkeiten für Material- und Warenaufwand"],
    ["2200", "Geschuldete MWST (Umsatzsteuer)"],
    ["2201", "Abrechnungskonto MWST"]
  ],
  "Erlöse": [
    ["3000", "Bruttoerlöse Verkäufe"],
    ["3090", "Aktive Skonti"],
    ["3400", "Bruttoerlöse Dienstleistungen"],
    ["3490", "Skonti auf Dienstleistungsertrag"],
    ["3680", "Sonstige Erlöse"]
  ],
  "Aufwände": [
    ["4000", "Einkäufe"],
    ["4090", "Passive Skonti"],
    ["5000", "Löhne"],
    ["5700", "Sozialversicherungen"],
    ["5790", "Quellensteuer"],
    ["5820", "Reisespesen"],
    ["5880", "Sonstiger Personalaufwand"],
    ["5900", "Leistungen Dritter"],
    ["6000", "Mietzins"],
    ["6100", "Unterhalt, Reparaturen, Ersatz (URE) Maschinen und Apparate"],
    ["6210", "Benzin"],
    ["6300", "Versicherungen"],
    ["6360", "Abgaben und Gebühren"],
    ["6400", "Elektrizität"],
    ["6420", "Heizung"],
    ["6430", "Wasser"],
    ["6460", "Kehrichtabfuhr"],
    ["6500", "Büromaterial"],
    ["6503", "Fachzeitschriften & Fachliteratur"],
    ["6510", "Telefon"],
    ["6512", "Internet"],
    ["6513", "Porti (Brief- und Paketsendungen)"],
    ["6601", "Webesite & Online-Werbung"],
    ["6650", "Akquisition"],
    ["6651", "Abgeschriebene Modelldepots"],
    ["6700", "Buchführungs- und Beratungsaufwand"],
    ["6800", "Abschreibungen und Wertberichtigungen auf Positionen des Anlagevermögens"],
    ["6900", "Finanzaufwand"],
    ["8900", "Steuern"]
  ]
};

// ---------- Soll und Haben ----------
//
// Seit 2027 wird doppelt gebucht: jede Buchung hat ein Soll- und ein
// Haben-Konto. Wer Belege erfasst, versteht davon nichts -- die beiden
// Felder fragen deshalb in Alltagssprache, "Soll"/"Haben" steht nur klein
// daneben. Soll steht immer LINKS, Haben immer RECHTS. Je Art stehen nur die
// passenden Gruppen zur Auswahl, und zwar in dieser Reihenfolge:
//
//   Art        | Links (Soll)                            | Rechts (Haben)
//   Ausgabe    | Wofür ausgegeben?  Aufwände, Weitere    | Womit bezahlt?  Geldkonten
//   Einnahme   | Wo eingegangen?    Geldkonten           | Wofür erhalten? Erlöse, Weitere, Aufwände
//   Umbuchung  | Wohin?             Geld, Weitere, Aufw. | Woher?          Geldkonten, Weitere
//
// `titel` überschreibt die Gruppenüberschrift in der Liste (Aufwände bei
// einer Einnahme sind eine Rückerstattung: die Untermiete wird als Einnahme
// auf Mietzins gebucht). Aufwände bei einer Umbuchung braucht es für
// Abschreibungen (Wohin = Abschreibungen, Woher = Bürogeräte).
// `sachkonto` nennt die Seite, auf der das Sachkonto steht: wird dort ein
// Konto gewählt, dessen Nummer mit 2 beginnt (MWST), springt der MwSt-Code
// auf "Kein MwSt-Code" (siehe onReceiptKontoChange()). Die Fehlermeldungen
// verwenden dieselben Worte wie die Frage.
const BELEG_ARTEN = {
  Ausgabe: {
    soll: { frage: "Wofür ausgegeben?", gruppen: ["Aufwände", "Weitere Konten"], fehler: "Bitte wählen, wofür ausgegeben wurde." },
    haben: { frage: "Womit bezahlt?", gruppen: ["Geldkonten"], fehler: "Bitte wählen, womit bezahlt wurde." },
    sachkonto: "soll"
  },
  Einnahme: {
    soll: { frage: "Wo eingegangen?", gruppen: ["Geldkonten"], fehler: "Bitte wählen, wo das Geld eingegangen ist." },
    haben: {
      frage: "Wofür erhalten?",
      gruppen: ["Erlöse", "Weitere Konten", "Aufwände"],
      titel: { "Aufwände": "Aufwände (Rückerstattung)" },
      fehler: "Bitte wählen, wofür das Geld erhalten wurde."
    },
    sachkonto: "haben"
  },
  Umbuchung: {
    soll: { frage: "Wohin?", gruppen: ["Geldkonten", "Weitere Konten", "Aufwände"], fehler: "Bitte wählen, wohin umgebucht wird." },
    haben: { frage: "Woher?", gruppen: ["Geldkonten", "Weitere Konten"], fehler: "Bitte wählen, woher das Geld kommt." },
    sachkonto: null
  }
};

// Nur die aktuell gültigen Sätze (0/2.6/3.8/8.1%) -- die alten Sätze
// (7.7/2.5/3.7%, bis Ende 2023) sowie Spezialfälle (Bezugsteuer B*,
// Saldosteuersatz F*/FS*, Korrekturen K*) sind bewusst nicht dabei, um die
// Auswahl kurz zu halten. V-Codes = Umsatzsteuer (Verkauf/Einnahme),
// M-/I-Codes = Vorsteuer (Ausgabe): M = Material- und Dienstleistungsaufwand,
// I = Investition und Betriebsaufwand. Diese Zuordnung (welche Codes es gibt
// und ob sie zu Einnahme oder Ausgabe gehören) ist hart hinterlegt, weil
// mwst.txt (Banana-Referenzliste) sich praktisch nie ändert; nur die
// Beschreibungstexte werden live aus mwst.txt übernommen. Eine Umbuchung
// bekommt nie einen MwSt-Code (das Feld ist dort ausgeblendet).
const MWST_EINNAHME_CODES = ["V0", "V0-N", "V26", "V38", "V81"];
const MWST_AUSGABE_CODES = ["M0", "M26", "M38", "M81", "I0", "I26", "I38", "I81"];
const FALLBACK_MWST_CODES = {
  Einnahme: [
    ["V0", "V0 – Von der Steuer befreite Leistungen, u.a. Exporte (220)"],
    ["V0-N", "V0-N – Nicht steuerbare Leistungen (230)"],
    ["V26", "V26 – Verkauf und Dienstleistungen 2.6%"],
    ["V38", "V38 – Verkauf und Dienstleistungen 3.8%"],
    ["V81", "V81 – Verkauf und Dienstleistungen 8.1%"]
  ],
  Ausgabe: [
    ["M0", "M0 – Befreite Material- und Dienstleistungsaufwand"],
    ["M26", "M26 – Material-/Dienstleistungsaufwand 2.6%"],
    ["M38", "M38 – Material-/Dienstleistungsaufwand 3.8%"],
    ["M81", "M81 – Material-/Dienstleistungsaufwand 8.1% (inkl. MwSt/USt)"],
    ["I0", "I0 – Befreite Investition und Betriebsaufwand"],
    ["I26", "I26 – Investition/Betriebsaufwand 2.6%"],
    ["I38", "I38 – Investition/Betriebsaufwand 3.8%"],
    ["I81", "I81 – Investition/Betriebsaufwand 8.1%"]
  ]
};

let KONTENPLAN = loadJSON(LS_KEYS.kontenplanCache, FALLBACK_KONTENPLAN);
let MWST_CODES = loadJSON(LS_KEYS.mwstCache, FALLBACK_MWST_CODES);
// kontenplan.txt fehlt auf Nextcloud (404) -- wird im Beleg-Formular
// gemeldet, statt still die Ersatzliste zu zeigen.
let kontenplanFehlt = false;

// Tab-getrennte Zeilen "Code<TAB>Beschreibung" -- Zeilen ohne Code (leer oder
// nur Überschrift/Total-Zeile aus dem Banana-Export) werden übersprungen.
function parseFlatCodeList(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.split("\t"))
    .filter(([code]) => (code || "").trim() !== "")
    .map(([code, label]) => [code.trim(), (label || "").trim()]);
}

// Wie parseFlatCodeList, aber Zeilen ohne Code, deren Text auf eine der
// übergebenen Gruppen-Überschriften passt (z.B. "ERLÖSE"), starten eine neue
// Gruppe -- andere Zeilen ohne Code (Leerzeilen, "TOTAL ...", u.ä.) sind
// Rauschen aus dem Export und werden ignoriert.
function parseGroupedCodeList(text, groupLabels) {
  const groups = {};
  let current = null;
  text.split(/\r?\n/).forEach((line) => {
    const [rawCode, rawLabel] = line.split("\t");
    const code = (rawCode || "").trim();
    const label = (rawLabel || "").trim();
    if (code) {
      if (current) groups[current].push([code, label]);
      return;
    }
    if (groupLabels[label]) {
      current = groupLabels[label];
      if (!groups[current]) groups[current] = [];
    }
  });
  return groups;
}

function buildMwstCodes(flatList) {
  const map = {};
  flatList.forEach(([code, label]) => {
    map[code] = label;
  });
  const pick = (codes) => codes.filter((c) => map[c]).map((c) => [c, `${c} – ${map[c]}`]);
  return { Einnahme: pick(MWST_EINNAHME_CODES), Ausgabe: pick(MWST_AUSGABE_CODES) };
}

function masterdataSegments() {
  return ncSegments(MASTERDATA_FOLDER_PATH);
}

// Lädt eine Datei aus MASTERDATA_FOLDER_PATH auf Nextcloud (kontenplan.txt)
// -- der Ordner wird bewusst NICHT automatisch angelegt (siehe
// ensureFolderPath-Aufrufe anderswo): das ist eine von Hand gepflegte, von
// der Büroleitung hochgeladene Referenzdatei, kein von der App verwalteter
// Speicherort. Der HTTP-Status hängt am Fehler, damit ein 404 (Datei fehlt)
// von "offline" unterscheidbar bleibt.
async function fetchMasterdataFile(filename) {
  const relPath = davPath([...masterdataSegments(), filename].join("/"));
  const res = await proxyFetch(relPath, { method: "GET", headers: authHeader() });
  if (!res.ok) {
    const err = new Error(`${filename}: Status ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return await res.text();
}

// mwst.txt bleibt im Repo (gleicher Origin, simples fetch(), kein
// Nextcloud-Proxy nötig) -- anders als der Kontenplan enthält die
// Banana-Referenzliste der MwSt/USt-Codes keine Projekt-/Kundennamen.
// {cache:"no-cache"} erzwingt eine Revalidierung, damit frisch gepushte
// Änderungen nicht durch den Browser-Cache verzögert werden.
async function refreshMwstCodes() {
  try {
    const res = await fetch("mwst.txt", { cache: "no-cache" });
    if (!res.ok) throw new Error(`mwst.txt: Status ${res.status}`);
    const mwstText = await res.text();
    MWST_CODES = buildMwstCodes(parseFlatCodeList(mwstText));
    saveJSON(LS_KEYS.mwstCache, MWST_CODES);
  } catch (err) {
    console.warn("MwSt/USt-Codes konnten nicht geladen werden:", err);
  }
}

async function refreshReceiptMasterData() {
  await refreshMwstCodes();

  if (!isConfigured()) return; // der Kontenplan liegt auf Nextcloud -- ohne Login nicht erreichbar
  try {
    const text = await fetchMasterdataFile(KONTENPLAN_DATEI);
    KONTENPLAN = parseGroupedCodeList(text, KONTENPLAN_GROUP_LABELS);
    saveJSON(LS_KEYS.kontenplanCache, KONTENPLAN);
    kontenplanFehlt = false;
  } catch (err) {
    // Offline oder Datei (noch) nicht hochgeladen -> zuletzt bekannter Stand
    // (aus localStorage bzw. Fallback-Konstanten) bleibt aktiv. Fehlt die
    // Datei auf Nextcloud (404), sagt das Formular das sichtbar.
    kontenplanFehlt = err.status === 404;
    console.warn("Kontenplan konnte nicht geladen werden:", err);
  }
  zeigeKontenplanHinweis();
}

function zeigeKontenplanHinweis() {
  const el = document.getElementById("receiptKontenplanHinweis");
  if (!el) return;
  el.hidden = !kontenplanFehlt;
  el.textContent = kontenplanFehlt
    ? `${KONTENPLAN_DATEI} fehlt auf Nextcloud unter ${MASTERDATA_FOLDER_PATH} – gezeigt wird nur die eingebaute Ersatzliste.`
    : "";
}

function receiptDavSegments() {
  const year = new Date().getFullYear();
  return [...ncSegments(RECEIPT_TARGET_FOLDER_PATH), String(year)];
}

function ensureReceiptFolder() {
  return ensureFolderPath(receiptDavSegments());
}

const PROPFIND_LIST_BODY =
  '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:displayname/></d:prop></d:propfind>';

async function listReceiptFolderFilenames() {
  const relPath = davPath(receiptDavSegments().join("/") + "/");
  const res = await proxyFetch(relPath, {
    method: "PROPFIND",
    headers: { ...authHeader(), Depth: "1", "Content-Type": "application/xml" },
    body: PROPFIND_LIST_BODY
  });
  if (!res.ok) throw new Error(`Ordnerinhalt lesen fehlgeschlagen (${res.status})`);
  const xmlText = await res.text();
  const doc = new DOMParser().parseFromString(xmlText, "application/xml");
  const hrefs = Array.from(doc.getElementsByTagNameNS("DAV:", "href")).map((el) => el.textContent);
  return hrefs.map((href) => decodeURIComponent(href.replace(/\/$/, "").split("/").pop() || "")).filter(Boolean);
}

// Belegnummer-Schema: [JJ]-[A|E|U][NNN], z.B. "26-A003" -- JJ = aktuelles
// Jahr (2-stellig), A/E/U = Ausgabe/Einnahme/Umbuchung, NNN = dreistellig
// fortlaufend, je getrennt gezählt pro Jahr UND Art (A, E und U haben je
// eigene Zählung). Eine Umbuchung OHNE Datei bekommt keine Nummer (Doc "-").
const BELEG_BUCHSTABE = { Ausgabe: "A", Einnahme: "E", Umbuchung: "U" };
const BELEG_TYP_FUER_BUCHSTABE = { A: "Ausgabe", E: "Einnahme", U: "Umbuchung" };

function belegPrefix(typ) {
  const yy = String(new Date().getFullYear()).slice(-2);
  return `${yy}-${BELEG_BUCHSTABE[typ] || "A"}`;
}

async function nextBelegnummer(typ) {
  const filenames = await listReceiptFolderFilenames();
  const prefix = belegPrefix(typ);
  const re = new RegExp(`^${prefix}(\\d{3})`);
  let max = 0;
  filenames.forEach((name) => {
    const m = re.exec(name);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  });
  return `${prefix}${String(max + 1).padStart(3, "0")}`;
}

function sanitizeForFilename(s) {
  return s.trim().replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, " ").slice(0, 60).trim();
}

function fileExtension(file) {
  const m = /\.([a-zA-Z0-9]+)$/.exec(file.name);
  if (m) return m[1].toLowerCase();
  return file.type === "application/pdf" ? "pdf" : "jpg";
}

// ---------- Foto -> PDF (Fotos werden vor der Ablage vereinheitlicht) ----------
// Kein PDF-Build nötig: Canvas re-encodiert das Bild als JPEG, das dann roh
// (DCTDecode) in ein von Hand zusammengesetztes Ein-Bild-PDF eingebettet wird.

function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Datei konnte nicht gelesen werden."));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Bild konnte nicht geladen werden."));
    img.src = dataUrl;
  });
}

function base64ToUint8Array(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// Baut ein minimales, gültiges Ein-Seiten-PDF (A4, Bild zentriert und
// eingepasst) direkt aus JPEG-Bytes -- ohne externe Bibliothek.
function buildSingleImagePdf(jpegBytes, imgWidthPx, imgHeightPx) {
  const enc = new TextEncoder();
  const chunks = [];
  let offset = 0;
  const objOffset = {};

  function push(bytes) {
    chunks.push(bytes);
    offset += bytes.length;
  }
  function pushText(s) {
    push(enc.encode(s));
  }

  const A4_W = 595.28;
  const A4_H = 841.89;
  const landscape = imgWidthPx > imgHeightPx;
  const pageW = landscape ? A4_H : A4_W;
  const pageH = landscape ? A4_W : A4_H;
  const margin = 20;
  const scale = Math.min((pageW - margin * 2) / imgWidthPx, (pageH - margin * 2) / imgHeightPx);
  const drawW = imgWidthPx * scale;
  const drawH = imgHeightPx * scale;
  const x = (pageW - drawW) / 2;
  const y = (pageH - drawH) / 2;

  pushText("%PDF-1.4\n");

  objOffset[1] = offset;
  pushText("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  objOffset[2] = offset;
  pushText("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

  objOffset[3] = offset;
  pushText(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] ` +
      "/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n"
  );

  objOffset[4] = offset;
  pushText(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgWidthPx} /Height ${imgHeightPx} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  push(jpegBytes);
  pushText("\nendstream\nendobj\n");

  const content = `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm\n/Im0 Do\nQ`;
  objOffset[5] = offset;
  pushText(`5 0 obj\n<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`);

  const xrefOffset = offset;
  let xref = "xref\n0 6\n0000000000 65535 f \n";
  for (let i = 1; i <= 5; i++) {
    xref += String(objOffset[i]).padStart(10, "0") + " 00000 n \n";
  }
  pushText(xref);
  pushText(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

  return new Blob(chunks, { type: "application/pdf" });
}

async function imageFileToPdfBlob(file) {
  const dataUrl = await readFileAsDataURL(file);
  const img = await loadImageElement(dataUrl);

  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  canvas.getContext("2d").drawImage(img, 0, 0);

  const jpegDataUrl = canvas.toDataURL("image/jpeg", 0.9);
  const jpegBytes = base64ToUint8Array(jpegDataUrl.split(",")[1]);

  return buildSingleImagePdf(jpegBytes, canvas.width, canvas.height);
}

// Banana kann kein CSV importieren, sondern nur das eigene generische
// TXT-Format (tab-getrennt, feste englische Spaltennamen unabhängig von der
// Banana-UI-Sprache). Seit 2027 wird doppelt gebucht, die Zeile trägt
// deshalb Soll- und Haben-Konto statt Income/Expenses/Category/Account:
// https://www.banana.ch/doc/en/node/9947 und
// https://www.banana.ch/doc/en/node/9966
// Date(yyyy-mm-dd) Description Doc AccountDebit(Soll) AccountCredit(Haben)
// Amount(immer positiv) VatCode
const BANANA_TXT_HEADER = "Date\tDescription\tDoc\tAccountDebit\tAccountCredit\tAmount\tVatCode";

// Kopfzeile bis Ende 2026 (Einnahmen-Ausgaben-Buchhaltung). Eine Datei mit
// diesem Kopf wird vor dem Anhängen gesichert und umgerechnet, siehe
// bereiteBuchungsdateiVor().
const BANANA_ALT_SPALTEN = ["Income", "Expenses", "Category", "Account"];
const BUCHUNGEN_ALT_DATEI = "buchungen_alt.txt";

// Banana erwartet die Datei als UTF-8, erkennt das aber nicht zuverlässig
// von selbst: ohne Byte Order Mark rät der Import je nach Plattform auf die
// lokale ANSI-Codepage (oder gar UTF-16) und macht aus "ä/ö/ü" Kauderwelsch.
// Das BOM ist die Kennzeichnung in der Datei selbst und wird von Banana (wie
// von Excel/Notepad) beim Lesen wieder entfernt -- deshalb schreiben wir es
// IMMER mit und entfernen es beim Anhängen vorher wieder, damit es nur genau
// einmal am Dateianfang steht.
const UTF8_BOM = "\uFEFF";

function stripBom(text) {
  return text.charAt(0) === UTF8_BOM ? text.slice(1) : text;
}

// Tabs/Zeilenumbrüche killen, da das Format (anders als CSV) kein Quoting
// für eingebettete Tabs kennt -- sonst würde die Spaltenstruktur brechen.
function tsvField(v) {
  return String(v ?? "").replace(/[\t\r\n]+/g, " ").trim();
}

function bananaTxtRelativePath() {
  // Der Ordner ist bereits pro Jahr getrennt (receiptDavSegments()) --
  // deshalb hier kein zusätzliches Jahr im Dateinamen nötig.
  return davPath([...receiptDavSegments(), "buchungen.txt"].join("/"));
}

function bananaTxtPut(relPath, text) {
  return proxyFetch(relPath, {
    method: "PUT",
    headers: { ...authHeader(), "Content-Type": "text/plain; charset=utf-8" },
    body: text
  });
}

// Rechnet Zeilen mit dem alten Kopf (Income/Expenses/Category/Account) auf
// Soll/Haben um: bei Expenses Soll = Category, Haben = Account; bei Income
// Soll = Account, Haben = Category. Leerzeilen fallen weg.
function konvertiereAlteBuchungen(zeilen, spalten) {
  const idx = (name) => spalten.indexOf(name);
  return zeilen
    .filter((z) => z.trim() !== "")
    .map((z) => {
      const f = z.split("\t");
      const feld = (name) => (idx(name) >= 0 ? f[idx(name)] || "" : "").trim();
      const einnahme = feld("Income");
      const ausgabe = feld("Expenses");
      const istEinnahme = einnahme !== "" && ausgabe === "";
      const soll = istEinnahme ? feld("Account") : feld("Category");
      const haben = istEinnahme ? feld("Category") : feld("Account");
      return [feld("Date"), feld("Description"), feld("Doc"), soll, haben, istEinnahme ? einnahme : ausgabe, feld("VatCode")]
        .map(tsvField)
        .join("\t");
    });
}

// Sichert die alte Datei unverändert als buchungen_alt.txt -- und bricht ab,
// falls es die Sicherung schon gibt: dann hat jemand den Umbau angefangen
// und nicht zu Ende gebracht, das soll ein Mensch anschauen.
async function sichereAlteBuchungsdatei(text) {
  const relPath = davPath([...receiptDavSegments(), BUCHUNGEN_ALT_DATEI].join("/"));
  const vorhanden = await proxyFetch(relPath, { method: "GET", headers: authHeader() });
  if (vorhanden.status === 200) {
    throw new Error(
      `buchungen.txt hat noch den alten Aufbau (Einnahmen/Ausgaben), aber ${BUCHUNGEN_ALT_DATEI} gibt es schon. ` +
        "Bitte auf Nextcloud aufräumen (alte Datei wegräumen oder buchungen.txt leeren), dann nochmals speichern."
    );
  }
  if (vorhanden.status !== 404) throw new Error(`${BUCHUNGEN_ALT_DATEI} prüfen fehlgeschlagen (${vorhanden.status})`);
  const putRes = await bananaTxtPut(relPath, UTF8_BOM + text);
  if (!putRes.ok) throw new Error(`Sicherung ${BUCHUNGEN_ALT_DATEI} fehlgeschlagen (${putRes.status})`);
}

// Liest buchungen.txt und bringt sie in den heutigen Aufbau, BEVOR der Beleg
// hochgeladen wird -- bricht das ab, liegt kein PDF ohne Buchung im Ordner.
//   - fehlt oder leer (nach dem Import geleert): Kopfzeile zuerst
//   - heutiger Kopf: unverändert
//   - alter Kopf (Income/Expenses/Category/Account): Sicherung als
//     buchungen_alt.txt, dann die alten Zeilen umgerechnet unter dem neuen
//     Kopf -- nie neue Zeilen unter den alten Kopf hängen
//   - irgendetwas anderes: abbrechen, das soll ein Mensch anschauen
// Zurück kommt der Text, an den schreibeBananaBuchung() anhängt.
async function bereiteBuchungsdateiVor() {
  const relPath = bananaTxtRelativePath();
  let text = "";
  const getRes = await proxyFetch(relPath, { method: "GET", headers: authHeader() });
  if (getRes.status === 200) {
    // Response.text() dekodiert immer als UTF-8 und entfernt ein BOM bereits
    // selbst -- stripBom() ist die Absicherung für den Demomodus bzw. falls
    // die Datei je anders eingelesen wird.
    text = stripBom(await getRes.text());
  } else if (getRes.status !== 404) {
    throw new Error(`Buchungsdatei lesen fehlgeschlagen (${getRes.status})`);
  }

  if (text.trim() === "") return { relPath, text: BANANA_TXT_HEADER + "\n" };

  const zeilen = text.split(/\r?\n/);
  const kopf = zeilen[0].trim();
  if (kopf === BANANA_TXT_HEADER) return { relPath, text };

  const spalten = kopf.split("\t").map((sp) => sp.trim());
  if (BANANA_ALT_SPALTEN.every((sp) => spalten.includes(sp))) {
    await sichereAlteBuchungsdatei(text);
    const neu = konvertiereAlteBuchungen(zeilen.slice(1), spalten);
    return { relPath, text: [BANANA_TXT_HEADER, ...neu].join("\n") + "\n" };
  }

  throw new Error("buchungen.txt hat eine unbekannte Kopfzeile – bitte die Datei auf Nextcloud prüfen.");
}

// Hängt die Buchung an den von bereiteBuchungsdateiVor() vorbereiteten Text
// und schreibt die Datei. Betrag immer positiv; bei einer Umbuchung ohne
// Datei ist Doc "-", der MwSt-Code ist dort immer leer.
async function schreibeBananaBuchung(vorbereitet, entry) {
  const row = [
    entry.date,
    entry.purpose,
    entry.belegnummer,
    entry.soll,
    entry.haben,
    entry.amount.toFixed(2),
    entry.mwst
  ].map(tsvField).join("\t");

  const updated = UTF8_BOM + vorbereitet.text.replace(/\n?$/, "\n") + row + "\n";
  const putRes = await bananaTxtPut(vorbereitet.relPath, updated);
  if (!putRes.ok) throw new Error(`Buchung schreiben fehlgeschlagen (${putRes.status})`);
}

// Erkennt Belegdateien im Zielordner am Namensschema
// "[Belegnummer] [Bezeichnung].ext" (siehe saveReceiptEntry()), z.B.
// "26-A003 KUARIO Quittung.pdf" -- andere Dateien (insbesondere
// buchungen.txt) matchen nicht und werden dadurch automatisch ausgeschlossen.
const BELEG_FILENAME_RE = /^(\d{2}-([AEU])(\d{3})) (.+)\.[a-zA-Z0-9]+$/;

function parseBelegFilename(filename) {
  const m = BELEG_FILENAME_RE.exec(filename);
  if (!m) return null;
  return { belegnummer: m[1], typ: BELEG_TYP_FUER_BUCHSTABE[m[2]], num: parseInt(m[3], 10), description: m[4] };
}

// Quelle der Wahrheit für "welche Belege gibt es" sind die tatsächlich im
// Ordner liegenden Dateien -- kein Betrag hier: der stünde nur in
// buchungen.txt, die aber z.B. nach einem Banana-Import geleert werden kann
// und für ältere Belege oft gar nicht (mehr) den passenden Eintrag hat --
// eine Betragsspalte wäre dadurch meist leer. Nummer + Bezeichnung reichen
// als schneller Überblick.
async function fetchRecentReceiptRows() {
  const filenames = await listReceiptFolderFilenames();
  return filenames
    .map(parseBelegFilename)
    .filter(Boolean);
}

function receiptRowHtml(row) {
  return `<tr><td>${escapeHtml(row.belegnummer)}</td><td>${escapeHtml(row.description)}</td></tr>`;
}

function renderReceiptList(tbodyId, rows, emptyMessage) {
  const tbody = document.getElementById(tbodyId);
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="2">${emptyMessage}</td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map(receiptRowHtml).join("");
}

async function refreshRecentReceipts() {
  if (!isConfigured() || !navigator.onLine) return;
  try {
    await ensureReceiptFolder();
    const rows = await fetchRecentReceiptRows();
    const ausgaben = rows.filter((r) => r.typ === "Ausgabe").sort((a, b) => b.num - a.num).slice(0, 5);
    const einnahmen = rows.filter((r) => r.typ === "Einnahme").sort((a, b) => b.num - a.num).slice(0, 2);
    renderReceiptList("recentAusgabenBody", ausgaben, "Noch keine Ausgaben erfasst.");
    renderReceiptList("recentEinnahmenBody", einnahmen, "Noch keine Einnahmen erfasst.");
  } catch (err) {
    console.warn("Letzte Belege konnten nicht geladen werden:", err);
    renderReceiptList("recentAusgabenBody", [], "Fehler beim Laden.");
    renderReceiptList("recentEinnahmenBody", [], "Fehler beim Laden.");
  }
}

// Passende MwSt/USt-Codes je nach Einnahme/Ausgabe -- Umsatzsteuer- und
// Vorsteuer-Codes schliessen sich in Banana gegenseitig aus. Erste Option
// ist immer "Kein MwSt-Code" (leerer Wert), vorgewählt bleibt M81/V81. Bei
// einer Umbuchung ist das Feld ausgeblendet und der Wert leer.
function renderReceiptMwstOptions(typ) {
  const mwstSelect = document.getElementById("receiptMwst");
  const codes = MWST_CODES[typ] || [];
  document.getElementById("receiptMwstBlock").hidden = typ === "Umbuchung";
  mwstSelect.innerHTML =
    '<option value="">Kein MwSt-Code</option>' +
    codes.map(([code, label]) => `<option value="${escapeHtml(code)}">${escapeHtml(label)}</option>`).join("");
  mwstSelect.value = typ === "Einnahme" ? "V81" : typ === "Ausgabe" ? "M81" : "";
}

// Baut eines der beiden Kontofelder (Soll links, Haben rechts) für die
// gewählte Art auf: Frage im Label, nur die passenden Gruppen aus
// BELEG_ARTEN, in deren Reihenfolge und mit Überschrift je Gruppe. Das
// <select> wird dabei geleert -- wer einen Wert behalten will, setzt ihn
// danach (onReceiptTypChange()).
function renderKontoFeld(seite, typ) {
  const regel = BELEG_ARTEN[typ][seite];
  const select = document.getElementById(seite === "soll" ? "receiptSoll" : "receiptHaben");
  document.getElementById(seite === "soll" ? "receiptSollFrage" : "receiptHabenFrage").textContent = regel.frage;
  const optionsHtml = (items) =>
    items.map(([code, label]) => `<option value="${escapeHtml(code)}">${escapeHtml(code)} – ${escapeHtml(label)}</option>`).join("");
  const body = regel.gruppen
    .map((name) => {
      const items = KONTENPLAN[name] || [];
      if (!items.length) return "";
      const titel = (regel.titel && regel.titel[name]) || name;
      return `<optgroup label="${escapeHtml(titel)}">${optionsHtml(items)}</optgroup>`;
    })
    .join("");
  select.innerHTML = '<option value="">– wählen –</option>' + body;
  syncCombo(select);
}

function renderKontoFelder(typ) {
  renderKontoFeld("soll", typ);
  renderKontoFeld("haben", typ);
}

// Foto oder PDF ist nur bei einer Umbuchung freiwillig -- dafür gibt es oft
// kein Dokument.
function zeigeDateiFreiwillig(typ) {
  document.getElementById("receiptFileOptional").hidden = typ !== "Umbuchung";
}

// ---------- Suchbare Auswahl (Soll/Haben) ----------
//
// Beide Listen sind lang (der Kontenplan samt Projektzeilen), und ein
// natives <select> lässt darin nur scrollen bzw.
// per Anfangsbuchstabe springen -- gesucht wird aber nach dem, was man im
// Kopf hat ("post", "modell", "6500"). Über dem <select> liegt deshalb ein
// Textfeld, das beim Tippen filtert, und zwar über Code UND Bezeichnung.
//
// Das <select> bleibt die Quelle der Wahrheit und steht weiterhin im DOM
// (nur ausgeblendet): saveReceiptEntry() liest unverändert .value,
// openReceiptEntry() setzt unverändert .value = "". Nach jeder Änderung von
// aussen (neue Optionen, zurückgesetzter Wert) ruft man syncCombo().

// "Büromaterial" soll sowohl auf "büro" als auch auf "buro" und "buero"
// anspringen -- die Bezeichnungen sind voller Umlaute, die Suche soll aber
// nicht davon abhängen, wie jemand tippt. Deshalb steht im Heuhaufen beides:
// einmal ohne Umlautzeichen (NFD, Zeichen weggeworfen) und einmal
// ausgeschrieben. Der Suchbegriff wird nur entumlautet und trifft so auf die
// eine oder die andere Hälfte.
function comboFold(text) {
  const klein = String(text).toLowerCase();
  return klein.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function comboHeuhaufen(text) {
  const klein = String(text).toLowerCase();
  const ausgeschrieben = klein
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");
  return comboFold(klein) + "\n" + ausgeschrieben;
}

// Jeder Begriff muss irgendwo vorkommen (Reihenfolge egal) -- "6500 mat"
// und "mat 6500" finden beide "6500 – Büromaterial".
function comboPasst(heuhaufen, begriffe) {
  return begriffe.every((b) => heuhaufen.includes(b));
}

// Rang eines Treffers: wer am Anfang oder am Wortanfang passt, steht oben.
// "modell" soll das "Modelldepot Wettbewerbe" bringen und nicht
// "Abgeschriebene Modelldepots" -- beides enthält die Buchstabenfolge, nur
// eines heisst so. 0 = Zeile beginnt damit (meist der Code: "1010"),
// 1 = irgendein Wort beginnt damit, 2 = kommt bloss irgendwo vor.
function comboRang(heuhaufen, suche) {
  if (!suche) return 0;
  const pos = heuhaufen.indexOf(suche);
  if (pos < 0) return 9999;
  const stufe = pos === 0 ? 0 : /[^a-z0-9]/.test(heuhaufen[pos - 1]) ? 1 : 2;
  // Innerhalb derselben Stufe entscheidet, wie weit vorne der Treffer steht:
  // "modell" sitzt in "1170 – Modelldepot Wettbewerbe" direkt am
  // Bezeichnungsanfang, in "6651 – Abgeschriebene Modelldepots" erst im
  // zweiten Wort. Beides sind Wortanfänge, gemeint ist das erste.
  return stufe * 1000 + Math.min(pos, 999);
}

function macheSuchbar(select) {
  const wrap = document.createElement("div");
  wrap.className = "combo";
  select.parentNode.insertBefore(wrap, select);
  wrap.appendChild(select);

  const input = document.createElement("input");
  input.type = "text";
  input.className = "combo-input";
  input.placeholder = "– wählen –";
  input.autocomplete = "off";
  input.setAttribute("autocapitalize", "off");
  input.setAttribute("autocorrect", "off");
  input.setAttribute("spellcheck", "false");
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-expanded", "false");
  const liste = document.createElement("div");
  liste.className = "combo-liste hidden";
  wrap.append(input, liste);

  let treffer = [];  // aktuell angezeigte Optionen
  let aktiv = -1;    // Index in treffer (Tastatur-Hervorhebung)
  let query = "";

  const istOffen = () => !liste.classList.contains("hidden");

  // Die Leer-Option ("– wählen –") bleibt draussen: sie ist der Platzhalter
  // des Textfelds, als Listeneintrag wäre sie nur Rauschen.
  const optionen = () =>
    Array.from(select.options)
      .filter((o) => o.value !== "")
      .map((o) => ({
        value: o.value,
        text: o.textContent,
        gruppe: o.parentNode && o.parentNode.tagName === "OPTGROUP" ? o.parentNode.label : "",
        heuhaufen: comboHeuhaufen(o.textContent)
      }));

  function zeigeAuswahl() {
    const gewaehlt = select.selectedIndex >= 0 ? select.options[select.selectedIndex] : null;
    input.value = gewaehlt && gewaehlt.value !== "" ? gewaehlt.textContent : "";
  }

  function zeichne() {
    const suche = comboFold(query).trim();
    const begriffe = suche.split(/\s+/).filter(Boolean);
    const gefunden = optionen()
      .filter((o) => comboPasst(o.heuhaufen, begriffe))
      .map((o, i) => ({ ...o, rang: comboRang(o.heuhaufen, begriffe.length === 1 ? suche : ""), reihe: i }));
    // Gruppen bleiben zusammen (sonst wäre die Überschrift sinnlos), aber die
    // Gruppe mit dem besten Treffer steht oben -- sonst versteckt sich die
    // genau passende Zeile unter einer langen Aufwandliste.
    const besterRang = new Map();
    gefunden.forEach((o) => {
      if (!besterRang.has(o.gruppe) || o.rang < besterRang.get(o.gruppe)) besterRang.set(o.gruppe, o.rang);
    });
    treffer = gefunden.sort(
      (a, b) =>
        besterRang.get(a.gruppe) - besterRang.get(b.gruppe) ||
        (a.gruppe === b.gruppe ? 0 : a.reihe - b.reihe) ||
        a.rang - b.rang ||
        a.reihe - b.reihe
    );
    // Ohne Eingabe auf dem bereits Gewählten stehen bleiben, sonst auf dem
    // ersten Treffer -- so übernimmt Enter immer das Naheliegendste.
    const gewaehltIdx = treffer.findIndex((o) => o.value === select.value);
    aktiv = begriffe.length === 0 && gewaehltIdx >= 0 ? gewaehltIdx : treffer.length ? 0 : -1;
    let html = "";
    let letzteGruppe = null;
    treffer.forEach((o, i) => {
      if (o.gruppe !== letzteGruppe) {
        letzteGruppe = o.gruppe;
        if (o.gruppe) html += `<div class="combo-gruppe">${escapeHtml(o.gruppe)}</div>`;
      }
      html += `<div class="combo-eintrag${i === aktiv ? " aktiv" : ""}" data-i="${i}">${escapeHtml(o.text)}</div>`;
    });
    liste.innerHTML = html || '<div class="combo-leer">Kein Treffer</div>';
    zeigeAktiv();
  }

  function zeigeAktiv() {
    const el = liste.querySelector(".combo-eintrag.aktiv");
    if (el) el.scrollIntoView({ block: "nearest" });
  }

  function oeffne() {
    query = "";
    zeichne();
    liste.classList.remove("hidden");
    input.setAttribute("aria-expanded", "true");
    // Im Bottom-Sheet (overflow-y: auto) hängt die Liste sonst unter dem
    // sichtbaren Rand, wenn das Feld weit unten steht.
    liste.scrollIntoView({ block: "nearest" });
  }

  function schliesse() {
    liste.classList.add("hidden");
    input.setAttribute("aria-expanded", "false");
    aktiv = -1;
  }

  function waehle(i) {
    const o = treffer[i];
    if (!o) return;
    select.value = o.value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    schliesse();
    zeigeAuswahl();
  }

  function bewege(richtung) {
    if (!treffer.length) return;
    aktiv = (aktiv + richtung + treffer.length) % treffer.length;
    liste.querySelectorAll(".combo-eintrag").forEach((el, i) => el.classList.toggle("aktiv", i === aktiv));
    zeigeAktiv();
  }

  function oeffneUndMarkiere() {
    oeffne();
    input.select(); // Tippen ersetzt die bisherige Auswahl, statt sie zu ergänzen
  }
  input.addEventListener("focus", oeffneUndMarkiere);
  // Auch bei schon gesetztem Fokus: nach Escape (oder nach einer Auswahl)
  // bleibt der Fokus im Feld, ein Antippen muss die Liste wieder öffnen.
  input.addEventListener("click", () => { if (!istOffen()) oeffneUndMarkiere(); });
  input.addEventListener("input", () => {
    query = input.value;
    if (!istOffen()) liste.classList.remove("hidden");
    zeichne();
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!istOffen()) return oeffne();
      bewege(e.key === "ArrowDown" ? 1 : -1);
    } else if (e.key === "Enter") {
      if (!istOffen() || aktiv < 0) return;
      e.preventDefault(); // nicht das Formular abschicken, nur übernehmen
      waehle(aktiv);
    } else if (e.key === "Escape") {
      if (!istOffen()) return;
      e.stopPropagation(); // nur die Liste schliessen, nicht den ganzen Dialog
      schliesse();
      zeigeAuswahl();
    }
  });
  // pointerdown statt click: so wandert der Fokus gar nicht erst weg, der
  // Eintrag wird also nicht vom blur-Ausblenden überholt (Handy wie Maus).
  liste.addEventListener("pointerdown", (e) => {
    const eintrag = e.target.closest(".combo-eintrag");
    if (!eintrag) return;
    e.preventDefault();
    waehle(Number(eintrag.dataset.i));
  });
  input.addEventListener("blur", () => {
    // Kurz warten, falls doch ein Klick unterwegs ist (ältere Browser ohne
    // Pointer-Events).
    setTimeout(() => {
      if (!istOffen()) return;
      schliesse();
      zeigeAuswahl();
    }, 120);
  });

  select._combo = { sync: () => { schliesse(); zeigeAuswahl(); } };
  zeigeAuswahl();
}

// Nach jeder Änderung am <select> von aussen aufrufen (neue Optionen oder
// zurückgesetzter Wert) -- ohne Suchfeld (noch nicht initialisiert) ein No-op.
function syncCombo(select) {
  if (select && select._combo) select._combo.sync();
}

// Die zuletzt gewählte Art -- beim Wechsel entscheidet sie, was mit den
// beiden Kontofeldern passiert.
let receiptTypVorher = "Ausgabe";

// Zwischen Ausgabe und Einnahme wandert das gewählte Geldkonto auf die
// andere Seite mit (bei Ausgabe steht es rechts, bei Einnahme links), das
// andere Feld wird geleert. Von oder zu Umbuchung werden beide geleert.
function onReceiptTypChange() {
  const neu = document.getElementById("receiptTyp").value;
  const alt = receiptTypVorher;
  const soll = document.getElementById("receiptSoll");
  const haben = document.getElementById("receiptHaben");
  let sollNeu = "";
  let habenNeu = "";
  if (alt === "Ausgabe" && neu === "Einnahme") sollNeu = haben.value;
  if (alt === "Einnahme" && neu === "Ausgabe") habenNeu = soll.value;
  renderKontoFelder(neu);
  soll.value = sollNeu;
  haben.value = habenNeu;
  syncCombo(soll);
  syncCombo(haben);
  renderReceiptMwstOptions(neu);
  zeigeDateiFreiwillig(neu);
  receiptTypVorher = neu;
}

// Ein Konto, dessen Nummer mit 2 beginnt, ist auf der Sachkonto-Seite die
// MWST -- darauf gehört kein MwSt-Code. Die Auswahl springt einmal um und
// bleibt danach von Hand änderbar.
function onReceiptKontoChange(e) {
  const typ = document.getElementById("receiptTyp").value;
  const seite = e.target.id === "receiptSoll" ? "soll" : "haben";
  if (BELEG_ARTEN[typ].sachkonto !== seite) return;
  if (/^2/.test(e.target.value)) document.getElementById("receiptMwst").value = "";
}

function openReceiptEntry() {
  document.getElementById("receiptFile").value = "";
  document.getElementById("receiptFileName").textContent = "";
  document.getElementById("receiptDate").value = formatDate(new Date());
  document.getElementById("receiptTyp").value = "Ausgabe";
  receiptTypVorher = "Ausgabe";
  document.getElementById("receiptAmount").value = "";
  renderKontoFelder("Ausgabe"); // beide Listen mit dem aktuell bekannten Stand neu aufbauen (und leeren)
  renderReceiptMwstOptions("Ausgabe");
  zeigeDateiFreiwillig("Ausgabe");
  zeigeKontenplanHinweis();
  document.getElementById("receiptPurpose").value = "";
  document.getElementById("receiptResult").textContent = "";
  document.getElementById("receiptResult").className = "test-result";
  document.getElementById("receiptOverlay").classList.remove("hidden");
}

function closeReceiptEntry() {
  document.getElementById("receiptOverlay").classList.add("hidden");
}

function onReceiptFileChange(e) {
  const file = e.target.files[0];
  document.getElementById("receiptFileName").textContent = file ? file.name : "";
}

async function saveReceiptEntry() {
  const resultEl = document.getElementById("receiptResult");
  const setErr = (msg) => {
    resultEl.textContent = msg;
    resultEl.className = "test-result err";
  };

  if (!isConfigured()) return setErr("Bitte zuerst Nextcloud in den Einstellungen einrichten.");
  if (!navigator.onLine) return setErr("Keine Internetverbindung – Beleg erfassen braucht Online-Zugriff.");

  const file = document.getElementById("receiptFile").files[0];
  const date = document.getElementById("receiptDate").value;
  const typ = document.getElementById("receiptTyp").value;
  const regel = BELEG_ARTEN[typ];
  const amountRaw = document.getElementById("receiptAmount").value;
  const amount = parseFloat(amountRaw);
  // Eine Umbuchung bekommt nie einen MwSt-Code -- auch nicht, falls im
  // ausgeblendeten Feld noch einer steht.
  const mwst = typ === "Umbuchung" ? "" : document.getElementById("receiptMwst").value;
  const soll = document.getElementById("receiptSoll").value;
  const haben = document.getElementById("receiptHaben").value;
  const purpose = document.getElementById("receiptPurpose").value.trim();

  if (!file && typ !== "Umbuchung") return setErr("Bitte ein Foto oder PDF auswählen.");
  if (!date) return setErr("Bitte ein Datum wählen.");
  if (!purpose) return setErr("Bitte einen Verwendungszweck eingeben.");
  if (!amountRaw || isNaN(amount) || amount <= 0) return setErr("Bitte einen Betrag grösser als 0 eingeben.");
  if (!soll) return setErr(regel.soll.fehler);
  if (!haben) return setErr(regel.haben.fehler);
  if (soll === haben) return setErr("Soll und Haben dürfen nicht dasselbe Konto sein.");

  const saveBtn = document.getElementById("saveReceiptBtn");
  saveBtn.disabled = true;
  resultEl.textContent = "Wird gespeichert…";
  resultEl.className = "test-result";

  try {
    await ensureReceiptFolder();
    // Erst die Buchungsdatei prüfen und vorbereiten (Kopfzeile, alter
    // Aufbau): bricht das ab, liegt noch kein PDF ohne Buchung im Ordner.
    const buchungsdatei = await bereiteBuchungsdateiVor();

    // Eine Umbuchung ohne Datei bekommt keine Belegnummer (Doc "-") und
    // lädt nichts hoch -- es wird nur die Buchung geschrieben.
    let belegnummer = "-";
    if (file) {
      belegnummer = await nextBelegnummer(typ);
      const shortPurpose = sanitizeForFilename(purpose) || "Beleg";

      // Fotos vor der Ablage vereinheitlicht als PDF speichern; ist die Datei
      // bereits ein PDF, unverändert lassen.
      const isImage = file.type.startsWith("image/");
      let uploadBlob = file;
      let ext = fileExtension(file);
      let uploadContentType = file.type || "application/octet-stream";
      if (isImage) {
        resultEl.textContent = "Wandle Foto in PDF um…";
        uploadBlob = await imageFileToPdfBlob(file);
        ext = "pdf";
        uploadContentType = "application/pdf";
      }

      const filename = `${belegnummer} ${shortPurpose}.${ext}`;
      const relPath = davPath([...receiptDavSegments(), filename].join("/"));

      const uploadRes = await proxyFetch(relPath, {
        method: "PUT",
        headers: { ...authHeader(), "Content-Type": uploadContentType },
        body: uploadBlob
      });
      if (!uploadRes.ok) throw new Error(`Hochladen fehlgeschlagen (${uploadRes.status})`);
    }

    await schreibeBananaBuchung(buchungsdatei, { date, belegnummer, soll, haben, amount, mwst, purpose });

    resultEl.textContent = file ? `Beleg ${belegnummer} gespeichert.` : "Umbuchung gespeichert.";
    resultEl.className = "test-result ok";
    refreshRecentReceipts();
    setTimeout(closeReceiptEntry, 1200);
  } catch (err) {
    setErr("Fehler: " + err.message);
  } finally {
    saveBtn.disabled = false;
  }
}

// ---------- Init ----------

function init() {
  initSettingsUI({
    checkRelPath: bananaTxtRelativePath,
    ensureFolderFn: ensureReceiptFolder,
    onSaved: () => { refreshReceiptMasterData(); refreshRecentReceipts(); }
  });

  document.getElementById("helpBtn").addEventListener("click", () => document.getElementById("helpOverlay").classList.remove("hidden"));
  document.getElementById("closeHelp").addEventListener("click", () => document.getElementById("helpOverlay").classList.add("hidden"));

  // Soll und Haben bekommen ein Suchfeld (lange Listen) -- Art und
  // MwSt-Code bleiben native <select>, die haben eine Handvoll Einträge.
  macheSuchbar(document.getElementById("receiptSoll"));
  macheSuchbar(document.getElementById("receiptHaben"));
  document.getElementById("receiptSoll").addEventListener("change", onReceiptKontoChange);
  document.getElementById("receiptHaben").addEventListener("change", onReceiptKontoChange);

  document.getElementById("receiptEntryBtn").addEventListener("click", openReceiptEntry);
  document.getElementById("closeReceipt").addEventListener("click", closeReceiptEntry);
  document.getElementById("cancelReceiptBtn").addEventListener("click", closeReceiptEntry);
  document.getElementById("saveReceiptBtn").addEventListener("click", saveReceiptEntry);
  document.getElementById("receiptFile").addEventListener("change", onReceiptFileChange);
  document.getElementById("receiptTyp").addEventListener("change", onReceiptTypChange);

  window.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      refreshReceiptMasterData();
      refreshRecentReceipts();
    }
  });

  initKmTool(); // Kilometer-Quittung, siehe km.js

  setInterval(refreshReceiptMasterData, 60000); // Kontenplan/MwSt-Codes alle 60s neu laden
  refreshReceiptMasterData();
  refreshRecentReceipts();

  registerServiceWorkerWithAutoUpdate();
}

document.addEventListener("DOMContentLoaded", init);
