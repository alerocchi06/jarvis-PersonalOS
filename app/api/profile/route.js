import { NextResponse } from "next/server";
import { haFunzione } from "@/lib/app";
import { validaElenco } from "@/lib/automazioni";
import { readProfile, updateState } from "@/lib/store";
import { readStreakDetails } from "@/lib/streak";

// ?light=1: senza dieta e lista della spesa (vedi PROFILE_LIGHT_COLUMNS in
// lib/store.js) — è quello che chiedono le schede ogni 90 secondi; la
// versione intera la legge solo chi la dieta la mostra (CardSalute), e
// molto meno spesso.
// La striscia non viaggia più con il profilo leggero (120 righe di log a
// ogni giro): vive in /api/streak, letta molto meno spesso. La versione
// intera la tiene per chi la usava così (widget, script esterni).
export async function GET(request) {
  const light = new URL(request.url).searchParams.get("light") === "1";
  if (light) {
    return NextResponse.json({ profile: await readProfile({ light: true }) });
  }
  const [profile, streakDetails] = await Promise.all([readProfile(), readStreakDetails()]);
  return NextResponse.json({ profile, streak: streakDetails.current, bestStreak: streakDetails.best });
}

// Per ora usata solo per aggiungere/rimuovere abitudini dalla scheda
// Abitudini — le abitudini si configurano nel profilo (Parte 5.3), non sono
// scritte a mano nel codice.
export async function PATCH(request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "corpo non valido" }, { status: 400 });
  }

  const EDITABLE = ["name", "role", "city", "focus", "habits", "calorieGoal", "watchlist", "favoriteTeam", "morningBriefingEnabled", "weightReminderEnabled", "medicineRemindersEnabled", "mealRemindersEnabled", "weeklySummaryEnabled", "gymSchedule", "vacationMode", "vacationUntil", "phone", "email", "ticketAlertsEnabled", "ticketAlertsQuery", "ticketWatchlist", "expenseBudgets", "weightGoal", "expenseRules", "automationRules", "savedRecipes", "catchphrase", "university", "reading", "trips", ...(haFunzione("libero") ? ["liberoAlertsEnabled"] : [])];
  const patch = {};
  for (const key of EDITABLE) {
    if (key in body) patch[key] = body[key];
  }

  // L'obiettivo di peso deve essere fatto bene: numeri veri, data valida (o null per toglierlo).
  if ("weightGoal" in patch && patch.weightGoal !== null) {
    const g = patch.weightGoal;
    const ok = g && typeof g === "object" && Number.isFinite(Number(g.target)) && Number(g.target) > 20 && Number(g.target) < 400
      && Number.isFinite(Number(g.startWeight)) && Number(g.startWeight) > 20 && Number(g.startWeight) < 400
      && /^\d{4}-\d{2}-\d{2}$/.test(g.startDate || "") && (g.targetDate == null || /^\d{4}-\d{2}-\d{2}$/.test(g.targetDate));
    if (!ok) return NextResponse.json({ error: "obiettivo di peso non valido" }, { status: 400 });
    patch.weightGoal = { target: Number(g.target), startWeight: Number(g.startWeight), startDate: g.startDate, targetDate: g.targetDate || null };
  }

  // Le categorie imparate: un elenco di { chiave, categoria, n }, al massimo 200.
  if ("expenseRules" in patch) {
    const r = patch.expenseRules;
    const ok = Array.isArray(r) && r.length <= 200 && r.every((x) => x && typeof x.chiave === "string" && x.chiave.length > 0 && x.chiave.length <= 60 && typeof x.categoria === "string" && x.categoria.length <= 40 && Number.isFinite(Number(x.n)));
    if (!ok) return NextResponse.json({ error: "regole delle categorie non valide" }, { status: 400 });
    patch.expenseRules = r.map((x) => ({ chiave: x.chiave, categoria: x.categoria, n: Number(x.n) }));
  }

  // Le regole "se… allora…": validate e ripulite (massimo 20), mai salvate come arrivano.
  if ("automationRules" in patch) {
    const v = validaElenco(patch.automationRules);
    if (!v.ok) return NextResponse.json({ error: v.errore }, { status: 400 });
    patch.automationRules = v.lista;
  }

  try {
    const updated = await updateState((state) => ({
      ...state,
      profile: { ...state.profile, ...patch },
    }));
    return NextResponse.json({ profile: updated.profile });
  } catch (error) {
    console.error("scrittura profilo fallita:", error);
    return NextResponse.json({ error: error.message || "scrittura fallita" }, { status: 500 });
  }
}
