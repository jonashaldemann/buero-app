/* ============================================================
   Startseite — die Übersicht unter den App-Kacheln (nur Desktop).

   Auf dem Handy bleibt die Startseite der reine Launcher: dort wird
   NICHTS von hier geladen (siehe istDesktop()). Auf breiten Bildschirmen
   kommen Kopfzeile (Datum, Sync-Punkt), Zähler-Badges auf den Kacheln und
   fünf Karten dazu. Jede Karte lädt für sich: ein Platzhalter beim Laden,
   eine kurze Meldung bei einem Fehler -- die übrigen Karten und die
   Kacheln merken davon nichts.

   Alles läuft über proxyFetch() aus shared/common.js, der Demomodus kommt
   also automatisch mit. Der Zähler ("Jetzt erfassen") benutzt die Logik
   der Zeiterfassung selbst (zeiterfassung/zeit-core.js): handleButton(),
   current, entries, trySync() -- hier gibt es keine zweite Fassung davon.
   ============================================================ */

const DESKTOP_MEDIA = window.matchMedia("(min-width: 1024px)");
function istDesktop() {
  return DESKTOP_MEDIA.matches;
}

// Projektfarben der Stundenauswertung: die ersten drei fest, alles Übrige
// in Greige. Hat die Timeline dem Projekt schon eine Farbe gegeben, gilt
// die -- so sieht ein Projekt überall gleich aus.
const PROJEKT_FARBEN = ["#4F7089", "#BF9B4F", "#3F7A78"];
const FARBE_UEBRIGE = "#C9C1B3";
const FARBE_FERIEN = "#B7AFA0"; // wie VACATION_COLOR in timeline/app.js

const MODUL_ICONS = {
  baukosten: { farbe: "#3F7A78", pfad: "M6 2h12a2 2 0 012 2v16a2 2 0 01-2 2H6a2 2 0 01-2-2V4a2 2 0 012-2zm2 4h8v1.6H8V6zm0 3.6h5.5v1.6H8V9.6zm0 3.6h7V15H8v-1.8zm4 4.4h4V19h-4v-1.4z" },
  offerten: { farbe: "#BF9B4F", pfad: "M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z" },
  protokoll: { farbe: "#8A7458", pfad: "M19 3h-4.18C14.4 1.84 13.3 1 12 1c-1.3 0-2.4.84-2.82 2H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2V5a2 2 0 00-2-2zm-7 0c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm2 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z" }
};
function modulIcon(modul) {
  const m = MODUL_ICONS[modul];
  return `<span class="st-mini-icon" style="background:${m.farbe}"><svg viewBox="0 0 24 24" width="18" height="18"><path d="${m.pfad}" fill="currentColor"/></svg></span>`;
}

// ---------- Wer bin ich, welche Projekte ----------

let ich = null; // { key, name } aus config.json oder null
// Die CSV trägt den Anzeigenamen (personName()); nur im Demomodus steht
// dort die Demo-Person, nicht "Demo".
function meinCsvName() {
  return istDemo() && ich ? ich.name : personName();
}
function vorname(name) {
  return String(name || "").trim().split(/\s+/)[0] || "";
}
function personAusKey(key) {
  return (appConfig.mitarbeitende || []).find((m) => m.key === key) || null;
}
// "Wohnhaus Seestrasse" -> "014 Wohnhaus Seestrasse", wenn die Projektliste
// die Nummer kennt. Die Zeiterfassung speichert nur den Namen.
function projektMitNummer(name) {
  const p = (appConfig.projekte || []).find((x) => x.name === name);
  return p && /^\d{3}$/.test(p.id) ? `${p.id} ${p.name}` : name;
}

// ---------- Kleine Helfer ----------

const WOCHENTAGE = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

