/* ============================================================
   Zeiterfassung — Kern: Zustand, Zustandsautomat, CSV und Sync.

   Diese Datei wird von ZWEI Seiten geladen: von der Zeiterfassung selbst
   (app.js, die Oberfläche) und von der Startseite (start.js im Repo-Root,
   Karte "Jetzt erfassen"). Beide sehen damit garantiert denselben Zustand
   und dieselbe Logik -- der Zustand liegt im localStorage (Origin-weit),
   die Logik steht nur hier. Wer am Zähler oder an der CSV etwas ändert,
   ändert es für beide.

   Keine DOM-Zugriffe hier: was die Oberfläche nach einer Änderung tun soll,
   hängt sie als zeitHooks ein (Zeiterfassung: render/renderSyncLine,
   Startseite: ihre Karte neu zeichnen).
   Braucht ../shared/common.js (loadJSON, proxyFetch, personName usw.).
   ============================================================ */

// Haken für die Oberfläche -- wer die Datei lädt, setzt sie beim Start.
let zeitHooks = { geaendert: () => {}, sync: () => {} };

const LS_KEYS = {
  current: "zeit_current",
  entries: "zeit_entries",              // alle lokal bekannten Einträge (für "Heute")
  dirtyBuckets: "zeit_dirty_buckets",   // "Datum|Projekt"-Kombis, die noch synchronisiert werden müssen
  comments: "zeit_comments"             // Kommentare pro "Datum|Projekt"
};

// Zielordner innerhalb der persönlichen Nextcloud-Dateien, mit "/" getrennt.
// Wird bei Bedarf komplett angelegt (Ebene für Ebene).
const TARGET_FOLDER_PATH = appModuleFolderPath("Zeiterfassung");

let current = loadJSON(LS_KEYS.current, null);       // { action: 'Neubau Werkhof'|'STOP', start: ISOString }
let entries = loadJSON(LS_KEYS.entries, []);          // { id, date, start, end, durationSec, projectId }
let dirtyBuckets = loadJSON(LS_KEYS.dirtyBuckets, []); // ["2026-08-13|Neubau Werkhof", ...] -- Projektname, siehe Kommentar bei projectColor()
let comments = loadJSON(LS_KEYS.comments, {});         // { "2026-08-13|Neubau Werkhof": "Kommentartext" }


// ---------- Utilities ----------

function saveState() {
  saveJSON(LS_KEYS.current, current);
  saveJSON(LS_KEYS.entries, entries);
  saveJSON(LS_KEYS.dirtyBuckets, dirtyBuckets);
  saveJSON(LS_KEYS.comments, comments);
}
function formatTime(d) {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
function formatHMS(totalSec) {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = Math.floor(totalSec % 60);
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}
function formatHM(totalSec) {
  const h = Math.floor(totalSec / 3600);
  const m = Math.round((totalSec % 3600) / 60);
  return h > 0 ? `${h} h ${pad(m)} min` : `${m} min`;
}

// ---------- Zustandsautomat ----------

function handleButton(action) {
  const now = new Date();
  closeCurrentSession(now);

  // "Pause" gab es früher zusätzlich, tat aber exakt dasselbe wie "Stop"
  // (laufenden Zähler beenden, keinen neuen starten) -- der zweite Knopf
  // stiftete nur Verwirrung und ist deshalb entfallen.
  if (action === "STOP") {
    current = null;
  } else {
    current = { action, start: now.toISOString() };
  }
  saveState();
  zeitHooks.geaendert();
  trySync();
}

// Aktionen ("Projekt-IDs" im weiteren Sinne) sind schlicht der Projektname
// selbst (oder "STOP") -- siehe stringHash() in app.js für die Begründung.
function projectLabel(action) {
  return action || "";
}

function bucketKey(date, project) {
  return `${date}|${project}`;
}

function markDirty(key) {
  if (!dirtyBuckets.includes(key)) dirtyBuckets.push(key);
}

function closeCurrentSession(now) {
  if (!current) return;
  const start = new Date(current.start);
  const durationSec = Math.round((now - start) / 1000);
  if (durationSec < 5) return; // Miniklicks (Versehen) nicht loggen

  const date = formatDate(start);
  const projectId = current.action; // Projektname, siehe Kommentar bei stringHash() oben
  const entry = { id: uid(), date, start: formatTime(start), end: formatTime(now), durationSec, projectId };
  entries.push(entry);
  markDirty(bucketKey(date, projectId));
}

const CSV_HEADER = "Datum,Projekt,Dauer_Min,Kommentar,Person,ProjektID";

function csvField(v) {
  const s = String(v ?? "");
  if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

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
    return { date, project, durationMin, comment: comment || "", person: person || "", projectId: projectId || "" };
  });
}

