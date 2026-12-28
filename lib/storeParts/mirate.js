// Letture e scritture mirate: una tabella sola, mai lo stato intero.
// Staccato da lib/store.js (che lo ri-esporta).
import { haFunzione } from "../app.js";
import { client, USER_ID } from "@/lib/storeParts/db";
import { DEFAULT_PROFILE, mapProfile, mapRestaurant, mapPendingBooking, mapTask, mapCapture, mapMemory, mapRegistry, mapGoal, mapPerson, mapDebt, mapDebtMovement, mapExpense, mapFinanceSnapshot, mapAppointment, PROFILE_LIGHT_COLUMNS, ensureProfile, diffProfilePatch } from "@/lib/storeParts/righe";
import { fasciaEffettiva } from "@/lib/rimanda";
import { getTodayKey } from "@/lib/date";
import { leggiTutto } from "@/lib/storeParts/letture";

// ---------- letture mirate ----------
// Molte rotte API mostrano una sola scheda e hanno sempre e solo bisogno di
// una tabella — usavano tutte readState(), che alla riapertura del
// programma faceva partire tredici interrogazioni a testa per ogni scheda
// aperta insieme. Queste letture mirate interrogano solo la tabella che
// serve: stesso punto di accesso unico (lib/store.js), molto meno lavoro
// per Supabase ad ogni apertura.

// Solo quello che serve alla scheda Nutrizione ogni 90 secondi: obiettivo
// calorie, vacanza e i SOLI target della dieta (diet_plan->target, non
// tutta la dieta con i pasti di ogni giorno, che sono 8 KB).
export async function readNutritionTargets() {
  const supabase = client();
  const { data, error } = await supabase
    .from("profile")
    .select("calorie_goal,vacation_mode,vacation_until,diet_target:diet_plan->target")
    .eq("user_id", USER_ID)
    .maybeSingle();
  if (error) throw new Error(`lettura fallita su profile: ${error.message}`);
  return {
    calorieGoal: data?.calorie_goal ?? null,
    vacationMode: data?.vacation_mode === true,
    vacationUntil: data?.vacation_until || null,
    dietTarget: data?.diet_target || null,
  };
}

// Solo quello che serve al calendario dall'Università (dic 2026, lezioni ed esami nel calendario): orario, date dei corsi ed
// esami — non il piano di studio, le carte del ripasso, gli appunti. Letta con il calendario (ogni 5 minuti): piccola e non
// cresce con l'uso (gli esami sono pochi).
export async function readUniversitaCalendario() {
  const supabase = client();
  const { data, error } = await supabase
    .from("profile")
    .select("schedule:university->schedule,scheduleFrom:university->>scheduleFrom,scheduleTo:university->>scheduleTo,exams:university->exams")
    .eq("user_id", USER_ID)
    .maybeSingle();
  if (error) throw new Error(`lettura fallita su profile: ${error.message}`);
  return {
    schedule: Array.isArray(data?.schedule) ? data.schedule : [],
    scheduleFrom: data?.scheduleFrom || null,
    scheduleTo: data?.scheduleTo || null,
    exams: (Array.isArray(data?.exams) ? data.exams : []).map(({ id, subject, date, time, location }) => ({ id, subject, date, time, location })),
  };
}

export async function readProfile({ light = false } = {}) {
  const supabase = client();
  const row = await ensureProfile(supabase, { light });
  const profile = mapProfile(row);
  if (light) {
    delete profile.dietPlan;
    delete profile.shoppingList;
    delete profile.university;
    delete profile.reading;
    delete profile.trips;
  }
  return profile;
}

// Aggiorna SOLO la tabella `profile` con il diff minimo delle colonne cambiate
// (evita di leggere e riscrivere tutte le altre 12 tabelle via updateState()).
export async function updateProfile(mutatorOrPatch) {
  const prev = await readProfile();
  const next = typeof mutatorOrPatch === "function"
    ? mutatorOrPatch(prev)
    : { ...prev, ...(mutatorOrPatch || {}) };
  const diff = diffProfilePatch(prev, next, { hasLibero: haFunzione("libero") });
  if (Object.keys(diff).length === 0) return prev;
  const supabase = client();
  const { error } = await supabase.from("profile").update(diff).eq("user_id", USER_ID);
  if (error) throw new Error(`scrittura fallita su profile: ${error.message}`);
  return next;
}

// L'ultimo update_id di Telegram elaborato — non un'entità dell'app, solo
// un promemoria per il webhook (Parte 4, A12): se Telegram non riceve una
// risposta abbastanza in fretta (trascrizione audio lenta, classificazione
// lenta) rimanda lo stesso update, e senza questo controllo la stessa nota
// vocale finirebbe archiviata due volte.
export async function readLastTelegramUpdateId() {
  const supabase = client();
  const { data, error } = await supabase.from("profile").select("last_telegram_update_id").eq("user_id", USER_ID).maybeSingle();
  if (error) throw new Error(`lettura fallita su profile: ${error.message}`);
  return data?.last_telegram_update_id ?? null;
}

export async function recordTelegramUpdateId(updateId) {
  const supabase = client();
  const { error } = await supabase.from("profile").update({ last_telegram_update_id: updateId }).eq("user_id", USER_ID);
  if (error) throw new Error(`scrittura fallita su profile: ${error.message}`);
}

// ---------- ristoranti registrati e prenotazione automatica ----------
// Un ristorante entra qui solo se l'utente lo registra a mano in
// Impostazioni (nome + link Restoo) — Jarvis non prova mai a indovinare
// da sola quale sistema di prenotazione usa un locale. Solo per questi,
// una cattura può proporre la prenotazione automatica invece del solo
// link da aprire a mano (vedi lib/autobooking.js).
export async function readRestaurants() {
  const supabase = client();
  const { data, error } = await supabase.from("restaurants").select("*").eq("user_id", USER_ID).order("name");
  if (error) throw new Error(`lettura fallita su restaurants: ${error.message}`);
  return (data || []).map(mapRestaurant);
}

