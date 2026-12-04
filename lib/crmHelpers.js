// Funzioni di sola logica della schermata Persone/Task: nessun React, niente
// rete. Staccate da ScreenCRM.js perché così si possono provare con i test.

export const FASCE = [
  { id: "oggi", label: "Oggi", cls: "orange" },
  { id: "questa-settimana", label: "Questa settimana", cls: "" },
  { id: "più-avanti", label: "Più avanti", cls: "" },
  // Niente scadenza, niente pressione — un oggetto da valutare, un posto
  // dove andare, un pensiero per dopo. Una colonna in più basta a
  // distinguerli: niente bordo tratteggiato o colore a parte sulla card,
  // uguale identica alle altre (prima versione scartata).
  { id: "idea", label: "Pensieri", cls: "" },
];


export const PERIODI = [
  { id: "settimana", label: "Questa settimana" },
  { id: "mese", label: "Questo mese" },
];


export const TEMP_TO_CLASS = { caldo: "hot", tiepido: "warm", freddo: "cold" };


export function cardClassName(t) {
  return `crm-card temp-${TEMP_TO_CLASS[t.temperatura] || "cold"}${t.fascia === "in-ritardo" && !t.completedAt ? " in-ritardo" : ""}`;
}


// Soglia di movimento prima di considerarlo un trascinamento vero e non
// solo un tocco — sotto, è un tap che apre la scheda (vedi handlePointerUp).
export const DRAG_THRESHOLD_PX = 6;

// Su mobile le colonne del kanban si impilano una sotto l'altra (vedi
// globals.css); su desktop stanno affiancate ma una colonna con molte
// carte può comunque superare l'altezza della finestra. In entrambi i
// casi la carta ha touch-action:none per il trascinamento stesso, quindi
// dito o mouse non fanno scorrere la pagina da soli. Questi valori
// pilotano lo scroll automatico — su tutti e quattro i lati, non solo
// sopra/sotto — quando il puntatore si avvicina al bordo della finestra.
export const EDGE_SCROLL_ZONE_PX = 70;

export const EDGE_SCROLL_MAX_SPEED = 16;

export const VIEW_STORAGE_KEY = "personalos:crm-view";


