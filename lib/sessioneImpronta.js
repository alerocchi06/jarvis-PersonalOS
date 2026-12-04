// L'impronta della password dentro il cookie di accesso (dic 2026, controllo di sicurezza). Prima il cookie era solo "scadenza
// firmata": un cookie rubato restava valido 30 giorni anche dopo aver cambiato la password. Ora il cookie porta un'impronta corta
// dell'hash della password (mai la password, mai l'hash): quando la password cambia (reimpostazione via Telegram, o "Esci da tutti i
// dispositivi" che la ri-salva con un sale nuovo) l'impronta cambia e TUTTI i cookie vecchi smettono di valere.
//
// Niente migrazione: si usa la colonna dashboard_password_hash che c'è già (migration 054). Finché la password non è mai stata
// cambiata dall'app l'hash è vuoto, l'impronta è "" e i cookie di prima restano validi (nessuno viene buttato fuori al rilascio).
// Il cancello (proxy.js) passa di qui a ogni richiesta: la lettura si tiene in memoria 60 secondi. Se il database non risponde e non
// c'è niente in memoria si torna null = "non so": vale solo la firma, come prima (un guasto del database non deve chiudere fuori).
// Web Crypto e fetch soltanto, come lib/auth.js: niente client Supabase nel cancello.
import { USER_ID } from "./storeParts/user.js";

const DURATA_MS = 60 * 1000;
let memoria = null;   // { impronta, quando }

/** L'impronta di un hash salvato: 12 caratteri dello SHA-256 dell'hash; "" se la password non è mai stata cambiata dall'app. */
export async function improntaDi(hash) {
  if (!hash) return "";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(hash)));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 12);
}

/**
 * L'impronta attuale (dal database, tenuta 60 s), oppure null se non si riesce a saperla.
 * { fresca: true }: rilegge subito (al massimo ogni 2 s). Serve al cancello quando arriva un cookie con la firma giusta ma un'impronta
 * diversa da quella in memoria: può essere il cookie appena emesso da "esci da tutti" o da una password nuova. La memoria del cancello
 * è separata da quella delle rotte (Next li costruisce a parte), quindi dimenticaImpronta() lì non basta: senza questo, proprio il
 * dispositivo che ha premuto il tasto restava fuori per un minuto (trovato provando dal vivo).
 */
export async function improntaAttuale({ fresca = false } = {}) {
  const eta = memoria ? Date.now() - memoria.quando : Infinity;
  if (eta < (fresca ? 2000 : DURATA_MS)) return memoria.impronta;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chiave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chiave) return memoria?.impronta ?? null;
  try {
    const r = await fetch(`${url}/rest/v1/profile?user_id=eq.${encodeURIComponent(USER_ID)}&select=dashboard_password_hash`, {
      headers: { apikey: chiave, Authorization: `Bearer ${chiave}` },
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!r.ok) throw new Error(`profilo: ${r.status}`);
    const righe = await r.json();
    const impronta = await improntaDi(righe?.[0]?.dashboard_password_hash || null);
    memoria = { impronta, quando: Date.now() };
    return impronta;
  } catch (error) {
    console.error("impronta della sessione non letta (vale solo la firma):", error?.message || error);
    return memoria?.impronta ?? null;
  }
}

/** Dopo un cambio di password su QUESTA istanza: la prossima richiesta rilegge subito (le altre istanze entro 60 s). */
export function dimenticaImpronta() {
  memoria = null;
}
