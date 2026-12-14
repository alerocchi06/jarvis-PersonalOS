// Chiarimento intelligente su WhatsApp (dic 2026):
// Quando l'utente scrive qualcosa di breve/ambiguo (es. "mail", "esami", "Analisi", "Marco"),
// invece di creare subito un task alla cieca, Jarvis controlla se corrisponde a una sezione
// di Jarvis o a qualcosa già presente nei suoi dati (task, calendario, università, viaggi,
// notifiche, abitudini, letture, lista spesa, mercati) e chiede con 1/2 cosa intendeva fare.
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
const LETTURA_DIRETTA_RE = /^(leggi(?:mi)?|mostra(?:mi)?|dammi|fammi\s+vedere|controlla(?:mi)?|apri(?:mi)?|vedi|cerca(?:mi)?|riassumi(?:mi)?|elenca(?:mi)?|dimmi|trovami|trova\s+(?:le|la|il|i|gli|un|una|su|in|tra)|che\s+(?:mail|email|esami|spese|impegni|task|voli|notifiche|lezioni|appuntamenti|libri|viaggi)|ho\s+(?:mail|email|notifiche|esami|voli|impegni|appuntamenti|lezioni|task))\b/i;

export function eRichiestaLetturaDiretta(testo) {
  const t = String(testo || "").trim();
  if (!t || t.length > 240) return false;
  return LETTURA_DIRETTA_RE.test(t);
}

// Catture chiaramente intenzionali (importi, orari/date, verbi d'azione espliciti o frasi lunghe):
// queste NON vanno mai rallentate da domande di chiarimento.
const IMPORTO_RE = /(?:€|\beuro\b|\beur\b|\b\d+(?:[.,]\d{1,2})?\s*(?:€|euro|eur)\b)/i;
const ORARIO_DATA_RE = /(?:\balle\s+\d{1,2}(?::\d{2})?\b|\b\d{1,2}:\d{2}\b|\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b|\b(stamattina|stasera|stanotte|dopodomani|tra\s+\d+\s*(?:min|ore|giorni))\b|\b(domani|luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabato|domenica)\s+(?:alle|mattina|pomeriggio|sera|\d)|\b(oggi|domani)\s+alle\b)/i;
const VERBO_CATTURA_RE = /^(ho\s+(?:speso|pagato|preso|comprato|mangiato|bevuto|dormito|fatto|finito|prestato|ricevuto|incassato|guadagnato|prenotato|chiamato|mandato|inviato|scritto)|speso|pagato|incassato|guadagnato|prestato|ricorda(?:mi)?|segna(?:mi)?|aggiungi(?:mi)?|metti(?:mi)?|crea(?:mi)?|salva(?:mi)?|annota(?:mi)?|elimina|cancella|togli|sposta|rimanda|completa|fatto|devo|bisogna|comprare|compra|chiamare|chiama|richiamare|richiama|mandare|manda|inviare|invia|prenotare|prenota|pagare|paga|fare|finire|finisci|studiare|studia|preparare|prepara|portare|porta|ritirare|ritira|prendere|prendi|scrivere|scrivi|rispondere|rispondi|fissare|fissa|mangiato|dormito|colazione\s+con|pranzo\s+con|cena\s+con|spuntino\s+con)\b/i;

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

// Sezioni/domini noti di Jarvis: se l'utente scrive solo il nome della sezione (o con articolo)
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
    parole: ["spese", "finanze", "soldi", "patrimonio", "budget", "abbonamenti", "debiti", "prestiti", "conti", "banca", "investimenti", "mercati", "borsa"],
    etichetta: "Vedere il riepilogo di soldi e spese",
    agentId: "finanze",
    domanda: (t) => `Dammi un riepilogo aggiornato su: ${t}`,
  },
  {
    id: "universita",
    nome: "Università",
    parole: ["esami", "esame", "universita", "lezioni", "orario", "libretto", "voti", "cfu"],
    etichetta: "Vedere esami e università",
    agentId: "universita",
    domanda: (t) => `Mostrami la situazione aggiornata su: ${t}`,
  },
  {
    id: "calendario",
    nome: "Calendario",
    parole: ["calendario", "impegni", "appuntamenti", "agenda", "settimana", "domani"],
    etichetta: "Vedere i tuoi impegni in calendario",
    agentId: "pianificatore",
    domanda: (t) => `Mostrami i miei impegni e appuntamenti per: ${t}`,
  },
  {
    id: "task",
    nome: "Task",
    parole: ["task", "compiti", "todo", "to-do", "cose da fare", "progetti"],
    etichetta: "Vedere i tuoi task aperti",
    agentId: "pianificatore",
    domanda: () => "Elencami i miei task aperti più importanti",
  },
  {
    id: "salute",
    nome: "Salute",
    parole: ["salute", "dieta", "calorie", "pasti", "sonno", "medicine", "farmaci", "corpo", "peso", "acqua"],
    etichetta: "Vedere il riepilogo di salute e corpo",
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
    parole: ["viaggi", "viaggio", "valigia", "vacanza", "vacanze"],
    etichetta: "Vedere i tuoi viaggi in programma",
    agentId: "generale",
    domanda: () => "Mostrami i miei viaggi in programma e i prossimi spostamenti",
  },
  {
    id: "sport",
    nome: "Sport",
    parole: ["sport", "f1", "formula 1", "calcio", "partite", "classifica", "palestra", "allenamenti"],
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
    parole: ["news", "notizie"],
    etichetta: "Vedere le notizie principali di oggi",
    agentId: "ricerca",
    domanda: () => "Dammi le notizie principali di oggi in breve",
  },
  {
    id: "persone",
    nome: "Persone",
    parole: ["persone", "contatti", "compleanni", "compleanno"],
    etichetta: "Controllare persone e compleanni",
    agentId: "persone",
    domanda: (t) => `Mostrami quello che hai in Jarvis su: ${t}`,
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
  // Confine di parola all'inizio dell'occorrenza: "analisi" matcha "Analisi 1" e "Lezione di Analisi",
  // ma "mail" non matcha "email" a caso nei testi lunghi se non come parola/prefisso.
  const idx = testo.indexOf(ago);
  if (idx === -1) return false;
  const prima = idx === 0 ? " " : testo[idx - 1];
  const dopo = idx + ago.length >= testo.length ? " " : testo[idx + ago.length];
  const inizioParola = /[\s\-_/]/.test(prima);
  const fineParola = /[\s\-_/0-9]/.test(dopo) || ago.length >= 5;
  return inizioParola && fineParola;
}

