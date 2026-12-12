// L'esecuzione della squadra (vedi lib/squadra.js): gli agenti scelti rispondono in
// parallelo, ognuno per la sua parte; poi una sintesi sola, scritta da Groq (gratis).
// Tutti gli eventi che racconta la Modalità Jarvis passano da `onEvent`.
import OpenAI from "openai";
import { AGENTS, freeLlmConfig } from "@/lib/agents";
import { streamAgentAnswer } from "@/lib/agent";
import { recordApiCall } from "@/lib/store";
import { historyContext } from "@/lib/conversation";
import { looksSensitive } from "@/lib/finanza";

const SINTESI = `Sei Jarvis, l'assistente personale dell'utente, in italiano. Ti arrivano i contributi dei tuoi agenti specializzati alla stessa domanda. Uniscili in UNA risposta sola, breve e coerente: niente ripetizioni, niente intestazioni con i nomi degli agenti, testo semplice senza markdown (niente asterischi o cancelletti). Se due contributi si contraddicono, dillo. Non inventare niente che non sia nei contributi. Gli orari sono sempre quelli locali già scritti.`;

// Fa lavorare i membri in parallelo. Restituisce [{ id, testo }] (solo chi ha risposto).
export async function lavoraInSquadra({ text, ids, history, onEvent, ctx }) {
  onEvent?.({ type: "squadra", agenti: ids.map((id) => ({ id, nome: AGENTS[id].nome, icona: AGENTS[id].icona })) });
  const sub = `${text}\n\n(Rispondi solo per ciò che riguarda il tuo ambito, in al massimo quattro frasi: la risposta finale la unisce Jarvis.)`;
  const risultati = await Promise.all(ids.map(async (id) => {
    onEvent?.({ type: "membro", id, stato: "lavora" });
    let out = "";
    try {
      const proprio = (ev) => { if (ev.type === "strumenti") onEvent?.({ type: "membro_strumenti", id, nomi: ev.nomi }); };
      for await (const chunk of streamAgentAnswer(sub, { agentId: id, onEvent: proprio, ctx, context: historyContext(AGENTS[id], history), soloGratis: true })) out += chunk;
    } catch (error) {
      console.error(`squadra: ${id} non ha risposto:`, error?.message || error);
    }
    onEvent?.({ type: "membro", id, stato: "fatto" });
    return { id, testo: out.trim() };
  }));
  return risultati.filter((r) => r.testo);
}

// La risposta unica, a pezzi. Senza Groq (o se compaiono dati sensibili / se fallisce) si mettono in fila i contributi.
export async function* sintesi({ text, contributi, voce = false }) {
  const testoCompleto = `${text} ${contributi.map((c) => c.testo).join(" ")}`;
  const cfg = looksSensitive(testoCompleto) ? null : freeLlmConfig(process.env);
  if (cfg && contributi.length > 1) {
    try {
      const client = new OpenAI({ apiKey: cfg.apiKey, baseURL: cfg.baseURL, timeout: 20000, maxRetries: 1 });
      const sys = voce ? `${SINTESI} Questa risposta verrà letta AD ALTA VOCE: usa 2-3 frasi brevi e discorsive, senza elenchi, parentesi né simboli.` : SINTESI;
      const user = `Domanda: ${text}\n\nContributi:\n${contributi.map((c) => `• ${AGENTS[c.id].nome}: ${c.testo}`).join("\n")}`;
      const stream = await client.chat.completions.create({ model: cfg.model, stream: true, max_tokens: 700, messages: [{ role: "system", content: sys }, { role: "user", content: user }] });
      let any = false;
      for await (const part of stream) {
        const d = part.choices?.[0]?.delta?.content;
        if (d) { any = true; yield d; }
      }
      if (any) { recordApiCall({ kind: `squadra-gratis:${cfg.provider}`, inputTokens: 0, outputTokens: 0, webSearches: 0, costUsd: 0 }).catch(() => {}); return; }
    } catch (error) {
      console.error("squadra: sintesi fallita, metto i contributi in fila:", error?.message || error);
    }
  }
  yield contributi.map((c) => (contributi.length > 1 ? `${AGENTS[c.id].nome}: ${c.testo}` : c.testo)).join("\n\n");
}
