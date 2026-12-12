// Validazione, descrizione e applicazione pura delle nuove azioni proposte dall'Esecutore vocale/chat:
//   - spostare uno o più task (o tutti quelli in ritardo / di oggi) a una data
//   - spostare un'intera giornata del piano di studio a un'altra data
//   - dividere una spesa con amici (tua quota + crediti nei debiti)
//   - copiare i pasti di ieri
// Pura: nessuna rete, nessun database, nessun orologio. Provata in tests/azioniEsecutore.test.mjs.
import { conGiorno, fasciaEffettiva, fasciaPer } from "./rimanda.js";
import { pianoDaUniversita, studioDelGiorno } from "./pianoStudio.js";
import { applicaOperazione } from "./pianoStudioModifica.js";
import { calcolaDivisione } from "./dividiSpesa.js";

const KEY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const GRUPPI_TASK = new Set(["in-ritardo", "oggi"]);
const MAX_TASK_SPOSTA = 25;

const euro = (n) => (Number.isInteger(n) ? `${n} €` : `${n.toFixed(2).replace(".", ",")} €`);

// ---- 1. Sposta / rimanda task ----

export function validaSpostaTask(args, oggi) {
  const giorno = typeof args?.giorno === "string" ? args.giorno.trim() : "";
  if (!KEY.test(giorno)) return { errore: "Serve la data di arrivo nel formato AAAA-MM-GG." };
  if (oggi && giorno < oggi) return { errore: "Non si possono spostare task in una data passata." };
  const gruppo = GRUPPI_TASK.has(args?.gruppo) ? args.gruppo : null;
  const ids = Array.isArray(args?.ids)
    ? [...new Set(args.ids.map((x) => (typeof x === "string" ? x.trim() : "")).filter(Boolean))].slice(0, MAX_TASK_SPOSTA)
    : null;
  if (!gruppo && (!ids || !ids.length)) {
    return { errore: "Indica gli id dei task da spostare oppure il gruppo ('in-ritardo' o 'oggi')." };
  }
  return { giorno, gruppo, ids: ids?.length ? ids : null };
}

export function selezionaTaskDaSpostare(tasks = [], { ids = null, gruppo = null, oggi }) {
  const aperti = (tasks || []).filter((t) => t && !t.completedAt);
  if (gruppo === "in-ritardo") return aperti.filter((t) => fasciaEffettiva(t, oggi) === "in-ritardo").slice(0, MAX_TASK_SPOSTA);
  if (gruppo === "oggi") return aperti.filter((t) => fasciaEffettiva(t, oggi) === "oggi").slice(0, MAX_TASK_SPOSTA);
  if (Array.isArray(ids) && ids.length) {
    const set = new Set(ids);
    return aperti.filter((t) => set.has(t.id)).slice(0, MAX_TASK_SPOSTA);
  }
  return [];
}

export function applicaSpostaTask(tasks = [], ids = [], giorno, oggi) {
  const set = new Set(ids);
  const nuovaFascia = giorno === oggi ? "oggi" : fasciaPer(giorno, oggi);
  return (tasks || []).map((t) => {
    if (!t || t.completedAt || !set.has(t.id)) return t;
    return { ...t, fascia: nuovaFascia, tags: conGiorno(t.tags, giorno) };
  });
}

export function descriviSpostaTask({ titoli = [], giorno }) {
  if (titoli.length === 1) return `Sposta al ${giorno}: ${titoli[0]}`;
  const primi = titoli.slice(0, 3).join(", ");
  const resto = titoli.length > 3 ? ` e altri ${titoli.length - 3}` : "";
  return `Sposta ${titoli.length} task al ${giorno}: ${primi}${resto}`;
}

// ---- 2. Sposta un'intera giornata del Piano di Studio ----

function fineDelPiano(plan, esami = {}) {
  return [plan.a, ...Object.values(esami || {}).filter((d) => KEY.test(d || ""))].reduce((x, y) => (y > x ? y : x));
}

export function validaSpostaGiornoStudio(args, plan, esami = {}, oggi) {
  if (!plan?.da || !plan?.a || !Array.isArray(plan.materie) || !plan.materie.length) {
    return { errore: "Non c'è ancora un piano di studio." };
  }
  if (!plan.manuali || !Object.keys(plan.manuali).length) {
    return { errore: "Il piano di studio è calcolato in automatico: non ha giorni scritti a mano da spostare." };
  }
  const da = typeof args?.da === "string" ? args.da.trim() : "";
  const a = typeof args?.a === "string" ? args.a.trim() : "";
  if (!KEY.test(da) || !KEY.test(a)) return { errore: "Servono le due date (da e a) nel formato AAAA-MM-GG." };
  const ctx = { oggi, da: plan.da, fine: fineDelPiano(plan, esami), esami, liberi: plan.liberi || [] };
  const r = applicaOperazione(plan, { tipo: "spostaGiorno", da, a }, ctx);
  if (r.errore) return { errore: r.errore };
  const calcolato = pianoDaUniversita(plan, null, oggi, esami);
  const voci = studioDelGiorno(calcolato, da);
  return { da, a, voci, plan: r.plan };
}

export function descriviSpostaGiornoStudio({ da, a, voci = [] }) {
  const elenco = voci.length ? ` (${voci.slice(0, 3).join(", ")}${voci.length > 3 ? ` +${voci.length - 3}` : ""})` : "";
  return `Sposta studio: ${da} → ${a}${elenco}`;
}

// ---- 3. Dividi una spesa con amici ----

export function validaDividiSpesa(args) {
  const descrizione = typeof args?.descrizione === "string" ? args.descrizione.replace(/\s+/g, " ").trim().slice(0, 120) : "";
  const totale = Number(args?.totale);
  const includiMe = args?.includi_me !== false && args?.includiMe !== false;
  if (!descrizione) return { errore: "Serve la descrizione della spesa." };
  if (!Number.isFinite(totale) || totale <= 0) return { errore: "Serve un importo totale maggiore di zero." };
  const divisione = calcolaDivisione({ totale, persone: args?.persone, includiMe });
  if (!divisione) return { errore: "Serve almeno una persona con cui dividere la spesa." };
  return { descrizione, totale, persone: divisione.quote.map((q) => q.persona), includiMe, divisione };
}

export function descriviDividiSpesa({ descrizione, totale, divisione }) {
  const crediti = divisione.quote.map((q) => `${q.persona} ${euro(q.importo)}`).join(", ");
  const mia = divisione.miaQuota > 0 ? `tua spesa ${euro(divisione.miaQuota)} · ` : "solo crediti · ";
  return `Dividi ${euro(totale)} (${descrizione}) in ${divisione.partecipanti}: ${mia}crediti ${crediti}`;
}

// ---- 4. Copia i pasti di ieri ----

export function descriviCopiaPastiIeri(pasti = []) {
  const n = pasti.length;
  const nomi = pasti.slice(0, 3).map((m) => m.name).join(", ");
  const resto = n > 3 ? ` e altri ${n - 3}` : "";
  return `Copia ${n} ${n === 1 ? "pasto" : "pasti"} di ieri: ${nomi}${resto}`;
}
