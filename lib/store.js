import { getTodayKey, getDateKey } from "@/lib/date";
import { haFunzione } from "@/lib/app";
import { client, USER_ID } from "@/lib/storeParts/db";
import { DEFAULT_PROFILE, mapProfile, mapTask, mapCapture, mapMemory, mapRegistry, mapGoal, mapExpense, mapFinanceSnapshot, mapAppointment, ensureProfile } from "@/lib/storeParts/righe";
import { insertOnlyNew, syncRows } from "@/lib/storeParts/sync";
import { leggiTutto, esigi } from "@/lib/storeParts/letture";
import { tabelleDaSostituire, campiExtraProfilo } from "@/lib/storeParts/ripristino";
export * from "@/lib/storeParts/mirate";
export * from "@/lib/storeParts/notifiche";
export * from "@/lib/storeParts/operazioni";
export * from "@/lib/storeParts/mac";

// I gruppi di funzioni che stanno bene da soli vivono in lib/storeParts/ e
// si ri-esportano da qui: chi importa da "@/lib/store" non nota differenza.
export * from "@/lib/storeParts/tickets";
export * from "@/lib/storeParts/sicurezza";
export * from "@/lib/storeParts/collegamenti";
export * from "@/lib/storeParts/incarichi";
export * from "@/lib/storeParts/registro";
export * from "@/lib/storeParts/indiceRicerca";
export * from "@/lib/storeParts/tetti";
export * from "@/lib/storeParts/banca";
export * from "@/lib/storeParts/backupAuto";

// Unico punto di accesso ai dati, sopra Supabase (Parte 3 / A7 del Percorso
// Completo). Le funzioni hanno le stesse firme della versione su file del
// Percorso Locale — readState, updateState, readDailyLog(s), updateDailyLog
// — così le rotte API non hanno dovuto cambiare logica: solo aggiungere
// "await", perché qui sotto ci sono query vere invece di un file.
//
// Il modulo viene importato solo da codice server (le rotte API): usa la
// chiave di servizio, che non deve mai finire in un componente client.


// Legge lo stato intero, riassemblato dalle tabelle in un unico oggetto —
// la stessa forma che il Percorso Locale otteneva leggendo un file solo.
// Usata da chi scrive (deve confrontare tutto per fare il diff) e dalle
// schermate che mostrano più tabelle insieme (es. Review). Le schede che
// leggono una tabella sola usano le letture mirate qui sopra.
const RECENT_CAPTURES = 100;
const RECENT_MEMORY = 300;

// Finestre di lettura per updateState: quello che serve a un aggiornamento
// (una spunta, una spesa, una cattura) sta negli ultimi mesi — i log di
// un anno fa, le istantanee finanziarie del 2024 e le spese vecchie non
// cambiano mai da qui. Le scritture restano sicure: i log si aggiornano
// per data e non si cancellano; le istantanee sono a sola aggiunta; le
// spese (syncRows) si cancellano solo tra gli id letti, mai fuori dalla
// finestra. Chi ha bisogno di tutto (ricerca, backup) legge le tabelle
// direttamente.
const STATE_LOGS_DAYS = 120;
const STATE_EXPENSES_DAYS = 365;
const STATE_SNAPSHOTS = 60;

// `recall`: catture e memoria (le 400 righe più pesanti, 60 KB) servono
// solo a chi risponde alle domande (lib/memory.js) — un aggiornamento le
// legge per niente. Senza, si legge solo la coda minima che basta a
// persistState per riconoscere le righe nuove (insertOnlyNew confronta
// gli id: una riga aggiunta non è mai tra quelle lette, quindi viene
// inserita comunque).
// `full`: nessuna finestra, tutto (per il backup scaricabile e basta).
// Le ultime `quante` righe di una tabella già ordinata; per il backup completo (oltre 1000) a pagine.
const ultime = (creaQuery, quante) => (quante > 1000 ? leggiTutto(creaQuery) : creaQuery().limit(quante));

