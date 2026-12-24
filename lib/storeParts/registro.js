// Correzioni imparate, dimensione del database, registro delle chiamate al modello.
// Staccato da lib/store.js (che lo ri-esporta): le rotte continuano a
// importare tutto da "@/lib/store".
import { client, USER_ID } from "@/lib/storeParts/db";
import { pulisciVoceRegistro } from "@/lib/registriSicuri";

// ---------- "Jarvis impara dalle correzioni" (migration 048) ----------
// Una riga per ogni volta che una cattura finita nel posto sbagliato viene
// spostata a mano (app/api/capture/move) — lib/classify.js le rilegge ad
// ogni nuova classificazione, come esempi di errori già fatti da non
// ripetere. Solo le ultime contano (vedi readRecentClassificationCorrections):
// una frase corretta un anno fa dice meno di una corretta la settimana
// scorsa, e un elenco che cresce all'infinito peserebbe solo sul prompt.
export async function recordClassificationCorrection({ text, wrongDestination, correctDestination }) {
  const supabase = client();
  const { error } = await supabase.from("classification_corrections").insert({
    id: crypto.randomUUID(),
    user_id: USER_ID,
    text_snippet: text.slice(0, 300),
    wrong_destination: wrongDestination,
    correct_destination: correctDestination,
    created_at: new Date().toISOString(),
  });
  if (error) throw new Error(`scrittura fallita su classification_corrections: ${error.message}`);
}

export async function readRecentClassificationCorrections(limit = 15) {
  const supabase = client();
  const { data, error } = await supabase
    .from("classification_corrections")
    .select("text_snippet, wrong_destination, correct_destination")
    .eq("user_id", USER_ID)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`lettura fallita su classification_corrections: ${error.message}`);
  return (data || []).map((r) => ({ text: r.text_snippet, wrong: r.wrong_destination, correct: r.correct_destination }));
}

// Quanto spazio sta usando davvero il database (migration 050) — per
// avvisare in Impostazioni prima di avvicinarsi al limite di 500 MB del
// piano gratuito Supabase, invece di scoprirlo solo quando le scritture
// iniziano a fallire.
export async function readDatabaseSizeMb() {
  const supabase = client();
  const { data, error } = await supabase.rpc("database_size_mb");
  if (error) throw new Error(`lettura fallita su database_size_mb: ${error.message}`);
  return Number(data);
}

// ---------- registro chiamate costose al modello (migration 051) ----------
// Solo per le chiamate che usano la ricerca web (tieni d'occhio, cercami)
// — le altre (classify, memoria) costano una frazione e non vale la pena
// tenerne il conto qui. Scrittura silenziosa: un log fallito non deve mai
// far fallire la ricerca vera che lo ha generato.
export async function recordApiCall({ kind, inputTokens = 0, outputTokens = 0, webSearches = 0, costUsd = 0 }) {
  const supabase = client();
  const { error } = await supabase.from("api_call_log").insert({
    id: crypto.randomUUID(),
    user_id: USER_ID,
    kind,
    input_tokens: inputTokens,
    output_tokens: outputTokens,
    web_searches: webSearches,
    estimated_cost_usd: costUsd,
    created_at: new Date().toISOString(),
  });
  if (error) console.error(`scrittura fallita su api_call_log: ${error.message}`);
}

// Quanto è stato speso (stima) da `fromISO` in poi, per uno o più tipi di
// chiamata — serve al tetto mensile della modalità a più passi.
export async function readApiSpendSince(kinds, fromISO) {
  const supabase = client();
  const { data, error } = await supabase
    .from("api_call_log")
    .select("estimated_cost_usd")
    .eq("user_id", USER_ID)
    .in("kind", kinds)
    .gte("created_at", fromISO);
  if (error) throw new Error(`lettura fallita su api_call_log: ${error.message}`);
  return (data || []).reduce((sum, r) => sum + (Number(r.estimated_cost_usd) || 0), 0);
}

