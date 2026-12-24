// Chiarimento intelligente su WhatsApp (dic 2026):
// Vale per OGNI cosa in Jarvis:
//  1) Tutte le sezioni/aree di Jarvis (posta, notifiche, finanze, università, calendario,
//     task, salute, abitudini, viaggi, sport, letture, news, persone, obiettivi, incarichi,
//     memoria, ristoranti, review, meteo, lista spesa).
//  2) Tutti i dati reali salvati in Jarvis (task aperti, calendario, spese, debiti/prestiti,
//     obiettivi, persone, memoria, università, viaggi/voli, incarichi, ristoranti, notifiche,
//     abitudini, letture, lista spesa, watchlist, ticket watchlist, ricette, dieta, documenti Mac, link).
//  3) Qualunque parola singola ambigua (es. "amazon", "passaporto", "commercialista") senza verbo,
//     cifra o data: invece di creare subito un task alla cieca, chiede se cercare in Jarvis/email
//     o creare un task (e se c'è un task aperto uguale/simile offre anche di segnarlo come fatto!).
// Modulo 100% PURO (zero rete, zero DB): testato in tests/whatsappChiarimento.test.mjs.

const normalizza = (s) => String(s || "")
  .toLowerCase()
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .replace(/[«»"'`’.,!?;:()[\]]+/g, " ")
  .replace(/\s+/g, " ")
  .trim();

const senzaArticoli = (s) => normalizza(s)
  .replace(/^(il|lo|la|i|gli|le|l|un|uno|una|del|dello|della|dei|degli|delle|sul|sulla|sui|sulle)\s+/i, "")
  .replace(/^(mio|mia|miei|mie)\s+/i, "")
  .trim();

// Richieste esplicite di lettura/consultazione che non iniziano con chi/cosa/come
// e non hanno "?" ma vogliono chiaramente una risposta dagli agenti, MAI un task.
const LETTURA_DIRETTA_RE = /^(leggi(?:mi)?|mostra(?:mi)?|dammi|fammi\s+vedere|controlla(?:mi)?|apri(?:mi)?|vedi|cerca(?:mi)?|riassumi(?:mi)?|elenca(?:mi)?|dimmi|trovami|trova\s+(?:le|la|il|i|gli|un|una|su|in|tra)|che\s+(?:mail|email|esami|spese|impegni|task|voli|notifiche|lezioni|appuntamenti|libri|viaggi|obiettivi|ricette|abbonamenti|debiti|prestiti|tempo|meteo|partite|news|notizie|incarichi|compleanni|ristoranti|abitudini)|ho\s+(?:mail|email|notifiche|esami|voli|impegni|appuntamenti|lezioni|task|debiti|prestiti|obiettivi|incarichi|compleanni|biglietti|treni))\b/i;

export function eRichiestaLetturaDiretta(testo) {
  const t = String(testo || "").trim();
  if (!t || t.length > 240) return false;
  return LETTURA_DIRETTA_RE.test(t);
}

// Catture chiaramente intenzionali (importi, orari/date, verbi d'azione espliciti o frasi lunghe):
// queste NON vanno mai rallentate da domande di chiarimento.
const IMPORTO_RE = /(?:€|\beuro\b|\beur\b|\b\d+(?:[.,]\d{1,2})?\s*(?:€|euro|eur)\b)/i;
const ORARIO_DATA_RE = /(?:\balle\s+\d{1,2}(?::\d{2})?\b|\b\d{1,2}:\d{2}\b|\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b|\b(stamattina|stasera|stanotte|dopodomani|tra\s+\d+\s*(?:min|ore|giorni))\b|\b(domani|luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabato|domenica)\s+(?:alle|mattina|pomeriggio|sera|\d)|\b(oggi|domani)\s+alle\b)/i;
const VERBO_CATTURA_RE = /^(ho\s+(?:speso|pagato|preso|comprato|mangiato|bevuto|dormito|fatto|finito|prestato|ricevuto|incassato|guadagnato|prenotato|chiamato|mandato|inviato|scritto|allenato|corso)|speso|pagato|incassato|guadagnato|prestato|ricorda(?:mi)?|segna(?:mi)?|aggiungi(?:mi)?|metti(?:mi)?|crea(?:mi)?|salva(?:mi)?|annota(?:mi)?|elimina|cancella|togli|sposta|rimanda|completa|fatto|devo|bisogna|comprare|compra|chiamare|chiama|richiamare|richiama|mandare|manda|inviare|invia|prenotare|prenota|pagare|paga|fare|finire|finisci|studiare|studia|preparare|prepara|portare|porta|ritirare|ritira|prendere|prendi|scrivere|scrivi|rispondere|rispondi|fissare|fissa|mangiato|dormito|colazione\s+con|pranzo\s+con|cena\s+con|spuntino\s+con)\b/i;

export function eCatturaChiara(testo) {
  const t = String(testo || "").trim();
  if (!t) return true;
  const parole = t.split(/\s+/).filter(Boolean);
  if (t.length > 48 || parole.length > 5) return true;
  if (IMPORTO_RE.test(t)) return true;
  if (ORARIO_DATA_RE.test(t)) return true;
  if (VERBO_CATTURA_RE.test(t)) return true;
  return false;
}

// Tutte le sezioni/aree di Jarvis: se l'utente scrive solo il nome della sezione (o con articolo/possessivo)
// gli chiediamo se vuole consultarla o creare un task.
const SEZIONI_JARVIS = [
  {
    id: "posta",
    nome: "Posta",
    parole: ["mail", "email", "e-mail", "posta", "gmail", "casella", "casella mail", "inbox"],
    etichetta: "Leggerti le email recenti",
    agentId: "posta",
    domanda: () => "Mostrami le email recenti più importanti",
  },
  {
    id: "notifiche",
    nome: "Notifiche",
    parole: ["notifiche", "notifica", "avvisi", "avviso"],
    etichetta: "Leggere le notifiche recenti",
    azioneDiretta: "notifiche",
    domanda: () => "Mostrami le notifiche recenti",
  },
  {
    id: "finanze",
    nome: "Soldi",
    parole: [
      "spese", "finanze", "soldi", "patrimonio", "budget", "abbonamenti", "abbonamento",
      "debiti", "debito", "prestiti", "prestito", "conti", "conto", "banca",
      "entrate", "uscite", "contanti", "investimenti", "mercati", "borsa", "azioni", "etf", "crypto",
    ],
    etichetta: "Vedere il riepilogo di soldi e spese",
    agentId: "finanze",
    domanda: (t) => `Dammi un riepilogo aggiornato su: ${t}`,
  },
  {
    id: "universita",
    nome: "Università",
    parole: ["esami", "esame", "universita", "lezioni", "lezione", "orario", "libretto", "voti", "cfu", "studio", "piano di studio", "appelli", "appello"],
    etichetta: "Vedere esami e università",
    agentId: "universita",
    domanda: (t) => `Mostrami la situazione aggiornata su: ${t}`,
  },
  {
    id: "calendario",
    nome: "Calendario",
    parole: ["calendario", "impegni", "impegno", "appuntamenti", "appuntamento", "agenda", "settimana", "domani"],
    etichetta: "Vedere i tuoi impegni in calendario",
    agentId: "pianificatore",
    domanda: (t) => `Mostrami i miei impegni e appuntamenti per: ${t}`,
  },
  {
    id: "task",
    nome: "Task",
    parole: ["task", "compiti", "todo", "to-do", "cose da fare", "progetti", "progetto"],
    etichetta: "Vedere i tuoi task aperti",
    agentId: "pianificatore",
    domanda: () => "Elencami i miei task aperti più importanti",
  },
  {
    id: "salute",
    nome: "Salute",
    parole: [
      "salute", "dieta", "calorie", "pasti", "pasto", "nutrizione", "alimentazione", "cibo",
      "sonno", "medicine", "farmaci", "integratori", "corpo", "peso", "acqua", "ricette", "ricetta",
    ],
    etichetta: "Vedere il riepilogo di salute e alimentazione",
    agentId: "salute",
    domanda: (t) => `Dammi un riepilogo aggiornato su: ${t}`,
  },
  {
    id: "abitudini",
    nome: "Abitudini",
    parole: ["abitudini", "abitudine", "routine"],
    etichetta: "Vedere come vanno le tue abitudini",
    agentId: "salute",
    domanda: () => "Come stanno andando le mie abitudini oggi e questa settimana?",
  },
  {
    id: "viaggi",
    nome: "Viaggi",
    parole: ["viaggi", "viaggio", "valigia", "vacanza", "vacanze", "biglietti", "biglietto", "treni", "treno"],
    etichetta: "Vedere viaggi, voli e biglietti in programma",
    agentId: "generale",
    domanda: (t) => `Mostrami quello che ho in Jarvis su: ${t}`,
  },
  {
    id: "sport",
    nome: "Sport",
    parole: ["sport", "f1", "formula 1", "calcio", "partite", "partita", "classifica", "palestra", "allenamenti", "allenamento"],
    etichetta: "Vedere aggiornamenti su sport e allenamenti",
    agentId: "sport",
    domanda: (t) => `Dammi gli ultimi aggiornamenti su: ${t}`,
  },
  {
    id: "letture",
    nome: "Letture",
    parole: ["libri", "libro", "letture", "lettura"],
    etichetta: "Vedere i libri che stai leggendo",
    agentId: "interessi",
    domanda: () => "Quali libri sto leggendo o ho in lista?",
  },
  {
    id: "news",
    nome: "News",
    parole: ["news", "notizie", "giornale"],
    etichetta: "Vedere le notizie principali di oggi",
    agentId: "ricerca",
    domanda: () => "Dammi le notizie principali di oggi in breve",
  },
  {
    id: "persone",
    nome: "Persone",
    parole: ["persone", "persona", "contatti", "contatto", "compleanni", "compleanno"],
    etichetta: "Controllare persone e compleanni",
    agentId: "persone",
    domanda: (t) => `Mostrami quello che hai in Jarvis su: ${t}`,
  },
  {
    id: "obiettivi",
    nome: "Obiettivi",
    parole: ["obiettivi", "obiettivo", "goal", "goals", "traguardi"],
    etichetta: "Vedere i tuoi obiettivi attuali",
    agentId: "pianificatore",
    domanda: () => "Quali sono i miei obiettivi della settimana e del mese?",
  },
  {
    id: "incarichi",
    nome: "Incarichi",
    parole: ["incarichi", "incarico", "ricerche", "ricerca", "tieni d occhio", "tieni docchio", "tenere d occhio", "watchlist", "monitoraggi", "monitoraggio"],
    etichetta: "Vedere i tuoi incarichi e cosa tengo d'occhio",
    azioneDiretta: "incarichi",
    agentId: "generale",
    domanda: () => "Mostrami i miei incarichi e ricerche in corso o recenti",
  },
  {
    id: "memoria",
    nome: "Memoria",
    parole: ["memoria", "appunti", "note", "ricordi", "dati salvati"],
    etichetta: "Controllare cosa hai salvato in memoria",
    agentId: "generale",
    domanda: () => "Mostrami le cose principali salvate nella mia memoria di Jarvis",
  },
  {
    id: "ristoranti",
    nome: "Ristoranti",
    parole: ["ristoranti", "ristorante", "locali", "dove mangiare"],
    etichetta: "Vedere i tuoi ristoranti salvati",
    agentId: "interessi",
    domanda: () => "Quali ristoranti ho salvato in Jarvis?",
  },
  {
    id: "review",
    nome: "Review",
    parole: ["review", "bilancio", "resoconto", "riepilogo"],
    etichetta: "Vedere il bilancio della settimana",
    azioneDiretta: "review",
    domanda: () => "Fammi il riepilogo della settimana",
  },
  {
    id: "meteo",
    nome: "Meteo",
    parole: ["meteo", "tempo", "previsioni", "pioggia"],
    etichetta: "Vedere il meteo di oggi",
    agentId: "generale",
    domanda: () => "Che tempo fa oggi nella mia città?",
  },
  {
    id: "lista_spesa",
    nome: "Lista della spesa",
    parole: ["lista spesa", "lista della spesa", "supermercato"],
    etichetta: "Vedere la lista della spesa",
    azioneDiretta: "lista_spesa",
    domanda: () => "Cosa c'è nella mia lista della spesa?",
  },
];

export function trovaSezioneJarvis(testo) {
  const pulito = senzaArticoli(testo);
  if (!pulito) return null;
  for (const s of SEZIONI_JARVIS) {
    if (s.parole.includes(pulito)) return s;
  }
  return null;
}

function matchaTermine(campo, ago) {
  const testo = normalizza(campo);
  if (!testo || ago.length < 3) return false;
  if (testo === ago) return true;
  const idx = testo.indexOf(ago);
  if (idx === -1) return false;
  const prima = idx === 0 ? " " : testo[idx - 1];
  const dopo = idx + ago.length >= testo.length ? " " : testo[idx + ago.length];
  const inizioParola = /[\s\-_/]/.test(prima);
  const fineParola = /[\s\-_/0-9]/.test(dopo) || ago.length >= 5;
  return inizioParola && fineParola;
}

// Estrae una breve anteprima attorno alla parola trovata (utile per testi lunghi in Memoria o Notifiche).
function estrattoBreve(testo, max = 64) {
  const pulito = String(testo || "").replace(/\s+/g, " ").trim();
  return pulito.length > max ? `${pulito.slice(0, max - 1)}…` : pulito;
}

function formattaDataBreve(iso, tz = "Europe/Rome") {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
    const hasTime = typeof iso === "string" && /T\d{2}:\d{2}/.test(iso);
    return hasTime
      ? d.toLocaleString("it-IT", { timeZone: tz, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
      : d.toLocaleDateString("it-IT", { timeZone: tz, day: "numeric", month: "short" });
  } catch {
    return "";
  }
}

function formattaEuro(n) {
  if (n == null || Number.isNaN(Number(n))) return "";
  return `${Number(n).toLocaleString("it-IT", { maximumFractionDigits: 2 })} €`;
}

/**
 * Cerca una breve query dentro TUTTI i dati reali di Jarvis:
 * task aperti, calendario, università, viaggi/voli, spese recenti, debiti/prestiti,
 * obiettivi, persone, memoria, incarichi, ristoranti, notifiche/posta, abitudini,
 * letture, lista spesa, watchlist, ticket watchlist, ricette, dieta, documenti Mac, link.
 * Ritorna fino a 5 riscontri distinti: [{ dove, titolo, esatto, taskId? }].
 */
export function cercaInJarvis(testo, dati = {}) {
  const ago = senzaArticoli(testo);
  if (ago.length < 3) return [];

  const trovati = [];
  const visti = new Set();
  const aggiungi = (dove, titolo, { esatto = false, taskId = null } = {}) => {
    const t = estrattoBreve(titolo, 64);
    if (!t) return;
    const key = `${dove}:${normalizza(t)}`;
    if (visti.has(key)) return;
    visti.add(key);
    trovati.push({ dove, titolo: t, esatto, ...(taskId ? { taskId } : {}) });
  };

  // 1. Task aperti (titolo, nota, persona, progetto, tag) — con fascia visibile nell'anteprima
  const etichettaFascia = (t) => (t.fascia === "in-ritardo" ? " [in ritardo]" : t.fascia === "oggi" ? " [oggi]" : "");
  for (const task of dati.tasks || []) {
    if (task.completedAt) continue;
    if (matchaTermine(task.title, ago)) {
      aggiungi("Task", `${task.title}${etichettaFascia(task)}`, { esatto: normalizza(task.title) === ago, taskId: task.id || null });
    } else if (task.persona && matchaTermine(task.persona, ago)) {
      aggiungi("Persone", `${task.persona} (task: ${task.title})`, { taskId: task.id || null });
    } else if (task.progetto && matchaTermine(task.progetto, ago)) {
      aggiungi("Task", `progetto ${task.progetto}`, { taskId: task.id || null });
    } else if ((task.tags || []).some((tag) => matchaTermine(tag, ago))) {
      aggiungi("Task", `${task.title}${etichettaFascia(task)}`, { taskId: task.id || null });
    } else if (task.note && matchaTermine(task.note, ago)) {
      aggiungi("Task", `${task.title}${etichettaFascia(task)}`, { taskId: task.id || null });
    }
  }

  // 2. Eventi in calendario (con data/ora già leggibile nell'anteprima!)
  const tz = dati.timeZone || "Europe/Rome";
  for (const ev of dati.events || []) {
    if (matchaTermine(ev.title, ago)) {
      const quando = formattaDataBreve(ev.start, tz);
      aggiungi("Calendario", quando ? `${ev.title} (${quando})` : ev.title, { esatto: normalizza(ev.title) === ago });
    }
  }

  const profile = dati.profile || {};

  // 3. Università (esami con data + orario lezioni)
  for (const ex of profile.university?.exams || []) {
    const nome = ex.subject || ex.name || ex.title || "";
    if (matchaTermine(nome, ago)) {
      const quando = formattaDataBreve(ex.date, tz);
      aggiungi("Università", quando ? `${nome} (${quando})` : nome, { esatto: normalizza(nome) === ago });
    }
  }
  for (const lez of profile.university?.schedule || []) {
    const nome = lez.subject || lez.name || "";
    if (matchaTermine(nome, ago)) aggiungi("Università", nome);
  }

  // 4. Viaggi e voli
  for (const trip of profile.trips || []) {
    const nome = trip.destination || trip.title || "";
    if (matchaTermine(nome, ago)) aggiungi("Viaggi", nome, { esatto: normalizza(nome) === ago });
    for (const v of trip.voli || []) {
      const etichetta = [v.compagnia, v.numeroVolo, v.da, v.a].filter(Boolean).join(" ");
      if (matchaTermine(etichetta, ago)) {
        const quando = formattaDataBreve(v.partenzaAt || v.data, tz);
        aggiungi("Viaggi", quando ? `${etichetta} (${quando})` : etichetta);
      }
    }
  }

  // 5. Spese recenti (importo formattato italiano)
  for (const exp of dati.expenses || []) {
    if (matchaTermine(exp.description, ago)) {
      const cifra = exp.amount != null ? ` (${formattaEuro(exp.amount)})` : "";
      aggiungi("Spese", `${exp.description}${cifra}`, { esatto: normalizza(exp.description) === ago });
    }
  }

  // 6. Debiti e prestiti
  for (const d of dati.debts || []) {
    if (d.saldo === 0) continue;
    if (matchaTermine(d.persona, ago)) {
      const segno = d.saldo > 0 ? `+${formattaEuro(d.saldo)}` : formattaEuro(d.saldo);
      aggiungi("Debiti", `${d.persona} (${segno})`, { esatto: normalizza(d.persona) === ago });
    }
  }

  // 7. Obiettivi
  const goalsList = Array.isArray(dati.goals)
    ? dati.goals
    : [...(dati.goals?.week || []), ...(dati.goals?.month || [])];
  for (const g of goalsList) {
    if (g.done) continue;
    if (matchaTermine(g.text || g.title, ago)) aggiungi("Obiettivi", g.text || g.title);
  }

  // 8. Persone e compleanni
  for (const p of dati.people || []) {
    if (matchaTermine(p.name, ago)) aggiungi("Persone", p.name, { esatto: normalizza(p.name) === ago });
  }

  // 9. Memoria di Jarvis (es. targa, wifi, codice fiscale, IBAN, appunti)
  for (const mem of dati.memory || []) {
    if (matchaTermine(mem.text, ago)) aggiungi("Memoria", mem.text);
  }

  // 10. Incarichi e ricerche
  for (const a of dati.assignments || []) {
    if (matchaTermine(a.title, ago)) aggiungi("Incarichi", a.title, { esatto: normalizza(a.title) === ago });
  }

  // 11. Ristoranti salvati
  for (const r of dati.restaurants || []) {
    if (matchaTermine(r.name, ago)) aggiungi("Ristoranti", r.name, { esatto: normalizza(r.name) === ago });
  }

  // 12. Abitudini, Letture, Lista spesa, Watchlist, Ticket watchlist, Ricette, Dieta
  for (const h of profile.habits || []) {
    if (matchaTermine(h.name || h.title, ago)) aggiungi("Abitudini", h.name || h.title, { esatto: normalizza(h.name || h.title) === ago });
  }
  for (const b of profile.reading || []) {
    const label = [b.title, b.author].filter(Boolean).join(" — ");
    if (matchaTermine(b.title, ago) || matchaTermine(b.author, ago)) aggiungi("Letture", label);
  }
  for (const item of profile.shoppingList || []) {
    if (!item.inactive && !item.bought && matchaTermine(item.name, ago)) aggiungi("Lista spesa", item.name, { esatto: normalizza(item.name) === ago });
  }
  for (const w of profile.watchlist || []) {
    const label = [w.name, w.symbol].filter(Boolean).join(" ");
    if (matchaTermine(label, ago)) aggiungi("Mercati", label);
  }
  for (const tw of profile.ticketWatchlist || []) {
    const label = typeof tw === "string" ? tw : (tw.name || tw.query || tw.artist || "");
    if (matchaTermine(label, ago)) aggiungi("Biglietti", label);
  }
  for (const rec of profile.savedRecipes || []) {
    const label = rec.name || rec.title || "";
    if (matchaTermine(label, ago)) aggiungi("Ricette", label);
  }
  if (profile.dietPlan && typeof profile.dietPlan === "object") {
    const pasti = JSON.stringify(profile.dietPlan);
    if (matchaTermine(pasti, ago)) aggiungi("Dieta", `presente nel tuo piano dieta`);
  }

  // 13. Notifiche e Posta recente
  for (const n of dati.notifiche || []) {
    if (matchaTermine(n.titolo, ago) || matchaTermine(n.testo, ago)) {
      aggiungi(n.tipo === "posta" ? "Posta" : "Notifiche", n.titolo);
    }
  }

  // 14. Documenti sul Mac
  for (const doc of dati.macDocs || []) {
    const label = typeof doc === "string" ? doc : (doc.nome || doc.name || doc.titolo || doc.path || "");
    if (matchaTermine(label, ago)) aggiungi("Documenti Mac", label);
  }

  // 15. Collegamenti salvati
  for (const link of dati.links || []) {
    const label = link.title || link.label || link.name || "";
    if (matchaTermine(label, ago)) aggiungi("Collegamenti", label);
  }

  return trovati.slice(0, 5);
}

// Sceglie l'agente migliore in base a dove sono stati trovati i dati dentro Jarvis.
function agentePerRiscontri(riscontri) {
  const aree = new Set((riscontri || []).map((r) => r.dove));
  if (aree.size !== 1) return "generale";
  const [unica] = aree;
  const mappa = {
    Spese: "finanze",
    Debiti: "finanze",
    Mercati: "finanze",
    Università: "universita",
    Posta: "posta",
    Abitudini: "salute",
    Ricette: "salute",
    Dieta: "salute",
    Persone: "persone",
    Letture: "interessi",
    Ristoranti: "interessi",
    Task: "pianificatore",
    Calendario: "pianificatore",
    Obiettivi: "pianificatore",
  };
  return mappa[unica] || "generale";
}

// Una parola singola (o articolo + parola, es. "amazon", "il dentista", "passaporto") senza verbo,
// senza cifre e senza orario è quasi sempre ambigua anche se non ancora presente nelle tabelle locali.
const PAROLE_NON_AMBIGUE = new Set(["ok", "si", "no", "ciao", "buongiorno", "buonasera", "grazie", "perfetto", "bene", "va bene", "fatto"]);

function eParolaSingolaAmbigua(testo) {
  const pulito = senzaArticoli(testo);
  if (pulito.length < 3 || PAROLE_NON_AMBIGUE.has(pulito)) return false;
  const parole = pulito.split(/\s+/).filter(Boolean);
  return parole.length === 1 && /^[a-z0-9àèéìòù-]+$/i.test(parole[0]);
}

/**
 * Decide se un messaggio breve è ambiguo:
 *  1) combacia con una sezione di Jarvis, OR
 *  2) combacia con qualcosa già presente in qualunque area di Jarvis, OR
 *  3) è una parola singola secca senza verbo/cifra/data (es. "amazon", "passaporto").
 * Se sì, ritorna { testo, sezione, riscontri, opzioni, messaggio }; altrimenti null.
 */
export function analizzaAmbiguita(testo, datiJarvis = {}) {
  const pulito = String(testo || "").trim();
  if (!pulito || eCatturaChiara(pulito)) return null;

  const sezione = trovaSezioneJarvis(pulito);
  const riscontri = cercaInJarvis(pulito, datiJarvis);
  const singolaAmbigua = !sezione && riscontri.length === 0 && eParolaSingolaAmbigua(pulito);
  if (!sezione && riscontri.length === 0 && !singolaAmbigua) return null;

  const taskTrovato = riscontri.find((r) => r.dove === "Task" && r.taskId) || null;
  const haGiaTaskUguale = riscontri.some((r) => r.dove === "Task" && r.esatto);
  const titoloTaskPulito = taskTrovato ? taskTrovato.titolo.replace(/\s+\[(?:oggi|in ritardo)\]$/, "") : null;
  const etichettaTask = haGiaTaskUguale ? `Creare un altro task «${pulito}»` : `Creare un task «${pulito}»`;

  let opzione1;
  if (sezione) {
    opzione1 = {
      chiave: "1",
      tipo: sezione.azioneDiretta ? "azione" : "agente",
      azione: sezione.azioneDiretta || null,
      agentId: sezione.agentId || null,
      domanda: sezione.domanda(pulito),
      etichetta: sezione.etichetta,
    };
  } else if (riscontri.length > 0) {
    opzione1 = {
      chiave: "1",
      tipo: "agente",
      azione: null,
      agentId: agentePerRiscontri(riscontri),
      domanda: `Mostrami tutto quello che hai in Jarvis su "${pulito}"`,
      etichetta: `Vedere cosa hai in Jarvis su «${pulito}»`,
    };
  } else {
    opzione1 = {
      chiave: "1",
      tipo: "agente",
      azione: null,
      agentId: "generale",
      domanda: `Cerca in tutto Jarvis e nelle email se c'è qualcosa su "${pulito}"`,
      etichetta: `Cercare «${pulito}» in Jarvis e nelle email`,
    };
  }

  const opzione2 = {
    chiave: "2",
    tipo: "cattura",
    testo: pulito,
    etichetta: etichettaTask,
  };

  const opzioni = [opzione1, opzione2];

  // Se c'è un task aperto corrispondente (es. "Chiamare Marco" o "mail"), offriamo anche di segnarlo come fatto!
  if (taskTrovato && taskTrovato.taskId) {
    opzioni.push({
      chiave: "3",
      tipo: "completa_task",
      taskId: taskTrovato.taskId,
      titolo: titoloTaskPulito,
      etichetta: `Segnare come fatto «${titoloTaskPulito}»`,
    });
  }

  const righe = [];
  if (sezione) {
    righe.push(
      haGiaTaskUguale
        ? `🤔 Cosa intendevi con «${pulito}»? (Hai già un task «${pulito}» aperto)`
        : `🤔 Cosa intendevi con «${pulito}»?`,
    );
  } else if (riscontri.length > 0) {
    righe.push(`🤔 Ho trovato «${pulito}» già dentro Jarvis:`);
    for (const r of riscontri.slice(0, 3)) righe.push(`• ${r.dove}: ${r.titolo}`);
    righe.push("", "Cosa volevi fare?");
  } else {
    righe.push(`🤔 Cosa volevi fare con «${pulito}»?`);
  }

  righe.push(`1️⃣ ${opzione1.etichetta}`, `2️⃣ ${opzione2.etichetta}`);
  if (opzioni[2]) righe.push(`3️⃣ ${opzioni[2].etichetta}`);
  righe.push(
    "",
    opzioni.length === 3
      ? "Rispondi *1*, *2* o *3* (oppure «annulla»)."
      : "Rispondi *1* o *2* (oppure «annulla»).",
  );

  return {
    testo: pulito,
    sezione: sezione?.id || null,
    riscontri,
    opzioni,
    messaggio: righe.join("\n"),
  };
}

const ANNULLA_RE = /^(annulla|no|niente|lascia\s+stare|lascia\s+perdere|cancella|stop|nulla)$/i;
const SCELTA_1_RE = /^(1|1️⃣|uno|prima|la\s+prima|opzione\s*1|s[iì]|leggi(?:mi)?|mostra(?:mi)?|vedi|vedere|apri|controlla|cerca|dimmi|info|dettagli|leggile|leggimelo|mostramelo|vediamo)$/i;
const SCELTA_2_RE = /^(2|2️⃣|due|seconda|la\s+seconda|opzione\s*2|task|nuovo\s+task|nuova\s+task|altro\s+task|altra\s+task|crea(?:\s+un(?:a)?\s+(?:altro\s+|altra\s+|nuovo\s+|nuova\s+)?)?task|crea|creare|segna|segnalo|aggiungi|salva|metti\s+in\s+task|cattura)$/i;
const SCELTA_3_RE = /^(3|3️⃣|tre|terza|la\s+terza|opzione\s*3|fatto|completa|completalo|completala|spunta|chiudi|chiuso|segnalo\s+fatto|segna\s+fatto|segna\s+come\s+fatto)$/i;

/**
 * Interpreta la risposta dell'utente a un chiarimento pendente.
 * Ritorna:
 *  - { esito: "annulla" }
 *  - { esito: "opzione", opzione }
 *  - { esito: "altro" }  (l'utente ha cambiato argomento → cancella pendente e gestisci il nuovo messaggio)
 */
export function interpretaRispostaChiarimento(testo, pendente) {
  const opzioni = Array.isArray(pendente?.opzioni) ? pendente.opzioni : [];
  if (opzioni.length < 2) return { esito: "altro" };
  const t = String(testo || "").trim();
  const norm = normalizza(t);
  if (!norm) return { esito: "altro" };

  if (ANNULLA_RE.test(t) || ANNULLA_RE.test(norm)) return { esito: "annulla" };
  if (opzioni[2] && (SCELTA_3_RE.test(t) || SCELTA_3_RE.test(norm))) return { esito: "opzione", opzione: opzioni[2] };
  if (SCELTA_1_RE.test(t) || SCELTA_1_RE.test(norm)) return { esito: "opzione", opzione: opzioni[0] };
  if (SCELTA_2_RE.test(t) || SCELTA_2_RE.test(norm)) return { esito: "opzione", opzione: opzioni[1] };

  // Frasi brevi naturali tipo "leggimi le mail", "volevo le spese", "crea una task", "segnalo come fatto"
  if (norm.length <= 45) {
    if (opzioni[2] && /\b(fatto|completa|spunta|chiudi)\b/.test(norm)) {
      return { esito: "opzione", opzione: opzioni[2] };
    }
    if (/\b(task|segna|aggiungi|crea|salva|metti)\b/.test(norm) && !/\b(leggi|mostra|vedi|quali|dammi)\b/.test(norm)) {
      return { esito: "opzione", opzione: opzioni[1] };
    }
    if (/\b(leggi|leggimi|mostra|mostrami|dammi|vedi|vedere|controlla|apri|cerca|info|dettagli|mail|email|posta|notifiche|spese|esami|calendario|meteo|dieta|obiettivi|memoria)\b/.test(norm)) {
      return { esito: "opzione", opzione: opzioni[0] };
    }
  }

  return { esito: "altro" };
}