export async function readState({ recall = false, full = false } = {}) {
  const supabase = client();
  const since = (days) => {
    const d = new Date();
    d.setDate(d.getDate() - days);
    return d;
  };
  const mie = (tabella, colonne = "*") => supabase.from(tabella).select(colonne).eq("user_id", USER_ID);
  const logsFrom = full ? "1900-01-01" : getDateKey(since(STATE_LOGS_DAYS));
  const expensesFrom = full ? "1970-01-01T00:00:00.000Z" : since(STATE_EXPENSES_DAYS).toISOString();
  const snapshotsLimit = full ? 100000 : STATE_SNAPSHOTS;
  const registryLimit = full ? 100000 : 20;
  const capturesLimit = full ? 100000 : recall ? RECENT_CAPTURES : 1;
  const memoryLimit = full ? 100000 : recall ? RECENT_MEMORY : 1;

  const [
    profileRow,
    tasksRes,
    capturesRes,
    memoryRes,
    registryRes,
    dailyLogsRes,
    goalsRes,
    expensesRes,
    financeRes,
    appointmentsRes,
  ] = await Promise.all([
    ensureProfile(supabase),
    // tasks e spese a pagine (leggiTutto): il database ne dà al massimo 1000 per volta.
    leggiTutto(() => mie("tasks").order("id")),
    // Le quattro tabelle qui sotto sono ordinate esplicitamente perché chi
    // legge si fida della coda: lib/memory.js prende .slice(-80) di catture
    // e .slice(-300) di memoria come "le più recenti", e /api/finance legge
    // snapshots[length - 1] come patrimonio attuale. Senza un .order() il
    // database può restituire le righe in qualunque ordine — oggi risponde
    // in ordine di inserimento, ma è un dettaglio dell'implementazione, non
    // una garanzia, e cambia appena una riga viene aggiornata. Il giorno che
    // cambia, la coda smette di essere la più recente e nessuno se ne
    // accorge: il modello riceve catture a caso e il patrimonio mostrato è
    // un'istantanea vecchia, senza nessun errore da nessuna parte.
    // Solo le più recenti, non tutte: lib/memory.js prende .slice(-80) e
    // .slice(-300), le scritture (insertOnlyNew) riconoscono le nuove per
    // id, e nessun altro le legge da qui. Caricarle tutte a ogni
    // updateState era traffico che cresceva di una riga a ogni cattura,
    // per sempre. Dal database in ordine decrescente (per prendere la
    // coda), poi rigirate: chi legge si aspetta ancora dalla più vecchia
    // alla più recente.
    ultime(() => mie("captures").order("created_at", { ascending: false }), capturesLimit),
    ultime(() => mie("memory", "id,text,source,created_at").order("created_at", { ascending: false }), memoryLimit),
    ultime(() => mie("registry", "id,user_id,type,detail,at").order("at", { ascending: false }), registryLimit),
    leggiTutto(() => mie("daily_logs").gte("date", logsFrom).order("date")),
    mie("goals"),
    leggiTutto(() => mie("expenses").gte("created_at", expensesFrom).order("created_at", { ascending: true }).order("id")),
    ultime(() => mie("finance_snapshots").order("extracted_at", { ascending: false }), snapshotsLimit),
    // Senza "documents": le foto dei biglietti (base64, megabyte) stanno
    // in quella colonna e ogni updateState — una spunta nella lista della
    // spesa, un giorno di palestra — le scaricava tutte per poi non
    // toccarle. Misurato: 3 appuntamenti = 1,9 MB letti per cambiare un
    // campo, cioè la banda del piano gratuito bruciata a vuoto. Chi ha
    // bisogno dei documenti (briefing, calendario) usa readAppointments().
    leggiTutto(() => mie("appointments", "id,user_id,title,start_at,end_at,source,created_at,apple_event_url,outdoor").order("id")),
  ]);

  const dailyLogs = {};
  for (const row of esigi(dailyLogsRes, "daily_logs")) {
    dailyLogs[row.date] = { habits: row.habits || {}, meals: row.meals || [], health: row.health || {}, medicines: row.medicines || {} };
  }

  const goalRows = esigi(goalsRes, "goals");

  return {
    profile: mapProfile(profileRow),
    goals: {
      week: goalRows.filter((g) => g.section === "week").map(mapGoal),
      month: goalRows.filter((g) => g.section === "month").map(mapGoal),
    },
    tasks: esigi(tasksRes, "tasks").map(mapTask),
    captures: esigi(capturesRes, "captures").map(mapCapture).reverse(),
    memory: esigi(memoryRes, "memory").map(mapMemory).reverse(),
    registry: esigi(registryRes, "registry").map(mapRegistry).reverse(),
    dailyLogs,
    // Dal database in ordine decrescente (per prendere le ultime), poi
    // rigirate: chi legge si aspetta la più recente in coda.
    finance: { snapshots: esigi(financeRes, "finance_snapshots").map(mapFinanceSnapshot).reverse() },
    expenses: esigi(expensesRes, "expenses").map(mapExpense),
    appointments: esigi(appointmentsRes, "appointments").map(mapAppointment),
  };
}

// ---------- scrittura ----------
// Le tabelle "di log" (catture, memoria, registro, istantanee finanziarie)
// non vengono mai modificate o cancellate dall'app: si inseriscono solo le
// righe nuove, confrontando gli id con lo stato letto prima dell'update.
// Questo evita, tra l'altro, di perdere l'embedding calcolato sulla memoria
// — una sostituzione totale della tabella lo cancellerebbe ogni volta.
// Le tabelle "mutabili" (task, debiti, spese, obiettivi, persone) si
// sincronizzano per intero: a questo volume di dati personali è più
// semplice e più difficile da rompere di un diff riga per riga.
// Appuntamenti e movimenti di debito stanno nel mezzo: crescono per
// aggiunta come le tabelle di log, ma l'utente deve poterli cancellare uno
// per uno (un appuntamento sbagliato, un movimento da annullare) — usano
// syncRows, che inserisce le righe nuove e cancella quelle sparite dallo
// stato senza toccare le altre.