export async function findRestaurantByName(name) {
  if (!name) return null;
  const supabase = client();
  const escaped = String(name).trim().replace(/[\\%_]/g, "\\$&");
  const { data, error } = await supabase.from("restaurants").select("*").eq("user_id", USER_ID).ilike("name", escaped).maybeSingle();
  if (error) throw new Error(`lettura fallita su restaurants: ${error.message}`);
  return data ? mapRestaurant(data) : null;
}

export async function createRestaurant({ name, restooUrl, phone }) {
  const supabase = client();
  const row = { id: crypto.randomUUID(), user_id: USER_ID, name, restoo_url: restooUrl || null, created_at: new Date().toISOString() };
  // La colonna phone arriva con migration_restaurant_contatto.sql: la si
  // scrive solo se serve, così un ristorante solo-Restoo funziona anche prima.
  if (phone) row.phone = phone;
  const { error } = await supabase.from("restaurants").insert(row);
  if (error) throw new Error(`scrittura fallita su restaurants: ${error.message}`);
  return mapRestaurant(row);
}

export async function deleteRestaurant(id) {
  const supabase = client();
  const { error } = await supabase.from("restaurants").delete().eq("id", id).eq("user_id", USER_ID);
  if (error) throw new Error(`cancellazione fallita su restaurants: ${error.message}`);
}

// ---------- catture in attesa di conferma (migration 033) ----------
export async function createPendingCapture({ original, fragments, telegramChatId, expiresAt }) {
  const supabase = client();
  const row = {
    id: crypto.randomUUID(),
    user_id: USER_ID,
    original,
    fragments,
    telegram_chat_id: telegramChatId ? String(telegramChatId) : null,
    created_at: new Date().toISOString(),
    expires_at: expiresAt,
  };
  const { error } = await supabase.from("pending_captures").insert(row);
  if (error) throw new Error(`scrittura fallita su pending_captures: ${error.message}`);
  return row.id;
}

export async function readPendingCapture(id) {
  const supabase = client();
  const { data, error } = await supabase.from("pending_captures").select("*").eq("id", id).eq("user_id", USER_ID).maybeSingle();
  if (error) throw new Error(`lettura fallita su pending_captures: ${error.message}`);
  if (!data) return null;
  return { id: data.id, original: data.original, fragments: data.fragments || [], telegramChatId: data.telegram_chat_id, expiresAt: data.expires_at };
}

export async function deletePendingCapture(id) {
  const supabase = client();
  // Anche le scadute di chiunque: tenuta pulita da chi passa di qui,
  // niente cron a parte.
  await supabase.from("pending_captures").delete().eq("user_id", USER_ID).lt("expires_at", new Date().toISOString());
  const { error } = await supabase.from("pending_captures").delete().eq("id", id).eq("user_id", USER_ID);
  if (error) throw new Error(`cancellazione fallita su pending_captures: ${error.message}`);
}

// Chiarimento WhatsApp in sospeso (dic 2026): riusa la tabella pending_captures con chiave "wa:<numero>"
// così sopravvive ai cold start serverless senza bisogno di nuove migrazioni. Scade dopo 10 minuti.
const chiaveWa = (da) => `wa:${String(da || "utente").replace(/\D/g, "") || "utente"}`;

export async function salvaChiarimentoWhatsApp({ da, testo, opzioni, minuti = 10 }) {
  const supabase = client();
  const chiave = chiaveWa(da);
  const adesso = new Date();
  await Promise.all([
    supabase.from("pending_captures").delete().eq("user_id", USER_ID).eq("telegram_chat_id", chiave),
    supabase.from("pending_captures").delete().eq("user_id", USER_ID).lt("expires_at", adesso.toISOString()),
  ]);
  const row = {
    id: crypto.randomUUID(),
    user_id: USER_ID,
    original: String(testo || "").slice(0, 200),
    fragments: { tipo: "wa_chiarimento", opzioni },
    telegram_chat_id: chiave,
    created_at: adesso.toISOString(),
    expires_at: new Date(adesso.getTime() + minuti * 60_000).toISOString(),
  };
  const { error } = await supabase.from("pending_captures").insert(row);
  if (error) throw new Error(`scrittura chiarimento WhatsApp fallita: ${error.message}`);
  return row.id;
}

export async function leggiChiarimentoWhatsApp(da) {
  const supabase = client();
  const chiave = chiaveWa(da);
  const { data, error } = await supabase
    .from("pending_captures")
    .select("*")
    .eq("user_id", USER_ID)
    .eq("telegram_chat_id", chiave)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`lettura chiarimento WhatsApp fallita: ${error.message}`);
  if (!data || data.fragments?.tipo !== "wa_chiarimento") return null;
  return {
    id: data.id,
    testo: data.original,
    opzioni: Array.isArray(data.fragments.opzioni) ? data.fragments.opzioni : [],
    expiresAt: data.expires_at,
  };
}

export async function cancellaChiarimentoWhatsApp(da) {
  const supabase = client();
  const chiave = chiaveWa(da);
  const { error } = await supabase.from("pending_captures").delete().eq("user_id", USER_ID).eq("telegram_chat_id", chiave);
  if (error) throw new Error(`cancellazione chiarimento WhatsApp fallita: ${error.message}`);
}

export async function createPendingBooking({ restaurantId, partySize, dateTime, telegramChatId, expiresAt }) {
  const supabase = client();
  const row = {
    id: crypto.randomUUID(),
    user_id: USER_ID,
    restaurant_id: restaurantId,
    party_size: partySize,
    date_time: dateTime,
    status: "in-attesa",
    telegram_chat_id: telegramChatId ? String(telegramChatId) : null,
    telegram_message_id: null,
    created_at: new Date().toISOString(),
    expires_at: expiresAt,
  };
  const { error } = await supabase.from("pending_bookings").insert(row);
  if (error) throw new Error(`scrittura fallita su pending_bookings: ${error.message}`);
  return mapPendingBooking(row);
}

