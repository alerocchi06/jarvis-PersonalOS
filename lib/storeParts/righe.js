// La forma di una riga del database e la forma che usa il resto dell'app
// (snake_case → camelCase), più il profilo di partenza. Staccato da lib/store.js.
import { client, USER_ID } from "./db.js";

export const DEFAULT_PROFILE = {
  name: "Mario",
  role: "",
  city: "",
  focus: "",
  habits: [
    { id: "allenamento", name: "Allenamento", type: "check" },
    { id: "lettura", name: "Lettura", type: "check" },
    { id: "acqua", name: "Acqua", type: "counter", goal: 8 },
  ],
  calorieGoal: 2200,
  morningBriefingEnabled: true,
  weightReminderEnabled: true,
  medicineRemindersEnabled: true,
  mealRemindersEnabled: true,
  weeklySummaryEnabled: true,
  gymSchedule: {},
  dietPlan: null,
  shoppingList: [],
};

// ---------- mappatura riga → forma usata dal resto dell'app ----------
// Le colonne sono snake_case, il resto del codice si aspetta camelCase (e,
// per le catture, i nomi italiani già in uso da prima di questa migrazione).

export const mapProfile = (row) => ({
  name: row.name,
  role: row.role,
  city: row.city,
  focus: row.focus,
  habits: row.habits || [],
  calorieGoal: row.calorie_goal,
  watchlist: row.watchlist || [],
  favoriteTeam: row.favorite_team || null,
  favoriteF1Team: row.favorite_f1_team || null,
  morningBriefingEnabled: row.morning_briefing_enabled !== false,
  weightReminderEnabled: row.weight_reminder_enabled !== false,
  medicineRemindersEnabled: row.medicine_reminders_enabled !== false,
  mealRemindersEnabled: row.meal_reminders_enabled !== false,
  weeklySummaryEnabled: row.weekly_summary_enabled !== false,
  gymSchedule: row.gym_schedule || {},
  dietPlan: row.diet_plan || null,
  shoppingList: row.shopping_list || [],
  vacationMode: row.vacation_mode === true,
  vacationUntil: row.vacation_until || null,
  phone: row.phone || null,
  email: row.email || null,
  // Il refresh token di Google non finisce mai qui — solo un booleano
  // (c'è o non c'è) e l'email collegata, per mostrare in Impostazioni
  // "connesso come x@gmail.com" senza esporre il token al client. Chi
  // deve usare il token davvero lo prende da readTicketAlertsConfig(),
  // mai attraverso mapProfile.
  googleConnected: Boolean(row.google_refresh_token),
  googleConnectedEmail: row.google_connected_email || null,
  ticketAlertsEnabled: row.ticket_alerts_enabled === true,
  // Avvisi biglietti via Libero Mail (IMAP): solo dove la funzione è attiva (lib/app.js), colonna migrazione 053 di Profilo3.
  liberoAlertsEnabled: row.libero_alerts_enabled === true,
  ticketAlertsQuery: row.ticket_alerts_query || null,
  ticketWatchlist: row.ticket_watchlist || [],
  // Budget mensile per categoria di spesa (categoria -> € al mese) — chi
  // non lo imposta continua come sempre, vedi CardSpese.
  expenseBudgets: row.expense_budgets || {},
  // Obiettivo di peso { target, startWeight, startDate, targetDate? } — null finché non lo imposti (migration_059).
  weightGoal: row.weight_goal || null,
  // Categorie di spesa imparate dalle correzioni [{ chiave, categoria, n }] e regole "se… allora…" (migration_060) — vuote di default.
  expenseRules: row.expense_rules || [],
  automationRules: row.automation_rules || [],
  // Ricette preferite salvate (item 29): un elenco di pasti già mangiati
  // che si vogliono ritrovare al volo, separato da dietPlan — quello
  // viene riscritto per intero ad ogni scansione di una nuova scheda
  // (vedi diet-scan), i preferiti non devono sparire quando cambia.
  savedRecipes: row.saved_recipes || [],
  // Un modo di dire tuo che Jarvis riprende ogni tanto nel saluto (item
  // 79) — scelto da te in Impostazioni, non indovinato analizzando le
  // catture: niente di indovinato è mai certo di suonare giusto.
  catchphrase: row.catchphrase || "",
  // Orario universitario fisso (materie, giorno/ora/aula, validità
  // dal/al) ed esami futuri — un solo oggetto jsonb, non colonne
  // separate: si legge solo da /api/profile completo (mai da
  // PROFILE_LIGHT_COLUMNS), non serve al caricamento della Home.
  university: row.university || { schedule: [], scheduleFrom: null, scheduleTo: null, exams: [], subjectColors: {} },
  // Libri in lettura o da leggere (titolo, autore, stato, pagina a cui
  // si è arrivati, voto a fine lettura) — stesso schema di university:
  // un solo jsonb, letto solo dal profilo intero (mai da
  // PROFILE_LIGHT_COLUMNS, non serve al giro ogni 90s della Home).
  reading: row.reading || [],
  // Viaggi con checklist bagagli (destinazione, date, lista da spuntare)
  // — stesso schema di reading/university: un solo jsonb, letto solo dal
  // profilo intero.
  trips: row.trips || [],
});