async function persistState(prev, next) {
  const supabase = client();

  // Scriveva sempre l'intero profilo, a ogni updateState — anche per una
  // modifica che non lo riguardava affatto. Due chiamate quasi simultanee
  // che toccano campi diversi (una il profilo, una no) finivano per far
  // vincere l'ultima su TUTTI i campi, riportando indietro quelli letti
  // per primi. Come syncRows: si scrive solo se e cosa è davvero cambiato.
  if (next.profile !== prev.profile) {
    const p = next.profile;
    const q = prev.profile || {};
    const fields = {
      name: [p.name, q.name],
      role: [p.role, q.role],
      city: [p.city, q.city],
      focus: [p.focus, q.focus],
      habits: [p.habits, q.habits],
      calorie_goal: [p.calorieGoal, q.calorieGoal],
      watchlist: [p.watchlist, q.watchlist],
      favorite_team: [p.favoriteTeam, q.favoriteTeam],
      favorite_f1_team: [p.favoriteF1Team, q.favoriteF1Team],
      morning_briefing_enabled: [p.morningBriefingEnabled !== false, q.morningBriefingEnabled !== false],
      weight_reminder_enabled: [p.weightReminderEnabled !== false, q.weightReminderEnabled !== false],
      medicine_reminders_enabled: [p.medicineRemindersEnabled !== false, q.medicineRemindersEnabled !== false],
      meal_reminders_enabled: [p.mealRemindersEnabled !== false, q.mealRemindersEnabled !== false],
      weekly_summary_enabled: [p.weeklySummaryEnabled !== false, q.weeklySummaryEnabled !== false],
      gym_schedule: [p.gymSchedule, q.gymSchedule],
      diet_plan: [p.dietPlan, q.dietPlan],
      shopping_list: [p.shoppingList, q.shoppingList],
      vacation_mode: [p.vacationMode === true, q.vacationMode === true],
      vacation_until: [p.vacationUntil || null, q.vacationUntil || null],
      phone: [p.phone || null, q.phone || null],
      email: [p.email || null, q.email || null],
      ticket_alerts_enabled: [p.ticketAlertsEnabled === true, q.ticketAlertsEnabled === true],
      ...(haFunzione("libero") ? { libero_alerts_enabled: [p.liberoAlertsEnabled === true, q.liberoAlertsEnabled === true] } : {}),
      ticket_alerts_query: [p.ticketAlertsQuery || null, q.ticketAlertsQuery || null],
      ticket_watchlist: [p.ticketWatchlist || [], q.ticketWatchlist || []],
      expense_budgets: [p.expenseBudgets || {}, q.expenseBudgets || {}],
      weight_goal: [p.weightGoal || null, q.weightGoal || null],
      expense_rules: [p.expenseRules || [], q.expenseRules || []],
      automation_rules: [p.automationRules || [], q.automationRules || []],
      saved_recipes: [p.savedRecipes || [], q.savedRecipes || []],
      catchphrase: [p.catchphrase || "", q.catchphrase || ""],
      university: [p.university || null, q.university || null],
      reading: [p.reading || [], q.reading || []],
      trips: [p.trips || [], q.trips || []],
    };
    const patch = {};
    for (const [column, [next_, prev_]] of Object.entries(fields)) {
      if (next_ !== prev_) patch[column] = next_;
    }
    if (Object.keys(patch).length > 0) {
      const { error: profileErr } = await supabase.from("profile").update(patch).eq("user_id", USER_ID);
      if (profileErr) throw new Error(`scrittura fallita su profile: ${profileErr.message}`);
    }
  }

  await Promise.all([
    insertOnlyNew(supabase, "captures", prev.captures, next.captures, (c) => ({
      id: c.id,
      user_id: USER_ID,
      text: c.testo,
      destination: c.destinazione,
      urgency: c.urgenza,
      via: c.via,
      created_at: c.createdAt,
    })),
    insertOnlyNew(supabase, "memory", prev.memory, next.memory, (m) => ({
      id: m.id,
      user_id: USER_ID,
      text: m.text,
      source: m.source,
      created_at: m.createdAt,
    })),
    insertOnlyNew(supabase, "registry", prev.registry, next.registry, (r) => ({
      id: r.id,
      user_id: USER_ID,
      type: r.type,
      detail: r.detail,
      at: r.at,
    })),
    syncRows(supabase, "appointments", prev.appointments || [], next.appointments || [], (a) => ({
      id: a.id,
      user_id: USER_ID,
      title: a.title,
      start_at: a.start,
      end_at: a.end,
      source: a.source,
      created_at: a.createdAt,
      outdoor: a.outdoor || false,
      // Mai "documents" da qui: lo stato li ha vuoti apposta (vedi
      // readState) e riscriverli cancellerebbe i biglietti. Li scrive solo
      // addAppointmentDocument; una riga nuova parte dal default '[]'.
      apple_event_url: a.appleEventUrl || null,
    })),
    insertOnlyNew(supabase, "finance_snapshots", prev.finance?.snapshots || [], next.finance?.snapshots || [], (s) => ({
      id: s.id,
      user_id: USER_ID,
      net_worth: s.netWorth,
      currency: s.currency,
      reference_date: s.referenceDate,
      categories: s.categories,
      note: s.note,
      source: s.source,
      extracted_at: s.extractedAt,
    })),
    syncRows(supabase, "tasks", prev.tasks, next.tasks, (t) => ({
      id: t.id,
      user_id: USER_ID,
      title: t.title,
      note: t.note,
      fascia: t.fascia,
      temperatura: t.temperatura,
      persona: t.persona,
      tags: t.tags,
      position: t.position,
      created_at: t.createdAt,
      completed_at: t.completedAt,
      periodo: t.periodo || null,
      progetto: t.progetto || null,
      recurrence: t.recurrence || null,
    })),
    syncRows(supabase, "expenses", prev.expenses, next.expenses, (e) => ({
      id: e.id,
      user_id: USER_ID,
      description: e.description,
      amount: e.amount,
      created_at: e.createdAt,
      source: e.source,
      warranty_until: e.warrantyUntil || null,
      payment_method: e.paymentMethod || null,
      affects_net_worth: e.affectsNetWorth !== false,
      ...(haFunzione("entrate") ? { kind: e.kind === "entrata" ? "entrata" : "uscita" } : {}),
    })),
    (() => {
      // Il tag di sezione si calcola a parte invece di avvolgere ogni
      // obiettivo in un oggetto nuovo — syncRows riconosce le righe
      // davvero cambiate per riferimento, e un wrapper fresco su OGNI
      // riga (anche quelle intatte) vanificherebbe proprio quel
      // controllo, facendole riscrivere tutte a ogni giro.
      const sectionById = new Map();
      for (const g of next.goals.week) sectionById.set(g.id, "week");
      for (const g of next.goals.month) sectionById.set(g.id, "month");
      return syncRows(
        supabase,
        "goals",
        [...prev.goals.week, ...prev.goals.month],
        [...next.goals.week, ...next.goals.month],
        (g) => ({
          id: g.id,
          user_id: USER_ID,
          section: sectionById.get(g.id),
          text: g.text,
          done: g.done,
          progress: g.progress,
          target_amount: g.targetAmount ?? null,
          start_net_worth: g.startNetWorth ?? null,
        })
      );
    })(),
  ]);

  // I log giornalieri si aggiornano per data — non si cancellano mai da
  // soli. Prima qui si riscrivevano TUTTI i giorni con tutte e quattro
  // le colonne, a ogni updateState (una spunta nella lista, un'impostazione,
  // una cattura): con i valori letti all'inizio del giro. Un tocco su
  // un'abitudine arrivato nel frattempo (updateDailyLog, mirato) veniva
  // sovrascritto dalla copia vecchia — lo stesso difetto già chiuso in
  // updateDailyLog, aperto da quest'altra porta. Ora solo i giorni davvero
  // toccati, e di quelli solo le colonne cambiate: chi modifica un giorno
  // fa `{ ...log, meals: [...] }`, quindi le colonne non toccate sono lo
  // stesso oggetto letto e il confronto per riferimento basta.
  const prevLogs = prev.dailyLogs || {};
  const rows = [];
  for (const [date, log] of Object.entries(next.dailyLogs || {})) {
    const before = prevLogs[date];
    if (before === log) continue;
    // Giorno nuovo per questo giro: solo le colonne con qualcosa dentro —
    // le vuote sono già il default sul database, e scriverle potrebbe
    // coprire una riga creata un istante prima da un'altra strada.
    const changed = (key, empty) => (before ? log[key] !== before[key] : !empty(log[key]));
    const noKeys = (v) => !v || Object.keys(v).length === 0;
    const noItems = (v) => !v || v.length === 0;
    const row = { date, user_id: USER_ID };
    if (changed("habits", noKeys)) row.habits = log.habits || {};
    if (changed("meals", noItems)) row.meals = log.meals || [];
    if (changed("health", noKeys)) row.health = log.health || {};
    if (changed("medicines", noKeys)) row.medicines = log.medicines || {};
    if (Object.keys(row).length > 2) rows.push(row);
  }
  // Un upsert a più righe vuole le stesse colonne su tutte: una riga per
  // volta, sono al più un paio per giro.
  for (const row of rows) {
    const { error } = await supabase.from("daily_logs").upsert(row, { onConflict: "date,user_id" });
    if (error) throw new Error(`scrittura fallita su daily_logs: ${error.message}`);
  }
}

