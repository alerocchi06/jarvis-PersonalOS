import { NextResponse } from "next/server";
import { readExpensesSince, readCashBalance, updateState, applyNetWorthDelta } from "@/lib/store";
import { haFunzione } from "@/lib/app";
import { getTodayKey, getDateKey } from "@/lib/date";
import { eseguiAutomazioni } from "@/lib/automazioniEsegui";

// Registro di ogni spesa singola — non un saldo, una riga per volta: "gelato
// 15 euro" diventa una voce con data e importo, così si vede dove finiscono
// i contanti. La cattura la popola da sola; qui si può anche aggiungere
// a mano quando la cattura non ha preso l'importo giusto.
function computeTotals(expenses) {
  const today = getTodayKey();
  const now = new Date();
  const weekAgo = new Date(now);
  weekAgo.setDate(weekAgo.getDate() - 7);
  // Derivato da "today" (già nel fuso giusto via getTodayKey), non da
  // new Date().getMonth() — altrimenti a cavallo di un cambio mese, vicino
  // a mezzanotte, "oggi" e "l'inizio del mese" potevano disaccordarsi.
  const monthStart = `${today.slice(0, 7)}-01`;

  const sum = (filterFn) =>
    expenses
      // Solo le uscite: un'entrata in contanti (pensione, una mancia) non è una spesa (solo dove le entrate sono attive).
      .filter((e) => e.amount != null && e.kind !== "entrata" && filterFn(e))
      .reduce((s, e) => s + e.amount, 0);

  // Lo stesso tratto del mese scorso (dal 1° allo stesso giorno di oggi):
  // il confronto onesto con "mese", non l'intero mese passato.
  const [y, m, d] = today.split("-").map(Number);
  const prev = new Date(Date.UTC(y, m - 2, 1, 12));
  const prevStart = getDateKey(prev);
  const prevSameDay = getDateKey(new Date(Date.UTC(prev.getUTCFullYear(), prev.getUTCMonth(), Math.min(d, 28), 12)));

  return {
    today: sum((e) => e.createdAt.slice(0, 10) === today),
    week: sum((e) => new Date(e.createdAt) >= weekAgo),
    month: sum((e) => e.createdAt.slice(0, 10) >= monthStart),
    lastMonthToDate: sum((e) => e.createdAt.slice(0, 10) >= prevStart && e.createdAt.slice(0, 10) <= prevSameDay),
  };
}

// Sessanta giorni coprono il mese corrente intero (i totali) e, nell'uso
// reale, ben più delle dodici voci che la scheda mostra.
const WINDOW_DAYS = 60;

export async function GET() {
  const from = new Date();
  from.setDate(from.getDate() - WINDOW_DAYS);
  const [expenses, cashBalance] = await Promise.all([
    readExpensesSince(from.toISOString()).then((list) => list.sort((a, b) => b.createdAt.localeCompare(a.createdAt))),
    haFunzione("entrate") ? readCashBalance().catch(() => null) : Promise.resolve(undefined),
  ]);
  return NextResponse.json({ expenses, totals: computeTotals(expenses), ...(cashBalance !== undefined ? { cashBalance } : {}) });
}

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const description = typeof body?.description === "string" ? body.description.trim() : "";
  const amount = Number(body?.amount);
  const warrantyUntil = typeof body?.warrantyUntil === "string" && body.warrantyUntil.trim() ? body.warrantyUntil.trim() : null;
  // Scelto da chi registra la spesa, mai indovinato — vedi lib/store.js.
  const paymentMethod = ["carta", "contanti"].includes(body?.paymentMethod) ? body.paymentMethod : null;
  // Di default sì (comportamento di sempre) — false solo se scelto
  // esplicitamente ("solo resoconto", quando il patrimonio è già seguito
  // altrove e sottrarre di nuovo lo falserebbe).
  const affectsNetWorth = body?.affectsNetWorth !== false;
  // "uscita" (di sempre) o "entrata" — soldi ricevuti, non spesi (pensione, una mancia). Solo dove le entrate sono attive
  // (lib/app.js): altrove è sempre una spesa. Cambia solo il segno con cui tocca il patrimonio.
  const kind = haFunzione("entrate") && body?.kind === "entrata" ? "entrata" : "uscita";

  if (!description || !Number.isFinite(amount) || amount < 0) {
    return NextResponse.json({ error: "servono una descrizione e un importo valido" }, { status: 400 });
  }

  const expense = {
    id: crypto.randomUUID(),
    description,
    amount,
    createdAt: new Date().toISOString(),
    source: "manuale",
    warrantyUntil,
    paymentMethod,
    affectsNetWorth,
    kind,
  };

  await updateState((state) => {
    const next = { ...state, expenses: [...(state.expenses || []), expense] };
    if (!affectsNetWorth) return next;
    // Il Polso finanziario è collegato alle spese: una spesa in più assottiglia
    // il patrimonio, non solo il registro spese (nuova istantanea, mai una
    // modifica di quelle vecchie — stessa regola delle altre tabelle di log).
    const delta = kind === "entrata" ? amount : -amount;
    return applyNetWorthDelta(next, delta, kind === "entrata" ? `Entrata: ${description}` : `Spesa: ${description}`, "manuale");
  });
  if (kind !== "entrata") await eseguiAutomazioni({ tipo: "spesa", importo: amount, testo: description });
  return NextResponse.json({ expense });
}
