// Tentativi di login e reimpostazione della password.
// Staccato da lib/store.js (che lo ri-esporta): le rotte continuano a
// importare tutto da "@/lib/store".
import { client, USER_ID } from "@/lib/storeParts/db";

// ---------- tentativi di login (migration 031) ----------
// Quanti fallimenti negli ultimi `windowMs`. Se la tabella non esiste
// ancora (migrazione non eseguita), risponde 0: il login non deve mai
// rompersi per il freno — semplicemente non frena, come prima.
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

// `scope` separa i freni che condividono la tabella: il login usa quello di
// base, altri punti d'ingresso (es. "link-ping") ne hanno uno proprio, così
// i fallimenti dell'uno non bloccano l'altro.
const attemptsKey = (scope) => (scope ? `${USER_ID}:${scope}` : USER_ID);

export async function countRecentLoginFailures(scope) {
  const supabase = client();
  const since = new Date(Date.now() - LOGIN_WINDOW_MS).toISOString();
  const { count, error } = await supabase
    .from("login_attempts")
    .select("id", { count: "exact", head: true })
    .eq("user_id", attemptsKey(scope))
    .gte("at", since);
  if (error) {
    console.error("login_attempts: lettura fallita (migrazione 031 eseguita?):", error.message);
    return 0;
  }
  return count || 0;
}

// Si registra il tentativo PRIMA di controllarlo (e lo si toglie se era
// giusto): con "conta, poi confronta, poi scrivi" mille richieste in
// parallelo leggevano tutte "0 fallimenti" prima che una sola scrivesse.
// Restituisce l'id della riga, per poterla togliere con clearLoginAttempt.
export async function recordLoginFailure(scope) {
  const supabase = client();
  const { data, error } = await supabase.from("login_attempts").insert({ user_id: attemptsKey(scope) }).select("id").maybeSingle();
  if (error) {
    console.error("login_attempts: scrittura fallita (migrazione 031 eseguita?):", error.message);
    return null;
  }
  // Pulizia delle righe fuori finestra: fatta qui, a ogni tentativo,
  // così la tabella non cresce e non serve un cron a parte.
  const before = new Date(Date.now() - LOGIN_WINDOW_MS).toISOString();
  await supabase.from("login_attempts").delete().eq("user_id", attemptsKey(scope)).lt("at", before);
  return data?.id ?? null;
}

// Il tentativo era giusto (o è stato respinto dal freno): non deve contare.
export async function clearLoginAttempt(id) {
  if (!id) return;
  const supabase = client();
  const { error } = await supabase.from("login_attempts").delete().eq("id", id);
  if (error) console.error("login_attempts: cancellazione fallita:", error.message);
}

// ---------- password: reimpostazione via Telegram (migration 054) ----------
// Letture/scritture scoped a queste sole colonne (mai select("*") su
// profile per questo) — lo stesso hash della password non deve mai finire
// dentro l'oggetto che readProfile() restituisce al client, come già vale
// per google_refresh_token qui sopra.
const RESET_CODE_TTL_MS = 10 * 60 * 1000;
const RESET_REQUEST_COOLDOWN_MS = 2 * 60 * 1000;
const RESET_MAX_ATTEMPTS = 5;

export async function readDashboardPasswordHash() {
  const supabase = client();
  const { data, error } = await supabase.from("profile").select("dashboard_password_hash").eq("user_id", USER_ID).maybeSingle();
  if (error) {
    console.error("lettura fallita su dashboard_password_hash:", error.message);
    return null;
  }
  return data?.dashboard_password_hash || null;
}

export async function setDashboardPasswordHash(hash) {
  const supabase = client();
  const { error } = await supabase.from("profile").update({ dashboard_password_hash: hash }).eq("user_id", USER_ID);
  if (error) throw new Error(`scrittura fallita su dashboard_password_hash: ${error.message}`);
}