export async function readPendingBooking(id) {
  const supabase = client();
  const { data, error } = await supabase.from("pending_bookings").select("*").eq("id", id).eq("user_id", USER_ID).maybeSingle();
  if (error) throw new Error(`lettura fallita su pending_bookings: ${error.message}`);
  return data ? mapPendingBooking(data) : null;
}

export async function updatePendingBooking(id, patch) {
  const supabase = client();
  const row = {};
  if ("status" in patch) row.status = patch.status;
  if ("telegramMessageId" in patch) row.telegram_message_id = patch.telegramMessageId ? String(patch.telegramMessageId) : null;
  if (Object.keys(row).length === 0) return;
  const { error } = await supabase.from("pending_bookings").update(row).eq("id", id).eq("user_id", USER_ID);
  if (error) throw new Error(`scrittura fallita su pending_bookings: ${error.message}`);
}

// Un dispositivo iscritto alle notifiche push (telefono, computer) — una
// riga a testa, non una sola: un avviso deve arrivare a tutti quelli
// attivi insieme (vedi lib/push.js). "endpoint" identifica il
// dispositivo/browser: iscriversi di nuovo con lo stesso browser aggiorna
// la riga invece di duplicarla.
export async function createPushSubscription({ endpoint, p256dh, auth }) {
  const supabase = client();
  const { error } = await supabase
    .from("push_subscriptions")
    .upsert(
      { id: crypto.randomUUID(), user_id: USER_ID, endpoint, p256dh, auth, created_at: new Date().toISOString() },
      { onConflict: "endpoint", ignoreDuplicates: false }
    );
  if (error) throw new Error(`scrittura fallita su push_subscriptions: ${error.message}`);
}

export async function readPushSubscriptions() {
  const supabase = client();
  const { data, error } = await supabase.from("push_subscriptions").select("*").eq("user_id", USER_ID);
  if (error) throw new Error(`lettura fallita su push_subscriptions: ${error.message}`);
  return (data || []).map((r) => ({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }));
}

export async function deletePushSubscription(endpoint) {
  const supabase = client();
  const { error } = await supabase.from("push_subscriptions").delete().eq("user_id", USER_ID).eq("endpoint", endpoint);
  if (error) throw new Error(`cancellazione fallita su push_subscriptions: ${error.message}`);
}

export async function readTasks() {
  const supabase = client();
  const { data, error } = await leggiTutto(() => supabase.from("tasks").select("*").eq("user_id", USER_ID).order("id"));
  if (error) throw new Error(`lettura fallita su tasks: ${error.message}`);
  return (data || []).map(mapTask);
}

// Operazioni mirate su una singola spesa (funzionano anche per spese più vecchie di 365 giorni,
// fuori dalla finestra di updateState).
export async function readExpenseById(id) {
  const supabase = client();
  const { data, error } = await supabase.from("expenses").select("*").eq("id", id).eq("user_id", USER_ID).maybeSingle();
  if (error) throw new Error(`lettura fallita su expenses: ${error.message}`);
  return data ? mapExpense(data) : null;
}

export async function updateExpenseById(id, patch) {
  const supabase = client();
  const row = {};
  if ("description" in patch) row.description = patch.description;
  if ("amount" in patch) row.amount = patch.amount;
  if ("createdAt" in patch) row.created_at = patch.createdAt;
  if ("warrantyUntil" in patch) row.warranty_until = patch.warrantyUntil || null;
  if ("kind" in patch && haFunzione("entrate")) row.kind = patch.kind === "entrata" ? "entrata" : "uscita";
  const { data, error } = await supabase.from("expenses").update(row).eq("id", id).eq("user_id", USER_ID).select().maybeSingle();
  if (error) throw new Error(`aggiornamento fallito su expenses: ${error.message}`);
  return data ? mapExpense(data) : null;
}

export async function deleteExpenseById(id) {
  const supabase = client();
  const { data, error } = await supabase.from("expenses").delete().eq("id", id).eq("user_id", USER_ID).select().maybeSingle();
  if (error) throw new Error(`cancellazione fallita su expenses: ${error.message}`);
  return data ? mapExpense(data) : null;
}

export async function deleteExpensesByIds(ids) {
  const list = Array.isArray(ids) ? ids.filter(Boolean) : [];
  if (list.length === 0) return;
  const supabase = client();
  const { error } = await supabase.from("expenses").delete().eq("user_id", USER_ID).in("id", list);
  if (error) throw new Error(`cancellazione fallita su expenses: ${error.message}`);
}

// Per le schede: i task aperti interi, i completati SENZA la nota (il
// testo intero della cattura, la parte pesante). I completati non si
// cancellano mai e le schede li usano solo per contare — progetti
// "fatti/totali", ultima attività per persona, chiusi in settimana —
// quindi leggere le loro note ogni 90 secondi era traffico che cresceva
// per sempre, un task completato alla volta.
export async function readTasksForList() {
  const supabase = client();
  const [open, done] = await Promise.all([
    supabase.from("tasks").select("*").eq("user_id", USER_ID).is("completed_at", null),
    supabase
      .from("tasks")
      .select("id,user_id,title,fascia,temperatura,persona,tags,position,created_at,completed_at,periodo,progetto,recurrence")
      .eq("user_id", USER_ID)
      .not("completed_at", "is", null)
      // Solo l'ultimo anno di completati: bastano a "chiusi in settimana",
      // all'ultima attività per persona e ai conti dei progetti — e la
      // risposta smette di crescere per sempre a ogni task chiuso.
      .gte("completed_at", new Date(Date.now() - 365 * 86400000).toISOString()),
  ]);
  if (open.error) throw new Error(`lettura fallita su tasks: ${open.error.message}`);
  if (done.error) throw new Error(`lettura fallita su tasks: ${done.error.message}`);
  // un task rimandato a un giorno preciso (lib/rimanda.js) torna in "Oggi" quel giorno, e "in ritardo" se resta aperto dopo
  const oggi = getTodayKey();
  return [...(open.data || []), ...(done.data || [])].map(mapTask).map((t) => ({ ...t, fascia: fasciaEffettiva(t, oggi) }));
}

