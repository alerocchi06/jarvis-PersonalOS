// Operazioni su debiti, lista della spesa, watchlist, bozze email e registri
// giornalieri. Staccato da lib/store.js (che lo ri-esporta).
import { haFunzione } from "../app.js";
import { client, USER_ID } from "@/lib/storeParts/db";
import { mapDebtMovement } from "@/lib/storeParts/righe";
import { leggiTutto } from "@/lib/storeParts/letture";

// Legge i movimenti di una persona per Debiti/Crediti, dal più recente al
// più vecchio — usata quando si apre lo storico di una persona, senza dover
// caricare lo stato intero (i movimenti crescono senza limite, a differenza
// del resto).
// Minuscolo, senza accenti, senza spazi ai bordi — la stessa piegatura di
// fold_name in Postgres (migration 032): "Niccolò", "Niccolo" e
// "niccolò" sono la stessa persona.
export function foldName(name) {
  return String(name || "").trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

// Tutti i movimenti di tutte le persone insieme — solo per il backup
// scaricabile (lib/store.js è l'unico punto d'accesso, anche per questo).
// readDebtMovements(persona) resta per lo storico di una persona sola,
// usato dall'interfaccia.
export async function readAllDebtMovements() {
  const supabase = client();
  const { data, error } = await leggiTutto(() => supabase.from("debt_movements").select("*").eq("user_id", USER_ID).order("created_at", { ascending: false }).order("id"));
  if (error) throw new Error(`lettura fallita su debt_movements: ${error.message}`);
  return (data || []).map(mapDebtMovement).reverse();
}

export async function readDebtMovements(persona) {
  const supabase = client();
  const { data, error } = await supabase
    .from("debt_movements")
    .select("*")
    .eq("user_id", USER_ID)
    .eq("persona_key", foldName(persona))
    .order("created_at", { ascending: false });
  if (error) throw new Error(`lettura fallita su debt_movements: ${error.message}`);
  return (data || []).map(mapDebtMovement);
}

// Tre funzioni Postgres (migration 044), stesso principio di
// applyDebtIncrement sopra: profile.shopping_list è un unico array jsonb,
// e il giro readState()/updateState()/persistState() leggeva l'intera
// lista, la modificava in JS, poi riscriveva tutta la colonna — due
// richieste quasi simultanee su voci diverse perdevano l'effetto l'una
// dell'altra. Qui ogni operazione è una singola UPDATE atomica.
export async function patchShoppingListItem(itemId, patch) {
  const supabase = client();
  const { data, error } = await supabase.rpc("shopping_list_patch_item", {
    p_user_id: USER_ID,
    p_item_id: itemId,
    p_patch: patch,
  });
  if (error) throw new Error(`aggiornamento fallito su shopping_list: ${error.message}`);
  return data || [];
}

export async function addShoppingListItem(item) {
  const supabase = client();
  const { data, error } = await supabase.rpc("shopping_list_add_item", {
    p_user_id: USER_ID,
    p_item: item,
  });
  if (error) throw new Error(`scrittura fallita su shopping_list: ${error.message}`);
  return data || [];
}

export async function removeShoppingListItem(itemId) {
  const supabase = client();
  const { data, error } = await supabase.rpc("shopping_list_remove_item", {
    p_user_id: USER_ID,
    p_item_id: itemId,
  });
  if (error) throw new Error(`cancellazione fallita su shopping_list: ${error.message}`);
  return data || [];
}

// Tre funzioni Postgres (migration 045), stesso principio delle tre sopra
// per la lista della spesa: profile.watchlist è un array jsonb, chiavato
// per "symbol" invece che per id.
export async function addWatchlistItem(symbol, item) {
  const supabase = client();
  const { data, error } = await supabase.rpc("watchlist_add_item", {
    p_user_id: USER_ID,
    p_symbol: symbol,
    p_item: item,
  });
  if (error) throw new Error(`scrittura fallita su watchlist: ${error.message}`);
  return data || [];
}

export async function patchWatchlistItem(symbol, patch) {
  const supabase = client();
  const { data, error } = await supabase.rpc("watchlist_patch_item", {
    p_user_id: USER_ID,
    p_symbol: symbol,
    p_patch: patch,
  });
  if (error) throw new Error(`aggiornamento fallito su watchlist: ${error.message}`);
  return data || [];
}

export async function removeWatchlistItem(symbol) {
  const supabase = client();
  const { data, error } = await supabase.rpc("watchlist_remove_item", {
    p_user_id: USER_ID,
    p_symbol: symbol,
  });
  if (error) throw new Error(`cancellazione fallita su watchlist: ${error.message}`);
  return data || [];
}

// Toglie una persona da Debiti e crediti — solo se il conto è pareggiato
// (saldo 0): non è una cancellazione qualunque, è "non c'è più niente in
// sospeso qui". La condizione sul saldo è nella query stessa, non prima in
// JS: se non elimina niente (saldo diverso da zero, o la persona non
// c'era), il chiamante lo sa dal risultato vuoto, senza una lettura a
// parte che potrebbe leggere un saldo ormai vecchio. Toglie anche lo
// storico dei movimenti — con la persona non più in lista non c'è più
// modo di riaprirlo dall'interfaccia.
export async function deleteDebt(id) {
  const supabase = client();
  const { data, error } = await supabase
    .from("debts")
    .delete()
    .eq("id", id)
    .eq("user_id", USER_ID)
    .eq("saldo", 0)
    .select();
  if (error) throw new Error(`cancellazione fallita su debts: ${error.message}`);
  if (!data || data.length === 0) return false;
  const { error: movErr } = await supabase
    .from("debt_movements")
    .delete()
    .eq("user_id", USER_ID)
    .eq("persona_key", foldName(data[0].persona));
  if (movErr) throw new Error(`cancellazione fallita su debt_movements: ${movErr.message}`);
  return true;
}

// Bozze di email in attesa di conferma — fuori dal giro di readState()/
// updateState() apposta: sono volatili (create, poi mandate o scartate
// subito dopo), non fanno parte dello stato che si confronta ad ogni
// scrittura. Il pulsante "Manda"/"Annulla" su Telegram arriva in una
// richiesta separata dalla cattura che le ha scritte — devono sopravvivere
// a un'istanza serverless fredda, quindi Supabase, non un oggetto in
// memoria.
export async function createEmailDraft({ to, subject, body }) {
  const supabase = client();
  const id = crypto.randomUUID();
  const { error } = await supabase
    .from("email_drafts")
    .insert({ id, user_id: USER_ID, to_address: to, subject, body });
  if (error) throw new Error(`scrittura fallita su email_drafts: ${error.message}`);
  return id;
}

export async function readEmailDraft(id) {
  const supabase = client();
  const { data, error } = await supabase.from("email_drafts").select("*").eq("user_id", USER_ID).eq("id", id).maybeSingle();
  if (error) throw new Error(`lettura fallita su email_drafts: ${error.message}`);
  if (!data) return null;
  return { id: data.id, to: data.to_address, subject: data.subject, body: data.body };
}

export async function deleteEmailDraft(id) {
  const supabase = client();
  const { error } = await supabase.from("email_drafts").delete().eq("user_id", USER_ID).eq("id", id);
  if (error) throw new Error(`cancellazione fallita su email_drafts: ${error.message}`);
}

// Legge i log giornalieri di un intervallo di date (chiavi "AAAA-MM-GG"),
// estremi inclusi, ordinati dal più vecchio al più recente.
// `columns`: chi ha bisogno solo di un pezzo del log (la striscia guarda
// solo le abitudini, la storia delle abitudini idem) lo dice, e i pasti
// di 120 giorni — la parte pesante, riletta ogni 90 secondi — restano
// nel database invece di viaggiare per niente.
export async function readDailyLogs(fromDate, toDate, { columns = "*" } = {}) {
  const supabase = client();
  const { data, error } = await supabase
    .from("daily_logs")
    .select(columns)
    .eq("user_id", USER_ID)
    .gte("date", fromDate)
    .lte("date", toDate)
    .order("date", { ascending: true });
  if (error) throw new Error(`lettura fallita su daily_logs: ${error.message}`);
  return (data || []).map((row) => ({
    date: row.date,
    habits: row.habits || {},
    meals: row.meals || [],
    health: row.health || {},
    medicines: row.medicines || {},
  }));
}

// Per "La tua settimana" (Review): solo le date di completamento dei task
// chiusi da una certa data in poi e solo importo e data delle spese —
// due colonne ciascuna, niente titoli né note. Il riepilogo si legge a
// richiesta quando si apre Review, non ogni 90 secondi.
export async function readWeekReviewRaw(fromISO) {
  const supabase = client();
  const [tasks, expenses] = await Promise.all([
    supabase.from("tasks").select("completed_at").eq("user_id", USER_ID).gte("completed_at", fromISO),
    supabase.from("expenses").select(haFunzione("entrate") ? "amount,created_at,kind" : "amount,created_at").eq("user_id", USER_ID).gte("created_at", fromISO),
  ]);
  if (tasks.error) throw new Error(`lettura fallita su tasks: ${tasks.error.message}`);
  if (expenses.error) throw new Error(`lettura fallita su expenses: ${expenses.error.message}`);
  return {
    completedAt: (tasks.data || []).map((r) => r.completed_at),
    expenses: (expenses.data || []).filter((r) => r.kind !== "entrata").map((r) => ({ amount: Number(r.amount) || 0, createdAt: r.created_at })),
  };
}

// "Da quanto usi Jarvis" (item 60) e traguardi silenziosi (item 61): la
// prima cattura mai fatta (captures è la tabella dove finisce ogni
// interazione, la più antica che ci sia) e il totale di task chiusi di
// sempre, non solo quelli recenti come readWeekReviewRaw.
export async function readUsageStats() {
  const supabase = client();
  const [firstCapture, tasksCount] = await Promise.all([
    supabase.from("captures").select("created_at").eq("user_id", USER_ID).order("created_at", { ascending: true }).limit(1).maybeSingle(),
    supabase.from("tasks").select("id", { count: "exact", head: true }).eq("user_id", USER_ID).not("completed_at", "is", null),
  ]);
  if (firstCapture.error) throw new Error(`lettura fallita su captures: ${firstCapture.error.message}`);
  if (tasksCount.error) throw new Error(`lettura fallita su tasks: ${tasksCount.error.message}`);
  return {
    firstUsedAt: firstCapture.data?.created_at || null,
    totalTasksDone: tasksCount.count || 0,
  };
}

// Legge (creando la riga se manca) il log giornaliero di una singola data.
export async function readDailyLog(date) {
  const supabase = client();
  const { data, error } = await supabase.from("daily_logs").select("*").eq("user_id", USER_ID).eq("date", date).maybeSingle();
  if (error) throw new Error(`lettura fallita su daily_logs: ${error.message}`);
  if (!data) return { habits: {}, meals: [], health: {}, medicines: {} };
  return { habits: data.habits || {}, meals: data.meals || [], health: data.health || {}, medicines: data.medicines || {} };
}

// Aggiorna il log giornaliero di una data, creando la riga se non esiste.
// Abitudini, pasti, dati salute e farmaci del giorno stanno nella stessa
// riga, ma arrivano da strade diverse e anche nello stesso istante: un
// tocco su un'abitudine mentre Nutrizione registra un pasto o la
// Scorciatoia dell'Apple Watch manda i passi. Prima ogni scrittura
// riscriveva TUTTE e quattro le colonne con quanto letto un attimo prima
// — la seconda cancellava la colonna appena scritta dalla prima (lo
// stesso difetto avuto su debiti e lista della spesa, qui fra funzioni
// diverse). Ora si scrive solo la colonna davvero cambiata: gli updater
// spargono `...log`, quindi una colonna non toccata è lo stesso oggetto
// letto, e il confronto per riferimento basta. Le colonne hanno un
// default sul database, quindi anche un upsert parziale su un giorno
// ancora senza riga è corretto.
export async function updateDailyLog(date, updater) {
  const supabase = client();
  const current = await readDailyLog(date);
  const next = updater(current);
  const row = { date, user_id: USER_ID };
  if (next.habits !== current.habits) row.habits = next.habits || {};
  if (next.meals !== current.meals) row.meals = next.meals || [];
  if (next.health !== current.health) row.health = next.health || {};
  if (next.medicines !== current.medicines) row.medicines = next.medicines || {};
  if (Object.keys(row).length > 2) {
    const { error } = await supabase.from("daily_logs").upsert(row, { onConflict: "date,user_id" });
    if (error) throw new Error(`scrittura fallita su daily_logs: ${error.message}`);
  }
  return { dailyLogs: { [date]: next } };
}

// Scrive solo le colonne di dieta e lista (non tutto lo stato come updateState: la lista della spesa deve uscire subito).
export async function salvaDietaSpesa({ dietPlan, shoppingList } = {}) {
  const patch = {};
  if (dietPlan !== undefined) patch.diet_plan = dietPlan;
  if (shoppingList !== undefined) patch.shopping_list = shoppingList;
  if (Object.keys(patch).length === 0) return;
  const { error } = await client().from("profile").update(patch).eq("user_id", USER_ID);
  if (error) throw new Error(`scrittura fallita su dieta e lista: ${error.message}`);
}