// Applica una variazione di patrimonio (positiva o negativa) all'ultima
// istantanea nota, aggiungendone una nuova — mai modificando o cancellando
// quelle vecchie, stessa regola d'oro delle altre tabelle di log. Usata
// quando una spesa (aggiunta, corretta, tolta) deve muovere anche il Polso
// finanziario, non solo il registro delle spese: sono collegati, un conto
// che si assottiglia quando spendi. Se non c'è ancora nessuna istantanea
// da cui partire, non c'è niente di sensato da scrivere qui — si esce senza
// toccare lo stato.
// Arrotonda ai centesimi — ogni istantanea si costruisce sommando un delta
// a quella precedente (mai da un ricalcolo pulito, a differenza del totale
// spese), quindi senza questo l'errore in virgola mobile di somme ripetute
// si accumulerebbe per sempre nel registro invece di restare sotto il
// centesimo a ogni passo.
function round2(n) {
  return Math.round(n * 100) / 100;
}

// Come applyNetWorthDelta, ma per i debiti/crediti invece delle spese: un
// incremento o un annullamento in Debiti e crediti (applyDebtIncrement,
// sotto) muoveva il saldo di quella persona ma non il Polso finanziario —
// le spese aggiustano subito il patrimonio quando cambiano, i debiti no,
// un'incoerenza tra due eventi dello stesso tipo (soldi che si muovono).
// Sposta solo il numero (netWorth), non tocca "categories": la casella
// Debiti in Finanze ora mostra già ogni persona per nome, in diretta,
// leggendo Debiti e crediti — un'altra voce sintetica qui accanto
// ("Crediti/debiti personali", un totale parziale a partire da quando è
// nata questa funzione, non il saldo vero di nessuno) sembrava un debito
// comparso dal nulla invece di essere la somma di quelli già visibili.
export function applyDebtNetWorthDelta(state, delta) {
  const snapshots = state.finance?.snapshots || [];
  if (snapshots.length === 0 || !delta) return state;

  const latest = snapshots.reduce((a, b) => (a.extractedAt > b.extractedAt ? a : b));
  const netWorthDelta = round2(delta);
  const snapshot = {
    id: crypto.randomUUID(),
    extractedAt: new Date().toISOString(),
    netWorth: round2(latest.netWorth + netWorthDelta),
    currency: latest.currency,
    referenceDate: null,
    categories: (latest.categories || []).map((c) => ({ ...c })),
    note: "Aggiornamento automatico da Debiti e crediti",
    source: "debiti",
  };

  return { ...state, finance: { snapshots: [...snapshots, snapshot] } };
}