function kalenderwoche(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const tag = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - tag);
  const jahrStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t - jahrStart) / 86400000 + 1) / 7);
}
function heuteIso() {
  return formatDate(new Date());
}
function stunden(min) {
  const h = min / 60;
  return `${(Math.round(h * 10) / 10).toLocaleString("de-CH", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} h`;
}
function tagMonat(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? `${m[3]}.${m[2]}.` : "";
}
function wochentagVon(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? WOCHENTAGE[new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getDay()] : "";
}
// "heute 14:05", "gestern", "Di", "letzte Woche", "28.10."
function wannText(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d)) return "";
  const heute = new Date();
  const tage = Math.round((new Date(heute.getFullYear(), heute.getMonth(), heute.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
  if (tage <= 0) return `heute ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (tage === 1) return "gestern";
  if (tage < 7) return WOCHENTAGE[d.getDay()];
  if (tage < 14) return "letzte Woche";
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.`;
}

function karte(id) {
  return document.getElementById(id);
}
function zeigeFehler(id, text) {
  const el = karte(id);
  if (el) el.innerHTML = `<div class="st-fehler">${escapeHtml(text)}</div>`;
}

// PROPFIND auf einen Modulordner: Dateinamen (und, wenn der Server sie
// liefert, das Änderungsdatum). Im Demomodus fehlt getlastmodified.
const PROPFIND_LISTE =
  '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:displayname/><d:getlastmodified/></d:prop></d:propfind>';
async function listeOrdner(modulOrdner) {
  const relPath = davPath(ncSegments(appModuleFolderPath(modulOrdner)).join("/") + "/");
  const res = await proxyFetch(relPath, {
    method: "PROPFIND",
    headers: { ...authHeader(), Depth: "1", "Content-Type": "application/xml" },
    body: PROPFIND_LISTE
  });
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`Ordner ${modulOrdner}: Status ${res.status}`);
  const doc = new DOMParser().parseFromString(await res.text(), "application/xml");
  return Array.from(doc.getElementsByTagNameNS("DAV:", "response"))
    .map((r) => {
      const href = (r.getElementsByTagNameNS("DAV:", "href")[0] || {}).textContent || "";
      const lm = r.getElementsByTagNameNS("DAV:", "getlastmodified")[0];
      return {
        name: decodeURIComponent(href.replace(/\/$/, "").split("/").pop() || ""),
        istOrdner: href.endsWith("/"),
        geaendert: lm && lm.textContent ? new Date(lm.textContent).toISOString() : ""
      };
    })
    .filter((e) => !e.istOrdner && e.name);
}
async function holeJson(modulOrdner, name) {
  const relPath = davPath([...ncSegments(appModuleFolderPath(modulOrdner)), name].join("/"));
  const res = await proxyFetch(relPath, { method: "GET", headers: authHeader() });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${name}: Status ${res.status}`);
  const text = await res.text();
  return text.trim() ? JSON.parse(text) : null;
}

// ---------- Kopfzeile ----------

function renderKopf() {
  const name = appConfig.bueroName || "Büro";
  document.title = name;
  document.getElementById("bueroTitel").textContent = name;
  const d = new Date();
  document.getElementById("startDatum").textContent =
    `${WOCHENTAGE[d.getDay()]}, ${d.getDate()}. ${MONATE[d.getMonth()]} ${d.getFullYear()} · KW ${kalenderwoche(d)}`;
}

// Grüner Punkt, wenn Nextcloud antwortet (ein PROPFIND ohne Tiefe auf den
// App-Ordner -- ein paar hundert Bytes); sonst gedämpft rot "offline".
async function pruefeSync() {
  const el = document.getElementById("startSync");
  const setze = (ok) => {
    el.className = "st-sync " + (ok ? "ok" : "aus");
    el.textContent = ok ? "synchron" : "offline";
  };
  if (!navigator.onLine) return setze(false);
  try {
    const res = await proxyFetch(davPath(ncSegments(APP_DATA_ROOT).join("/") + "/"), {
      method: "PROPFIND",
      headers: { ...authHeader(), Depth: "0", "Content-Type": "application/xml" },
      body: PROPFIND_LISTE
    });
    setze(res.ok);
  } catch (err) {
    setze(false);
  }
}

// ---------- Gemeinsam genutzte Daten ----------

// Die Timeline-Datei brauchen zwei Karten (Demnächst, Projektfarben der
// Stunden) -- einmal holen. Fehlt sie, kommt null, und beide kommen ohne aus.
let zeitplanPromise = null;
function ladeZeitplan() {
  if (!zeitplanPromise) {
    zeitplanPromise = holeJson("Timeline", "zeitplanung.json").catch((err) => {
      console.warn("Timeline nicht lesbar:", err);
      return null;
    });
  }
  return zeitplanPromise;
}
function timelineFarbe(zeitplan, projektName) {
  if (!zeitplan || !Array.isArray(zeitplan.projekte)) return null;
  const p = zeitplan.projekte.find((x) => {
    const t = String(x.titel || "").trim();
    return t === projektName || t.replace(/^\d{3}\s+/, "") === projektName;
  });
  return p && p.farbe ? p.farbe : null;
}

// ---------- Karte: Stundenauswertung ----------

let stundenZeitraum = "woche";
let csvZeilen = null; // alle Zeilen des laufenden Jahres, nur meine

function zeitraumGrenzen(art) {
  const heute = new Date();
  const j = heute.getFullYear();
  if (art === "jahr") return { von: `${j}-01-01`, bis: `${j}-12-31` };
  if (art === "monat") {
    return { von: formatDate(new Date(j, heute.getMonth(), 1)), bis: formatDate(new Date(j, heute.getMonth() + 1, 0)) };
  }
  const montag = new Date(j, heute.getMonth(), heute.getDate() - ((heute.getDay() + 6) % 7));
  return { von: formatDate(montag), bis: formatDate(new Date(montag.getFullYear(), montag.getMonth(), montag.getDate() + 6)) };
}

// Minuten je Projekt im Zeitraum -- aus der CSV, aber mit dem lokalen Stand
// darüber: Buckets, die noch nicht synchronisiert sind (dirtyBuckets),
// zählen so, wie die Zeiterfassung sie kennt, und der laufende Zähler kommt
// live dazu. Genau das schreibt trySync() später in die CSV.
function minutenJeProjekt(von, bis) {
  const summe = {};
  const dirty = new Set(dirtyBuckets);
  (csvZeilen || []).forEach((r) => {
    if (r.date < von || r.date > bis) return;
    if (dirty.has(bucketKey(r.date, r.projectId || r.project))) return; // kommt unten lokal
    summe[r.project] = (summe[r.project] || 0) + (Number(r.durationMin) || 0);
  });
  dirty.forEach((key) => {
    const i = key.indexOf("|");
    const date = key.slice(0, i);
    const projekt = key.slice(i + 1);
    if (date < von || date > bis) return;
    summe[projekt] = (summe[projekt] || 0) + sumDurationSec(date, projekt) / 60;
  });
  if (current) {
    const start = new Date(current.start);
    const date = formatDate(start);
    if (date >= von && date <= bis) {
      summe[current.action] = (summe[current.action] || 0) + Math.max(0, (Date.now() - start) / 60000);
    }
  }
  return summe;
}
function minutenSumme(von, bis) {
  return Object.values(minutenJeProjekt(von, bis)).reduce((a, b) => a + b, 0);
}

async function ladeStunden() {
  const ziel = karte("kStundenInhalt");
  try {
    const jahr = String(new Date().getFullYear());
    const dateien = (await listeOrdner("Zeiterfassung"))
      .map((e) => e.name)
      .filter((n) => n.toLowerCase().endsWith(".csv"))
      // Wie die Auswertung: Dateien mit der Jahreszahl im Namen, Dateien
      // ohne Jahreszahl immer (werden über die Datumsspalte gefiltert).
      .filter((n) => n.includes(jahr) || !/\d{4}/.test(n));
    const texte = await Promise.all(
      dateien.map(async (n) => {
        const relPath = davPath([...ncSegments(appModuleFolderPath("Zeiterfassung")), n].join("/"));
        const res = await proxyFetch(relPath, { method: "GET", headers: authHeader() });
        return res.ok ? res.text() : "";
      })
    );
    const wer = meinCsvName();
    csvZeilen = [];
    texte.forEach((t) => {
      if (t) csvZeilen.push(...parseCsvRows(t).filter((r) => r.date.startsWith(jahr) && (!wer || r.person === wer)));
    });
    const zeitplan = await ladeZeitplan();
    renderStunden(zeitplan);
  } catch (err) {
    console.warn("Stunden nicht lesbar:", err);
    if (ziel) ziel.innerHTML = '<div class="st-fehler">Stunden konnten nicht geladen werden.</div>';
  }
}

function renderStunden(zeitplan) {
  const ziel = karte("kStundenInhalt");
  if (!ziel || csvZeilen === null) return;
  const { von, bis } = zeitraumGrenzen(stundenZeitraum);
  const jeProjekt = minutenJeProjekt(von, bis);
  const sortiert = Object.entries(jeProjekt)
    .filter(([, min]) => min > 0)
    .sort((a, b) => b[1] - a[1]);
  const total = sortiert.reduce((s, [, m]) => s + m, 0);
  const top = sortiert.slice(0, 3).map(([name, min], i) => ({
    name: projektMitNummer(name),
    min,
    farbe: timelineFarbe(zeitplan, name) || PROJEKT_FARBEN[i]
  }));
  const uebrige = sortiert.slice(3).reduce((s, [, m]) => s + m, 0);
  if (uebrige > 0) top.push({ name: "Übrige", min: uebrige, farbe: FARBE_UEBRIGE });
  const max = top.length ? Math.max(...top.map((t) => t.min)) : 0;

  // Ring: die Anteile der Projekte, in deren Farben; leer = ein grauer Ring.
  const r = 52;
  const umfang = 2 * Math.PI * r;
  let versatz = 0;
  const segmente = total
    ? top
        .map((t) => {
          const laenge = (t.min / total) * umfang;
          const seg = `<circle r="${r}" cx="64" cy="64" fill="none" stroke="${t.farbe}" stroke-width="11" stroke-dasharray="${laenge} ${umfang - laenge}" stroke-dashoffset="${-versatz}" transform="rotate(-90 64 64)"/>`;
          versatz += laenge;
          return seg;
        })
        .join("")
    : "";

  const heute = heuteIso();
  const monat = zeitraumGrenzen("monat");
  const jahr = zeitraumGrenzen("jahr");
  ziel.innerHTML = `
    <div class="st-stunden">
      <div class="st-ring">
        <svg viewBox="0 0 128 128" width="150" height="150">
          <circle r="${r}" cx="64" cy="64" fill="none" stroke="var(--surface-2)" stroke-width="11"/>
          ${segmente}
        </svg>
        <div class="st-ring-mitte">
          <div class="st-ring-zahl">${stunden(total)}</div>
          <div class="st-ring-sub">${stundenZeitraum === "woche" ? `KW ${kalenderwoche(new Date())}` : stundenZeitraum === "monat" ? MONATE[new Date().getMonth()] : jahr.von.slice(0, 4)}</div>
        </div>
      </div>
      <div class="st-projekte">
        ${
          top.length
            ? top
                .map(
                  (t) => `<div class="st-projekt">
            <div class="st-projekt-zeile"><span class="st-punkt" style="background:${t.farbe}"></span><span class="st-projekt-name">${escapeHtml(t.name)}</span><span class="st-projekt-h">${stunden(t.min)}</span></div>
            <div class="st-balken"><span style="width:${max ? Math.round((t.min / max) * 100) : 0}%; background:${t.farbe}"></span></div>
          </div>`
                )
                .join("")
            : '<div class="st-leer">In diesem Zeitraum sind noch keine Stunden erfasst.</div>'
        }
      </div>
    </div>
    <div class="st-kpis">
      <div><div class="st-kpi-label">Heute</div><div class="st-kpi-wert">${stunden(minutenSumme(heute, heute))}</div></div>
      <div><div class="st-kpi-label">${MONATE[new Date().getMonth()]}</div><div class="st-kpi-wert">${stunden(minutenSumme(monat.von, monat.bis))}</div></div>
      <div><div class="st-kpi-label">${jahr.von.slice(0, 4)}</div><div class="st-kpi-wert">${stunden(minutenSumme(jahr.von, jahr.bis))}</div></div>
    </div>`;
  document.getElementById("kStundenLink").href = `zeiterfassung/dashboard/?zeitraum=${stundenZeitraum}`;
}

// ---------- Karte: Jetzt erfassen ----------

function renderZaehler() {
  const ziel = karte("kZaehlerInhalt");
  if (!ziel) return;
  const projekte = (appConfig.projekte || []).map((p) => p.name);
  const laufend = current && current.action;
  const chips = projekte
    .filter((n) => n !== laufend)
    .map((n) => `<button type="button" class="st-chip" data-projekt="${escapeHtml(n)}">${escapeHtml(projektMitNummer(n))}</button>`)
    .join("");
  ziel.innerHTML = `
    ${
      laufend
        ? `<div class="st-laufend">
            <span class="st-laufend-punkt"></span>
            <div class="st-laufend-text">
              <div class="st-laufend-name">${escapeHtml(projektMitNummer(laufend))}</div>
              <div class="st-laufend-seit">seit ${new Date(current.start).toTimeString().slice(0, 5)}</div>
            </div>
            <div class="st-laufend-dauer" id="zaehlerDauer">0:00</div>
          </div>`
        : '<div class="st-leer st-leer-zaehler">Kein Zähler aktiv</div>'
    }
    <div class="st-chips">${chips}${laufend ? '<button type="button" class="st-chip st-chip-stop" data-projekt="STOP">Stop</button>' : ""}</div>
    <div class="st-hinweis">Ein Klick wechselt das Projekt – wie in der Zeiterfassung.</div>`;
  tickZaehler();
}
function tickZaehler() {
  const el = document.getElementById("zaehlerDauer");
  if (!el || !current) return;
  const sek = Math.max(0, Math.round((Date.now() - new Date(current.start)) / 1000));
  el.textContent = `${Math.floor(sek / 3600)}:${pad(Math.floor((sek % 3600) / 60))}`;
}

// ---------- Karte: Pendenzen ----------

const PENDENZEN_DATEI = "pendenzen.json";

// Dieselben zwei Regeln wie in pendenzen/app.js (mergePendenzenLists,
// purgeOldTombstones): neuere updatedAt gewinnt, alte Grabsteine fliegen.
// Bewusst kopiert statt ausgelagert -- 15 Zeilen reine Datenlogik; wer sie
// dort ändert, zieht sie hier nach.
function pendenzenZusammenfuehren(server, lokal) {
  const byId = new Map();
  server.forEach((p) => byId.set(p.id, p));
  lokal.forEach((p) => {
    const da = byId.get(p.id);
    if (!da || String(p.updatedAt || "") > String(da.updatedAt || "")) byId.set(p.id, p);
  });
  const grenze = Date.now() - 30 * 24 * 60 * 60 * 1000;
  return Array.from(byId.values()).filter((p) => !p.geloescht || new Date(p.updatedAt || 0).getTime() > grenze);
}
function meinePendenzen(liste) {
  return liste
    .filter((p) => !p.erledigt && !p.geloescht)
    .filter((p) => {
      if (!ich) return true;
      const wer = Array.isArray(p.person) ? p.person : p.person ? [p.person] : [];
      return !wer.length || wer.includes(ich.key);
    })
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}
let pendenzenListe = [];

async function ladePendenzen() {
  try {
    const daten = await holeJson("Pendenzen", PENDENZEN_DATEI);
    pendenzenListe = Array.isArray(daten) ? daten : [];
    renderPendenzen();
  } catch (err) {
    console.warn("Pendenzen nicht lesbar:", err);
    zeigeFehler("kPendenzenInhalt", "Pendenzen konnten nicht geladen werden.");
    setzeBadge("pendenzen", 0);
  }
}
function renderPendenzen() {
  const ziel = karte("kPendenzenInhalt");
  const meine = meinePendenzen(pendenzenListe);
  setzeBadge("pendenzen", meine.length);
  document.getElementById("kPendenzenLink").textContent = `${meine.length} offen →`;
  if (!ziel) return;
  if (!meine.length) {
    ziel.innerHTML = '<div class="st-leer">Nichts offen.</div>';
    return;
  }
  ziel.innerHTML = meine
    .slice(0, 3)
    .map((p) => {
      const wer = Array.isArray(p.person) ? p.person : p.person ? [p.person] : [];
      const fremd = ich && wer.length && !wer.includes(ich.key);
      const namen = !ich || fremd || !wer.length ? wer.map((k) => vorname((personAusKey(k) || {}).name)).filter(Boolean).join(", ") : "";
      const sub = [p.projekt ? projektMitNummer(p.projekt) : "", namen].filter(Boolean).join(" · ");
      return `<label class="st-pendenz">
        <input type="checkbox" data-pendenz="${escapeHtml(p.id)}">
        <span class="st-pendenz-text"><span class="st-zeile-titel">${escapeHtml(p.text)}</span>${sub ? `<span class="st-zeile-sub">${escapeHtml(sub)}</span>` : ""}</span>
      </label>`;
    })
    .join("");
}
// Abhaken: wie toggleErledigt() + syncPendenzen() in pendenzen/app.js --
// lokal sofort, dann Serverstand holen, zusammenführen, zurückschreiben.
async function hakePendenzAb(id) {
  const now = new Date().toISOString();
  pendenzenListe = pendenzenListe.map((p) => (p.id === id ? { ...p, erledigt: true, erledigtAt: now, updatedAt: now, updatedBy: personName() } : p));
  renderPendenzen();
  try {
    const server = await holeJson("Pendenzen", PENDENZEN_DATEI);
    const zusammen = pendenzenZusammenfuehren(Array.isArray(server) ? server : [], pendenzenListe);
    const relPath = davPath([...ncSegments(appModuleFolderPath("Pendenzen")), PENDENZEN_DATEI].join("/"));
    const res = await proxyFetch(relPath, {
      method: "PUT",
      headers: { ...authHeader(), "Content-Type": "application/json" },
      body: JSON.stringify(zusammen, null, 2)
    });
    if (!res.ok) throw new Error(`Speichern fehlgeschlagen (${res.status})`);
    pendenzenListe = zusammen;
    renderPendenzen();
  } catch (err) {
    console.warn("Pendenz konnte nicht gespeichert werden:", err);
    zeigeFehler("kPendenzenInhalt", "Abhaken hat nicht geklappt – in den Pendenzen nochmals versuchen.");
  }
}

// ---------- Karte: Demnächst ----------

async function ladeDemnaechst() {
  const ziel = karte("kDemnaechstInhalt");
  const zeitplan = await ladeZeitplan();
  if (!ziel) return;
  if (!zeitplan) {
    ziel.innerHTML = '<div class="st-fehler">Timeline konnte nicht geladen werden.</div>';
    return;
  }
  const heute = heuteIso();
  const eintraege = [];
  (zeitplan.projekte || []).forEach((proj) => {
    (proj.eintraege || []).forEach((e) => {
      if (e.typ !== "meilenstein" || !e.start || e.start < heute) return;
      eintraege.push({ datum: e.start, titel: e.titel || "Termin", sub: proj.titel || "", farbe: proj.farbe || PROJEKT_FARBEN[0] });
    });
  });
  Object.entries(zeitplan.mitarbeiterEintraege || {}).forEach(([key, liste]) => {
    const person = personAusKey(key);
    (liste || []).forEach((e) => {
      const ende = e.ende || e.start;
      if (!e.start || !ende || ende < heute) return;
      eintraege.push({
        datum: e.start < heute ? heute : e.start,
        titel: `${person ? vorname(person.name) : key} · ${e.titel || "Abwesend"}`,
        sub: ende === e.start ? "" : `bis ${tagMonat(ende)}`,
        farbe: FARBE_FERIEN
      });
    });
  });
  eintraege.sort((a, b) => (a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : 0));
  if (!eintraege.length) {
    ziel.innerHTML = '<div class="st-leer">Keine Termine eingetragen.</div>';
    return;
  }
  ziel.innerHTML = eintraege
    .slice(0, 3)
    .map(
      (e) => `<div class="st-termin">
        <div class="st-termin-datum"><span>${tagMonat(e.datum)}</span><span class="st-zeile-sub">${wochentagVon(e.datum)}</span></div>
        <span class="st-termin-linie" style="background:${e.farbe}"></span>
        <div class="st-termin-text"><span class="st-zeile-titel">${escapeHtml(e.titel)}</span>${e.sub ? `<span class="st-zeile-sub">${escapeHtml(e.sub)}</span>` : ""}</div>
      </div>`
    )
    .join("");
}

// ---------- Karte: Zuletzt bearbeitet ----------

const ZULETZT_MODULE = [
  { modul: "baukosten", ordner: "Baukosten", label: "Baukosten", link: "baukosten/", titel: (d) => d.titel },
  { modul: "offerten", ordner: "Offerten und Rechnungen", label: "Offerten", link: "offerten/", titel: (d) => d.betreff || d.projekt },
  { modul: "protokoll", ordner: "Protokolle", label: "Protokoll", link: "protokoll/", titel: (d) => d.titel }
];

async function ladeZuletzt() {
  const ziel = karte("kZuletztInhalt");
  try {
    const listen = await Promise.all(
      ZULETZT_MODULE.map(async (m) => {
        try {
          return (await listeOrdner(m.ordner))
            .filter((e) => e.name.toLowerCase().endsWith(".json") && !e.name.startsWith("_"))
            .map((e) => ({ ...e, ...m }));
        } catch (err) {
          console.warn("Ordner nicht lesbar:", m.ordner, err);
          return [];
        }
      })
    );
    let kandidaten = listen.flat();
    // Liefert der Server das Änderungsdatum, reichen die fünf neuesten --
    // sonst (Demomodus) alle lesen und nach updatedAt sortieren.
    if (kandidaten.some((k) => k.geaendert)) {
      kandidaten = kandidaten.sort((a, b) => (a.geaendert < b.geaendert ? 1 : -1)).slice(0, 5);
    }
    const gelesen = await Promise.all(
      kandidaten.map(async (k) => {
        try {
          const data = await holeJson(k.ordner, k.name);
          if (!data || typeof data !== "object") return null;
          return { ...k, data, wann: data.updatedAt || k.geaendert || "" };
        } catch (err) {
          return null;
        }
      })
    );
    const neueste = gelesen
      .filter(Boolean)
      .sort((a, b) => (a.wann < b.wann ? 1 : -1))
      .slice(0, 3);
    if (!ziel) return;
    if (!neueste.length) {
      ziel.innerHTML = '<div class="st-leer">Noch keine Dateien.</div>';
      return;
    }
    ziel.innerHTML = neueste
      .map((e) => {
        const wer = e.data.updatedBy ? vorname((((appConfig.mitarbeitende || []).find((m) => String(m.name || "").toLowerCase() === String(e.data.updatedBy).toLowerCase()) || {}).name) || e.data.updatedBy) : "";
        const sub = [e.label, [wannText(e.wann), wer].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
        return `<a class="st-datei" href="${e.link}?datei=${encodeURIComponent(e.name)}">
          ${modulIcon(e.modul)}
          <span class="st-datei-text"><span class="st-zeile-titel">${escapeHtml(e.titel(e.data) || e.name.replace(/\.json$/i, ""))}</span><span class="st-zeile-sub">${escapeHtml(sub)}</span></span>
        </a>`;
      })
      .join("");
  } catch (err) {
    console.warn("Zuletzt bearbeitet nicht lesbar:", err);
    zeigeFehler("kZuletztInhalt", "Dateien konnten nicht geladen werden.");
  }
}

// ---------- Badges ----------

function setzeBadge(name, zahl) {
  const el = document.querySelector(`[data-badge="${name}"]`);
  if (!el) return;
  el.hidden = !zahl;
  el.textContent = zahl > 99 ? "99+" : String(zahl);
}
// Wettbewerbe mit Abgabe in der Zukunft (termine.abgabe_plaene).
async function ladeWettbewerbeBadge() {
  try {
    const dateien = (await listeOrdner("Wettbewerbe")).filter((e) => e.name.toLowerCase().endsWith(".json"));
    const heute = heuteIso();
    const daten = await Promise.all(dateien.map((e) => holeJson("Wettbewerbe", e.name).catch(() => null)));
    const offen = daten.filter((d) => d && d.termine && String(d.termine.abgabe_plaene || "").slice(0, 10) >= heute).length;
    setzeBadge("wettbewerbe", offen);
  } catch (err) {
    console.warn("Wettbewerbe nicht lesbar:", err);
  }
}

// ---------- Start ----------

function starteWidgets() {
  const bereich = document.getElementById("startWidgets");
  if (!bereich || bereich.dataset.aktiv) return;
  bereich.dataset.aktiv = "1";
  ich = meineMitarbeiterin();

  // Zähler: dieselbe Logik wie die Zeiterfassung, nur andere Haken.
  zeitHooks = {
    geaendert: () => {
      renderZaehler();
      renderStunden(null);
      ladeZeitplan().then(renderStunden);
    },
    sync: () => {}
  };
  renderZaehler();
  setInterval(() => {
    tickZaehler();
    // Die Kennzahlen zählen den laufenden Zähler mit -- einmal pro Minute reicht.
    if (current && new Date().getSeconds() === 0) ladeZeitplan().then(renderStunden);
  }, 1000);
  karte("kZaehlerInhalt").addEventListener("click", (e) => {
    const chip = e.target.closest("[data-projekt]");
    if (chip) handleButton(chip.dataset.projekt);
  });
  document.getElementById("kStundenSeg").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-zeitraum]");
    if (!btn) return;
    stundenZeitraum = btn.dataset.zeitraum;
    document.querySelectorAll("#kStundenSeg button").forEach((b) => b.classList.toggle("active", b === btn));
    ladeZeitplan().then(renderStunden);
  });
  karte("kPendenzenInhalt").addEventListener("change", (e) => {
    const box = e.target.closest("input[data-pendenz]");
    if (box && box.checked) hakePendenzAb(box.dataset.pendenz);
  });

  pruefeSync();
  ladeStunden();
  ladePendenzen();
  ladeDemnaechst();
  ladeZuletzt();
  ladeWettbewerbeBadge();
}

function initStart() {
  renderKopf();
  refreshAppConfig().then(() => {
    renderKopf();
    ich = meineMitarbeiterin();
    if (istDesktop()) {
      renderZaehler();
      renderPendenzen();
    }
  });
  if (istDesktop()) starteWidgets();
  // Fenster nachträglich breit gezogen: dann erst laden.
  DESKTOP_MEDIA.addEventListener("change", () => {
    if (istDesktop()) starteWidgets();
  });
  // Zurück im Tab: der Zähler kann inzwischen in der Zeiterfassung
  // umgestellt worden sein (gleicher localStorage), die Karten nachführen.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || !istDesktop()) return;
    current = loadJSON(LS_KEYS.current, null);
    entries = loadJSON(LS_KEYS.entries, []);
    dirtyBuckets = loadJSON(LS_KEYS.dirtyBuckets, []);
    renderZaehler();
    pruefeSync();
    ladeStunden();
    ladePendenzen();
  });
  registerServiceWorkerWithAutoUpdate();
}

document.addEventListener("DOMContentLoaded", initStart);
