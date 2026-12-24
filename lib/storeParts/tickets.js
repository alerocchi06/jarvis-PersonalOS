// Collegamento Gmail e avvisi biglietti.
// Staccato da lib/store.js (che lo ri-esporta): le rotte continuano a
// importare tutto da "@/lib/store".
import { client, USER_ID } from "@/lib/storeParts/db";
import { haFunzione } from "@/lib/app";

// ---------- collegamento Gmail (avvisi biglietti) ----------
// Il refresh token non passa mai per updateState/persistState (il giro
// usato dal resto del profilo): quel percorso esiste perché il client può
// scrivere il profilo attraverso PATCH /api/profile, e il token non deve
// mai poter essere sovrascritto da lì per errore né tornare indietro nella
// risposta di quella rotta. Solo tre porte, tutte qui: la callback OAuth
// scrive, chi controlla la posta legge, Impostazioni può disconnettere.

export async function saveGoogleAuth({ refreshToken, email }) {
  const supabase = client();
  const { error } = await supabase
    .from("profile")
    .update({ google_refresh_token: refreshToken, google_connected_email: email, ticket_alerts_enabled: true })
    .eq("user_id", USER_ID);
  if (error) throw new Error(`scrittura fallita su profile: ${error.message}`);
}

// Un'unica lettura per il cron che controlla la posta — gli serve tutto
// insieme (token, filtro, ultimo controllo) per decidere se e cosa cercare.
export async function readTicketAlertsConfig() {
  const supabase = client();
  const { data, error } = await supabase
    .from("profile")
    .select(haFunzione("libero") ? "google_refresh_token, ticket_alerts_enabled, libero_alerts_enabled, ticket_alerts_query, ticket_alerts_last_checked_at" : "google_refresh_token, ticket_alerts_enabled, ticket_alerts_query, ticket_alerts_last_checked_at")
    .eq("user_id", USER_ID)
    .maybeSingle();
  if (error) throw new Error(`lettura fallita su profile: ${error.message}`);
  return {
    enabled: data?.ticket_alerts_enabled === true,
    liberoEnabled: data?.libero_alerts_enabled === true,
    refreshToken: data?.google_refresh_token || null,
    query: data?.ticket_alerts_query || null,
    lastCheckedAt: data?.ticket_alerts_last_checked_at || null,
  };
}

// Interruttore degli avvisi via Libero Mail (IMAP): nessun OAuth, le credenziali stanno nelle variabili d'ambiente del server.
export async function setLiberoAlertsEnabled(enabled) {
  const supabase = client();
  const { error } = await supabase.from("profile").update({ libero_alerts_enabled: enabled === true }).eq("user_id", USER_ID);
  if (error) throw new Error(`scrittura fallita su profile: ${error.message}`);
}

// Sempre aggiornato a fine giro, anche se non si è trovato niente — è il
// punto di partenza del giro successivo (solo email più recenti di questo
// istante contano), non solo un timestamp informativo.
export async function recordTicketAlertsCheck(atISO) {
  const supabase = client();
  const { error } = await supabase.from("profile").update({ ticket_alerts_last_checked_at: atISO }).eq("user_id", USER_ID);
  if (error) throw new Error(`scrittura fallita su profile: ${error.message}`);
}

// ---------- Altre caselle Google (dic 2026: "controllare più caselle insieme, inclusa quella accademica") ----------
// La Gmail principale resta in google_refresh_token (tutto il resto dell'app la usa così); le ALTRE stanno in un elenco
// [{ email, refreshToken, aggiunta }] nella colonna profile.altre_caselle (migration_070). Finché la migrazione non è lanciata
// l'elenco è vuoto e aggiungerne una dà un errore chiaro: niente si rompe. Stesse tre porte del token principale.
const COLONNA_ASSENTE = /altre_caselle|does not exist|schema cache/i;

export async function readAltreCaselle() {
  const supabase = client();
  const { data, error } = await supabase.from("profile").select("altre_caselle").eq("user_id", USER_ID).maybeSingle();
  if (error) {
    if (COLONNA_ASSENTE.test(error.message || "")) return [];
    throw new Error(`lettura fallita su profile: ${error.message}`);
  }
  return (Array.isArray(data?.altre_caselle) ? data.altre_caselle : []).filter((c) => c?.email && c?.refreshToken);
}

async function scriviAltreCaselle(lista) {
  const supabase = client();
  const { error } = await supabase.from("profile").update({ altre_caselle: lista }).eq("user_id", USER_ID);
  if (error) {
    if (COLONNA_ASSENTE.test(error.message || "")) throw new Error("manca la migrazione 070 (altre_caselle) nel database");
    throw new Error(`scrittura fallita su profile: ${error.message}`);
  }
}

// Aggiunge (o rinnova, se c'è già la stessa email) una casella.
export async function aggiungiCasella({ email, refreshToken }) {
  const lista = (await readAltreCaselle()).filter((c) => c.email.toLowerCase() !== String(email).toLowerCase());
  await scriviAltreCaselle([...lista, { email, refreshToken, aggiunta: new Date().toISOString() }]);
}