export function applyNetWorthDelta(state, delta, note, source = "spesa") {
  const snapshots = state.finance?.snapshots || [];
  if (snapshots.length === 0 || !delta) return state;

  const latest = snapshots.reduce((a, b) => (a.extractedAt > b.extractedAt ? a : b));
  const categories = (latest.categories || []).map((c) => ({ ...c }));
  const liquidIdx = categories.findIndex((c) => c.type === "liquidita");
  if (liquidIdx !== -1) categories[liquidIdx] = { ...categories[liquidIdx], value: round2(categories[liquidIdx].value + delta) };

  const snapshot = {
    id: crypto.randomUUID(),
    extractedAt: new Date().toISOString(),
    netWorth: round2(latest.netWorth + delta),
    currency: latest.currency,
    referenceDate: null,
    categories,
    note,
    source,
  };

  return { ...state, finance: { snapshots: [...snapshots, snapshot] } };
}

// Il saldo vero del conto (letto dalla banca) al posto del valore scritto a
// mano: aggiorna la riga di liquidità con quel nome (o la crea) e sposta il
// patrimonio della differenza. Una nuova istantanea, come ogni altro
// aggiornamento automatico — lo storico non viene toccato.
export function applyBankBalance(state, name, value, note = "Saldo letto dalla banca") {
  const snapshots = state.finance?.snapshots || [];
  if (snapshots.length === 0 || !Number.isFinite(value)) return state;
  const latest = snapshots.reduce((a, b) => (a.extractedAt > b.extractedAt ? a : b));
  const categories = (latest.categories || []).map((c) => ({ ...c }));
  const idx = categories.findIndex((c) => c.type === "liquidita" && String(c.name).trim().toLowerCase() === String(name).trim().toLowerCase());
  const previous = idx === -1 ? 0 : Number(categories[idx].value) || 0;
  const delta = round2(value - previous);
  if (idx !== -1 && delta === 0) return state;
  if (idx === -1) categories.push({ name, type: "liquidita", value: round2(value) });
  else categories[idx] = { ...categories[idx], value: round2(value) };
  const snapshot = {
    id: crypto.randomUUID(),
    extractedAt: new Date().toISOString(),
    netWorth: round2(latest.netWorth + delta),
    currency: latest.currency,
    referenceDate: null,
    categories,
    note,
    source: "banca",
  };
  return { ...state, finance: { snapshots: [...snapshots, snapshot] } };
}

// Il mese di riferimento della carta ("2026-09") — quando cambia rispetto
// all'ultimo movimento noto, il valore corrente va in storico e la carta
// riparte da zero. Sempre da getTodayKey() (mai new Date() direttamente),
// stessa regola di tutto il resto dell'app.
function currentMonthKey() {
  return getTodayKey().slice(0, 7);
}

// Quanti mesi di storico tenere — un anno pieno basta per la media annua
// richiesta, oltre non serve a questa vista (non è un registro contabile).
const EXCLUDED_CARD_HISTORY_MONTHS = 12;

