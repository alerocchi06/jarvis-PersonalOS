import Anthropic from "@anthropic-ai/sdk";
import { readRifRecenti, recordApiCall } from "@/lib/store";
import { leggiCaselle, cercaInTutte } from "@/lib/caselle";
import { chiediGratis } from "@/lib/iaGratis";
import { notifica } from "@/lib/notifica";
import { buildDigestPrompt, parseDigest } from "@/lib/mailDigest";
import { queryUrgenti, SYSTEM_URGENTI, soloNuove, filtraNonUrgenti, formattaMailUrgenti } from "@/lib/mailUrgenti";
import { MODELLO_HAIKU, senzaPensiero } from "./modelliClaude.js";

// Il controllo delle mail urgenti (13 nov 2026), chiamato ogni 15 minuti dalla sveglia di Supabase (supabase/migration_064_mail_urgenti.sql).
// Se non c'è posta nuova non chiama nessun modello e non costa niente. Per decidere cosa è urgente: prima l'AI gratuita (Groq), Anthropic solo
// come pezza se la gratuita non risponde o sbaglia il formato (regola del 13 nov 2026). Sola lettura sulla casella.
async function classificaUrgenti(mails) {
  const user = buildDigestPrompt(mails);
  const gratis = await chiediGratis({ compito: "posta-urgente", system: SYSTEM_URGENTI, user, maxTokens: 600, timeoutMs: 20000 });
  if (gratis) {
    const parsed = parseDigest(gratis, mails.length);
    if (parsed) return parsed;
    console.error("mail urgenti: l'AI gratuita ha risposto in modo non valido, ripiego su Anthropic");
  }
  if (process.env.LOCAL_LLM_PRIVATE === "1" || !process.env.ANTHROPIC_API_KEY) return null;
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 40_000, maxRetries: 1 });
  const model = process.env.ANTHROPIC_MODEL || MODELLO_HAIKU;
  const res = await client.messages.create({ model, ...senzaPensiero(model), max_tokens: 600, system: SYSTEM_URGENTI, messages: [{ role: "user", content: user }] });
  const parsed = parseDigest(res.content?.map((b) => b.text || "").join(""), mails.length);
  if (parsed) recordApiCall({ kind: "posta-urgente", inputTokens: res.usage?.input_tokens || 0, outputTokens: res.usage?.output_tokens || 0, webSearches: 0, costUsd: 0.0004 }).catch(() => {});
  return parsed;
}

// Restituisce { status, body }. Con `prova` calcola e non salva né avvisa niente.
export async function runMailUrgenti({ prova }) {
  // tutte le caselle collegate insieme (lib/caselle.js)
  const caselle = await leggiCaselle();
  if (!caselle.length) return { status: 200, body: { ok: true, skipped: "Google non collegato" } };

  let mails;
  try {
    mails = await cercaInTutte({ query: queryUrgenti(), max: 10, caselle });
  } catch (error) {
    console.error("mail urgenti: lettura Gmail fallita:", error);
    return { status: 502, body: { ok: false, error: "gmail" } };
  }
  if (mails.length === 0) return { status: 200, body: { ok: true, nuove: 0 } };

  const viste = await readRifRecenti({ tipo: "posta_urgente", ore: 6 }).catch(() => new Set());
  const nuove = soloNuove(mails, viste);
  if (nuove.length === 0) return { status: 200, body: { ok: true, nuove: 0, giaAvvisate: mails.length } };

  // Pre-filtro deterministico: newsletter, promo, conferme d'ordine/spedizione e ricevute vengono scartate subito senza chiamare l'AI.
  const candidate = filtraNonUrgenti(nuove);
  if (candidate.length === 0) return { status: 200, body: { ok: true, nuove: nuove.length, filtrate: nuove.length, urgenti: 0 } };

  const parsed = await classificaUrgenti(candidate).catch((error) => { console.error("mail urgenti: classificazione fallita:", error); return null; });
  if (!parsed) return { status: 502, body: { ok: false, error: "modello" } };

  const urgenti = parsed.importanti.map((it) => ({ it, mail: candidate[it.n - 1] })).filter((x) => x.mail);
  const pacchetto = formattaMailUrgenti(urgenti);
  if (prova) {
    return {
      status: 200,
      body: {
        ok: true,
        prova: true,
        nuove: nuove.length,
        candidate: candidate.length,
        urgenti: urgenti.length,
        ...(pacchetto ? { titolo: pacchetto.titolo, testo: pacchetto.testo } : {}),
      },
    };
  }

  // Un solo avviso accorpato per tutte le mail urgenti trovate in questo giro (mai N notifiche separate a raffica).
  if (pacchetto) {
    await notifica({ tipo: "posta_urgente", ...pacchetto });
  }
  return { status: 200, body: { ok: true, nuove: nuove.length, candidate: candidate.length, urgenti: urgenti.length } };
}
