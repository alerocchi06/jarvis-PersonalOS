import { NextResponse } from "next/server";
import { readTasksForList, readMemory, readExpensesSince, readDebts, readGoals, readAppointmentsLight } from "@/lib/store";
import { getTimezone } from "@/lib/date";

function fmtDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("it-IT", { timeZone: getTimezone(), day: "2-digit", month: "short" });
}

// Minuscole e senza accenti da entrambe le parti: "caffe" deve trovare
// "caffè", "perche" "perché" — sul telefono l'accento spesso non si
// scrive, e non ha senso che la ricerca lo pretenda.
function fold(text) {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function matches(q, ...fields) {
  return fields.some((f) => typeof f === "string" && fold(f).includes(q));
}

// Ricerca unificata su tutto quello che si cattura — non un indice a
// parte, solo un filtro per sottostringa sulle stesse letture già usate
// altrove (niente IA, niente tabella dedicata). Il volume di dati di un
// solo utente resta piccolo abbastanza da non aver bisogno di altro.
export async function GET(request) {
  try {

    const { searchParams } = new URL(request.url);
    const q = fold((searchParams.get("q") || "").trim());
    if (q.length < 2) return NextResponse.json({ results: [] });

    const [tasks, memory, expenses, debts, goals, appointments] = await Promise.all([
      // Aperti interi, completati senza nota (la ricerca li salta comunque):
      // non tutte le note di tutti i task mai chiusi a ogni lettera digitata.
      readTasksForList(),
      readMemory(300),
      readExpensesSince(new Date(Date.now() - 365 * 86400000).toISOString()),
      readDebts(),
      readGoals(),
      readAppointmentsLight(),
    ]);

    const results = [];

    for (const t of tasks) {
      if (t.completedAt) continue;
      if (!matches(q, t.title, t.note, t.persona)) continue;
      results.push({
        type: "task",
        title: t.title,
        subtitle: t.persona || t.note || "",
        date: t.createdAt,
        screen: "crm",
        taskId: t.id,
      });
    }

    for (const m of memory) {
      if (!matches(q, m.text)) continue;
      results.push({ type: "memoria", title: m.text, subtitle: "", date: m.createdAt, screen: "review" });
    }

    for (const e of expenses) {
      if (!matches(q, e.description)) continue;
      results.push({
        type: "spesa",
        title: e.description,
        subtitle: e.amount != null ? `€ ${e.amount}` : "",
        date: e.createdAt,
        screen: "finanze",
      });
    }

    for (const d of debts) {
      if (!matches(q, d.persona)) continue;
      results.push({
        type: "debito",
        title: d.persona,
        subtitle: `saldo € ${d.saldo}`,
        date: d.updatedAt,
        screen: "finanze",
      });
    }

    for (const g of [...goals.week, ...goals.month]) {
      if (!matches(q, g.text)) continue;
      results.push({ type: "obiettivo", title: g.text, subtitle: "", date: null, screen: "finanze" });
    }

    for (const a of appointments) {
      if (!matches(q, a.title)) continue;
      results.push({ type: "appuntamento", title: a.title, subtitle: fmtDate(a.start), date: a.start, screen: "home" });
    }

    results.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    return NextResponse.json({ results: results.slice(0, 40) });

  } catch (error) {
    console.error("GET /api/search fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