// Una spesa pagata con una carta "escluso" (es. "carta di credito papà o
// mamma") non è mai stata cassa dell'utente — applyNetWorthDelta la
// sottrarrebbe dalla liquidità, come se i suoi soldi si fossero
// assottigliati, il che è falso. Questa invece sottrae dalla carta stessa
// (la riga "escluso" nell'istantanea), non tocca il patrimonio (già
// escluso dal totale, per definizione) e non aggiunge una voce al
// registro Spese — l'utente vuole vedere il movimento sulla carta, non
// una spesa personale duplicata altrove. Funziona solo se c'è ESATTAMENTE
// una riga "escluso": con zero o più di una non c'è modo di sapere quale
// intendesse senza indovinare, meglio lasciare che il chiamante ricada sul
// comportamento normale (una spesa "solo resoconto") piuttosto che
// aggiornare la carta sbagliata.
//
// La carta si azzera da sola a ogni nuovo mese: il primo movimento del
// mese nuovo trova monthKey diverso da quello salvato, sposta il valore
// del mese appena chiuso in "history" (più vecchio in fondo, un tetto di
// EXCLUDED_CARD_HISTORY_MONTHS voci) e riparte da zero prima di applicare
// il delta di questo movimento — non un cambio silenzioso, il mese
// appena finito resta consultabile nel pannello storico della scheda.
export function applyExcludedCardDelta(state, delta) {
  const snapshots = state.finance?.snapshots || [];
  if (snapshots.length === 0 || !delta) return null;

  const latest = snapshots.reduce((a, b) => (a.extractedAt > b.extractedAt ? a : b));
  const categories = (latest.categories || []).map((c) => ({ ...c }));
  const excludedIdxs = categories.reduce((acc, c, i) => (c.type === "escluso" ? [...acc, i] : acc), []);
  if (excludedIdxs.length !== 1) return null;

  const idx = excludedIdxs[0];
  const card = categories[idx];
  const nowMonth = currentMonthKey();
  // Senza monthKey (la carta esisteva già prima di questa funzione) si
  // parte da qui, senza inventare uno storico per mesi mai tracciati.
  const isNewMonth = card.monthKey && card.monthKey !== nowMonth;
  const history = isNewMonth
    ? [{ month: card.monthKey, value: card.value }, ...(card.history || [])].slice(0, EXCLUDED_CARD_HISTORY_MONTHS)
    : card.history || [];
  const baseValue = isNewMonth ? 0 : card.value;

  categories[idx] = { ...card, value: round2(baseValue - delta), monthKey: nowMonth, history };

  const snapshot = {
    id: crypto.randomUUID(),
    extractedAt: new Date().toISOString(),
    netWorth: latest.netWorth,
    currency: latest.currency,
    referenceDate: null,
    categories,
    note: `Spesa su ${categories[idx].name}`,
    source: "cattura",
  };

  return { ...state, finance: { snapshots: [...snapshots, snapshot] } };
}

// Legge, applica una funzione di trasformazione, scrive.
export async function updateState(updater) {
  const state = await readState();
  const next = updater(state);
  await persistState(state, next);
  return next;
}