export const mapRestaurant = (row) => ({
  id: row.id,
  name: row.name,
  restooUrl: row.restoo_url || null,
  phone: row.phone || null,
  createdAt: row.created_at,
});

export const mapPendingBooking = (row) => ({
  id: row.id,
  restaurantId: row.restaurant_id,
  partySize: row.party_size,
  dateTime: row.date_time,
  status: row.status,
  telegramChatId: row.telegram_chat_id,
  telegramMessageId: row.telegram_message_id,
  createdAt: row.created_at,
  expiresAt: row.expires_at,
});

export const mapTask = (row) => ({
  id: row.id,
  title: row.title,
  note: row.note,
  fascia: row.fascia,
  temperatura: row.temperatura,
  persona: row.persona,
  tags: row.tags || [],
  position: row.position,
  createdAt: row.created_at,
  completedAt: row.completed_at,
  periodo: row.periodo || null,
  progetto: row.progetto || null,
  recurrence: row.recurrence || null,
});

export const mapCapture = (row) => ({
  id: row.id,
  testo: row.text,
  destinazione: row.destination,
  urgenza: row.urgency,
  via: row.via,
  createdAt: row.created_at,
});

export const mapMemory = (row) => ({
  id: row.id,
  text: row.text,
  source: row.source,
  createdAt: row.created_at,
});

export const mapRegistry = (row) => ({
  id: row.id,
  type: row.type,
  detail: row.detail,
  at: row.at,
});

export const mapGoal = (row) => ({
  id: row.id,
  text: row.text,
  done: row.done,
  progress: row.progress,
  targetAmount: row.target_amount != null ? Number(row.target_amount) : null,
  startNetWorth: row.start_net_worth != null ? Number(row.start_net_worth) : null,
});

export const mapPerson = (row) => ({
  id: row.id,
  name: row.name,
  birthday: row.birthday,
  phone: row.phone,
});

export const mapDebt = (row) => ({
  id: row.id,
  persona: row.persona,
  saldo: Number(row.saldo),
  updatedAt: row.updated_at,
});

export const mapDebtMovement = (row) => ({
  id: row.id,
  persona: row.persona,
  delta: Number(row.delta),
  saldoDopo: Number(row.saldo_dopo),
  testo: row.testo,
  via: row.via,
  createdAt: row.created_at,
});

export const mapExpense = (row) => ({
  id: row.id,
  description: row.description,
  amount: row.amount == null ? null : Number(row.amount),
  createdAt: row.created_at,
  source: row.source,
  warrantyUntil: row.warranty_until || null,
  // "carta" | "contanti" | null — scelto dall'utente, mai indovinato:
  // vedi app/api/expenses/route.js.
  paymentMethod: row.payment_method || null,
  // Di solito una spesa assottiglia il patrimonio (vedi applyNetWorthDelta
  // in questo file) — false solo se scelto esplicitamente in fase di
  // registrazione ("solo resoconto", quando il patrimonio è già seguito
  // altrove, es. via estratto conto, e sottrarre di nuovo lo falserebbe).
  // Righe vecchie senza questa colonna restano true (comportamento di sempre).
  affectsNetWorth: row.affects_net_worth !== false,
  // "uscita" | "entrata" — soldi che escono (spesa) o che arrivano (pensione, mancia). La colonna esiste solo dove le entrate
  // sono attive (lib/app.js, migrazione 054): altrove manca e ogni riga è un'uscita, come sempre.
  kind: row.kind === "entrata" ? "entrata" : "uscita",
});