// Note e idee catturate senza una destinazione più precisa (Parte 6) —
// prima finivano scritte ma senza un posto per rivederle: da fuori una
// cattura filata qui sembrava persa quanto una vera, perché non c'era
// modo di distinguerle. La tabella "memory" registra OGNI cattura, di
// qualunque destinazione (è il contesto per "chiedi una domanda") — qui
// interessano solo quelle che non sono finite da nessun'altra parte
// visibile, cioè source = "memoria" esattamente. Le più recenti prima —
// un tetto alto (non 30: Jarvis deve costruire un quadro di lungo periodo
// di chi sei, non ricordare solo le ultime due settimane), Review le
// mostra tutte, non serve paginare per un elenco personale.
// Le catture degli ultimi `giorni` giorni, solo testo e data (dic 2026, automazioni suggerite: lib/catturePronte.js). Letta
// solo quando tocchi la barra di cattura, una volta per apertura dell'app; al massimo 400 righe corte.
export async function readCattureRecenti(giorni = 60) {
  const supabase = client();
  const { data, error } = await supabase
    .from("captures")
    .select("text,created_at")
    .eq("user_id", USER_ID)
    .gte("created_at", new Date(Date.now() - giorni * 86400000).toISOString())
    .order("created_at", { ascending: false })
    .limit(400);
  if (error) throw new Error(`lettura fallita su captures: ${error.message}`);
  return (data || []).map((r) => ({ text: r.text, createdAt: r.created_at }));
}

export async function readMemory(limit = 500) {
  const supabase = client();
  const { data, error } = await supabase
    .from("memory")
    .select("id,text,source,created_at")
    .eq("user_id", USER_ID)
    .eq("source", "memoria")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`lettura fallita su memory: ${error.message}`);
  return (data || []).map(mapMemory);
}

// Cancella una singola nota libera (source = "memoria"), per id. Torna
// false se non c'era (o non era una nota libera): niente cancellato.
export async function deleteMemoryEntry(id) {
  const supabase = client();
  const { data, error } = await supabase
    .from("memory")
    .delete()
    .eq("user_id", USER_ID)
    .eq("source", "memoria")
    .eq("id", id)
    .select("id");
  if (error) throw new Error(`cancellazione fallita su memory: ${error.message}`);
  return (data || []).length > 0;
}

export async function addMemoryEntry(text, source = "memoria") {
  const supabase = client();
  const riga = { id: crypto.randomUUID(), user_id: USER_ID, text: String(text || ""), source: String(source || "memoria"), created_at: new Date().toISOString() };
  const { error } = await supabase.from("memory").insert(riga);
  if (error) throw new Error(`scrittura fallita su memory: ${error.message}`);
  return mapMemory(riga);
}

// Note della memoria per provenienza (5 dic 2026): il dizionario personale (source "dizionario", lib/dizionario.js) e gli oggetti
// in prestito (source "prestito", lib/prestiti.js) vivono nella tabella memory senza tabelle nuove. Letture e scritture mirate per
// source, così le note libere (source "memoria") restano separate: readMemory e deleteMemoryEntry non le vedono.
const SOURCE_AMMESSE = new Set(["dizionario", "prestito", "bilancio", "personalizza"]);   // bilancio: le ore volute della settimana (lib/bilancioOre.js)
function sourceSicura(source) {
  if (!SOURCE_AMMESSE.has(source)) throw new Error(`provenienza non ammessa: ${source}`);
  return source;
}

export async function readNoteDi(source, limit = 80) {
  const supabase = client();
  const { data, error } = await supabase
    .from("memory")
    .select("id,text,source,created_at")
    .eq("user_id", USER_ID)
    .eq("source", sourceSicura(source))
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`lettura fallita su memory: ${error.message}`);
  return (data || []).map(mapMemory);
}

export async function addNotaDi(source, testo) {
  const supabase = client();
  const riga = { id: crypto.randomUUID(), user_id: USER_ID, text: testo, source: sourceSicura(source), created_at: new Date().toISOString() };
  const { error } = await supabase.from("memory").insert(riga);
  if (error) throw new Error(`scrittura fallita su memory: ${error.message}`);
  return mapMemory(riga);
}

export async function deleteNotaDi(source, id) {
  const supabase = client();
  const { data, error } = await supabase.from("memory").delete().eq("user_id", USER_ID).eq("source", sourceSicura(source)).eq("id", id).select("id");
  if (error) throw new Error(`cancellazione fallita su memory: ${error.message}`);
  return (data || []).length > 0;
}

export const readDizionario = (limit = 80) => readNoteDi("dizionario", limit);
export const addDizionarioVoce = (testo) => addNotaDi("dizionario", testo);
export const deleteDizionarioVoce = (id) => deleteNotaDi("dizionario", id);

// Etichette libere su una nota (item 58): non una colonna nuova (la
// tabella "memory" tiene già un embedding vector(1536), l'esplicito
// select("id,text,source,created_at") di readMemory esiste apposta per
// non portarselo dietro ogni volta — aggiungere "tags" a quella lista
// romperebbe ogni lettura finché la migrazione non è eseguita, come
// successo con expense_budgets). Le etichette vivono invece dentro il
// testo stesso, con la stessa convenzione già usata per i task
// (dependsOn, timeInfo): una riga finale "🏷️ tag1, tag2".
export async function updateMemoryText(id, text) {
  const supabase = client();
  const { data, error } = await supabase
    .from("memory")
    .update({ text })
    .eq("user_id", USER_ID)
    .eq("source", "memoria")
    .eq("id", id)
    .select("id,text,source,created_at");
  if (error) throw new Error(`scrittura fallita su memory: ${error.message}`);
  if (!data || data.length === 0) return null;
  return mapMemory(data[0]);
}

