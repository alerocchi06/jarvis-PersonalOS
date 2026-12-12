// Tutte le caselle di posta insieme (dic 2026, l'utente: "controllare più caselle insieme, inclusa quella accademica"). La Gmail
// principale (profile.google_refresh_token) più le altre caselle Google (profile.altre_caselle, lib/storeParts/tickets.js).
// Chi legge la posta (riepilogo, mail urgenti, domande a Jarvis) passa da qui invece di chiamare Gmail con un token solo.
// Ogni mail porta `casella` (l'indirizzo da cui viene); gli id delle caselle in più hanno un prefisso "n~" (n = posizione) così
// contenutoDa(id) sa a quale account chiedere il testo. La principale tiene l'id di Gmail com'era: niente cambia per lei.
import { readTicketAlertsConfig, readAltreCaselle, readProfile } from "@/lib/store";
import { searchMail, getMessageContent, getReplyHeaders } from "@/lib/gmail";

/** [{ email, refreshToken, principale }] — prima la principale (se collegata), poi le altre. */
export async function leggiCaselle() {
  const [config, altre, profilo] = await Promise.all([
    readTicketAlertsConfig(),
    readAltreCaselle().catch(() => []),
    readProfile({ light: true }).catch(() => ({})),
  ]);
  const out = [];
  if (config.refreshToken) out.push({ email: profilo.googleConnectedEmail || "Gmail", refreshToken: config.refreshToken, principale: true });
  altre.forEach((c) => out.push({ email: c.email, refreshToken: c.refreshToken, principale: false }));
  return out;
}

const idPer = (indice, id) => (indice === 0 ? id : `${indice}~${id}`);

/**
 * Cerca in tutte le caselle e unisce, dalla più recente: al massimo `max` per casella. Una casella che non risponde non ferma le
 * altre; se nessuna risponde si rilancia il primo errore (chi chiama sa già dire "ricollega Gmail" quando è scaduto).
 */
export async function cercaInTutte({ query, max = 10, caselle = null }) {
  const elenco = caselle || (await leggiCaselle());
  if (!elenco.length) return [];
  const esiti = await Promise.allSettled(elenco.map((c) => searchMail({ refreshToken: c.refreshToken, query, max })));
  if (esiti.every((e) => e.status === "rejected")) throw esiti[0].reason;
  const tutte = [];
  esiti.forEach((e, i) => {
    if (e.status === "rejected") { console.error(`posta: la casella ${elenco[i].email} non risponde, continuo con le altre:`, e.reason?.message || e.reason); return; }
    for (const m of e.value) tutte.push({ ...m, id: idPer(i, m.id), casella: elenco[i].email });
  });
  const quando = (m) => { const t = Date.parse(m.data || ""); return Number.isNaN(t) ? 0 : t; };
  return tutte.sort((a, b) => quando(b) - quando(a));
}

/** Il testo di una mail trovata con cercaInTutte, chiesto all'account giusto. */
export async function contenutoDa(id, caselle = null) {
  const elenco = caselle || (await leggiCaselle());
  const m = /^(\d+)~(.+)$/.exec(String(id));
  const casella = m ? elenco[Number(m[1])] : elenco[0];
  if (!casella) throw new Error("casella non trovata");
  return getMessageContent({ refreshToken: casella.refreshToken, messageId: m ? m[2] : id });
}

/** Sceglie l'account Gmail giusto (quello del messaggio a cui rispondi, quello richiesto o la principale). */
export async function risolviCasella({ rispondiA = null, casella = null, caselle = null } = {}) {
  const elenco = caselle || (await leggiCaselle());
  if (!elenco.length) return null;
  if (rispondiA) {
    const m = /^(\d+)~(.+)$/.exec(String(rispondiA));
    const scelta = m ? elenco[Number(m[1])] : elenco[0];
    if (scelta) return { ...scelta, messageId: m ? m[2] : String(rispondiA) };
  }
  if (casella) {
    const c = elenco.find((x) => x.email.toLowerCase() === casella.toLowerCase());
    if (c) return { ...c, messageId: null };
  }
  return { ...elenco[0], messageId: null };
}

/** Intestazioni di risposta di una mail trovata con cercaInTutte, dall'account giusto. */
export async function metadatiRisposta(id, caselle = null) {
  const scelta = await risolviCasella({ rispondiA: id, caselle });
  if (!scelta || !scelta.messageId) throw new Error("casella non trovata");
  const meta = await getReplyHeaders({ refreshToken: scelta.refreshToken, messageId: scelta.messageId });
  return { ...meta, casella: scelta.email };
}
