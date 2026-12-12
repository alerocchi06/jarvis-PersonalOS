// Tetti di spesa mensili per la voce.
// Staccato da lib/store.js (che lo ri-esporta): le rotte continuano a
// importare tutto da "@/lib/store".
import { getTodayKey } from "@/lib/date";
import { client, USER_ID } from "@/lib/storeParts/db";

// ---------- tetto di spesa per la voce (ElevenLabs) ----------
// Migration 053. Una quota che si rinnova ogni mese (il piano gratuito di
// ElevenLabs), tenuta un po' sotto la soglia vera (10.000 caratteri) per
// lasciarsi un margine — vedi lib/voice.js per dove si controlla.
// (La tabella honcho_usage della stessa migrazione resta nel database ma non
// si usa più: Honcho è stato tolto l'8 dic 2026.)
export const VOICE_MONTHLY_CHAR_CAP = 9000;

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