// Non più chiamata dal cron del mattino: cancellava tutto sopra i 14
// giorni, che è l'opposto di quello che deve fare la memoria di Jarvis —
// se non ricorda niente di più vecchio di due settimane non può
// conoscerti davvero. Resta qui come utilità manuale (come resetState,
// sopra), per chi la volesse lanciare a mano su note ormai irrilevanti.
// Non tocca le voci con altre destinazioni (debiti, task...) — quelle
// vivono quanto la loro tabella vera.
export async function deleteOldMemory(days = 14) {
  const supabase = client();
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const { error } = await supabase
    .from("memory")
    .delete()
    .eq("user_id", USER_ID)
    .eq("source", "memoria")
    .lt("created_at", cutoff);
  if (error) throw new Error(`pulizia fallita su memory: ${error.message}`);
}

// Scrittura mirata su una riga sola (come addAppointmentDocument) — un
// appuntamento rispecchiato da un Jarvis collegato non deve pagare il
// giro read-modify-write dell'intero stato solo per aggiungersi a un
// array che già esiste.
// Il vincolo di esclusione può scattare dopo l’ultima lettura su un altro dispositivo.
function conflittoStudio(error) {
  if (error?.code === "23P01" || error?.code === "23505") {
    throw Object.assign(new Error("Sessione già presente o fascia occupata"), { code: "STUDIO_OCCUPATO" });
  }
}

export async function addAppointment(appointment) {
  const supabase = client();
  const { error } = await supabase.from("appointments").insert({
    id: appointment.id,
    user_id: USER_ID,
    title: appointment.title,
    start_at: appointment.start,
    end_at: appointment.end,
    source: appointment.source,
    created_at: appointment.createdAt,
    documents: [],
  });
  if (appointment.source === "studio-jarvis") conflittoStudio(error);
  if (error) throw new Error(`scrittura fallita su appointments: ${error.message}`);
}

// Scrittura mirata su una riga sola, stesso motivo di addAppointment — un
// task rispecchiato da un Jarvis collegato non deve pagare il giro
// read-modify-write dell'intero stato (posizione compresa: entra in
// fondo alla sua fascia, non calcolata a partire dai task di qualcun
// altro).
export async function addTask(task) {
  const supabase = client();
  const { error } = await supabase.from("tasks").insert({
    id: task.id,
    user_id: USER_ID,
    title: task.title,
    note: task.note || null,
    fascia: task.fascia,
    temperatura: "tiepido",
    persona: task.persona || null,
    tags: [],
    position: 0,
    recurrence: task.recurrence || null,
    created_at: task.createdAt,
    completed_at: null,
  });
  if (error) throw new Error(`scrittura fallita su tasks: ${error.message}`);
}

export async function readDebts() {
  const supabase = client();
  const { data, error } = await supabase.from("debts").select("*").eq("user_id", USER_ID);
  if (error) throw new Error(`lettura fallita su debts: ${error.message}`);
  return (data || []).map(mapDebt);
}

// Per la scheda Spese (ogni 90 secondi): solo le spese da una data in
// poi, non tutto il registro dall'inizio dei tempi — la scheda mostra le
// ultime dodici e i totali di oggi/7 giorni/mese, il resto era traffico
// che cresceva a ogni spesa registrata, per sempre.
export async function readExpensesSince(fromISO) {
  const supabase = client();
  const { data, error } = await supabase.from("expenses").select("*").eq("user_id", USER_ID).gte("created_at", fromISO);
  if (error) throw new Error(`lettura fallita su expenses: ${error.message}`);
  return (data || []).map(mapExpense);
}

// Quanto contante c'è davvero — a differenza dei totali della scheda Spese (finestra di 60 giorni), qui serve tutta la
// storia: un saldo non ha senso se dimentica quello che è successo prima. Solo due colonne: un'entrata in contanti
// somma, un'uscita sottrae. Serve la colonna "kind": si chiama solo dove le entrate sono attive (lib/app.js).
export async function readCashBalance() {
  const supabase = client();
  const { data, error } = await leggiTutto(() => supabase.from("expenses").select("amount, kind").eq("user_id", USER_ID).eq("payment_method", "contanti").order("id"));
  if (error) throw new Error(`lettura fallita su expenses: ${error.message}`);
  return (data || []).reduce((sum, e) => (e.amount == null ? sum : sum + (e.kind === "entrata" ? Number(e.amount) : -Number(e.amount))), 0);
}

// Per il riconoscimento degli abbonamenti (lib/subscriptions.js), che ha
// bisogno di tutta la storia (un abbonamento annuale si vede solo su più
// anni) ma solo di tre colonne: niente note, garanzie, metodi di pagamento.
export async function readExpensesForSubscriptions() {
  const supabase = client();
  const { data, error } = await leggiTutto(() => supabase.from("expenses").select(haFunzione("entrate") ? "description,amount,created_at,kind" : "description,amount,created_at").eq("user_id", USER_ID).order("id"));
  if (error) throw new Error(`lettura fallita su expenses: ${error.message}`);
  return (data || []).filter((row) => row.kind !== "entrata").map((row) => ({
    description: row.description,
    amount: row.amount == null ? null : Number(row.amount),
    createdAt: row.created_at,
  }));
}

export async function readGoals() {
  const supabase = client();
  const { data, error } = await supabase.from("goals").select("*").eq("user_id", USER_ID);
  if (error) throw new Error(`lettura fallita su goals: ${error.message}`);
  const rows = data || [];
  return {
    week: rows.filter((g) => g.section === "week").map(mapGoal),
    month: rows.filter((g) => g.section === "month").map(mapGoal),
  };
}