function rowToCsvLine(row) {
  return [row.date, row.project, row.durationMin, row.comment || "", row.person || "", row.projectId || ""]
    .map(csvField)
    .join(",");
}

function sumDurationSec(date, projectId) {
  return entries
    .filter((e) => e.date === date && e.projectId === projectId)
    .reduce((sum, e) => sum + e.durationSec, 0);
}

// ---------- WebDAV Sync ----------

function davSegments() {
  return ncSegments(TARGET_FOLDER_PATH);
}

function davFileRelativePath() {
  const year = new Date().getFullYear();
  return davPath([...davSegments(), `zeiterfassung_${year}.csv`].join("/"));
}

function ensureFolder() {
  return ensureFolderPath(davSegments());
}

let syncing = false;

async function trySync() {
  if (syncing) return;
  if (!isConfigured()) { zeitHooks.sync(); return; }
  if (dirtyBuckets.length === 0) { zeitHooks.sync(); return; }
  if (!navigator.onLine) { zeitHooks.sync(); return; }

  syncing = true;
  try {
    await ensureFolder();

    const relPath = davFileRelativePath();
    let existingText = "";
    const getRes = await proxyFetch(relPath, { method: "GET", headers: authHeader() });
    if (getRes.status === 200) {
      existingText = await getRes.text();
    } else if (getRes.status === 404) {
      existingText = CSV_HEADER + "\n";
    } else {
      throw new Error(`Lesen fehlgeschlagen (${getRes.status})`);
    }

    const rows = parseCsvRows(existingText);
    const person = personName();
    const keysToSync = [...dirtyBuckets];

    keysToSync.forEach((key) => {
      const sepIdx = key.indexOf("|");
      const date = key.slice(0, sepIdx);
      const projectId = key.slice(sepIdx + 1);
      const totalSec = sumDurationSec(date, projectId);
      const comment = comments[key] || "";
      const idx = rows.findIndex((r) => r.date === date && r.projectId === projectId && r.person === person);

      // Alle Einträge für diesen Bucket wurden gelöscht (siehe
      // deleteBucketEntries()) -> Zeile aus der CSV entfernen statt mit 0
      // Minuten weiterzuführen.
      if (totalSec <= 0 && !comment) {
        if (idx >= 0) rows.splice(idx, 1);
        return;
      }

      const durationMin = (totalSec / 60).toFixed(2);
      const name = projectLabel(projectId); // aktuellen Namen zum Sync-Zeitpunkt auflösen
      const rowObj = { date, project: name, durationMin, comment, person, projectId };
      if (idx >= 0) rows[idx] = rowObj;
      else rows.push(rowObj);
    });

    const updated = CSV_HEADER + "\n" + rows.map(rowToCsvLine).join("\n") + "\n";

    const putRes = await proxyFetch(relPath, {
      method: "PUT",
      headers: { ...authHeader(), "Content-Type": "text/csv" },
      body: updated
    });
    if (!putRes.ok) throw new Error(`Schreiben fehlgeschlagen (${putRes.status})`);

    dirtyBuckets = dirtyBuckets.filter((k) => !keysToSync.includes(k));
    saveState();
    zeitHooks.sync();
  } catch (err) {
    console.warn("Sync fehlgeschlagen:", err);
    zeitHooks.sync();
  } finally {
    syncing = false;
  }
}