// Il click porta il bottone in focus e il browser lo riporta in vista da
// solo (scroll "nearest"), sovrascrivendo uno scrollIntoView immediato:
// va rimandato al giro successivo per vincere quello nativo.
export function scrollTabIntoView(el) {
  setTimeout(() => {
    el.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, 0);
}


export function fmtClock(totalSeconds) {
  const mm = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
  const ss = String(totalSeconds % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}


export function groupByPerson(items) {
  const groups = new Map();
  for (const t of items) {
    const key = t.persona || "—";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(t);
  }
  return [...groups.entries()];
}


// L'ultima volta che è comparsa una persona, aperto o chiuso che fosse il
// task — non è "l'ultima volta che le hai parlato", solo l'ultima volta
// che Jarvis ha scritto qualcosa che la riguarda. Un'approssimazione onesta,
// non una promessa di più di quello che i dati contengono davvero.
export function lastActivityByPerson(allTasks) {
  const map = new Map();
  for (const t of allTasks) {
    if (!t.persona) continue;
    const ts = t.completedAt || t.createdAt;
    if (!ts) continue;
    if (!map.has(t.persona) || ts > map.get(t.persona)) map.set(t.persona, ts);
  }
  return map;
}


export function fmtSilence(iso) {
  if (!iso) return null;
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (days <= 0) return "oggi";
  if (days === 1) return "ieri";
  if (days < 30) return `${days} giorni fa`;
  const months = Math.round(days / 30);
  return `${months} mes${months === 1 ? "e" : "i"} fa`;
}


// Solo giorno e mese contano per "quanto manca" — l'anno di nascita, se
// c'è, resta nella data salvata ma non entra in questo conto.
// Le righe "- cosa" / "- [ ] cosa" / "- [x] cosa" di una nota, con indice
// di riga (per riscrivere proprio quella) e stato.
export function checklistItems(note) {
  return (note || "")
    .split("\n")
    .map((raw, line) => {
      const m = raw.match(/^\s*[-*]\s*(\[( |x|X)\]\s*)?(.*)$/);
      if (!m || !m[3].trim()) return null;
      return { line, text: m[3].trim(), done: m[2] === "x" || m[2] === "X" };
    })
    .filter(Boolean);
}


// "Fai prima questo, poi quello" (item 37) — nessuna colonna nuova nel
// database (un campo su OGNI task, scritto ad ogni salvataggio, romperebbe
// tutti i salvataggi di task finché una migrazione non è ovunque): stessa
// idea già in uso per la checklist qui sopra, una riga con una sintassi
// sua dentro la nota. "⛓ dopo: <titolo>" è testo libero, non un id — non
// serve scegliere da un elenco, e resta leggibile anche solo guardando
// la nota.
export const DEPENDS_ON_RE = /^⛓ dopo: (.+)$/m;

export function dependsOnFrom(note) {
  const m = (note || "").match(DEPENDS_ON_RE);
  return m ? m[1].trim() : "";
}

export function noteWithDependsOn(note, value) {
  const lines = (note || "").split("\n").filter((l) => !DEPENDS_ON_RE.test(l));
  const trimmed = (value || "").trim();
  if (trimmed) lines.unshift(`⛓ dopo: ${trimmed}`);
  return lines.join("\n").replace(/^\n+/, "");
}


// Stima vs reale (item 35) — stessa idea: una riga nella nota, non una
// colonna. "⏱ 12/20 min" (fatto/stimato) sulla carta, una volta che c'è
// almeno la stima; il tempo reale lo accumula il cronometro nel
// pannello, sommando ad ogni Stop invece di sovrascrivere (una sessione
// sola raramente basta per un task vero).
export const TIME_RE = /^⏱ stima: (\d+)min(?: · reale: (\d+)min)?$/m;

export function timeInfoFrom(note) {
  const m = (note || "").match(TIME_RE);
  if (!m) return null;
  return { estimate: Number(m[1]), actual: m[2] != null ? Number(m[2]) : 0 };
}

export function noteWithTimeInfo(note, { estimate, actual }) {
  const lines = (note || "").split("\n").filter((l) => !TIME_RE.test(l));
  if (estimate > 0) {
    lines.unshift(`⏱ stima: ${estimate}min${actual > 0 ? ` · reale: ${actual}min` : ""}`);
  }
  return lines.join("\n").replace(/^\n+/, "");
}


// Il 29 febbraio non esiste in un anno non bisestile: new Date(year, 1, 29)
// trabocca silenziosamente all'1 marzo, spostando il conto alla rovescia
// (e l'eventuale "oggi!") di un giorno per chi è nato il 29/2. Qui si
// festeggia il 28 in quell'anno, come fanno i calendari.
export function birthdayDateInYear(year, m, d) {
  const date = new Date(year, m - 1, d);
  if (date.getMonth() !== m - 1) date.setDate(0);
  return date;
}


export function daysUntilBirthday(birthday) {
  if (!birthday) return null;
  const [, m, d] = birthday.split("-").map(Number);
  const today = new Date();
  const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  let next = birthdayDateInYear(today.getFullYear(), m, d);
  if (next < todayMidnight) next = birthdayDateInYear(today.getFullYear() + 1, m, d);
  return Math.round((next - todayMidnight) / 86400000);
}


// La data mostrata accanto al nome: giorno e mese, più "tra N giorni" solo
// quando il compleanno è vicino.
export function birthdayLabel(birthday) {
  const label = new Date(`${birthday}T00:00:00`).toLocaleDateString("it-IT", { day: "2-digit", month: "short" });
  const days = daysUntilBirthday(birthday);
  const soon = days != null && days <= 14 ? (days === 0 ? " — oggi!" : days === 1 ? " — domani" : ` — tra ${days} giorni`) : "";
  return `${label}${soon}`;
}


// A differenza di groupByPerson, guarda anche i task già completati (per
// il conteggio "3/5 fatti") — ma mostra solo quelli aperti come schede,
// coerente con le altre viste.
export function groupByProject(allTasks, openTasks) {
  const groups = new Map();
  for (const t of allTasks) {
    if (!t.progetto) continue;
    if (!groups.has(t.progetto)) groups.set(t.progetto, { done: 0, total: 0, open: [] });
    const g = groups.get(t.progetto);
    g.total += 1;
    if (t.completedAt) g.done += 1;
  }
  for (const t of openTasks) {
    if (t.progetto && groups.has(t.progetto)) groups.get(t.progetto).open.push(t);
  }
  return [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0], "it"));
}
