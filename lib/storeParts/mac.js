// La coda dei comandi per il Mac. Staccato da lib/store.js (che lo ri-esporta).
import { client, USER_ID } from "./db.js";
import { MAUSBOT_JOB_TTL_MS } from "../mausbotPonte.js";

export const MAC_COMMAND_TTL_MS = 2 * 60 * 1000;
const CLAIM_BATCH_LIMIT = 20;

export async function enqueueMacCommand({ comando, argomento }) {
  const supabase = client();
  const { data, error } = await supabase
    .from("mac_commands")
    .insert({ id: crypto.randomUUID(), user_id: USER_ID, comando, argomento, stato: "attesa", created_at: new Date().toISOString() })
    .select("id")
    .single();
  if (error) throw new Error(`scrittura fallita su mac_commands: ${error.message}`);
  return data.id;
}

// Il programma sul Mac chiede "c'è qualcosa per me?". Scarta in un colpo solo
// eventuali comandi vecchi scaduti e prende il primo ancora valido, segnandolo
// "in_corso" con un aggiornamento condizionato (se due richieste arrivano
// insieme, ne vince una sola).
export async function claimNextMacCommand({ supabase = client(), now = Date.now() } = {}) {
  const { data, error } = await supabase
    .from("mac_commands")
    .select("id, comando, argomento, created_at")
    .eq("user_id", USER_ID)
    .eq("stato", "attesa")
    .order("created_at", { ascending: true })
    .limit(CLAIM_BATCH_LIMIT);
  if (error) throw new Error(`lettura fallita su mac_commands: ${error.message}`);
  if (!data?.length) return null;

  const scaduti = [];
  const validi = [];
  for (const cmd of data) {
    const ttl = cmd.comando === "mausbot" ? MAUSBOT_JOB_TTL_MS : MAC_COMMAND_TTL_MS;
    if (now - new Date(cmd.created_at).getTime() > ttl) scaduti.push(cmd.id);
    else validi.push(cmd);
  }

  if (scaduti.length > 0) {
    const { error: expErr } = await supabase
      .from("mac_commands")
      .update({ stato: "scaduto", done_at: new Date(now).toISOString() })
      .eq("user_id", USER_ID)
      .eq("stato", "attesa")
      .in("id", scaduti);
    if (expErr) console.error(`pulizia scaduti su mac_commands fallita: ${expErr.message}`);
  }

  for (const next of validi) {
    const { data: claimed, error: claimError } = await supabase
      .from("mac_commands")
      .update({ stato: "in_corso" })
      .eq("id", next.id)
      .eq("user_id", USER_ID)
      .eq("stato", "attesa")
      .select("id");
    if (claimError) throw new Error(`scrittura fallita su mac_commands: ${claimError.message}`);
    if (claimed?.length) return { id: next.id, comando: next.comando, argomento: next.argomento };
  }
  return null;
}

export async function finishMacCommand(id, { ok, esito }) {
  const supabase = client();
  const { data, error } = await supabase
    .from("mac_commands")
    .update({ stato: ok ? "fatto" : "errore", esito: String(esito || "").slice(0, 3500), done_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", USER_ID)
    .eq("stato", "in_corso")
    .select("id, comando, argomento")
    .maybeSingle();
  if (error) throw new Error(`scrittura fallita su mac_commands: ${error.message}`);
  return data || null;
}

export async function readMacCommandById(id) {
  const supabase = client();
  const { data, error } = await supabase
    .from("mac_commands")
    .select("id, comando, argomento, stato, esito, created_at, done_at")
    .eq("id", id)
    .eq("user_id", USER_ID)
    .maybeSingle();
  if (error) throw new Error(`lettura fallita su mac_commands: ${error.message}`);
  return data || null;
}

export async function readRecentMausbotJobs(limit = 8) {
  const supabase = client();
  const { data, error } = await supabase
    .from("mac_commands")
    .select("id, argomento, stato, esito, created_at, done_at")
    .eq("user_id", USER_ID)
    .eq("comando", "mausbot")
    .order("created_at", { ascending: false })
    .limit(Math.min(20, Math.max(1, limit)));
  if (error) return [];
  return data || [];
}

// Le statistiche dei messaggi del telefono (lib/messaggiMac.js): una riga per numero, mai il testo.
// Il programma sul Mac manda sempre l'elenco intero dei contatti dell'ultimo mese, quindi si riscrive per numero.
export async function upsertContattiMessaggi(contatti) {
  if (!Array.isArray(contatti) || contatti.length === 0) return 0;
  const supabase = client();
  const adesso = new Date().toISOString();
  const righe = contatti.map((c) => ({
    user_id: USER_ID,
    numero: c.numero,
    ultimo_at: c.ultimoAt,
    ultimo_da_me: c.ultimoDaMe === true,
    scambi: c.scambi,
    risposta_media_min: c.rispostaMediaMin,
    aggiornato_at: adesso,
  }));
  const { error } = await supabase.from("messaggi_contatti").upsert(righe, { onConflict: "user_id,numero" });
  if (error) throw new Error(`scrittura fallita su messaggi_contatti: ${error.message}`);
  return righe.length;
}

// Per le Persone: { "+393331234567": { ultimoAt, ultimoDaMe, scambi, rispostaMediaMin } }. Senza la tabella (migrazione non
// ancora lanciata) o senza dati restituisce {} — la pagina non si accorge di niente.
export async function readContattiMessaggi() {
  const { data, error } = await client()
    .from("messaggi_contatti")
    .select("numero, ultimo_at, ultimo_da_me, scambi, risposta_media_min")
    .eq("user_id", USER_ID);
  if (error || !data) return {};
  return Object.fromEntries(data.map((r) => [r.numero, { ultimoAt: r.ultimo_at, ultimoDaMe: r.ultimo_da_me, scambi: r.scambi, rispostaMediaMin: r.risposta_media_min }]));
}