// Riporta lo stato a un backup scaricato in precedenza (⬇ Scarica backup
// in Impostazioni): cancella ogni riga dell'utente — stesse tabelle di
// resetState() qui sotto — e la ricostruisce da quello che il backup
// contiene. È la sola scrittura di questo file che non passa da
// updateState()/persistState() (quel giro confronta "cosa è cambiato" con
// lo stato attuale; qui lo stato attuale non conta, si sovrascrive tutto
// col backup). Chiamata solo dalla rotta POST /api/backup/restore, dopo
// che l'interfaccia ha già chiesto conferma — questa funzione stessa non
// chiede nulla, si fida di chi la chiama.
//
// Le righe si inseriscono con lo stesso id che avevano nel backup (non un
// id nuovo): un appuntamento o una nota restano la stessa entità di prima,
// così un link o un riferimento salvato altrove (un allegato Telegram,
// per dire) continua a puntare al posto giusto.
export async function restoreState(backup) {
  if (!backup || typeof backup !== "object") throw new Error("backup non valido");
  const tables = tabelleDaSostituire(backup);   // rifiuta un file sbagliato prima di cancellare
  const supabase = client();
  const cancellate = await Promise.all(tables.map((t) => supabase.from(t).delete().eq("user_id", USER_ID)));
  cancellate.forEach((r, i) => {
    if (r.error) throw new Error(`ripristino fermato, cancellazione fallita su ${tables[i]}: ${r.error.message}`);
  });

  // Solo i campi che il backup porta davvero (mapProfile non espone il
  // token Google, solo un booleano derivato) — restore non deve MAI
  // toccare google_refresh_token/google_connected_email, altrimenti un
  // ripristino da un backup vecchio scollegherebbe Gmail senza che
  // l'utente lo chieda. Stessa lista di persistState, senza le due colonne
  // Google.
  const p = backup.profile || {};
  const profilePatch = {
    name: p.name ?? DEFAULT_PROFILE.name,
    role: p.role ?? "",
    city: p.city ?? "",
    focus: p.focus ?? "",
    habits: p.habits || DEFAULT_PROFILE.habits,
    calorie_goal: p.calorieGoal ?? DEFAULT_PROFILE.calorieGoal,
    watchlist: p.watchlist || [],
    favorite_team: p.favoriteTeam || null,
    favorite_f1_team: p.favoriteF1Team || null,
    morning_briefing_enabled: p.morningBriefingEnabled !== false,
    weight_reminder_enabled: p.weightReminderEnabled !== false,
    medicine_reminders_enabled: p.medicineRemindersEnabled !== false,
    meal_reminders_enabled: p.mealRemindersEnabled !== false,
    weekly_summary_enabled: p.weeklySummaryEnabled !== false,
    gym_schedule: p.gymSchedule || {},
    diet_plan: p.dietPlan || null,
    shopping_list: p.shoppingList || [],
    vacation_mode: p.vacationMode === true,
    vacation_until: p.vacationUntil || null,
    phone: p.phone || null,
    email: p.email || null,
    ticket_alerts_enabled: p.ticketAlertsEnabled === true,
    ...(haFunzione("libero") ? { libero_alerts_enabled: p.liberoAlertsEnabled === true } : {}),
    ticket_alerts_query: p.ticketAlertsQuery || null,
    ticket_watchlist: p.ticketWatchlist || [],
    expense_budgets: p.expenseBudgets || {},
    saved_recipes: p.savedRecipes || [],
    catchphrase: p.catchphrase || "",
    university: p.university || null,
    reading: p.reading || [],
    trips: p.trips || [],
    ...campiExtraProfilo(p),
  };
  const { error: profileErr } = await supabase.from("profile").update(profilePatch).eq("user_id", USER_ID);
  if (profileErr) throw new Error(`ripristino fallito su profile: ${profileErr.message}`);

  const dailyLogRows = Object.entries(backup.dailyLogs || {}).map(([date, log]) => ({
    date,
    user_id: USER_ID,
    habits: log.habits || {},
    meals: log.meals || [],
    health: log.health || {},
    medicines: log.medicines || {},
  }));
  const goalRows = [
    ...(backup.goals?.week || []).map((g) => ({ ...g, section: "week" })),
    ...(backup.goals?.month || []).map((g) => ({ ...g, section: "month" })),
  ];

  const inserts = [
    ["tasks", (backup.tasks || []).map((t) => ({
      id: t.id, user_id: USER_ID, title: t.title, note: t.note, fascia: t.fascia, temperatura: t.temperatura,
      persona: t.persona, tags: t.tags || [], position: t.position, created_at: t.createdAt, completed_at: t.completedAt,
      periodo: t.periodo || null, progetto: t.progetto || null, recurrence: t.recurrence || null,
    }))],
    ["people", (backup.people || []).map((pe) => ({ id: pe.id, user_id: USER_ID, name: pe.name, birthday: pe.birthday, phone: pe.phone }))],
    ["captures", (backup.captures || []).map((c) => ({
      id: c.id, user_id: USER_ID, text: c.testo, destination: c.destinazione, urgency: c.urgenza, via: c.via, created_at: c.createdAt,
    }))],
    ["memory", (backup.memory || []).map((m) => ({ id: m.id, user_id: USER_ID, text: m.text, source: m.source, created_at: m.createdAt }))],
    ["registry", (backup.registry || []).map((r) => ({ id: r.id, user_id: USER_ID, type: r.type, detail: r.detail, at: r.at }))],
    ["daily_logs", dailyLogRows],
    ["goals", goalRows.map((g) => ({
      id: g.id, user_id: USER_ID, section: g.section, text: g.text, done: g.done, progress: g.progress,
      target_amount: g.targetAmount, start_net_worth: g.startNetWorth,
    }))],
    // persona_key è una colonna generata (migration 032) — non si scrive,
    // si ricalcola da sola dal valore di "persona".
    ["debts", (backup.debts || []).map((d) => ({ id: d.id, user_id: USER_ID, persona: d.persona, saldo: d.saldo, updated_at: d.updatedAt }))],
    ["debt_movements", (backup.debtMovements || []).map((m) => ({
      id: m.id, user_id: USER_ID, persona: m.persona, delta: m.delta, saldo_dopo: m.saldoDopo, testo: m.testo, via: m.via, created_at: m.createdAt,
    }))],
    ["expenses", (backup.expenses || []).map((e) => ({
      id: e.id, user_id: USER_ID, description: e.description, amount: e.amount, created_at: e.createdAt, source: e.source,
      warranty_until: e.warrantyUntil || null, payment_method: e.paymentMethod || null, affects_net_worth: e.affectsNetWorth !== false,
      ...(haFunzione("entrate") ? { kind: e.kind === "entrata" ? "entrata" : "uscita" } : {}),
    }))],
    ["finance_snapshots", (backup.finance?.snapshots || []).map((snap) => ({
      id: snap.id, user_id: USER_ID, net_worth: snap.netWorth, currency: snap.currency, reference_date: snap.referenceDate,
      categories: snap.categories || [], note: snap.note || "", source: snap.source, extracted_at: snap.extractedAt,
    }))],
    ["appointments", (backup.appointments || []).map((a) => ({
      id: a.id, user_id: USER_ID, title: a.title, start_at: a.start, end_at: a.end, source: a.source, created_at: a.createdAt,
      documents: a.documents || [], apple_event_url: a.appleEventUrl || null, outdoor: a.outdoor || false,
    }))],
    ["assignments", (backup.assignments || []).map((x) => ({
      id: x.id, user_id: USER_ID, kind: x.kind, title: x.title, params: x.params || {}, status: x.status, result: x.result || null,
      created_at: x.createdAt, last_checked_at: x.lastCheckedAt, completed_at: x.completedAt,
    }))],
  ];

  const counts = {};
  for (const [table, rows] of inserts) {
    counts[table] = rows.length;
    if (rows.length === 0) continue;
    // A blocchi da 500: un backup con anni di catture o spese supera
    // facilmente il limite di una singola insert su Supabase.
    for (let i = 0; i < rows.length; i += 500) {
      const chunk = rows.slice(i, i + 500);
      const { error } = await supabase.from(table).insert(chunk);
      if (error) throw new Error(`ripristino fallito su ${table}: ${error.message}`);
    }
  }
  return counts;
}

