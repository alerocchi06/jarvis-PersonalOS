// Tetti di spesa mensili per la voce e per la memoria.
// Staccato da lib/store.js (che lo ri-esporta): le rotte continuano a
// importare tutto da "@/lib/store".
import { getTodayKey } from "@/lib/date";
import { client, USER_ID } from "@/lib/storeParts/db";

// ---------- tetti di spesa per voce (ElevenLabs) e memoria (Honcho) ----------
// Migration 053. Due servizi esterni, due logiche di reset diverse: la
// voce ha una quota che si rinnova ogni mese (il piano gratuito di
// ElevenLabs), la memoria ha un credito a vita che non si rinnova mai (i
// 20$ regalati da Honcho all'iscrizione, niente carta collegata). Un po'
// sotto le soglie vere dei servizi (10.000 caratteri, 20$) per lasciarsi
// un margine — vedi lib/voice.js e lib/honcho.js per dove si controllano.
export const VOICE_MONTHLY_CHAR_CAP = 9000;
export const HONCHO_LIFETIME_USD_CAP = 18;

export async function readVoiceUsageThisMonth() {
  const supabase = client();
  const month = getTodayKey().slice(0, 7);
  const { data, error } = await supabase.from("voice_usage").select("characters").eq("month", month).maybeSingle();
  if (error) throw new Error(`lettura fallita su voice_usage: ${error.message}`);
  return data?.characters || 0;
}

export async function addVoiceUsage(characters) {
  const supabase = client();
  const month = getTodayKey().slice(0, 7);
  const current = await readVoiceUsageThisMonth();
  const { error } = await supabase.from("voice_usage").upsert({ month, characters: current + characters });
  if (error) console.error(`scrittura fallita su voice_usage: ${error.message}`);
}

// Conversazione vocale in tempo reale: stessa tabella della voce a
// pagamento (voice_usage), una riga a parte per mese ("live-AAAA-MM") con i
// SECONDI usati nella colonna characters — nessuna migrazione da fare.
export const LIVE_MONTHLY_SECONDS_CAP = 1500;

export async function readLiveSecondsThisMonth() {
  const supabase = client();
  const month = `live-${getTodayKey().slice(0, 7)}`;
  const { data, error } = await supabase.from("voice_usage").select("characters").eq("month", month).maybeSingle();
  if (error) throw new Error(`lettura fallita su voice_usage: ${error.message}`);
  return data?.characters || 0;
}

export async function addLiveSeconds(seconds) {
  const supabase = client();
  const month = `live-${getTodayKey().slice(0, 7)}`;
  const current = await readLiveSecondsThisMonth();
  const next = Math.max(0, current + Math.round(seconds));
  const { error } = await supabase.from("voice_usage").upsert({ month, characters: next });
  if (error) throw new Error(`scrittura fallita su voice_usage: ${error.message}`);
  return next;
}

export async function readHonchoSpendUsd() {
  const supabase = client();
  const { data, error } = await supabase.from("honcho_usage").select("total_usd").eq("id", "total").maybeSingle();
  if (error) throw new Error(`lettura fallita su honcho_usage: ${error.message}`);
  return data?.total_usd || 0;
}

export async function addHonchoSpendUsd(usd) {
  const supabase = client();
  const current = await readHonchoSpendUsd();
  const { error } = await supabase.from("honcho_usage").upsert({ id: "total", total_usd: current + usd });
  if (error) console.error(`scrittura fallita su honcho_usage: ${error.message}`);
}