export async function togliCasella(email) {
  const lista = await readAltreCaselle();
  await scriviAltreCaselle(lista.filter((c) => c.email.toLowerCase() !== String(email).toLowerCase()));
}

export async function disconnectGoogleAuth() {
  const supabase = client();
  const { error } = await supabase
    .from("profile")
    .update({ google_refresh_token: null, google_connected_email: null, ticket_alerts_enabled: false })
    .eq("user_id", USER_ID);
  if (error) throw new Error(`scrittura fallita su profile: ${error.message}`);
}

const mapTicketDelivery = (row) => ({
  id: row.id,
  eventName: row.event_name,
  eventDate: row.event_date,
  appointmentId: row.appointment_id || null,
  document: row.document || null,
  emailSnippet: row.email_snippet || null,
  deliveredAt: row.delivered_at || null,
  createdAt: row.created_at,
});

// Una tabella a parte invece di appoggiarsi ad appointments per tenere il
// biglietto in attesa — un biglietto può risultare collegato a un evento
// di un calendario ESTERNO (iCal), dove Jarvis non ha nessun permesso di
// scrittura: qui il collegamento resta possibile comunque (appointmentId
// nullo, solo nome+data dell'evento), la consegna del giorno stesso non
// dipende da poter modificare quell'evento.
export async function createTicketDelivery(delivery) {
  const supabase = client();
  const { error } = await supabase.from("ticket_deliveries").insert({
    id: delivery.id,
    user_id: USER_ID,
    event_name: delivery.eventName,
    event_date: delivery.eventDate,
    appointment_id: delivery.appointmentId || null,
    document: delivery.document || null,
    email_snippet: delivery.emailSnippet || null,
    created_at: delivery.createdAt,
  });
  if (error) throw new Error(`scrittura fallita su ticket_deliveries: ${error.message}`);
}

// Solo quelli di oggi, mai consegnati — la stessa riga non deve
// ripresentarsi il giorno dopo se per qualche motivo delivered_at non è
// stato scritto (es. l'invio Telegram è fallito): resta in coda finché
// non risulta consegnata davvero, ma il cron gira una volta al giorno
// quindi in pratica un solo giorno di ritardo, mai persa nel tempo.
export async function readPendingTicketDeliveries(uptoDate) {
  const supabase = client();
  const { data, error } = await supabase
    .from("ticket_deliveries")
    .select("*")
    .eq("user_id", USER_ID)
    .is("delivered_at", null)
    .lte("event_date", uptoDate);
  if (error) throw new Error(`lettura fallita su ticket_deliveries: ${error.message}`);
  return (data || []).map(mapTicketDelivery);
}

export async function markTicketDelivered(id, atISO) {
  const supabase = client();
  const { error } = await supabase.from("ticket_deliveries").update({ delivered_at: atISO }).eq("user_id", USER_ID).eq("id", id);
  if (error) throw new Error(`scrittura fallita su ticket_deliveries: ${error.message}`);
}

// Lista di interessi (artisti, tour, eventi) da tenere d'occhio per
// l'uscita dei biglietti, e per ognuno l'ultima cosa che il controllo
// periodico ha trovato — senza questo secondo pezzo ogni giro riscoprirebbe
// la stessa notizia vecchia e riavviserebbe da capo ogni volta.
export async function readTicketWatchlist() {
  const supabase = client();
  const { data, error } = await supabase
    .from("profile")
    .select("ticket_watchlist, ticket_watchlist_state")
    .eq("user_id", USER_ID)
    .maybeSingle();
  if (error) throw new Error(`lettura fallita su profile: ${error.message}`);
  return { items: data?.ticket_watchlist || [], state: data?.ticket_watchlist_state || {} };
}

export async function writeTicketWatchlistState(state) {
  const supabase = client();
  const { error } = await supabase.from("profile").update({ ticket_watchlist_state: state }).eq("user_id", USER_ID);
  if (error) throw new Error(`scrittura fallita su profile: ${error.message}`);
}

// Aggiunge una voce a "Incarichi → Tieni d'occhio" rileggendo prima la lista
// attuale, così non sovrascrive mai le voci aggiunte da un altro dispositivo.
export async function addTicketWatchlistItem(rawItem) {
  const item = String(rawItem || "").trim().slice(0, 140);
  if (!item) throw new Error("voce vuota");
  const { items } = await readTicketWatchlist();
  const lista = Array.isArray(items) ? items : [];
  const norm = (s) => String(s || "").trim().toLowerCase();
  const gia = lista.find((x) => norm(x) === norm(item));
  if (gia) return { added: false, item: gia, items: lista };
  const next = [...lista, item];
  const supabase = client();
  const { error } = await supabase.from("profile").update({ ticket_watchlist: next }).eq("user_id", USER_ID);
  if (error) throw new Error(`scrittura fallita su profile: ${error.message}`);
  return { added: true, item, items: next };
}