export const mapFinanceSnapshot = (row) => ({
  id: row.id,
  extractedAt: row.extracted_at,
  netWorth: Number(row.net_worth),
  currency: row.currency,
  referenceDate: row.reference_date,
  categories: row.categories || [],
  note: row.note || "",
  source: row.source,
});

export const mapAppointment = (row) => ({
  id: row.id,
  title: row.title,
  start: row.start_at,
  end: row.end_at,
  source: row.source,
  createdAt: row.created_at,
  documents: row.documents || [],
  appleEventUrl: row.apple_event_url || null,
  outdoor: row.outdoor || false,
});

// Il profilo (Parte 3) è l'unica tabella che si autocrea al primo utilizzo
// — condiviso da readState() e da readProfile(), così la lettura leggera
// non deve duplicare la logica di bootstrap.
// Le colonne del profilo senza dieta e lista della spesa (insieme, 10 dei
// 12 KB di ogni risposta): le schede che leggono il profilo ogni 90
// secondi per il nome, le abitudini o la palestra non le usano.
export const PROFILE_LIGHT_COLUMNS = "user_id,name,role,city,focus,habits,calorie_goal,watchlist,favorite_team,favorite_f1_team,morning_briefing_enabled,weight_reminder_enabled,medicine_reminders_enabled,meal_reminders_enabled,weekly_summary_enabled,gym_schedule,vacation_mode,vacation_until,phone,email,google_refresh_token,google_connected_email,ticket_alerts_enabled,ticket_alerts_query,ticket_watchlist";
// expense_budgets NON è qui apposta: select() con colonne esplicite fallisce
// in blocco se una manca (vedi migration_037, non ancora eseguita da tutti) —
// e questa lettura la fanno moltissime schede ogni 90s. mapProfile la legge
// comunque da row.expense_budgets, che con select("*") o la migrazione
// applicata arriva; con select esplicito senza la colonna resta undefined,
// preso in carico dal || {} lì sotto — mai un errore, solo budget vuoti.

export async function ensureProfile(supabase, { light = false } = {}) {
  const { data, error: readError } = await supabase.from("profile").select(light ? PROFILE_LIGHT_COLUMNS : "*").eq("user_id", USER_ID).maybeSingle();
  if (readError) throw new Error(`lettura fallita su profile: ${readError.message}`);
  if (data) return data;

  const { data: created, error } = await supabase
    .from("profile")
    .insert({ user_id: USER_ID, name: DEFAULT_PROFILE.name, role: "", city: "", focus: "", habits: DEFAULT_PROFILE.habits, calorie_goal: DEFAULT_PROFILE.calorieGoal })
    .select()
    .single();
  if (!error) return created;

  // Più schede leggono insieme al primo avvio: se un'altra richiesta ha
  // già creato il profilo nel frattempo (violazione della chiave
  // primaria), non è un errore — si rilegge quello che è stato creato.
  if (error.code === "23505") {
    const { data: existing, error: rereadError } = await supabase.from("profile").select("*").eq("user_id", USER_ID).maybeSingle();
    if (rereadError) throw new Error(`impossibile creare il profilo: ${rereadError.message}`);
    if (!existing) throw new Error(`impossibile creare il profilo: ${error.message}`);
    return existing;
  }
  throw new Error(`impossibile creare il profilo: ${error.message}`);
}