// La tabella "people" esisteva già dalla prima migrazione (nome,
// organizzazione, tipo) ma non era mai stata collegata a niente — le
// "persone" restavano solo un'etichetta sui task (persona), senza un
// posto proprio dove tenere qualcosa che riguarda la persona stessa,
// non un impegno preso con lei. Il compleanno è il primo campo vero:
// una riga per nome, creata al volo la prima volta che se ne imposta
// uno, non prima.
// Solo nome e compleanno di chi ce l'ha (dic 2026, compleanni nel calendario): letta con il calendario, pochi byte.
export async function readCompleanni() {
  const supabase = client();
  const { data, error } = await supabase.from("people").select("name,birthday").eq("user_id", USER_ID).not("birthday", "is", null);
  if (error) throw new Error(`lettura fallita su people: ${error.message}`);
  return data || [];
}

export async function readPeople() {
  const supabase = client();
  const { data, error } = await supabase.from("people").select("*").eq("user_id", USER_ID);
  if (error) throw new Error(`lettura fallita su people: ${error.message}`);
  return (data || []).map(mapPerson);
}

// patch: campi da scrivere su questa persona (birthday, phone, ...) —
// solo quelli passati vengono toccati, il resto della riga resta com'è.
export async function upsertPerson(name, patch) {
  const supabase = client();
  const { data: existing, error: readError } = await supabase
    .from("people")
    .select("id")
    .eq("user_id", USER_ID)
    .eq("name", name)
    .maybeSingle();
  if (readError) throw new Error(`lettura fallita su people: ${readError.message}`);

  if (existing) {
    const { error } = await supabase.from("people").update(patch).eq("id", existing.id).eq("user_id", USER_ID);
    if (error) throw new Error(`scrittura fallita su people: ${error.message}`);
  } else {
    const { error } = await supabase
      .from("people")
      .insert({ id: crypto.randomUUID(), user_id: USER_ID, name, metadata: {}, ...patch });
    if (error) throw new Error(`scrittura fallita su people: ${error.message}`);
  }
}

// Le ultime `limit` istantanee, dalla più vecchia alla più recente. Ogni
// spesa registrata ne aggiunge una: leggerle tutte con le categorie dentro
// (la parte pesante) ogni 90 secondi era traffico che cresceva a ogni
// spesa. Le categorie servono solo all'ultima (la bozza in Finanze):
// `withCategories` le tiene solo sulle ultime due.
export async function readFinanceSnapshots({ limit = 60, withCategories = 2 } = {}) {
  const supabase = client();
  const light = "id,user_id,net_worth,currency,reference_date,note,source,extracted_at";
  const [recent, history] = await Promise.all([
    withCategories > 0
      ? supabase.from("finance_snapshots").select("*").eq("user_id", USER_ID).order("extracted_at", { ascending: false }).limit(withCategories)
      : Promise.resolve({ data: [] }),
    supabase.from("finance_snapshots").select(light).eq("user_id", USER_ID).order("extracted_at", { ascending: false }).limit(limit),
  ]);
  if (recent.error) throw new Error(`lettura fallita su finance_snapshots: ${recent.error.message}`);
  if (history.error) throw new Error(`lettura fallita su finance_snapshots: ${history.error.message}`);
  const full = new Map((recent.data || []).map((row) => [row.id, row]));
  return (history.data || [])
    .map((row) => mapFinanceSnapshot(full.get(row.id) || row))
    .reverse();
}

// Appuntamenti SENZA le foto degli allegati: solo il loro numero
// (documents_count, colonna calcolata dal database). È la lettura giusta
// per tutto ciò che non deve mandare o salvare i file: calendario,
// ricerca, prossimi appuntamenti. Vedi il commento su readState per
// quanto costava scaricarle a ogni giro.
export async function readAppointmentsLight() {
  const supabase = client();
  const { data, error } = await supabase
    .from("appointments")
    .select("id,user_id,title,start_at,end_at,source,created_at,apple_event_url,documents_count,outdoor")
    .eq("user_id", USER_ID);
  if (error) throw new Error(`lettura fallita su appointments: ${error.message}`);
  return (data || []).map((row) => ({ ...mapAppointment(row), documentsCount: row.documents_count || 0 }));
}

export async function readAppointments() {
  const supabase = client();
  const { data, error } = await supabase.from("appointments").select("*").eq("user_id", USER_ID);
  if (error) throw new Error(`lettura fallita su appointments: ${error.message}`);
  return (data || []).map(mapAppointment);
}

// Aggiunge un documento (biglietto, foto...) a un appuntamento — una
// scrittura mirata sulla riga sola, non il giro read-modify-write
// dell'intero stato (11 tabelle) solo per accodare un elemento a un
// array su una riga che già esiste.
export async function addAppointmentDocument(appointmentId, doc) {
  const supabase = client();
  const { data: row, error: readError } = await supabase
    .from("appointments")
    .select("documents")
    .eq("user_id", USER_ID)
    .eq("id", appointmentId)
    .maybeSingle();
  if (readError) throw new Error(`lettura fallita su appointments: ${readError.message}`);
  if (!row) return null;

  if (row.documents?.some(d => d.id === doc.id)) return { id: appointmentId, documents: row.documents };
  const documents = [...(row.documents || []), doc];
  const { data: updated, error: writeError } = await supabase
    .from("appointments")
    .update({ documents })
    .eq("user_id", USER_ID)
    .eq("id", appointmentId)
    .eq("documents_count", documents.length - 1)
    .select()
    .maybeSingle();
  if (writeError) throw new Error(`scrittura fallita su appointments: ${writeError.message}`);
  return updated ? mapAppointment(updated) : null;
}

// Stessa scrittura mirata di addAppointmentDocument: l'URL dell'evento
// gemello su Apple Calendar arriva DOPO che l'appuntamento è già stato
// scritto (bisogna prima crearlo lì per sapere dove punta), quindi è
// sempre un aggiornamento a parte, mai nel giro iniziale.
export async function setAppointmentAppleUrl(appointmentId, appleEventUrl) {
  const supabase = client();
  const { error } = await supabase
    .from("appointments")
    .update({ apple_event_url: appleEventUrl })
    .eq("user_id", USER_ID)
    .eq("id", appointmentId);
  if (error) throw new Error(`scrittura fallita su appointments: ${error.message}`);
}