// Riporta tutto alle condizioni iniziali: cancella ogni riga dell'utente e
// ricrea il profilo di partenza. Non è collegato a nessuna rotta — è
// un'utilità da lanciare a mano, come il "cancella il file" del Locale.
export async function resetState() {
  const supabase = client();
  const tables = ["tasks", "people", "captures", "memory", "registry", "daily_logs", "goals", "debts", "debt_movements", "expenses", "finance_snapshots", "appointments", "assignments"];
  await Promise.all(tables.map((t) => supabase.from(t).delete().eq("user_id", USER_ID)));
  await supabase
    .from("profile")
    .update({ name: DEFAULT_PROFILE.name, role: "", city: "", focus: "", habits: DEFAULT_PROFILE.habits, calorie_goal: DEFAULT_PROFILE.calorieGoal })
    .eq("user_id", USER_ID);
  return readState();
}

// Incrementa il saldo di una persona e registra il movimento in un colpo
// solo, via una funzione Postgres (migration 006) — non il giro
// readState()/updateState()/persistState(). Quel giro leggeva il saldo,
// lo sommava in JS, poi riscriveva tutto lo stato: due catture quasi
// simultanee per la stessa persona correvano in parallelo e la seconda
// perdeva l'effetto della prima. Qui l'incremento lo fa il database, che
// si serializza da sé anche sotto richieste concorrenti.
export async function applyDebtIncrement({ persona, delta, testo, via }) {
  const supabase = client();
  const now = new Date().toISOString();
  const movementId = crypto.randomUUID();
  const { data, error } = await supabase.rpc("increment_debt_balance", {
    p_user_id: USER_ID,
    p_persona: persona,
    p_delta: delta,
    p_now: now,
    p_movement_id: movementId,
    p_testo: testo ?? null,
    p_via: via,
  });
  if (error) throw new Error(`aggiornamento fallito su debts: ${error.message}`);
  const row = Array.isArray(data) ? data[0] : data;
  // Il saldo del debito è già al sicuro (RPC atomica sopra) — questo passo
  // in più aggiorna anche il Polso finanziario, sul giro read-modify-write
  // normale (updateState). Un rischio di corsa qui esiste (due chiamate
  // quasi simultanee potrebbero pestarsi i piedi sull'istantanea), ma è lo
  // stesso rischio già accettato per le spese, non uno nuovo — e molto più
  // raro di quello che l'RPC sopra evita apposta sul saldo del debito.
  await updateState((state) => applyDebtNetWorthDelta(state, delta)).catch((err) => {
    console.error(`aggiornamento patrimonio dopo debito fallito (delta ${delta}):`, err);
  });
  return { debtId: row.debt_id, saldoDopo: Number(row.saldo_dopo), movementId };
}

// Annulla un movimento (il "🗑 Elimina" di Telegram su una cattura di
// debiti): stessa idea di applyDebtIncrement, al contrario — il saldo si
// aggiusta con la stessa funzione atomica, poi il movimento originale
// sparisce dallo storico. Legge solo la riga che serve (persona, delta),
// non lo stato intero.
export async function reverseDebtMovement(movementId) {
  const supabase = client();
  // Si cancella PRIMA e si storna solo se la cancellazione ha restituito la
  // riga: due tocchi ravvicinati su "Elimina" leggevano entrambi lo stesso
  // movimento e lo stornavano due volte. Il database dà la riga a uno solo.
  const { data, error } = await supabase
    .from("debt_movements")
    .delete()
    .eq("id", movementId)
    .eq("user_id", USER_ID)
    .select("*")
    .maybeSingle();
  if (error) throw new Error(`cancellazione fallita su debt_movements: ${error.message}`);
  if (!data) return false;
  try {
    const storno = await applyDebtIncrement({ persona: data.persona, delta: -data.delta, testo: null, via: "annullamento" });
    // La funzione del database registra anche un movimento per lo storno: va tolto, altrimenti nello storico resta un
    // "-importo" senza più l'originale.
    const { error: pulizia } = await supabase.from("debt_movements").delete().eq("id", storno.movementId).eq("user_id", USER_ID);
    if (pulizia) console.error("reverseDebtMovement: il movimento dello storno è rimasto:", pulizia.message);
  } catch (err) {
    // Lo storno è fallito: il movimento torna com'era, niente saldo sfasato.
    const { error: restoreErr } = await supabase.from("debt_movements").insert(data);
    if (restoreErr) console.error("reverseDebtMovement: ripristino del movimento fallito:", restoreErr.message);
    throw err;
  }
  return true;
}
