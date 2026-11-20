// La pagina Notifiche: gli avvisi di ricerche, incarichi e posta, salvati col testo intero (tabella "notifiche", migration_063).
// Ri-esportato da lib/store.js. Se la tabella non c'è ancora (migrazione non lanciata) le letture danno una lista vuota e le scritture
// non fanno rumore: l'avviso push breve parte lo stesso, come prima.
import { client, USER_ID } from "@/lib/storeParts/db";

const TABELLA_ASSENTE = /does not exist|schema cache|Could not find the table/i;

function mapNotifica(r) {
  return { id: r.id, tipo: r.tipo, titolo: r.titolo, testo: r.testo || "", schermata: r.schermata || null, letta: r.letta === true, creata: r.created_at };
}

// Salva un avviso. Restituisce la notifica salvata, o null se la tabella non esiste ancora.
// rif (facoltativo): un riferimento esterno, es. l'id della mail su Gmail, per non avvisare due volte della stessa (colonna aggiunta da migration_064).
export async function addNotifica({ tipo, titolo, testo = "", schermata = null, rif = null }) {
  const supabase = client();
  const riga = { id: crypto.randomUUID(), user_id: USER_ID, tipo, titolo: String(titolo).slice(0, 200), testo: String(testo).slice(0, 8000), schermata, letta: false, created_at: new Date().toISOString(), ...(rif ? { rif: String(rif).slice(0, 200) } : {}) };
  const { error } = await supabase.from("notifiche").insert(riga);
  if (error) {
    if (TABELLA_ASSENTE.test(error.message || "")) return null;
    throw new Error(`scrittura fallita su notifiche: ${error.message}`);
  }
  return mapNotifica(riga);
}

// Le ultime (più recenti prima) e quante sono ancora da leggere.
export async function readNotifiche({ limit = 60 } = {}) {
  const supabase = client();
  const { data, error } = await supabase.from("notifiche").select("*").eq("user_id", USER_ID).order("created_at", { ascending: false }).limit(limit);
  if (error) {
    if (TABELLA_ASSENTE.test(error.message || "")) return { notifiche: [], daLeggere: 0, tabella: false };
    throw new Error(`lettura fallita su notifiche: ${error.message}`);
  }
  const notifiche = (data || []).map(mapNotifica);
  return { notifiche, daLeggere: notifiche.filter((n) => !n.letta).length, tabella: true };
}

// ids: la lista da segnare come lette; senza ids le segna tutte.
export async function segnaNotificheLette(ids) {
  const supabase = client();
  let q = supabase.from("notifiche").update({ letta: true }).eq("user_id", USER_ID).eq("letta", false);
  if (Array.isArray(ids) && ids.length) q = q.in("id", ids);
  const { error } = await q;
  if (error && !TABELLA_ASSENTE.test(error.message || "")) throw new Error(`scrittura fallita su notifiche: ${error.message}`);
}

// I riferimenti (es. id delle mail) già avvisati di recente per un tipo: serve a non mandare due volte lo stesso avviso.
export async function readRifRecenti({ tipo, ore = 3 }) {
  const supabase = client();
  const da = new Date(Date.now() - ore * 3600 * 1000).toISOString();
  const { data, error } = await supabase.from("notifiche").select("rif").eq("user_id", USER_ID).eq("tipo", tipo).gte("created_at", da);
  if (error) {
    if (TABELLA_ASSENTE.test(error.message || "") || /rif/.test(error.message || "")) return new Set();
    throw new Error(`lettura fallita su notifiche: ${error.message}`);
  }
  return new Set((data || []).map((r) => r.rif).filter(Boolean));
}