// Stato vivo del micro-ponte Mac (battito ogni 60s e lettura da Home/Modalità Jarvis):
// legge/aggiorna solo profile.university invece dell'intero stato da 13 tabelle, risparmiando >98% di traffico Supabase.
export async function readMausbotStato() {
  const supabase = client();
  const { data, error } = await supabase
    .from("profile")
    .select("stato:university->mausbotStato")
    .eq("user_id", USER_ID)
    .maybeSingle();
  if (error) throw new Error(`lettura fallita su profile: ${error.message}`);
  return data?.stato && typeof data.stato === "object" ? data.stato : null;
}

export async function saveMausbotStato(patch) {
  const supabase = client();
  const { data, error: readError } = await supabase
    .from("profile")
    .select("university")
    .eq("user_id", USER_ID)
    .maybeSingle();
  if (readError) throw new Error(`lettura fallita su profile: ${readError.message}`);
  const uni = data?.university && typeof data.university === "object" ? data.university : {};
  const prev = uni.mausbotStato && typeof uni.mausbotStato === "object" ? uni.mausbotStato : {};
  const nextUni = { ...uni, mausbotStato: { ...prev, ...patch } };
  const { error: writeError } = await supabase
    .from("profile")
    .update({ university: nextUni })
    .eq("user_id", USER_ID);
  if (writeError) throw new Error(`scrittura fallita su profile: ${writeError.message}`);
}

export async function deleteTaskById(id) {
  const supabase = client();
  const { error } = await supabase.from("tasks").delete().eq("user_id", USER_ID).eq("id", id);
  if (error) throw new Error(`cancellazione fallita su tasks: ${error.message}`);
}

