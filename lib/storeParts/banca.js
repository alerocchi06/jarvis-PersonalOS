// Collegamento bancario (Enable Banking).
// Staccato da lib/store.js (che lo ri-esporta): le rotte continuano a
// importare tutto da "@/lib/store".
import { client, USER_ID } from "./db.js";

// ---------- Banca (Enable Banking) ----------
// Una sola connessione alla volta: collegarne una nuova sostituisce la
// vecchia (il consenso della banca scade e va rifatto, non accumulato).

const mapBankConnection = (row) => ({
  id: row.id,
  sessionId: row.session_id,
  aspspName: row.aspsp_name,
  aspspCountry: row.aspsp_country,
  accounts: row.accounts || [],
  validUntil: row.valid_until,
  lastSyncAt: row.last_sync_at,
  createdAt: row.created_at,
});

export async function readBankConnection() {
  const supabase = client();
  const { data, error } = await supabase
    .from("bank_connections")
    .select("*")
    .eq("user_id", USER_ID)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`lettura fallita su bank_connections: ${error.message}`);
  return data ? mapBankConnection(data) : null;
}

export async function saveBankConnection({ sessionId, aspspName, aspspCountry, accounts, validUntil }, { supabase = client() } = {}) {
  const row = {
    id: crypto.randomUUID(),
    user_id: USER_ID,
    session_id: sessionId,
    aspsp_name: aspspName,
    aspsp_country: aspspCountry,
    accounts: accounts || [],
    valid_until: validUntil || null,
  };
  // Inseriamo prima la nuova connessione: se fallisce, quella precedente resta intatta.
  const { error } = await supabase.from("bank_connections").insert(row);
  if (error) throw new Error(`scrittura fallita su bank_connections: ${error.message}`);
  const { error: delError } = await supabase.from("bank_connections").delete().eq("user_id", USER_ID).neq("id", row.id);
  if (delError) console.error(`pulizia vecchia connessione bancaria fallita: ${delError.message}`);
  return mapBankConnection({ ...row, created_at: new Date().toISOString(), last_sync_at: null });
}

export async function deleteBankConnection() {
  const supabase = client();
  const { error } = await supabase.from("bank_connections").delete().eq("user_id", USER_ID);
  if (error) throw new Error(`cancellazione fallita su bank_connections: ${error.message}`);
}

export async function touchBankSync(connectionId, accounts) {
  const supabase = client();
  const patch = { last_sync_at: new Date().toISOString() };
  if (accounts) patch.accounts = accounts;
  const { error } = await supabase.from("bank_connections").update(patch).eq("id", connectionId).eq("user_id", USER_ID);
  if (error) throw new Error(`scrittura fallita su bank_connections: ${error.message}`);
}

// Scrive i movimenti e restituisce SOLO gli id che erano nuovi: la chiave
// primaria fa da guardia, anche con due sincronizzazioni insieme un
// movimento non diventa mai due spese.
export async function saveBankTransactions(rows) {
  if (rows.length === 0) return [];
  const supabase = client();
  const payload = rows.map((r) => ({
    id: r.id,
    user_id: USER_ID,
    connection_id: r.connectionId,
    account_uid: r.accountUid,
    booking_date: r.bookingDate,
    amount: r.amount,
    currency: r.currency,
    direction: r.direction,
    counterparty: r.counterparty,
    description: r.description,
    expense_id: r.expenseId || null,
  }));
  const { data, error } = await supabase.from("bank_transactions").upsert(payload, { onConflict: "id", ignoreDuplicates: true }).select("id");
  if (error) throw new Error(`scrittura fallita su bank_transactions: ${error.message}`);
  return (data || []).map((r) => r.id);
}

// Toglie il segno "già visto" a movimenti appena scritti, quando le spese corrispondenti non si sono salvate.
export async function deleteBankTransactions(ids) {
  if (ids.length === 0) return;
  const { error } = await client().from("bank_transactions").delete().in("id", ids).eq("user_id", USER_ID);
  if (error) throw new Error(`cancellazione fallita su bank_transactions: ${error.message}`);
}

// Gli ultimi movimenti letti dalla banca (entrate e uscite), dal più recente.
export async function readBankTransactions({ since = null, direction = null, limit = 50 } = {}) {
  const supabase = client();
  let query = supabase
    .from("bank_transactions")
    .select("id,booking_date,amount,currency,direction,counterparty,description,expense_id")
    .eq("user_id", USER_ID)
    .order("booking_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);
  if (since) query = query.gte("booking_date", since);
  if (direction) query = query.eq("direction", direction);
  const { data, error } = await query;
  if (error) throw new Error(`lettura fallita su bank_transactions: ${error.message}`);
  return (data || []).map((r) => ({
    id: r.id,
    bookingDate: r.booking_date,
    amount: Number(r.amount),
    currency: r.currency,
    direction: r.direction,
    counterparty: r.counterparty,
    description: r.description,
    expenseId: r.expense_id || null,
  }));
}

// Giroconti verso se stessi (spostamenti tra i propri conti, non spese né entrate).
export async function markBankTransactionsInternal(ids) {
  if (ids.length === 0) return;
  const supabase = client();
  const { error } = await supabase.from("bank_transactions").update({ direction: "internal", expense_id: null }).in("id", ids).eq("user_id", USER_ID);
  if (error) throw new Error(`scrittura fallita su bank_transactions: ${error.message}`);
}
