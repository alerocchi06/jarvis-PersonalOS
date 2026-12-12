// L'import del piano di studi, la parte che tocca l'AI e il database (la parte pura e provata sta in lib/importaPiano.js).
// Quale AI (regola dell'8 nov 2026): un orario universitario non è un dato sensibile, quindi PRIMA l'AI gratuita (Groq); Anthropic
// solo come pezza se la gratuita non risponde o sbaglia il formato, oppure se il testo parla di soldi o salute (looksSensitive).
// Mai chiamata all'apertura di una pagina: solo quando l'utente preme "Leggi".
import Anthropic from "@anthropic-ai/sdk";
import { recordApiCall, updateState } from "@/lib/store";
import { chiediGratis } from "@/lib/iaGratis";
import { looksSensitive } from "@/lib/finanza";
import { getTodayKey } from "@/lib/date";
import { istruzioni, leggiRisposta, unisciUniversita, appuntamentiDaEventi, MAX_TESTO } from "@/lib/importaPiano";
import { MODELLO_SONNET, senzaPensiero } from "./modelliClaude.js";

/** Il testo incollato → l'anteprima { lezioni, esami, eventi, dubbi, ai }, oppure null se nessuna AI ha risposto bene. */
export async function leggiPiano(testo) {
  const user = String(testo || "").slice(0, MAX_TESTO);
  const system = istruzioni(getTodayKey());
  if (!looksSensitive(user)) {
    const gratis = await chiediGratis({ compito: "importa-piano", system, user, maxTokens: 4000, timeoutMs: 40000 });
    const letta = gratis ? leggiRisposta(gratis) : null;
    if (letta) return { ...letta, ai: "gratis" };
    if (gratis) console.error("importa piano: l'AI gratuita ha risposto in modo non valido, ripiego su Anthropic");
  }
  if (!process.env.ANTHROPIC_API_KEY) return null;
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 55_000, maxRetries: 1 });
  const model = process.env.ANTHROPIC_MODEL || MODELLO_SONNET;
  const res = await client.messages.create({ model, ...senzaPensiero(model), max_tokens: 4000, system, messages: [{ role: "user", content: user }] });
  const letta = leggiRisposta(res.content?.map((b) => b.text || "").join(""));
  const inT = res.usage?.input_tokens || 0;
  const outT = res.usage?.output_tokens || 0;
  recordApiCall({ kind: "importa-piano", inputTokens: inT, outputTokens: outT, webSearches: 0, costUsd: (inT * 3 + outT * 15) / 1e6 }).catch(() => {});
  return letta ? { ...letta, ai: "claude" } : null;
}

/**
 * Salva le voci confermate nell'anteprima. Il telefono manda la lista già ripulita, ma qui si ricontrolla tutto (leggiRisposta):
 * mai fidarsi di quello che arriva. Una sola scrittura: Università (solo orario ed esami) e appuntamenti nuovi insieme, spargendo
 * lo stato letto (regola di casa su updateState) così non si cancella niente scritto intanto da altri.
 */
export async function salvaPiano(voci) {
  const pulite = leggiRisposta({ lezioni: voci?.lezioni || [], esami: voci?.esami || [], eventi: voci?.eventi || [] });
  if (!pulite) return { ok: false, error: "niente da salvare" };
  const adesso = new Date().toISOString();
  const conteggio = { lezioni: pulite.lezioni.length, esami: 0, eventi: 0 };
  await updateState((state) => {
    const prima = state.profile?.university || {};
    const university = unisciUniversita(prima, pulite);
    conteggio.esami = (university.exams || []).length - (prima.exams || []).length;
    const nuovi = appuntamentiDaEventi(pulite.eventi, state.appointments || [], { nuovoId: () => crypto.randomUUID(), adesso });
    conteggio.eventi = nuovi.length;
    return {
      ...state,
      profile: { ...state.profile, university },
      ...(nuovi.length ? { appointments: [...(state.appointments || []), ...nuovi] } : {}),
    };
  });
  return { ok: true, ...conteggio };
}