// Un codice alla volta: richiederne uno nuovo prima che il precedente sia
// scaduto lo sostituisce (i tentativi sul vecchio contavano comunque
// contro lo stesso tetto, vedi RESET_MAX_ATTEMPTS).
export async function readPasswordReset() {
  const supabase = client();
  const { data, error } = await supabase
    .from("profile")
    .select("password_reset_code_hash, password_reset_expires_at, password_reset_attempts, password_reset_requested_at")
    .eq("user_id", USER_ID)
    .maybeSingle();
  if (error) {
    console.error("lettura fallita su password_reset:", error.message);
    return null;
  }
  return data;
}

export async function canRequestPasswordReset() {
  const state = await readPasswordReset();
  if (!state?.password_reset_requested_at) return true;
  return Date.now() - new Date(state.password_reset_requested_at).getTime() >= RESET_REQUEST_COOLDOWN_MS;
}

export async function setPasswordResetCode(codeHash) {
  const supabase = client();
  const now = new Date();
  const { error } = await supabase
    .from("profile")
    .update({
      password_reset_code_hash: codeHash,
      password_reset_expires_at: new Date(now.getTime() + RESET_CODE_TTL_MS).toISOString(),
      password_reset_attempts: 0,
      password_reset_requested_at: now.toISOString(),
    })
    .eq("user_id", USER_ID);
  if (error) throw new Error(`scrittura fallita su password_reset_code: ${error.message}`);
}

export async function clearPasswordResetCode() {
  const supabase = client();
  const { error } = await supabase
    .from("profile")
    .update({ password_reset_code_hash: null, password_reset_expires_at: null, password_reset_attempts: 0 })
    .eq("user_id", USER_ID);
  if (error) throw new Error(`pulizia fallita su password_reset_code: ${error.message}`);
}

// true se il codice è quello giusto E non è scaduto E non si sono già
// esauriti i tentativi — in un colpo solo, per non lasciare due chiamate
// separate (leggi, poi decidi) con un'attesa in mezzo in cui un secondo
// tentativo in parallelo potrebbe sfuggire al conteggio.
export async function checkAndConsumePasswordResetAttempt() {
  // Percorso atomico (migration 056): controllo e +1 in un'unica istruzione
  // SQL. Se la funzione non c'è ancora (migrazione non eseguita) si ripiega
  // sul vecchio giro leggi-poi-scrivi qui sotto, che sotto richieste
  // parallele può lasciar passare più tentativi del tetto: lo si dice nei log.
  const rpc = await client().rpc("consume_password_reset_attempt", { p_user_id: USER_ID, p_max: RESET_MAX_ATTEMPTS });
  if (!rpc.error) {
    if (rpc.data) return { ok: true, codeHash: rpc.data };
    // Nessun tentativo disponibile: serve solo a spiegare perché.
    const why = await readPasswordReset();
    if (!why?.password_reset_code_hash || !why.password_reset_expires_at) return { ok: false, reason: "nessun-codice" };
    if (new Date(why.password_reset_expires_at).getTime() < Date.now()) return { ok: false, reason: "scaduto" };
    return { ok: false, reason: "troppi-tentativi" };
  }
  console.error("consume_password_reset_attempt non disponibile (migrazione 056 eseguita?):", rpc.error.message);

  const state = await readPasswordReset();
  if (!state?.password_reset_code_hash || !state.password_reset_expires_at) {
    return { ok: false, reason: "nessun-codice" };
  }
  if (new Date(state.password_reset_expires_at).getTime() < Date.now()) {
    return { ok: false, reason: "scaduto" };
  }
  if ((state.password_reset_attempts || 0) >= RESET_MAX_ATTEMPTS) {
    return { ok: false, reason: "troppi-tentativi" };
  }
  const supabase = client();
  const { error } = await supabase
    .from("profile")
    .update({ password_reset_attempts: (state.password_reset_attempts || 0) + 1 })
    .eq("user_id", USER_ID);
  if (error) throw new Error(`aggiornamento fallito su password_reset_attempts: ${error.message}`);
  return { ok: true, codeHash: state.password_reset_code_hash };
}