// Calcola solo le colonne del profilo davvero cambiate tra prev e next.
// Confronta prima i riferimenti grezzi: se un elenco/oggetto manca in entrambi
// (es. undefined/null), non crea due []/{} nuovi che sembrerebbero sempre diversi.
export function diffProfilePatch(prevProfile, nextProfile, { hasLibero = false } = {}) {
  if (!nextProfile || nextProfile === prevProfile) return {};
  const p = nextProfile;
  const q = prevProfile || {};
  const entries = [
    ["name", p.name, q.name],
    ["role", p.role, q.role],
    ["city", p.city, q.city],
    ["focus", p.focus, q.focus],
    ["habits", p.habits, q.habits],
    ["calorie_goal", p.calorieGoal, q.calorieGoal],
    ["watchlist", p.watchlist, q.watchlist],
    ["favorite_team", p.favoriteTeam, q.favoriteTeam],
    ["favorite_f1_team", p.favoriteF1Team, q.favoriteF1Team],
    ["morning_briefing_enabled", p.morningBriefingEnabled !== false, q.morningBriefingEnabled !== false],
    ["weight_reminder_enabled", p.weightReminderEnabled !== false, q.weightReminderEnabled !== false],
    ["medicine_reminders_enabled", p.medicineRemindersEnabled !== false, q.medicineRemindersEnabled !== false],
    ["meal_reminders_enabled", p.mealRemindersEnabled !== false, q.mealRemindersEnabled !== false],
    ["weekly_summary_enabled", p.weeklySummaryEnabled !== false, q.weeklySummaryEnabled !== false],
    ["gym_schedule", p.gymSchedule, q.gymSchedule],
    ["diet_plan", p.dietPlan, q.dietPlan],
    ["shopping_list", p.shoppingList, q.shoppingList],
    ["vacation_mode", p.vacationMode === true, q.vacationMode === true],
    ["vacation_until", p.vacationUntil || null, q.vacationUntil || null],
    ["phone", p.phone || null, q.phone || null],
    ["email", p.email || null, q.email || null],
    ["ticket_alerts_enabled", p.ticketAlertsEnabled === true, q.ticketAlertsEnabled === true],
    ...(hasLibero ? [["libero_alerts_enabled", p.liberoAlertsEnabled === true, q.liberoAlertsEnabled === true]] : []),
    ["ticket_alerts_query", p.ticketAlertsQuery || null, q.ticketAlertsQuery || null],
    ["ticket_watchlist", p.ticketWatchlist, q.ticketWatchlist, []],
    ["expense_budgets", p.expenseBudgets, q.expenseBudgets, {}],
    ["weight_goal", p.weightGoal || null, q.weightGoal || null],
    ["expense_rules", p.expenseRules, q.expenseRules, []],
    ["automation_rules", p.automationRules, q.automationRules, []],
    ["saved_recipes", p.savedRecipes, q.savedRecipes, []],
    ["catchphrase", p.catchphrase || "", q.catchphrase || ""],
    ["university", p.university || null, q.university || null],
    ["reading", p.reading, q.reading, []],
    ["trips", p.trips, q.trips, []],
  ];
  const patch = {};
  for (const [col, nextVal, prevVal, fallback] of entries) {
    if (nextVal === prevVal) continue;
    if (fallback !== undefined && !nextVal && !prevVal) continue;
    patch[col] = fallback !== undefined ? nextVal || fallback : nextVal;
  }
  return patch;
}

// Aggiorna il Polso finanziario dopo un movimento di debito leggendo e scrivendo
// solo 1 riga di finance_snapshots, invece dell'intero stato da 10 tabelle.
export async function appendDebtNetWorthSnapshot(supabase, delta, applyDeltaFn) {
  if (!delta) return null;
  const { data: latestRow, error: readErr } = await supabase
    .from("finance_snapshots")
    .select("*")
    .eq("user_id", USER_ID)
    .order("extracted_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (readErr) throw new Error(`lettura fallita su finance_snapshots: ${readErr.message}`);
  if (!latestRow) return null;
  const latest = mapFinanceSnapshot(latestRow);
  const next = applyDeltaFn({ finance: { snapshots: [latest] } }, delta);
  const snap = next?.finance?.snapshots?.[1];
  if (!snap) return null;
  const { error: writeErr } = await supabase.from("finance_snapshots").insert({
    id: snap.id,
    user_id: USER_ID,
    net_worth: snap.netWorth,
    currency: snap.currency,
    reference_date: snap.referenceDate,
    categories: snap.categories,
    note: snap.note,
    source: snap.source,
    extracted_at: snap.extractedAt,
  });
  if (writeErr) throw new Error(`scrittura fallita su finance_snapshots: ${writeErr.message}`);
  return snap;
}