/**
 * Cerca una breve query nei dati reali di Jarvis (task aperti, calendario, università,
 * viaggi/voli, notifiche recenti, abitudini, letture, lista spesa, watchlist, persone).
 * Ritorna fino a 4 riscontri distinti: [{ dove, titolo, esatto }].
 */
export function cercaInJarvis(testo, dati = {}) {
  const ago = senzaArticoli(testo);
  if (ago.length < 3) return [];

  const trovati = [];
  const visti = new Set();
  const aggiungi = (dove, titolo, esatto = false) => {
    const t = String(titolo || "").trim();
    if (!t) return;
    const key = `${dove}:${normalizza(t)}`;
    if (visti.has(key)) return;
    visti.add(key);
    trovati.push({ dove, titolo: t.slice(0, 60), esatto });
  };

  // 1. Task aperti (titolo, persona, progetto, tag)
  for (const task of dati.tasks || []) {
    if (task.completedAt) continue;
    if (matchaTermine(task.title, ago)) aggiungi("Task", task.title, normalizza(task.title) === ago);
    else if (task.persona && matchaTermine(task.persona, ago)) aggiungi("Persone", `${task.persona} (task: ${task.title})`, false);
    else if (task.progetto && matchaTermine(task.progetto, ago)) aggiungi("Task", `progetto ${task.progetto}`, false);
    else if ((task.tags || []).some((tag) => matchaTermine(tag, ago))) aggiungi("Task", task.title, false);
  }

  // 2. Eventi in calendario
  for (const ev of dati.events || []) {
    if (matchaTermine(ev.title, ago)) aggiungi("Calendario", ev.title, normalizza(ev.title) === ago);
  }

  const profile = dati.profile || {};

  // 3. Università (esami + orario lezioni)
  for (const ex of profile.university?.exams || []) {
    const nome = ex.subject || ex.name || ex.title || "";
    if (matchaTermine(nome, ago)) aggiungi("Università", nome, normalizza(nome) === ago);
  }
  for (const lez of profile.university?.schedule || []) {
    const nome = lez.subject || lez.name || "";
    if (matchaTermine(nome, ago)) aggiungi("Università", nome, false);
  }

  // 4. Viaggi e voli
  for (const trip of profile.trips || []) {
    const nome = trip.destination || trip.title || "";
    if (matchaTermine(nome, ago)) aggiungi("Viaggi", nome, normalizza(nome) === ago);
    for (const v of trip.voli || []) {
      const etichetta = [v.compagnia, v.numeroVolo, v.da, v.a].filter(Boolean).join(" ");
      if (matchaTermine(etichetta, ago)) aggiungi("Viaggi", etichetta, false);
    }
  }

  // 5. Abitudini, Letture, Lista spesa, Watchlist
  for (const h of profile.habits || []) {
    if (matchaTermine(h.name || h.title, ago)) aggiungi("Abitudini", h.name || h.title, normalizza(h.name || h.title) === ago);
  }
  for (const b of profile.reading || []) {
    const label = [b.title, b.author].filter(Boolean).join(" — ");
    if (matchaTermine(b.title, ago) || matchaTermine(b.author, ago)) aggiungi("Letture", label, false);
  }
  for (const item of profile.shoppingList || []) {
    if (!item.inactive && !item.bought && matchaTermine(item.name, ago)) aggiungi("Lista spesa", item.name, normalizza(item.name) === ago);
  }
  for (const w of profile.watchlist || []) {
    const label = [w.name, w.symbol].filter(Boolean).join(" ");
    if (matchaTermine(label, ago)) aggiungi("Mercati", label, false);
  }

  // 6. Notifiche recenti (es. email urgenti/riepilogo, biglietti, avvisi)
  for (const n of dati.notifiche || []) {
    if (matchaTermine(n.titolo, ago)) {
      aggiungi(n.tipo === "posta" ? "Posta" : "Notifiche", n.titolo, false);
    }
  }

  return trovati.slice(0, 4);
}