export async function completeTaskById(id) {
  const supabase = client();
  const { data, error } = await supabase
    .from("tasks")
    .update({ completed_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", USER_ID)
    .is("completed_at", null)
    .select("id,title")
    .maybeSingle();
  if (error) throw new Error(`completamento task fallito: ${error.message}`);
  return data || null;
}

export async function deleteAppointmentById(id) {
  const supabase = client();
  const { error } = await supabase.from("appointments").delete().eq("user_id", USER_ID).eq("id", id);
  if (error) throw new Error(`cancellazione fallita su appointments: ${error.message}`);
}

export async function deleteGoalById(id) {
  const supabase = client();
  const { error } = await supabase.from("goals").delete().eq("user_id", USER_ID).eq("id", id);
  if (error) throw new Error(`cancellazione fallita su goals: ${error.message}`);
}

// Lettura/scrittura leggera della sola colonna trips del profilo (per il controllo voli e check-in:
// evita di caricare tutte le 13 tabelle a ogni giro del cron).
export async function readTrips() {
  const supabase = client();
  const { data, error } = await supabase
    .from("profile")
    .select("trips")
    .eq("user_id", USER_ID)
    .maybeSingle();
  if (error) throw new Error(`lettura fallita su profile.trips: ${error.message}`);
  return Array.isArray(data?.trips) ? data.trips : [];
}

export async function updateTrips(trasforma) {
  const supabase = client();
  const { data, error: readError } = await supabase
    .from("profile")
    .select("trips")
    .eq("user_id", USER_ID)
    .maybeSingle();
  if (readError) throw new Error(`lettura fallita su profile.trips: ${readError.message}`);
  const correnti = Array.isArray(data?.trips) ? data.trips : [];
  const next = await trasforma(correnti);
  const { error: writeError } = await supabase
    .from("profile")
    .update({ trips: Array.isArray(next) ? next : correnti })
    .eq("user_id", USER_ID);
  if (writeError) throw new Error(`scrittura fallita su profile.trips: ${writeError.message}`);
  return Array.isArray(next) ? next : correnti;
}

// Un solo DELETE condizionale: se la sessione è cambiata o ha allegati, resta in agenda.
export async function annullaSessioneStudio(evento) {
  const { data, error } = await client().from("appointments").delete()
    .eq("user_id", USER_ID).eq("source", "studio-jarvis").eq("id", evento.id)
    .eq("created_at", evento.createdAt).eq("title", evento.title)
    .eq("start_at", evento.start).eq("end_at", evento.end)
    .eq("documents_count", 0).is("apple_event_url", null).select("id");
  if (error) throw new Error("Annullamento non riuscito");
  return data?.length === 1;
}

// Aggiorna soltanto l'orario, se la sessione è ancora quella vista nell'anteprima.
export async function spostaSessioneStudio(prima, dopo) {
  const { data, error } = await client().from("appointments")
    .update({ start_at: dopo.start, end_at: dopo.end })
    .eq("user_id", USER_ID).eq("source", "studio-jarvis").eq("id", prima.id)
    .eq("created_at", prima.createdAt).eq("title", prima.title)
    .eq("start_at", prima.start).eq("end_at", prima.end)
    .is("apple_event_url", null).select("id");
  conflittoStudio(error);
  if (error) throw new Error("Spostamento non riuscito");
  return data?.length === 1;
}

// Scritture mirate su singola tabella (goals / tasks): evitano il giro updateState() su 10 tabelle.
export async function addGoal({ id, section, text, done = false, targetAmount = null, startNetWorth = null }) {
  const supabase = client();
  const row = {
    id,
    user_id: USER_ID,
    section,
    text,
    done: Boolean(done),
    progress: null,
    target_amount: targetAmount,
    start_net_worth: startNetWorth,
  };
  const { data, error } = await supabase.from("goals").insert(row).select().single();
  if (error) throw new Error(`inserimento fallito su goals: ${error.message}`);
  return mapGoal(data);
}

export async function updateGoalById(id, patch) {
  const supabase = client();
  const row = {};
  if ("done" in patch) row.done = Boolean(patch.done);
  if ("text" in patch) row.text = patch.text;
  if ("progress" in patch) row.progress = patch.progress;
  if (!Object.keys(row).length) return null;
  const { data, error } = await supabase.from("goals").update(row).eq("id", id).eq("user_id", USER_ID).select().maybeSingle();
  if (error) throw new Error(`aggiornamento fallito su goals: ${error.message}`);
  return data ? mapGoal(data) : null;
}

export async function readTaskById(id) {
  const supabase = client();
  const { data, error } = await supabase.from("tasks").select("*").eq("id", id).eq("user_id", USER_ID).maybeSingle();
  if (error) throw new Error(`lettura fallita su tasks: ${error.message}`);
  return data ? mapTask(data) : null;
}

export async function maxPositionInFascia(fascia) {
  const supabase = client();
  const { data, error } = await supabase
    .from("tasks")
    .select("position")
    .eq("user_id", USER_ID)
    .eq("fascia", fascia)
    .is("completed_at", null)
    .order("position", { ascending: false })
    .limit(1);
  if (error) throw new Error(`lettura posizione fallita su tasks: ${error.message}`);
  return data?.length && Number.isFinite(data[0].position) ? data[0].position : -1;
}

export async function updateTaskById(id, patch) {
  const supabase = client();
  const row = {};
  for (const k of ["title", "note", "fascia", "temperatura", "persona", "tags", "position", "periodo", "progetto", "recurrence"]) {
    if (k in patch) row[k] = patch[k];
  }
  const { data, error } = await supabase.from("tasks").update(row).eq("id", id).eq("user_id", USER_ID).select().maybeSingle();
  if (error) throw new Error(`aggiornamento fallito su tasks: ${error.message}`);
  return data ? mapTask(data) : null;
}

export async function readTasksByIds(ids) {
  if (!Array.isArray(ids) || !ids.length) return [];
  const supabase = client();
  const { data, error } = await supabase.from("tasks").select("*").eq("user_id", USER_ID).in("id", ids);
  if (error) throw new Error(`lettura fallita su tasks: ${error.message}`);
  return (data || []).map(mapTask);
}

export async function readAppointmentById(id) {
  const supabase = client();
  const { data, error } = await supabase.from("appointments").select("*").eq("id", id).eq("user_id", USER_ID).maybeSingle();
  if (error) throw new Error(`lettura fallita su appointments: ${error.message}`);
  return data ? mapAppointment(data) : null;
}

export async function updateAppointmentById(id, patch) {
  const supabase = client();
  const row = {};
  if ("title" in patch) row.title = patch.title;
  if ("start" in patch) row.start_at = patch.start;
  if ("end" in patch) row.end_at = patch.end;
  if ("outdoor" in patch) row.outdoor = Boolean(patch.outdoor);
  const { data, error } = await supabase.from("appointments").update(row).eq("id", id).eq("user_id", USER_ID).select().maybeSingle();
  if (error) throw new Error(`aggiornamento fallito su appointments: ${error.message}`);
  return data ? mapAppointment(data) : null;
}

// Completamento atomico di un task: solo una richiesta concorrente può chiuderlo
// (impedisce doppie copie su task ricorrenti e doppie automazioni).
export async function completeTaskAtomic(id, completedAt) {
  const supabase = client();
  const { data, error } = await supabase
    .from("tasks")
    .update({ completed_at: completedAt })
    .eq("id", id)
    .eq("user_id", USER_ID)
    .is("completed_at", null)
    .select()
    .maybeSingle();
  if (error) throw new Error(`completamento fallito su tasks: ${error.message}`);
  return data ? mapTask(data) : null;
}

export async function minPositionInFascia(fascia) {
  const supabase = client();
  const { data, error } = await supabase
    .from("tasks")
    .select("position")
    .eq("user_id", USER_ID)
    .eq("fascia", fascia)
    .is("completed_at", null)
    .order("position", { ascending: true })
    .limit(1);
  if (error) throw new Error(`lettura posizione fallita su tasks: ${error.message}`);
  return data?.length && Number.isFinite(data[0].position) ? data[0].position : 1;
}

export async function insertTaskFull(t) {
  const supabase = client();
  const row = {
    id: t.id,
    user_id: USER_ID,
    title: t.title,
    note: t.note ?? "",
    fascia: t.fascia,
    temperatura: t.temperatura ?? "tiepido",
    persona: t.persona ?? null,
    tags: t.tags || [],
    position: t.position ?? 0,
    created_at: t.createdAt,
    completed_at: t.completedAt ?? null,
    periodo: t.periodo || null,
    progetto: t.progetto || null,
    recurrence: t.recurrence || null,
  };
  const { data, error } = await supabase.from("tasks").insert(row).select().single();
  if (error) throw new Error(`inserimento fallito su tasks: ${error.message}`);
  return mapTask(data);
}

export async function deleteOpenTaskAtomic(id) {
  const supabase = client();
  const { data, error } = await supabase
    .from("tasks")
    .delete()
    .eq("id", id)
    .eq("user_id", USER_ID)
    .is("completed_at", null)
    .select()
    .maybeSingle();
  if (error) throw new Error(`cancellazione fallita su tasks: ${error.message}`);
  return data ? mapTask(data) : null;
}

export async function addRegistryEntry({ id, type, detail, at }) {
  const supabase = client();
  const { error } = await supabase.from("registry").insert({
    id: id || crypto.randomUUID(),
    user_id: USER_ID,
    type,
    detail,
    at: at || new Date().toISOString(),
  });
  if (error) throw new Error(`inserimento fallito su registry: ${error.message}`);
}

// Lettura/aggiornamento mirato della sola colonna profile.university (evita 10 tabelle su /api/missioni).
export async function readUniversitaRaw() {
  const supabase = client();
  const { data, error } = await supabase.from("profile").select("university").eq("user_id", USER_ID).maybeSingle();
  if (error) throw new Error(`lettura fallita su profile.university: ${error.message}`);
  return data?.university || {};
}

export async function writeUniversitaRaw(university) {
  const supabase = client();
  const { error } = await supabase.from("profile").update({ university }).eq("user_id", USER_ID);
  if (error) throw new Error(`scrittura fallita su profile.university: ${error.message}`);
}
