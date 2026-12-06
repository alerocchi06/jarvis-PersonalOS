// La parte "Adesso" della pagina Notifiche (4 dic 2026: "così com'è è inutile"). Non un archivio di riassunti della posta, ma le
// poche cose che contano in questo momento, ricavate dai dati che l'app ha già: il prossimo impegno di oggi, un biglietto per
// oggi, gli esami vicini, i task in ritardo, le mail urgenti e quelle da controllare delle ultime ore. Nessuna AI.
// Pura: `adesso` (ms) e `oggi` arrivano da fuori. Provata in tests/avvisiAdesso.test.mjs. Chi la usa: components/ScreenNotifiche.js.

import { titoloBreve } from "./titoloBreve.js";
const giornoRoma = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date(iso));
const oraRoma = (iso) => new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
const giorniFra = (da, a) => Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${da}T12:00:00Z`)) / 86400000);

function fra(ms) {
  const min = Math.round(ms / 60000);
  if (min < 1) return "adesso";
  if (min < 60) return `tra ${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `tra ${h} h${m ? ` ${String(m).padStart(2, "0")}` : ""}`;
}

/**
 * Le carte di "Adesso", dalla più urgente: [{ id, icona, titolo, dettaglio, schermata }].
 * eventi: quelli di /api/calendar; tasks: quelli di /api/tasks (con la fascia vera); esami: university.exams; notifiche: /api/notifiche.
 */
export function avvisiAdesso({ eventi = [], tasks = [], esami = [], notifiche = [], collegamenti = [], adesso, oggi }) {
  const carte = [];

  // 0. un collegamento rotto (es. Gmail scaduta): finché è rotto mancano riepiloghi e avvisi, e nessuno lo direbbe
  for (const c of collegamenti.filter((x) => x?.stato === "scaduto")) {
    carte.push({ id: `collegamento-${c.id}`, icona: "🔌", titolo: `${c.nome} scollegata`, dettaglio: c.testo, href: c.azione?.href || null });
  }

  // 1. il prossimo impegno di oggi (o quello in corso)
  const diOggi = eventi
    // di oggi, oppure iniziato prima ma ancora in corso (5 dic 2026: una festa dalle 22 alle 2, all'una, spariva); non gli eventi di
    // più giorni (oltre 20 ore: un viaggio, un weekend di gare), che non sono "il prossimo impegno"
    .filter((e) => e?.start && !e.allDay && Date.parse(e.end || e.start) > adesso &&
      (giornoRoma(e.start) === oggi || (Date.parse(e.start) <= adesso && Date.parse(e.end || e.start) - Date.parse(e.start) < 20 * 3600000)))
    .sort((a, b) => a.start.localeCompare(b.start));
  const prossimo = diOggi[0];
  if (prossimo) {
    const inCorso = Date.parse(prossimo.start) <= adesso;
    carte.push({
      id: "impegno",
      icona: "📅",
      titolo: inCorso ? `In corso: ${titoloBreve(prossimo.title)}` : `${fra(Date.parse(prossimo.start) - adesso)}: ${titoloBreve(prossimo.title)}`,
      dettaglio: [`alle ${oraRoma(prossimo.start)}`, prossimo.location, diOggi.length > 1 ? `poi altri ${diOggi.length - 1} oggi` : null].filter(Boolean).join(" · "),
      schermata: "crm",
    });
  }

  // 2. un biglietto per oggi (un evento di oggi con un documento allegato)
  for (const e of eventi.filter((x) => x?.start && x.documentsCount > 0 && giornoRoma(x.start) === oggi)) {
    carte.push({ id: `biglietto-${e.id || e.title}`, icona: "🎫", titolo: `Oggi: ${titoloBreve(e.title)}`, dettaglio: "il biglietto è allegato all'evento nel calendario", schermata: "crm" });
  }

  // 3. gli esami dei prossimi 7 giorni
  for (const ex of esami.filter((x) => x?.subject && x.date >= oggi).sort((a, b) => a.date.localeCompare(b.date))) {
    const g = giorniFra(oggi, ex.date);
    if (g > 7) break;
    carte.push({
      id: `esame-${ex.id || ex.subject}`,
      icona: "🎓",
      titolo: g === 0 ? `Esame di ${ex.subject} oggi` : g === 1 ? `Esame di ${ex.subject} domani` : `Esame di ${ex.subject} tra ${g} giorni`,
      dettaglio: [ex.time ? `ore ${ex.time}` : null, ex.location].filter(Boolean).join(" · ") || "apri il piano di studio",
      schermata: "universita",
    });
  }

  // 4. i task in ritardo e quelli di oggi ancora aperti
  const aperti = tasks.filter((t) => !t.completedAt);
  const ritardo = aperti.filter((t) => t.fascia === "in-ritardo");
  const diOggiTask = aperti.filter((t) => t.fascia === "oggi");
  if (ritardo.length) {
    carte.push({ id: "ritardo", icona: "⏰", titolo: ritardo.length === 1 ? "Un task in ritardo" : `${ritardo.length} task in ritardo`, dettaglio: ritardo.slice(0, 3).map((t) => t.title).join(" · "), schermata: "crm" });
  }
  if (diOggiTask.length) {
    carte.push({ id: "oggi", icona: "✅", titolo: diOggiTask.length === 1 ? "Un task per oggi" : `${diOggiTask.length} task per oggi`, dettaglio: diOggiTask.slice(0, 3).map((t) => t.title).join(" · "), schermata: "crm" });
  }

  // 5. le mail urgenti e quelle da controllare delle ultime 36 ore (anche se già "lette": aprire la pagina le segna tutte)
  const recenti = notifiche.filter((n) => Date.parse(n.creata) > adesso - 36 * 3600000);
  for (const n of recenti.filter((x) => x.tipo === "posta_urgente").slice(0, 3)) {
    carte.push({ id: `n-${n.id}`, icona: "🚨", titolo: n.titolo, dettaglio: (n.testo || "").split("\n")[0].slice(0, 140), notifica: n.id });
  }
  for (const n of recenti.filter((x) => x.tipo === "biglietto").slice(0, 1)) {
    carte.push({ id: `n-${n.id}`, icona: "🎫", titolo: n.titolo, dettaglio: "sembrano biglietti ma non sono riuscito a leggerli", notifica: n.id });
  }
  return carte;
}

/** Gli avvisi arrivati, senza i riassunti vuoti ("Nessuna email importante"), divisi per giorno: [{ giorno, etichetta, voci }]. */
export function arrivatiPerGiorno(notifiche = [], oggi) {
  const utili = notifiche.filter((n) => !(n.tipo === "posta" && /^nessuna (e-?)?mail importante/i.test((n.testo || "").trim())));
  const gruppi = new Map();
  for (const n of utili) {
    const g = giornoRoma(n.creata);
    if (!gruppi.has(g)) gruppi.set(g, []);
    gruppi.get(g).push(n);
  }
  return [...gruppi].map(([giorno, voci]) => {
    const d = giorniFra(giorno, oggi);
    const etichetta = d === 0 ? "Oggi" : d === 1 ? "Ieri" : new Date(`${giorno}T12:00:00Z`).toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" });
    return { giorno, etichetta, voci };
  });
}