/**
 * Decide se un messaggio breve è ambiguo (combacia con una sezione di Jarvis o con dati
 * già presenti in Jarvis). Se sì, ritorna { testo, opzioni, messaggio }; altrimenti null.
 */
export function analizzaAmbiguita(testo, datiJarvis = {}) {
  const pulito = String(testo || "").trim();
  if (!pulito || eCatturaChiara(pulito)) return null;

  const sezione = trovaSezioneJarvis(pulito);
  const riscontri = cercaInJarvis(pulito, datiJarvis);
  if (!sezione && riscontri.length === 0) return null;

  const haGiaTaskUguale = riscontri.some((r) => r.dove === "Task" && r.esatto);
  const etichettaTask = haGiaTaskUguale ? `Creare un altro task «${pulito}»` : `Creare un task «${pulito}»`;

  const opzione1 = sezione
    ? {
        chiave: "1",
        tipo: sezione.azioneDiretta ? "azione" : "agente",
        azione: sezione.azioneDiretta || null,
        agentId: sezione.agentId || null,
        domanda: sezione.domanda(pulito),
        etichetta: sezione.etichetta,
      }
    : {
        chiave: "1",
        tipo: "agente",
        azione: null,
        agentId: null,
        domanda: `Mostrami tutto quello che hai in Jarvis su "${pulito}"`,
        etichetta: `Vedere cosa hai in Jarvis su «${pulito}»`,
      };

  const opzione2 = {
    chiave: "2",
    tipo: "cattura",
    testo: pulito,
    etichetta: etichettaTask,
  };

  const righe = [];
  if (sezione) {
    righe.push(
      haGiaTaskUguale
        ? `🤔 Cosa intendevi con «${pulito}»? (Hai già un task «${pulito}» aperto)`
        : `🤔 Cosa intendevi con «${pulito}»?`,
    );
  } else {
    righe.push(`🤔 Ho trovato «${pulito}» già dentro Jarvis:`);
    for (const r of riscontri.slice(0, 3)) righe.push(`• ${r.dove}: ${r.titolo}`);
    righe.push("", "Cosa volevi fare?");
  }

  righe.push(
    `1️⃣ ${opzione1.etichetta}`,
    `2️⃣ ${opzione2.etichetta}`,
    "",
    "Rispondi *1* o *2* (oppure «annulla»).",
  );

  return {
    testo: pulito,
    sezione: sezione?.id || null,
    riscontri,
    opzioni: [opzione1, opzione2],
    messaggio: righe.join("\n"),
  };
}

const ANNULLA_RE = /^(annulla|no|niente|lascia\s+stare|lascia\s+perdere|cancella|stop|nulla)$/i;
const SCELTA_1_RE = /^(1|1️⃣|uno|prima|la\s+prima|opzione\s*1|s[iì]|leggi(?:mi)?|mostra(?:mi)?|vedi|vedere|apri|controlla|cerca|dimmi|info|dettagli|leggile|leggimelo|mostramelo|vediamo)$/i;
const SCELTA_2_RE = /^(2|2️⃣|due|seconda|la\s+seconda|opzione\s*2|task|nuovo\s+task|nuova\s+task|altro\s+task|altra\s+task|crea(?:\s+un(?:a)?\s+(?:altro\s+|altra\s+|nuovo\s+|nuova\s+)?)?task|crea|creare|segna|segnalo|aggiungi|salva|metti\s+in\s+task|cattura)$/i;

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
  if (SCELTA_1_RE.test(t) || SCELTA_1_RE.test(norm)) return { esito: "opzione", opzione: opzioni[0] };
  if (SCELTA_2_RE.test(t) || SCELTA_2_RE.test(norm)) return { esito: "opzione", opzione: opzioni[1] };

  // Frasi brevi naturali tipo "leggimi le mail", "volevo le spese", "crea una task"
  if (norm.length <= 45) {
    if (/\b(task|segna|aggiungi|crea|salva|metti)\b/.test(norm) && !/\b(leggi|mostra|vedi|quali|dammi)\b/.test(norm)) {
      return { esito: "opzione", opzione: opzioni[1] };
    }
    if (/\b(leggi|leggimi|mostra|mostrami|dammi|vedi|vedere|controlla|apri|info|dettagli|mail|email|posta|notifiche|spese|esami|calendario)\b/.test(norm)) {
      return { esito: "opzione", opzione: opzioni[0] };
    }
  }

  return { esito: "altro" };
}