// Una riga per ogni domanda a cui ha risposto un agente. Scrittura silenziosa
// (come recordApiCall): un registro che non funziona — per esempio finché la
// migrazione 057 non è stata eseguita — non deve mai far fallire la risposta.
export async function recordAgentRun({ agent, question, tools = [], provider, inputTokens = 0, outputTokens = 0, costUsd = 0, durationMs = 0, ok = true }) {
  const supabase = client();
  const { error } = await supabase.from("agent_runs").insert({
    id: crypto.randomUUID(),
    user_id: USER_ID,
    agent,
    question: pulisciVoceRegistro(question, { sensibile: agent === "finanze" || agent === "salute" || agent === "posta" }),
    tools: [...new Set(tools)],
    provider,
    input_tokens: inputTokens,
    output_tokens: outputTokens,
    cost_usd: costUsd,
    duration_ms: durationMs,
    ok,
    created_at: new Date().toISOString(),
  });
  if (error) console.error(`scrittura fallita su agent_runs: ${error.message}`);
}

// Le ultime `limit` risposte. `missing: true` = la tabella non esiste ancora
// (migrazione 057 da eseguire): la schermata lo dice invece di mostrare un vuoto.
export async function readAgentRuns(limit = 300) {
  const supabase = client();
  const { data, error } = await supabase
    .from("agent_runs")
    .select("agent, question, tools, provider, input_tokens, output_tokens, cost_usd, duration_ms, ok, created_at")
    .eq("user_id", USER_ID)
    .order("created_at", { ascending: false })
    .limit(limit);
  // La tabella non c'è ancora (migrazione 057) → lo si dice; un altro errore (rete, permessi) si propaga.
  if (error) {
    if (/does not exist|schema cache|PGRST205|42P01/i.test(`${error.code || ""} ${error.message || ""}`)) return { runs: [], missing: true };
    throw new Error(`lettura fallita su agent_runs: ${error.message}`);
  }
  return {
    missing: false,
    runs: (data || []).map((r) => ({
      agent: r.agent, question: r.question, tools: r.tools || [], provider: r.provider,
      inputTokens: r.input_tokens, outputTokens: r.output_tokens, costUsd: Number(r.cost_usd) || 0,
      durationMs: r.duration_ms, ok: r.ok, createdAt: r.created_at,
    })),
  };
}

export async function readRecentApiCalls(limit = 30) {
  const supabase = client();
  const { data, error } = await supabase
    .from("api_call_log")
    .select("kind, input_tokens, output_tokens, web_searches, estimated_cost_usd, created_at")
    .eq("user_id", USER_ID)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`lettura fallita su api_call_log: ${error.message}`);
  return (data || []).map((r) => ({
    kind: r.kind,
    inputTokens: r.input_tokens,
    outputTokens: r.output_tokens,
    webSearches: r.web_searches,
    costUsd: r.estimated_cost_usd,
    createdAt: r.created_at,
  }));
}

// ---------- "impara dalle correzioni" sui campi (migration 052) ----------
// Stesso principio di classification_corrections (destinazione), ma per
// un valore estratto male dentro la destinazione giusta — per ora solo
// "importo": corretto a mano entro pochi minuti dalla cattura, è un
// segnale forte che il modello ha letto male la cifra nella frase.
export async function recordFieldCorrection({ field, text, wrongValue, correctValue }) {
  const supabase = client();
  const { error } = await supabase.from("field_corrections").insert({
    id: crypto.randomUUID(),
    user_id: USER_ID,
    field,
    text_snippet: text.slice(0, 300),
    wrong_value: String(wrongValue),
    correct_value: String(correctValue),
    created_at: new Date().toISOString(),
  });
  if (error) console.error(`scrittura fallita su field_corrections: ${error.message}`);
}

export async function readRecentFieldCorrections(field, limit = 10) {
  const supabase = client();
  const { data, error } = await supabase
    .from("field_corrections")
    .select("text_snippet, wrong_value, correct_value")
    .eq("user_id", USER_ID)
    .eq("field", field)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`lettura fallita su field_corrections: ${error.message}`);
  return (data || []).map((r) => ({ text: r.text_snippet, wrong: r.wrong_value, correct: r.correct_value }));
}
