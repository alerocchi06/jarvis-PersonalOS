// La posta dei documenti (nov 2026): carichi la foto o il PDF di un documento (bolletta, scontrino, biglietto, referto,
// contratto…), un modello lo legge e Jarvis PROPONE cosa farne: registrare la spesa, creare un task con la scadenza,
// mettere un appuntamento nel calendario, salvare una nota. Non fa niente da solo: ogni azione si conferma una per una.
// Qui sta la parte pura: ripulire la risposta del modello e trasformarla in azioni. Nessuna rete.

export const TIPI = ["scontrino", "bolletta", "fattura", "biglietto", "appuntamento", "referto", "contratto", "altro"];
export const ETICHETTE_TIPO = { scontrino: "Scontrino", bolletta: "Bolletta", fattura: "Fattura", biglietto: "Biglietto", appuntamento: "Appuntamento", referto: "Referto", contratto: "Contratto", altro: "Documento" };

const DATA_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const ORA_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const testo = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const dataValida = (v) => (typeof v === "string" && DATA_RE.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`)) ? v : null);
const eur = (v) => `€ ${Number(v).toLocaleString("it-IT", { maximumFractionDigits: 2 })}`;
const dataBreve = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });

// parsed: l'oggetto JSON che il modello ha restituito (o null). Ritorna un documento pulito, o null se non c'è niente di utile.
export function sanificaDocumento(parsed) {
  if (!parsed || typeof parsed !== "object") return null;
  const tipo = TIPI.includes(parsed.tipo) ? parsed.tipo : "altro";
  const importo = Number(parsed.importo);
  const doc = {
    tipo,
    titolo: testo(parsed.titolo, 90),
    emittente: testo(parsed.emittente, 60) || null,
    importo: Number.isFinite(importo) && importo > 0 && importo < 1_000_000 ? Math.round(importo * 100) / 100 : null,
    data: dataValida(parsed.data),
    scadenza: dataValida(parsed.scadenza),
    ora: typeof parsed.ora === "string" && ORA_RE.test(parsed.ora) ? parsed.ora : null,
    riassunto: testo(parsed.riassunto, 260),
  };
  if (!doc.titolo && !doc.riassunto) return null;
  if (!doc.titolo) doc.titolo = ETICHETTE_TIPO[tipo];
  return doc;
}

// Le azioni che si possono proporre per un documento (al massimo 4). Ognuna ha un "kind" che il componente sa eseguire
// con le rotte già esistenti: spesa → POST /api/expenses, task → /api/tasks, appuntamento → /api/appointments, nota → /api/memoria.
export function azioniPer(doc) {
  if (!doc) return [];
  const azioni = [];
  const chi = doc.emittente ? ` (${doc.emittente})` : "";

  if (doc.tipo === "scontrino" && doc.importo != null) {
    azioni.push({ id: "spesa", kind: "spesa", etichetta: `Registra la spesa: ${doc.titolo} ${eur(doc.importo)}`, payload: { description: `${doc.titolo}${chi}`, amount: doc.importo } });
  }
  if ((doc.tipo === "bolletta" || doc.tipo === "fattura") && (doc.importo != null || doc.scadenza)) {
    const quanto = doc.importo != null ? ` ${eur(doc.importo)}` : "";
    const entro = doc.scadenza ? ` entro il ${dataBreve(doc.scadenza)}` : "";
    azioni.push({ id: "task-pagare", kind: "task", etichetta: `Crea un task: pagare${quanto}${entro}`, payload: { title: `Pagare ${doc.titolo}${quanto}${entro}`, note: [doc.emittente, doc.riassunto].filter(Boolean).join(" — ") || null } });
  }
  if ((doc.tipo === "biglietto" || doc.tipo === "appuntamento") && doc.data) {
    azioni.push({ id: "appuntamento", kind: "appuntamento", etichetta: `Metti nel calendario: ${dataBreve(doc.data)}${doc.ora ? ` alle ${doc.ora}` : ""}`, payload: { title: doc.titolo, data: doc.data, ora: doc.ora || "09:00" } });
  }
  if (doc.scadenza && doc.tipo !== "bolletta" && doc.tipo !== "fattura") {
    azioni.push({ id: "task-scadenza", kind: "task", etichetta: `Crea un task per la scadenza del ${dataBreve(doc.scadenza)}`, payload: { title: `Scadenza: ${doc.titolo} (${dataBreve(doc.scadenza)})`, note: doc.riassunto || null } });
  }
  const dettagli = [doc.emittente, doc.importo != null ? eur(doc.importo) : null, doc.data ? `del ${dataBreve(doc.data)}` : null, doc.scadenza ? `scade il ${dataBreve(doc.scadenza)}` : null].filter(Boolean).join(", ");
  azioni.push({ id: "nota", kind: "nota", etichetta: "Salva una nota in memoria", payload: { text: `${ETICHETTE_TIPO[doc.tipo]}: ${doc.titolo}${dettagli ? ` — ${dettagli}` : ""}${doc.riassunto ? `. ${doc.riassunto}` : ""}`.slice(0, 500) } });
  return azioni.slice(0, 4);
}
